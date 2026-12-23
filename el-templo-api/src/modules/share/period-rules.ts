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
 *   año (`periodExerciseLinesOf`, que suma las familias de relleno cuando sobran lugares) con la
 *   escala fina de `PERIOD_EXERCISE_LINE_RULES`. Acá no rige el
 *   mínimo de dos líneas: con un solo ejercicio sale una línea y con ninguno la lista queda vacía,
 *   y la pieza muestra solo las sesiones.
 *
 * La fase 227 (plan 04) suma, al final del archivo, las reglas del PERÍODO QUE SE OFRECE: qué
 * semana y qué mes se ofrecen, cuántas sesiones piden y hasta qué día vale el aviso del mes. Son
 * puras y reciben «hoy» (la fecha local de la sede) como parámetro: no leen el reloj. Desde el
 * 2026-12-15 la semana se ofrece desde su viernes (todavía en curso); el mes, solo cerrado.
 *
 * Límite que no se toca: el calendario de la plani empieza el 2026-02-23 y tiene 52 semanas, así
 * que una ventana fuera de ese rango da sesiones pero ningún ejercicio (`planDayCandidates`).
 */

import { isValidIsoDate, mondayOf, shiftDate } from "../shared/week-dates";
import {
  PERIOD_EXERCISE_LINE_RULES,
  periodExerciseLinesOf,
  type ExerciseLine,
  type YearExerciseTotals,
} from "./year-exercise-lines";
import { distinctDates, type DateWindow } from "./year-summary-rules";

/** Hechos de una semana o de un mes: sesiones y líneas de ejercicios. */
export interface PeriodFacts {
  sessions: number;
  /** Las fechas con sesión dentro de la ventana, distintas y ordenadas ('YYYY-MM-DD'). */
  dates: string[];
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
    dates: [...inside].sort(),
    lines: exerciseTotals
      ? periodExerciseLinesOf(exerciseTotals, PERIOD_EXERCISE_LINE_RULES)
      : [],
  };
}

// ─── Fase 227: el período que se ofrece ────────────────────────────────────────

/** Qué período se ofrece. */
export type PeriodKind = "week" | "month";

/**
 * D-04: sesiones mínimas para que haya pieza, aviso y tarjeta. Con menos no se ve nada. Se cuentan
 * como siempre: días distintos con sesión.
 */
export const PERIOD_MIN_SESSIONS: Readonly<Record<PeriodKind, number>> = {
  week: 2,
  month: 4,
};

/** D-02 (supuesto 3): el aviso de «Mi mes» vale hasta el día 10 del mes siguiente, inclusive. */
export const MONTH_NOTICE_LAST_DAY = 10;

/** `today` tiene que ser una fecha real 'YYYY-MM-DD'; con otra cosa no hay forma de elegir período. */
function assertToday(today: string): void {
  if (!isValidIsoDate(today)) {
    throw new Error(`Fecha de hoy inválida: ${JSON.stringify(today)}`);
  }
}

/**
 * Cambio del 2026-12-15 (reemplaza D-01): la semana se ofrece desde SU viernes, con la semana
 * todavía en curso. 5 = viernes en la cuenta ISO (1 = lunes ... 7 = domingo).
 */
export const WEEK_OFFERED_FROM_ISO_DAY = 5;

/** Día de la semana ISO de una fecha 'YYYY-MM-DD' (1 = lunes ... 7 = domingo). */
function isoDayOf(date: string): number {
  return ((new Date(date + "T00:00:00").getDay() + 6) % 7) + 1;
}

/**
 * true si `today` es el día en que empieza a ofrecerse la semana (el viernes). Es el único día en
 * que el aviso espera a que termine la clase reservada (`period-class-wait.ts`).
 */
export function isWeekOfferStartDay(today: string): boolean {
  assertToday(today);
  return isoDayOf(today) === WEEK_OFFERED_FROM_ISO_DAY;
}

/**
 * D-09 + cambio del 2026-12-15: la semana (de lunes a domingo) que se ofrece en `today`, como el
 * lunes en YYYYMMDD. Cada semana se ofrece desde su viernes hasta el jueves siguiente:
 * - de viernes a domingo, la semana de `today` (en curso: el fin de semana todavía suma sesiones);
 * - de lunes a jueves, la semana anterior (ya cerrada), por si el alumno no abrió la app el finde.
 * Cambia cada viernes y las semanas viejas no se acumulan.
 */
export function offeredWeekRef(today: string): number {
  assertToday(today);
  const thisMonday = mondayOf(today);
  const monday =
    isoDayOf(today) >= WEEK_OFFERED_FROM_ISO_DAY
      ? thisMonday
      : shiftDate(thisMonday, -7);
  return Number(monday.replace(/-/g, ""));
}

/**
 * D-02, D-09: el mes que se ofrece es SIEMPRE el último cerrado: el anterior al mes de `today`,
 * como YYYYMM. En enero es diciembre del año anterior.
 */
export function lastClosedMonthRef(today: string): number {
  assertToday(today);
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  return month === 1 ? (year - 1) * 100 + 12 : year * 100 + (month - 1);
}

/** El ref del período que se ofrece hoy: la semana de `offeredWeekRef` o el último mes cerrado. */
export function offeredRef(kind: PeriodKind, today: string): number {
  return kind === "week" ? offeredWeekRef(today) : lastClosedMonthRef(today);
}

/** La ventana de fechas de un `ref` del tipo pedido; null si el `ref` no corresponde a un período. */
export function periodWindowOf(
  kind: PeriodKind,
  ref: number,
): DateWindow | null {
  return kind === "week" ? weekWindowOf(ref) : monthWindowOf(ref);
}

/**
 * D-09, D-10 (validación estricta): `ref` es EXACTAMENTE el período que se ofrece en `today`
 * (`offeredRef`). Uno viejo, uno futuro, una semana en curso antes de su viernes, un mes en curso o
 * uno que no es un período dan false. El día 10 del aviso del mes NO interviene acá: la tarjeta
 * sigue mostrando el mes cerrado todo el mes siguiente.
 */
export function isOfferedRef(
  kind: PeriodKind,
  ref: number,
  today: string,
): boolean {
  return ref === offeredRef(kind, today);
}

/** D-02 (supuesto 3): el aviso de «Mi mes» está vigente del día 1 al 10 del mes, ambos inclusive. */
export function monthNoticeIsOpen(today: string): boolean {
  assertToday(today);
  return Number(today.slice(8, 10)) <= MONTH_NOTICE_LAST_DAY;
}

/** D-04: ¿alcanzan las sesiones para que haya pieza? Semana desde 2, mes desde 4. */
export function meetsPeriodMinimum(
  kind: PeriodKind,
  sessions: number,
): boolean {
  return sessions >= PERIOD_MIN_SESSIONS[kind];
}
