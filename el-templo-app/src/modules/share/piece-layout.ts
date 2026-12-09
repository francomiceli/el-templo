/**
 * Medidas de la pieza de 1080 x 1920 y cálculo de posiciones (fase 223, plan 08).
 *
 * Puro: sin DOM, sin canvas y sin Vue. El compositor (plan 09) inyecta `measure` con
 * `ctx.measureText`; los tests usan una medida falsa. `layoutPiece` solo calcula, no dibuja.
 *
 * Todas las medidas salen del sketch 055, dirección B ronda 3 (`pieceB('b4')`), que está
 * dibujado sobre un lienzo de 360 x 640: el factor para llegar a 1080 x 1920 es 3.
 * Montserrat no tiene peso 900 en la app: el número protagonista usa 800.
 */
import { isZoneSlug } from 'src/components/anatomy/zones'
import type { ZoneSlug } from 'src/components/anatomy/zones'
import { inviteLineSegments } from './share-copy'
import type { CopySegment } from './share-copy'
import { MAX_PIECE_ROUTES } from './types'
import type { PieceContent, PieceRoute, PieceSpec } from './types'

const MONTSERRAT = "'Montserrat', sans-serif"
const GEOLOGICA = "'Geologica', sans-serif"

export const PIECE = {
  /** Lienzo (factor 3 sobre el lienzo 360 x 640 del sketch). */
  canvas: { width: 1080, height: 1920 },
  /** Margen lateral (`.vB .data` left 20). */
  margin: 60,
  /** `.vB .lock`: left 20, top 70, width 112. */
  logo: { x: 60, y: 210, width: 336, src: '/desafio-aura/el-templo.png' },
  /** `.vB .data` con `.cmp` y `.b4`: bottom 150 y right 104 (con figura) o 20 (sin ella). */
  data: { left: 60, rightWithFigure: 768, rightFull: 1020, bottom: 1470 },
  /** `.vB .kick`: 10.5 px, espaciado .18em. */
  kicker: {
    font: `800 31.5px ${MONTSERRAT}`,
    letterSpacingEm: 0.18,
    color: '#f3c9ae',
  },
  /** `.vB.cmp .big` (con rutas): número 88 px / .78, unidad 19 px, gap 8, margen 6 (+12 de `.b4`). */
  heroCompact: {
    numberSize: 264,
    numberFont: `800 264px ${MONTSERRAT}`,
    lineHeight: 0.78,
    letterSpacingEm: -0.05,
    unitSize: 57,
    unitFont: `800 57px ${MONTSERRAT}`,
    unitLineHeight: 1.05,
    gap: 24,
    marginTop: 18,
  },
  /** `.vB .big` (pieza de invitación, sin rutas): número 118 px, unidad 21 px, gap 9, margen 8. */
  heroBig: {
    numberSize: 354,
    numberFont: `800 354px ${MONTSERRAT}`,
    lineHeight: 0.78,
    letterSpacingEm: -0.05,
    unitSize: 63,
    unitFont: `800 63px ${MONTSERRAT}`,
    unitLineHeight: 1.05,
    gap: 27,
    marginTop: 24,
  },
  /** `.vB .ex` e `.ex i`: rótulo 8.5 px / .16em, nombres 12 px Geologica 500 / 1.4. */
  routes: {
    label: 'CON MAYOR INTENSIDAD',
    labelFont: `800 25.5px ${MONTSERRAT}`,
    labelLetterSpacingEm: 0.16,
    labelColor: '#f3c9ae',
    labelMarginTop: 27,
    labelGap: 6,
    namesFont: `500 36px ${GEOLOGICA}`,
    namesLineHeight: 1.4,
    namesColor: 'rgba(255,255,255,.92)',
    separator: ' · ',
  },
  /** `.vB .figw` de `.b4`: alto 112 px, right 20, bottom 152. La base queda 6 px sobre el bloque. */
  figure: { height: 336, right: 1020, baseGap: 6 },
  /** `.vB .cta`: left/right 20, bottom 90, borde 1 px, relleno 10 px, 11 px / 1.5, `b` 11.5 px. */
  cta: {
    left: 60,
    right: 1020,
    bottom: 1650,
    ruleWidth: 3,
    ruleColor: 'rgba(255,255,255,.38)',
    paddingTop: 30,
    font: `400 33px ${GEOLOGICA}`,
    fontSize: 33,
    lineHeight: 1.5,
    color: '#ffffff',
    strongFont: `800 34.5px ${MONTSERRAT}`,
    strongLetterSpacingEm: 0.03,
    strongColor: '#f3c9ae',
    /** Distancia mínima entre el tope de la línea y el borde inferior del bloque de datos. */
    dataGap: 51,
  },
  /** `.vB.cmp .veil` (con foto): degradado vertical. */
  veilWithPhoto: {
    color: [18, 13, 10] as const,
    stops: [
      [0, 0.5],
      [0.24, 0],
      [0.5, 0],
      [0.76, 0.82],
      [1, 0.95],
    ] as const,
  },
  /** `.vB.nofoto` (sin foto): templo de Sunión anclado en 22% / 38% y degradado de 165 grados. */
  noPhoto: {
    image: '/agora-olimpo.webp',
    anchorX: 0.22,
    anchorY: 0.38,
    gradient: {
      from: { x: 264, y: -71 },
      to: { x: 816, y: 1991 },
      stops: [
        [0, 'rgba(150,89,58,.84)'],
        [0.45, 'rgba(126,69,41,.86)'],
        [1, 'rgba(58,30,16,.96)'],
      ] as const,
    },
  },
  /** Figura, paleta "fantasma". */
  figurePalette: {
    base: 'rgba(255,255,255,.10)',
    outline: 'rgba(255,255,255,.55)',
    muscle: 'rgba(255,255,255,.14)',
    lit: '#e9a27c',
  },
  jpegQuality: 0.85,
} as const

/** Ancho en píxeles de `text` con `font` y `letterSpacingEm` (la inyecta el compositor). */
export type Measure = (text: string, font: string, letterSpacingEm: number) => number

/** Primeras `MAX_PIECE_ROUTES` rutas, en el orden recibido (D-36). */
export function listedRoutes(content: PieceContent): PieceRoute[] {
  return content.routes.slice(0, MAX_PIECE_ROUTES)
}

/** Zonas que resalta el mapa: unión sin repetidos de las zonas de las rutas listadas. */
export function litZonesOf(content: PieceContent): ZoneSlug[] {
  const lit = new Set<ZoneSlug>()
  for (const route of listedRoutes(content)) {
    for (const zone of route.zones) {
      if (isZoneSlug(zone)) lit.add(zone)
    }
  }
  return [...lit]
}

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

const CTA_WRAP_STYLE: WrapStyle = {
  font: PIECE.cta.font,
  letterSpacingEm: 0,
  strongFont: PIECE.cta.strongFont,
  strongLetterSpacingEm: PIECE.cta.strongLetterSpacingEm,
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
  style: WrapStyle = CTA_WRAP_STYLE,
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

export interface PieceLayout {
  /** Línea de invitación; null si no hay ni código ni cuenta. */
  cta: {
    lines: LaidLine[]
    /** Y del filete superior. */
    ruleY: number
    /** Y del centro vertical del primer renglón (el compositor dibuja con baseline "middle"). */
    firstBaselineY: number
    lineHeight: number
    /** Tope de la línea de invitación (= `ruleY`). */
    top: number
    bottom: number
  } | null
  /** Bloque de datos: el compositor lo apila de abajo hacia arriba desde `bottom`. */
  data: { left: number; right: number; bottom: number }
  hero: {
    variant: 'compact' | 'big'
    value: string
    unitLines: string[]
    numberFont: string
    unitFont: string
    numberSize: number
    unitSize: number
    lineHeight: number
    unitLineHeight: number
    letterSpacingEm: number
    gap: number
    marginTop: number
  }
  /** Rótulo y nombres de rutas; null si no hay rutas. */
  routes: { label: string; lines: string[] } | null
  /** Figura; null si no hay rutas. `lit` son las zonas resaltadas. */
  figure: { height: number; right: number; bottom: number; lit: ZoneSlug[] } | null
  kicker: { text: string }
}

const ROUTES_WRAP_STYLE: WrapStyle = {
  font: PIECE.routes.namesFont,
  letterSpacingEm: 0,
  strongFont: PIECE.routes.namesFont,
  strongLetterSpacingEm: 0,
}

/** Calcula dónde va cada bloque de la pieza. No dibuja nada. */
export function layoutPiece(spec: PieceSpec, measure: Measure): PieceLayout {
  const routes = listedRoutes(spec.content)
  const hasFigure = routes.length > 0

  // Línea de invitación: crece hacia arriba desde su borde inferior fijo.
  const segments = inviteLineSegments(spec.invite)
  let cta: PieceLayout['cta'] = null
  let dataBottom: number = PIECE.data.bottom
  if (segments.length > 0) {
    const width = PIECE.cta.right - PIECE.cta.left
    const lines = wrapSegments(segments, width, measure)
    const lineHeight = PIECE.cta.fontSize * PIECE.cta.lineHeight
    const height = PIECE.cta.ruleWidth + PIECE.cta.paddingTop + lines.length * lineHeight
    const top = PIECE.cta.bottom - height
    cta = {
      lines,
      ruleY: top,
      firstBaselineY: top + PIECE.cta.ruleWidth + PIECE.cta.paddingTop + lineHeight / 2,
      lineHeight,
      top,
      bottom: PIECE.cta.bottom,
    }
    dataBottom = Math.min(PIECE.data.bottom, top - PIECE.cta.dataGap)
  }

  const right = hasFigure ? PIECE.data.rightWithFigure : PIECE.data.rightFull
  const hero = hasFigure ? PIECE.heroCompact : PIECE.heroBig

  return {
    cta,
    data: { left: PIECE.data.left, right, bottom: dataBottom },
    hero: {
      variant: hasFigure ? 'compact' : 'big',
      value: spec.content.hero.value,
      unitLines: spec.content.hero.unit.split('\n'),
      numberFont: hero.numberFont,
      unitFont: hero.unitFont,
      numberSize: hero.numberSize,
      unitSize: hero.unitSize,
      lineHeight: hero.lineHeight,
      unitLineHeight: hero.unitLineHeight,
      letterSpacingEm: hero.letterSpacingEm,
      gap: hero.gap,
      marginTop: hero.marginTop,
    },
    routes: hasFigure
      ? {
          label: PIECE.routes.label,
          lines: wrapSegments(
            [
              {
                text: routes
                  .map((route) => route.label.trim())
                  .filter((label) => label.length > 0)
                  .join(PIECE.routes.separator),
                strong: false,
              },
            ],
            right - PIECE.data.left,
            measure,
            ROUTES_WRAP_STYLE,
          ).map((line) => line.map((run) => run.text).join('')),
        }
      : null,
    figure: hasFigure
      ? {
          height: PIECE.figure.height,
          right: PIECE.figure.right,
          bottom: dataBottom - PIECE.figure.baseGap,
          lit: litZonesOf(spec.content),
        }
      : null,
    kicker: { text: spec.content.kicker.toUpperCase() },
  }
}
