/**
 * Fase 220 (barra de abajo, Oráculo): el único lugar de los textos nuevos de la fase.
 *
 * Los textos que la tarjeta de planes comparte con "Tu plan" (nombre del plan, "N clases por semana",
 * "Te quedan N de M clases", "Del … al …", "Vence pronto", "En pausa", etc.) NO están acá: salen de
 * `buildPlanTimeline()` y no se copian.
 *
 * [BORRADOR]: propuestas del UI-SPEC que Franco todavía no confirmó:
 * - la bajada del título (`ORACULO_SUBTITLE`)
 * - "Te cargamos un plan nuevo" (`PLAN_CARD_COPY.newPlan`)
 * - "Tu último plan venció" (`PLAN_CARD_COPY.expired`)
 * - "Entrá a Planes para probar de nuevo." (`PLAN_CARD_COPY.errorHint`)
 * - el punto con dos novedades (`ORACULO_DOT_LABELS.both`)
 */

export const ORACULO_TAB_LABEL = 'Oráculo'
export const AGORA_TAB_LABEL = 'Ágora'
export const ORACULO_SUBTITLE = 'Tu plan, la guía y tus músculos.' // [BORRADOR]
export const ORACULO_BACK_ARIA = 'Volver a Oráculo'

export const PLAN_CARD_COPY = {
  label: 'Tu plan',
  ctaView: 'Ver planes',
  ctaRenew: 'Renovar',
  newPlan: 'Te cargamos un plan nuevo', // [BORRADOR]
  endsToday: 'Vence hoy',
  expiredOn: (fecha: string): string => `Venció el ${fecha}`,
  expired: 'Tu último plan venció', // [BORRADOR]
  noPlanYet: 'Todavía no tenés plan',
  errorTitle: 'No pudimos cargar tu plan',
  errorHint: 'Entrá a Planes para probar de nuevo.', // [BORRADOR]
  loading: 'Cargando tu plan',
  dial: { day: 'día', days: 'días', class: 'clase', classes: 'clases', today: 'Hoy' },
} as const

export const ORACULO_DOT_LABELS = {
  plan: 'Novedad: plan cargado',
  intro: 'Novedad: Empezá acá',
  both: 'Novedades: plan cargado y Empezá acá', // [BORRADOR]
  card: 'Novedad',
} as const

export const AGORA_PLACEHOLDER_COPY = {
  text: 'La comunidad de El Templo. Acá vas a encontrar el Olimpo de la semana y los encuentros.',
  soon: 'Muy pronto',
} as const
