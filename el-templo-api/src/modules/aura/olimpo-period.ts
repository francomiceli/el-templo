// Module: aura — período de cada tabla del Olimpo (fase 221, D-29)
/**
 * Cada tabla del Olimpo dice de qué tamaño es su período: la semana (lunes a
 * lunes, `olimpoWeekWindow`) o el mes calendario (día 1 a día 1, acá). La clave
 * del período es la misma para los dos tamaños: `esta` (el que está en curso) y
 * `pasada` (el anterior, ya cerrado).
 *
 * D-29: una sola zona por consulta (la de la sede de quien mira, DP-8). Los
 * límites se calculan en JS con fechas (`addMonths`, `addDays`) y
 * `buildClassDateTime`, y se pasan a la base como `Date` en los dos lados de la
 * comparación: sin conversión de zona en SQL. Nunca se suman 30 días ni
 * milisegundos: se rompe en febrero y en el mes del cambio de hora de Madrid
 * (ese mes dura 743 o 745 horas, no 744).
 *
 * `end` es el último día INCLUIDO (lo que la pantalla escribe); `to` es el
 * límite excluido de la consulta.
 */
import {
  addDays,
  addMonths,
  buildClassDateTime,
  todayInTz,
} from "../shared/date-utils";
import {
  OLIMPO_WEEK_KEYS,
  olimpoWeekWindow,
  type OlimpoWeekKey,
} from "./olimpo-week";

export type OlimpoPeriodKind = "week" | "month";

export type OlimpoPeriodKey = OlimpoWeekKey;

export const OLIMPO_PERIOD_KEYS: readonly OlimpoPeriodKey[] = OLIMPO_WEEK_KEYS;

export interface OlimpoPeriodWindow {
  key: OlimpoPeriodKey;
  /** "YYYY-MM-DD": el lunes, o el día 1. */
  start: string;
  /** "YYYY-MM-DD", INCLUIDO: el domingo, o el último día del mes. */
  end: string;
  /** `start` 00:00 local, incluido. */
  from: Date;
  /** Día siguiente a `end` 00:00 local, excluido. */
  to: Date;
}

export function olimpoMonthWindow(
  tz: string,
  now: Date,
  key: OlimpoPeriodKey,
): OlimpoPeriodWindow {
  const today = todayInTz(tz, now);
  const currentFirst = `${today.slice(0, 7)}-01`;
  const first = key === "pasada" ? addMonths(currentFirst, -1) : currentFirst;
  const nextFirst = addMonths(first, 1);
  return {
    key,
    start: first,
    end: addDays(nextFirst, -1),
    from: buildClassDateTime(first, "00:00", tz),
    to: buildClassDateTime(nextFirst, "00:00", tz),
  };
}

export function olimpoPeriodWindow(
  kind: OlimpoPeriodKind,
  tz: string,
  now: Date,
  key: OlimpoPeriodKey,
): OlimpoPeriodWindow {
  if (kind === "month") return olimpoMonthWindow(tz, now, key);
  const week = olimpoWeekWindow(tz, now, key);
  return {
    key,
    start: week.monday,
    end: addDays(week.monday, 6),
    from: week.from,
    to: week.to,
  };
}
