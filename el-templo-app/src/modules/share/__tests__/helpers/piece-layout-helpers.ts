/**
 * Ayudas compartidas por los tests del layout de la pieza (sin foto y con foto): la medida falsa del
 * año, las invitaciones de prueba y los buscadores de textos por rol.
 */
import type { PieceCardLayout, PieceTextElement } from '../../piece-card-layout'
import type { Measure } from '../../text-wrap'
import type { PieceInvite } from '../../types'
import { YEAR_LAYOUT } from '../../year-layout'
import type { YearTextRole } from '../../year-layout'
import type { ExerciseFamily, ExerciseLine } from '../../year-types'

/**
 * Medida falsa y determinista, con anchos por tipo de carácter parecidos a los de Montserrat
 * (mayúsculas y dígitos anchos, minúsculas más angostas), en em. Es la del layout del año.
 */
function charEm(ch: string, geologica: boolean): number {
  if (ch === ' ') return geologica ? 0.26 : 0.28
  if (/[A-ZÁÉÍÓÚÑ0-9✦]/.test(ch)) return geologica ? 0.62 : 0.72
  if (/[a-zñáéíóú]/.test(ch)) return geologica ? 0.53 : 0.58
  return geologica ? 0.3 : 0.35
}

export const measure: Measure = (text, font, letterSpacingEm) => {
  const size = Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1])
  const geologica = font.includes('Geologica')
  return [...text].reduce(
    (total, ch) => total + size * (charEm(ch, geologica) + letterSpacingEm),
    0,
  )
}

// Con la medida falsa, `FRAN-7K2Q` se achica junto al beneficio: la geometría nominal usa `AB-7K2Q`.
export const INVITE: PieceInvite = {
  code: 'AB-7K2Q',
  handle: 'eltemplomdp',
  accesses: 3,
  compact: false,
}
export const NO_CODE: PieceInvite = {
  code: null,
  handle: 'eltemplomdp',
  accesses: null,
  compact: false,
}
export const NOTHING: PieceInvite = { code: null, handle: null, accesses: null, compact: false }

export function lineOf(family: ExerciseFamily, atLeast: number): ExerciseLine {
  return { family, unit: family === 'vertical' || family === 'plank' ? 'minutes' : 'reps', atLeast }
}

export const FOUR: ExerciseLine[] = [
  lineOf('pullUps', 75),
  lineOf('vertical', 2),
  lineOf('plank', 3),
  lineOf('squats', 300),
]

export const texts = (layout: PieceCardLayout): PieceTextElement[] =>
  layout.elements.filter((e): e is PieceTextElement => e.kind === 'text')

export const byRole = (layout: PieceCardLayout, role: YearTextRole): PieceTextElement[] =>
  texts(layout).filter((e) => e.role === role)

export function one(layout: PieceCardLayout, role: YearTextRole): PieceTextElement {
  const found = byRole(layout, role)
  if (found.length !== 1)
    throw new Error(`se esperaba un solo texto «${role}», hay ${found.length}`)
  return found[0] as PieceTextElement
}

/** Borde derecho de un texto (los de la franja con `align: right` guardan ahí su `x`). */
export const rightOf = (e: PieceTextElement): number => (e.align === 'right' ? e.x : e.x + e.width)
export const leftOf = (e: PieceTextElement): number => (e.align === 'right' ? e.x - e.width : e.x)
/** Borde superior estimado de un texto: línea base menos el ascenso. */
export const topOf = (e: PieceTextElement): number => e.y - e.size * YEAR_LAYOUT.ascent

export const GRID_ROLES: YearTextRole[] = ['gridPrefix', 'gridValue', 'gridSmall', 'gridLabel']

export interface Cell {
  x: number
  right: number
  value: PieceTextElement
  prefix: PieceTextElement | undefined
  small: PieceTextElement | undefined
  label: PieceTextElement | undefined
}

/** Agrupa los textos de la fila de ejercicios por celda, de izquierda a derecha. */
export function cellsOf(layout: PieceCardLayout): Cell[] {
  const values = byRole(layout, 'gridValue').sort((a, b) => a.x - b.x)
  const grid = texts(layout).filter((e) => GRID_ROLES.includes(e.role))
  return values.map((value, index) => {
    const next = values[index + 1]
    const own = grid.filter((e) => e.x >= value.x && (next === undefined || e.x < next.x))
    return {
      x: value.x,
      right: Math.max(...own.map(rightOf)),
      value,
      prefix: own.find((e) => e.role === 'gridPrefix'),
      small: own.find((e) => e.role === 'gridSmall'),
      label: own.find((e) => e.role === 'gridLabel'),
    }
  })
}

/** Separación entre una celda y la siguiente. */
export const gapsOf = (cells: Cell[]): number[] =>
  cells.slice(1).map((cell, index) => cell.x - (cells[index] as Cell).right)
