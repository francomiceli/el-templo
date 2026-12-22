// Module: analytics — tabla única de "sin medir" (fase 231, T-06)
/**
 * Todo texto de "sin medir" sale de esta tabla: qué función o paso, por qué no
 * se mide y desde cuándo hay dato (P-03: lo que no se mide dice "sin medir",
 * nunca cero). Módulo puro: sin base.
 *
 * Cuando la medición de la fase 230 tenga cuatro semanas completas en prod, se
 * cambia SOLO esta tabla (la entrada pasa a medirse) y se suma la consulta del
 * servicio; la pantalla no se toca.
 *
 * Cada razón es de una línea y no cuenta cuántos encuentros hubo: ese número
 * cambia con el tiempo y el texto quedaría viejo.
 */

import type { Unmeasured } from "./community-types";

/** Primer día con registro de compartir (la app empezó a anotar piezas). */
export const SHARE_SINCE = "2026-12-15";

/** Primer día de lo que mide la fase 230 (`community_usage_days`). */
export const USAGE_MEASUREMENT_SINCE = "2026-12-22";

export const UNMEASURED = {
  // B-4: la vuelta por función.
  "comeback.share": {
    reason:
      "Hay registro desde el 15 de diciembre. Falta completar cuatro semanas.",
    since: SHARE_SINCE,
  },
  // La segunda frase de la maqueta ("Hubo un solo encuentro.") deja de ser
  // cierta con el próximo encuentro: la razón dice solo lo que no cambia.
  "comeback.encuentros": {
    reason: "Se sabe quién se anotó, no quién lo abrió.",
    since: USAGE_MEASUREMENT_SINCE,
  },
  "comeback.agora": {
    reason: "Hasta ahora se guardaba solo la última entrada de cada persona.",
    since: USAGE_MEASUREMENT_SINCE,
  },
  "comeback.olimpo": {
    reason:
      "Hasta ahora no se guardaba nada. Abrirlo desde Ágora necesita una versión nueva de la app.",
    since: USAGE_MEASUREMENT_SINCE,
  },
  // B-5: pasos de los embudos.
  "gift.sheet": {
    reason:
      "Se sabrá cuando haya cuatro semanas del registro nuevo. La pérdida grande está antes o después de este paso, y hoy no se distingue.",
    since: USAGE_MEASUREMENT_SINCE,
  },
  // El paso que la app no registra en esa pieza no tiene fecha de inicio:
  // no es que falte tiempo, es que nunca se anotó.
  "share.step": {
    reason: "La app no registra este paso en esta pieza.",
    since: null,
  },
  "encuentros.viewed": {
    reason: "Se sabrá cuando haya cuatro semanas del registro nuevo.",
    since: USAGE_MEASUREMENT_SINCE,
  },
  "encuentros.attended": {
    reason: "No se toma asistencia en los encuentros.",
    since: null,
  },
  "encuentros.notice": {
    reason: "Los avisos se borran a los 90 días.",
    since: null,
  },
} as const satisfies Record<string, { reason: string; since: string | null }>;

export type UnmeasuredKey = keyof typeof UNMEASURED;

/** El objeto "sin medir" de una función o paso (T-06). */
export function unmeasured(key: UnmeasuredKey): Unmeasured {
  const entry = UNMEASURED[key];
  return { measured: false, reason: entry.reason, since: entry.since };
}
