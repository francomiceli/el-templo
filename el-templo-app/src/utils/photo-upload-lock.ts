/**
 * Hotfix 2026-12-07: la foto propia es para que la vean los compañeros, así que solo la sube quien
 * aparece en la comunidad. PURA: sin Vue, sin stores, sin axios.
 *
 * - `open`: puede subir (aparece, o la API es vieja y no mandó el dato: nunca se bloquea a ciegas).
 * - `hidden`: tiene apagado "Mostrarme a mis compañeros" (o dijo "No acepto" en el pop-up). La hoja
 *   le ofrece aparecer y seguir con la foto.
 * - `minor`: menor de 18. La comunidad es para mayores: no hay nada que ofrecer.
 *
 * El servidor aplica la misma regla (`FOTO_PERFIL_SIN_COMUNIDAD` / `FOTO_PERFIL_MENOR`, 403), salvo
 * para el staff.
 */

export type PhotoUploadLock = 'open' | 'hidden' | 'minor'

export interface PhotoUploadLockInput {
  /** `communityGeneral` de `/auth/me`: aparece en alguna lista. undefined = API vieja. */
  general: boolean | undefined
  /** `communityAllowed` de `/auth/me`: false = menor de 18. undefined = API vieja. */
  allowed: boolean | undefined
}

export function photoUploadLock(input: PhotoUploadLockInput): PhotoUploadLock {
  if (input.allowed === false) return 'minor'
  if (input.general === false) return 'hidden'
  return 'open'
}

/** Códigos del 403 del servidor al pedir la URL o confirmar la foto. */
export const PHOTO_COMMUNITY_OFF_CODE = 'FOTO_PERFIL_SIN_COMUNIDAD'
export const PHOTO_COMMUNITY_MINOR_CODE = 'FOTO_PERFIL_MENOR'

/**
 * Bloqueo que trae un error de la subida (403 con uno de los dos códigos), o null si el error es
 * otro. Sirve para cuando el estado local quedó viejo (por ejemplo, se ocultó desde otro teléfono).
 */
export function photoUploadLockFromError(err: unknown): Exclude<PhotoUploadLock, 'open'> | null {
  if (typeof err !== 'object' || err === null || !('response' in err)) return null
  const response = (err as { response?: unknown }).response
  if (typeof response !== 'object' || response === null) return null
  const { status, data } = response as { status?: unknown; data?: unknown }
  if (status !== 403 || typeof data !== 'object' || data === null) return null
  const code = (data as { code?: unknown }).code
  if (code === PHOTO_COMMUNITY_OFF_CODE) return 'hidden'
  if (code === PHOTO_COMMUNITY_MINOR_CODE) return 'minor'
  return null
}

// ── Textos de la hoja de la foto bloqueada ──

export const LOCKED_HIDDEN_TEXT =
  'Tu foto es para que te vean tus compañeros. Para subirla, tenés que aparecer en la comunidad.'
export const LOCKED_HIDDEN_CAPTION =
  'Tus compañeros ven tu nombre de pila, la inicial de tu apellido, tu foto y tu Aura. Al aparecer confirmás que sos mayor de 18. Lo podés cambiar cuando quieras desde tu Perfil.'
export const LOCKED_HIDDEN_CTA = 'Aparecer y subir foto'
export const LOCKED_HIDDEN_SKIP = 'Ahora no'
export const LOCKED_HIDDEN_DONE = 'Listo, ya aparecés en la comunidad. Ahora elegí tu foto.'
export const LOCKED_HIDDEN_ERROR = 'No pudimos guardar el cambio. Probá de nuevo.'
export const LOCKED_MINOR_TEXT =
  'La comunidad es para mayores de 18, así que por ahora no podés subir una foto.'

/** Texto del error de subida cuando el servidor dijo que no aparece en la comunidad. */
export const LOCKED_HIDDEN_UPLOAD_ERROR = 'Para subir tu foto tenés que aparecer en la comunidad.'

/** Nombre accesible del botón de la foto vacía y bloqueada (Mi Templo y Perfil). */
export const LOCKED_PHOTO_ARIA =
  'Subí tu foto de perfil. Para subirla tenés que aparecer en la comunidad'
