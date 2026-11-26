/**
 * Textos de la marca de gerencia en "Regalos por profe" y del ajuste "Aviso al profe"
 * (fase 218, D-13). Funciones puras, sin Vue.
 *
 * El número del umbral (`warnAfter`) lo manda el servidor: acá nunca se fija un 3. La fecha de la
 * sesión llega ya en hora de la sede, así que el día de la semana se calcula sobre el YYYY-MM-DD
 * en UTC al mediodía y no depende de la zona horaria del navegador.
 */

const WEEKDAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

export interface OverSessionLike {
  sessionDate: string;
  startTime: string | null;
  gifts: number;
}

/** "Más de 3 en 1 sesión" / "Más de 3 en 2 sesiones". */
export function overSessionsBadge(count: number, warnAfter: number): string {
  return count === 1
    ? `Más de ${warnAfter} en 1 sesión`
    : `Más de ${warnAfter} en ${count} sesiones`;
}

/** "lun 23/11 18:00 · 5 regalos" (con 1: "1 regalo"; sin hora, sin el tramo de la hora). */
export function overSessionLine(s: OverSessionLike): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.sessionDate);
  let day = s.sessionDate;
  if (match) {
    const weekday = WEEKDAYS[new Date(`${s.sessionDate}T12:00:00Z`).getUTCDay()];
    day = `${weekday} ${match[3]}/${match[2]}`;
  }
  const time = s.startTime ? ` ${s.startTime.slice(0, 5)}` : '';
  const gifts = s.gifts === 1 ? '1 regalo' : `${s.gifts} regalos`;
  return `${day}${time} · ${gifts}`;
}

/** Resumen del ajuste: el aviso aparece al intentar el regalo número `warnAfter + 1`. */
export function warnAfterSummary(warnAfter: number): string {
  return `El profe ve un aviso a partir del regalo número ${warnAfter + 1} de una sesión.`;
}

/** Leyenda debajo de la tabla por profe. */
export function overLegend(warnAfter: number): string {
  return `Marcamos al profe que dio más de ${warnAfter} regalos en una misma sesión.`;
}
