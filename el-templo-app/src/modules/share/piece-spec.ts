import { MAX_PIECE_ROUTES } from './types'
import type { PieceContent, PieceKey, PieceSpec, ShareContext } from './types'

// Fase 223 (plan 11): arma el contrato de la pieza (`PieceSpec`) con el contenido de la pieza, el
// contexto del servidor y el interruptor "Mostrar mi código" (D-14). Puro: sin red ni canvas.
// La foto no entra acá (D-13): no forma parte del contrato.

/** La pieza que se va a compartir: lo que llega del aviso o de quien abre la pantalla. */
export interface PendingPiece {
  key: PieceKey
  content: PieceContent
  /** `true` acorta la línea de invitación (pieza de invitación). */
  compact: boolean
}

/**
 * Con el interruptor apagado, `invite.code` sale en null pero la cuenta y los accesos se
 * conservan (D-14). Lanza si el contexto no es elegible: nunca se arma una pieza para quien no
 * puede compartir (menores, T-223-49).
 */
export function buildPieceSpec(
  piece: PendingPiece,
  context: ShareContext,
  withCode: boolean,
): PieceSpec {
  if (!context.eligible) {
    throw new Error('No se puede armar una pieza para quien no puede compartir')
  }
  return {
    key: { kind: piece.key.kind, ref: piece.key.ref },
    content: { ...piece.content, routes: piece.content.routes.slice(0, MAX_PIECE_ROUTES) },
    invite: {
      code: withCode ? context.code : null,
      handle: context.instagramHandle,
      accesses: context.accessesPerInvitation,
      compact: piece.compact,
    },
    auraOffer: context.auraOffer,
  }
}
