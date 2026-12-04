/**
 * Accionables del profe (fase 222, plan 04): cargas en lote de los datos de cada alumno.
 *
 * Todo en lote, con `inArray` sobre los alumnos del roster y un número fijo de consultas por
 * clase (5 a 6) sin importar cuántos alumnos haya (sin N+1). Cada consulta lleva `tenantWhere`
 * en el `where` y en el `ON` de cada join (T-222-12).
 *
 * - D-04: sin permiso (`includeCheckIns: false`) NO se consulta `check_in_responses` y
 *   `checkInRows` queda en `null` (T-222-13).
 * - D-05 / DP-7: `priorTrialCount` cuenta reservas `is_trial` anteriores a la clase que no
 *   están canceladas (`no_show` cuenta).
 * - D-06: la primera paga es el `MIN(start_date)` de suscripciones `paga` con `price_paid > 0`,
 *   `price_type_applied` distinto de `zero` y plan que no es de prueba. Sin filtro de estado y
 *   sin mirar `users.membership_kind_override`.
 * - D-06 / DP-5 (Franco, opción A): la fecha de inicio es la MENOR entre la primera paga y la
 *   primera asistencia por Wellhub (`firstStartDateOf`, regla pura de `rules.ts`). Las clases
 *   desde el inicio son las asistencias en [inicio, día de la clase) menos las de una reserva
 *   de prueba del mismo alumno, horario y día (`attendance` no guarda la reserva).
 * - D-07 / DP-3: el registro del día es la ventana de 7 días que termina en `referenceDate`.
 * - D-08: solo se leen tablas que ya existen; no se agrega ningún dato de lesión.
 * - D-09: la asistencia anterior es `MAX(session_date) < día de la clase`, en lote.
 */
import { and, eq, gt, gte, inArray, lt, lte, max, min, ne } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import * as schema from "../../db/schema";
import {
  addDays,
  DEFAULT_TENANT_TIMEZONE,
  todayInTz,
} from "../shared/date-utils";
import { tenantWhere, type TenantContext } from "../shared/tenant";
import { toUtcDateStr } from "../shared/tenure-milestones";
import { WELLHUB_ATTENDANCE_SOURCES } from "../shared/wellhub-sources";
import { daysBetween, firstStartDateOf } from "./rules";
import type {
  AccionableCheckInRow,
  AccionableMemberFacts,
  AccionableQuestionnaire,
} from "./types";

type DbInstance = MySql2Database<typeof schema>;

/** "Nuevo" dura 30 días (día 1 a 30): candidatos = hasta 29 días de diferencia (D-06). */
const NUEVO_MAX_DAYS_BETWEEN = 29;
/** Largo de la ventana del registro del día, en días (DP-3). */
const CHECKIN_WINDOW_DAYS = 7;

/** Un alumno del roster, tal como lo arman las rutas del diálogo. */
export interface AccionableRosterEntry {
  memberId: number;
  /** La reserva de ESTA clase es de prueba. */
  isTrial: boolean;
  dateOfBirth: string | null;
  createdAt: Date | string | null;
  questionnaire: AccionableQuestionnaire | null;
}

/** Una fecha que viene de MySQL (string o Date) como `YYYY-MM-DD`; null si no sirve. */
function asDateStr(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return toUtcDateStr(value);
  const s = String(value);
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
}

/** Clave para cruzar una asistencia con una reserva de prueba (alumno + horario + día). */
function slotKey(memberId: number, scheduleId: number, date: string): string {
  return `${memberId}|${scheduleId}|${date}`;
}

/**
 * Hoy en la zona de la sede del horario. Horario no encontrado → zona por defecto del
 * gimnasio. Mismo patrón que `attendance/routes.ts`.
 */
export async function loadScheduleToday(
  db: DbInstance,
  ctx: TenantContext,
  scheduleId: number,
): Promise<string> {
  const [slot] = await db
    .select({ timezone: schema.branches.timezone })
    .from(schema.schedules)
    .innerJoin(
      schema.branches,
      and(
        tenantWhere(schema.branches, ctx),
        eq(schema.branches.id, schema.schedules.branchId),
      ),
    )
    .where(
      and(
        tenantWhere(schema.schedules, ctx),
        eq(schema.schedules.id, scheduleId),
      ),
    )
    .limit(1);
  return todayInTz(slot?.timezone ?? DEFAULT_TENANT_TIMEZONE);
}

/** D-09: `MAX(session_date) < classDate` por alumno, en una sola consulta. */
export async function loadPreviousAttendanceDates(
  db: DbInstance,
  ctx: TenantContext,
  memberIds: number[],
  classDate: string,
): Promise<Map<number, string>> {
  const result = new Map<number, string>();
  if (memberIds.length === 0) return result;
  const rows = await db
    .select({
      memberId: schema.attendance.memberId,
      lastDate: max(schema.attendance.sessionDate),
    })
    .from(schema.attendance)
    .where(
      and(
        tenantWhere(schema.attendance, ctx),
        inArray(schema.attendance.memberId, memberIds),
        lt(schema.attendance.sessionDate, classDate),
      ),
    )
    .groupBy(schema.attendance.memberId);
  for (const row of rows) {
    const date = asDateStr(row.lastDate);
    if (date !== null) result.set(row.memberId, date);
  }
  return result;
}

/**
 * Los datos de cada alumno del roster, en el orden de `input.roster`.
 *
 * Consultas (número fijo, sin importar cuántos alumnos haya):
 *   1. asistencia anterior (se saltea si viene `previousAttendance`)
 *   2. primera paga
 *   3. primera asistencia Wellhub
 *   4. reservas de prueba
 *   5. registro del día (solo si `includeCheckIns`)
 *   6. asistencias desde el inicio (solo si hay candidatos a "Nuevo")
 */
export async function loadAccionableFacts(
  db: DbInstance,
  ctx: TenantContext,
  input: {
    classDate: string;
    referenceDate: string;
    includeCheckIns: boolean;
    roster: AccionableRosterEntry[];
    previousAttendance?: Map<number, string>;
  },
): Promise<AccionableMemberFacts[]> {
  const { classDate, referenceDate, includeCheckIns, roster } = input;
  const memberIds = roster.map((r) => r.memberId);
  if (memberIds.length === 0) return [];

  const [previousAttendance, paidRows, wellhubRows, trialRows, checkInDbRows] =
    await Promise.all([
      input.previousAttendance !== undefined
        ? Promise.resolve(input.previousAttendance)
        : loadPreviousAttendanceDates(db, ctx, memberIds, classDate),
      // D-06: primera paga. membership_kind_override se ignora a propósito.
      db
        .select({
          userId: schema.subscriptions.userId,
          firstDate: min(schema.subscriptions.startDate),
        })
        .from(schema.subscriptions)
        .innerJoin(
          schema.subscriptionPlans,
          and(
            tenantWhere(schema.subscriptionPlans, ctx),
            eq(schema.subscriptionPlans.id, schema.subscriptions.planId),
          ),
        )
        .where(
          and(
            tenantWhere(schema.subscriptions, ctx),
            inArray(schema.subscriptions.userId, memberIds),
            eq(schema.subscriptions.membershipKind, "paga"),
            gt(schema.subscriptions.pricePaid, 0),
            ne(schema.subscriptions.priceTypeApplied, "zero"),
            eq(schema.subscriptionPlans.isTrial, false),
          ),
        )
        .groupBy(schema.subscriptions.userId),
      // DP-5: primera asistencia por Wellhub (validada o manual).
      db
        .select({
          memberId: schema.attendance.memberId,
          firstDate: min(schema.attendance.sessionDate),
        })
        .from(schema.attendance)
        .where(
          and(
            tenantWhere(schema.attendance, ctx),
            inArray(schema.attendance.memberId, memberIds),
            inArray(schema.attendance.source, [...WELLHUB_ATTENDANCE_SOURCES]),
            lte(schema.attendance.sessionDate, classDate),
          ),
        )
        .groupBy(schema.attendance.memberId),
      // D-05 / DP-7: reservas de prueba no canceladas, hasta el día de la clase.
      db
        .select({
          memberId: schema.bookings.memberId,
          bookingDate: schema.bookings.bookingDate,
          scheduleId: schema.bookings.scheduleId,
        })
        .from(schema.bookings)
        .where(
          and(
            tenantWhere(schema.bookings, ctx),
            inArray(schema.bookings.memberId, memberIds),
            eq(schema.bookings.isTrial, true),
            ne(schema.bookings.status, "cancelado"),
            lte(schema.bookings.bookingDate, classDate),
          ),
        ),
      // D-07 / DP-3: registro del día de la ventana. D-04: sin permiso no se consulta.
      includeCheckIns
        ? db
            .select({
              userId: schema.checkInResponses.userId,
              date: schema.checkInResponses.date,
              questionType: schema.checkInResponses.questionType,
              value: schema.checkInResponses.value,
              bodyArea: schema.checkInResponses.bodyArea,
            })
            .from(schema.checkInResponses)
            .where(
              and(
                tenantWhere(schema.checkInResponses, ctx),
                inArray(schema.checkInResponses.userId, memberIds),
                gte(
                  schema.checkInResponses.date,
                  addDays(referenceDate, -(CHECKIN_WINDOW_DAYS - 1)),
                ),
                lte(schema.checkInResponses.date, referenceDate),
              ),
            )
        : Promise.resolve(null),
    ]);

  const firstPaid = new Map<number, string>();
  for (const row of paidRows) {
    const date = asDateStr(row.firstDate);
    if (date !== null) firstPaid.set(row.userId, date);
  }
  const firstWellhub = new Map<number, string>();
  for (const row of wellhubRows) {
    const date = asDateStr(row.firstDate);
    if (date !== null) firstWellhub.set(row.memberId, date);
  }

  // DP-5: fecha de inicio de cada alumno (la regla vive en `rules.ts`).
  const firstStart = new Map<number, string>();
  for (const memberId of memberIds) {
    const start = firstStartDateOf(
      firstPaid.get(memberId) ?? null,
      firstWellhub.get(memberId) ?? null,
    );
    if (start !== null) firstStart.set(memberId, start);
  }

  // D-06: candidatos a "Nuevo" (inicio hasta el día de la clase, día 1 a 30).
  const candidateIds: number[] = [];
  let earliestCandidateStart: string | null = null;
  for (const [memberId, start] of firstStart) {
    if (
      start <= classDate &&
      daysBetween(start, classDate) <= NUEVO_MAX_DAYS_BETWEEN
    ) {
      candidateIds.push(memberId);
      if (earliestCandidateStart === null || start < earliestCandidateStart) {
        earliestCandidateStart = start;
      }
    }
  }

  // Reservas de prueba: por alumno, para `priorTrialCount` y para descontar clases (DP-5).
  const priorTrials = new Map<number, number>();
  const trialSlots = new Set<string>();
  for (const row of trialRows) {
    const date = asDateStr(row.bookingDate);
    if (date === null) continue;
    trialSlots.add(slotKey(row.memberId, row.scheduleId, date));
    if (date < classDate) {
      priorTrials.set(row.memberId, (priorTrials.get(row.memberId) ?? 0) + 1);
    }
  }

  // Clases desde el inicio: UNA consulta para todos los candidatos.
  const classesSinceStart = new Map<number, number>();
  if (candidateIds.length > 0 && earliestCandidateStart !== null) {
    const attendedRows = await db
      .select({
        memberId: schema.attendance.memberId,
        sessionDate: schema.attendance.sessionDate,
        scheduleId: schema.attendance.scheduleId,
      })
      .from(schema.attendance)
      .where(
        and(
          tenantWhere(schema.attendance, ctx),
          inArray(schema.attendance.memberId, candidateIds),
          gte(schema.attendance.sessionDate, earliestCandidateStart),
          lt(schema.attendance.sessionDate, classDate),
        ),
      );
    for (const row of attendedRows) {
      const date = asDateStr(row.sessionDate);
      const start = firstStart.get(row.memberId);
      if (date === null || start === undefined || date < start) continue;
      // DP-5: la sesión de prueba no cuenta como clase.
      if (
        row.scheduleId !== null &&
        trialSlots.has(slotKey(row.memberId, row.scheduleId, date))
      ) {
        continue;
      }
      classesSinceStart.set(
        row.memberId,
        (classesSinceStart.get(row.memberId) ?? 0) + 1,
      );
    }
  }

  const checkInsByMember = new Map<number, AccionableCheckInRow[]>();
  if (checkInDbRows !== null) {
    for (const row of checkInDbRows) {
      const list = checkInsByMember.get(row.userId) ?? [];
      list.push({
        date: row.date,
        questionType: row.questionType,
        value: row.value,
        bodyArea: row.bodyArea,
      });
      checkInsByMember.set(row.userId, list);
    }
  }

  return roster.map((entry) => ({
    memberId: entry.memberId,
    isTrial: entry.isTrial,
    dateOfBirth: entry.dateOfBirth,
    createdAt: toUtcDateStr(entry.createdAt),
    questionnaire: entry.questionnaire,
    priorTrialCount: priorTrials.get(entry.memberId) ?? 0,
    firstStartDate: firstStart.get(entry.memberId) ?? null,
    classesSinceStart: classesSinceStart.get(entry.memberId) ?? 0,
    previousAttendanceDate: previousAttendance.get(entry.memberId) ?? null,
    // D-04: null = el rol no ve el registro; [] = lo ve y no tiene respuestas.
    checkInRows:
      checkInDbRows === null
        ? null
        : (checkInsByMember.get(entry.memberId) ?? []),
  }));
}
