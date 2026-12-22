/**
 * Textos de la pantalla de compartir (fase 223, plan 08). Puro: sin DOM ni Vue.
 *
 * Los textos de la imagen no llevan direcciones web: el link viaja aparte, en el texto que
 * acompaña a la imagen (D-15, D-19).
 */
import { inviteCallToAction } from 'src/utils/invitation-view'

/**
 * D-20 de la 225: sin código no es una invitación; se apoya en la sesión de prueba que tiene
 * cualquiera que se registra. Es solo texto: no toca ninguna lógica de cupos ni de sesiones.
 */
export const NO_CODE_TRIAL_SESSIONS = 1

/**
 * Texto que acompaña a la imagen en el menú de compartir (2026-12-17, Franco): arranca directo con la
 * invitación (`inviteCallToAction`) y sigue el link; lo demás ya lo dice la imagen. Sin link, solo
 * la frase de la pieza. `code` va en null si el alumno ocultó su código en la pieza.
 */
export function shareText(
  messageLead: string,
  shareUrl: string | null,
  invite: { code: string | null; accesses: number | null },
): string {
  return shareUrl ? `${inviteCallToAction(invite.code, invite.accesses)} ${shareUrl}` : messageLead
}

/**
 * Cuenta de la sede para la franja «Etiquetá o mencioná» (sketch 062), sin arroba; null si la sede
 * no tiene cuenta cargada (y entonces la franja no se muestra).
 */
export function tagHandle(handle: string | null): string | null {
  return handle?.trim().replace(/^@+/, '') || null
}

/** Lo que «Copiar» deja en el portapapeles: la cuenta con arroba, lista para pegar en Instagram. */
export function tagClipboardText(handle: string): string {
  return `@${handle}`
}

/** El aviso de éxito al copiar. */
export function tagCopiedNotice(handle: string): string {
  return `@${handle} copiado en el portapapeles`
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
  // Sketch 062 (Franco, 2026-12-15): franja fija arriba de «Compartir», sin paso extra.
  tagLead: 'Etiquetá o mencioná a',
  tagSub: 'y compartimos tu historia',
  tagCopy: 'Copiar',
  tagCopied: 'Copiado',
  tagCopyLabel: 'Copiar la cuenta',
  tagCopyFailed: 'No pudimos copiarla. Escribila en tu historia.',
  // Fase 229 (borrador S-09): video con el sticker encima.
  addVideo: 'Poné tu video',
  changeVideo: 'Cambiar video',
  removeVideo: 'Sacar video',
  videoRecord: 'Grabar',
  videoGallery: 'Elegir de la galería',
  videoHint: 'Hasta 30 segundos',
  videoBuilding: 'Armando tu video…',
  videoBuildingHint: 'No cierres la app.',
  videoCancel: 'Cancelar',
  videoPermission:
    'Necesitamos permiso para usar la cámara. Podés darlo desde los ajustes del teléfono.',
  videoNoCamera: 'No encontramos una cámara para grabar. Probá con un video de la galería.',
  videoUnreadable: 'No pudimos leer ese video. Probá con otro o seguí con una foto.',
  videoUnavailable: 'En este teléfono no se puede armar el video. Seguí con una foto o un fondo.',
  videoBusy: 'Ya estamos armando un video. Esperá un momento.',
  videoTimeout:
    'El video tardó demasiado en armarse. Probá con uno más corto o seguí con una foto.',
  videoFailed: 'No pudimos armar tu video. Probá de nuevo o seguí con una foto.',
  videoLost: 'No pudimos traer tu video. Elegilo de nuevo.',
  videoShareFailed: 'No pudimos abrir el menú para compartir el video. Probá de nuevo.',
  // Fase 232: una sola decisión (foto, video o fondo) y el sticker suelto.
  addMedia: 'Poné tu foto o video',
  openCamera: 'Abrir la cámara',
  recordVideo: 'Grabar un video',
  // Apps instaladas sin la galería única: los dos caminos de antes.
  pickPhotoOld: 'Elegir una foto',
  pickVideoOld: 'Elegir un video',
  changeMedia: 'Cambiar',
  chooseOther: 'Elegir otro',
  hideCode: 'Ocultar mi código',
  codeShown: 'Tu código se ve',
  codeHidden: 'Tu código no se ve',
  slideHint: 'deslizá para cambiar',
  slidePrev: 'Fondo anterior',
  slideNext: 'Fondo siguiente',
  ownPhoto: 'Tu foto',
  ownVideo: 'Tu video',
  // El teléfono cerró la app con la galería única abierta y no devolvió lo elegido.
  mediaLost: 'No pudimos traer lo que elegiste. Elegilo de nuevo.',
  mediaFailed: 'No pudimos leer lo que elegiste. Probá con otra foto o video.',
  buildingShort: 'Armando…',
  sticker: 'Sticker',
  stickerLabel: 'Guardar el sticker en tus fotos',
  stickerSaved: 'Guardamos tu sticker en tus fotos',
  stickerPermission:
    'Necesitamos permiso para guardar en tus fotos. Podés darlo desde los ajustes del teléfono.',
  stickerFailed: 'No pudimos guardar tu sticker. Probá de nuevo.',
} as const
