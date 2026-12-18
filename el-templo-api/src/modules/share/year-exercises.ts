// Module: share — lectura de los ejercicios de un alumno en una ventana de fechas (año: fase 225,
// plan 14, D-31/D-33; cualquier ventana: fase 225.1, plan 01, D-16)
//
// `loadExerciseTotals` recibe la ventana y sirve al año, a la semana y al mes: es UNA sola consulta
// y UNA sola clasificación (D-16, pedido de Franco). `loadYearExerciseTotals` conserva su nombre y
// su firma como envoltorio con `YEAR_WINDOW`: el año es un caso más y sus números no cambian.
//
// Cruza cada asistencia del alumno con la sesión aprobada de su nivel ese día (relevamiento §3:
// 100% de cobertura medida en producción) y suma por familia lo prescripto. El cruce reutiliza las
// funciones de `/sessions` (semana, día, nivel efectivo del sábado ROM, kairos→alfa) vía
// `year-exercise-rules.ts`: nada de eso se reimplementa acá. La clasificación y los totales viven
// ahí, donde están probados en unit.
//
// Costo por alumno: hasta ~250 fechas, una consulta de sesiones por el índice único de `day_id` y
// unas miles de filas de prescripciones. Sin caché, a diferencia del plan 13 (la distribución del
// gimnasio es la misma para todos; esto es por alumno).
//
// Tenancy (T-225-34): `tenantWhere` en CADA tabla, también en los joins. `sessions.day_id` es
// único global, así que filtrar por gimnasio no es opcional.
//
// NO importa `service.ts`, `piece-kinds.ts`, `year-piece.ts` ni `year-summary.ts` (el plan 15
// importa este archivo desde `year-summary.ts`: se armaría un ciclo).

import { and, eq, gte, inArray, lte } from "drizzle-orm";
import * as schema from "../../db/schema";
import { tenantWhere, type TenantContext } from "../shared/tenant";
import { toNumber, type DbInstance } from "./year-db";
import {
  exerciseTotalsOf,
  isPlanActivity,
  levelByDate,
  planDayCandidates,
  sessionFamilyTotals,
  type LevelRow,
  type PrescriptionRow,
} from "./year-exercise-rules";
import {
  emptyYearExerciseTotals,
  type FamilyTotals,
  type YearExerciseTotals,
} from "./year-exercise-lines";
import { YEAR_WINDOW, type DateWindow } from "./year-summary-rules";

const {
  activities,
  attendance,
  dayModes,
  exercises,
  schedules,
  sessionBlocks,
  sessionPrescriptions,
  sessions,
  users,
} = schema;

const ROM_SESSION_MODE = "rom";
const APPROVED_STATUS = "approved";
const MAIN_EXERCISE_TYPE = "main";

function zeroTotals(): FamilyTotals {
  return {
    pullUps: 0,
    vertical: 0,
    plank: 0,
    squats: 0,
    rows: 0,
    pushUps: 0,
    lunges: 0,
    frontLever: 0,
  };
}

/**
 * Totales de ejercicios del año de un alumno. `levelRows` son las filas de `completed_sessions`
 * que `loadYearSummary` ya leyó (no se vuelve a consultar).
 */
export async function loadYearExerciseTotals(
  db: DbInstance,
  ctx: TenantContext,
  userId: number,
  levelRows: readonly LevelRow[],
): Promise<YearExerciseTotals> {
  return loadExerciseTotals(db, ctx, userId, levelRows, YEAR_WINDOW);
}

/**
 * Totales de ejercicios de un alumno en `window` (los dos días incluidos). `levelRows` son las
 * filas de `completed_sessions` de esa misma ventana, ya leídas por quien llama.
 */
export async function loadExerciseTotals(
  db: DbInstance,
  ctx: TenantContext,
  userId: number,
  levelRows: readonly LevelRow[],
  window: DateWindow,
): Promise<YearExerciseTotals> {
  // (1) Fechas de asistencia a la plani regular (General y ROM, no especiales). Sin filtro por
  // fuente de asistencia: es la misma base que el porcentaje del plan 13.
  const attended = await db
    .select({
      sessionDate: attendance.sessionDate,
      activityName: activities.name,
      isSpecial: activities.isSpecial,
    })
    .from(attendance)
    .innerJoin(
      schedules,
      and(eq(schedules.id, attendance.scheduleId), tenantWhere(schedules, ctx)),
    )
    .innerJoin(
      activities,
      and(
        eq(activities.id, schedules.activityId),
        tenantWhere(activities, ctx),
      ),
    )
    .where(
      and(
        tenantWhere(attendance, ctx),
        eq(attendance.memberId, userId),
        gte(attendance.sessionDate, window.firstDay),
        lte(attendance.sessionDate, window.lastDay),
      ),
    );
  const dates = [
    ...new Set(
      attended
        .filter((a) => isPlanActivity(a.activityName, a.isSpecial))
        .map((a) => a.sessionDate),
    ),
  ];

  // (2) Nivel de reserva: el del alumno, para las fechas sin foto de nivel.
  const [userRow] = await db
    .select({ level: users.level })
    .from(users)
    .where(and(tenantWhere(users, ctx), eq(users.id, userId)))
    .limit(1);
  const fallbackLevel: string = userRow?.level ?? "";

  // (3) Días ROM del gimnasio (igual que /sessions/weekly).
  const modeRows = await db
    .select({ dayOfWeek: dayModes.dayOfWeek })
    .from(dayModes)
    .where(
      and(
        tenantWhere(dayModes, ctx),
        eq(dayModes.sessionMode, ROM_SESSION_MODE),
      ),
    );
  const romDayNumbers = new Set<number>(modeRows.map((r) => r.dayOfWeek));

  // (4) Candidatas por fecha, con el nivel de cada fecha.
  const levels = levelByDate(levelRows);
  const candidates = new Set<string>();
  for (const date of dates) {
    const list = planDayCandidates(
      date,
      levels.get(date) ?? fallbackLevel,
      romDayNumbers,
    );
    if (list) for (const c of list) candidates.add(c);
  }
  const emptyTotals: YearExerciseTotals = emptyYearExerciseTotals();
  if (candidates.size === 0) return emptyTotals;

  // (5) Sesiones aprobadas que existen. `day_id` es único global: el gimnasio se filtra igual.
  const existing = await db
    .select({ id: sessions.id, dayId: sessions.dayId })
    .from(sessions)
    .where(
      and(
        tenantWhere(sessions, ctx),
        inArray(sessions.dayId, [...candidates]),
        eq(sessions.status, APPROVED_STATUS),
      ),
    );
  if (existing.length === 0) return emptyTotals;

  // (6) Prescripciones principales de esas sesiones. El descarte de bloques ALT y la regla de
  // Deuteros los hace `sessionFamilyTotals` (probados en unit), no el SQL.
  const prescriptionRows = await db
    .select({
      dayId: sessions.dayId,
      blockId: sessionBlocks.id,
      role: sessionBlocks.role,
      formatName: sessionBlocks.formatName,
      formatParams: sessionBlocks.formatParams,
      exerciseName: sessionPrescriptions.exerciseName,
      contraction: sessionPrescriptions.contraction,
      reps: sessionPrescriptions.reps,
      seconds: sessionPrescriptions.seconds,
      route: exercises.route,
      category: exercises.category,
    })
    .from(sessionPrescriptions)
    .innerJoin(
      sessionBlocks,
      and(
        eq(sessionBlocks.id, sessionPrescriptions.blockId),
        tenantWhere(sessionBlocks, ctx),
      ),
    )
    .innerJoin(
      sessions,
      and(eq(sessions.id, sessionBlocks.sessionId), tenantWhere(sessions, ctx)),
    )
    .leftJoin(
      exercises,
      and(
        eq(exercises.id, sessionPrescriptions.exerciseId),
        tenantWhere(exercises, ctx),
      ),
    )
    .where(
      and(
        tenantWhere(sessionPrescriptions, ctx),
        eq(sessionPrescriptions.exerciseType, MAIN_EXERCISE_TYPE),
        inArray(
          sessionBlocks.sessionId,
          existing.map((s) => s.id),
        ),
      ),
    );

  const rows: PrescriptionRow[] = prescriptionRows.map((r) => ({
    dayId: r.dayId,
    blockId: r.blockId,
    role: r.role,
    formatName: r.formatName,
    formatParams: r.formatParams,
    exerciseName: r.exerciseName,
    contraction: r.contraction,
    reps: toNumber(r.reps),
    seconds: toNumber(r.seconds),
    route: r.route,
    category: r.category,
  }));

  // (7) Cada sesión existente cuenta aunque no tenga filas de familia: sin esto un kairos caería
  // a la alfa sin razón.
  const totalsByDay = sessionFamilyTotals(rows);
  const sessionsMap = new Map<string, FamilyTotals>();
  for (const s of existing) {
    sessionsMap.set(s.dayId, totalsByDay.get(s.dayId) ?? zeroTotals());
  }

  // (8) Suma de la ventana.
  return exerciseTotalsOf({
    dates,
    levels,
    fallbackLevel,
    romDayNumbers,
    sessions: sessionsMap,
  });
}
