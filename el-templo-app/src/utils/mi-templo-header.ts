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

/** Lo que se muestra si el perfil no trae nombre. */
export const HEADER_NAME_FALLBACK = 'Atleta'

/**
 * Nombre del encabezado de Mi Templo: SOLO el nombre, sin apellido (Franco, 2026-12-14: con el
 * apellido pasaba seguido que no se llegaba a ver entero). Los espacios de los costados y los
 * repetidos del medio se limpian; sin nombre, "Atleta". Un nombre compuesto va entero ("María de los
 * Ángeles"): para que entre se achica la letra (`headerNameFit`), no se corta la frase.
 */
export function headerFirstName(firstName: string | null | undefined): string {
  const name = (firstName ?? '').trim().replace(/\s+/g, ' ')
  return name !== '' ? name : HEADER_NAME_FALLBACK
}

// Ancho aproximado de cada letra en Montserrat 600, en "em" (múltiplos del tamaño de la letra). No
// hace falta exactitud: la cuenta va con un margen (NAME_FIT_MARGIN) y, si igual no entra al tamaño
// mínimo, los estilos cortan con puntos suspensivos.
const NAME_WIDE = /[mwMW]/
const NAME_NARROW = /[iíìïljtfrIÍ.,'’-]/
const NAME_UPPER = /\p{Lu}/u

function charWidthEm(char: string): number {
  if (char === ' ') return 0.28
  if (NAME_WIDE.test(char)) return 0.95
  if (NAME_NARROW.test(char)) return 0.38
  if (NAME_UPPER.test(char)) return 0.74
  return 0.63
}

const NAME_FIT_MARGIN = 1.04

/** Tamaños de la letra del nombre: el normal y el piso al que puede bajar un nombre largo. */
export const HEADER_NAME_MAX_PX = 22
export const HEADER_NAME_MIN_PX = 13

export interface HeaderNameFit {
  /** Ancho estimado del nombre en "em". Los estilos calculan la letra: ancho disponible / esto. */
  widthEm: number
  /**
   * Tamaño fijo para los navegadores sin unidades de contenedor (iOS 15 o menos), pensado para la
   * columna más angosta (unos 150 px): normal hasta 6,5 em, 18 px hasta 8, 15 px más allá.
   */
  fallbackPx: number
}

/**
 * Cuánto lugar pide el nombre, para achicar la letra cuando es largo (Franco, 2026-12-14) sin medir
 * nada en pantalla: la barra conoce su ancho con CSS (`cqw`) y divide por `widthEm`.
 */
export function headerNameFit(name: string): HeaderNameFit {
  let sum = 0
  for (const char of name) sum += charWidthEm(char)
  const widthEm = Math.round(sum * NAME_FIT_MARGIN * 100) / 100
  const fallbackPx = widthEm <= 6.5 ? HEADER_NAME_MAX_PX : widthEm <= 8 ? 18 : 15
  return { widthEm, fallbackPx }
}
