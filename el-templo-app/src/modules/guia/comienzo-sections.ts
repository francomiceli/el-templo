/**
 * "El comienzo" (fase 222.1): las siete secciones y qué hace "Leer" en cada una. Módulo puro (sin Vue, sin red).
 *
 * - I, IV, V y VII son láminas nuevas (`COMIENZO_SLIDES`).
 * - II y III reusan por REFERENCIA las láminas `clase` y `semana` de "Empezá acá" (el mismo objeto, sin copiar
 *   su texto) y les suman una propia. Si alguien cambia un id de `EMPEZA_ACA_SLIDES`, `slideOf` lanza y el test
 *   lo muestra: no se rompe la app en silencio.
 * - La VI no tiene láminas: abre "Tus músculos" (`tu-cuerpo`). Con el interruptor de anatomía apagado se marca
 *   leída directamente, y la V, al leerse, pide saltear la VI (DP-6).
 */
import type { ComienzoSectionNumber } from 'src/types/comienzo'
import { EMPEZA_ACA_SLIDES, type EmpezaAcaSlide } from './empeza-aca-content'
import { COMIENZO_SLIDES, COMIENZO_STEP_TEXTS } from './comienzo-content'

export const COMIENZO_ROMANS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'] as const

/** "Tus músculos". */
export const COMIENZO_MUSCULOS_SECTION = 6

export type ComienzoSectionKey =
  | 'tu-app'
  | 'como-es-una-clase'
  | 'tu-semana'
  | 'las-rutas'
  | 'los-formatos'
  | 'tus-musculos'
  | 'el-aura'

export type ComienzoTarget =
  | { kind: 'slides'; slides: readonly EmpezaAcaSlide[] }
  | { kind: 'route'; name: 'tu-cuerpo' }

export interface ComienzoSection {
  number: ComienzoSectionNumber
  key: ComienzoSectionKey
  roman: string
  title: string
  line: string
  target: ComienzoTarget
}

function slideOf(id: string): EmpezaAcaSlide {
  const slide = EMPEZA_ACA_SLIDES.find((s) => s.id === id)
  if (!slide) throw new Error(`No existe la lámina "${id}" de Empezá acá`)
  return slide
}

function build(
  number: ComienzoSectionNumber,
  key: ComienzoSectionKey,
  target: ComienzoTarget,
): ComienzoSection {
  const texts = COMIENZO_STEP_TEXTS[number]
  return {
    number,
    key,
    roman: COMIENZO_ROMANS[number - 1],
    title: texts.title,
    line: texts.line,
    target,
  }
}

/** Las siete secciones, en orden. */
export const COMIENZO_SECTIONS: readonly ComienzoSection[] = [
  build(1, 'tu-app', { kind: 'slides', slides: COMIENZO_SLIDES.tuApp }),
  build(2, 'como-es-una-clase', {
    kind: 'slides',
    slides: [slideOf('clase'), COMIENZO_SLIDES.claseCierre],
  }),
  build(3, 'tu-semana', {
    kind: 'slides',
    slides: [slideOf('semana'), COMIENZO_SLIDES.semanaDistinta],
  }),
  build(4, 'las-rutas', { kind: 'slides', slides: COMIENZO_SLIDES.rutas }),
  build(5, 'los-formatos', { kind: 'slides', slides: COMIENZO_SLIDES.formatos }),
  build(6, 'tus-musculos', { kind: 'route', name: 'tu-cuerpo' }),
  build(7, 'el-aura', { kind: 'slides', slides: COMIENZO_SLIDES.aura }),
]

/** La sección de ese número (1 a 7), o null si no existe o no es entero. */
export function comienzoSection(n: number): ComienzoSection | null {
  if (!Number.isInteger(n)) return null
  return COMIENZO_SECTIONS.find((s) => s.number === n) ?? null
}

/** La sección de un `?seccion=` del visor: solo claves con láminas. Cualquier otra cosa → null. */
export function comienzoSectionFromQuery(value: unknown): ComienzoSection | null {
  if (typeof value !== 'string') return null
  const found = COMIENZO_SECTIONS.find((s) => s.key === value)
  return found && found.target.kind === 'slides' ? found : null
}

export type ComienzoReadAction =
  | { kind: 'viewer'; key: ComienzoSectionKey }
  | { kind: 'route'; name: 'tu-cuerpo' }
  | { kind: 'mark-read' }

/** Qué hace el botón "Leer" de la sección `n`. La VI sin anatomía no tiene a dónde ir: se marca leída. */
export function comienzoReadAction(
  n: ComienzoSectionNumber,
  anatomiaEnabled: boolean,
): ComienzoReadAction {
  const section = COMIENZO_SECTIONS[n - 1]
  if (!section) return { kind: 'mark-read' }
  if (section.target.kind === 'slides') return { kind: 'viewer', key: section.key }
  return anatomiaEnabled ? { kind: 'route', name: section.target.name } : { kind: 'mark-read' }
}

/** Al leer la V con la anatomía apagada, el servidor saltea la VI (DP-6). */
export function comienzoSkipMusculos(n: number, anatomiaEnabled: boolean): boolean {
  return n === COMIENZO_MUSCULOS_SECTION - 1 && !anatomiaEnabled
}

/** Las secciones que muestra la tarjeta del Oráculo: sin la VI si la anatomía está apagada. */
export function comienzoOraculoSections(anatomiaEnabled: boolean): readonly ComienzoSection[] {
  return anatomiaEnabled
    ? COMIENZO_SECTIONS
    : COMIENZO_SECTIONS.filter((s) => s.number !== COMIENZO_MUSCULOS_SECTION)
}
