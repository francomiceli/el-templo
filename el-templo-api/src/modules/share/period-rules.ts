/**
 * Reglas puras de «Mi semana» y «Mi mes» (fase 225.1, plan 01, D-13/D-15/D-17/D-18).
 *
 * Dos cosas, sin base de datos y sin «hoy»:
 *
 * - Las VENTANAS de fechas (D-17): la semana va de lunes a domingo y el mes es el mes calendario.
 *   Se arman desde el `ref` de la pieza (`week` = el lunes como YYYYMMDD, `month` = YYYYMM). Las
 *   fechas son textos 'YYYY-MM-DD' que se comparan con `completed_sessions.date` y
 *   `attendance.session_date`, que ya son fechas locales de la sesión.
 * - Los HECHOS del período (D-13, D-15, D-18): las sesiones son días distintos con sesión (la misma
 *   cuenta que la tarjeta 1 del año, `distinctDates`) y los ejercicios salen de la MISMA función del
 *   año (`exerciseLinesOf`) con la escala fina de `PERIOD_EXERCISE_LINE_RULES`. Acá no rige el
 *   mínimo de dos líneas: con un solo ejercicio sale una línea y con ninguno la lista queda vacía,
 *   y la pieza muestra solo las sesiones.
 *
 * Límite que no se toca: el calendario de la plani empieza el 2026-02-23 y tiene 52 semanas, así
 * que una ventana fuera de ese rango da sesiones pero ningún ejercicio (`planDayCandidates`).
 */

import { isValidIsoDate, mondayOf, shiftDate } from "../shared/week-dates";
import {
  PERIOD_EXERCISE_LINE_RULES,
  exerciseLinesOf,
  type ExerciseLine,
  type YearExerciseTotals,
} from "./year-exercise-lines";
import { distinctDates, type DateWindow } from "./year-summary-rules";

/** Hechos de una semana o de un mes: sesiones y líneas de ejercicios. */
export interface PeriodFacts {
  sessions: number;
  lines: ExerciseLine[];
}

const MIN_WEEK_REF = 10000101;
const MAX_WEEK_REF = 99991231;
const MIN_MONTH_REF = 100001;
const MAX_MONTH_REF = 999912;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/**
 * Ventana de la semana cuyo lunes es `ref` (YYYYMMDD). null si no es un entero, si la fecha no
 * existe o si no es lunes.
 */
export function weekWindowOf(ref: number): DateWindow | null {
  if (!Number.isInteger(ref) || ref < MIN_WEEK_REF || ref > MAX_WEEK_REF) {
    return null;
  }
  const year = Math.floor(ref / 10000);
  const month = Math.floor(ref / 100) % 100;
  const day = ref % 100;
  const firstDay = `${year}-${pad2(month)}-${pad2(day)}`;
  if (!isValidIsoDate(firstDay)) return null;
  if (mondayOf(firstDay) !== firstDay) return null;
  return { firstDay, lastDay: shiftDate(firstDay, 6) };
}

/**
 * Ventana del mes `ref` (YYYYMM), del día 1 al último día real del mes (febrero bisiesto
 * incluido). null si no es un entero o si el mes no está entre 1 y 12.
 */
export function monthWindowOf(ref: number): DateWindow | null {
  if (!Number.isInteger(ref) || ref < MIN_MONTH_REF || ref > MAX_MONTH_REF) {
    return null;
  }
  const year = Math.floor(ref / 100);
  const month = ref % 100;
  if (month < 1 || month > 12) return null;
  const firstDay = `${year}-${pad2(month)}-01`;
  const nextMonthFirstDay =
    month === 12 ? `${year + 1}-01-01` : `${year}-${pad2(month + 1)}-01`;
  return { firstDay, lastDay: shiftDate(nextMonthFirstDay, -1) };
}

/** Las dos fechas existen y `firstDay` no es posterior a `lastDay`. Un solo día es válido. */
export function isValidWindow(window: DateWindow): boolean {
  return (
    isValidIsoDate(window.firstDay) &&
    isValidIsoDate(window.lastDay) &&
    window.firstDay <= window.lastDay
  );
}

/**
 * Sesiones y líneas de ejercicios de una ventana. `sessionDates` pueden traer repetidas (una fila
 * por sesión completada) y fechas de afuera: solo cuentan las distintas dentro de la ventana, con
 * los bordes incluidos. Sin `exerciseTotals` (no se leyeron) no hay líneas.
 */
export function buildPeriodFacts(input: {
  window: DateWindow;
  sessionDates: readonly string[];
  exerciseTotals: YearExerciseTotals | null;
}): PeriodFacts {
  const { window, sessionDates, exerciseTotals } = input;
  const inside = distinctDates(sessionDates).filter(
    (date) => date >= window.firstDay && date <= window.lastDay,
  );
  return {
    sessions: inside.length,
    lines: exerciseTotals
      ? exerciseLinesOf(exerciseTotals, PERIOD_EXERCISE_LINE_RULES)
      : [],
  };
}
