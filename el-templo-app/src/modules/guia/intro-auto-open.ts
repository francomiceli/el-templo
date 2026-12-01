/**
 * Fase 220 (D-03, D-04): decisión pura de la apertura automática de las historias de "Empezá acá".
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
 */
import type { ConsentGate } from 'src/utils/community-consent-view'
import { isIntroPending } from './new-member'

export type IntroAutoOpenDecision = 'wait' | 'skip' | 'open'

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
}

export const INTRO_AUTO_OPEN_ROUTE = { name: 'guia' } as const

export function decideIntroAutoOpen(input: IntroAutoOpenInput): IntroAutoOpenDecision {
  const { profile, gate } = input
  if (!profile || input.alreadyChecked) return 'wait'
  if (gate === 'unknown' || gate === 'pending') return 'wait'
  if (gate === 'handled') return 'skip'
  if (
    isIntroPending(profile, input.now) &&
    profile.onboardingCompleted &&
    input.routeName !== INTRO_AUTO_OPEN_ROUTE.name
  ) {
    return 'open'
  }
  return 'skip'
}
