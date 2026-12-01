import type { PlanSummary } from '../types'
import { buildPlanTimeline, type PlanTimelineModel } from './plan-timeline'

/**
 * Modelo de la tarjeta de planes de Oráculo (fase 220, D-21). Función pura: del resumen del plan, "hoy" en
 * la sede y el aviso de plan cargado sale cuál de tres cosas se dibuja.
 *
 * La tarjeta lista ES "Tu plan" (el mismo componente y el mismo modelo de Planes): este archivo no decide
 * nada de lo que dice. "Por vencer", los días, el saldo y las fechas son los de `buildPlanTimeline`.
 *
 * El punto sale de `hasUnseenPlan` (la misma función pura que el botón de la barra), nunca de
 * `summary.hasUnseen`: así el botón y la tarjeta no se contradicen. El plan vencido o por vencer no lo
 * prende (D-15). Sale en los tres estados.
 */
export type OraculoPlanCardModel =
  | { state: 'loading'; hasNotice: boolean }
  | { state: 'error'; hasNotice: boolean }
  | { state: 'ready'; timeline: PlanTimelineModel; hasNotice: boolean }

export function buildPlanCard(input: {
  summary: PlanSummary | null
  /** "Hoy" en la sede (`branchToday()`); null sin perfil. */
  today: string | null
  /** Última carga fallida (`usePlanSummaryStore().lastLoadOk === false`). */
  loadFailed: boolean
  /** Aviso de plan cargado sin ver (`oraculoNotices(...).plan`). */
  hasUnseenPlan: boolean
}): OraculoPlanCardModel {
  const hasNotice = input.hasUnseenPlan
  // Un resumen anterior gana sobre una falla posterior: se sigue mostrando.
  if (input.summary !== null && input.today !== null) {
    return { state: 'ready', timeline: buildPlanTimeline(input.summary, input.today), hasNotice }
  }
  // Una falla nunca se dibuja como carga eterna ni como "sin plan" (DP-15).
  return { state: input.loadFailed ? 'error' : 'loading', hasNotice }
}
