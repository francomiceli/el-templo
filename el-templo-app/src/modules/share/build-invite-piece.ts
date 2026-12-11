import type { PendingPiece } from './piece-spec'
import type { PieceKey, ShareContext } from './types'
import { shareMessageLead } from 'src/utils/invitation-view'

// Fase 223 (plan 13, D-08): la pieza de invitación simple. Es la única pieza con datos reales de
// la fase: el servidor solo conoce el tipo `invite` con ref 0. El nombre de pila viaja SOLO en el
// texto que acompaña a la imagen (`messageLead`): la imagen no lleva nombre (D-11 ajustada por
// D-34). Puro: sin red ni canvas.

/** Clave de la pieza de invitación en el servidor (tipo `invite`, ref 0). */
export const INVITE_PIECE_KEY: PieceKey = { kind: 'invite', ref: 0 }

/**
 * Decide si "Invitar a alguien" puede usar la pieza (D-20): solo si el servidor dice que el alumno
 * es elegible (no es menor de 18), hay código y la invitación tiene sesiones configuradas.
 * Devuelve esas sesiones, o null si hay que seguir con el link de texto de siempre.
 */
export function inviteAccesses(
  context: Pick<ShareContext, 'eligible' | 'code' | 'accessesPerInvitation'>,
): number | null {
  if (!context.eligible || context.code === null) return null
  const accesses = context.accessesPerInvitation
  if (accesses === null || !Number.isFinite(accesses) || accesses <= 0) return null
  return accesses
}

/**
 * `accesses` son las sesiones gratis de prueba por invitación que manda el servidor. `compact` es
 * true porque el número grande ya dice cuántas son: la línea de invitación no lo repite.
 */
export function buildInvitePiece(firstName: string | null, accesses: number): PendingPiece {
  const noun = accesses === 1 ? 'sesión' : 'sesiones'
  return {
    key: { ...INVITE_PIECE_KEY },
    content: {
      kicker: 'TE INVITO A EL TEMPLO',
      hero: { value: String(accesses), unit: `${noun} gratis\nde prueba` },
      exercises: [],
      messageLead: shareMessageLead(firstName),
    },
    compact: true,
  }
}
