/**
 * Textos de la pantalla de compartir (fase 223, plan 08). Puro: sin DOM ni Vue.
 *
 * Los textos de la imagen no llevan direcciones web: el link viaja aparte, en el texto que
 * acompaña a la imagen (D-15, D-19).
 */

/**
 * D-20 de la 225: sin código no es una invitación; se apoya en la sesión de prueba que tiene
 * cualquiera que se registra. Es solo texto: no toca ninguna lógica de cupos ni de sesiones.
 */
export const NO_CODE_TRIAL_SESSIONS = 1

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
  // El teléfono cerró la app mientras se elegía la foto y no la devolvió.
  photoLost: 'No pudimos traer tu foto. Elegila de nuevo.',
  withCode: 'Con mi código',
  withoutCode: 'Sin mi código',
  showCode: 'Mostrar mi código',
  reliefGroup: 'Fondo de la pieza',
  pickupGot: 'sumado',
  downloaded: 'Guardamos la imagen en tu teléfono y copiamos tu link. Compartila desde tu galería.',
  downloadedNoLink: 'Guardamos la imagen en tu teléfono. Compartila desde tu galería.',
  composeError: 'No pudimos armar la imagen. Probá de nuevo.',
  contextError: 'No pudimos preparar tu pieza. Revisá tu conexión y probá de nuevo.',
  shareFailed: 'No pudimos compartir la imagen. Probá de nuevo.',
  shareLinkOnly: 'Compartir solo el link',
  linkCopied: 'Copiamos tu link. Pegalo donde quieras compartirlo.',
  linkShareFailed: 'No pudimos compartir el link. Probá de nuevo.',
  // Fase 227 (A11): la semana o el mes cerraron con la pantalla abierta.
  periodClosedWeek: 'Esa semana ya cerró: se compartió sin sumar Aura.',
  periodClosedMonth: 'Ese mes ya cerró: se compartió sin sumar Aura.',
  retry: 'Reintentar',
  close: 'Cerrar',
  pieceAlt: 'Tu pieza para compartir',
  splashSubtitle: 'Ponele una foto tuya y compartila.',
  splashCta: 'Compartir',
  splashDismiss: 'Ahora no',
} as const
