/**
 * Schedule Service
 *
 * Business logic for schedule management: CRUD, weekly grid with
 * booking counts and holiday overlays, slot detail, seed defaults.
 *
 * Booking lifecycle extracted to BookingService.
 * Activity CRUD extracted to ActivityService.
 * Holiday management extracted to HolidayService.
 */

import { MySql2Database } from "drizzle-orm/mysql2";
import { alias } from "drizzle-orm/mysql-core";
import {
  eq,
  and,
  sql,
  inArray,
  gte,
  lte,
  lt,
  gt,
  ne,
  isNull,
  type SQL,
} from "drizzle-orm";
import type { FastifyBaseLogger } from "fastify";
import * as schema from "../../db/schema";
import { addDays, computeSeniority, todayInTz } from "../shared/date-utils";
import { memberCoveredUntilSql } from "../shared/covered-until";
import { isWellhubBookingSource } from "../shared/wellhub-sources";
import {
  tenantWhere,
  tenantValues,
  type TenantContext,
} from "../shared/tenant";
import { dateToWeekNumber } from "../shared/week-dates";
import { DAY_OF_WEEK_MAP } from "../shared/training-constants";
import {
  firstNameOnly,
  getEffectiveRosterCells,
  slotFromStartTime,
} from "../ratings/roster-attribution";
import { deriveActivityLabel } from "./derived-label";
import {
  getDerivedLabelDescriptions,
  type DerivedLabelMode,
} from "./label-descriptions";
import type {
  ScheduleSlot,
  WeeklySlotView,
  BookingRecord,
  BookingStatus,
  HolidayRecord,
  SlotDetailView,
  SlotMemberView,
  SlotMemberStatus,
  DayOfWeek,
} from "./types";
import {
  BadRequestError,
  NotFoundError,
  ConflictError,
} from "../shared/errors";
import { HolidayService } from "./holiday-service";
import { loadInvitationRosterTags } from "../referrals/invitation-roster-tag";
import { buildAccionables } from "../accionables/build";
import type { AccionableRosterEntry } from "../accionables/facts";
import { shownAuraByUsers } from "../aura/earned";
import { dedupeRosterRows } from "./roster-dedupe";
import {
  getEffectiveCapacity,
  resolveEffectiveCapacity,
  MAX_TRIALS_PER_SLOT,
} from "./capacity";
import {
  getScheduleException,
  type ScheduleExceptionRow,
} from "./schedule-exceptions";

/**
 * Fase 222 (DP-2): estados de reserva que entran en los grupos de accionables del
 * profe. La lista de espera y las canceladas quedan afuera.
 */
const ACCIONABLE_ROSTER_STATUSES: readonly string[] = [
  "reservado",
  "qr_escaneado",
  "confirmado",
];

/**
 * Fase 214 (D-59, D-68): condicion compartida de "reserva vigente" para los
 * numeros de anotados. Reserva en estado vigente de una cuenta NO borrada.
 * Quien la usa une `users` (con su `tenantWhere`) y agrega el
 * `tenantWhere(schema.bookings, ctx)` en su propio `.where()`. La card de la
 * grilla (`getWeeklyGrid`) y la lista de anotados (`countSlotBookings`) salen
 * de esta misma condicion, asi el numero de la card y el total de la lista no
 * pueden diferir.
 */
export function vigentSlotBookingCondition(): SQL {
  /* tenant-safe: fragmento de WHERE que solo nombra columnas, no lee filas. Quien lo usa lo combina SIEMPRE con tenantWhere(schema.bookings, ctx) y el join a users con tenantWhere(schema.users, ctx) (getWeeklyGrid y countSlotBookings) */
  return and(
    sql`${schema.bookings.status} IN ('reservado', 'qr_escaneado', 'confirmado')`,
    isNull(schema.users.deletedAt),
  ) as SQL;
}

/**
 * Total de reservas vigentes no-trial de VARIOS horarios en una fecha, por
 * horario (incluye Wellhub, excluye cuentas borradas). Un horario sin reservas
 * no va en el Map. Una sola consulta agrupada: la usa la lista del dia
 * (`getDayAttendees`) y, con un solo id, `countSlotBookings`.
 */
export async function countSlotBookingsBySchedule(
  db: MySql2Database<typeof schema>,
  ctx: TenantContext,
  scheduleIds: readonly number[],
  date: string,
): Promise<Map<number, number>> {
  const totals = new Map<number, number>();
  if (scheduleIds.length === 0) return totals;
  const rows = await db
    .select({
      scheduleId: schema.bookings.scheduleId,
      total: sql<number>`COUNT(*)`,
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
        tenantWhere(schema.bookings, ctx),
        inArray(schema.bookings.scheduleId, [...scheduleIds]),
        eq(schema.bookings.bookingDate, date),
        eq(schema.bookings.isTrial, false),
        vigentSlotBookingCondition(),
      ),
    )
    .groupBy(schema.bookings.scheduleId);
  for (const row of rows) totals.set(row.scheduleId, Number(row.total ?? 0));
  return totals;
}

/**
 * Total de reservas vigentes no-trial de un horario en una fecha (incluye
 * Wellhub, excluye cuentas borradas). Es el mismo numero que `bookedCount` de
 * la grilla semanal.
 */
export async function countSlotBookings(
  db: MySql2Database<typeof schema>,
  ctx: TenantContext,
  scheduleId: number,
  date: string,
): Promise<number> {
  const totals = await countSlotBookingsBySchedule(db, ctx, [scheduleId], date);
  return totals.get(scheduleId) ?? 0;
}

export class SchedulingService {
  constructor(
    private db: MySql2Database<typeof schema>,
    private log: FastifyBaseLogger,
    private holidayService: HolidayService,
  ) {}

  // ─── Schedules ────────────────────────────────────────────────────────────

  /**
   * Create a schedule slot.
   * Validates branch (not virtual), activity, and prevents duplicates.
   *
   * Fase 174 (D-02, plan 174-04): `ctx` PRIMERO, filtra branch/activity y
   * estampa `tenantId` en el insert.
   */
  async createSchedule(
    ctx: TenantContext,
    branchId: number,
    activityId: number,
    dayOfWeek: DayOfWeek,
    startTime: string,
    endTime: string,
  ): Promise<ScheduleSlot> {
    // Validate branch
    const [branch] = await this.db
      .select({
        id: schema.branches.id,
        name: schema.branches.name,
        isVirtual: schema.branches.isVirtual,
      })
      .from(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, branchId),
        ),
      );

    if (!branch) throw new NotFoundError("Sede no encontrada");
    if (branch.isVirtual) {
      throw new BadRequestError(
        "No se pueden crear horarios para una sede virtual",
      );
    }

    // Validate activity
    const [activity] = await this.db
      .select({ id: schema.activities.id, name: schema.activities.name })
      .from(schema.activities)
      .where(
        and(
          tenantWhere(schema.activities, ctx),
          eq(schema.activities.id, activityId),
        ),
      );

    if (!activity) throw new NotFoundError("Actividad no encontrada");

    // Phase 113 (D-10/11/12): validate input range and detect interval
    // overlap (not just exact-startTime duplicate). Both startTime and
    // endTime are "HH:MM" strings (validated by createScheduleSchema regex)
    // so lexicographic comparison matches numeric ordering. Back-to-back
    // slots (10-11 and 11-12) are NOT considered an overlap because the
    // strict-inequality comparison ([a.start, a.end) intersects [b.start,
    // b.end) iff a.start < b.end AND a.end > b.start) returns false on the
    // shared boundary. Inactive slots are excluded so historic rows (e.g.
    // a closed 10am slot) don't block reusing the same time window.
    if (endTime <= startTime) {
      throw new BadRequestError("La hora de fin debe ser posterior al inicio");
    }

    // Phase 155-01 (D-01, HOR-01): the overlap is re-scoped by activity — two
    // slots of DIFFERENT activities can coexist in the same branch/day/hour
    // (musculacion convive con actividades especiales); only two slots of the
    // SAME activity overlapping remain a conflict.
    const overlapping = await this.findOverlappingSchedule(ctx, {
      branchId,
      dayOfWeek,
      activityId,
      startTime,
      endTime,
    });

    if (overlapping) {
      throw new ConflictError(
        `Ya existe un horario de ${activity.name} ${overlapping.startTime}-${overlapping.endTime} que se solapa en esta sede y dia`,
      );
    }

    const result = await this.db.insert(schema.schedules).values(
      tenantValues(ctx, {
        branchId,
        activityId,
        dayOfWeek,
        startTime,
        endTime,
      }),
    );

    const id = Number(result[0].insertId);
    const slot = await this.getScheduleSlot(ctx, id);
    if (!slot) throw new Error("Failed to retrieve newly created schedule");
    return slot;
  }

  /**
   * Get the weekly grid for a branch with booking counts and holiday info.
   * weekStartDate is a Monday ISO date (YYYY-MM-DD).
   *
   * Fase 174 (D-02, plan 174-04): `ctx` PRIMERO, filtra branch/schedules/
   * exceptions/bookings y se propaga a `holidayService.getHolidaysForWeek`.
   */
  async getWeeklyGrid(
    ctx: TenantContext,
    branchId: number,
    weekStartDate: string,
    includeInactive = false,
  ): Promise<{
    slots: WeeklySlotView[];
    holidays: HolidayRecord[];
    branchTimezone: string;
  }> {
    // Get branch for capacity, country, and timezone (passed back to clients
    // so they can render class times in the branch's local time).
    const [branch] = await this.db
      .select({
        maxCapacity: schema.branches.maxCapacity,
        country: schema.branches.country,
        timezone: schema.branches.timezone,
      })
      .from(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, branchId),
        ),
      );

    if (!branch) throw new NotFoundError("Sede no encontrada");

    const maxCapacity = branch.maxCapacity;

    // Schedule filter: members only see active slots (otherwise their grid
    // would surface classes they can't book). Admins pass includeInactive=true
    // so they can see deactivated slots and reactivate them from the same UI.
    const scheduleFilter = includeInactive
      ? and(
          tenantWhere(schema.schedules, ctx),
          eq(schema.schedules.branchId, branchId),
        )
      : and(
          tenantWhere(schema.schedules, ctx),
          eq(schema.schedules.branchId, branchId),
          eq(schema.schedules.isActive, true),
        );

    const slotCoach = alias(schema.users, "slot_coach");
    const scheduleRows = await this.db
      .select({
        id: schema.schedules.id,
        branchId: schema.schedules.branchId,
        branchName: schema.branches.name,
        activityId: schema.schedules.activityId,
        activityName: schema.activities.name,
        // Fase 180 Plan 10 (RES-05, D-23): descripción de la actividad REAL,
        // usada cuando NO hubo relabel (ver label-descriptions.ts para el
        // caso derivado).
        description: schema.activities.description,
        // Phase 155-01 (D-06/D-07): per-slot effective capacity source.
        activityMaxCapacity: schema.activities.maxCapacity,
        // Phase 162-01 (APP-01): special-activity flag for the member badge.
        isSpecial: schema.activities.isSpecial,
        specialLine: schema.activities.specialLine,
        // 2026-09-29: profe propio del horario (pisa al del turno).
        coachUserId: schema.schedules.coachUserId,
        slotCoachFirstName: slotCoach.firstName,
        dayOfWeek: schema.schedules.dayOfWeek,
        startTime: schema.schedules.startTime,
        endTime: schema.schedules.endTime,
        isActive: schema.schedules.isActive,
        inactiveReason: schema.schedules.inactiveReason,
        deactivatedAt: schema.schedules.deactivatedAt,
        deletedFrom: schema.schedules.deletedFrom,
      })
      .from(schema.schedules)
      .innerJoin(
        schema.branches,
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, schema.schedules.branchId),
        ),
      )
      .innerJoin(
        schema.activities,
        and(
          tenantWhere(schema.activities, ctx),
          eq(schema.activities.id, schema.schedules.activityId),
        ),
      )
      .leftJoin(
        slotCoach,
        and(
          tenantWhere(slotCoach, ctx),
          eq(slotCoach.id, schema.schedules.coachUserId),
        ),
      )
      .where(scheduleFilter)
      .orderBy(schema.schedules.dayOfWeek, schema.schedules.startTime);

    // Get holidays for the week. weekRangeEnd covers the full Mon-Sun span
    // used by the bookings query below; the holiday helper still gets the
    // start since it computes its own range internally.
    const weekRangeEnd = addDays(weekStartDate, 6); // Sunday inclusive
    const holidaysInWeek = await this.holidayService.getHolidaysForWeek(
      ctx,
      branch.country,
      weekStartDate,
    );
    const holidayDates = new Set(holidaysInWeek.map((h) => h.date));

    // Phase 159-06 (D-15/D-17, anti Pitfall 5): modo aprobado por dia de la
    // semana SPOM, en UNA sola query cargada en un Map antes del loop de
    // slots (mismo patron que bookingCountMap/holidayDates, nunca dentro del
    // for). Solo sesiones de la plani regular (goal_plan_type IS NULL) y ya
    // aprobadas cuentan para la etiqueta visible. `scheduling` todavia no
    // llego a su fase de adopcion de tenancy (doc 03 §3: los services
    // mantienen su firma actual hasta esa fase) -- el resto del archivo
    // esta grandfathered en el allowlist con el mismo patron no-strict,
    // single-tenant activo hoy.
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
    const modeByDay = new Map(modeRows.map((r) => [r.day, r.sessionMode]));

    // Fase 180 Plan 10 (RES-05, D-23): descripciones de las etiquetas
    // derivadas (Combos/Técnica), UNA sola query por llamada — igual que
    // modeByDay/bookingCountMap/holidayDates, nunca dentro del loop de slots.
    const derivedDescriptions = await getDerivedLabelDescriptions(this.db, ctx);

    // App 1.7.9 (reservas: profe por turno): profe efectivo por (día, turno)
    // para la semana pedida, UNA sola query batch (mismo patrón que
    // modeByDay/derivedDescriptions/holidayDates) — reusa la fuente única de
    // la regla effective-dated (ver ratings/roster-attribution.ts), no la
    // reimplementa acá.
    const rosterCells = await getEffectiveRosterCells(
      this.db,
      ctx,
      branchId,
      weekStartDate,
    );
    const coachFirstNameByDaySlot = new Map<string, string | null>();
    for (const cell of rosterCells) {
      const key = `${cell.dayOfWeek}|${cell.slot}`;
      coachFirstNameByDaySlot.set(key, firstNameOnly(cell.firstName));
    }

    // Batch-fetch confirmed booking counts (single GROUP BY instead of N+1).
    // Phase 102-06: compute bookedCount (non-trials, drives capacity) and
    // trialCount (trials walking in, displayed separately) in one query —
    // a conditional COUNT lets us keep the single round-trip.
    //
    // The bookingDate filter is essential: without it MySQL scans every
    // historical booking for the branch's schedules, which timed out
    // (>10s) in production once the table grew. With the range bound the
    // result set is at most ~slots × 7 rows.
    const scheduleIds = scheduleRows.map((r) => r.id);
    const bookingCountMap = new Map<
      string,
      { bookedCount: number; trialCount: number }
    >();

    // Per-date cancellations for the week (schedule_exceptions). Members
    // must not see (nor book) a slot on a cancelled date; admins see it
    // flagged so they can restore it from the same cell.
    const exceptionMap = new Map<string, { reason: string | null }>();
    if (scheduleIds.length > 0) {
      const exceptionRows = await this.db
        .select({
          scheduleId: schema.scheduleExceptions.scheduleId,
          exceptionDate: schema.scheduleExceptions.exceptionDate,
          reason: schema.scheduleExceptions.reason,
        })
        .from(schema.scheduleExceptions)
        .where(
          and(
            tenantWhere(schema.scheduleExceptions, ctx),
            inArray(schema.scheduleExceptions.scheduleId, scheduleIds),
            gte(schema.scheduleExceptions.exceptionDate, weekStartDate),
            lte(schema.scheduleExceptions.exceptionDate, weekRangeEnd),
          ),
        );
      for (const row of exceptionRows) {
        exceptionMap.set(`${row.scheduleId}-${row.exceptionDate}`, {
          reason: row.reason,
        });
      }
    }

    if (scheduleIds.length > 0) {
      const bookingCounts = await this.db
        .select({
          scheduleId: schema.bookings.scheduleId,
          bookingDate: schema.bookings.bookingDate,
          bookedCount: sql<number>`SUM(CASE WHEN ${schema.bookings.isTrial} = FALSE THEN 1 ELSE 0 END)`,
          trialCount: sql<number>`SUM(CASE WHEN ${schema.bookings.isTrial} = TRUE THEN 1 ELSE 0 END)`,
        })
        .from(schema.bookings)
        // Fase 214 (D-59, D-68): las cuentas borradas no cuentan en ningun
        // numero. Misma condicion que `countSlotBookings` (anotados).
        .innerJoin(
          schema.users,
          and(
            tenantWhere(schema.users, ctx),
            eq(schema.users.id, schema.bookings.memberId),
          ),
        )
        .where(
          and(
            tenantWhere(schema.bookings, ctx),
            inArray(schema.bookings.scheduleId, scheduleIds),
            gte(schema.bookings.bookingDate, weekStartDate),
            lte(schema.bookings.bookingDate, weekRangeEnd),
            vigentSlotBookingCondition(),
          ),
        )
        .groupBy(schema.bookings.scheduleId, schema.bookings.bookingDate);

      for (const row of bookingCounts) {
        bookingCountMap.set(`${row.scheduleId}-${row.bookingDate}`, {
          bookedCount: Number(row.bookedCount ?? 0),
          trialCount: Number(row.trialCount ?? 0),
        });
      }
    }

    // Build slot views using the pre-fetched counts
    const slots: WeeklySlotView[] = [];

    for (const row of scheduleRows) {
      // Calculate the actual date for this slot in the given week
      // weekStartDate is Monday (day 1), so offset = dayOfWeek - 1
      const slotDate = addDays(weekStartDate, row.dayOfWeek - 1);

      // Per-date cancellation: hidden entirely from members (same rationale
      // as the isActive filter — no booking is possible), flagged for admins.
      const exception = exceptionMap.get(`${row.id}-${slotDate}`);
      if (exception && !includeInactive) continue;

      const counts = bookingCountMap.get(`${row.id}-${slotDate}`) ?? {
        bookedCount: 0,
        trialCount: 0,
      };

      // Horario eliminado: desde deleted_from deja de existir, también para
      // el admin (a diferencia de una clase cancelada, que se sigue viendo
      // para poder reactivarla). Antes de esa fecha solo queda como historial
      // si la clase tuvo alumnos (reservas/asistencias): así se puede abrir
      // para ver o marcar asistencia, y las fechas vacías no ensucian la
      // grilla (pedido de Franco 2026-10-01).
      if (row.deletedFrom) {
        if (slotDate >= row.deletedFrom) continue;
        if (counts.bookedCount + counts.trialCount === 0) continue;
      }

      // Phase 155 (D-06/D-07, WR-02): effective per-slot cap resolved via the
      // shared pure helper (batched coalesce kept — one query per week).
      const slotCapacity = resolveEffectiveCapacity(
        row.activityMaxCapacity,
        maxCapacity,
      );

      // Phase 159-06 (D-15/D-17), refactor DRY 160-06: derivar la etiqueta
      // via el helper compartido (scheduling/derived-label.ts) SOLO para la
      // actividad generica ("General") y SOLO cuando no es especial (D-17
      // no toca reservas/cupos/gating, solo la etiqueta visible). Un slot
      // ROM (activity "ROM") o cualquier actividad especial nunca entra
      // aca, aunque el dia tenga combos/tecnica aprobado.
      const dayName = DAY_OF_WEEK_MAP[row.dayOfWeek];
      const dayMode = dayName ? modeByDay.get(dayName) : undefined;
      const derivedLabel = deriveActivityLabel(
        row.activityName,
        row.isSpecial,
        dayMode,
      );

      // Fase 180 Plan 10 (RES-05, D-23, anti Pitfall 9): la descripción
      // sigue a la etiqueta MOSTRADA, no al activityId real. "Hubo relabel"
      // se decide comparando el resultado de deriveActivityLabel contra
      // row.activityName — no se reimplementa la regla de "es General y no
      // es especial" en un segundo lugar. Sin relabel, la descripción es la
      // de la actividad real (row.description). Vacío/espacios -> null (la
      // app no muestra el affordance de tap).
      const wasRelabeled = derivedLabel !== row.activityName;
      const rawDescription =
        wasRelabeled && dayMode && dayMode in derivedDescriptions
          ? derivedDescriptions[dayMode as DerivedLabelMode]
          : row.description;
      const activityDescription =
        rawDescription && rawDescription.trim() !== "" ? rawDescription : null;

      // App 1.7.9: mismo turno (mañana/tarde) que usa el roster — derivado
      // del startTime del slot, no duplicado (slotFromStartTime vive en
      // roster-attribution.ts, fuente única).
      //
      // 2026-09-29: el profe propio del horario (schedules.coach_user_id)
      // pisa al del turno SOLO para este horario (yoga de Moreno dentro del
      // turno de otro profe). Sin profe propio, sigue la regla del roster.
      const coachSlot = slotFromStartTime(row.startTime);
      const coachOverride = row.coachUserId !== null;
      const coachFirstName = coachOverride
        ? firstNameOnly(row.slotCoachFirstName)
        : (coachFirstNameByDaySlot.get(`${row.dayOfWeek}|${coachSlot}`) ??
          null);

      slots.push({
        id: row.id,
        branchId: row.branchId,
        branchName: row.branchName,
        activityId: row.activityId,
        activityName: derivedLabel,
        activityDescription,
        dayOfWeek: row.dayOfWeek,
        startTime: row.startTime,
        endTime: row.endTime,
        isActive: row.isActive,
        inactiveReason: row.inactiveReason,
        deactivatedAt: row.deactivatedAt?.toISOString() ?? null,
        deletedFrom: row.deletedFrom ?? null,
        bookedCount: counts.bookedCount,
        trialCount: counts.trialCount,
        // Cupo de SP restante del turno (tope propio de 3, separado del cupo
        // general de la clase). La app lo usa para el modo prueba de freemium.
        trialSpotsRemaining: Math.max(
          0,
          MAX_TRIALS_PER_SLOT - counts.trialCount,
        ),
        maxCapacity: slotCapacity,
        isFull: counts.bookedCount >= slotCapacity,
        isHoliday: holidayDates.has(slotDate),
        cancelledForDate: exception !== undefined,
        exceptionReason: exception?.reason ?? null,
        unconfirmedAttendance: 0,
        isSpecial: row.isSpecial,
        specialLine: row.specialLine ?? null,
        coachUserId: row.coachUserId ?? null,
        coachFirstName,
        coachOverride,
      });
    }

    return {
      slots,
      holidays: holidaysInWeek,
      branchTimezone: branch.timezone,
    };
  }

  /**
   * Get slot detail with all bookings for a specific date.
   *
   * Fase 173 (D-02): `ctx` es el PRIMER parámetro y llega desde
   * `assertTenant(request.scope, "scheduling.slotDetail")`. Plan 173-07: los
   * joins a `users` y `member_profiles` de este método ya llevan
   * `tenantWhere` inline en el `ON` (INNER y LEFT respectivamente), además de
   * la lectura de `subscriptions` que hace `memberCoveredUntilSql`.
   * Fase 174 (plan 174-04): `bookings` y `attendance` cierran su deuda cruda.
   * Fase 222: suma `accionables`, los grupos del profe armados desde las reservas
   * activas (sin lista de espera ni canceladas, DP-2). El registro del día solo
   * entra con `opts.includeCheckIns` (D-04, DP-8).
   */
  async getSlotDetail(
    ctx: TenantContext,
    scheduleId: number,
    date: string,
    opts: { includeCheckIns?: boolean } = {},
  ): Promise<SlotDetailView> {
    const slot = await this.getScheduleSlot(ctx, scheduleId);
    if (!slot) throw new NotFoundError("Horario no encontrado");

    // Phase 155 (D-06/D-07, WR-02): effective per-slot capacity resolved via
    // the shared ./capacity helper — same rule as booking checks and the grid.
    const maxCapacity = await getEffectiveCapacity(
      this.db,
      slot.branchId,
      slot.activityId,
    );

    // Per-date cancellation for exactly this date. createdAt is surfaced so
    // the admin dialog can list the bookings that a restore would bring back
    // (cancelledAt >= exceptionCreatedAt), mirroring pendingRestoration for
    // whole-slot deactivations.
    const exception = await getScheduleException(
      ctx,
      scheduleId,
      date,
      this.db,
    );

    // Get all bookings (not cancelled) for this slot + date.
    // Phase 102: trials are returned alongside regular bookings — the admin
    // UI splits them visually using `isTrial`. This is NOT a capacity query.
    // Fecha de cobertura para el pill "Venc" (bug Joaquim Mas 2026-07-07).
    // Implementación única compartida — ver shared/covered-until.ts.
    const endDateExpr = memberCoveredUntilSql(ctx);

    // 2026-09-26 (feat/admin-sede-visitantes): sede DE ORIGEN del socio
    // reservado, para el chip "Visita · <Sede>" del roster cuando difiere de
    // la sede del slot (Franco: un admin_sede ahora puede reservar alumnos de
    // otra sede — la UI necesita poder distinguirlos). Alias propio porque
    // `schema.branches` ya podría estar en uso en otro JOIN de este archivo.
    const memberBranch = alias(schema.branches, "member_branch");

    const allBookingRows = await this.db
      .select({
        id: schema.bookings.id,
        memberId: schema.bookings.memberId,
        memberFirstName: schema.users.firstName,
        memberLastName: schema.users.lastName,
        scheduleId: schema.bookings.scheduleId,
        bookingDate: schema.bookings.bookingDate,
        status: schema.bookings.status,
        waitlistPosition: schema.bookings.waitlistPosition,
        bookedAt: schema.bookings.bookedAt,
        cancelledAt: schema.bookings.cancelledAt,
        isTrial: schema.bookings.isTrial,
        // Fase 204 D-10: origen de la reserva ('wellhub' o NULL = propia).
        source: schema.bookings.source,
        segment: schema.memberProfiles.segment,
        createdAt: schema.users.createdAt,
        // Fase 222: solo para armar los accionables (no se suman a BookingRecord).
        dateOfBirth: schema.users.dateOfBirth,
        ageRange: schema.memberProfiles.ageRange,
        trainingBackground: schema.memberProfiles.trainingBackground,
        painPoint: schema.memberProfiles.painPoint,
        trainingFrequency: schema.memberProfiles.trainingFrequency,
        endDate: endDateExpr,
        memberBranchId: schema.users.branchId,
        memberBranchName: memberBranch.name,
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
      .leftJoin(
        memberBranch,
        and(
          tenantWhere(memberBranch, ctx),
          eq(memberBranch.id, schema.users.branchId),
        ),
      )
      .where(
        and(
          tenantWhere(schema.bookings, ctx),
          eq(schema.bookings.scheduleId, scheduleId),
          eq(schema.bookings.bookingDate, date),
        ),
      )
      .orderBy(schema.bookings.bookedAt);

    // Mig 0360: el historial cancelado/no_show convive con la reserva nueva del
    // mismo turno. El roster muestra UNA fila por alumno: la viva si la hay; si
    // no, la muerta más reciente (como antes, cuando solo existía una fila).
    const bookingRows = dedupeRosterRows(allBookingRows);

    // Etiqueta "invitado" y Aura para el profe: UNA consulta en lote por roster cada una.
    const rosterMemberIds = bookingRows.map((r) => r.memberId);
    // Se carga antes de armar los accionables: el invitado sale en "Sesión de prueba" con su marca.
    const invitationTags = await loadInvitationRosterTags(
      this.db,
      ctx,
      rosterMemberIds,
    );

    // Accionables del profe (fase 222): reservas activas, sin lista de espera ni
    // canceladas (DP-2), en el orden de la lista.
    const accionableRoster: AccionableRosterEntry[] = bookingRows
      .filter((r) => ACCIONABLE_ROSTER_STATUSES.includes(r.status))
      .map((r) => ({
        memberId: r.memberId,
        isTrial: r.isTrial,
        invitation: invitationTags.get(r.memberId) ?? null,
        isWellhub: isWellhubBookingSource(r.source),
        dateOfBirth: r.dateOfBirth ?? null,
        createdAt: r.createdAt,
        questionnaire:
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
              },
      }));
    const today = await this.todayForBranch(ctx, slot.branchId);

    const [aura, accionables] = await Promise.all([
      shownAuraByUsers(this.db, ctx, rosterMemberIds),
      buildAccionables(
        this.db,
        ctx,
        {
          classDate: date,
          today,
          includeCheckIns: opts.includeCheckIns === true,
          roster: accionableRoster,
        },
        this.log,
      ),
    ]);

    const bookings: BookingRecord[] = bookingRows.map((r) => ({
      id: r.id,
      memberId: r.memberId,
      memberName: [r.memberFirstName, r.memberLastName]
        .filter(Boolean)
        .join(" "),
      scheduleId: r.scheduleId,
      activityName: slot.activityName,
      dayOfWeek: slot.dayOfWeek,
      startTime: slot.startTime,
      bookingDate: r.bookingDate,
      status: r.status as BookingStatus,
      waitlistPosition: r.waitlistPosition,
      bookedAt: r.bookedAt.toISOString(),
      cancelledAt: r.cancelledAt?.toISOString() ?? null,
      isTrial: r.isTrial,
      segment: r.segment ?? null,
      seniority: computeSeniority(r.createdAt),
      endDate: r.endDate ?? null,
      // Todas las reservas de este roster son del mismo slot.
      isSpecial: slot.isSpecial,
      specialLine: slot.specialLine,
      memberBranchId: r.memberBranchId,
      memberBranchName: r.memberBranchName ?? null,
      source: r.source ?? null,
      invitation: invitationTags.get(r.memberId) ?? null,
      aura: aura.get(r.memberId) ?? null,
    }));

    // Query attendance records for this branch + date
    const attendanceRows = await this.db
      .select({
        id: schema.attendance.id,
        memberId: schema.attendance.memberId,
        memberFirstName: schema.users.firstName,
        memberLastName: schema.users.lastName,
        status: schema.attendance.status,
      })
      .from(schema.attendance)
      .innerJoin(
        schema.users,
        and(
          tenantWhere(schema.users, ctx),
          eq(schema.users.id, schema.attendance.memberId),
        ),
      )
      .where(
        and(
          tenantWhere(schema.attendance, ctx),
          eq(schema.attendance.branchId, slot.branchId),
          sql`DATE(${schema.attendance.checkedInAt}) = ${date}`,
        ),
      );

    // Build attendance lookup by memberId
    const attendanceByMember = new Map<
      number,
      { id: number; status: string; memberName: string }
    >();
    for (const a of attendanceRows) {
      attendanceByMember.set(a.memberId, {
        id: a.id,
        status: a.status,
        memberName: [a.memberFirstName, a.memberLastName]
          .filter(Boolean)
          .join(" "),
      });
    }

    // Build unified members list
    const members: SlotMemberView[] = [];
    const seenMemberIds = new Set<number>();

    // Process bookings first (confirmed/waitlist only)
    for (const b of bookings) {
      if (b.status === "cancelado") continue;
      seenMemberIds.add(b.memberId);
      const att = attendanceByMember.get(b.memberId);

      let memberStatus: SlotMemberStatus = "reservado";
      let attendanceId: number | null = null;

      if (att) {
        attendanceId = att.id;
        memberStatus =
          att.status === "confirmado" ? "confirmado" : "qr_escaneado";
      }

      members.push({
        memberId: b.memberId,
        memberName: b.memberName,
        bookingId: b.id,
        attendanceId,
        status: memberStatus,
        bookingStatus: b.status,
      });
    }

    // Add walk-in attendance records (not in bookings)
    for (const a of attendanceRows) {
      if (seenMemberIds.has(a.memberId)) continue;
      members.push({
        memberId: a.memberId,
        memberName: [a.memberFirstName, a.memberLastName]
          .filter(Boolean)
          .join(" "),
        bookingId: null,
        attendanceId: a.id,
        status: a.status === "confirmado" ? "confirmado" : "qr_escaneado",
        bookingStatus: null,
      });
    }

    return {
      schedule: slot,
      date,
      bookings,
      members,
      maxCapacity,
      cancelledForDate: exception !== null,
      exceptionReason: exception?.reason ?? null,
      exceptionCreatedAt: exception?.createdAt.toISOString() ?? null,
      accionables,
    };
  }

  /**
   * Cancel ONE occurrence of a recurring slot (a single date), leaving every
   * other week untouched. Inserts a schedule_exceptions row; the route
   * handler then cancels that date's bookings via
   * BookingService.cancelBookingsFromDateAndGrantCredits(scheduleId, date, date).
   *
   * The exception is created BEFORE bookings are cancelled so its createdAt
   * lower-bounds their cancelledAt — restoreScheduleDate uses it as cutoff.
   *
   * Fase 174 (D-02, plan 174-04): `ctx` PRIMERO.
   */
  async cancelScheduleDate(
    ctx: TenantContext,
    scheduleId: number,
    date: string,
    reason?: string | null,
  ): Promise<ScheduleExceptionRow> {
    const slot = await this.getScheduleSlot(ctx, scheduleId);
    if (!slot) throw new NotFoundError("Horario no encontrado");
    if (!slot.isActive) {
      throw new BadRequestError(
        "El horario ya esta desactivado para todas las semanas",
      );
    }

    // The date must be an actual occurrence of this slot (noon UTC avoids
    // timezone day-shifts — same technique as assertDateWithinWindow).
    const dateDay = new Date(date + "T12:00:00Z").getUTCDay();
    const isoDayOfWeek = dateDay === 0 ? 7 : dateDay;
    if (isoDayOfWeek !== slot.dayOfWeek) {
      throw new BadRequestError("La fecha no corresponde al dia del horario");
    }

    // No cancelling the past — "today" in the branch's timezone so a BCN
    // admin working late doesn't get blocked by the server's UTC midnight.
    const today = await this.todayForBranch(ctx, slot.branchId);
    if (date < today) {
      throw new BadRequestError("No se puede cancelar una fecha pasada");
    }

    const existing = await getScheduleException(ctx, scheduleId, date, this.db);
    if (existing) {
      throw new ConflictError("Esta fecha ya esta cancelada");
    }

    // createdAt is stamped app-side (not left to the DB default) so it and
    // the bookings' cancelledAt come from the SAME clock — the restore
    // cutoff (cancelledAt >= createdAt) must never straddle two clocks.
    await this.db.insert(schema.scheduleExceptions).values(
      tenantValues(ctx, {
        scheduleId,
        exceptionDate: date,
        reason: reason?.trim() || null,
        createdAt: new Date(),
      }),
    );

    const created = await getScheduleException(ctx, scheduleId, date, this.db);
    if (!created) throw new Error("Failed to retrieve created exception");

    this.log.info(
      { scheduleId, date, reason: created.reason },
      "Schedule occurrence cancelled (single date)",
    );
    return created;
  }

  /**
   * Undo a per-date cancellation. Deletes the exception and returns it so
   * the route handler can restore the bookings it auto-cancelled
   * (cancelledAt >= createdAt, same window logic as slot reactivation).
   *
   * Fase 174 (D-02, plan 174-04): `ctx` PRIMERO.
   */
  async restoreScheduleDate(
    ctx: TenantContext,
    scheduleId: number,
    date: string,
  ): Promise<ScheduleExceptionRow> {
    const exception = await getScheduleException(
      ctx,
      scheduleId,
      date,
      this.db,
    );
    if (!exception) {
      throw new NotFoundError("Esta fecha no esta cancelada");
    }

    await this.db
      .delete(schema.scheduleExceptions)
      .where(
        and(
          tenantWhere(schema.scheduleExceptions, ctx),
          eq(schema.scheduleExceptions.id, exception.id),
        ),
      );

    this.log.info(
      { scheduleId, date },
      "Schedule occurrence restored (single date)",
    );
    return exception;
  }

  /**
   * Toggle a schedule slot active/inactive. When deactivating, an optional
   * reason can be provided — it's shown to members in the booking error
   * toast. Reactivating clears the reason.
   *
   * Also stamps `deactivated_at` on deactivation and clears it on
   * reactivation. The route handler reads the previous `deactivated_at`
   * before flipping isActive=true so it can restore bookings cancelled
   * during the deactivation window without resurrecting member-initiated
   * cancellations from before the close.
   *
   * Fase 174 (D-02, plan 174-04): `ctx` PRIMERO.
   */
  async toggleSchedule(
    ctx: TenantContext,
    scheduleId: number,
    isActive: boolean,
    inactiveReason?: string | null,
  ): Promise<ScheduleSlot> {
    const existing = await this.getScheduleSlot(ctx, scheduleId);
    if (!existing) throw new NotFoundError("Horario no encontrado");

    // Un horario eliminado es definitivo: no vuelve. Para retomar la clase se
    // crea un horario nuevo (createSchedule no choca con él porque está
    // inactivo).
    if (isActive && existing.deletedFrom) {
      throw new BadRequestError(
        "Este horario fue eliminado y no se puede reactivar. Creá un horario nuevo.",
      );
    }

    // Phase 155 (WR-01, D-01): reactivation must re-run the activity-scoped
    // overlap probe. findOverlappingSchedule excludes inactive slots, so a
    // window freed by deactivating A can be taken by a new same-activity slot B
    // (createSchedule allows it while A is inactive); blindly reactivating A
    // would then leave two ACTIVE overlapping slots of the same activity,
    // violating the invariant createSchedule/updateScheduleActivity enforce.
    // Deactivation needs no check.
    if (isActive && !existing.isActive) {
      const overlapping = await this.findOverlappingSchedule(ctx, {
        branchId: existing.branchId,
        dayOfWeek: existing.dayOfWeek,
        activityId: existing.activityId,
        startTime: existing.startTime,
        endTime: existing.endTime,
        excludeScheduleId: scheduleId,
      });
      if (overlapping) {
        throw new ConflictError(
          `No se puede reactivar: se solapa con un horario de la misma actividad ${overlapping.startTime}-${overlapping.endTime}`,
        );
      }
    }

    const reasonValue: string | null = isActive
      ? null
      : inactiveReason?.trim() || null;

    await this.db
      .update(schema.schedules)
      .set({
        isActive,
        inactiveReason: reasonValue,
        deactivatedAt: isActive ? null : new Date(),
      })
      .where(
        and(
          tenantWhere(schema.schedules, ctx),
          eq(schema.schedules.id, scheduleId),
        ),
      );

    const updated = await this.getScheduleSlot(ctx, scheduleId);
    if (!updated) throw new Error("Failed to retrieve updated schedule");
    return updated;
  }

  /**
   * Read the timestamp of when this schedule was last deactivated.
   * The route handler reads this BEFORE calling toggleSchedule(true) so it
   * can pass the cutoff to BookingService.restoreCancelledBookingsForSchedule.
   *
   * Fase 174 (D-02, plan 174-04): `ctx` PRIMERO.
   */
  async getDeactivatedAt(
    ctx: TenantContext,
    scheduleId: number,
  ): Promise<Date | null> {
    const [row] = await this.db
      .select({ deactivatedAt: schema.schedules.deactivatedAt })
      .from(schema.schedules)
      .where(
        and(
          tenantWhere(schema.schedules, ctx),
          eq(schema.schedules.id, scheduleId),
        ),
      );
    return row?.deactivatedAt ?? null;
  }

  /**
   * Validaciones de "Eliminar horario" ANTES de tocar reservas: el horario
   * existe, no estaba eliminado y la fecha no es pasada (hoy en la zona de la
   * sede, igual que cancelScheduleDate). Una fecha pasada cancelaría reservas
   * de clases que ya ocurrieron y daría créditos por ellas.
   */
  async assertCanDeleteFromDate(
    ctx: TenantContext,
    scheduleId: number,
    fromDate: string,
  ): Promise<void> {
    const slot = await this.getScheduleSlot(ctx, scheduleId);
    if (!slot) throw new NotFoundError("Horario no encontrado");
    if (slot.deletedFrom) {
      throw new ConflictError("Este horario ya fue eliminado");
    }

    const today = await this.todayForBranch(ctx, slot.branchId);
    if (fromDate < today) {
      throw new BadRequestError(
        "No se puede eliminar un horario desde una fecha pasada",
      );
    }
  }

  /**
   * Marca el horario como eliminado desde `fromDate`: is_active=false (todos
   * los caminos de socios ya filtran por is_active) + deleted_from, que es lo
   * que lo distingue de una clase cancelada. La ruta llama a
   * assertCanDeleteFromDate y cancela las reservas antes de esto.
   */
  async markScheduleDeleted(
    ctx: TenantContext,
    scheduleId: number,
    fromDate: string,
  ): Promise<ScheduleSlot> {
    await this.db
      .update(schema.schedules)
      .set({
        isActive: false,
        inactiveReason: `Eliminado desde ${fromDate}`,
        deactivatedAt: new Date(),
        deletedFrom: fromDate,
      })
      .where(
        and(
          tenantWhere(schema.schedules, ctx),
          eq(schema.schedules.id, scheduleId),
        ),
      );

    const updated = await this.getScheduleSlot(ctx, scheduleId);
    if (!updated) throw new Error("Failed to retrieve deleted schedule");
    return updated;
  }

  /**
   * Change the activity assigned to a schedule slot (e.g. General → Yoga).
   *
   * Existing bookings for this slot are intentionally left intact — the
   * admin intent is to rebrand the recurring slot, not kick members out.
   * Members see the new activity name on their next view via the join
   * to activities in read queries.
   *
   * Fase 174 (D-02, plan 174-04): `ctx` PRIMERO.
   */
  async updateScheduleActivity(
    ctx: TenantContext,
    scheduleId: number,
    activityId: number,
  ): Promise<ScheduleSlot> {
    const existing = await this.getScheduleSlot(ctx, scheduleId);
    if (!existing) throw new NotFoundError("Horario no encontrado");

    const [activity] = await this.db
      .select({
        id: schema.activities.id,
        name: schema.activities.name,
        isActive: schema.activities.isActive,
      })
      .from(schema.activities)
      .where(
        and(
          tenantWhere(schema.activities, ctx),
          eq(schema.activities.id, activityId),
        ),
      );
    if (!activity) throw new NotFoundError("Actividad no encontrada");
    if (!activity.isActive) {
      throw new BadRequestError("La actividad esta desactivada");
    }

    // Phase 155-01 (D-01, hallazgo 5): with the activity-scoped overlap check,
    // re-pointing a slot at another activity could silently create a same-activity
    // overlap (this path historically had NO overlap check). Re-run the same
    // re-scoped check against the DESTINATION activity, excluding this very slot,
    // reusing the slot's own time window.
    const overlapping = await this.findOverlappingSchedule(ctx, {
      branchId: existing.branchId,
      dayOfWeek: existing.dayOfWeek,
      activityId,
      startTime: existing.startTime,
      endTime: existing.endTime,
      excludeScheduleId: scheduleId,
    });

    if (overlapping) {
      throw new ConflictError(
        `Ya existe un horario de ${activity.name} ${overlapping.startTime}-${overlapping.endTime} que se solapa en esta sede y dia`,
      );
    }

    await this.db
      .update(schema.schedules)
      .set({ activityId })
      .where(
        and(
          tenantWhere(schema.schedules, ctx),
          eq(schema.schedules.id, scheduleId),
        ),
      );

    this.log.info(
      { scheduleId, activityId },
      "Schedule activity updated (bookings retained)",
    );

    const updated = await this.getScheduleSlot(ctx, scheduleId);
    if (!updated) throw new Error("Failed to retrieve updated schedule");
    return updated;
  }

  /**
   * Profe propio del horario (2026-09-29, yoga de Moreno). Pisa al profe del
   * turno del roster (class_coach_assignments, por día y mañana/tarde) SOLO
   * para este horario: grilla del app, calificaciones y reportes lo toman de
   * acá. `null` vuelve a heredar el del turno.
   *
   * Mismo criterio de "asignable" que el roster (RatingsService.upsertRoster):
   * usuario con rol coach y con acceso a la sede del horario.
   */
  async updateScheduleCoach(
    ctx: TenantContext,
    scheduleId: number,
    coachUserId: number | null,
  ): Promise<ScheduleSlot> {
    const existing = await this.getScheduleSlot(ctx, scheduleId);
    if (!existing) throw new NotFoundError("Horario no encontrado");

    if (coachUserId !== null) {
      const [coachRow] = await this.db
        .select({ id: schema.users.id })
        .from(schema.users)
        .innerJoin(
          schema.userBranches,
          and(
            tenantWhere(schema.userBranches, ctx),
            eq(schema.userBranches.userId, schema.users.id),
          ),
        )
        .where(
          and(
            tenantWhere(schema.users, ctx),
            eq(schema.users.id, coachUserId),
            // 2026-10-06: el profe de actividad (yoga, sin plata) también se
            // puede asignar como profe del horario.
            inArray(schema.users.role, ["coach", "coach_actividad"]),
            eq(schema.userBranches.branchId, existing.branchId),
          ),
        )
        .limit(1);
      if (!coachRow) {
        throw new BadRequestError("El profe no pertenece a esta sucursal");
      }
    }

    await this.db
      .update(schema.schedules)
      .set({ coachUserId })
      .where(
        and(
          tenantWhere(schema.schedules, ctx),
          eq(schema.schedules.id, scheduleId),
        ),
      );

    this.log.info({ scheduleId, coachUserId }, "Schedule coach updated");

    const updated = await this.getScheduleSlot(ctx, scheduleId);
    if (!updated) throw new Error("Failed to retrieve updated schedule");
    return updated;
  }

  /**
   * Change the start/end time of a schedule slot (e.g. Open Gym 18:00-19:00
   * moved to 19:00-20:00). Feedback profes (2026-09): every other field of a
   * slot could be edited in place except the time — the only option was
   * deactivate + recreate, which loses the slot's booking history/id.
   *
   * Blocked (409) when the slot has FUTURE bookings — "today" resolved in
   * the branch's timezone, same technique as cancelScheduleDate/toggleSchedule
   * — in a non-cancelled/no-show state. The member reserved a specific time;
   * silently moving them isn't safe, so the admin has to cancel the bookings
   * or fall back to deactivate+recreate. Past bookings are historical and
   * never block.
   *
   * Reuses the same activity-scoped overlap probe as createSchedule/
   * updateScheduleActivity against the NEW time window, excluding this slot.
   */
  async updateScheduleTime(
    ctx: TenantContext,
    scheduleId: number,
    startTime: string,
    endTime: string,
  ): Promise<ScheduleSlot> {
    const existing = await this.getScheduleSlot(ctx, scheduleId);
    if (!existing) throw new NotFoundError("Horario no encontrado");

    if (endTime <= startTime) {
      throw new BadRequestError("La hora de fin debe ser posterior al inicio");
    }

    const overlapping = await this.findOverlappingSchedule(ctx, {
      branchId: existing.branchId,
      dayOfWeek: existing.dayOfWeek,
      activityId: existing.activityId,
      startTime,
      endTime,
      excludeScheduleId: scheduleId,
    });

    if (overlapping) {
      throw new ConflictError(
        `Ya existe un horario de ${existing.activityName} ${overlapping.startTime}-${overlapping.endTime} que se solapa en esta sede y dia`,
      );
    }

    const today = await this.todayForBranch(ctx, existing.branchId);

    const [futureRow] = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(schema.bookings)
      .where(
        and(
          tenantWhere(schema.bookings, ctx),
          eq(schema.bookings.scheduleId, scheduleId),
          gte(schema.bookings.bookingDate, today),
          sql`${schema.bookings.status} IN ('reservado', 'qr_escaneado', 'confirmado', 'lista_espera')`,
        ),
      );
    const futureBookings = Number(futureRow?.count ?? 0);
    if (futureBookings > 0) {
      const plural = futureBookings === 1 ? "" : "s";
      throw new ConflictError(
        `Este horario tiene ${futureBookings} reserva${plural} futura${plural}. ` +
          `Cancelalas o desactivá el horario y creá uno nuevo.`,
      );
    }

    await this.db
      .update(schema.schedules)
      .set({ startTime, endTime })
      .where(
        and(
          tenantWhere(schema.schedules, ctx),
          eq(schema.schedules.id, scheduleId),
        ),
      );

    this.log.info({ scheduleId, startTime, endTime }, "Schedule time updated");

    const updated = await this.getScheduleSlot(ctx, scheduleId);
    if (!updated) throw new Error("Failed to retrieve updated schedule");
    return updated;
  }

  /**
   * Delete a schedule slot. Fails if it has confirmed bookings.
   *
   * Fase 174 (D-02, plan 174-04): `ctx` PRIMERO.
   */
  async deleteSchedule(ctx: TenantContext, scheduleId: number): Promise<void> {
    const slot = await this.getScheduleSlot(ctx, scheduleId);
    if (!slot) throw new NotFoundError("Horario no encontrado");

    // Check for active bookings
    const [result] = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(schema.bookings)
      .where(
        and(
          tenantWhere(schema.bookings, ctx),
          eq(schema.bookings.scheduleId, scheduleId),
          sql`${schema.bookings.status} IN ('reservado', 'qr_escaneado', 'confirmado')`,
        ),
      );
    if (Number(result?.count ?? 0) > 0) {
      throw new BadRequestError(
        "No se puede eliminar un horario con reservas activas. Desactivalo primero.",
      );
    }

    await this.db
      .delete(schema.bookings)
      .where(
        and(
          tenantWhere(schema.bookings, ctx),
          eq(schema.bookings.scheduleId, scheduleId),
        ),
      );
    await this.db
      .delete(schema.schedules)
      .where(
        and(
          tenantWhere(schema.schedules, ctx),
          eq(schema.schedules.id, scheduleId),
        ),
      );

    this.log.info({ scheduleId }, "Schedule deleted");
  }

  /**
   * Seed default schedules for a branch.
   * Creates 8 weekday slots (7-10, 17-20) for regular class
   * + 2 Saturday ROM slots (8, 9) if romEnabled.
   *
   * Fase 174 (D-02, plan 174-04): `ctx` PRIMERO.
   */
  async seedDefaultSchedules(
    ctx: TenantContext,
    branchId: number,
  ): Promise<number> {
    // Validate branch
    const [branch] = await this.db
      .select({
        id: schema.branches.id,
        isVirtual: schema.branches.isVirtual,
        romEnabled: schema.branches.romEnabled,
      })
      .from(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, branchId),
        ),
      );

    if (!branch) throw new NotFoundError("Sede no encontrada");
    if (branch.isVirtual) {
      throw new BadRequestError(
        "No se pueden crear horarios para una sede virtual",
      );
    }

    // Get or create "General" activity (D-16: renombrada por la migracion
    // 0204 — este literal DEBE coincidir con el dato o la proxima sede
    // sembrada duplica la actividad generica, ver Pitfall 4).
    let [regularActivity] = await this.db
      .select({ id: schema.activities.id })
      .from(schema.activities)
      .where(
        and(
          tenantWhere(schema.activities, ctx),
          eq(schema.activities.name, "General"),
        ),
      )
      .limit(1);

    if (!regularActivity) {
      const result = await this.db.insert(schema.activities).values(
        tenantValues(ctx, {
          name: "General",
          description: "Clase grupal de entrenamiento funcional",
        }),
      );
      regularActivity = { id: Number(result[0].insertId) };
    }

    // Weekday time slots
    const weekdayHours = [
      "07:00",
      "08:00",
      "09:00",
      "10:00",
      "17:00",
      "18:00",
      "19:00",
      "20:00",
    ];
    let created = 0;

    // Monday through Friday (1-5)
    for (let day = 1; day <= 5; day++) {
      for (const startTime of weekdayHours) {
        const endHour = String(
          parseInt(startTime.split(":")[0], 10) + 1,
        ).padStart(2, "0");
        const endTime = `${endHour}:00`;

        // Skip if already exists
        const [existing] = await this.db
          .select({ id: schema.schedules.id })
          .from(schema.schedules)
          .where(
            and(
              tenantWhere(schema.schedules, ctx),
              eq(schema.schedules.branchId, branchId),
              eq(schema.schedules.dayOfWeek, day),
              eq(schema.schedules.startTime, startTime),
            ),
          )
          .limit(1);

        if (!existing) {
          await this.db.insert(schema.schedules).values(
            tenantValues(ctx, {
              branchId,
              activityId: regularActivity.id,
              dayOfWeek: day,
              startTime,
              endTime,
            }),
          );
          created++;
        }
      }
    }

    // Saturday ROM slots (day 6) if romEnabled
    if (branch.romEnabled) {
      let [romActivity] = await this.db
        .select({ id: schema.activities.id })
        .from(schema.activities)
        .where(
          and(
            tenantWhere(schema.activities, ctx),
            eq(schema.activities.name, "ROM"),
          ),
        )
        .limit(1);

      if (!romActivity) {
        const result = await this.db.insert(schema.activities).values(
          tenantValues(ctx, {
            name: "ROM",
            description: "Range of Movement - Movilidad y flexibilidad",
          }),
        );
        romActivity = { id: Number(result[0].insertId) };
      }

      const romHours = ["08:00", "09:00"];
      for (const startTime of romHours) {
        const endHour = String(
          parseInt(startTime.split(":")[0], 10) + 1,
        ).padStart(2, "0");
        const endTime = `${endHour}:00`;

        const [existing] = await this.db
          .select({ id: schema.schedules.id })
          .from(schema.schedules)
          .where(
            and(
              tenantWhere(schema.schedules, ctx),
              eq(schema.schedules.branchId, branchId),
              eq(schema.schedules.dayOfWeek, 6),
              eq(schema.schedules.startTime, startTime),
            ),
          )
          .limit(1);

        if (!existing) {
          await this.db.insert(schema.schedules).values(
            tenantValues(ctx, {
              branchId,
              activityId: romActivity.id,
              dayOfWeek: 6,
              startTime,
              endTime,
            }),
          );
          created++;
        }
      }
    }

    this.log.info({ branchId, created }, "Default schedules seeded");
    return created;
  }

  // ─── Private Helpers ──────────────────────────────────────────────────────

  /**
   * Get a schedule slot with joins (for public response).
   */
  /**
   * Phase 155-01 (D-01): shared activity-scoped interval-overlap probe. Returns
   * the first active slot of the SAME activity that intersects [startTime,
   * endTime) in the given branch/day, or null. Back-to-back windows do NOT
   * overlap (strict `lt`/`gt`). `excludeScheduleId` skips a slot when re-checking
   * an existing one (updateScheduleActivity).
   *
   * Fase 174 (D-02, plan 174-04): `ctx` PRIMERO.
   */
  private async findOverlappingSchedule(
    ctx: TenantContext,
    params: {
      branchId: number;
      dayOfWeek: number;
      activityId: number;
      startTime: string;
      endTime: string;
      excludeScheduleId?: number;
    },
  ): Promise<{ id: number; startTime: string; endTime: string } | null> {
    const conditions = [
      tenantWhere(schema.schedules, ctx),
      eq(schema.schedules.branchId, params.branchId),
      eq(schema.schedules.dayOfWeek, params.dayOfWeek),
      eq(schema.schedules.activityId, params.activityId),
      eq(schema.schedules.isActive, true),
      lt(schema.schedules.startTime, params.endTime),
      gt(schema.schedules.endTime, params.startTime),
    ];
    if (params.excludeScheduleId !== undefined) {
      conditions.push(ne(schema.schedules.id, params.excludeScheduleId));
    }

    const [overlap] = await this.db
      .select({
        id: schema.schedules.id,
        startTime: schema.schedules.startTime,
        endTime: schema.schedules.endTime,
      })
      .from(schema.schedules)
      // Fase 174.1-05b: `tenantWhere` INLINE, redundante con el de `conditions`
      // arriba (D-02 del PATTERNS) — ESTE statement es el que el lint mira.
      .where(and(tenantWhere(schema.schedules, ctx), ...conditions))
      .limit(1);

    return overlap ?? null;
  }

  /**
   * Fase 174 (D-02, plan 174-04): `ctx` PRIMERO, filtra `schedules` en el
   * WHERE y `branches`/`activities` en el ON de sus joins.
   *
   * Phase 159-06: NO se le aplica la etiqueta derivada (D-15). Este lookup
   * es por scheduleId sin fecha/semana asociada -- lo usan createSchedule/
   * updateScheduleActivity/deleteSchedule para confirmar el slot recien
   * tocado, y getSlotDetail para el roster de una fecha puntual (admin).
   * D-17 acota la derivacion al read-model de horarios/app (getWeeklyGrid);
   * sumarla aca requeriria enhebrar (week, day) por todos esos call sites
   * sin necesidad real -- ninguno muestra el nombre de la clase como dato
   * primario para el socio.
   */
  /**
   * "Hoy" (YYYY-MM-DD) en la zona horaria de la sede, así un admin de BCN
   * trabajando tarde no queda bloqueado por la medianoche UTC del server.
   */
  private async todayForBranch(
    ctx: TenantContext,
    branchId: number,
  ): Promise<string> {
    const [branch] = await this.db
      .select({ timezone: schema.branches.timezone })
      .from(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, branchId),
        ),
      );
    return todayInTz(branch?.timezone ?? "America/Argentina/Buenos_Aires");
  }

  private async getScheduleSlot(
    ctx: TenantContext,
    scheduleId: number,
  ): Promise<ScheduleSlot | null> {
    const [row] = await this.db
      .select({
        id: schema.schedules.id,
        branchId: schema.schedules.branchId,
        branchName: schema.branches.name,
        activityId: schema.schedules.activityId,
        activityName: schema.activities.name,
        dayOfWeek: schema.schedules.dayOfWeek,
        startTime: schema.schedules.startTime,
        endTime: schema.schedules.endTime,
        isActive: schema.schedules.isActive,
        inactiveReason: schema.schedules.inactiveReason,
        deactivatedAt: schema.schedules.deactivatedAt,
        deletedFrom: schema.schedules.deletedFrom,
        isSpecial: schema.activities.isSpecial,
        specialLine: schema.activities.specialLine,
        coachUserId: schema.schedules.coachUserId,
      })
      .from(schema.schedules)
      .innerJoin(
        schema.branches,
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, schema.schedules.branchId),
        ),
      )
      .innerJoin(
        schema.activities,
        and(
          tenantWhere(schema.activities, ctx),
          eq(schema.activities.id, schema.schedules.activityId),
        ),
      )
      .where(
        and(
          tenantWhere(schema.schedules, ctx),
          eq(schema.schedules.id, scheduleId),
        ),
      );

    if (!row) return null;
    return {
      id: row.id,
      branchId: row.branchId,
      branchName: row.branchName,
      activityId: row.activityId,
      activityName: row.activityName,
      dayOfWeek: row.dayOfWeek,
      startTime: row.startTime,
      endTime: row.endTime,
      isActive: row.isActive,
      inactiveReason: row.inactiveReason,
      deactivatedAt: row.deactivatedAt?.toISOString() ?? null,
      deletedFrom: row.deletedFrom ?? null,
      isSpecial: row.isSpecial,
      specialLine: row.specialLine ?? null,
      coachUserId: row.coachUserId ?? null,
    };
  }
}
