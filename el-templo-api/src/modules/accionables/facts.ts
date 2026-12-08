/**
 * Accionables del profe (fase 222, plan 04): cargas en lote de los datos de cada alumno.
 *
 * Todo en lote, con `inArray` sobre los alumnos del roster y un número fijo de consultas por
 * clase (5 a 8) sin importar cuántos alumnos haya (sin N+1). Cada consulta lleva `tenantWhere`
 * en el `where` y en el `ON` de cada join (T-222-12). Las cargas de inicio y de clases viven en
 * `member-start.ts` (222.1, DP-4): las usa también El comienzo.
 *
 * - D-04: sin permiso (`includeCheckIns: false`) NO se consulta `check_in_responses` y
 *   `checkInRows` queda en `null` (T-222-13).
 * - D-05 / DP-7: `priorTrialCount` cuenta reservas `is_trial` anteriores a la clase que no
 *   están canceladas (`no_show` cuenta).
 * - D-06: la primera paga es el `MIN(start_date)` de suscripciones `paga` de un plan que no es de
 *   prueba, sin mirar el precio (ver `member-start.ts`). Sin filtro de estado y
 *   sin mirar `users.membership_kind_override`.
 * - D-06 / DP-5 (Franco, opción A): la fecha de inicio es la MENOR entre la primera paga y la
 *   primera asistencia por Wellhub (`firstStartDateOf`, regla pura de `rules.ts`). Las clases
 *   desde el inicio son las asistencias en [inicio, día de la clase) menos las de una reserva
 *   de prueba del mismo alumno, horario y día (`attendance` no guarda la reserva).
 * - D-07 / DP-3: el registro del día es la ventana de 7 días que termina en `referenceDate`.
 * - D-08: solo se leen tablas que ya existen; no se agrega ningún dato de lesión.
 * - D-09: la asistencia anterior es `MAX(session_date) < día de la clase`, en lote.
 * - 222.1 D-13 / DP-10: el avance de El comienzo de los candidatos a "Nuevo" se carga en lote
 *   (`loadComienzoReadCounts`); null = no es elegible a la tarjeta.
 */
import { and, eq, gte, inArray, lt, lte, max } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import * as schema from "../../db/schema";
import {
  addDays,
  DEFAULT_TENANT_TIMEZONE,
  todayInTz,
} from "../shared/date-utils";
import { loadComienzoReadCounts } from "../comienzo/progress";
import type { InvitationRosterTag } from "../referrals/invitation-roster-tag";
import { tenantWhere, type TenantContext } from "../shared/tenant";
import { toUtcDateStr } from "../shared/tenure-milestones";
import {
  asDateStr,
  countClassesSinceStart,
  loadFirstStartDates,
  loadTrialBookingRows,
  trialSlotKey,
} from "./member-start";
import { CHECKIN_WINDOW_DAYS, NUEVO_DAYS, daysBetween } from "./rules";
import type {
  AccionableCheckInRow,
  AccionableMemberFacts,
  AccionableQuestionnaire,
} from "./types";

type DbInstance = MySql2Database<typeof schema>;

/** "Nuevo" dura 30 días (día 1 a 30): candidatos = hasta 29 días de diferencia (D-06). */
const NUEVO_MAX_DAYS_BETWEEN = NUEVO_DAYS - 1;

/** Un alumno del roster, tal como lo arman las rutas del diálogo. */
export interface AccionableRosterEntry {
  memberId: number;
  /** La reserva de ESTA clase es de prueba. */
  isTrial: boolean;
  /** Marca de invitación del roster (`loadInvitationRosterTags`); null = no es invitado. */
  invitation: InvitationRosterTag | null;
  dateOfBirth: string | null;
  createdAt: Date | string | null;
  questionnaire: AccionableQuestionnaire | null;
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
 *   2. primera paga y 3. primera asistencia Wellhub (`loadFirstStartDates`, en `member-start.ts`)
 *   4. reservas de prueba (`loadTrialBookingRows`, en `member-start.ts`)
 *   5. registro del día (solo si `includeCheckIns`)
 *   6. asistencias desde el inicio (`countClassesSinceStart`, solo si hay candidatos a "Nuevo")
 *   7. fecha de corte de El comienzo y 8. avance (`loadComienzoReadCounts`, solo si hay candidatos
 *      a "Nuevo"; 222.1 D-13)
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

  const [previousAttendance, firstStart, trialRows, checkInDbRows] =
    await Promise.all([
      input.previousAttendance !== undefined
        ? Promise.resolve(input.previousAttendance)
        : loadPreviousAttendanceDates(db, ctx, memberIds, classDate),
      // D-06 / DP-5: fecha de inicio (primera paga o primera Wellhub, la menor).
      loadFirstStartDates(db, ctx, memberIds, { wellhubThrough: classDate }),
      // D-05 / DP-7: reservas de prueba no canceladas, hasta el día de la clase.
      loadTrialBookingRows(db, ctx, memberIds, { through: classDate }),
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

  // D-06: candidatos a "Nuevo" (inicio hasta el día de la clase, día 1 a 30).
  const candidateStarts = new Map<number, string>();
  for (const [memberId, start] of firstStart) {
    if (
      start <= classDate &&
      daysBetween(start, classDate) <= NUEVO_MAX_DAYS_BETWEEN
    ) {
      candidateStarts.set(memberId, start);
    }
  }

  // Reservas de prueba: por alumno, para `priorTrialCount` y para descontar clases (DP-5).
  const priorTrials = new Map<number, number>();
  const trialSlots = new Set<string>();
  for (const row of trialRows) {
    const date = row.date;
    trialSlots.add(trialSlotKey(row.memberId, row.scheduleId, date));
    if (date < classDate) {
      priorTrials.set(row.memberId, (priorTrials.get(row.memberId) ?? 0) + 1);
    }
  }

  // Clases desde el inicio (UNA consulta para todos los candidatos) y avance de El comienzo
  // (222.1 D-13, en lote): las dos solo si hay candidatos a "Nuevo", en paralelo.
  const [classesSinceStart, comienzoReadCounts] =
    candidateStarts.size > 0
      ? await Promise.all([
          countClassesSinceStart(db, ctx, candidateStarts, trialSlots, {
            before: classDate,
          }),
          loadComienzoReadCounts(db, ctx, candidateStarts),
        ])
      : [new Map<number, number>(), new Map<number, number>()];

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
    invitation:
      entry.invitation === null
        ? null
        : {
            used: entry.invitation.accessesUsed,
            budget: entry.invitation.accessesBudget,
          },
    dateOfBirth: entry.dateOfBirth,
    createdAt: toUtcDateStr(entry.createdAt),
    questionnaire: entry.questionnaire,
    priorTrialCount: priorTrials.get(entry.memberId) ?? 0,
    firstStartDate: firstStart.get(entry.memberId) ?? null,
    classesSinceStart: classesSinceStart.get(entry.memberId) ?? 0,
    comienzoReadCount: comienzoReadCounts.get(entry.memberId) ?? null,
    previousAttendanceDate: previousAttendance.get(entry.memberId) ?? null,
    // D-04: null = el rol no ve el registro; [] = lo ve y no tiene respuestas.
    checkInRows:
      checkInDbRows === null
        ? null
        : (checkInsByMember.get(entry.memberId) ?? []),
  }));
}
