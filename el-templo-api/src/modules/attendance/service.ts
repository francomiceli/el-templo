/**
 * Attendance Service
 *
 * Business logic for QR token validation, member check-in
 * (with subscription/branch/class-tracking enforcement),
 * force check-in override, and attendance queries.
 */

import { MySql2Database } from "drizzle-orm/mysql2";
import { eq, and, sql, desc, isNotNull } from "drizzle-orm";
import type { FastifyBaseLogger } from "fastify";
import * as schema from "../../db/schema";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "../shared/errors";
import {
  getWeekRange,
  todayInTz,
  buildClassDateTime,
  computeSeniority,
  type MemberSeniority,
} from "../shared/date-utils";
import { validateQrToken } from "../shared/qr-token";
import { CHECKIN_WINDOW_MS } from "../shared/checkin-window";
import { isCoachLikeRole } from "../shared/permissions";
import { memberCoveredUntilSql } from "../shared/covered-until";
import { ATTENDANCE_REVERSAL_REFERENCE } from "../aura/ledger-references";
import {
  tenantWhere,
  tenantValues,
  type TenantContext,
} from "../shared/tenant";
import { milestoneInWindow, toUtcDateStr } from "../shared/tenure-milestones";
import { birthdayLabelOn } from "../shared/birthdays";
import { SubscriptionService } from "../subscriptions/service";
import { sameActivityKindSql } from "../scheduling/special-line";
import {
  isWellhubAttendanceSource,
  isWellhubAttendanceSql,
  isWellhubBookingSource,
  isWellhubBookingSql,
  notWellhubAttendanceSql,
  notWellhubBookingSql,
} from "../shared/wellhub-sources";
import {
  attendanceAuraAmountFor,
  attendanceAuraCredited,
} from "../aura/day-cap";
import { attendanceAuraFor } from "../aura/amounts";
import { localDateForBranch } from "../aura/daily-award";
import { voidGiftsForAttendance } from "../aura/gift-void";
import { AuraService, InsufficientBalanceError } from "../aura/service";
import { CheckInService } from "../check-ins/service";
import { buildAccionables } from "../accionables/build";
import {
  loadPreviousAttendanceDates,
  loadScheduleToday,
  type AccionableRosterEntry,
} from "../accionables/facts";
import type {
  AccionableQuestionnaire,
  AccionablesView,
} from "../accionables/types";
import {
  loadInvitationRosterTags,
  type InvitationRosterTag,
} from "../referrals/invitation-roster-tag";
import { shownAuraByUsers } from "../aura/earned";
import type { DayCheckIn } from "../check-ins/types";
import type {
  AttendanceRecord,
  AttendanceListParams,
  AttendanceSource,
  AttendanceStatus,
  ForceCheckInInput,
} from "./types";

export class AttendanceService {
  constructor(
    private db: MySql2Database<typeof schema>,
    private log: FastifyBaseLogger,
    private subscriptionService: SubscriptionService,
    private auraService: AuraService,
  ) {}

  // ─── Check-in Methods ──────────────────────────────────────────────────────

  /**
   * Member QR check-in.
   *
   * Validates QR token, checks subscription (expired = hard block),
   * overdue status, branch enforcement, weekly limit, monthly budget,
   * and one-per-day constraint. Creates attendance with status "confirmado"
   * and awards AURA immediately.
   */
  // Fase 173 (D-02, plan 173-07): `ctx` PRIMERO, filtra las 2 lecturas de
  // `users` (rol del escaneador, sede del socio para el chequeo single-branch)
  // y se propaga a `coachSelfScan`, `getRecordById` y `recordPresencialSession`.
  async checkIn(
    ctx: TenantContext,
    memberId: number,
    qrToken: string,
  ): Promise<AttendanceRecord> {
    // Validate QR token
    const qrPayload = validateQrToken(qrToken);
    if (!qrPayload) {
      throw new BadRequestError("Codigo QR invalido");
    }

    const branchId = qrPayload.branchId;

    // Resolve branch timezone for tz-aware "today" and check-in window math.
    const [branchRow] = await this.db
      .select({ timezone: schema.branches.timezone })
      .from(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, branchId),
        ),
      );

    if (!branchRow) {
      throw new BadRequestError("Sede invalida");
    }

    const tz = branchRow.timezone;

    // Coach self-scan branch (D-Q2). A user with role 'coach' (o 'coach_actividad',
    // 2026-10-06: profe de actividad sin plata, mismo flujo de asistencia) uses the member
    // check-in flow to register their OWN attendance, validated against their
    // assigned branch(es) in user_branches. This is operational attendance for
    // the coach — independent of rating attribution (which comes from the
    // weekly roster, D-Q1) — and bypasses ALL member enforcement (subscription,
    // plan multiBranch, weekly limit, monthly budget, matching booking) and AURA
    // (kept off so the coach's AURA balance stays clean). The one-per-day guard
    // still applies.
    const [scanningUser] = await this.db
      .select({ role: schema.users.role })
      .from(schema.users)
      .where(
        and(tenantWhere(schema.users, ctx), eq(schema.users.id, memberId)),
      );

    if (scanningUser && isCoachLikeRole(scanningUser.role)) {
      return this.coachSelfScan(ctx, memberId, branchId, tz);
    }

    // Compute tz-aware "today" for the booking lookup + one-per-day math.
    const now = new Date();
    const todayStr = todayInTz(tz, now);

    // Find today's bookings up-front (read-only, no race concern) to resolve
    // `isSpecial` for the activity (schedules → activities), so the subscription
    // routing below (Fase 161, GATE-02) can pick the right sub (pase vs
    // presencial/online) to validate the budget AND decrement. The "no matching
    // booking" error is thrown at its ORIGINAL position (after the
    // subscription/budget/one-per-day checks) so error ordering is preserved.
    const windowMs = CHECKIN_WINDOW_MS;

    const bookingsInRange = await this.db
      .select({
        id: schema.bookings.id,
        scheduleId: schema.bookings.scheduleId,
        startTime: schema.schedules.startTime,
        activityName: schema.activities.name,
        isSpecial: schema.activities.isSpecial,
        specialLine: schema.activities.specialLine,
        // Aura por asistencia de la actividad (0358), NULL = la de su categoría.
        auraAmount: schema.activities.auraAmount,
      })
      .from(schema.bookings)
      .innerJoin(
        schema.schedules,
        eq(schema.schedules.id, schema.bookings.scheduleId),
      )
      .innerJoin(
        schema.activities,
        eq(schema.activities.id, schema.schedules.activityId),
      )
      .where(
        and(
          tenantWhere(schema.bookings, ctx),
          eq(schema.bookings.memberId, memberId),
          eq(schema.bookings.bookingDate, todayStr),
          eq(schema.bookings.status, "reservado"),
          eq(schema.schedules.branchId, branchId),
          // Fase 204 D-18: el QR del socio nunca consume una reserva Wellhub
          notWellhubBookingSql(),
        ),
      );

    const matchingBooking = bookingsInRange.find((b) => {
      const classTime = buildClassDateTime(todayStr, b.startTime, tz);
      return Math.abs(now.getTime() - classTime.getTime()) <= windowMs;
    });

    // Route consumption to the sub matching the activity's category. When there
    // is no matching booking (yet), default to a regular (non-especial) activity;
    // the hard "no booking" block below still rejects the check-in.
    const isSpecialActivity = matchingBooking?.isSpecial ?? false;
    // Línea del pase (2026-09-29): descuenta del pase de la línea de la
    // actividad (yoga ≠ Aura). NULL = Aura / regular.
    const specialLine = isSpecialActivity
      ? (matchingBooking?.specialLine ?? null)
      : null;

    // Check subscription for this activity's category (auto-expire catches
    // expired subs, returns null = hard block).
    const subscription =
      await this.subscriptionService.pickSubscriptionForActivity(
        ctx,
        memberId,
        isSpecialActivity,
        specialLine,
      );
    if (!subscription) {
      throw new BadRequestError("No tenes una suscripcion activa");
    }

    // Check branch enforcement for single-branch plans
    const [planRow] = await this.db
      .select({
        multiBranch: schema.subscriptionPlans.multiBranch,
        classesPerWeek: schema.subscriptionPlans.classesPerWeek,
      })
      .from(schema.subscriptionPlans)
      .where(
        and(
          tenantWhere(schema.subscriptionPlans, ctx),
          eq(schema.subscriptionPlans.id, subscription.planId),
        ),
      );

    if (planRow && !planRow.multiBranch) {
      const [memberRow] = await this.db
        .select({ branchId: schema.users.branchId })
        .from(schema.users)
        .where(
          and(tenantWhere(schema.users, ctx), eq(schema.users.id, memberId)),
        );

      if (memberRow && memberRow.branchId !== branchId) {
        throw new BadRequestError(
          "Tu plan solo permite asistir a tu sede asignada",
        );
      }
    }

    // Weekly limit check: count attendance this Mon-Sun week. Las ESPECIALES
    // (pase Aura) quedan fuera en ambos sentidos — no gastan el cupo semanal
    // del plan regular ni se les aplica ese límite (su presupuesto es el del
    // pase) — espejo del criterio de fase 161 en BookingService.
    if (
      !isSpecialActivity &&
      planRow?.classesPerWeek !== null &&
      planRow?.classesPerWeek !== undefined
    ) {
      const weeklyCount = await this.countWeeklyAttendance(ctx, memberId);
      if (weeklyCount >= planRow.classesPerWeek) {
        throw new BadRequestError(
          `Alcanzaste tu limite semanal (${weeklyCount}/${planRow.classesPerWeek})`,
        );
      }
    }

    // Monthly budget check: if classesRemaining is tracked and exhausted
    if (
      subscription.classesRemaining !== null &&
      subscription.classesRemaining <= 0
    ) {
      throw new BadRequestError("Agotaste tus clases del periodo");
    }

    // One check-in per day, per activity category (fast-path guard;
    // authoritative check inside transaction). Una asistencia a una ESPECIAL
    // (pase Aura) no bloquea el check-in de la clase regular del mismo día ni
    // al revés: solo cuentan asistencias del mismo tipo. Asistencias sin
    // schedule (force check-in, self-scan, wellhub) cuentan como regulares.
    const [alreadyCheckedIn] = await this.db
      .select({ id: schema.attendance.id })
      .from(schema.attendance)
      .leftJoin(
        schema.schedules,
        eq(schema.schedules.id, schema.attendance.scheduleId),
      )
      .leftJoin(
        schema.activities,
        eq(schema.activities.id, schema.schedules.activityId),
      )
      .where(
        and(
          tenantWhere(schema.attendance, ctx),
          eq(schema.attendance.memberId, memberId),
          sql`DATE(${schema.attendance.checkedInAt}) = ${todayStr}`,
          sameActivityKindSql(isSpecialActivity, specialLine),
          // Fase 204 D-18: la visita Wellhub del día no bloquea la visita propia del socio
          notWellhubAttendanceSql(),
        ),
      )
      .limit(1);

    if (alreadyCheckedIn) {
      throw new BadRequestError("Ya registraste asistencia hoy");
    }

    // Require a matching booking for today at this branch (original error position).
    if (!matchingBooking) {
      if (bookingsInRange.length > 0) {
        const times = bookingsInRange
          .map((b) => b.startTime)
          .sort()
          .join(", ");
        throw new BadRequestError(
          `Tus clases de hoy son a las ${times}. Solo podes registrar asistencia entre 20 minutos antes y despues del inicio.`,
        );
      }
      throw new BadRequestError(
        "No tenes una clase reservada para hoy en esta sede",
      );
    }

    // Wrap duplicate check + insert + decrement in transaction
    const recordId = await this.db.transaction(async (tx) => {
      // Re-check one-per-day inside transaction.
      // Compare against sessionDate (the logical class date), NOT
      // DATE(checkedInAt) which is the INSERT timestamp in server TZ —
      // those diverge for retroactive coach check-ins and across
      // timezones, causing false positives that block legitimate
      // check-ins and false negatives that allow duplicates.
      // Igual que el fast-path: la regla diaria es por categoría de
      // actividad (especial vs regular).
      const [existingToday] = await tx
        .select({ id: schema.attendance.id })
        .from(schema.attendance)
        .leftJoin(
          schema.schedules,
          eq(schema.schedules.id, schema.attendance.scheduleId),
        )
        .leftJoin(
          schema.activities,
          eq(schema.activities.id, schema.schedules.activityId),
        )
        .where(
          and(
            tenantWhere(schema.attendance, ctx),
            eq(schema.attendance.memberId, memberId),
            eq(schema.attendance.sessionDate, todayStr),
            sameActivityKindSql(isSpecialActivity, specialLine),
            // Fase 204 D-18: la visita Wellhub del día no bloquea la visita propia del socio
            notWellhubAttendanceSql(),
          ),
        )
        .limit(1);

      if (existingToday) {
        throw new BadRequestError("Ya registraste asistencia hoy");
      }

      // Insert attendance record
      const result = await tx.insert(schema.attendance).values(
        tenantValues(ctx, {
          memberId,
          branchId,
          scheduleId: matchingBooking.scheduleId,
          sessionDate: todayStr,
          status: "confirmado",
          source: "qr",
          checkedInAt: now,
        }),
      );

      const id = Number(result[0].insertId);

      // Decrement classesRemaining if tracked
      if (
        subscription.classesRemaining !== null &&
        subscription.classesRemaining > 0
      ) {
        await tx
          .update(schema.subscriptions)
          .set({
            classesRemaining: sql`${schema.subscriptions.classesRemaining} - 1`,
          })
          .where(
            and(
              tenantWhere(schema.subscriptions, ctx),
              eq(schema.subscriptions.id, subscription.id),
              sql`${schema.subscriptions.classesRemaining} > 0`,
            ),
          );
      }

      // Update booking status to qr_escaneado
      await tx
        .update(schema.bookings)
        .set({ status: "qr_escaneado" })
        .where(
          and(
            tenantWhere(schema.bookings, ctx),
            eq(schema.bookings.id, matchingBooking.id),
          ),
        );

      return id;
    });

    // Award AURA outside transaction (has its own transaction internally)
    // D-64: si la app ya pagó Aura ese día, la asistencia acredita solo la
    // diferencia hasta 5.
    const auraAmount = await attendanceAuraAmountFor(this.db, ctx, {
      userId: memberId,
      attendanceId: recordId,
      sessionDate: todayStr,
      classAmount: attendanceAuraFor(
        matchingBooking.auraAmount,
        isSpecialActivity,
      ),
    });
    if (auraAmount > 0) {
      await this.auraService.award({
        userId: memberId,
        sourceType: "attendance",
        referenceType: "attendance",
        referenceId: recordId,
        amount: auraAmount,
        description: "Asistencia confirmada",
      });
    }

    // Mirror the check-in as a completed_sessions row so presencial members
    // get credit for showing up — same way an online session completion does.
    // Marked with goal_plan_type='presencial' so it's distinguishable.
    // Outside the tx (mirrors AURA pattern): if it fails the check-in still wins.
    await this.recordPresencialSession(ctx, {
      memberId,
      branchId,
      checkedInAt: now,
      dateStr: todayStr,
    });

    this.log.info(
      {
        memberId,
        bookingId: matchingBooking.id,
        scheduleId: matchingBooking.scheduleId,
      },
      "Booking confirmed on QR check-in",
    );

    return this.getRecordById(ctx, recordId);
  }

  /**
   * Coach QR self-scan (D-Q2).
   *
   * Records the coach's OWN attendance after validating that the QR's branch is
   * one the coach is assigned to (user_branches). Skips ALL member enforcement
   * (subscription/plan/budget/booking) and awards NO AURA — this is operational
   * attendance for the coach, not member-program credit. Independent of rating
   * attribution (the roster owns that, D-Q1): does NOT touch coach_ratings or
   * class_coach_assignments. Keeps the one-per-day guard.
   *
   * Fase 173 (D-02, plan 173-07): `ctx` PRIMERO, filtra `user_branches` — es
   * una de las dos anclas que ADO-07 protege.
   */
  private async coachSelfScan(
    ctx: TenantContext,
    coachId: number,
    branchId: number,
    tz: string,
  ): Promise<AttendanceRecord> {
    // Validate the coach is assigned to the QR's branch (T-143-10:
    // elevation-of-privilege — a coach must not self-scan in a branch they are
    // not assigned to).
    const [assignment] = await this.db
      .select({ id: schema.userBranches.id })
      .from(schema.userBranches)
      .where(
        and(
          tenantWhere(schema.userBranches, ctx),
          eq(schema.userBranches.userId, coachId),
          eq(schema.userBranches.branchId, branchId),
        ),
      )
      .limit(1);

    if (!assignment) {
      throw new BadRequestError("No estas asignado a esta sede");
    }

    const now = new Date();
    const todayStr = todayInTz(tz, now);

    // One-per-day guard (T-143-12). Compare against sessionDate (logical class
    // date), consistent with the member path's authoritative check.
    const recordId = await this.db.transaction(async (tx) => {
      const [existingToday] = await tx
        .select({ id: schema.attendance.id })
        .from(schema.attendance)
        .where(
          and(
            tenantWhere(schema.attendance, ctx),
            eq(schema.attendance.memberId, coachId),
            eq(schema.attendance.sessionDate, todayStr),
          ),
        )
        .limit(1);

      if (existingToday) {
        throw new BadRequestError("Ya registraste asistencia hoy");
      }

      const result = await tx.insert(schema.attendance).values(
        tenantValues(ctx, {
          memberId: coachId,
          branchId,
          sessionDate: todayStr,
          status: "confirmado",
          source: "qr",
          checkedInAt: now,
        }),
      );

      return Number(result[0].insertId);
    });

    this.log.info(
      { coachId, branchId, sessionDate: todayStr },
      "Coach QR self-scan recorded",
    );

    return this.getRecordById(ctx, recordId);
  }

  /**
   * Seguridad (tanda 2): el `memberId` que llega por payload (o heredado de una
   * fila) tiene que ser un usuario del gimnasio del actor. Modelo:
   * `BookingService.adminAddBooking` (T-174.1-08-04). Un socio de otro gimnasio
   * es indistinguible de uno inexistente: 404.
   */
  private async assertMemberDelGimnasio(
    ctx: TenantContext,
    memberId: number,
  ): Promise<void> {
    const [memberRow] = await this.db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(and(tenantWhere(schema.users, ctx), eq(schema.users.id, memberId)))
      .limit(1);
    if (!memberRow) throw new NotFoundError("Alumno no encontrado");
  }

  /**
   * Force check-in by admin/coach.
   *
   * Bypasses all enforcement (subscription, overdue, weekly, monthly).
   * Creates attendance with source="manual" and status="confirmado".
   * Awards the attendance AURA immediately. Still decrements classesRemaining to keep budget accurate.
   *
   * Fase 173 (D-02, plan 173-07): `ctx` PRIMERO, se propaga a
   * `recordPresencialSession` y `getRecordById` (no hay lectura propia de
   * `users` en este método).
   */
  async forceCheckIn(
    ctx: TenantContext,
    input: ForceCheckInInput,
    adminId: number,
  ): Promise<AttendanceRecord> {
    const { memberId, branchId, reason } = input;

    // Seguridad (tanda 2): el socio tiene que ser del gimnasio del actor ANTES
    // de cualquier escritura (attendance, AURA, clases, completed_sessions).
    // La sede ya la valida `requireBranchAccess` en la ruta, que filtra por
    // gimnasio (`canAccessBranch` → `resolveBranchDelGimnasio`).
    await this.assertMemberDelGimnasio(ctx, memberId);

    // Insert attendance record. Fase 215 (#16): la fecha es el día LOCAL de la
    // sede, no el de UTC: de 21:00 a 24:00 hora argentina el día UTC ya es el
    // siguiente y la asistencia quedaba con la fecha de mañana (el tope del día
    // de Aura, la reserva y el espejo de `completed_sessions` usan el día local).
    const todayStr = await localDateForBranch(this.db, ctx, branchId);
    const result = await this.db.insert(schema.attendance).values(
      tenantValues(ctx, {
        memberId,
        branchId,
        scheduleId: null,
        sessionDate: todayStr,
        status: "confirmado",
        source: "manual",
      }),
    );

    const recordId = Number(result[0].insertId);

    // Award AURA immediately on force check-in
    // D-64: el tope del día se calcula con el día LOCAL de la sede, el mismo que
    // usa la app para su Aura y, desde la fase 215 (#16), el que guarda la fila.
    // Sin horario no hay actividad: vale la Aura de una clase regular (0358).
    const auraAmount = await attendanceAuraAmountFor(this.db, ctx, {
      userId: memberId,
      attendanceId: recordId,
      sessionDate: todayStr,
      classAmount: attendanceAuraFor(null, false),
    });
    if (auraAmount > 0) {
      await this.auraService.award({
        userId: memberId,
        sourceType: "attendance",
        referenceType: "attendance",
        referenceId: recordId,
        amount: auraAmount,
        description: "Asistencia confirmada (manual)",
      });
    }

    // Still decrement classesRemaining if applicable.
    // Fase 161 (GATE-02): forceCheckIn no tiene contexto de actividad
    // (scheduleId null), así que rutea a la sub NO-especial (presencial/online),
    // preservando el comportamiento previo (pick(false) ≡ el singular para
    // socios sin pase).
    const subscription =
      await this.subscriptionService.pickSubscriptionForActivity(
        ctx,
        memberId,
        false,
      );
    if (
      subscription &&
      subscription.classesRemaining !== null &&
      subscription.classesRemaining > 0
    ) {
      await this.db
        .update(schema.subscriptions)
        .set({
          classesRemaining: sql`${schema.subscriptions.classesRemaining} - 1`,
        })
        .where(
          and(
            tenantWhere(schema.subscriptions, ctx),
            eq(schema.subscriptions.id, subscription.id),
            sql`${schema.subscriptions.classesRemaining} > 0`,
          ),
        );
    }

    // Mirror as completed_sessions (presencial). See checkIn() for rationale.
    await this.recordPresencialSession(ctx, {
      memberId,
      branchId,
      checkedInAt: new Date(),
      dateStr: todayStr,
    });

    this.log.info(
      { memberId, branchId, reason, adminId, attendanceId: recordId },
      "Force check-in recorded",
    );

    return this.getRecordById(ctx, recordId);
  }

  // ─── Slot Attendance Methods ──────────────────────────────────────────────

  /**
   * Get attendance for a specific schedule slot on a given date.
   * Returns members with booking + attendance status, including walk-in QR scans.
   *
   * Fase 173 (D-02): `ctx` es el PRIMER parámetro y llega desde
   * `assertTenant(request.scope, "attendance.slotAttendance")`. Scopea la
   * lectura de `subscriptions` que hace `memberCoveredUntilSql` y, desde la
   * fase 222 (DP-16), también las consultas principales de `bookings` y
   * `attendance` (antes dependían solo del join a `users`).
   *
   * Fase 222: devuelve además `accionables`, los grupos del profe armados por
   * `buildAccionables` con los anotados (sin la lista de espera, DP-2). El
   * registro del día solo entra con `opts.includeCheckIns` (D-04).
   */
  async getSlotAttendance(
    ctx: TenantContext,
    scheduleId: number,
    date: string,
    opts: { includeCheckIns?: boolean } = {},
  ): Promise<{
    members: Array<{
      memberId: number;
      memberName: string;
      bookingId: number | null;
      bookingStatus: string | null;
      attendanceId: number | null;
      checkedInAt: string | null;
      source: AttendanceSource | null;
      // Fase 204 D-10: la reserva (antes del check-in) o la visita es Wellhub.
      // Marca la reserva/visita, no a la persona: un socio activo que reservó
      // por Wellhub también sale true.
      isWellhub: boolean;
      segment: string | null;
      // Phase 136 D-05/D-06: tenure label computed on the fly from
      // users.createdAt — surfaced only in Horarios. Null when createdAt
      // is missing (defensive).
      seniority: MemberSeniority | null;
      // Active/paused subscription end date (YYYY-MM-DD) for the Vencimiento
      // countdown pill. Null when no active/paused subscription.
      endDate: string | null;
      // Aniversario de permanencia: frase lista para mostrar ("Cumple 1 año en
      // El Templo") cuando el alumno cruza un hito entre su clase anterior y
      // ésta. Null si no cae ningún hito en la ventana. Ver tenure-milestones.
      anniversaryLabel: string | null;
      // Cumpleaños: frase lista ("Cumple 30 años") si la clase cae el día del
      // cumpleaños del alumno (users.dateOfBirth); null si no o si no la cargó.
      birthdayLabel: string | null;
      // Registro del día del alumno (energía/sueño/molestias), su dato más
      // reciente en los últimos 7 días — cómo llegó a la clase. Sólo se completa
      // cuando `opts.includeCheckIns` (coach + admin/dueño); null para el resto
      // del staff, ya que es dato de salud autorreportado. Ver check-ins.
      checkIn: DayCheckIn | null;
      // Invitado que todavía no compró (invitación activa sin convertir y status
      // 'prueba'): accesos usados / presupuesto, para la etiqueta del profe. Null para
      // cualquier otro alumno (socio común o invitado que ya compró).
      invitation: InvitationRosterTag | null;
      // Aura ganada del alumno, para que el profe la vea en Horarios. Null si es 0
      // o si el gimnasio no tiene `templo-gamification` (ver shownAuraByUsers).
      aura: number | null;
    }>;
    accionables: AccionablesView;
  }> {
    // Fecha de cobertura para el pill "Venc" (bug Joaquim Mas 2026-07-07).
    // Implementación única compartida — ver shared/covered-until.ts.
    const endDateExpr = memberCoveredUntilSql(ctx);

    // Get all bookings for this slot+date
    const bookingRows = await this.db
      .select({
        bookingId: schema.bookings.id,
        memberId: schema.bookings.memberId,
        memberFirstName: schema.users.firstName,
        memberLastName: schema.users.lastName,
        bookingStatus: schema.bookings.status,
        // Fase 204 D-10: origen de la reserva ('wellhub' o NULL = propia).
        bookingSource: schema.bookings.source,
        isTrial: schema.bookings.isTrial,
        segment: schema.memberProfiles.segment,
        createdAt: schema.users.createdAt,
        dateOfBirth: schema.users.dateOfBirth,
        ageRange: schema.memberProfiles.ageRange,
        trainingBackground: schema.memberProfiles.trainingBackground,
        painPoint: schema.memberProfiles.painPoint,
        trainingFrequency: schema.memberProfiles.trainingFrequency,
        endDate: endDateExpr,
      })
      .from(schema.bookings)
      .innerJoin(
        schema.users,
        and(
          tenantWhere(schema.users, ctx),
          eq(schema.users.id, schema.bookings.memberId),
        ),
      )
      .leftJoin(
        schema.memberProfiles,
        and(
          tenantWhere(schema.memberProfiles, ctx),
          eq(schema.memberProfiles.userId, schema.bookings.memberId),
        ),
      )
      .where(
        and(
          tenantWhere(schema.bookings, ctx),
          eq(schema.bookings.scheduleId, scheduleId),
          eq(schema.bookings.bookingDate, date),
          sql`${schema.bookings.status} IN ('reservado', 'qr_escaneado', 'confirmado', 'lista_espera')`,
        ),
      );

    // Get all attendance records for this slot+date
    const attendanceRows = await this.db
      .select({
        id: schema.attendance.id,
        memberId: schema.attendance.memberId,
        memberFirstName: schema.users.firstName,
        memberLastName: schema.users.lastName,
        checkedInAt: schema.attendance.checkedInAt,
        source: schema.attendance.source,
        segment: schema.memberProfiles.segment,
        createdAt: schema.users.createdAt,
        dateOfBirth: schema.users.dateOfBirth,
        ageRange: schema.memberProfiles.ageRange,
        trainingBackground: schema.memberProfiles.trainingBackground,
        painPoint: schema.memberProfiles.painPoint,
        trainingFrequency: schema.memberProfiles.trainingFrequency,
        endDate: endDateExpr,
      })
      .from(schema.attendance)
      .innerJoin(
        schema.users,
        and(
          tenantWhere(schema.users, ctx),
          eq(schema.users.id, schema.attendance.memberId),
        ),
      )
      .leftJoin(
        schema.memberProfiles,
        and(
          tenantWhere(schema.memberProfiles, ctx),
          eq(schema.memberProfiles.userId, schema.attendance.memberId),
        ),
      )
      .where(
        and(
          tenantWhere(schema.attendance, ctx),
          eq(schema.attendance.scheduleId, scheduleId),
          eq(schema.attendance.sessionDate, date),
        ),
      );

    // Merge: start with all booked members, overlay attendance
    const memberMap = new Map<
      number,
      {
        memberId: number;
        memberName: string;
        bookingId: number | null;
        bookingStatus: string | null;
        attendanceId: number | null;
        checkedInAt: string | null;
        source: AttendanceSource | null;
        isWellhub: boolean;
        segment: string | null;
        seniority: MemberSeniority | null;
        endDate: string | null;
        anniversaryLabel: string | null;
        birthdayLabel: string | null;
        checkIn: DayCheckIn | null;
        invitation: InvitationRosterTag | null;
        aura: number | null;
      }
    >();

    // createdAt por miembro, para calcular el aniversario luego de conocer su
    // asistencia previa (no se expone en el resultado).
    const createdAtByMember = new Map<number, Date | string | null>();
    // Datos para los accionables del profe (fase 222): no se exponen por alumno.
    const accionableByMember = new Map<
      number,
      {
        isTrial: boolean;
        dateOfBirth: string | null;
        questionnaire: AccionableQuestionnaire | null;
      }
    >();
    const questionnaireOf = (r: {
      ageRange: string | null;
      trainingBackground: string | null;
      painPoint: string | null;
      trainingFrequency: string | null;
    }): AccionableQuestionnaire | null =>
      r.ageRange === null &&
      r.trainingBackground === null &&
      r.painPoint === null &&
      r.trainingFrequency === null
        ? null
        : {
            ageRange: r.ageRange,
            trainingBackground: r.trainingBackground,
            painPoint: r.painPoint,
            trainingFrequency: r.trainingFrequency,
          };

    for (const b of bookingRows) {
      memberMap.set(b.memberId, {
        memberId: b.memberId,
        memberName: [b.memberFirstName, b.memberLastName]
          .filter(Boolean)
          .join(" "),
        bookingId: b.bookingId,
        bookingStatus: b.bookingStatus,
        attendanceId: null,
        checkedInAt: null,
        source: null,
        isWellhub: isWellhubBookingSource(b.bookingSource),
        segment: b.segment ?? null,
        seniority: computeSeniority(b.createdAt),
        endDate: b.endDate ?? null,
        anniversaryLabel: null,
        birthdayLabel: birthdayLabelOn(b.dateOfBirth, date),
        checkIn: null,
        invitation: null,
        aura: null,
      });
      createdAtByMember.set(b.memberId, b.createdAt);
      accionableByMember.set(b.memberId, {
        isTrial: b.isTrial === true,
        dateOfBirth: b.dateOfBirth ?? null,
        questionnaire: questionnaireOf(b),
      });
    }

    for (const a of attendanceRows) {
      const existing = memberMap.get(a.memberId);
      if (existing) {
        existing.attendanceId = a.id;
        existing.checkedInAt =
          a.checkedInAt instanceof Date
            ? a.checkedInAt.toISOString()
            : String(a.checkedInAt);
        existing.source = a.source as AttendanceSource;
        existing.isWellhub =
          existing.isWellhub || isWellhubAttendanceSource(a.source);
      } else {
        // Walk-in: attendance without booking
        memberMap.set(a.memberId, {
          memberId: a.memberId,
          memberName: [a.memberFirstName, a.memberLastName]
            .filter(Boolean)
            .join(" "),
          bookingId: null,
          bookingStatus: null,
          attendanceId: a.id,
          checkedInAt:
            a.checkedInAt instanceof Date
              ? a.checkedInAt.toISOString()
              : String(a.checkedInAt),
          source: a.source as AttendanceSource,
          isWellhub: isWellhubAttendanceSource(a.source),
          segment: a.segment ?? null,
          seniority: computeSeniority(a.createdAt),
          endDate: a.endDate ?? null,
          anniversaryLabel: null,
          birthdayLabel: birthdayLabelOn(a.dateOfBirth, date),
          checkIn: null,
          invitation: null,
          aura: null,
        });
      }
      createdAtByMember.set(a.memberId, a.createdAt);
      if (!accionableByMember.has(a.memberId)) {
        // Vino sin reserva (walk-in): no es de prueba (DP-2).
        accionableByMember.set(a.memberId, {
          isTrial: false,
          dateOfBirth: a.dateOfBirth ?? null,
          questionnaire: questionnaireOf(a),
        });
      }
    }

    // ─── Aniversario de permanencia (Fase aniversarios) ─────────────────────
    // La línea "Cumple X en El Templo" aparece cuando un hito cae en la ventana
    // entre la clase ANTERIOR del alumno (exclusiva) y ésta (inclusiva). Así se
    // muestra el día justo, o en la próxima clase si el día exacto cayó en
    // falta, y exactamente una vez. La ventana arranca en createdAt cuando no
    // hay asistencia previa registrada.
    const memberIds = Array.from(memberMap.keys());
    // Asistencia anterior en lote (D-09): sirve al aniversario y a los accionables.
    const prevByMember = await loadPreviousAttendanceDates(
      this.db,
      ctx,
      memberIds,
      date,
    );
    if (memberIds.length > 0) {
      for (const [memberId, entry] of memberMap) {
        const createdAt = createdAtByMember.get(memberId);
        const createdStr = toUtcDateStr(createdAt);
        if (createdStr === null) continue;
        const windowStart = prevByMember.get(memberId) ?? createdStr;
        const milestone = milestoneInWindow(createdAt, windowStart, date);
        if (milestone !== null) {
          entry.anniversaryLabel = `Cumple ${milestone.label} en El Templo`;
        }
      }
    }

    // ─── Etiqueta "invitado" (para el profe) ────────────────────────────────
    // UNA consulta en lote por roster: solo los invitados que todavía no compraron.
    if (memberIds.length > 0) {
      const tags = await loadInvitationRosterTags(this.db, ctx, memberIds);
      for (const [memberId, entry] of memberMap) {
        entry.invitation = tags.get(memberId) ?? null;
      }
    }

    // ─── Aura de cada alumno (para el profe) ────────────────────────────────
    // UNA consulta en lote por roster. Solo las que son mayores a 0.
    if (memberIds.length > 0) {
      const aura = await shownAuraByUsers(this.db, ctx, memberIds);
      for (const [memberId, entry] of memberMap) {
        entry.aura = aura.get(memberId) ?? null;
      }
    }

    // ─── Registro del día (cómo llegó el alumno) ────────────────────────────
    // Sólo para coach + admin/dueño (opts.includeCheckIns): el registro es dato
    // de salud autorreportado y no se expone a recepción/gestión. Se toma el
    // más reciente de los últimos 7 días — fallback pedido por Franco cuando el
    // alumno no registró el día de la clase.
    if (opts.includeCheckIns && memberIds.length > 0) {
      const checkInService = new CheckInService(this.db);
      const checkIns = await checkInService.getRecentForUsers(memberIds, date);
      for (const [memberId, entry] of memberMap) {
        entry.checkIn = checkIns.get(memberId) ?? null;
      }
    }

    // ─── Accionables del profe (fase 222) ───────────────────────────────────
    // La lista de espera queda afuera (D-03, DP-2); quien vino sin reserva entra.
    const roster: AccionableRosterEntry[] = [];
    for (const [memberId, entry] of memberMap) {
      if (entry.bookingStatus === "lista_espera") continue;
      const extra = accionableByMember.get(memberId);
      roster.push({
        memberId,
        isTrial: extra?.isTrial ?? false,
        invitation: memberMap.get(memberId)?.invitation ?? null,
        isWellhub: entry.isWellhub,
        dateOfBirth: extra?.dateOfBirth ?? null,
        createdAt: createdAtByMember.get(memberId) ?? null,
        questionnaire: extra?.questionnaire ?? null,
      });
    }
    const today = await loadScheduleToday(this.db, ctx, scheduleId);
    const accionables = await buildAccionables(
      this.db,
      ctx,
      {
        classDate: date,
        today,
        includeCheckIns: opts.includeCheckIns === true,
        roster,
        previousAttendance: prevByMember,
      },
      this.log,
    );

    return { members: Array.from(memberMap.values()), accionables };
  }

  /**
   * Coach manual check-in from a schedule slot.
   * Validates membership and returns subscription status warnings alongside
   * the created attendance record. Always allows check-in (coach override).
   *
   * Fase 173 (D-02, plan 173-07): `ctx` PRIMERO, se propaga a
   * `recordPresencialSession` y `getRecordById` (no hay lectura propia de
   * `users` en este método).
   */
  async coachCheckIn(
    ctx: TenantContext,
    scheduleId: number,
    date: string,
    memberId: number,
    reason?: string,
  ): Promise<{
    attendance: AttendanceRecord;
    warnings: string[];
  }> {
    const warnings: string[] = [];

    // Get schedule to find branchId + resolve whether the activity is special
    // (Fase 161, GATE-02: rutea el consumo al pase vs presencial/online).
    const [schedule] = await this.db
      .select({
        branchId: schema.schedules.branchId,
        isSpecial: schema.activities.isSpecial,
        specialLine: schema.activities.specialLine,
        // Aura por asistencia de la actividad (0358), NULL = la de su categoría.
        auraAmount: schema.activities.auraAmount,
      })
      .from(schema.schedules)
      .innerJoin(
        schema.activities,
        eq(schema.activities.id, schema.schedules.activityId),
      )
      .where(
        and(
          tenantWhere(schema.schedules, ctx),
          eq(schema.schedules.id, scheduleId),
        ),
      );

    if (!schedule) {
      throw new BadRequestError("Horario no encontrado");
    }

    // Seguridad (tanda 2): el socio tiene que ser del gimnasio del actor antes
    // de tocar nada (guard de duplicado, attendance, AURA, clases).
    await this.assertMemberDelGimnasio(ctx, memberId);

    // Fase 204 (D-19): ¿la reserva de este (socio, horario, fecha) entró por
    // Wellhub? Si sí, el presente a mano es una visita Wellhub "a mano": no
    // toca el plan del socio (sin AURA, sin clases, sin completed_sessions).
    const [wellhubLookupBooking] = await this.db
      .select({
        id: schema.bookings.id,
        status: schema.bookings.status,
        source: schema.bookings.source,
      })
      .from(schema.bookings)
      .where(
        and(
          tenantWhere(schema.bookings, ctx),
          eq(schema.bookings.memberId, memberId),
          eq(schema.bookings.scheduleId, scheduleId),
          eq(schema.bookings.bookingDate, date),
        ),
      )
      // Mig 0360: puede haber historial cancelado del mismo turno. Manda la
      // reserva viva (si hay); si no, la más reciente.
      .orderBy(
        sql`(${schema.bookings.activeSlot} IS NULL)`,
        desc(schema.bookings.id),
      )
      .limit(1);
    const isWellhubVisit = isWellhubBookingSource(wellhubLookupBooking?.source);

    // One check-in per day guard, per activity category: una asistencia a una
    // ESPECIAL (pase Aura) no bloquea la de la clase regular del mismo día ni
    // al revés. Asistencias sin schedule cuentan como regulares.
    // Compare against sessionDate (the logical class date), NOT
    // DATE(checkedInAt) which is the INSERT timestamp in server TZ.
    // Retroactive coach check-ins write session_date to the past while
    // checked_in_at lands today, so DATE(checkedInAt) generates false
    // positives that block legitimate check-ins on other dates.
    // Fase 204 (D-18 #5): cada lado compara solo contra lo suyo. La asistencia
    // propia ignora las visitas Wellhub y la visita Wellhub solo choca con otra
    // visita Wellhub del mismo día.
    const [existingToday] = await this.db
      .select({ id: schema.attendance.id })
      .from(schema.attendance)
      .leftJoin(
        schema.schedules,
        eq(schema.schedules.id, schema.attendance.scheduleId),
      )
      .leftJoin(
        schema.activities,
        eq(schema.activities.id, schema.schedules.activityId),
      )
      .where(
        and(
          tenantWhere(schema.attendance, ctx),
          eq(schema.attendance.memberId, memberId),
          eq(schema.attendance.sessionDate, date),
          sameActivityKindSql(schedule.isSpecial, schedule.specialLine),
          isWellhubVisit ? isWellhubAttendanceSql() : notWellhubAttendanceSql(),
        ),
      )
      .limit(1);

    if (existingToday) {
      throw new BadRequestError(
        "El miembro ya tiene asistencia registrada en esta fecha",
      );
    }

    if (isWellhubVisit) {
      return this.coachCheckInWellhub(ctx, {
        scheduleId,
        branchId: schedule.branchId,
        date,
        memberId,
        bookingId: wellhubLookupBooking?.id ?? null,
      });
    }

    // Check subscription status for warnings (don't block).
    // Fase 161 (GATE-02): rutea a la sub del pase si la actividad es especial.
    const subscription =
      await this.subscriptionService.pickSubscriptionForActivity(
        ctx,
        memberId,
        schedule.isSpecial,
        schedule.isSpecial ? schedule.specialLine : null,
      );
    if (!subscription) {
      warnings.push("Sin suscripcion activa");
    } else {
      if (
        subscription.classesRemaining !== null &&
        subscription.classesRemaining <= 0
      ) {
        warnings.push("Clases del periodo agotadas");
      }
    }

    // Insert attendance record
    const result = await this.db.insert(schema.attendance).values(
      tenantValues(ctx, {
        memberId,
        branchId: schedule.branchId,
        scheduleId,
        sessionDate: date,
        status: "confirmado",
        source: "manual",
      }),
    );

    const recordId = Number(result[0].insertId);

    // Award AURA immediately
    // D-64: tope del día.
    const auraAmount = await attendanceAuraAmountFor(this.db, ctx, {
      userId: memberId,
      attendanceId: recordId,
      sessionDate: date,
      classAmount: attendanceAuraFor(schedule.auraAmount, schedule.isSpecial),
    });
    if (auraAmount > 0) {
      await this.auraService.award({
        userId: memberId,
        sourceType: "attendance",
        referenceType: "attendance",
        referenceId: recordId,
        amount: auraAmount,
        description: reason
          ? `Asistencia manual: ${reason}`
          : "Asistencia confirmada (manual)",
      });
    }

    // Decrement classesRemaining if tracked
    if (
      subscription &&
      subscription.classesRemaining !== null &&
      subscription.classesRemaining > 0
    ) {
      await this.db
        .update(schema.subscriptions)
        .set({
          classesRemaining: sql`${schema.subscriptions.classesRemaining} - 1`,
        })
        .where(
          and(
            tenantWhere(schema.subscriptions, ctx),
            eq(schema.subscriptions.id, subscription.id),
            sql`${schema.subscriptions.classesRemaining} > 0`,
          ),
        );
    }

    // Reflejar el presente en `bookings` (bookedCount, ocupación, analytics)
    // para walk-ins (sin reserva) y reservas canceladas/no_show/en espera.
    //
    // Mig 0360: el índice único solo cubre reservas VIVAS, así que un ODKU ya
    // no "ve" una cancelada/no_show y crearía una fila confirmada AL LADO: el
    // alumno quedaría ausente y presente en la misma clase. El presente del
    // profe CORRIGE la reserva de esa clase: se actualiza la fila encontrada
    // arriba (`wellhubLookupBooking`: la viva si hay, si no la muerta más
    // reciente — si es muerta no hay viva, así que no choca) y solo sin
    // ninguna fila se inserta. El INSERT conserva el ODKU por si una reserva
    // viva entró entre la lectura y acá.
    //
    // Fase 174.1 (174.1-02, hallazgo con-06-lint): `tenant_id` va como columna
    // EXPLÍCITA desde `ctx.tenantId` — mismo patrón que
    // `subscriptions/booking-population.ts` (T-174-01-T). Este INSERT crudo
    // vía `sql` template no pasa por `tenantValues`; sin la columna la fila
    // nace en el DEFAULT 1 de la tabla.
    if (wellhubLookupBooking) {
      await this.db
        .update(schema.bookings)
        .set({
          status: "confirmado",
          cancelledAt: null,
          waitlistPosition: null,
        })
        .where(
          and(
            tenantWhere(schema.bookings, ctx),
            eq(schema.bookings.id, wellhubLookupBooking.id),
          ),
        );
    } else {
      await this.db.execute(sql`
        INSERT INTO bookings (member_id, schedule_id, booking_date, booking_status, tenant_id)
        VALUES (${memberId}, ${scheduleId}, ${date}, 'confirmado', ${ctx.tenantId})
        ON DUPLICATE KEY UPDATE
          cancelled_at = NULL,
          waitlist_position = NULL,
          booking_status = 'confirmado'
      `);
    }

    // Mirror as completed_sessions (presencial). See checkIn() for rationale.
    await this.recordPresencialSession(ctx, {
      memberId,
      branchId: schedule.branchId,
      checkedInAt: new Date(),
      dateStr: date,
    });

    this.log.info(
      { memberId, scheduleId, date, recordId, warnings },
      "Coach check-in recorded",
    );

    const record = await this.getRecordById(ctx, recordId);
    return { attendance: record, warnings };
  }

  /**
   * Fase 204 (D-19): presente a mano sobre una reserva Wellhub. Queda como
   * visita Wellhub "a mano" (`attendance.source = 'wellhub_manual'`), confirma
   * la reserva (el job de no-show no la toca) y NO toca el plan: sin AURA, sin
   * descuento de clases, sin completed_sessions y sin warnings de suscripción
   * (el visitante no es socio). La valida Wellhub recién si el usuario hace
   * check-in en su app (el webhook la sube a `wellhub`).
   */
  private async coachCheckInWellhub(
    ctx: TenantContext,
    p: {
      scheduleId: number;
      branchId: number;
      date: string;
      memberId: number;
      bookingId: number | null;
    },
  ): Promise<{ attendance: AttendanceRecord; warnings: string[] }> {
    const result = await this.db.insert(schema.attendance).values(
      tenantValues(ctx, {
        memberId: p.memberId,
        branchId: p.branchId,
        scheduleId: p.scheduleId,
        sessionDate: p.date,
        status: "confirmado",
        source: "wellhub_manual",
      }),
    );
    const recordId = Number(result[0].insertId);

    // La reserva Wellhub ya existe (la encontramos arriba): se confirma y se
    // limpian los estados previos (cancelada / lista de espera) como en el
    // upsert de la rama propia, pero sin tocar `source`. Mig 0360: SOLO esa
    // fila (la viva si hay, si no la más reciente): con historial cancelado del
    // mismo turno, confirmar todas chocaría con el índice único.
    await this.db
      .update(schema.bookings)
      .set({
        status: "confirmado",
        cancelledAt: null,
        waitlistPosition: null,
      })
      .where(
        and(
          tenantWhere(schema.bookings, ctx),
          p.bookingId !== null
            ? eq(schema.bookings.id, p.bookingId)
            : sql`FALSE`,
          eq(schema.bookings.memberId, p.memberId),
          eq(schema.bookings.scheduleId, p.scheduleId),
          eq(schema.bookings.bookingDate, p.date),
          isWellhubBookingSql(),
        ),
      );

    this.log.info(
      {
        memberId: p.memberId,
        scheduleId: p.scheduleId,
        date: p.date,
        bookingId: p.bookingId,
        recordId,
      },
      "Presente a mano en reserva Wellhub",
    );

    const record = await this.getRecordById(ctx, recordId);
    return {
      attendance: record,
      warnings: ["Visita Wellhub marcada a mano: no la valida Wellhub"],
    };
  }

  /**
   * Anula los regalos de Aura de una asistencia y borra la fila, todo en una
   * transacción (ME-03): si el borrado falla, los regalos siguen vigentes.
   */
  private async voidGiftsAndDeleteAttendance(
    ctx: TenantContext,
    attendanceId: number,
    voidedBy: number | null,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      await voidGiftsForAttendance(
        this.db,
        ctx,
        attendanceId,
        voidedBy,
        this.log,
        tx,
      );
      await tx
        .delete(schema.attendance)
        .where(
          and(
            tenantWhere(schema.attendance, ctx),
            eq(schema.attendance.id, attendanceId),
          ),
        );
    });
  }

  /**
   * Remove a check-in (coach undo). Deletes the attendance record,
   * restores classesRemaining, reverses AURA, and reverts booking status.
   *
   * Fase 174.1 (174.1-02, D-04): `ctx` es REQUERIDO — su único caller
   * (`attendance/routes.ts`, DELETE /:attendanceId) ahora deriva
   * `assertTenant(request.scope, "attendance.removeCheckIn")` como el resto
   * de las rutas del archivo. `resolveScheduleKind` (único caller de este
   * método) queda con `ctx` opcional y su guard Pattern D — diferido a 175
   * (D-05), fuera del alcance de este plan.
   */
  async removeCheckIn(
    attendanceId: number,
    ctx: TenantContext,
    voidedBy: number | null = null,
  ): Promise<{ removed: boolean }> {
    // Get the attendance record
    const [attRecord] = await this.db
      .select({
        id: schema.attendance.id,
        memberId: schema.attendance.memberId,
        scheduleId: schema.attendance.scheduleId,
        checkedInAt: schema.attendance.checkedInAt,
        sessionDate: schema.attendance.sessionDate,
        source: schema.attendance.source,
      })
      .from(schema.attendance)
      .where(
        and(
          tenantWhere(schema.attendance, ctx),
          eq(schema.attendance.id, attendanceId),
        ),
      );

    if (!attRecord) {
      throw new BadRequestError("Registro de asistencia no encontrado");
    }

    // Seguridad (tanda 2): una fila heredada con `member_id` de otro gimnasio
    // no debe disparar `spend`/deletes/restauración de clases sobre un usuario
    // ajeno.
    await this.assertMemberDelGimnasio(ctx, attRecord.memberId);

    // Fase 204 (D-18 #6 / T-204-12): una visita validada por Wellhub está
    // facturada, no se deshace desde acá.
    if (attRecord.source === "wellhub") {
      throw new ConflictError(
        "Esta visita la validó Wellhub y no se puede deshacer desde acá",
      );
    }

    // Fase 204 (D-19): la visita Wellhub marcada a mano nunca tocó el plan, así
    // que deshacerla tampoco: ni clases de vuelta, ni reversa de AURA, ni
    // completed_sessions. Se borra la fila y la reserva Wellhub vuelve a
    // 'reservado'. Se usa `session_date` (Pitfall 8), no la fecha UTC de
    // `checked_in_at`.
    if (attRecord.source === "wellhub_manual") {
      // Fase 215 (D-08, ME-03): los regalos que esta asistencia dio o recibió
      // se anulan sin aviso y en la MISMA transacción que el borrado. Fuera de
      // todo try: si algo falla, no se anula ni se borra nada.
      await this.voidGiftsAndDeleteAttendance(ctx, attendanceId, voidedBy);

      if (attRecord.scheduleId) {
        await this.db
          .update(schema.bookings)
          .set({ status: "reservado" })
          .where(
            and(
              tenantWhere(schema.bookings, ctx),
              eq(schema.bookings.memberId, attRecord.memberId),
              eq(schema.bookings.scheduleId, attRecord.scheduleId),
              eq(schema.bookings.bookingDate, attRecord.sessionDate),
              eq(schema.bookings.status, "confirmado"),
              isWellhubBookingSql(),
            ),
          );
      }

      this.log.info(
        { attendanceId, memberId: attRecord.memberId },
        "Presente a mano Wellhub deshecho (coach undo)",
      );
      return { removed: true };
    }

    // Fase 215 (D-08, ME-03): igual que arriba, los regalos de esta asistencia
    // se anulan y la asistencia se borra en una sola transacción.
    await this.voidGiftsAndDeleteAttendance(ctx, attendanceId, voidedBy);

    // Restore classesRemaining +1.
    // Fase 161 (GATE-02): restaurar la clase a la sub correcta según si la
    // actividad era especial. scheduleId null (force check-in) → regular.
    const kind = await this.resolveScheduleKind(ctx, attRecord.scheduleId);
    const subscription =
      await this.subscriptionService.pickSubscriptionForActivity(
        ctx,
        attRecord.memberId,
        kind.isSpecial,
        kind.specialLine,
      );
    if (subscription && subscription.classesRemaining !== null) {
      await this.db
        .update(schema.subscriptions)
        .set({
          classesRemaining: sql`${schema.subscriptions.classesRemaining} + 1`,
        })
        .where(
          and(
            tenantWhere(schema.subscriptions, ctx),
            eq(schema.subscriptions.id, subscription.id),
          ),
        );
    }

    // Reverse AURA (D-64): revierte exactamente lo que esa asistencia acreditó
    // (leído del ledger). Con la app ya cobrada ese día pudo ser menos de 5, y
    // si no acreditó nada no se descuenta nada.
    try {
      const credited = await attendanceAuraCredited(
        this.db,
        ctx,
        attRecord.memberId,
        attendanceId,
      );
      if (credited > 0) {
        await this.auraService.spend({
          userId: attRecord.memberId,
          amount: credited,
          description: `Reversa asistencia #${attendanceId}`,
          referenceType: ATTENDANCE_REVERSAL_REFERENCE,
        });
      } else {
        this.log.info(
          { attendanceId, memberId: attRecord.memberId },
          "La asistencia no había acreditado Aura",
        );
      }
    } catch (err: unknown) {
      // Saldo insuficiente: se registra y no se bloquea el deshacer. Cualquier
      // otro error (base, red) es real: se registra como error, no como saldo.
      if (err instanceof InsufficientBalanceError) {
        this.log.warn(
          { attendanceId, memberId: attRecord.memberId },
          "Could not reverse AURA (insufficient balance)",
        );
      } else {
        this.log.error(
          { err, attendanceId, memberId: attRecord.memberId },
          "Could not reverse AURA (unexpected error)",
        );
      }
    }

    // The date the check-in was filed under (the sede's local day, which is what
    // `sessionDate` holds and what the booking and the mirror completed_sessions
    // row use) so booking + mirror are reverted consistently. Not the UTC day of
    // `checkedInAt`: at night they differ (fase 215, #16).
    const dateStr = String(attRecord.sessionDate).split("T")[0];

    // Revert booking status if applicable
    if (attRecord.scheduleId) {
      await this.db
        .update(schema.bookings)
        .set({ status: "reservado" })
        .where(
          and(
            tenantWhere(schema.bookings, ctx),
            eq(schema.bookings.memberId, attRecord.memberId),
            eq(schema.bookings.scheduleId, attRecord.scheduleId),
            eq(schema.bookings.bookingDate, dateStr),
            sql`${schema.bookings.status} IN ('qr_escaneado', 'confirmado')`,
          ),
        );
    }

    // Drop the presencial mirror so weekly counters stay honest.
    await this.db
      .delete(schema.completedSessions)
      .where(
        and(
          tenantWhere(schema.completedSessions, ctx),
          eq(schema.completedSessions.userId, attRecord.memberId),
          eq(schema.completedSessions.date, dateStr),
          eq(schema.completedSessions.goalPlanType, "presencial"),
        ),
      );

    this.log.info(
      { attendanceId, memberId: attRecord.memberId },
      "Check-in removed (coach undo)",
    );

    return { removed: true };
  }

  /**
   * Fase 161 (GATE-02): resuelve si la actividad de un scheduleId es especial
   * (activities.is_special) y de qué línea (2026-09-29) para rutear el consumo
   * a la sub correcta. Devuelve regular si scheduleId es null o el horario no
   * existe (defensivo).
   *
   * Fase 174 (174-05): `ctx` opcional (ver `removeCheckIn`, su único caller) —
   * mismo guard provisorio Pattern D cuando no llega.
   */
  private async resolveScheduleKind(
    ctx: TenantContext | undefined,
    scheduleId: number | null,
  ): Promise<{ isSpecial: boolean; specialLine: string | null }> {
    const regular = { isSpecial: false, specialLine: null };
    if (scheduleId === null) return regular;
    const [row] = await this.db
      .select({
        isSpecial: schema.activities.isSpecial,
        specialLine: schema.activities.specialLine,
      })
      .from(schema.schedules)
      .innerJoin(
        schema.activities,
        eq(schema.activities.id, schema.schedules.activityId),
      )
      .where(
        ctx
          ? and(
              tenantWhere(schema.schedules, ctx),
              eq(schema.schedules.id, scheduleId),
            )
          : and(
              isNotNull(schema.schedules.tenantId),
              eq(schema.schedules.id, scheduleId),
            ),
      )
      .limit(1);
    if (!row?.isSpecial) return regular;
    return { isSpecial: true, specialLine: row.specialLine ?? null };
  }

  /**
   * Insert a synthetic completed_sessions row that mirrors the attendance.
   * Marked goal_plan_type='presencial' so it can be filtered or distinguished
   * from real online/autonomous sessions. Best-effort: failures are logged
   * but do not bubble up (the check-in itself already succeeded).
   *
   * No AURA is awarded here — the check-in path already grants AURA via
   * sourceType='attendance', and we don't want presencial members to get
   * double credit.
   *
   * Fase 173 (D-02, plan 173-07): `ctx` PRIMERO, filtra la lectura de `users`.
   */
  private async recordPresencialSession(
    ctx: TenantContext,
    input: {
      memberId: number;
      branchId: number;
      checkedInAt: Date;
      dateStr: string;
    },
  ): Promise<void> {
    try {
      const [user] = await this.db
        .select({ level: schema.users.level })
        .from(schema.users)
        .where(
          and(
            tenantWhere(schema.users, ctx),
            eq(schema.users.id, input.memberId),
          ),
        );
      if (!user) return;

      // Presencial members do the full coached class — credit them with
      // every standard block. Deuteros defaults to DEUTEROS_1 only (not the
      // online DEUTEROS_1+DEUTEROS_2 split) since the coach picks one
      // accessory variant per session.
      await this.db.insert(schema.completedSessions).values(
        tenantValues(ctx, {
          userId: input.memberId,
          branchId: input.branchId,
          dayId: `presencial-${input.dateStr}`,
          sessionLevel: user.level,
          date: input.dateStr,
          startedAt: input.checkedInAt,
          completedAt: input.checkedInAt,
          blocksCompleted: ["INITIUM", "NUCLEUS", "DEUTEROS_1", "ATHLOS"],
          goalPlanType: "presencial",
        }),
      );
    } catch (err) {
      this.log.error(
        { err, memberId: input.memberId, dateStr: input.dateStr },
        "Failed to mirror attendance as completed_sessions",
      );
    }
  }

  // ─── Query Methods ─────────────────────────────────────────────────────────

  /**
   * List attendance records with filters and pagination.
   *
   * Fase 173 (D-02, plan 173-07): `ctx` PRIMERO, filtra el join a `users`.
   */
  async listAttendance(
    ctx: TenantContext,
    params: AttendanceListParams,
  ): Promise<{ records: AttendanceRecord[]; total: number }> {
    const { branchId, date, dateFrom, dateTo, status, memberId, page, limit } =
      params;
    const offset = (page - 1) * limit;

    const conditions: ReturnType<typeof eq>[] = [
      tenantWhere(schema.attendance, ctx),
    ];

    if (branchId !== undefined) {
      conditions.push(eq(schema.attendance.branchId, branchId));
    }

    if (memberId !== undefined) {
      conditions.push(eq(schema.attendance.memberId, memberId));
    }

    if (date !== undefined) {
      conditions.push(sql`DATE(${schema.attendance.checkedInAt}) = ${date}`);
    }

    if (dateFrom !== undefined) {
      conditions.push(
        sql`DATE(${schema.attendance.checkedInAt}) >= ${dateFrom}`,
      );
    }

    if (dateTo !== undefined) {
      conditions.push(sql`DATE(${schema.attendance.checkedInAt}) <= ${dateTo}`);
    }

    if (status !== undefined) {
      conditions.push(eq(schema.attendance.status, status));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    // Count
    const [countResult] = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(schema.attendance)
      .where(whereClause);

    const total = Number(countResult?.count ?? 0);

    // Rows
    const rows = await this.db
      .select({
        id: schema.attendance.id,
        memberId: schema.attendance.memberId,
        memberFirstName: schema.users.firstName,
        memberLastName: schema.users.lastName,
        branchId: schema.attendance.branchId,
        branchName: schema.branches.name,
        checkedInAt: schema.attendance.checkedInAt,
        status: schema.attendance.status,
        source: schema.attendance.source,
      })
      .from(schema.attendance)
      .innerJoin(
        schema.users,
        and(
          tenantWhere(schema.users, ctx),
          eq(schema.users.id, schema.attendance.memberId),
        ),
      )
      .innerJoin(
        schema.branches,
        eq(schema.branches.id, schema.attendance.branchId),
      )
      .where(whereClause)
      .orderBy(desc(schema.attendance.checkedInAt))
      .limit(limit)
      .offset(offset);

    return {
      records: rows.map((r) => this.mapAttendanceRow(r)),
      total,
    };
  }

  /**
   * Get a member's attendance history (paginated).
   *
   * Fase 173 (D-02, plan 173-07): `ctx` PRIMERO, se propaga a `listAttendance`.
   */
  async getMemberAttendance(
    ctx: TenantContext,
    memberId: number,
    page: number,
    limit: number,
  ): Promise<{ records: AttendanceRecord[]; total: number }> {
    return this.listAttendance(ctx, { memberId, page, limit });
  }

  // ─── Private Helpers ───────────────────────────────────────────────────────

  /**
   * Get a single attendance record by ID with joins.
   *
   * Fase 173 (D-02, plan 173-07): `ctx` PRIMERO, filtra el join a `users`.
   */
  private async getRecordById(
    ctx: TenantContext,
    recordId: number,
  ): Promise<AttendanceRecord> {
    const [row] = await this.db
      .select({
        id: schema.attendance.id,
        memberId: schema.attendance.memberId,
        memberFirstName: schema.users.firstName,
        memberLastName: schema.users.lastName,
        branchId: schema.attendance.branchId,
        branchName: schema.branches.name,
        checkedInAt: schema.attendance.checkedInAt,
        status: schema.attendance.status,
        source: schema.attendance.source,
      })
      .from(schema.attendance)
      .innerJoin(
        schema.users,
        and(
          tenantWhere(schema.users, ctx),
          eq(schema.users.id, schema.attendance.memberId),
        ),
      )
      .innerJoin(
        schema.branches,
        eq(schema.branches.id, schema.attendance.branchId),
      )
      .where(eq(schema.attendance.id, recordId));

    if (!row) {
      throw new Error(`Attendance record ${recordId} not found`);
    }

    return this.mapAttendanceRow(row);
  }

  /**
   * Map a raw attendance join row to AttendanceRecord.
   */
  private mapAttendanceRow(row: {
    id: number;
    memberId: number;
    memberFirstName: string | null;
    memberLastName: string | null;
    branchId: number;
    branchName: string;
    checkedInAt: Date;
    status: string;
    source: string;
  }): AttendanceRecord {
    return {
      id: row.id,
      memberId: row.memberId,
      memberName: [row.memberFirstName, row.memberLastName]
        .filter(Boolean)
        .join(" "),
      branchId: row.branchId,
      branchName: row.branchName,
      checkedInAt: row.checkedInAt.toISOString(),
      status: row.status as AttendanceStatus,
      source: row.source as AttendanceSource,
    };
  }

  /**
   * Count this member's attendance records in the current Mon-Sat calendar week.
   * Uses getWeekRange (UTC-based) to match booking-service week boundaries.
   *
   * Fase 174 (174-05): `ctx` PRIMERO — único caller es `checkIn`, en este
   * mismo archivo, que ya lo tiene.
   */
  private async countWeeklyAttendance(
    ctx: TenantContext,
    memberId: number,
  ): Promise<number> {
    const { monday, saturday } = getWeekRange(new Date());

    // Solo asistencias a actividades regulares: las especiales (pase Aura)
    // no consumen el cupo semanal del plan (espejo de countWeeklyBookings).
    // Asistencias sin schedule cuentan como regulares.
    const [result] = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(schema.attendance)
      .leftJoin(
        schema.schedules,
        eq(schema.schedules.id, schema.attendance.scheduleId),
      )
      .leftJoin(
        schema.activities,
        eq(schema.activities.id, schema.schedules.activityId),
      )
      .where(
        and(
          tenantWhere(schema.attendance, ctx),
          eq(schema.attendance.memberId, memberId),
          sql`DATE(${schema.attendance.checkedInAt}) >= ${monday}`,
          sql`DATE(${schema.attendance.checkedInAt}) <= ${saturday}`,
          sql`COALESCE(${schema.activities.isSpecial}, false) = false`,
          // Fase 204 D-18: las visitas Wellhub no consumen el límite semanal del plan
          notWellhubAttendanceSql(),
        ),
      );

    return Number(result?.count ?? 0);
  }
}
