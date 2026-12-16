/**
 * Fase 220 (D-03, D-04): decisión pura de la apertura automática de las historias de "Empezá acá".
 * Desde 222.1-11 la ruta `guia` es la guía completa ("Tu camino empieza acá"): la lógica no cambió.
 * Antes vivía dentro del `watch` de `MainLayout.vue`, que no se puede montar en un test.
 *
 * Qué significa cada resultado para quien la llama:
 * - `'wait'`: no hacer nada y NO marcar el intento (falta el perfil, el pop-up de consentimiento
 *   todavía no se resolvió o ya se chequeó). D-04: se espera al pop-up.
 * - `'skip'`: marcar el intento y no navegar (el pop-up se respondió en esta apertura o el alumno
 *   no corresponde).
 * - `'open'`: marcar el intento y navegar a {@link INTRO_AUTO_OPEN_ROUTE}.
 *
 * D-03: se abren las historias (`guia`), no la portada de Oráculo.
 *
 * Fase 222.1 (DP-8): quien tiene la tarjeta de El comienzo no recibe la apertura (el paso I la
 * reemplaza); mientras no se sabe, espera; si la carga falló, todo sigue como antes.
 */
import type { ConsentGate } from 'src/utils/community-consent-view'
import type { ComienzoState } from 'src/types/comienzo'
import type { CaminoEntryMode } from 'src/modules/camino/entry'
import { isIntroPending } from './new-member'

export type IntroAutoOpenDecision = 'wait' | 'skip' | 'open'

/**
 * Qué se sabe de la tarjeta de El comienzo a la hora de decidir (fase 222.1, DP-8):
 * - `'unknown'`: el estado todavía no llegó.
 * - `'card'`: el alumno tiene la tarjeta.
 * - `'none'`: no la tiene, o no se pudo saber (falla de carga: fail-open).
 */
export type ComienzoAutoOpenStatus = 'unknown' | 'card' | 'none'

export interface IntroAutoOpenInput {
  profile: {
    role: string
    onboardingCompleted: boolean
    introStoriesSeenAt: string | null
    memberSince?: string
  } | null
  gate: ConsentGate
  alreadyChecked: boolean
  routeName: string | symbol | null | undefined
  now: Date
  /** Fase 222.1 (DP-8): con `'card'` no se abre; con `'unknown'` se espera donde hoy se abriría. */
  comienzo: ComienzoAutoOpenStatus
  /**
   * Fase 228 (P-15): modo de entrada del camino. Con `'nuevo'` la Guía no se abre sola (el alumno del camino
   * nuevo ve el splash y los ping pongs). Opcional: sin el campo, o con `'viejo'` / `'desconocido'`, todo
   * queda exactamente como antes.
   */
  caminoMode?: CaminoEntryMode
}

/**
 * Traduce el estado del store de El comienzo al dato que necesita la decisión. No cargó → `'unknown'`;
 * cargó con falla → `'none'` (fail-open); cargó y es elegible → `'card'`; si no → `'none'`.
 */
export function comienzoAutoOpenStatus(i: {
  loaded: boolean
  ok: boolean | null
  state: ComienzoState | null
}): ComienzoAutoOpenStatus {
  if (!i.loaded) return 'unknown'
  if (i.ok === false) return 'none'
  return i.state?.eligible ? 'card' : 'none'
}

export const INTRO_AUTO_OPEN_ROUTE = { name: 'guia' } as const

export function decideIntroAutoOpen(input: IntroAutoOpenInput): IntroAutoOpenDecision {
  const { profile, gate } = input
  if (!profile || input.alreadyChecked) return 'wait'
  if (gate === 'unknown' || gate === 'pending') return 'wait'
  if (gate === 'handled') return 'skip'
  // Fase 228 (P-15): regla explícita. Un `nuevo` que hizo el cuestionario viejo en la app vieja tendría marca
  // y vería la Guía abrirse sola; el camino nuevo la reemplaza (splash + ping pongs). Va DESPUÉS de esperar al
  // pop-up (gate) para no cambiar cuándo se marca el intento.
  if (input.caminoMode === 'nuevo') return 'skip'
  if (
    isIntroPending(profile, input.now) &&
    profile.onboardingCompleted &&
    input.routeName !== INTRO_AUTO_OPEN_ROUTE.name
  ) {
    // Fase 222.1 (DP-8): solo acá, donde hoy se abriría, importa la tarjeta.
    if (input.comienzo === 'unknown') return 'wait'
    if (input.comienzo === 'card') return 'skip'
    return 'open'
  }
  return 'skip'
}
