// Module: share — sesiones y ejercicios de una semana o un mes (fase 225.1, plan 01, D-16/D-17/D-18)
//
// `loadPeriodFacts` lee de UN alumno lo que necesitan «Mi semana» y «Mi mes»: las sesiones de la
// ventana (días distintos de `completed_sessions`, como la tarjeta 1 del año) y las líneas de
// ejercicios con la escala fina. Reutiliza el cálculo del año: `loadSessionRows` (misma lectura de
// sesiones) y `loadExerciseTotals` (misma consulta y misma clasificación, con otra ventana). No
// hay una segunda consulta ni un segundo redondeo.
//
// Todavía no hay ruta ni pieza registrada: la fase 227 lo conecta. La ventana la arma quien llama
// (`weekWindowOf` / `monthWindowOf` de `period-rules.ts`) y se valida acá antes de consultar.
//
// Sin sesiones en la ventana no hay pieza, así que no se paga la lectura cara de prescripciones.
//
// NO importa `service.ts`, `piece-kinds.ts` ni `year-piece.ts` (ciclos conocidos del share).

import type { TenantContext } from "../shared/tenant";
import {
  buildPeriodFacts,
  isValidWindow,
  type PeriodFacts,
} from "./period-rules";
import { loadSessionRows } from "./session-rows";
import type { DbInstance } from "./year-db";
import { loadExerciseTotals } from "./year-exercises";
import type { DateWindow } from "./year-summary-rules";

/** Sesiones y líneas de ejercicios del alumno en `window`. Rechaza una ventana inválida sin consultar. */
export async function loadPeriodFacts(
  db: DbInstance,
  ctx: TenantContext,
  userId: number,
  window: DateWindow,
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
  if (empty.sessions === 0) return { sessions: 0, lines: [] };

  const totals = await loadExerciseTotals(db, ctx, userId, rows, window);
  return buildPeriodFacts({ window, sessionDates, exerciseTotals: totals });
}
