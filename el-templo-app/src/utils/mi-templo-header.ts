/**
 * Invitación de abajo de las monedas en el encabezado de Mi Templo (revisión 2026-11-18, #17).
 *
 * - Sin foto (ni propia aprobada, ni de la ficha, ni una en revisión): "Subí tu foto y sumá Aura",
 *   que lleva a subirla. Solo si el módulo de Aura está prendido: sin Aura la frase prometería algo
 *   que no existe.
 * - Si el círculo de la foto ya muestra el "+N" (`photoAura`): nada. Franco, 2026-12-12: el renglón
 *   "Subí tu foto y sumá 5 de Aura" sumaba una línea más; el "+N" solo en el círculo alcanza.
 * - En cualquier otro caso: nada. Fase 226 (D-13): la línea de antigüedad se fue, la dice la primera
 *   moneda.
 *
 * El nombre y la ficha de Aura no dependen de esta función: sin nombre sigue "Atleta" y con Aura en
 * 0 la ficha muestra el 0.
 */

export const PHOTO_CTA_TEXT = 'Subí tu foto y sumá Aura'

export type HeaderSubline = { kind: 'cta'; text: string } | null

export interface HeaderSublineInput {
  /** Hay una foto para mostrar: la propia aprobada o la de la ficha (`photo.url`). */
  hasShownPhoto: boolean
  /** Hay una foto propia en revisión (`photo.pendingUrl`). */
  hasPendingPhoto: boolean
  /** El módulo de Aura está prendido para este gimnasio. */
  auraVisible: boolean
  /** Fase 220.1: Aura que suma subir la foto (`profilePhotoAura` del store). Sin el dato vale null. */
  photoAura?: number | null
}

export function headerSubline(input: HeaderSublineInput): HeaderSubline {
  if (input.photoAura !== undefined && input.photoAura !== null) return null
  const noPhotoAtAll = !input.hasShownPhoto && !input.hasPendingPhoto
  if (noPhotoAtAll && input.auraVisible) return { kind: 'cta', text: PHOTO_CTA_TEXT }
  return null
}
