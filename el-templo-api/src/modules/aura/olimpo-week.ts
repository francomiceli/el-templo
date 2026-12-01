// Module: aura — semana del Olimpo por zona horaria (fase 221, D-05)
/**
 * La semana del Olimpo va de lunes 00:00 a lunes 00:00 en la hora de UNA zona
 * (D-05, igual que la semana de los regalos, `giftWeekRange`). Una sola zona por
 * consulta: el Olimpo de Argentina y el de España no se mezclan (D-11), cada uno
 * usa la zona de su país.
 *
 * Los límites se calculan en JS y se pasan a la base como `Date` en los dos
 * lados de la comparación: sin conversión de zona en SQL (regla del repo) y nada de
 * saltar días sumando milisegundos, que se rompe en la semana del cambio de
 * hora (en Madrid esa semana dura 167 o 169 horas, no 168).
 */
import { addDays, buildClassDateTime, todayInTz } from "../shared/date-utils";
import { giftWeekRange } from "./gift-rules";

export type OlimpoWeekKey = "esta" | "pasada";

export const OLIMPO_WEEK_KEYS: readonly OlimpoWeekKey[] = ["esta", "pasada"];

export interface OlimpoWeekWindow {
  key: OlimpoWeekKey;
  /** "YYYY-MM-DD", lunes local. */
  monday: string;
  /** Lunes 00:00 local, incluido. */
  from: Date;
  /** Lunes siguiente 00:00 local, excluido. */
  to: Date;
}

export function olimpoWeekWindow(
  tz: string,
  now: Date,
  key: OlimpoWeekKey,
): OlimpoWeekWindow {
  const today = todayInTz(tz, now);
  let monday = giftWeekRange(today).start;
  if (key === "pasada") monday = addDays(monday, -7);
  return {
    key,
    monday,
    from: buildClassDateTime(monday, "00:00", tz),
    to: buildClassDateTime(addDays(monday, 7), "00:00", tz),
  };
}
