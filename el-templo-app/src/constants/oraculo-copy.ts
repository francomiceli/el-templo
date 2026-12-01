/**
 * Fase 220 (barra de abajo, Oráculo): el único lugar de los textos nuevos de la fase.
 *
 * Los textos de la tarjeta de planes de Oráculo (nombre del plan, "N clases por semana", "Del … al …",
 * "Vence pronto", "Sin plan activo", etc.) NO están acá: la tarjeta es "Tu plan" y esos textos salen de
 * `buildPlanTimeline()` (D-21). Acá quedan solo los que la tarjeta suma (el botón y el error de carga).
 *
 * [BORRADOR]: propuestas del UI-SPEC que Franco todavía no confirmó:
 * - "Entrá a Planes para probar de nuevo." (`PLAN_CARD_COPY.errorHint`)
 * - el punto con dos novedades (`ORACULO_DOT_LABELS.both`)
 */

export const ORACULO_TAB_LABEL = 'Oráculo'
export const AGORA_TAB_LABEL = 'Ágora'
export const ORACULO_BACK_ARIA = 'Volver a Oráculo'

export const PLAN_CARD_COPY = {
  label: 'Tu plan',
  ctaView: 'Ver planes',
  errorTitle: 'No pudimos cargar tu plan',
  errorHint: 'Entrá a Planes para probar de nuevo.', // [BORRADOR]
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
