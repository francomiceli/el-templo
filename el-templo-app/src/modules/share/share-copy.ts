/**
 * Textos de la pieza y de la pantalla de compartir (fase 223, plan 08). Puro: sin DOM ni Vue.
 *
 * Los textos de la imagen son tramos planos (nunca marcado) y no llevan direcciones web: el link
 * viaja aparte, en el texto que acompaña a la imagen (D-15, D-19).
 */
import type { PieceInvite } from './types'

export interface CopySegment {
  text: string
  strong: boolean
}

function seg(text: string, strong = false): CopySegment {
  return { text, strong }
}

/**
 * D-20 de la 225: sin código no es una invitación; se apoya en la sesión de prueba que tiene
 * cualquiera que se registra. Es solo texto: no toca ninguna lógica de cupos ni de sesiones.
 */
export const NO_CODE_TRIAL_SESSIONS = 1

/** " para tener 3 sesiones gratis de prueba" (singular con 1, sin número si no hay dato). */
function accessesTail(accesses: number | null): string {
  if (accesses === null || accesses <= 0) return ' para tener sesiones gratis de prueba'
  if (accesses === 1) return ' para tener 1 sesión gratis de prueba'
  return ` para tener ${accesses} sesiones gratis de prueba`
}

/**
 * Tramos de la línea de invitación de la imagen. El código y la cuenta son los únicos tramos
 * `strong`. Lista vacía si no hay ni código ni cuenta: la pieza no lleva línea.
 */
export function inviteLineSegments(invite: PieceInvite): CopySegment[] {
  const code = invite.code?.trim() || null
  const handle = invite.handle?.trim().replace(/^@+/, '') || null
  // Sin código el número es fijo (D-20): no depende de los accesos de la configuración.
  const tail = invite.compact ? '' : accessesTail(code ? invite.accesses : NO_CODE_TRIAL_SESSIONS)

  if (code && handle) {
    return [
      seg('Usá el código '),
      seg(code, true),
      seg(' en la app o envialo a '),
      seg(`@${handle}`, true),
      ...(tail ? [seg(tail)] : []),
    ]
  }
  if (code) {
    return [seg('Usá el código '), seg(code, true), seg(` en la app${tail}`)]
  }
  if (handle) {
    return [
      seg('Escribí a '),
      seg(`@${handle}`, true),
      seg(invite.compact ? ' y vení a probar' : tail),
    ]
  }
  return []
}

/** Texto que acompaña a la imagen en el menú de compartir: la frase y el link, si hay. */
export function shareText(messageLead: string, shareUrl: string | null): string {
  return shareUrl ? `${messageLead} ${shareUrl}` : messageLead
}

/** Aviso de etiquetar a la cuenta de la sede; null si la sede no tiene cuenta cargada. */
export function tagHint(handle: string | null): string | null {
  const clean = handle?.trim().replace(/^@+/, '')
  if (!clean) return null
  return `Etiquetá a @${clean}. Si nos etiquetás, la compartimos en la cuenta de El Templo.`
}

/** Textos fijos de la pantalla de compartir (sketch 056, variante A). */
export const SHARE_COPY = {
  title: 'Compartir',
  button: 'Compartir',
  addPhoto: 'Poné tu foto',
  changePhoto: 'Cambiar foto',
  removePhoto: 'Sacar foto',
  fromCamera: 'Sacar una foto',
  fromGallery: 'Elegir de la galería',
  withCode: 'Con mi código',
  withoutCode: 'Sin mi código',
  showCode: 'Mostrar mi código',
  pickupGot: 'sumado',
  downloaded: 'Guardamos la imagen en tu teléfono y copiamos tu link. Compartila desde tu galería.',
  downloadedNoLink: 'Guardamos la imagen en tu teléfono. Compartila desde tu galería.',
  composeError: 'No pudimos armar la imagen. Probá de nuevo.',
  contextError: 'No pudimos preparar tu pieza. Revisá tu conexión y probá de nuevo.',
  shareFailed: 'No pudimos compartir la imagen. Probá de nuevo.',
  shareLinkOnly: 'Compartir solo el link',
  linkCopied: 'Copiamos tu link. Pegalo donde quieras compartirlo.',
  linkShareFailed: 'No pudimos compartir el link. Probá de nuevo.',
  retry: 'Reintentar',
  close: 'Cerrar',
  pieceAlt: 'Tu pieza para compartir',
  splashSubtitle: 'Ponele una foto tuya y compartila.',
  splashCta: 'Compartir',
  splashDismiss: 'Ahora no',
} as const
