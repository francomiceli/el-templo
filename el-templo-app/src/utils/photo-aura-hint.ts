import type { MemberPhotoState } from 'src/types/community'

/**
 * Fase 220.1 (D-12, D-13, UI-SPEC §2, DP-13 a DP-16): cuándo se muestra el "+5" en la zona de la foto
 * y cómo se llama el botón de la foto. PURA: sin Vue, sin stores, sin axios.
 *
 * `photoAuraHint` devuelve el Aura que suma cargar la foto, o null si no se muestra nada. Null si:
 * - no hay dato de la foto (perfil sin cargar o API vieja);
 * - el módulo de Aura está apagado (`auraVisible`);
 * - el servidor no dijo que todavía puede cobrarla (`auraAvailable !== true`: ya la cobró, o una API
 *   vieja que no manda el dato; nunca se promete a ciegas, DP-13);
 * - es menor de 18 (`communityAllowed === false`, D-13 y DP-15);
 * - hay una foto a la vista (propia aprobada o la de la ficha, DP-14) o una en revisión;
 * - la foto está pendiente o aprobada aunque no haya URL (el storage no firmó);
 * - el monto no es mayor que 0.
 * Con una foto rechazada y sin ninguna otra, se muestra: puede subir otra y todavía no cobró.
 *
 * La usan Mi Templo y Perfil por el getter `profilePhotoAura` del store: una sola cuenta.
 */

export interface PhotoAuraHintInput {
  photo: MemberPhotoState | null | undefined
  /** El módulo de Aura está prendido para este gimnasio. */
  auraVisible: boolean
  /** `profilePhotoAuraAvailable` de `/me`; undefined = API vieja. */
  auraAvailable: boolean | undefined
  /** false = menor de 18. */
  communityAllowed: boolean | undefined
  /** `AURA_AMOUNTS_UI.profilePhoto`. */
  amount: number
}

export function photoAuraHint(input: PhotoAuraHintInput): number | null {
  const { photo } = input
  if (!photo) return null
  if (!input.auraVisible) return null
  if (input.auraAvailable !== true) return null
  if (input.communityAllowed === false) return null
  if (photo.url || photo.pendingUrl) return null
  if (photo.status === 'pendiente' || photo.status === 'aprobada') return null
  if (!(input.amount > 0)) return null
  return input.amount
}

/**
 * Nombre accesible del botón de la foto (Mi Templo y Perfil): los cuatro textos de siempre y, sin foto
 * y con Aura que sumar, "Subí tu foto de perfil. Sumás N de Aura".
 */
export function photoButtonAria(input: {
  photo: MemberPhotoState | null | undefined
  photoAura: number | null
}): string {
  const { photo, photoAura } = input
  if (photo?.url && photo.pendingUrl) return 'Tu foto de perfil. Tenés una foto nueva en revisión'
  if (photo?.url) return 'Tu foto de perfil'
  if (photo?.pendingUrl) return 'Tu foto está en revisión'
  return photoAura !== null
    ? `Subí tu foto de perfil. Sumás ${photoAura} de Aura`
    : 'Subí tu foto de perfil'
}
