// Module: share — sesiones y ejercicios de una semana o un mes (fase 225.1, plan 01, D-16/D-17/D-18)
//
// `loadPeriodFacts` lee de UN alumno lo que necesitan «Mi semana» y «Mi mes»: las sesiones de la
// ventana (días distintos de `completed_sessions`, como la tarjeta 1 del año) y las líneas de
// ejercicios con la escala fina. Reutiliza el cálculo del año: `loadSessionRows` (misma lectura de
// sesiones) y `loadExerciseTotals` (misma consulta y misma clasificación, con otra ventana). No
// hay una segunda consulta ni un segundo redondeo.
//
// La fase 227 lo conecta: lo usan la pieza, la ruta de Ágora y el aviso. La ventana la arma quien
// llama (`weekWindowOf` / `monthWindowOf` de `period-rules.ts`) y se valida acá antes de consultar.
// `loadOfferedPeriod` arma «la semana que se ofrece» (desde su viernes, `offeredWeekRef`) o «el
// último mes cerrado» completos.
//
// Sin sesiones suficientes no hay pieza, así que no se paga la lectura cara de prescripciones:
// `minSessions` corta antes de ella y, en el aviso, `stopIfSeen` corta antes de leer sesiones.
//
// NO importa `service.ts`, `piece-kinds.ts` ni `year-piece.ts` (ciclos conocidos del share).

import type { TenantContext } from "../shared/tenant";
import {
  PERIOD_MIN_SESSIONS,
  buildPeriodFacts,
  isValidWindow,
  offeredRef,
  meetsPeriodMinimum,
  periodWindowOf,
  type PeriodFacts,
  type PeriodKind,
} from "./period-rules";
import { readPeriodPieceState } from "./period-piece-state";
import { loadSessionRows } from "./session-rows";
import type { DbInstance } from "./year-db";
import { loadExerciseTotals } from "./year-exercises";
import type { ExerciseLine } from "./year-exercise-lines";
import type { DateWindow } from "./year-summary-rules";

export {
  readPeriodPieceState,
  type PeriodPieceState,
} from "./period-piece-state";

/**
 * Sesiones y líneas de ejercicios del alumno en `window`. Rechaza una ventana inválida sin
 * consultar. Con menos sesiones que `opts.minSessions` (por defecto 1) devuelve las sesiones y NO
 * lee ejercicios (D-04: por debajo del mínimo no hay pieza y no se paga la lectura cara).
 */
export async function loadPeriodFacts(
  db: DbInstance,
  ctx: TenantContext,
  userId: number,
  window: DateWindow,
  opts: { minSessions?: number } = {},
): Promise<PeriodFacts> {
  if (!isValidWindow(window)) {
    throw new Error(
      `Ventana de fechas inválida: ${window.firstDay} a ${window.lastDay}`,
    );
  }
  const rows = await loadSessionRows(db, ctx, userId, window);
  const sessionDates = rows.map((r) => r.date);
  const empty = buildPeriodFacts({
    window,
    sessionDates,
    exerciseTotals: null,
  });
  if (empty.sessions < (opts.minSessions ?? 1)) {
    return { sessions: empty.sessions, dates: empty.dates, lines: [] };
  }

  const totals = await loadExerciseTotals(db, ctx, userId, rows, window);
  return buildPeriodFacts({ window, sessionDates, exerciseTotals: totals });
}

/**
 * Sesiones del alumno en `window`: la misma cuenta que la pieza (fechas distintas dentro de la
 * ventana), sin leer ejercicios.
 */
export async function countPeriodSessions(
  db: DbInstance,
  ctx: TenantContext,
  userId: number,
  window: DateWindow,
): Promise<number> {
  if (!isValidWindow(window)) {
    throw new Error(
      `Ventana de fechas inválida: ${window.firstDay} a ${window.lastDay}`,
    );
  }
  const rows = await loadSessionRows(db, ctx, userId, window);
  return buildPeriodFacts({
    window,
    sessionDates: rows.map((r) => r.date),
    exerciseTotals: null,
  }).sessions;
}

/** La semana que se ofrece o el último mes cerrado del alumno, con lo que muestra la pieza. */
export interface OfferedPeriod {
  kind: PeriodKind;
  /** YYYYMMDD (el lunes) para la semana, YYYYMM para el mes. */
  ref: number;
  start: string;
  end: string;
  sessions: number;
  /** Las fechas con sesión del período ('YYYY-MM-DD'): la tira de días de «Mi semana». */
  days: string[];
  exercises: ExerciseLine[];
  presented: boolean;
  shared: boolean;
}

/**
 * D-04, D-09, D-10: el período que se ofrece al alumno (`offeredRef`), o null si no hay nada que
 * ofrecer.
 * `today` es la fecha local de la sede del alumno (`branchToday`).
 *
 * - `stopIfSeen: true` (el aviso, supuesto 4): si la pieza ya se presentó o se compartió, devuelve
 *   null SIN leer sesiones.
 * - `stopIfSeen: false` (la tarjeta de Ágora, D-10): devuelve el período aunque ya se haya visto o
 *   compartido, con `presented` y `shared` para que la tarjeta lo marque.
 *
 * Con menos sesiones que el mínimo (2 la semana, 4 el mes) devuelve null sin leer ejercicios.
 */
export async function loadOfferedPeriod(
  db: DbInstance,
  ctx: TenantContext,
  userId: number,
  kind: PeriodKind,
  today: string,
  opts: { stopIfSeen: boolean },
): Promise<OfferedPeriod | null> {
  const ref = offeredRef(kind, today);
  const window = periodWindowOf(kind, ref);
  if (!window) return null;

  const state = await readPeriodPieceState(db, ctx, userId, kind, ref);
  if (opts.stopIfSeen && (state.presented || state.shared)) return null;

  const facts = await loadPeriodFacts(db, ctx, userId, window, {
    minSessions: PERIOD_MIN_SESSIONS[kind],
  });
  if (!meetsPeriodMinimum(kind, facts.sessions)) return null;

  return {
    kind,
    ref,
    start: window.firstDay,
    end: window.lastDay,
    sessions: facts.sessions,
    days: facts.dates,
    exercises: facts.lines,
    presented: state.presented,
    shared: state.shared,
  };
}
