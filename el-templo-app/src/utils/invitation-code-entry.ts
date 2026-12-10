/**
 * "Tengo un código de invitación" (fase 224, D-12): lo que pasa con el código que la persona escribe a mano
 * antes de ir a la pantalla de activar.
 *
 * Es SOLO la forma del texto: quién puede ser invitado (D-14: nunca tuvo membresía o la terminó hace 6 meses o
 * más, y no dos veces en 90 días) lo decide el servidor cuando Activar consulta la elegibilidad.
 */
import type { TodayCardKind } from 'src/modules/progression/utils/today-card'
import { INVITATION_CODE_DISALLOWED, INVITATION_CODE_PATTERN } from 'src/utils/invitation-code'

export const CODE_ENTRY_ERROR =
  'Revisá el código: son letras, números y un guion, por ejemplo FRAN-7K2Q'

export interface CodeEntryState {
  /** Código normalizado y válido, o null si todavía no se puede seguir. */
  code: string | null
  /** Aviso para mostrar en el campo; null si no hay nada que avisar (incluido el campo vacío). */
  error: string | null
}

/** Pasa a mayúsculas, quita todo lo que no es parte de un código y valida la forma. */
export function codeEntryState(raw: string): CodeEntryState {
  const cleaned = raw.toUpperCase().replace(INVITATION_CODE_DISALLOWED, '')
  if (cleaned === '') return { code: null, error: null }
  if (!INVITATION_CODE_PATTERN.test(cleaned)) return { code: null, error: CODE_ENTRY_ERROR }
  return { code: cleaned, error: null }
}

/** Destino de "Seguir": la pantalla de activar, que lee `route.query.code` y vuelve a normalizarlo. */
export function activationRouteFor(code: string): {
  name: 'activar-invitacion'
  query: { code: string }
} {
  return { name: 'activar-invitacion', query: { code } }
}

/** Los dos estados de Mi Templo sin membresía (nunca tuvo, o se le venció). */
export function showInvitationCodeEntry(kind: TodayCardKind): boolean {
  return kind === 'sin-plan-nunca' || kind === 'sin-plan-vencio'
}
