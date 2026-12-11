/**
 * Reparto de texto en renglones, sin dependencias del resto del share (fase 225.1, plan 03).
 *
 * Existe porque la pieza nueva comparte este reparto con las tarjetas del año, y el año no puede
 * depender del layout viejo de la 223 (`piece-layout.ts`), que se borra más adelante. El código se
 * movió tal cual desde `piece-layout.ts`, que lo re-exporta con los mismos nombres: los tests del
 * año y de la 223 siguen importando de ahí y no se tocan. Única diferencia: el estilo es un
 * parámetro obligatorio (el de la línea de invitación de la 223 se queda en `piece-layout.ts`).
 */
import type { CopySegment } from './share-copy'

/** Ancho en píxeles de `text` con `font` y `letterSpacingEm` (la inyecta el compositor). */
export type Measure = (text: string, font: string, letterSpacingEm: number) => number

/** Un tramo ya ubicado en un renglón, con su ancho medido. */
export interface LaidSegment {
  text: string
  strong: boolean
  width: number
}

export type LaidLine = LaidSegment[]

/** Fuente y espaciado de cada clase de tramo al repartir en renglones. */
export interface WrapStyle {
  font: string
  letterSpacingEm: number
  strongFont: string
  strongLetterSpacingEm: number
}

interface Atom {
  text: string
  strong: boolean
  spaceBefore: boolean
}

/** Palabras sueltas (tramos normales) y tramos destacados enteros, con su espacio previo. */
function toAtoms(segments: CopySegment[]): Atom[] {
  const atoms: Atom[] = []
  let pendingSpace = false
  for (const segment of segments) {
    if (segment.strong) {
      if (segment.text.length > 0) {
        atoms.push({ text: segment.text, strong: true, spaceBefore: pendingSpace })
        pendingSpace = false
      }
      continue
    }
    for (const token of segment.text.match(/\s+|\S+/g) ?? []) {
      if (/^\s+$/.test(token)) {
        pendingSpace = true
      } else {
        atoms.push({ text: token, strong: false, spaceBefore: pendingSpace })
        pendingSpace = false
      }
    }
  }
  return atoms
}

/** Los átomos sin espacio entre sí (p. ej. una cuenta seguida de una coma) no se separan. */
function toUnits(atoms: Atom[]): Atom[][] {
  const units: Atom[][] = []
  for (const atom of atoms) {
    const last = units[units.length - 1]
    if (last && !atom.spaceBefore) last.push(atom)
    else units.push([atom])
  }
  return units
}

/** Arma los tramos de un renglón uniendo vecinos del mismo tipo y llevando los espacios. */
function buildRuns(line: Atom[], measure: Measure, style: WrapStyle): LaidLine {
  const runs: { text: string; strong: boolean }[] = []
  line.forEach((atom, index) => {
    const sep = index > 0 && atom.spaceBefore
    const last = runs[runs.length - 1]
    if (!atom.strong) {
      const text = (sep ? ' ' : '') + atom.text
      if (last && !last.strong) last.text += text
      else runs.push({ text, strong: false })
      return
    }
    if (sep) {
      if (last && !last.strong) last.text += ' '
      else runs.push({ text: ' ', strong: false })
    }
    const prev = runs[runs.length - 1]
    if (prev && prev.strong && !sep) prev.text += atom.text
    else runs.push({ text: atom.text, strong: true })
  })
  return runs.map((run) => ({
    text: run.text,
    strong: run.strong,
    width: run.strong
      ? measure(run.text, style.strongFont, style.strongLetterSpacingEm)
      : measure(run.text, style.font, style.letterSpacingEm),
  }))
}

/**
 * Reparte los tramos en renglones de hasta `maxWidth`. Los tramos normales se cortan entre
 * palabras; los destacados no se cortan nunca. Un tramo que no entra ni solo queda solo en su
 * renglón (no hay bucle).
 */
export function wrapSegments(
  segments: CopySegment[],
  maxWidth: number,
  measure: Measure,
  style: WrapStyle,
): LaidLine[] {
  const atomWidth = (atom: Atom): number =>
    atom.strong
      ? measure(atom.text, style.strongFont, style.strongLetterSpacingEm)
      : measure(atom.text, style.font, style.letterSpacingEm)
  const spaceWidth = measure(' ', style.font, style.letterSpacingEm)

  const lines: Atom[][] = []
  let current: Atom[] = []
  let currentWidth = 0

  for (const unit of toUnits(toAtoms(segments))) {
    const unitWidth = unit.reduce((sum, atom) => sum + atomWidth(atom), 0)
    const needed = current.length === 0 ? unitWidth : currentWidth + spaceWidth + unitWidth
    if (current.length > 0 && needed > maxWidth) {
      lines.push(current)
      current = []
      currentWidth = 0
    }
    // El primer átomo de un renglón nunca arrastra el espacio del corte.
    const placed = unit.map((atom, i) =>
      i === 0 && current.length === 0 ? { ...atom, spaceBefore: false } : atom,
    )
    currentWidth = current.length === 0 ? unitWidth : currentWidth + spaceWidth + unitWidth
    current.push(...placed)
  }
  if (current.length > 0) lines.push(current)

  return lines.map((line) => buildRuns(line, measure, style))
}
