// Module: share — lectura de los datos del resumen del año (fase 225, plan 02)
//
// Lee del alumno lo que `buildYearSummary` necesita y se lo pasa: sesiones, horas de clase,
// sedes, Aura, registros del día, regalos de Aura e ingreso. Todo se calcula al vuelo (D-06):
// no hay tabla del resumen. La ruta `GET /api/members/share/year`, la validación del Aura de
// cada tarjeta (plan 03) y el aviso (plan 04) llaman a estas mismas funciones.
//
// Reglas:
// - D-12: las sesiones salen SOLO de `completed_sessions` (la misma definición que Mi Templo).
//   Las horas de clase salen de las asistencias y solo sirven para la tarjeta «Mi momento».
//   El porcentaje (tarjeta 3) y los ejercicios (tarjeta 4) salen de la ASISTENCIA (plan 13 y 14):
//   es la base que comparte todo el gimnasio, no la de `completed_sessions` (que es del alumno).
// - `only` (validación del Aura de una tarjeta): solo paga la lectura cara de ESA tarjeta; sin piso
//   no hay lecturas caras (`yearLoadPlan`, T-225-39).
// - Privacidad: el porcentaje usa datos agregados de otros alumnos pero solo devuelve escalones
//   propios y el nombre de la sede; ningún dato ajeno sale de acá.
// - D-12: se acepta que el +2 de Aura por compartir mueva el número entre dos lecturas.
// - Privacidad (T-225-05): de los regalos de Aura solo se leen dos SUMAS. Nunca quién dio ni
//   quién recibió: esta capa no selecciona ningún dato de otra persona.
// - NO importa `service.ts` (los planes 03 y 04 importan este archivo desde `piece-kinds` y
//   `service`: evita el ciclo). Todas las consultas llevan `tenantWhere`.

import { and, eq, gte, inArray, isNotNull, lt, lte, sql } from "drizzle-orm";
import * as schema from "../../db/schema";
import { earnedRowsFilter } from "../aura/earned";
import { DEFAULT_TENANT_TIMEZONE, todayInTz } from "../shared/date-utils";
import { tenantWhere, type TenantContext } from "../shared/tenant";
import { toNumber, type DbInstance } from "./year-db";
import type { LevelRow } from "./year-exercise-rules";
import { loadYearExerciseTotals } from "./year-exercises";
import { loadTrainingDistribution } from "./year-percent";
import { yearPercentOf } from "./year-percent-rules";
import {
  AURA_ACTIVITY_TYPES,
  YEAR_ENTRY_REF,
  YEAR_FIRST_DAY,
  YEAR_FROM,
  YEAR_LAST_DAY,
  YEAR_TO,
  buildYearSummary,
  reachesFloor,
  yearLoadPlan,
  type YearSummaryFacts,
} from "./year-summary-rules";

const {
  users,
  branches,
  completedSessions,
  attendance,
  schedules,
  auraTransactions,
  auraGifts,
  checkInResponses,
  sharePieces,
} = schema;

/**
 * 'YYYY-MM-DD' de «hoy» en la zona de la sede del alumno (`branches.timezone`); sin sede o sin
 * zona, la del gimnasio por defecto. La usan la ruta y la validación de cada tarjeta.
 */
export async function branchToday(
  db: DbInstance,
  ctx: TenantContext,
  userId: number,
): Promise<string> {
  const [row] = await db
    .select({ timezone: branches.timezone })
    .from(users)
    .leftJoin(
      branches,
      and(eq(branches.id, users.branchId), tenantWhere(branches, ctx)),
    )
    .where(and(tenantWhere(users, ctx), eq(users.id, userId)))
    .limit(1);
  return todayInTz(row?.timezone ?? DEFAULT_TENANT_TIMEZONE);
}

/** Sesiones del año: fechas distintas de `completed_sessions` (la definición de Mi Templo). */
export async function countYearSessions(
  db: DbInstance,
  ctx: TenantContext,
  userId: number,
): Promise<number> {
  const [row] = await db
    .select({
      days: sql<number>`COUNT(DISTINCT ${completedSessions.date})`,
    })
    .from(completedSessions)
    .where(
      and(
        tenantWhere(completedSessions, ctx),
        eq(completedSessions.userId, userId),
        gte(completedSessions.date, YEAR_FIRST_DAY),
        lte(completedSessions.date, YEAR_LAST_DAY),
      ),
    );
  return toNumber(row?.days);
}

/** La entrada del resumen (presentación o bienvenida) ya se le mostró al alumno alguna vez. */
export async function wasYearEntryPresented(
  db: DbInstance,
  ctx: TenantContext,
  userId: number,
): Promise<boolean> {
  const [row] = await db
    .select({ id: sharePieces.id })
    .from(sharePieces)
    .where(
      and(
        tenantWhere(sharePieces, ctx),
        eq(sharePieces.userId, userId),
        eq(sharePieces.pieceKind, "year"),
        eq(sharePieces.pieceRef, YEAR_ENTRY_REF),
        isNotNull(sharePieces.firstPresentedAt),
      ),
    )
    .limit(1);
  return row !== undefined;
}

/**
 * Los hechos del resumen del año del alumno. `today` es la fecha local de su sede (`branchToday`).
 * El alumno ya tiene que haber pasado la regla de elegibilidad (adulto, rol alumno): esta función
 * solo lee.
 */
export async function loadYearSummary(
  db: DbInstance,
  ctx: TenantContext,
  userId: number,
  today: string,
  options?: { only?: number },
): Promise<YearSummaryFacts> {
  // (a) Sesiones del año: fecha, nivel y día de cada check-in (el nivel y el día alimentan los
  // ejercicios). Las sedes ya no se leen acá (D-29): la del porcentaje sale de la asistencia.
  const sessionRows = await db
    .select({
      date: completedSessions.date,
      level: completedSessions.sessionLevel,
      dayId: completedSessions.dayId,
    })
    .from(completedSessions)
    .where(
      and(
        tenantWhere(completedSessions, ctx),
        eq(completedSessions.userId, userId),
        gte(completedSessions.date, YEAR_FIRST_DAY),
        lte(completedSessions.date, YEAR_LAST_DAY),
      ),
    );

  // (b) Hora de inicio de la clase de cada asistencia del año.
  const startRows = await db
    .select({
      date: attendance.sessionDate,
      start: schedules.startTime,
    })
    .from(attendance)
    .innerJoin(
      schedules,
      and(eq(schedules.id, attendance.scheduleId), tenantWhere(schedules, ctx)),
    )
    .where(
      and(
        tenantWhere(attendance, ctx),
        eq(attendance.memberId, userId),
        gte(attendance.sessionDate, YEAR_FIRST_DAY),
        lte(attendance.sessionDate, YEAR_LAST_DAY),
      ),
    );

  // (c) Aura ganada del año (neta de reversas, sin restar canjes).
  const [earnedRow] = await db
    .select({
      earned: sql<number>`COALESCE(SUM(${auraTransactions.amount}), 0)`,
    })
    .from(auraTransactions)
    .where(
      and(
        tenantWhere(auraTransactions, ctx),
        eq(auraTransactions.userId, userId),
        earnedRowsFilter(),
        gte(auraTransactions.createdAt, sql`${YEAR_FROM}`),
        lt(auraTransactions.createdAt, sql`${YEAR_TO}`),
      ),
    );

  // (d) Actividades con Aura: un movimiento a favor suma una, una reversa (baja de encuentro) resta
  // una, sin bajar de cero.
  const [activityRow] = await db
    .select({
      net: sql<number>`GREATEST(COALESCE(SUM(CASE WHEN ${auraTransactions.amount} > 0 THEN 1 WHEN ${auraTransactions.amount} < 0 THEN -1 ELSE 0 END), 0), 0)`,
    })
    .from(auraTransactions)
    .where(
      and(
        tenantWhere(auraTransactions, ctx),
        eq(auraTransactions.userId, userId),
        inArray(auraTransactions.sourceType, [...AURA_ACTIVITY_TYPES]),
        gte(auraTransactions.createdAt, sql`${YEAR_FROM}`),
        lt(auraTransactions.createdAt, sql`${YEAR_TO}`),
      ),
    );

  // (e) Días con registro (energía, dolor, sueño).
  const [checkInRow] = await db
    .select({
      days: sql<number>`COUNT(DISTINCT ${checkInResponses.date})`,
    })
    .from(checkInResponses)
    .where(
      and(
        tenantWhere(checkInResponses, ctx),
        eq(checkInResponses.userId, userId),
        gte(checkInResponses.date, YEAR_FIRST_DAY),
        lte(checkInResponses.date, YEAR_LAST_DAY),
      ),
    );

  // (f) Aura dada y recibida: solo sumas, sin nombres (T-225-05).
  const [givenRow] = await db
    .select({
      total: sql<number>`COALESCE(SUM(${auraGifts.amount}), 0)`,
    })
    .from(auraGifts)
    .where(
      and(
        tenantWhere(auraGifts, ctx),
        eq(auraGifts.giverUserId, userId),
        eq(auraGifts.status, "vigente"),
        gte(auraGifts.sessionDate, YEAR_FIRST_DAY),
        lte(auraGifts.sessionDate, YEAR_LAST_DAY),
      ),
    );
  const [receivedRow] = await db
    .select({
      total: sql<number>`COALESCE(SUM(${auraGifts.amount}), 0)`,
    })
    .from(auraGifts)
    .where(
      and(
        tenantWhere(auraGifts, ctx),
        eq(auraGifts.receiverUserId, userId),
        eq(auraGifts.status, "vigente"),
        gte(auraGifts.sessionDate, YEAR_FIRST_DAY),
        lte(auraGifts.sessionDate, YEAR_LAST_DAY),
      ),
    );

  // (g) Ingreso: `users.created_at` como fecha local de la sede.
  const [joinedRow] = await db
    .select({
      createdAt: users.createdAt,
      timezone: branches.timezone,
    })
    .from(users)
    .leftJoin(
      branches,
      and(eq(branches.id, users.branchId), tenantWhere(branches, ctx)),
    )
    .where(and(tenantWhere(users, ctx), eq(users.id, userId)))
    .limit(1);
  const joinedAt = joinedRow
    ? todayInTz(
        joinedRow.timezone ?? DEFAULT_TENANT_TIMEZONE,
        joinedRow.createdAt,
      )
    : null;

  // (h) Lecturas caras, solo las que hacen falta (T-225-39).
  const plan = yearLoadPlan(
    reachesFloor(sessionRows.map((r) => r.date)),
    options?.only,
  );
  const percent = plan.percent
    ? yearPercentOf(userId, await loadTrainingDistribution(db, ctx))
    : null;
  const levelRows: LevelRow[] = sessionRows.map((r) => ({
    date: r.date,
    level: r.level,
    dayId: r.dayId,
  }));
  const exerciseTotals = plan.exercises
    ? await loadYearExerciseTotals(db, ctx, userId, levelRows)
    : null;

  return buildYearSummary({
    sessionDates: sessionRows.map((r) => r.date),
    classStarts: startRows.map((r) => ({ date: r.date, start: r.start })),
    joinedAt,
    today,
    auraEarned: toNumber(earnedRow?.earned),
    auraActivities: toNumber(activityRow?.net),
    checkInDays: toNumber(checkInRow?.days),
    auraGiven: toNumber(givenRow?.total),
    auraReceived: toNumber(receivedRow?.total),
    percent,
    exerciseTotals,
  });
}
