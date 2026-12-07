/**
 * Booking Service
 *
 * Booking lifecycle: reserve, cancel, waitlist auto-promote,
 * capacity enforcement, weekly limit, fixed-day/budget enforcement,
 * grace period check, admin add/remove.
 * Extracted from SchedulingService for single-responsibility.
 */

import { MySql2Database } from "drizzle-orm/mysql2";
import {
  eq,
  and,
  sql,
  asc,
  gte,
  lte,
  inArray,
  isNull,
  isNotNull,
  desc,
  type SQL,
} from "drizzle-orm";
import type { FastifyBaseLogger } from "fastify";
import * as schema from "../../db/schema";
import { ACTIVE_SLOT_BOOKING_STATUSES } from "../../db/schema/bookings";
import { SubscriptionService } from "../subscriptions/service";
import { NotificationService } from "../notifications/service";
import { emitOccupancyChange } from "../shared/occupancy-events";
import { isDuplicateKeyError } from "../shared/sql-errors";
import {
  addDays,
  getWeekRange,
  buildClassDateTime,
  todayInTz,
  toDateString,
  DEFAULT_TENANT_TIMEZONE,
} from "../shared/date-utils";
import { dateToWeekNumber } from "../shared/week-dates";
import { DAY_OF_WEEK_MAP } from "../shared/training-constants";
import type {
  BookingRecord,
  MyBookingRecord,
  BookingStatus,
  AttendanceWeekRecord,
} from "./types";
import {
  BadRequestError,
  NotFoundError,
  ConflictError,
  CoverageExpiredError,
  PassRequiredError,
} from "../shared/errors";
import { sameActivityKindSql, specialLineLabel } from "./special-line";
import {
  categoryGroup,
  isClassPackPlan,
  isInvitationPlan,
} from "../subscriptions/types";
import {
  effectiveBookingCloseMinutes,
  effectiveCancelCloseMinutes,
} from "./booking-constants";
import { getEffectiveCapacity as resolveSlotCapacity } from "./capacity";
import { getScheduleException } from "./schedule-exceptions";
import {
  tenantWhere,
  tenantValues,
  type TenantContext,
} from "../shared/tenant";
import { deriveActivityLabel } from "./derived-label";
import {
  isWellhubBookingSource,
  notWellhubBookingSql,
} from "../shared/wellhub-sources";

/**
 * Fase 204 (D-11/D-24): una reserva Wellhub se gestiona desde la app de Wellhub.
 * Ni el staff ni el socio la cancelan desde El Templo (desincroniza Wellhub).
 */
export const WELLHUB_BOOKING_MANAGED_MSG =
  "Esta reserva se gestiona desde la app de Wellhub";

/**
 * Member self-booking window: today .. today + N days (branch-local).
 * Trials (Phase 119, D-05) use a longer window so a freemium can pick a
 * trial date up to a month out without affecting members' tighter window.
 */
const MEMBER_BOOKING_WINDOW_DAYS = 2;
const TRIAL_BOOKING_WINDOW_DAYS = 30;
/**
 * 409 de "ya tenés ESTE turno": lo responden el chequeo de duplicado, el de
 * una reserva por día cuando la reserva del día es este mismo turno, y el
 * choque con el índice único en un doble pedido simultáneo.
 */
const DUPLICATE_SLOT_MESSAGE = "Ya tenes una reserva en este horario";

/** Cupo liberado por una cancelación de staff (Fase 194): insumo de `releaseCancelledSlots`. */
export interface CancelledSlot {
  scheduleId: number;
  bookingDate: string;
  /** `true` si la reserva ocupaba cupo (`reservado`): hay que promover la lista de espera. */
  occupiedSlot: boolean;
}

export class BookingService {
  constructor(
    private db: MySql2Database<typeof schema>,
    private log: FastifyBaseLogger,
    private subscriptionService: SubscriptionService,
    private notificationService: NotificationService,
  ) {}

  /**
   * Reserve a spot for a member.
   *
   * Validates: schedule active, date within current week, not past,
   * day matches schedule, not a holiday, active subscription, not overdue,
   * weekly limit, no duplicate, capacity (waitlist if full).
   *
   * Fase 173 (D-02, plan 173-07): `ctx` PRIMERO, filtra la resolución del rol
   * del actor (`users`) y se propaga a `getBookingRecord`. `bookings` y
   * `schedules` no se tocan (D-02, fase 174).
   */
  async reserve(
    ctx: TenantContext,
    memberId: number,
    scheduleId: number,
    date: string,
  ): Promise<BookingRecord> {
    // 1. Validate schedule exists and is active
    const scheduleRow = await this.getScheduleSlotRaw(ctx, scheduleId);
    if (!scheduleRow) throw new NotFoundError("Horario no encontrado");
    if (!scheduleRow.isActive) {
      // Surface the admin-provided reason when present, fallback to the
      // generic message so existing callers/tests stay backward-compatible.
      throw new BadRequestError(
        scheduleRow.inactiveReason ?? "Este horario no esta activo",
      );
    }

    // Fase 161 (ACT-02): flag de gating resuelto SERVER-side (JOIN a activities
    // en getScheduleSlotRaw), nunca del request (T-161-12).
    const isSpecialActivity = scheduleRow.isSpecial;
    // Línea del pase (2026-09-29): el pase tiene que ser de la línea de la
    // actividad (yoga ≠ Aura). NULL = Aura. Solo cuenta si es especial.
    const specialLine = isSpecialActivity ? scheduleRow.specialLine : null;

    // "Hoy" en la zona horaria de la sede — reutilizado por la ventana extendida
    // (D-06) y el conteo de reservas futuras del pase (D-04).
    const today = todayInTz(scheduleRow.branchTimezone);

    // Rol del actor resuelto SERVER-side (users.role), nunca del body. Se carga
    // temprano porque el gating de especiales (GATE-01/03/04) depende de él, igual
    // que el bypass staff cross-country/bonus más abajo. (T-161-12/15)
    // Fallback seguro: fila de usuario ausente se trata como member (sin bypass
    // silencioso de staff ante un hueco de datos).
    const [actor] = await this.db
      .select({ role: schema.users.role })
      .from(schema.users)
      .where(and(tenantWhere(schema.users, ctx), eq(schema.users.id, memberId)))
      .limit(1);
    const actorRole: string = actor?.role ?? "member";

    // 2-4. Validate the booking date against the +2 day member window plus the
    //      not-past, dayOfWeek and holiday checks. Trials use the same checks
    //      with a 30-day window (see validateTrialBookingDate / D-05).
    //      Fase 161 (D-06): las actividades ESPECIALES usan una ventana extendida
    //      hasta el fin del período del pase; se valida más abajo (tras cargar la
    //      sub del pase). Las regulares conservan el orden y la ventana de siempre.
    if (!isSpecialActivity) {
      await this.assertDateWithinWindow(
        scheduleRow,
        date,
        MEMBER_BOOKING_WINDOW_DAYS,
        ctx,
      );
    }

    // 5. Check active subscription — Fase 161 (PASE-01, GATE-02): ruteada por
    //    actividad vía pickSubscriptionForActivity (incluye status scheduled, no
    //    rompe el bloque coverage-from). Para regulares devuelve la sub NO-especial
    //    (presencial/online); para especiales, la sub del pase.
    const subscription =
      await this.subscriptionService.pickSubscriptionForActivity(
        ctx,
        memberId,
        isSpecialActivity,
        specialLine,
      );
    if (!subscription) {
      // GATE-01/03: member sin pase reservando una especial → pedir el pase
      // (de la línea de la actividad: un pase de Aura no habilita yoga).
      if (isSpecialActivity && actorRole === "member") {
        throw new PassRequiredError(
          `Necesitás el pase de ${specialLineLabel(specialLine)} para reservar esta clase`,
        );
      }
      // GATE-04: member con SOLO pase (especial) reservando una regular → aviso
      //          específico de que el pase no habilita las actividades regulares.
      if (!isSpecialActivity && actorRole === "member") {
        const allSubs = await this.subscriptionService.getMemberSubscriptions(
          ctx,
          memberId,
        );
        const hasEspecial = allSubs.some(
          (s) => categoryGroup(s.planCategory) === "especial",
        );
        const hasNonEspecial = allSubs.some(
          (s) => categoryGroup(s.planCategory) !== "especial",
        );
        if (hasEspecial && !hasNonEspecial) {
          throw new BadRequestError(
            "Tu pase solo habilita las actividades especiales",
          );
        }
      }
      throw new BadRequestError("No tenes una suscripcion activa");
    }

    // Fase 161 (D-06): ventana extendida para especiales — reservable dentro del
    // período del pase (no los +2 días estándar) para planificar los sábados del
    // mes. Se deriva de sub.endDate y nunca es más corta que la ventana estándar.
    if (isSpecialActivity) {
      const windowDays = this.computeSpecialWindowDays(
        subscription.endDate,
        today,
      );
      await this.assertDateWithinWindow(scheduleRow, date, windowDays, ctx);
    }

    // 5a. Coverage block (Phase 144-04, D-12/D-13/D-14): reject a class dated
    //     after the member's covered-until — the furthest end_date across the
    //     chained active+scheduled subscriptions, derived SERVER-side (never
    //     trust the client). A class within a scheduled successor's window is
    //     allowed (D-13). A null covered-until (no end_date) never blocks
    //     (D-14 guard). String compare is safe: both are zero-padded YYYY-MM-DD.
    const coveredUntil =
      await this.subscriptionService.getCoveredUntil(memberId);
    if (coveredUntil !== null && date > coveredUntil) {
      throw new CoverageExpiredError();
    }

    // 5a-bis. Coverage-from block: a scheduled (future-start) membership does
    //     NOT cover classes dated before it begins. getMemberSubscription
    //     returns the sub covering today when one exists (past startDate → this
    //     never fires for a normal active member); for a scheduled-only member
    //     it returns the future sub, so a class before its start is rejected.
    //     Lets a member whose plan starts tomorrow reserve tomorrow's class
    //     today (within the +2d window) while blocking classes before coverage.
    //     String compare is safe (both zero-padded YYYY-MM-DD).
    if (date < subscription.startDate) {
      throw new BadRequestError(
        "Tu membresia todavia no esta vigente para esa fecha",
      );
    }

    // Phase 110 REQ-8: `actorRole` (server-derived from users.role) ya fue cargado
    // arriba, antes del gating de especiales (Fase 161). Se reutiliza acá para el
    // bypass staff cross-country y de bonus.

    // Cross-country guard: a member's subscription is bound to one country
    // (AR or ES today). Reservations on a sede in a different country are
    // rejected outright — even with multi_branch the member can only roam
    // within their own country. Staff bypass for the same reason as the
    // multi-branch check below: an admin/coach using the member app to
    // entrenar may legitimately train across regions.
    const [branch] = await this.db
      .select({ country: schema.branches.country })
      .from(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, scheduleRow.branchId),
        ),
      );
    if (actorRole === "member" && branch) {
      const [subBranch] = await this.db
        .select({ country: schema.branches.country })
        .from(schema.branches)
        .where(
          and(
            tenantWhere(schema.branches, ctx),
            eq(schema.branches.id, subscription.branchId),
          ),
        );
      if (subBranch && subBranch.country !== branch.country) {
        throw new BadRequestError("No podes reservar en sedes de otro pais");
      }
    }

    // 5b. Monthly budget check: if classesRemaining is tracked and exhausted
    if (
      subscription.classesRemaining !== null &&
      subscription.classesRemaining <= 0
    ) {
      throw new BadRequestError(
        "Agotaste tus clases del periodo. No podes reservar mas clases.",
      );
    }

    // 5c. Fase 161 (D-04): para especiales, ADEMÁS del saldo agotado, contar las
    //     reservas futuras PENDIENTES del pase (reservado/lista_espera sobre
    //     actividades especiales, fecha >= hoy). El descuento real ocurre al
    //     check-in; contar las pendientes evita comprometer más clases que el
    //     budget. Cancelar una reserva baja el conteo y libera el cupo
    //     automáticamente (flujo de cancel existente).
    //
    //     Fase 194 Pitfall 10: los accesos de invitación (plan Invitación,
    //     "hasta 3 clases") comparten la misma regla sobre las reservas REGULARES
    //     pendientes — sin esto un invitado reservaba más clases que accesos
    //     restantes (el saldo solo baja en el check-in). Mismo conteo y mismo
    //     mensaje que el pase especial; el socio con presencial normal no entra.
    const plan = await this.subscriptionService.getPlanById(
      ctx,
      subscription.planId,
    );
    //
    //     Pack presencial (2026-12-01, "20 clases en 3 meses"): misma regla —
    //     sin límite semanal, el tope total es el único freno y el saldo solo
    //     baja en el check-in, así que sin el conteo reservaba de más.
    const isPack = plan !== null && isClassPackPlan(plan);
    if (
      (isSpecialActivity ||
        (plan !== null && isInvitationPlan(plan)) ||
        isPack) &&
      subscription.classesRemaining !== null
    ) {
      const committed = await this.countFuturePendingBookings(
        ctx,
        memberId,
        today,
        isSpecialActivity,
        specialLine,
      );
      if (committed >= subscription.classesRemaining) {
        throw new BadRequestError(
          isPack && !isSpecialActivity
            ? "Ya tenés reservadas todas las clases que te quedan del plan. Cancelá una reserva para liberar cupo."
            : "Ya tenés comprometidas todas las clases de tu pase. Cancelá una reserva para liberar cupo.",
        );
      }
    }

    // 6. Classify booking (fixed plans only): fixed re-book vs bonus.
    //    A bonus is a member-initiated reservation on a schedule that is NOT
    //    part of their fixed subscription_schedules. Fixed plans get 2 bonuses
    //    per 30-day window from subscription.startDate.
    const isFixedPlan = plan?.bookingMode === "fixed";
    let isBonus = false;

    if (isFixedPlan) {
      const fixedScheduleIds = await this.getFixedScheduleIdsForSubscription(
        ctx,
        subscription.id,
      );
      isBonus = !fixedScheduleIds.has(scheduleId);

      if (isBonus) {
        // Multi-branch check: bonuses on a different branch require plan.multiBranch.
        // Phase 110 REQ-8: staff (role !== 'member') bypass this check entirely —
        // staff using the member app to entrenar pueden reservar en cualquier sede
        // sin necesidad de plan multiBranch. Role check goes first so staff
        // short-circuits out before the plan flag is even evaluated.
        if (
          actorRole === "member" &&
          scheduleRow.branchId !== subscription.branchId &&
          !plan?.multiBranch
        ) {
          throw new BadRequestError(
            "No podes reservar clases bonus en otra sucursal con tu plan actual",
          );
        }

        // Bonus cap: 2 per 30-day window from subscription.startDate
        const { limit, periodStart, periodEnd } = this.computeBonusUsageWindow(
          subscription.startDate,
        );
        const usedCount = await this.countBonusBookings(
          ctx,
          memberId,
          subscription.id,
          periodStart,
          periodEnd,
        );
        if (usedCount >= limit) {
          throw new ConflictError(
            `Alcanzaste el limite de ${limit} clases bonus en este periodo. Se renueva el ${periodEnd}.`,
          );
        }
      }
    }

    // 7. Check weekly booking count — applies to flexible plans and to fixed-slot
    //    re-bookings. Bonus bookings on fixed plans bypass this limit (they are
    //    explicitly extra, over the fixed schedule).
    //    Fase 161: las actividades ESPECIALES quedan fuera del límite semanal del
    //    plan regular — su cupo lo gobierna el budget del pase (pasos 5b/5c). Sin
    //    esta exención un socio con plan presencial (classesPerWeek) + pase Aura
    //    veía su reserva especial rechazada con "Alcanzaste tu limite semanal"
    //    aunque el pase tuviera clases disponibles.
    if (!isBonus && !isSpecialActivity) {
      const classesPerWeek = await this.getMemberClassesPerWeek(ctx, memberId);
      if (classesPerWeek !== null) {
        const { monday, saturday } = getWeekRange(
          new Date(date + "T12:00:00Z"),
        );
        const weeklyCount = await this.countWeeklyBookings(
          ctx,
          memberId,
          monday,
          saturday,
        );
        if (weeklyCount >= classesPerWeek) {
          throw new BadRequestError(
            `Alcanzaste tu limite semanal (${weeklyCount}/${classesPerWeek})`,
          );
        }
      }
    }

    // 8. Check no duplicate booking. Solo cuentan las reservas VIVAS: desde la
    //    mig 0360 una cancelada/no_show del mismo turno queda como historial y
    //    la nueva se crea al lado (antes se borraba → 500 si tenía un
    //    seguimiento de prueba colgado, caso María Eugenia Rossi 2026-11-25).
    const [duplicate] = await this.db
      .select({ id: schema.bookings.id })
      .from(schema.bookings)
      .where(
        and(
          tenantWhere(schema.bookings, ctx),
          eq(schema.bookings.memberId, memberId),
          eq(schema.bookings.scheduleId, scheduleId),
          eq(schema.bookings.bookingDate, date),
          inArray(schema.bookings.status, [...ACTIVE_SLOT_BOOKING_STATUSES]),
        ),
      )
      .limit(1);

    if (duplicate) {
      throw new ConflictError(DUPLICATE_SLOT_MESSAGE);
    }

    // 8b. One booking per day, per activity category. Las ESPECIALES (pase
    //     Aura) no chocan con las regulares: un socio puede tener la especial
    //     y su clase regular (p. ej. ROM) el mismo día — la regla diaria
    //     compara solo contra reservas del mismo tipo (mismo criterio que la
    //     exención del límite semanal de fase 161). Entre especiales, la
    //     regla es por línea (2026-09-29): yoga no choca con Aura.
    const [sameDayBooking] = await this.db
      .select({
        id: schema.bookings.id,
        scheduleId: schema.bookings.scheduleId,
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
          eq(schema.bookings.bookingDate, date),
          sql`${schema.bookings.status} IN ('reservado', 'qr_escaneado', 'confirmado', 'lista_espera')`,
          sameActivityKindSql(isSpecialActivity, specialLine),
          // Fase 204 D-18: las reservas Wellhub no consumen el plan del socio
          notWellhubBookingSql(),
        ),
      )
      .limit(1);

    if (sameDayBooking) {
      // Dos pedidos simultáneos del MISMO turno (doble toque, reintento): uno
      // puede pasar el paso 8 antes de que el otro inserte y enterarse recién
      // acá. Es la misma reserva, no otra del día: mismo mensaje que el paso 8
      // (si no, "cancelá la existente primero" confunde a quien tocó dos veces).
      throw new ConflictError(
        sameDayBooking.scheduleId === scheduleId
          ? DUPLICATE_SLOT_MESSAGE
          : "Ya tenes una reserva para este dia. Cancela la existente primero.",
      );
    }

    // 9. Check capacity + insert in transaction to prevent overbooking.
    //    Dos pedidos simultáneos (doble toque, reintento) pasan los dos el
    //    chequeo del paso 8: el segundo choca con el índice único → mismo 409.
    const bookingId = await conflictOnDuplicateSlot(
      DUPLICATE_SLOT_MESSAGE,
      () =>
        this.db.transaction(async (tx) => {
          const activeCount = await this.countActiveBookings(
            scheduleId,
            date,
            tx,
            ctx,
          );
          const maxCapacity = await this.getEffectiveCapacity(
            scheduleRow.branchId,
            scheduleRow.activityId,
          );

          let status: "reservado" | "lista_espera" = "reservado";
          let waitlistPosition: number | null = null;

          if (activeCount >= maxCapacity) {
            status = "lista_espera";
            const [maxPos] = await tx
              .select({
                maxPos: sql<number>`COALESCE(MAX(${schema.bookings.waitlistPosition}), 0)`,
              })
              .from(schema.bookings)
              .where(
                and(
                  tenantWhere(schema.bookings, ctx),
                  eq(schema.bookings.scheduleId, scheduleId),
                  eq(schema.bookings.bookingDate, date),
                  eq(schema.bookings.status, "lista_espera"),
                ),
              );
            waitlistPosition = (Number(maxPos?.maxPos) ?? 0) + 1;
          }

          const result = await tx.insert(schema.bookings).values(
            tenantValues(ctx, {
              memberId,
              scheduleId,
              bookingDate: date,
              status,
              waitlistPosition,
            }),
          );

          return Number(result[0].insertId);
        }),
    );
    const booking = await this.getBookingRecord(ctx, bookingId);
    if (!booking) throw new Error("Failed to retrieve newly created booking");

    this.log.info(
      { memberId, scheduleId, date, status: booking.status, bookingId },
      "Booking created",
    );

    // Wellhub: la ocupación del slot cambió (post-commit).
    emitOccupancyChange({ scheduleId, date });

    return booking;
  }

  /**
   * Cancel a booking.
   * Validates ownership, status, and cancellation window.
   * Auto-promotes waitlist if the cancelled booking was confirmed.
   *
   * Fase 173 (D-02, plan 173-07): `ctx` PRIMERO, se propaga a
   * `getBookingRecord` (no hay lectura propia de `users` en este método).
   */
  async cancel(
    ctx: TenantContext,
    memberId: number,
    bookingId: number,
  ): Promise<BookingRecord> {
    // 1. Validate booking exists and belongs to member
    const [bookingRow] = await this.db
      .select({
        id: schema.bookings.id,
        memberId: schema.bookings.memberId,
        scheduleId: schema.bookings.scheduleId,
        bookingDate: schema.bookings.bookingDate,
        status: schema.bookings.status,
        isTrial: schema.bookings.isTrial,
        source: schema.bookings.source,
      })
      .from(schema.bookings)
      .where(
        and(
          tenantWhere(schema.bookings, ctx),
          eq(schema.bookings.id, bookingId),
        ),
      );

    if (!bookingRow) throw new NotFoundError("Reserva no encontrada");
    if (bookingRow.memberId !== memberId) {
      throw new BadRequestError("Esta reserva no te pertenece");
    }
    // Fase 204 D-24: el socio no cancela su reserva Wellhub desde El Templo.
    if (isWellhubBookingSource(bookingRow.source)) {
      throw new ConflictError(WELLHUB_BOOKING_MANAGED_MSG);
    }

    // Phase 119 (D-03): trial bookings are one-per-lifetime and cannot be
    // cancelled from the member app — there's no re-reserve affordance, so
    // allowing a cancel would strand the freemium with no trial and no way back.
    if (bookingRow.isTrial) {
      throw new BadRequestError(
        "La sesión de prueba no se puede cancelar desde la app",
      );
    }

    // 2. Validate booking is in an active state
    const activeStatuses = [
      "reservado",
      "qr_escaneado",
      "confirmado",
      "lista_espera",
    ];
    if (!activeStatuses.includes(bookingRow.status)) {
      throw new BadRequestError("Esta reserva ya fue cancelada");
    }

    // 3. Validate cancellation window: corte de la actividad
    //    (activities.cancel_close_minutes) o el default global de 20 min.
    const scheduleRow = await this.getScheduleSlotRaw(
      ctx,
      bookingRow.scheduleId,
    );
    if (scheduleRow) {
      const cancelCloseMinutes = effectiveCancelCloseMinutes(
        scheduleRow.cancelCloseMinutes,
      );
      if (
        !this.isBeforeCutoff(
          scheduleRow.startTime,
          bookingRow.bookingDate,
          scheduleRow.branchTimezone,
          cancelCloseMinutes,
        )
      ) {
        throw new BadRequestError(
          `No se puede cancelar menos de ${cancelCloseMinutes} minutos antes`,
        );
      }
    }

    const previousStatus = bookingRow.status;

    // 4. Update status to cancelado
    await this.db
      .update(schema.bookings)
      .set({
        status: "cancelado",
        cancelledAt: new Date(),
        waitlistPosition: null,
      })
      .where(
        and(
          tenantWhere(schema.bookings, ctx),
          eq(schema.bookings.id, bookingId),
        ),
      );

    // 5. If cancelled booking occupied a slot, promote waitlist
    const slotOccupyingStatuses = ["reservado", "qr_escaneado", "confirmado"];
    if (slotOccupyingStatuses.includes(previousStatus)) {
      await this.promoteWaitlist(
        bookingRow.scheduleId,
        bookingRow.bookingDate,
        ctx,
      );
    }

    const updated = await this.getBookingRecord(ctx, bookingId);
    if (!updated) throw new Error("Failed to retrieve cancelled booking");

    this.log.info(
      { memberId, bookingId, scheduleId: bookingRow.scheduleId },
      "Booking cancelled",
    );

    // Wellhub: la ocupación del slot cambió (post-commit; si hubo promoción
    // de lista de espera el neto es 0 y el push lo resuelve recontando).
    emitOccupancyChange({
      scheduleId: bookingRow.scheduleId,
      date: bookingRow.bookingDate,
    });

    return updated;
  }

  /**
   * Get a member's bookings for a given week.
   *
   * Fase 173 (D-02, plan 173-07): `ctx` PRIMERO, filtra el join a `users`.
   */
  /**
   * Phase 160-06 (DRY con 159-06/scheduling/service.ts::getWeeklyGrid):
   * modo aprobado por dia de la semana SPOM, en UNA sola query cargada en
   * un Map antes de mapear filas (anti N+1, mismo patron que
   * bookingCountMap/modeByDay de getWeeklyGrid). Solo sesiones de la plani
   * regular (goal_plan_type IS NULL) y ya aprobadas cuentan para la
   * etiqueta visible. `scheduling` todavia no llego a su fase de adopcion
   * de tenancy (doc 03 §3) -- grandfathered en el allowlist con el mismo
   * patron no-strict, single-tenant activo hoy.
   */
  private async loadModeByDay(
    weekStartDate: string,
  ): Promise<Map<string, string>> {
    const week = dateToWeekNumber(weekStartDate);
    /* tenant-safe: scheduling aun no adopto tenantWhere (doc 03 §3); mismo patron no-strict que el resto del archivo, single-tenant activo hoy */
    const modeRows = await this.db
      .selectDistinct({
        day: schema.sessions.day,
        sessionMode: schema.sessions.sessionMode,
      })
      .from(schema.sessions)
      .where(
        and(
          eq(schema.sessions.week, week),
          eq(schema.sessions.status, "approved"),
          isNull(schema.sessions.goalPlanType),
        ),
      );
    return new Map(modeRows.map((r) => [r.day, r.sessionMode]));
  }

  async getMyBookings(
    ctx: TenantContext,
    memberId: number,
    weekStartDate: string,
    weeks: number = 1,
  ): Promise<MyBookingRecord[]> {
    // Saturday of the last requested week. Con weeks=2 el rango es continuo
    // (lunes semana 1 -> sabado semana 2): incluye el domingo de la semana 1,
    // superset inocuo de las dos llamadas viejas (fase 203, D-15).
    const weekEnd = addDays(weekStartDate, 7 * (weeks - 1) + 5);

    const rows = await this.db
      .select({
        id: schema.bookings.id,
        memberId: schema.bookings.memberId,
        memberFirstName: schema.users.firstName,
        memberLastName: schema.users.lastName,
        scheduleId: schema.bookings.scheduleId,
        activityName: schema.activities.name,
        dayOfWeek: schema.schedules.dayOfWeek,
        startTime: schema.schedules.startTime,
        bookingDate: schema.bookings.bookingDate,
        status: schema.bookings.status,
        waitlistPosition: schema.bookings.waitlistPosition,
        bookedAt: schema.bookings.bookedAt,
        cancelledAt: schema.bookings.cancelledAt,
        isTrial: schema.bookings.isTrial,
        isSpecial: schema.activities.isSpecial,
        specialLine: schema.activities.specialLine,
        // Fase 199 (D-04): sede de la CLASE (schedules.branch_id).
        branchId: schema.schedules.branchId,
        branchName: schema.branches.name,
        branchTimezone: schema.branches.timezone,
      })
      .from(schema.bookings)
      .innerJoin(
        schema.users,
        and(
          tenantWhere(schema.users, ctx),
          eq(schema.users.id, schema.bookings.memberId),
        ),
      )
      .innerJoin(
        schema.schedules,
        eq(schema.schedules.id, schema.bookings.scheduleId),
      )
      .innerJoin(
        schema.branches,
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, schema.schedules.branchId),
        ),
      )
      .innerJoin(
        schema.activities,
        eq(schema.activities.id, schema.schedules.activityId),
      )
      .where(
        and(
          eq(schema.bookings.memberId, memberId),
          sql`${schema.bookings.bookingDate} >= ${weekStartDate}`,
          sql`${schema.bookings.bookingDate} <= ${weekEnd}`,
          sql`${schema.bookings.status} IN ('reservado', 'qr_escaneado', 'confirmado', 'lista_espera', 'no_show')`,
        ),
      )
      .orderBy(schema.bookings.bookingDate, schema.schedules.startTime);

    // Fase 199 (D-03): asistencia registrada para ESA clase y fecha. Segunda
    // query (no left join) para que una reserva nunca duplique filas; si hubiera
    // más de una asistencia para la misma clase/fecha gana la más temprana.
    const attendanceRows = await this.db
      .select({
        scheduleId: schema.attendance.scheduleId,
        sessionDate: schema.attendance.sessionDate,
        checkedInAt: schema.attendance.checkedInAt,
      })
      .from(schema.attendance)
      .where(
        and(
          tenantWhere(schema.attendance, ctx),
          eq(schema.attendance.memberId, memberId),
          isNotNull(schema.attendance.scheduleId),
          sql`${schema.attendance.sessionDate} >= ${weekStartDate}`,
          sql`${schema.attendance.sessionDate} <= ${weekEnd}`,
        ),
      )
      .orderBy(asc(schema.attendance.checkedInAt));
    const checkedInByClass = new Map<string, string>();
    for (const a of attendanceRows) {
      const key = `${a.scheduleId}|${a.sessionDate}`;
      if (!checkedInByClass.has(key)) {
        checkedInByClass.set(key, a.checkedInAt.toISOString());
      }
    }

    // Phase 160-06 (SEM-14): derivar Combos/Tecnica/General para la
    // actividad generica antes de mapear a BookingRecord (misma regla que
    // getWeeklyGrid).
    // Fase 203 (D-15): una plani por semana pedida; cada fila usa la de SU
    // semana (indice = semanas completas desde weekStart), no la de la primera.
    const modeByWeekIndex = await Promise.all(
      Array.from({ length: weeks }, (_, i) =>
        this.loadModeByDay(addDays(weekStartDate, 7 * i)),
      ),
    );
    const weekStartMs = Date.parse(`${weekStartDate}T00:00:00Z`);

    return rows.map((r) => {
      const dayName = DAY_OF_WEEK_MAP[r.dayOfWeek];
      const weekIndex = Math.floor(
        (Date.parse(`${r.bookingDate}T00:00:00Z`) - weekStartMs) /
          (7 * 24 * 60 * 60 * 1000),
      );
      const dayMode = dayName
        ? modeByWeekIndex[weekIndex]?.get(dayName)
        : undefined;
      const { branchId, branchName, branchTimezone, ...bookingRow } = r;
      return {
        ...this.mapBookingRow({
          ...bookingRow,
          activityName: deriveActivityLabel(
            r.activityName,
            r.isSpecial,
            dayMode,
          ),
        }),
        branchId,
        branchName,
        branchTimezone: branchTimezone ?? DEFAULT_TENANT_TIMEZONE,
        checkedInAt:
          checkedInByClass.get(`${r.scheduleId}|${r.bookingDate}`) ?? null,
      };
    });
  }

  /**
   * Get a member's attendance records for a given week (schedule-linked only).
   *
   * Fase 174 (D-02, plan 174-03): `ctx` PRIMERO, filtra `attendance`.
   */
  async getMyWeeklyAttendance(
    ctx: TenantContext,
    memberId: number,
    weekStartDate: string,
  ): Promise<AttendanceWeekRecord[]> {
    const weekEnd = addDays(weekStartDate, 6); // through Saturday end

    const rows = await this.db
      .select({
        id: schema.attendance.id,
        scheduleId: schema.attendance.scheduleId,
        activityName: schema.activities.name,
        dayOfWeek: schema.schedules.dayOfWeek,
        startTime: schema.schedules.startTime,
        checkedInAt: schema.attendance.checkedInAt,
        status: schema.attendance.status,
        // Phase 160-06 (SEM-14): needed to derive Combos/Tecnica/General
        // for the "Asististe" line (2nd source of ReservasPage).
        isSpecial: schema.activities.isSpecial,
      })
      .from(schema.attendance)
      .innerJoin(
        schema.schedules,
        eq(schema.schedules.id, schema.attendance.scheduleId),
      )
      .innerJoin(
        schema.activities,
        eq(schema.activities.id, schema.schedules.activityId),
      )
      .where(
        and(
          tenantWhere(schema.attendance, ctx),
          eq(schema.attendance.memberId, memberId),
          sql`DATE(${schema.attendance.checkedInAt}) >= ${weekStartDate}`,
          sql`DATE(${schema.attendance.checkedInAt}) <= ${weekEnd}`,
        ),
      )
      .orderBy(schema.attendance.checkedInAt);

    // Phase 160-06 (SEM-14): misma derivacion que getMyBookings, para que
    // "Asististe" no muestre "General" mientras las proximas reservas del
    // mismo dia ya dicen "Tecnica"/"Combos".
    const modeByDay = await this.loadModeByDay(weekStartDate);

    return rows.map((r) => {
      const dayName = DAY_OF_WEEK_MAP[r.dayOfWeek];
      const dayMode = dayName ? modeByDay.get(dayName) : undefined;
      return {
        id: r.id,
        scheduleId: r.scheduleId as number,
        activityName: deriveActivityLabel(r.activityName, r.isSpecial, dayMode),
        dayOfWeek: r.dayOfWeek,
        startTime: r.startTime,
        checkedInAt:
          r.checkedInAt instanceof Date
            ? r.checkedInAt.toISOString()
            : String(r.checkedInAt),
        status: r.status as "confirmado",
      };
    });
  }

  /**
   * Admin add booking (skip subscription/overdue checks, enforce capacity).
   * Returns warnings for subscription issues without blocking.
   *
   * Fase 173 (D-02, plan 173-07): `ctx` PRIMERO, se propaga a
   * `getBookingRecord`.
   *
   * Fase 174.1-08 (T-174.1-08-04, fix de este plan): `memberId` es un body
   * field controlado por el admin, NO derivado del actor (a diferencia de
   * `reserve`/`cancel`, donde `memberId` sale de `request.user.userId`).
   * Sin esta lectura, un `memberId` de OTRO gimnasio + un `scheduleId`
   * PROPIO pasaba de largo: `pickSubscriptionForActivity` devolvía `null`
   * (sin sub para ese userId en este tenant, warning en vez de throw) y el
   * INSERT de abajo quedaba con `tenant_id` del gimnasio actual pero
   * `memberId` de un socio ajeno — una fila de `bookings` con el ancla
   * torcida. Mismo criterio que `bookTrial` (trials-service.ts): 404
   * "Alumno no encontrado" antes de tocar nada más.
   */
  async adminAddBooking(
    ctx: TenantContext,
    scheduleId: number,
    memberId: number,
    date: string,
  ): Promise<{ booking: BookingRecord; warnings: string[] }> {
    const warnings: string[] = [];

    // Validate schedule
    const scheduleRow = await this.getScheduleSlotRaw(ctx, scheduleId);
    if (!scheduleRow) throw new NotFoundError("Horario no encontrado");

    // Validate member belongs to this tenant (T-174.1-08-04).
    const [memberRow] = await this.db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(and(tenantWhere(schema.users, ctx), eq(schema.users.id, memberId)))
      .limit(1);
    if (!memberRow) throw new NotFoundError("Alumno no encontrado");

    // Per-date cancellation blocks admin adds too — the class won't run that
    // day, so seating someone into it would only create a phantom booking.
    const exception = await getScheduleException(
      ctx,
      scheduleId,
      date,
      this.db,
    );
    if (exception) {
      throw new ConflictError(
        "La clase de este dia esta cancelada. Restaurala primero para agregar reservas.",
      );
    }

    // Fase 161 (D-07): gating de pase resuelto server-side por actividad. STAFF
    // BYPASS — la reserva manual PROCEDE aunque falte el pase; sólo se agrega un
    // aviso confirmable (la confirmación es UI del Plan 07). El gating duro (throw
    // PassRequiredError / GATE-04) es exclusivo del self-booking de members en
    // reserve(). La sub se rutea por actividad igual que en reserve().
    const isSpecialActivity = scheduleRow.isSpecial;
    const specialLine = isSpecialActivity ? scheduleRow.specialLine : null;
    const subscription =
      await this.subscriptionService.pickSubscriptionForActivity(
        ctx,
        memberId,
        isSpecialActivity,
        specialLine,
      );
    if (!subscription) {
      warnings.push(
        isSpecialActivity
          ? `El alumno no tiene un pase de ${specialLineLabel(specialLine)} activo`
          : "Sin suscripcion activa",
      );
    } else {
      if (
        subscription.classesRemaining !== null &&
        subscription.classesRemaining <= 0
      ) {
        warnings.push("Clases del periodo agotadas");
      }

      // Weekly limit warning
      const classesPerWeek = await this.getMemberClassesPerWeek(ctx, memberId);
      if (classesPerWeek !== null) {
        const { monday, saturday } = getWeekRange(
          new Date(date + "T12:00:00Z"),
        );
        const weeklyCount = await this.countWeeklyBookings(
          ctx,
          memberId,
          monday,
          saturday,
        );
        if (weeklyCount >= classesPerWeek) {
          warnings.push(
            `Limite semanal alcanzado (${weeklyCount}/${classesPerWeek})`,
          );
        }
      }
    }

    // Check no duplicate: solo reservas VIVAS (mig 0360). Una cancelada/no_show
    // del mismo turno ya no se borra: queda como historial y la nueva va al lado.
    const [duplicate] = await this.db
      .select({ id: schema.bookings.id })
      .from(schema.bookings)
      .where(
        and(
          tenantWhere(schema.bookings, ctx),
          eq(schema.bookings.memberId, memberId),
          eq(schema.bookings.scheduleId, scheduleId),
          eq(schema.bookings.bookingDate, date),
          inArray(schema.bookings.status, [...ACTIVE_SLOT_BOOKING_STATUSES]),
        ),
      )
      .limit(1);

    if (duplicate) {
      throw new ConflictError(
        "El miembro ya tiene una reserva en este horario",
      );
    }

    // Check capacity
    const activeCount = await this.countActiveBookings(
      scheduleId,
      date,
      undefined,
      ctx,
    );
    const maxCapacity = await this.getEffectiveCapacity(
      scheduleRow.branchId,
      scheduleRow.activityId,
    );

    let status: "reservado" | "lista_espera" = "reservado";
    let waitlistPosition: number | null = null;

    if (activeCount >= maxCapacity) {
      status = "lista_espera";
      const [maxPos] = await this.db
        .select({
          maxPos: sql<number>`COALESCE(MAX(${schema.bookings.waitlistPosition}), 0)`,
        })
        .from(schema.bookings)
        .where(
          and(
            tenantWhere(schema.bookings, ctx),
            eq(schema.bookings.scheduleId, scheduleId),
            eq(schema.bookings.bookingDate, date),
            eq(schema.bookings.status, "lista_espera"),
          ),
        );
      waitlistPosition = (Number(maxPos?.maxPos) ?? 0) + 1;
    }

    // Doble clic en el admin: mismo 409 que el chequeo de arriba (ver reserve, paso 9).
    const result = await conflictOnDuplicateSlot(
      "El miembro ya tiene una reserva en este horario",
      () =>
        this.db.insert(schema.bookings).values(
          tenantValues(ctx, {
            memberId,
            scheduleId,
            bookingDate: date,
            status,
            waitlistPosition,
          }),
        ),
    );

    const bookingId = Number(result[0].insertId);
    const booking = await this.getBookingRecord(ctx, bookingId);
    if (!booking) throw new Error("Failed to retrieve admin booking");

    this.log.info(
      { memberId, scheduleId, date, status, bookingId, warnings },
      "Admin booking created",
    );

    // Wellhub: la ocupación del slot cambió.
    emitOccupancyChange({ scheduleId, date });

    return { booking, warnings };
  }

  /**
   * Admin remove booking (no time restriction, triggers waitlist promotion).
   *
   * "no_show" is treated as cancellable so an admin can undo a no-show
   * trial booking and free the alumno to be reassigned to another trial
   * (trials-service.ts excludes status='cancelado' from the one-trial-
   * per-lifetime guard). no_show bookings don't occupy a slot, so we
   * never promote the waitlist for them.
   */
  async adminRemoveBooking(
    ctx: TenantContext,
    bookingId: number,
  ): Promise<void> {
    const [bookingRow] = await this.db
      .select({
        id: schema.bookings.id,
        scheduleId: schema.bookings.scheduleId,
        bookingDate: schema.bookings.bookingDate,
        status: schema.bookings.status,
        source: schema.bookings.source,
      })
      .from(schema.bookings)
      .where(
        and(
          tenantWhere(schema.bookings, ctx),
          eq(schema.bookings.id, bookingId),
        ),
      );

    if (!bookingRow) throw new NotFoundError("Reserva no encontrada");
    // Fase 204 D-11: el staff no borra una reserva Wellhub (tampoco el "deshacer no_show").
    if (isWellhubBookingSource(bookingRow.source)) {
      throw new ConflictError(WELLHUB_BOOKING_MANAGED_MSG);
    }

    const activeStatuses = [
      "reservado",
      "qr_escaneado",
      "confirmado",
      "lista_espera",
      "no_show",
    ];
    if (activeStatuses.includes(bookingRow.status)) {
      const slotOccupying = ["reservado", "qr_escaneado", "confirmado"];
      const wasOccupying = slotOccupying.includes(bookingRow.status);

      await this.db
        .update(schema.bookings)
        .set({
          status: "cancelado",
          cancelledAt: new Date(),
          waitlistPosition: null,
        })
        .where(
          and(
            tenantWhere(schema.bookings, ctx),
            eq(schema.bookings.id, bookingId),
          ),
        );

      if (wasOccupying) {
        await this.promoteWaitlist(
          bookingRow.scheduleId,
          bookingRow.bookingDate,
          ctx,
        );
      }

      // Wellhub: la ocupación del slot cambió.
      emitOccupancyChange({
        scheduleId: bookingRow.scheduleId,
        date: bookingRow.bookingDate,
      });
    }

    this.log.info({ bookingId }, "Admin removed booking");
  }

  /**
   * Cancel all upcoming bookings for a schedule that haven't been checked in
   * yet. Used when an admin deactivates a slot — instead of leaving members
   * with reservations to a slot that won't run, we free their reservation so
   * they can re-book elsewhere.
   *
   * Cancels both regular reservations and waitlist entries for dates >= today.
   * Already-checked-in bookings (qr_escaneado, confirmado) are intentionally
   * left untouched: those members already attended and the historical record
   * should stay accurate.
   *
   * Does NOT promote waitlist — the whole slot is closed, so there's no
   * spot to promote into.
   */
  async cancelAllFutureBookingsForSchedule(
    ctx: TenantContext,
    scheduleId: number,
  ): Promise<number> {
    // "Today" is computed in the slot's branch timezone so a slot in BCN
    // doesn't accidentally touch tomorrow's class because the server clock
    // already crossed midnight UTC.
    const scheduleRow = await this.getScheduleSlotRaw(ctx, scheduleId);
    if (!scheduleRow) return 0;
    const today = todayInTz(scheduleRow.branchTimezone);

    const result = await this.db
      .update(schema.bookings)
      .set({
        status: "cancelado",
        cancelledAt: new Date(),
        waitlistPosition: null,
      })
      .where(
        and(
          tenantWhere(schema.bookings, ctx),
          eq(schema.bookings.scheduleId, scheduleId),
          gte(schema.bookings.bookingDate, today),
          inArray(schema.bookings.status, ["reservado", "lista_espera"]),
        ),
      );

    const affected = Number(result[0].affectedRows ?? 0);
    if (affected > 0) {
      this.log.info(
        { scheduleId, affected },
        "Cancelled future bookings for deactivated slot",
      );
    }
    return affected;
  }

  /**
   * Fase 194 (D-04): cancela las reservas FUTURAS de un alumno sobre actividades
   * REGULARES cuando se le anulan los accesos de invitación. Solo `reservado` y
   * `lista_espera`: las `qr_escaneado`/`confirmado`/`no_show`/`cancelado` son
   * historia y no se tocan. "Futura" = fecha posterior a hoy en la tz de la sede
   * de la clase, o de hoy con la clase todavía sin empezar. Las actividades
   * ESPECIALES se excluyen: dependen del pase especial, no del acceso.
   *
   * Es una cancelación de STAFF: no aplica la ventana de 20 min del socio.
   * Corre sobre `exec` (la tx de la anulación, así queda atómica con el
   * `voided`); el cupo liberado y la lista de espera se resuelven después del
   * commit con {@link releaseCancelledSlots}. Devuelve los cupos que se liberaron.
   */
  async cancelUpcomingBookingsForMember(
    ctx: TenantContext,
    memberId: number,
    exec: Pick<MySql2Database<typeof schema>, "select" | "update"> = this.db,
  ): Promise<CancelledSlot[]> {
    const now = new Date();
    const candidates = await exec
      .select({
        id: schema.bookings.id,
        scheduleId: schema.bookings.scheduleId,
        bookingDate: schema.bookings.bookingDate,
        status: schema.bookings.status,
        startTime: schema.schedules.startTime,
        timezone: schema.branches.timezone,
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
      .innerJoin(
        schema.branches,
        eq(schema.branches.id, schema.schedules.branchId),
      )
      .where(
        and(
          tenantWhere(schema.bookings, ctx),
          eq(schema.bookings.memberId, memberId),
          inArray(schema.bookings.status, ["reservado", "lista_espera"]),
          eq(schema.activities.isSpecial, false),
          // Fase 204 D-18/D-25: el ciclo del plan no toca reservas Wellhub (se gestionan desde Wellhub)
          notWellhubBookingSql(),
          // Piso holgado (ayer UTC): el corte exacto se hace por sede abajo.
          gte(schema.bookings.bookingDate, addDays(todayInTz("UTC", now), -1)),
        ),
      );

    const upcoming = candidates.filter((b) => {
      const today = todayInTz(b.timezone, now);
      if (b.bookingDate > today) return true;
      return (
        b.bookingDate === today &&
        buildClassDateTime(b.bookingDate, b.startTime, b.timezone) > now
      );
    });
    if (upcoming.length === 0) return [];

    await exec
      .update(schema.bookings)
      .set({
        status: "cancelado",
        cancelledAt: now,
        waitlistPosition: null,
      })
      .where(
        and(
          tenantWhere(schema.bookings, ctx),
          eq(schema.bookings.memberId, memberId),
          inArray(
            schema.bookings.id,
            upcoming.map((b) => b.id),
          ),
          inArray(schema.bookings.status, ["reservado", "lista_espera"]),
          notWellhubBookingSql(),
        ),
      );

    this.log.info(
      { memberId, cancelled: upcoming.length },
      "Upcoming bookings cancelled by staff (invitation access voided)",
    );
    return upcoming.map((b) => ({
      scheduleId: b.scheduleId,
      bookingDate: b.bookingDate,
      occupiedSlot: b.status === "reservado",
    }));
  }

  /**
   * Fase 194: postcommit de {@link cancelUpcomingBookingsForMember}. Misma
   * consecuencia que `cancel()`: si la reserva ocupaba cupo promueve la lista de
   * espera de ese turno y emite el cambio de ocupación (Wellhub).
   */
  async releaseCancelledSlots(
    ctx: TenantContext,
    slots: CancelledSlot[],
  ): Promise<void> {
    for (const slot of slots) {
      if (slot.occupiedSlot) {
        await this.promoteWaitlist(slot.scheduleId, slot.bookingDate, ctx);
      }
      emitOccupancyChange({
        scheduleId: slot.scheduleId,
        date: slot.bookingDate,
      });
    }
  }

  /**
   * Preview the impact of deleting a schedule from a given date forward.
   *
   * Returns affected booking counts split by plan type without performing
   * any writes — used to populate the admin confirmation dialog. Mirrors
   * the same join used by `cancelBookingsFromDateAndGrantCredits` so the
   * preview number matches what actually gets cancelled.
   *
   * Fase 173 (D-02, plan 173-07): `ctx` PRIMERO, filtra el join a `users`.
   */
  async previewScheduleDeletion(
    ctx: TenantContext,
    scheduleId: number,
    fromDate: string,
  ): Promise<{
    cancelledBookings: number;
    affectedFixedMembers: number;
    affectedFlexibleMembers: number;
    creditsToGrant: number;
    sampleMembers: Array<{
      memberName: string;
      planType: "fixed" | "flexible";
    }>;
  }> {
    const scheduleRow = await this.getScheduleSlotRaw(ctx, scheduleId);
    if (!scheduleRow) throw new NotFoundError("Horario no encontrado");

    // Bookings that would be cancelled (active reservations + waitlist).
    // Already-checked-in (qr_escaneado, confirmado) and prior cancellations
    // are excluded so the preview matches the actual cancellation scope.
    const candidateBookings = await this.db
      .select({
        id: schema.bookings.id,
        memberId: schema.bookings.memberId,
        memberFirstName: schema.users.firstName,
        memberLastName: schema.users.lastName,
        bookingDate: schema.bookings.bookingDate,
      })
      .from(schema.bookings)
      .innerJoin(
        schema.users,
        and(
          tenantWhere(schema.users, ctx),
          eq(schema.users.id, schema.bookings.memberId),
        ),
      )
      .where(
        and(
          eq(schema.bookings.scheduleId, scheduleId),
          gte(schema.bookings.bookingDate, fromDate),
          inArray(schema.bookings.status, ["reservado", "lista_espera"]),
        ),
      );

    if (candidateBookings.length === 0) {
      return {
        cancelledBookings: 0,
        affectedFixedMembers: 0,
        affectedFlexibleMembers: 0,
        creditsToGrant: 0,
        sampleMembers: [],
      };
    }

    // Fixed-plan hits: one row per booking that resolves to a fixed-plan
    // subscription anchored to this schedule.
    const fixedHits = await this.db
      .select({
        bookingId: schema.bookings.id,
        memberId: schema.bookings.memberId,
      })
      .from(schema.bookings)
      .innerJoin(
        schema.subscriptionSchedules,
        eq(schema.subscriptionSchedules.scheduleId, schema.bookings.scheduleId),
      )
      .innerJoin(
        schema.subscriptions,
        and(
          eq(
            schema.subscriptions.id,
            schema.subscriptionSchedules.subscriptionId,
          ),
          eq(schema.subscriptions.userId, schema.bookings.memberId),
          sql`${schema.bookings.bookingDate} >= ${schema.subscriptions.startDate}`,
          sql`${schema.bookings.bookingDate} <= COALESCE(${schema.subscriptions.endDate}, '9999-12-31')`,
          inArray(schema.subscriptions.status, ["active", "paused"]),
        ),
      )
      .innerJoin(
        schema.subscriptionPlans,
        and(
          eq(schema.subscriptionPlans.id, schema.subscriptions.planId),
          eq(schema.subscriptionPlans.bookingMode, "fixed"),
        ),
      )
      .where(
        and(
          tenantWhere(schema.bookings, ctx),
          inArray(
            schema.bookings.id,
            candidateBookings.map((b) => b.id),
          ),
          // Fase 204 D-18: el cierre de clase cancela la reserva Wellhub pero no le da crédito de recupero al plan del socio
          notWellhubBookingSql(),
        ),
      );

    const fixedBookingIds = new Set(fixedHits.map((r) => r.bookingId));
    const fixedMemberIds = new Set(fixedHits.map((r) => r.memberId));
    const flexibleMemberIds = new Set<number>();
    for (const b of candidateBookings) {
      if (!fixedBookingIds.has(b.id)) flexibleMemberIds.add(b.memberId);
    }

    const sampleMembers: Array<{
      memberName: string;
      planType: "fixed" | "flexible";
    }> = [];
    const seenMembers = new Set<number>();
    for (const b of candidateBookings) {
      if (seenMembers.has(b.memberId)) continue;
      seenMembers.add(b.memberId);
      sampleMembers.push({
        memberName: [b.memberFirstName, b.memberLastName]
          .filter(Boolean)
          .join(" "),
        planType: fixedMemberIds.has(b.memberId) ? "fixed" : "flexible",
      });
      if (sampleMembers.length >= 10) break;
    }

    return {
      cancelledBookings: candidateBookings.length,
      affectedFixedMembers: fixedMemberIds.size,
      affectedFlexibleMembers: flexibleMemberIds.size,
      creditsToGrant: fixedHits.length,
      sampleMembers,
    };
  }

  /**
   * Cancel future bookings for a schedule starting at `fromDate` (inclusive)
   * and grant replacement credits to fixed-plan members affected.
   *
   * Used by the admin "Eliminar horario" flow. History (bookings before
   * fromDate, plus already-checked-in bookings on/after fromDate) is left
   * untouched so attendance reports stay accurate.
   *
   * Credit policy: each cancelled booking belonging to an active fixed-plan
   * subscription anchored to this schedule grants +1 to that subscription's
   * `replacementCredits`. Flexible-plan bookings aren't credited because
   * `classesRemaining` is decremented at check-in (not at booking) and these
   * bookings never reached check-in.
   *
   * `toDate` (inclusive) bounds the range for per-date cancellations: the
   * cancel-single-occurrence flow passes fromDate === toDate so only that
   * day's bookings are touched. Omitted = open-ended (delete-from-date flow).
   */
  async cancelBookingsFromDateAndGrantCredits(
    ctx: TenantContext,
    scheduleId: number,
    fromDate: string,
    toDate?: string,
  ): Promise<{
    cancelledBookings: number;
    affectedFixedMembers: number;
    creditsGranted: number;
  }> {
    const scheduleRow = await this.getScheduleSlotRaw(ctx, scheduleId);
    if (!scheduleRow) throw new NotFoundError("Horario no encontrado");

    const toCancel = await this.db
      .select({
        id: schema.bookings.id,
        memberId: schema.bookings.memberId,
        bookingDate: schema.bookings.bookingDate,
      })
      .from(schema.bookings)
      .where(
        and(
          tenantWhere(schema.bookings, ctx),
          eq(schema.bookings.scheduleId, scheduleId),
          gte(schema.bookings.bookingDate, fromDate),
          toDate !== undefined
            ? lte(schema.bookings.bookingDate, toDate)
            : undefined,
          inArray(schema.bookings.status, ["reservado", "lista_espera"]),
        ),
      );

    if (toCancel.length === 0) {
      return {
        cancelledBookings: 0,
        affectedFixedMembers: 0,
        creditsGranted: 0,
      };
    }

    // Resolve fixed-plan subscriptions before mutating bookings — once
    // status flips to 'cancelado' the join would still match, but pulling
    // the data first keeps the credit grant deterministic and easier to
    // audit if the cancellation update fails partway.
    const fixedHits = await this.db
      .select({
        bookingId: schema.bookings.id,
        subscriptionId: schema.subscriptions.id,
      })
      .from(schema.bookings)
      .innerJoin(
        schema.subscriptionSchedules,
        eq(schema.subscriptionSchedules.scheduleId, schema.bookings.scheduleId),
      )
      .innerJoin(
        schema.subscriptions,
        and(
          eq(
            schema.subscriptions.id,
            schema.subscriptionSchedules.subscriptionId,
          ),
          eq(schema.subscriptions.userId, schema.bookings.memberId),
          sql`${schema.bookings.bookingDate} >= ${schema.subscriptions.startDate}`,
          sql`${schema.bookings.bookingDate} <= COALESCE(${schema.subscriptions.endDate}, '9999-12-31')`,
          inArray(schema.subscriptions.status, ["active", "paused"]),
        ),
      )
      .innerJoin(
        schema.subscriptionPlans,
        and(
          eq(schema.subscriptionPlans.id, schema.subscriptions.planId),
          eq(schema.subscriptionPlans.bookingMode, "fixed"),
        ),
      )
      .where(
        and(
          tenantWhere(schema.bookings, ctx),
          inArray(
            schema.bookings.id,
            toCancel.map((b) => b.id),
          ),
          // Fase 204 D-18: el cierre de clase cancela la reserva Wellhub pero no le da crédito de recupero al plan del socio
          notWellhubBookingSql(),
        ),
      );

    const creditsPerSub = new Map<number, number>();
    for (const row of fixedHits) {
      creditsPerSub.set(
        row.subscriptionId,
        (creditsPerSub.get(row.subscriptionId) ?? 0) + 1,
      );
    }

    await this.db.transaction(async (tx) => {
      await tx
        .update(schema.bookings)
        .set({
          status: "cancelado",
          cancelledAt: new Date(),
          waitlistPosition: null,
        })
        .where(
          and(
            tenantWhere(schema.bookings, ctx),
            inArray(
              schema.bookings.id,
              toCancel.map((b) => b.id),
            ),
          ),
        );

      for (const [subId, count] of creditsPerSub) {
        await tx
          .update(schema.subscriptions)
          .set({
            replacementCredits: sql`COALESCE(${schema.subscriptions.replacementCredits}, 0) + ${count}`,
          })
          .where(
            and(
              tenantWhere(schema.subscriptions, ctx),
              eq(schema.subscriptions.id, subId),
            ),
          );
      }
    });

    const creditsGranted = Array.from(creditsPerSub.values()).reduce(
      (a, b) => a + b,
      0,
    );

    this.log.info(
      {
        scheduleId,
        fromDate,
        cancelledBookings: toCancel.length,
        affectedFixedMembers: creditsPerSub.size,
        creditsGranted,
      },
      "Schedule deletion: cancelled future bookings + granted replacement credits",
    );

    return {
      cancelledBookings: toCancel.length,
      affectedFixedMembers: creditsPerSub.size,
      creditsGranted,
    };
  }

  /**
   * Restore bookings that were cancelled as part of a slot deactivation.
   *
   * Filter: only bookings cancelled at-or-after `deactivatedAt` are
   * restored — that excludes member-initiated cancellations and per-booking
   * admin removals that happened before the closure. Past dates are
   * skipped (the class already happened, restoring is meaningless).
   *
   * All restored rows go back as `reservado`. Original waitlist position
   * is not preserved: anyone over capacity will simply make the slot
   * over-booked, and admins/members will see the inflation. In practice
   * the slot was deactivated specifically because nobody else could book
   * during the closure, so the post-restore state matches the
   * pre-closure state.
   */
  async restoreCancelledBookingsForSchedule(
    ctx: TenantContext,
    scheduleId: number,
    deactivatedAt: Date,
  ): Promise<number> {
    const scheduleRow = await this.getScheduleSlotRaw(ctx, scheduleId);
    if (!scheduleRow) return 0;
    const today = todayInTz(scheduleRow.branchTimezone);

    const affected = await this.reactivateCancelledBookings(
      ctx,
      scheduleId,
      and(
        gte(schema.bookings.cancelledAt, deactivatedAt),
        gte(schema.bookings.bookingDate, today),
      ),
    );
    if (affected > 0) {
      this.log.info(
        { scheduleId, affected, deactivatedAt },
        "Restored bookings cancelled by slot deactivation",
      );
    }
    return affected;
  }

  /**
   * Restore bookings auto-cancelled by a per-date cancellation, when the
   * admin undoes it. Same cutoff logic as restoreCancelledBookingsForSchedule
   * (cancelledAt >= exception createdAt excludes member-initiated
   * cancellations from before), but scoped to exactly one bookingDate.
   *
   * Note: replacement credits granted at cancel time are NOT clawed back —
   * they may already be spent, and over-crediting an affected member is the
   * lesser evil versus driving their balance negative.
   */
  async restoreCancelledBookingsForDate(
    ctx: TenantContext,
    scheduleId: number,
    date: string,
    cancelledAtCutoff: Date,
  ): Promise<number> {
    const affected = await this.reactivateCancelledBookings(
      ctx,
      scheduleId,
      and(
        eq(schema.bookings.bookingDate, date),
        gte(schema.bookings.cancelledAt, cancelledAtCutoff),
      ),
    );
    if (affected > 0) {
      this.log.info(
        { scheduleId, date, affected },
        "Restored bookings cancelled by per-date cancellation",
      );
    }
    return affected;
  }

  /**
   * Vuelve a `reservado` las reservas canceladas de un horario que cumplen
   * `filter`, salvo que el alumno ya tenga una reserva VIVA en ese mismo turno
   * (mig 0360: desde que las canceladas quedan como historial, el alumno pudo
   * re-reservar el turno y reactivar la cancelada chocaría con el índice único
   * → ER_DUP_ENTRY). Si hay varias canceladas del mismo turno se reactiva una
   * sola (la más reciente). En dos pasos porque MySQL no deja un UPDATE con
   * subconsulta sobre la misma tabla (error 1093).
   */
  private async reactivateCancelledBookings(
    ctx: TenantContext,
    scheduleId: number,
    filter: SQL | undefined,
  ): Promise<number> {
    const candidates = await this.db
      .select({
        id: schema.bookings.id,
        memberId: schema.bookings.memberId,
        bookingDate: schema.bookings.bookingDate,
      })
      .from(schema.bookings)
      .where(
        and(
          tenantWhere(schema.bookings, ctx),
          eq(schema.bookings.scheduleId, scheduleId),
          eq(schema.bookings.status, "cancelado"),
          filter,
        ),
      )
      .orderBy(desc(schema.bookings.id));
    if (candidates.length === 0) return 0;

    const live = await this.db
      .select({
        memberId: schema.bookings.memberId,
        bookingDate: schema.bookings.bookingDate,
      })
      .from(schema.bookings)
      .where(
        and(
          tenantWhere(schema.bookings, ctx),
          eq(schema.bookings.scheduleId, scheduleId),
          inArray(schema.bookings.bookingDate, [
            ...new Set(candidates.map((c) => c.bookingDate)),
          ]),
          inArray(schema.bookings.status, [...ACTIVE_SLOT_BOOKING_STATUSES]),
        ),
      );
    const taken = new Set(live.map((r) => `${r.memberId}|${r.bookingDate}`));
    const ids: number[] = [];
    for (const c of candidates) {
      const key = `${c.memberId}|${c.bookingDate}`;
      if (taken.has(key)) continue;
      taken.add(key); // una sola por turno: la más reciente (orden desc)
      ids.push(c.id);
    }
    if (ids.length === 0) return 0;

    const result = await this.db
      .update(schema.bookings)
      .set({
        status: "reservado",
        cancelledAt: null,
        waitlistPosition: null,
      })
      .where(
        and(
          tenantWhere(schema.bookings, ctx),
          inArray(schema.bookings.id, ids),
          eq(schema.bookings.status, "cancelado"),
        ),
      );
    return Number(result[0].affectedRows ?? 0);
  }

  /**
   * Find the next date (from `fromDate` or today) where this schedule has
   * available capacity (active bookings < branch.maxCapacity), respecting
   * holidays and the slot's dayOfWeek. Searches up to `maxWeeksAhead` weeks
   * before giving up.
   *
   * Returns null if:
   *  - schedule is inactive
   *  - no date with capacity found within the search window
   *
   * Used by the admin UI when the picker shows a slot full this week but the
   * admin still wants to anchor a fixed-plan member to it starting later.
   */
  async findNextAvailableDate(
    ctx: TenantContext,
    scheduleId: number,
    fromDate?: string,
    maxWeeksAhead = 12,
  ): Promise<string | null> {
    const scheduleRow = await this.getScheduleSlotRaw(ctx, scheduleId);
    if (!scheduleRow) throw new NotFoundError("Horario no encontrado");
    if (!scheduleRow.isActive) return null;

    const start = fromDate ?? todayInTz(scheduleRow.branchTimezone);
    const maxCapacity = await this.getEffectiveCapacity(
      scheduleRow.branchId,
      scheduleRow.activityId,
    );

    // Branch country for holiday lookup
    const [branch] = await this.db
      .select({ country: schema.branches.country })
      .from(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, scheduleRow.branchId),
        ),
      );
    const country = branch?.country ?? "AR";

    // Compute first occurrence of the slot's dayOfWeek on or after `start`.
    // schema dayOfWeek: 1=Mon..7=Sun (ISO).
    const startDate = new Date(start + "T00:00:00Z");
    const startDow = startDate.getUTCDay() === 0 ? 7 : startDate.getUTCDay();
    const offset = (scheduleRow.dayOfWeek - startDow + 7) % 7;
    let cursor = addDays(start, offset);

    // Load holidays for the country in the search window
    const windowEnd = addDays(cursor, maxWeeksAhead * 7);
    const hols = await this.db
      .select({ date: schema.holidays.date })
      .from(schema.holidays)
      .where(
        and(
          tenantWhere(schema.holidays, ctx),
          eq(schema.holidays.country, country),
          gte(schema.holidays.date, cursor),
          sql`${schema.holidays.date} <= ${windowEnd}`,
        ),
      );
    const holidaySet = new Set(hols.map((h) => h.date));

    // Per-date cancellations in the window are not bookable either.
    const exceptionRows = await this.db
      .select({ date: schema.scheduleExceptions.exceptionDate })
      .from(schema.scheduleExceptions)
      .where(
        and(
          tenantWhere(schema.scheduleExceptions, ctx),
          eq(schema.scheduleExceptions.scheduleId, scheduleId),
          gte(schema.scheduleExceptions.exceptionDate, cursor),
          lte(schema.scheduleExceptions.exceptionDate, windowEnd),
        ),
      );
    const exceptionSet = new Set(exceptionRows.map((e) => e.date));

    for (let i = 0; i < maxWeeksAhead; i++) {
      if (!holidaySet.has(cursor) && !exceptionSet.has(cursor)) {
        const count = await this.countActiveBookings(
          scheduleId,
          cursor,
          undefined,
          ctx,
        );
        if (count < maxCapacity) return cursor;
      }
      cursor = addDays(cursor, 7);
    }

    return null;
  }

  // ─── Fixed-Plan Booking Generation ─────────────────────────────────────

  /**
   * Generate bookings for a fixed-plan subscription across its entire period.
   * Creates one booking per matching dayOfWeek date from startDate to endDate,
   * skipping holidays.
   *
   * `perScheduleStartDate` lets the admin defer a single slot's first
   * booking past the global startDate when the slot is full earlier weeks.
   * The picker uses this to anchor a member to a slot that is at capacity
   * this week but free in a later week.
   */
  async generateFixedBookings(
    ctx: TenantContext,
    subscriptionId: number,
    memberId: number,
    scheduleIds: number[],
    startDate: string,
    endDate: string,
    branchId: number,
    perScheduleStartDate?: Record<number, string>,
  ): Promise<{ totalGenerated: number; holidaysSkipped: number }> {
    // Project branchId too: multi-branch fixed anchors mean each slot may live
    // in a different sede, and capacity must be looked up per the slot's own
    // branch — not the subscription's anchor branch.
    const scheduleRows = await this.db
      .select({
        id: schema.schedules.id,
        dayOfWeek: schema.schedules.dayOfWeek,
        branchId: schema.schedules.branchId,
        // Phase 155-01 (D-06): needed to resolve the slot's effective capacity.
        activityId: schema.schedules.activityId,
      })
      .from(schema.schedules)
      .where(
        and(
          tenantWhere(schema.schedules, ctx),
          inArray(schema.schedules.id, scheduleIds),
        ),
      );

    // Holidays are scoped by country. The validateAnchorSet helper in
    // SubscriptionService guarantees that every anchor branch is in the same
    // country as the subscription's anchor branch, so a single country lookup
    // (via the sub's branchId) is correct for the whole anchor set.
    const [branch] = await this.db
      .select({ country: schema.branches.country })
      .from(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, branchId),
        ),
      );

    const country = branch?.country ?? "AR";

    // Fetch all holidays in the date range for this country
    const holidayRows = await this.db
      .select({ date: schema.holidays.date })
      .from(schema.holidays)
      .where(
        and(
          tenantWhere(schema.holidays, ctx),
          eq(schema.holidays.country, country),
          sql`${schema.holidays.date} >= ${startDate}`,
          sql`${schema.holidays.date} <= ${endDate}`,
        ),
      );
    const holidayDates = new Set(holidayRows.map((h) => h.date));

    // Per-date cancellations behave like holidays for generation: no booking
    // is created on a date the class won't run (counted as skipped below).
    const exceptionRows = await this.db
      .select({
        scheduleId: schema.scheduleExceptions.scheduleId,
        date: schema.scheduleExceptions.exceptionDate,
      })
      .from(schema.scheduleExceptions)
      .where(
        and(
          tenantWhere(schema.scheduleExceptions, ctx),
          inArray(schema.scheduleExceptions.scheduleId, scheduleIds),
          gte(schema.scheduleExceptions.exceptionDate, startDate),
          lte(schema.scheduleExceptions.exceptionDate, endDate),
        ),
      );
    const exceptionKeys = new Set(
      exceptionRows.map((e) => `${e.scheduleId}-${e.date}`),
    );

    let totalGenerated = 0;
    let holidaysSkipped = 0;

    // For each schedule, generate all matching dates
    for (const sched of scheduleRows) {
      // Find the first date >= effectiveStart that matches this dayOfWeek.
      // effectiveStart can be deferred per-slot when the admin picked a slot
      // that is full this week and chose to start booking it on a later date.
      const slotStart = perScheduleStartDate?.[sched.id] ?? startDate;
      const start = new Date(slotStart + "T12:00:00Z");
      const end = new Date(endDate + "T12:00:00Z");

      const current = new Date(start);
      // Adjust to the first matching day
      const currentDay = current.getUTCDay(); // 0=Sun
      const targetIso = sched.dayOfWeek; // 1=Mon..6=Sat
      const targetJs = targetIso === 7 ? 0 : targetIso; // Convert ISO to JS day
      let diff = targetJs - currentDay;
      if (diff < 0) diff += 7;
      current.setUTCDate(current.getUTCDate() + diff);

      while (current <= end) {
        const dateStr = toDateString(current);

        if (
          holidayDates.has(dateStr) ||
          exceptionKeys.has(`${sched.id}-${dateStr}`)
        ) {
          holidaysSkipped++;
        } else {
          // Filas previas del turno (mig 0360: puede haber varias — a lo sumo
          // una viva más historial cancelado/no_show).
          //  - hay una viva → se deja como está.
          //  - hay un no_show → se deja (la clase ya se registró como falta).
          //  - solo canceladas → se crea una reserva NUEVA sin chequear cupo (la
          //    asignación fija del admin manda sobre el cupo, igual que
          //    populateBookings y la mig 0122). Antes se reactivaba la cancelada,
          //    lo que borraba su historial; con el índice viejo era la única
          //    forma de no perder el turno en cambios de plan y renovaciones.
          const existingRows = await this.db
            .select({ id: schema.bookings.id, status: schema.bookings.status })
            .from(schema.bookings)
            .where(
              and(
                tenantWhere(schema.bookings, ctx),
                eq(schema.bookings.memberId, memberId),
                eq(schema.bookings.scheduleId, sched.id),
                eq(schema.bookings.bookingDate, dateStr),
              ),
            );
          const hasLiveOrNoShow = existingRows.some(
            (r) =>
              r.status === "no_show" ||
              (ACTIVE_SLOT_BOOKING_STATUSES as readonly string[]).includes(
                r.status,
              ),
          );
          const existing = hasLiveOrNoShow
            ? existingRows[0]
            : existingRows.find((r) => r.status === "cancelado");

          if (!hasLiveOrNoShow && existing) {
            await this.db.insert(schema.bookings).values(
              tenantValues(ctx, {
                memberId,
                scheduleId: sched.id,
                bookingDate: dateStr,
                status: "reservado",
                waitlistPosition: null,
              }),
            );
            totalGenerated++;
          } else if (!existing) {
            // Check capacity for waitlist — capacity is per the slot's own
            // branch (multi-branch anchors may span sedes with different
            // capacities).
            const activeCount = await this.countActiveBookings(
              sched.id,
              dateStr,
              undefined,
              ctx,
            );
            const maxCapacity = await this.getEffectiveCapacity(
              sched.branchId,
              sched.activityId,
            );

            let status: "reservado" | "lista_espera" = "reservado";
            let waitlistPosition: number | null = null;

            if (activeCount >= maxCapacity) {
              status = "lista_espera";
              const [maxPos] = await this.db
                .select({
                  maxPos: sql<number>`COALESCE(MAX(${schema.bookings.waitlistPosition}), 0)`,
                })
                .from(schema.bookings)
                .where(
                  and(
                    tenantWhere(schema.bookings, ctx),
                    eq(schema.bookings.scheduleId, sched.id),
                    eq(schema.bookings.bookingDate, dateStr),
                    eq(schema.bookings.status, "lista_espera"),
                  ),
                );
              waitlistPosition = (Number(maxPos?.maxPos) ?? 0) + 1;
            }

            await this.db.insert(schema.bookings).values(
              tenantValues(ctx, {
                memberId,
                scheduleId: sched.id,
                bookingDate: dateStr,
                status,
                waitlistPosition,
              }),
            );
            totalGenerated++;
          }
          // else: ya hay una reserva viva o un no_show en el turno — se deja.
        }

        // Move to next week
        current.setUTCDate(current.getUTCDate() + 7);
      }
    }

    this.log.info(
      { subscriptionId, memberId, totalGenerated, holidaysSkipped },
      "Fixed bookings generated",
    );

    return { totalGenerated, holidaysSkipped };
  }

  /**
   * Cancel all future bookings for a subscription's schedule slot IDs.
   * Preserves past bookings (historical records).
   */
  async cancelFutureBookings(
    ctx: TenantContext,
    subscriptionId: number,
  ): Promise<void> {
    // Get schedule IDs from subscription_schedules
    const subSchedules = await this.db
      .select({ scheduleId: schema.subscriptionSchedules.scheduleId })
      .from(schema.subscriptionSchedules)
      .where(
        and(
          tenantWhere(schema.subscriptionSchedules, ctx),
          eq(schema.subscriptionSchedules.subscriptionId, subscriptionId),
        ),
      );

    if (subSchedules.length === 0) return;

    const scheduleIds = subSchedules.map((s) => s.scheduleId);

    // Get the memberId from the subscription
    const [sub] = await this.db
      .select({ userId: schema.subscriptions.userId })
      .from(schema.subscriptions)
      .where(
        and(
          tenantWhere(schema.subscriptions, ctx),
          eq(schema.subscriptions.id, subscriptionId),
        ),
      );

    if (!sub) return;

    const today = new Date().toISOString().split("T")[0];

    // Cancel bookings from today onward — classes haven't started yet,
    // so if a sub is pausing/cancelling/changing today, today's reservation
    // is part of "future" from the member's perspective.
    await this.db
      .update(schema.bookings)
      .set({
        status: "cancelado",
        cancelledAt: new Date(),
        waitlistPosition: null,
      })
      .where(
        and(
          tenantWhere(schema.bookings, ctx),
          eq(schema.bookings.memberId, sub.userId),
          inArray(schema.bookings.scheduleId, scheduleIds),
          sql`${schema.bookings.bookingDate} >= ${today}`,
          sql`${schema.bookings.status} IN ('reservado', 'lista_espera')`,
          // Fase 204 D-18/D-25: el ciclo del plan no toca reservas Wellhub (se gestionan desde Wellhub)
          notWellhubBookingSql(),
        ),
      );

    this.log.info(
      { subscriptionId, scheduleIds, memberId: sub.userId },
      "Future bookings cancelled",
    );
  }

  /**
   * Phase 119 (D-05): validate a trial booking date against the 30-day window.
   *
   * Public so TrialService.reserveTrialSelfService can reuse the SAME date
   * validation (not-past, dayOfWeek, holiday) as member reservations without
   * duplicating the logic — but with a 30-day window instead of +2 days and
   * WITHOUT the subscription check (a freemium has no subscription; that's why
   * reserve-trial is a separate path, not /reserve).
   *
   * Loads the schedule row (timezone + dayOfWeek + branch) and delegates to
   * the shared assertDateWithinWindow helper. Throws NotFoundError if the slot
   * doesn't exist and BadRequestError for any invalid date.
   *
   * Fase 174 (D-02, plan 174-04): `ctx` PRIMERO — trials-service.ts ya lo trae
   * (fase 173) y ahora lo propaga hasta acá, cerrando el deferral documentado
   * en `assertDateWithinWindow` (ya no hace falta el fallback `isNotNull`).
   */
  async validateTrialBookingDate(
    ctx: TenantContext,
    scheduleId: number,
    date: string,
  ): Promise<number> {
    const scheduleRow = await this.getScheduleSlotRaw(ctx, scheduleId);
    if (!scheduleRow) throw new NotFoundError("Horario no encontrado");
    if (!scheduleRow.isActive) {
      throw new BadRequestError(
        scheduleRow.inactiveReason ?? "Este horario no esta activo",
      );
    }
    await this.assertDateWithinWindow(
      scheduleRow,
      date,
      TRIAL_BOOKING_WINDOW_DAYS,
      ctx,
    );
    // Phase 119 (CR-01): return the schedule's branch so the self-service trial
    // path can assert it matches the chosen branch (cross-sede coherence). The
    // admin bookTrial path guards this independently via user.branchId.
    return scheduleRow.branchId;
  }

  // ─── Private Helpers ──────────────────────────────────────────────────────

  /**
   * Shared date-window validation for member reservations (+2d) and trials
   * (+30d). Runs four checks in order, all branch-timezone aware:
   *   - date within [today, today + windowDays]
   *   - now is before the activity's booking cutoff (isBeforeCutoff)
   *   - the date's dayOfWeek matches the schedule's dayOfWeek
   *   - the date is not a holiday in the branch's country
   * The subscription check is intentionally NOT here — callers add it as needed.
   */
  private async assertDateWithinWindow(
    scheduleRow: {
      id: number;
      branchId: number;
      branchTimezone: string;
      startTime: string;
      dayOfWeek: number;
      bookingCloseMinutes: number | null;
    },
    date: string,
    windowDays: number,
    // Fase 174 (D-02, plan 174-04): las dos llamadas (reserve() y
    // validateTrialBookingDate()) ya traen ctx real — el fallback isNotNull
    // provisional de la 174-03 se cierra acá (Pattern D solo aplica sin
    // actor, y acá siempre lo hay).
    ctx: TenantContext,
  ): Promise<void> {
    // "today" is evaluated in the branch's timezone so BCN and AR members each
    // see their own day boundary.
    const tz = scheduleRow.branchTimezone;
    const today = todayInTz(tz);
    const maxDate = addDays(today, windowDays);
    if (date < today || date > maxDate) {
      throw new BadRequestError(
        `Solo podes reservar desde hoy hasta ${windowDays} dias en adelante`,
      );
    }

    // Corte de reserva: el de la actividad (activities.booking_close_minutes)
    // o el default global de 5 min. Con corte propio el mensaje lo dice, así
    // el socio entiende por qué no puede reservar una clase que todavía no
    // empezó. Sin corte propio se mantiene el mensaje de siempre.
    const bookingCloseMinutes = effectiveBookingCloseMinutes(
      scheduleRow.bookingCloseMinutes,
    );
    if (
      !this.isBeforeCutoff(scheduleRow.startTime, date, tz, bookingCloseMinutes)
    ) {
      const classStarted = !this.isBeforeCutoff(
        scheduleRow.startTime,
        date,
        tz,
        0,
      );
      throw new BadRequestError(
        scheduleRow.bookingCloseMinutes === null || classStarted
          ? "Este horario ya paso"
          : `Las reservas de esta clase cierran ${bookingCloseMinutes} minutos antes del inicio`,
      );
    }

    // dayOfWeek match (noon UTC to avoid timezone shifts)
    const dateObj = new Date(date + "T12:00:00Z");
    const dateDay = dateObj.getUTCDay(); // 0=Sun, 1=Mon, ..., 6=Sat
    const isoDayOfWeek = dateDay === 0 ? 7 : dateDay; // Convert to ISO (1=Mon, 7=Sun)
    if (isoDayOfWeek !== scheduleRow.dayOfWeek) {
      throw new BadRequestError("La fecha no corresponde al dia del horario");
    }

    // Holiday check
    const [branch] = await this.db
      .select({ country: schema.branches.country })
      .from(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, scheduleRow.branchId),
        ),
      );

    if (branch) {
      const [holiday] = await this.db
        .select({ id: schema.holidays.id })
        .from(schema.holidays)
        .where(
          and(
            tenantWhere(schema.holidays, ctx),
            eq(schema.holidays.country, branch.country),
            eq(schema.holidays.date, date),
          ),
        )
        .limit(1);

      if (holiday) {
        throw new BadRequestError("Este dia esta cancelado por feriado");
      }
    }

    // Per-date cancellation (schedule_exceptions): the slot runs every other
    // week but NOT on this date. Mirrors the inactiveReason UX — the admin's
    // reason (when present) is the message the member sees.
    const exception = await getScheduleException(
      ctx,
      scheduleRow.id,
      date,
      this.db,
    );
    if (exception) {
      throw new BadRequestError(
        exception.reason ?? "La clase de este dia fue cancelada",
      );
    }
  }

  /**
   * True while "now" is at least `minutesBefore` minutes before the class start.
   * Shared by the booking cutoff (activity's booking_close_minutes, default 5)
   * and the cancellation cutoff (cancel_close_minutes, default 20).
   * `tz` is the branch's IANA timezone — required for DST-correct cutoffs
   * across branches in different regions.
   */
  private isBeforeCutoff(
    scheduleStartTime: string,
    bookingDate: string,
    tz: string,
    minutesBefore: number,
  ): boolean {
    const now = new Date();
    const classTime = buildClassDateTime(bookingDate, scheduleStartTime, tz);
    const cutoff = new Date(classTime.getTime() - minutesBefore * 60 * 1000);
    return now <= cutoff;
  }

  /**
   * Promote first waitlisted booking to confirmed and reorder positions.
   *
   * Público desde la integración Wellhub: la cancelación de una reserva
   * Wellhub libera cupo y debe promover la lista de espera igual que una
   * cancelación de socio.
   */
  async promoteWaitlist(
    scheduleId: number,
    bookingDate: string,
    // Fase 174 (D-02, plan 174-03): OPCIONAL al final — callers dentro de
    // este archivo (cancel/adminRemoveBooking) ya lo traen; los callers de
    // Wellhub (wellhub/service.ts) todavía no resuelven ctx en ese camino, así
    // que quedan con el fallback isNotNull hasta su propia migración (fuera
    // de 174-03, esos archivos no están en files_modified de este plan).
    ctx?: TenantContext,
  ): Promise<void> {
    const promoted = await this.db.transaction(async (tx) => {
      // Fase 174.1-05b: filtro INLINE en cada `.where()` (no una variable
      // `tenantFilter` extraída) — el lint juzga por statement (PATTERNS
      // §2.6, mismo idioma que `resolveScheduleKind` en attendance/service.ts),
      // y una variable compartida entre las 4 queries de abajo dejaría cada
      // una sin el marcador `tenantWhere(`/`.tenantId` en su propio texto.
      // Find the first waitlisted booking (lowest position)
      const [first] = await tx
        .select({
          id: schema.bookings.id,
          memberId: schema.bookings.memberId,
          waitlistPosition: schema.bookings.waitlistPosition,
        })
        .from(schema.bookings)
        .where(
          and(
            ctx
              ? tenantWhere(schema.bookings, ctx)
              : isNotNull(schema.bookings.tenantId),
            eq(schema.bookings.scheduleId, scheduleId),
            eq(schema.bookings.bookingDate, bookingDate),
            eq(schema.bookings.status, "lista_espera"),
          ),
        )
        .orderBy(asc(schema.bookings.waitlistPosition))
        .limit(1);

      if (!first) return null;

      // Promote to reservado
      await tx
        .update(schema.bookings)
        .set({ status: "reservado", waitlistPosition: null })
        .where(
          and(
            ctx
              ? tenantWhere(schema.bookings, ctx)
              : isNotNull(schema.bookings.tenantId),
            eq(schema.bookings.id, first.id),
          ),
        );

      // Reorder remaining waitlist positions
      const remaining = await tx
        .select({
          id: schema.bookings.id,
          waitlistPosition: schema.bookings.waitlistPosition,
        })
        .from(schema.bookings)
        .where(
          and(
            ctx
              ? tenantWhere(schema.bookings, ctx)
              : isNotNull(schema.bookings.tenantId),
            eq(schema.bookings.scheduleId, scheduleId),
            eq(schema.bookings.bookingDate, bookingDate),
            eq(schema.bookings.status, "lista_espera"),
          ),
        )
        .orderBy(asc(schema.bookings.waitlistPosition));

      for (let i = 0; i < remaining.length; i++) {
        await tx
          .update(schema.bookings)
          .set({ waitlistPosition: i + 1 })
          .where(
            and(
              ctx
                ? tenantWhere(schema.bookings, ctx)
                : isNotNull(schema.bookings.tenantId),
              eq(schema.bookings.id, remaining[i].id),
            ),
          );
      }

      this.log.info(
        { scheduleId, bookingDate, promotedBookingId: first.id },
        "Waitlist member promoted",
      );

      return { bookingId: first.id, memberId: first.memberId };
    });

    // Notify the promoted member outside the transaction so a notification
    // failure never rolls back the promotion itself.
    if (promoted) {
      try {
        await this.notificationService.queueNotification({
          userId: promoted.memberId,
          templateKey: "waitlist_promoted",
        });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Unknown error";
        this.log.error(
          { err: message, ...promoted, scheduleId, bookingDate },
          "Failed to queue waitlist promotion notification",
        );
      }
    }
  }

  /**
   * Count active (slot-occupying) bookings for a schedule+date.
   * Includes reservado, qr_escaneado, and confirmado.
   *
   * Público desde la integración Wellhub: es la fuente única del
   * total_booked que se publica en los slots de Wellhub.
   */
  async countActiveBookings(
    scheduleId: number,
    date: string,
    db?: MySql2Database<typeof schema>,
    // Fase 174 (D-02, plan 174-03): OPCIONAL al final — callers internos ya
    // migrados de este archivo lo pasan; los callers de Wellhub
    // (wellhub/service.ts, wellhub/sync-service.ts) todavía no resuelven ctx
    // en todos sus caminos, así que quedan con el fallback isNotNull hasta
    // su propia migración (fuera de 174-03, esos archivos no están en
    // files_modified de este plan).
    ctx?: TenantContext,
  ): Promise<number> {
    const q = db ?? this.db;
    const [result] = await q
      .select({ count: sql<number>`COUNT(*)` })
      .from(schema.bookings)
      .where(
        and(
          ctx
            ? tenantWhere(schema.bookings, ctx)
            : isNotNull(schema.bookings.tenantId),
          eq(schema.bookings.scheduleId, scheduleId),
          eq(schema.bookings.bookingDate, date),
          sql`${schema.bookings.status} IN ('reservado', 'qr_escaneado', 'confirmado')`,
          // Phase 102: trial bookings do NOT consume schedule capacity.
          eq(schema.bookings.isTrial, false),
        ),
      );

    return Number(result?.count ?? 0);
  }

  /**
   * Count a member's active bookings in a Mon-Sat range.
   * Fase 161: las reservas sobre actividades ESPECIALES se excluyen — no cuentan
   * contra el límite semanal del plan regular (su cupo lo lleva el pase). Así una
   * reserva especial anterior en la semana no le come el cupo a las regulares.
   */
  private async countWeeklyBookings(
    ctx: TenantContext,
    memberId: number,
    monday: string,
    saturday: string,
  ): Promise<number> {
    const [result] = await this.db
      .select({ count: sql<number>`COUNT(*)` })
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
          sql`${schema.bookings.status} IN ('reservado', 'qr_escaneado', 'confirmado')`,
          sql`${schema.bookings.bookingDate} >= ${monday}`,
          sql`${schema.bookings.bookingDate} <= ${saturday}`,
          eq(schema.activities.isSpecial, false),
          // Fase 204 D-18: las reservas Wellhub no consumen el plan del socio
          notWellhubBookingSql(),
        ),
      );

    return Number(result?.count ?? 0);
  }

  /**
   * Get the classesPerWeek limit for a member's active subscription plan.
   * Returns null if unlimited.
   *
   * Fase 173 (D-13, cascada mecánica): `ctx` PRIMERO, solo para reenviar a
   * `getMemberSubscription` — sus dos llamadores (`reserve`, `adminAddBooking`)
   * ya lo resuelven (plan 173-07).
   */
  private async getMemberClassesPerWeek(
    ctx: TenantContext,
    memberId: number,
  ): Promise<number | null> {
    const subscription = await this.subscriptionService.getMemberSubscription(
      ctx,
      memberId,
    );
    if (!subscription) return null;

    const [plan] = await this.db
      .select({ classesPerWeek: schema.subscriptionPlans.classesPerWeek })
      .from(schema.subscriptionPlans)
      .where(
        and(
          tenantWhere(schema.subscriptionPlans, ctx),
          eq(schema.subscriptionPlans.id, subscription.planId),
        ),
      );

    return plan?.classesPerWeek ?? null;
  }

  /**
   * Return the set of scheduleIds that are the fixed slots of a subscription.
   *
   * Fase 174.1-05b: `ctx` REQUERIDO — su único caller (`reserve`) ya lo trae.
   */
  private async getFixedScheduleIdsForSubscription(
    ctx: TenantContext,
    subscriptionId: number,
  ): Promise<Set<number>> {
    const rows = await this.db
      .select({ scheduleId: schema.subscriptionSchedules.scheduleId })
      .from(schema.subscriptionSchedules)
      .where(
        and(
          tenantWhere(schema.subscriptionSchedules, ctx),
          eq(schema.subscriptionSchedules.subscriptionId, subscriptionId),
        ),
      );
    return new Set(rows.map((r) => r.scheduleId));
  }

  /**
   * Compute the current 30-day bonus period anchored on subscription.startDate.
   * periodStart/periodEnd are YYYY-MM-DD, inclusive of periodStart and exclusive
   * of periodEnd (i.e. periodEnd is the start of the NEXT period).
   */
  private computeBonusUsageWindow(subscriptionStartDate: string): {
    used: number;
    limit: number;
    periodStart: string;
    periodEnd: string;
  } {
    const BONUS_LIMIT = 2;
    const BONUS_PERIOD_DAYS = 30;
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    const start = new Date(subscriptionStartDate + "T00:00:00Z");
    const msSinceStart = today.getTime() - start.getTime();
    const daysSinceStart = Math.floor(msSinceStart / (1000 * 60 * 60 * 24));
    const periodIndex = Math.max(
      0,
      Math.floor(daysSinceStart / BONUS_PERIOD_DAYS),
    );

    const periodStartDate = new Date(start);
    periodStartDate.setUTCDate(
      periodStartDate.getUTCDate() + periodIndex * BONUS_PERIOD_DAYS,
    );
    const periodEndDate = new Date(periodStartDate);
    periodEndDate.setUTCDate(periodEndDate.getUTCDate() + BONUS_PERIOD_DAYS);

    return {
      used: 0, // filled in by caller
      limit: BONUS_LIMIT,
      periodStart: periodStartDate.toISOString().split("T")[0],
      periodEnd: periodEndDate.toISOString().split("T")[0],
    };
  }

  /**
   * Count active bonus bookings (scheduleId not in fixed schedules) for a
   * member's subscription within [periodStart, periodEnd).
   */
  /**
   * Fase 161 (D-06): días de ventana de anticipación para una actividad especial
   * = días desde hoy (zona de la sede) hasta el fin del período del pase. Nunca
   * más corta que la ventana estándar del member (Math.max). Sin endDate (pase
   * sin vencimiento) cae al fallback de 30 días. `today`/`endDate` son cadenas
   * zero-padded YYYY-MM-DD, así que el diff en UTC es estable.
   */
  private computeSpecialWindowDays(
    endDate: string | null,
    today: string,
  ): number {
    if (!endDate) return TRIAL_BOOKING_WINDOW_DAYS;
    const todayMs = Date.parse(today + "T00:00:00Z");
    const endMs = Date.parse(endDate + "T00:00:00Z");
    const diffDays = Math.floor((endMs - todayMs) / 86_400_000);
    return Math.max(diffDays, MEMBER_BOOKING_WINDOW_DAYS);
  }

  /**
   * Fase 161 (D-04): cuenta las reservas futuras PENDIENTES del member sobre
   * actividades especiales (status reservado/lista_espera, fecha >= fromDate,
   * JOIN a activities.is_special). qr_escaneado/confirmado ya descontaron
   * classesRemaining en el check-in, así que se excluyen para no doble-contar.
   * Solo cuentan las de la MISMA línea (2026-09-29): las reservas de yoga no
   * comprometen el saldo del pase de Aura ni al revés.
   */
  // Fase 174.1-05b: `ctx` REQUERIDO — su único caller (`reserve`) ya lo trae.
  // Fase 194 Pitfall 10: generalizado (antes solo especiales) con `isSpecial`
  // para contar también las reservas REGULARES pendientes de un invitado.
  private async countFuturePendingBookings(
    ctx: TenantContext,
    memberId: number,
    fromDate: string,
    isSpecial: boolean,
    specialLine: string | null,
  ): Promise<number> {
    const [result] = await this.db
      .select({ count: sql<number>`COUNT(*)` })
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
          sql`${schema.bookings.status} IN ('reservado', 'lista_espera')`,
          gte(schema.bookings.bookingDate, fromDate),
          sameActivityKindSql(isSpecial, specialLine),
          // Fase 204 D-18: las reservas Wellhub no consumen el plan del socio
          notWellhubBookingSql(),
        ),
      );
    return Number(result?.count ?? 0);
  }

  // Fase 174.1-05b: `ctx` REQUERIDO — sus dos callers (`reserve`, `getBonusUsage`)
  // ya lo traen.
  private async countBonusBookings(
    ctx: TenantContext,
    memberId: number,
    subscriptionId: number,
    periodStart: string,
    periodEnd: string,
  ): Promise<number> {
    const [result] = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(schema.bookings)
      .where(
        and(
          tenantWhere(schema.bookings, ctx),
          eq(schema.bookings.memberId, memberId),
          sql`${schema.bookings.status} IN ('reservado', 'qr_escaneado', 'confirmado', 'lista_espera')`,
          sql`${schema.bookings.bookingDate} >= ${periodStart}`,
          sql`${schema.bookings.bookingDate} < ${periodEnd}`,
          sql`${schema.bookings.scheduleId} NOT IN (
            SELECT schedule_id FROM subscription_schedules
            WHERE subscription_id = ${subscriptionId} AND tenant_id = ${ctx.tenantId}
          )`,
          // Fase 204 D-18: las reservas Wellhub no consumen el plan del socio
          notWellhubBookingSql(),
        ),
      );
    return Number(result?.count ?? 0);
  }

  /**
   * Public: return the member's current bonus-class usage for their active
   * subscription. Returns { applicable: false } when the mechanic doesn't
   * apply (no active subscription, or plan is not fixed).
   *
   * Fase 173 (D-13, cascada mecánica): `ctx` PRIMERO, solo para reenviar a
   * `getMemberSubscription`.
   */
  async getBonusUsage(
    ctx: TenantContext,
    memberId: number,
  ): Promise<{
    applicable: boolean;
    used?: number;
    limit?: number;
    periodStart?: string;
    periodEnd?: string;
  }> {
    const subscription = await this.subscriptionService.getMemberSubscription(
      ctx,
      memberId,
    );
    if (!subscription) return { applicable: false };

    const plan = await this.subscriptionService.getPlanById(
      ctx,
      subscription.planId,
    );
    if (plan?.bookingMode !== "fixed") return { applicable: false };

    const window = this.computeBonusUsageWindow(subscription.startDate);
    const used = await this.countBonusBookings(
      ctx,
      memberId,
      subscription.id,
      window.periodStart,
      window.periodEnd,
    );
    return {
      applicable: true,
      used,
      limit: window.limit,
      periodStart: window.periodStart,
      periodEnd: window.periodEnd,
    };
  }

  /**
   * Phase 155-01 (D-06/D-07, HOR-03): effective per-slot capacity =
   * `activity.maxCapacity ?? branch.maxCapacity ?? 22`. NULL on the activity
   * inherits the branch cap. The check stays PER SLOT (each simultaneous class
   * has its own cap) — the branch cap is a per-class default, not a building
   * ceiling.
   */
  private async getEffectiveCapacity(
    branchId: number,
    activityId: number,
  ): Promise<number> {
    // WR-02: single source of truth for the effective-cap rule lives in
    // ./capacity so booking checks, slot detail and the weekly grid can't drift.
    return resolveSlotCapacity(this.db, branchId, activityId);
  }

  /**
   * Get a raw schedule row joined with its branch timezone.
   * Timezone is loaded here so callers can validate booking/cancel windows
   * in the branch's local time without a second query.
   *
   * Fase 174.1-05b: `ctx` REQUERIDO — sus 9 callers dentro de este archivo ya
   * lo traen (los dos últimos, `cancelAllFutureBookingsForSchedule` y
   * `restoreCancelledBookingsForSchedule`, lo threadearon en este mismo plan).
   */
  private async getScheduleSlotRaw(
    ctx: TenantContext,
    scheduleId: number,
  ): Promise<{
    id: number;
    branchId: number;
    branchTimezone: string;
    activityId: number;
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    isActive: boolean;
    inactiveReason: string | null;
    // ACT-02 (fase 161): flag de gating resuelto server-side vía JOIN a
    // activities. Contrato que consume el gating de reserva (Plan 06) — se
    // deriva de la actividad, nunca del request (T-161-11).
    isSpecial: boolean;
    // Línea del pase especial (2026-09-29), también resuelta server-side.
    specialLine: string | null;
    // Cortes por actividad (0326). NULL = default global (booking-constants).
    bookingCloseMinutes: number | null;
    cancelCloseMinutes: number | null;
  } | null> {
    const [row] = await this.db
      .select({
        id: schema.schedules.id,
        branchId: schema.schedules.branchId,
        branchTimezone: schema.branches.timezone,
        activityId: schema.schedules.activityId,
        dayOfWeek: schema.schedules.dayOfWeek,
        startTime: schema.schedules.startTime,
        endTime: schema.schedules.endTime,
        isActive: schema.schedules.isActive,
        inactiveReason: schema.schedules.inactiveReason,
        isSpecial: schema.activities.isSpecial,
        specialLine: schema.activities.specialLine,
        bookingCloseMinutes: schema.activities.bookingCloseMinutes,
        cancelCloseMinutes: schema.activities.cancelCloseMinutes,
      })
      .from(schema.schedules)
      .innerJoin(
        schema.branches,
        eq(schema.branches.id, schema.schedules.branchId),
      )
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

    if (!row) return null;
    return row;
  }

  /**
   * Get a booking record with joins (for response).
   *
   * Fase 173 (D-02, plan 173-07): `ctx` PRIMERO, filtra el join a `users`.
   */
  private async getBookingRecord(
    ctx: TenantContext,
    bookingId: number,
  ): Promise<BookingRecord | null> {
    const [row] = await this.db
      .select({
        id: schema.bookings.id,
        memberId: schema.bookings.memberId,
        memberFirstName: schema.users.firstName,
        memberLastName: schema.users.lastName,
        scheduleId: schema.bookings.scheduleId,
        activityName: schema.activities.name,
        dayOfWeek: schema.schedules.dayOfWeek,
        startTime: schema.schedules.startTime,
        bookingDate: schema.bookings.bookingDate,
        status: schema.bookings.status,
        waitlistPosition: schema.bookings.waitlistPosition,
        bookedAt: schema.bookings.bookedAt,
        cancelledAt: schema.bookings.cancelledAt,
        isTrial: schema.bookings.isTrial,
        isSpecial: schema.activities.isSpecial,
        specialLine: schema.activities.specialLine,
      })
      .from(schema.bookings)
      .innerJoin(
        schema.users,
        and(
          tenantWhere(schema.users, ctx),
          eq(schema.users.id, schema.bookings.memberId),
        ),
      )
      .innerJoin(
        schema.schedules,
        eq(schema.schedules.id, schema.bookings.scheduleId),
      )
      .innerJoin(
        schema.activities,
        eq(schema.activities.id, schema.schedules.activityId),
      )
      .where(eq(schema.bookings.id, bookingId));

    if (!row) return null;
    return this.mapBookingRow(row);
  }

  /**
   * Map a raw booking join row to BookingRecord.
   */
  private mapBookingRow(row: {
    id: number;
    memberId: number;
    memberFirstName: string | null;
    memberLastName: string | null;
    scheduleId: number;
    activityName: string;
    dayOfWeek: number;
    startTime: string;
    bookingDate: string;
    status: string;
    waitlistPosition: number | null;
    bookedAt: Date;
    cancelledAt: Date | null;
    isTrial: boolean;
    isSpecial: boolean;
    specialLine: string | null;
  }): BookingRecord {
    return {
      id: row.id,
      memberId: row.memberId,
      memberName: [row.memberFirstName, row.memberLastName]
        .filter(Boolean)
        .join(" "),
      scheduleId: row.scheduleId,
      activityName: row.activityName,
      dayOfWeek: row.dayOfWeek,
      startTime: row.startTime,
      bookingDate: row.bookingDate,
      status: row.status as BookingStatus,
      waitlistPosition: row.waitlistPosition,
      bookedAt: row.bookedAt.toISOString(),
      cancelledAt: row.cancelledAt?.toISOString() ?? null,
      isTrial: row.isTrial,
      // These callsites (single-booking lookups) don't render the admin slot
      // roster, so neither the member profile nor createdAt is joined —
      // segment/seniority stay null (Phase 136 D-12: avatar dropped).
      segment: null,
      seniority: null,
      endDate: null,
      isSpecial: row.isSpecial,
      specialLine: row.specialLine ?? null,
      // No roster acá (single-booking lookup) — ver BookingRecord.memberBranchId.
      memberBranchId: null,
      memberBranchName: null,
    };
  }
}

/**
 * Corre el INSERT de una reserva y traduce el choque con el índice único de
 * reserva viva (`idx_bookings_member_schedule_date_active`, mig 0360) a un 409.
 * Pasa cuando llegan dos pedidos iguales casi juntos: los dos ven "no hay
 * duplicado" y el segundo INSERT choca. Sin esto era un 500 en Sentry aunque
 * la reserva quedaba hecha (alumno 300, 2026-12-07, doble toque en iOS).
 * Ese índice es el único UNIQUE de `bookings` además de la PK.
 */
async function conflictOnDuplicateSlot<T>(
  message: string,
  run: () => Promise<T>,
): Promise<T> {
  try {
    return await run();
  } catch (err: unknown) {
    if (isDuplicateKeyError(err).isDuplicate) throw new ConflictError(message);
    throw err;
  }
}
