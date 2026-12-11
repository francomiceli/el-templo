/**
 * Layout de las piezas nuevas de compartir (fase 225.1, plan 04): semana, mes e invitación, en el
 * formato de las tarjetas del resumen del año. Este plan cubre la superficie SIN foto (D-01, D-02);
 * el plan 04b le suma la superficie con foto sin repetir ninguna medida del bloque de datos.
 *
 * Puro: sin el DOM, sin lienzo y sin Vue. El dibujo inyecta `measure` con `measureText`; los tests
 * usan una medida falsa. Devuelve una lista ordenada de elementos que el dibujo pinta tal cual.
 *
 * Todo lo que ya existe en las tarjetas del año se LEE de `year-layout.ts` (columna, logo, franja,
 * paleta, zonas de Instagram, interlineado y el relieve de las anillas): acá solo van las medidas
 * que la pieza tiene y el año no, cada una con la regla del sketch 058 de la que sale. El sketch
 * está dibujado sobre un lienzo de 360 x 640: el factor para llegar a 1080 x 1920 es 3.
 *
 * Las posiciones `y` de los textos son la LÍNEA BASE, como en el año (`baselineIn`).
 */
import type { Measure } from './text-wrap'
import type { PeriodCard, PieceCard, PieceCell, PlainCard } from './piece-copy'
import type { PieceInvite } from './types'
import {
  GEOLOGICA,
  MONTSERRAT,
  RELIEF_IMAGE_ASPECT,
  YEAR_LAYOUT,
  YEAR_PALETTE,
  baselineIn,
  fitSize,
  fontOf,
  layoutCodeBand,
  makeText,
} from './year-layout'
import type {
  TextInput,
  YearBandElement,
  YearElement,
  YearLogoElement,
  YearReliefElement,
  YearRuleElement,
  YearTextElement,
} from './year-layout'

// ─── relieves (D-02) ─────────────────────────────────────────────────────────

export type PieceRelief = 'anillas' | 'barra' | 'atleta'

export const PIECE_RELIEF_IDS: readonly PieceRelief[] = ['anillas', 'barra', 'atleta']
export const DEFAULT_PIECE_RELIEF: PieceRelief = 'anillas'

/** `RELIEVES` del sketch: la barra y el atleta comparten el filtro, más claro que el de las anillas. */
const BAR_FILTER = 'grayscale(.55) sepia(.3) brightness(1.5) contrast(.82)'

/**
 * Las tres imágenes de relieve. `width` es el ancho ya escalado (`size` del sketch por 1080: 170%
 * y 150%); `posX` y `posY` son la posición de fondo del sketch (`pos`), como fracción.
 */
export const PIECE_RELIEFS: Record<
  PieceRelief,
  { label: string; src: string; width: number; posX: number; posY: number; filter: string }
> = {
  anillas: {
    label: 'Las anillas',
    src: YEAR_LAYOUT.relief.src,
    width: YEAR_LAYOUT.relief.width,
    posX: 0.04,
    posY: 0,
    filter: YEAR_LAYOUT.relief.filter,
  },
  barra: {
    label: 'La barra',
    src: '/bar-train2.webp',
    width: 1620,
    posX: 0.5,
    posY: 0.04,
    filter: BAR_FILTER,
  },
  atleta: {
    label: 'El atleta',
    src: '/bar-train3.webp',
    width: 1620,
    posX: 0.66,
    posY: 0.02,
    filter: BAR_FILTER,
  },
}

// ─── medidas propias de la pieza ─────────────────────────────────────────────

/**
 * Medidas que la pieza tiene y el año no. `block` es lo común a las dos superficies (título,
 * celdas de ejercicios); `plain` es lo propio de la pieza sin foto. El plan 04b suma `photo`.
 */
export const PIECE_CARD = {
  block: {
    /** `.cab .tit`: 10 px / 1.2, .2em, y `.cab` con gap 11. */
    title: { weight: 800, size: 30, lineHeight: 1.2, letterSpacingEm: 0.2, gap: 33 },
    /** `.hero .e`: 12 px / 1.3, .2em, y `.hero` con gap 10. */
    unit: { weight: 800, size: 36, lineHeight: 1.3, letterSpacingEm: 0.2, gap: 30 },
    /** `.resto`: celdas de ejercicios. */
    cell: {
      /** `.resto .pre`: 7 px / 1.2, .08em. */
      prefix: { weight: 800, size: 21, lineHeight: 1.2, letterSpacingEm: 0.08 },
      /** `.resto .v`: 27 px / 1, -.01em, margen 1. Baja de a `step` hasta `minSize` si no entra. */
      value: {
        weight: 900,
        startSize: 81,
        minSize: 54,
        step: 3,
        lineHeight: 1,
        letterSpacingEm: -0.01,
        gap: 3,
      },
      /** `.v small`: .36 del valor, margen izquierdo .12em de su propio tamaño, .02em. */
      small: { ratio: 0.36, gapEm: 0.12, letterSpacingEm: 0.02 },
      /** `.resto .e`: 7.8 px / 1.2, .16em, margen 3. Nunca baja de `minSize`. */
      label: {
        weight: 800,
        size: 23.4,
        minSize: 18,
        lineHeight: 1.2,
        letterSpacingEm: 0.16,
        gap: 9,
      },
      /** `.resto`: gap 22. Primero se achica hasta `min`; si no alcanza, baja el valor. */
      gap: { start: 66, min: 30 },
    },
  },
  plain: {
    /** `.card .hero`: margen superior 14; número de 72 px. */
    heroMarginTop: 42,
    heroSize: 216,
    /** `.st`: margen 12, borde de `YEAR_LAYOUT.facts.ruleHeight`, relleno 10. */
    ruleMarginTop: 36,
    rulePadTop: 30,
    /** El bloque se ancla abajo: su borde inferior queda a tantos px sobre la franja. */
    bottomGap: { period: 126, invite: 98 },
    /** `.vA .top .im`: la imagen se funde desde el 60% del alto visible. */
    fadeFrom: 0.6,
    /** El relieve llega unos px por debajo del tope del bloque de datos. */
    reliefReach: 114,
    /** `.card .kick` y `.card .uni` de la invitación: ambos con interlineado 1,25. */
    inviteLineHeight: 1.25,
  },
  photo: {
    /**
     * D-08: distancia del pie del código al borde de abajo de la pieza. Si en el teléfono la barra
     * de Instagram tapa el código, se sube este número y nada más: la franja y los datos se mueven
     * juntos.
     */
    codeBottomGap: 255,
  },
} as const

/** Juego de medidas del bloque: lo que cambia entre una superficie y otra (plan 04b). */
export interface BlockMetrics {
  heroMarginTop: number
  heroSize: number
  ruleMarginTop: number
  rulePadTop: number
}

/** Colores y sombra del bloque de datos. */
export interface BlockStyle {
  ink: string
  accent: string
  rule: string
  logo: string
  shadow: boolean
}

/** Sin foto (D-01): tinta sobre crema, rótulos terracota, línea fina tostada. */
const SOLID_STYLE: BlockStyle = {
  ink: YEAR_PALETTE.ink,
  accent: YEAR_PALETTE.accent,
  rule: YEAR_PALETTE.tan,
  logo: YEAR_PALETTE.ink,
  shadow: false,
}

// ─── tipos del resultado ─────────────────────────────────────────────────────

/** Superficie de la pieza: sin foto (crema con relieve) o con la foto del alumno a pantalla completa. */
export type PieceSurface = { photo: true } | { photo: false; relief: PieceRelief }

/** La foto del alumno, cubriendo todo el lienzo y sin teñir (D-05). */
export interface PiecePhotoElement {
  kind: 'photo'
  x: 0
  y: 0
  width: 1080
  height: 1920
}

/** Degradé vertical dentro de su caja: `offset` va de 0 (arriba) a 1 (abajo). */
export interface PieceGradientElement {
  kind: 'gradient'
  x: number
  y: number
  width: number
  height: number
  stops: { offset: number; color: string }[]
}

export type PieceTextElement = YearTextElement & { shadow: boolean }
export type PieceLogoElement = YearLogoElement & { shadow: boolean }

export type PieceElement =
  | PieceTextElement
  | YearRuleElement
  | YearBandElement
  | PieceLogoElement
  | YearReliefElement
  | PiecePhotoElement
  | PieceGradientElement

export interface PieceCardLayout {
  background: string
  /** En orden de dibujo. */
  elements: PieceElement[]
  /** Borde superior del bloque de datos (el logo). */
  dataTop: number
  /** Borde inferior del bloque de datos. */
  dataBottom: number
  /** Franja del código; null si no hay código ni cuenta (no se dibuja nada abajo). */
  band: { top: number; bottom: number } | null
}

// ─── ayudas ──────────────────────────────────────────────────────────────────

function textOf(input: TextInput, measure: Measure, shadow: boolean): PieceTextElement {
  return { ...makeText(input, measure), shadow }
}

function logoOf(x: number, y: number, style: BlockStyle): PieceLogoElement {
  const { src, width, height } = YEAR_LAYOUT.logo
  return { kind: 'logo', src, x, y, width, height, color: style.logo, shadow: style.shadow }
}

/** Agrega la marca de sombra a los elementos que la llevan. */
function shaded(element: YearElement, shadow: boolean): PieceElement {
  return element.kind === 'text' || element.kind === 'logo' ? { ...element, shadow } : element
}

const sum = (values: readonly number[]): number => values.reduce((total, v) => total + v, 0)

// ─── bloque de semana y mes ──────────────────────────────────────────────────

interface CellsMeasure {
  valueSize: number
  prefixSize: number
  labelSize: number
  smallSize: number
  gap: number
  widths: number[]
  height: number
}

function cellWidth(
  cell: PieceCell,
  sizes: Omit<CellsMeasure, 'gap' | 'widths' | 'height'>,
  m: Measure,
): number {
  const c = PIECE_CARD.block.cell
  const prefix =
    cell.prefix === ''
      ? 0
      : m(
          cell.prefix,
          fontOf(c.prefix.weight, sizes.prefixSize, MONTSERRAT),
          c.prefix.letterSpacingEm,
        )
  const value = m(
    cell.value,
    fontOf(c.value.weight, sizes.valueSize, MONTSERRAT),
    c.value.letterSpacingEm,
  )
  const small =
    cell.small === ''
      ? 0
      : c.small.gapEm * sizes.smallSize +
        m(cell.small, fontOf(c.value.weight, sizes.smallSize, MONTSERRAT), c.small.letterSpacingEm)
  const label = m(
    cell.label,
    fontOf(c.label.weight, sizes.labelSize, MONTSERRAT),
    c.label.letterSpacingEm,
  )
  return Math.max(prefix, value + small, label)
}

/**
 * Tamaños y separación de la fila de ejercicios. Primero se achica la separación (de 66 a 30); si
 * así no entra en la columna, el valor baja de a 3 px y el prefijo y el rótulo bajan en la misma
 * proporción (el rótulo, hasta 18). En el mínimo la separación no baja de 30 aunque no alcance.
 */
function measureCells(cells: readonly PieceCell[], m: Measure): CellsMeasure {
  const c = PIECE_CARD.block.cell
  const columnWidth = YEAR_LAYOUT.content.width
  let valueSize: number = c.value.startSize
  for (;;) {
    const scale = valueSize / c.value.startSize
    const sizes = {
      valueSize,
      prefixSize: c.prefix.size * scale,
      labelSize: Math.max(c.label.minSize, c.label.size * scale),
      smallSize: valueSize * c.small.ratio,
    }
    const widths = cells.map((cell) => cellWidth(cell, sizes, m))
    const gaps = Math.max(0, cells.length - 1)
    const free = columnWidth - sum(widths)
    const gap = gaps === 0 ? c.gap.start : Math.min(c.gap.start, free / gaps)
    if (gap >= c.gap.min || valueSize <= c.value.minSize) {
      const height =
        sizes.prefixSize * c.prefix.lineHeight +
        c.value.gap +
        valueSize * c.value.lineHeight +
        c.label.gap +
        sizes.labelSize * c.label.lineHeight
      return { ...sizes, gap: Math.max(gap, c.gap.min), widths, height }
    }
    valueSize = Math.max(c.value.minSize, valueSize - c.value.step)
  }
}

interface PeriodMeasure {
  numberSize: number
  heroHeight: number
  cells: CellsMeasure | null
  height: number
}

/** Mide el bloque de semana o mes: los altos y los tamaños ya ajustados, sin ubicar nada. */
function measurePeriod(card: PeriodCard, metrics: BlockMetrics, m: Measure): PeriodMeasure {
  const { number } = YEAR_LAYOUT
  const unit = PIECE_CARD.block.unit
  const unitWidth = m(
    card.hero.unit,
    fontOf(unit.weight, unit.size, MONTSERRAT),
    unit.letterSpacingEm,
  )
  const numberSize = fitSize(
    (size) =>
      m(card.hero.value, fontOf(number.weight, size, MONTSERRAT), number.letterSpacingEm) +
      unit.gap +
      unitWidth,
    metrics.heroSize,
    YEAR_LAYOUT.content.width,
    number.minSize,
  )
  const heroHeight = Math.max(numberSize * number.lineHeight, unit.size * unit.lineHeight)
  const cells = card.cells.length > 0 ? measureCells(card.cells, m) : null
  const rule = YEAR_LAYOUT.facts.ruleHeight
  const height =
    YEAR_LAYOUT.logo.height +
    metrics.heroMarginTop +
    heroHeight +
    (cells === null ? 0 : metrics.ruleMarginTop + rule + metrics.rulePadTop + cells.height)
  return { numberSize, heroHeight, cells, height }
}

/** Ubica el bloque de semana o mes con su logo en `top`. */
function placePeriod(
  card: PeriodCard,
  measured: PeriodMeasure,
  top: number,
  metrics: BlockMetrics,
  style: BlockStyle,
  m: Measure,
): PieceElement[] {
  const { x: left } = YEAR_LAYOUT.content
  const { number, logo } = YEAR_LAYOUT
  const t = PIECE_CARD.block.title
  const u = PIECE_CARD.block.unit
  const elements: PieceElement[] = [logoOf(left, top, style)]

  // Fila de arriba: el renglón del título comparte el borde inferior del logo.
  const titleHeight = t.size * t.lineHeight
  elements.push(
    textOf(
      {
        role: 'title',
        text: card.title,
        x: left + logo.width + t.gap,
        y: baselineIn(top + logo.height - titleHeight, titleHeight, t.size),
        weight: t.weight,
        size: t.size,
        family: MONTSERRAT,
        color: style.accent,
        letterSpacingEm: t.letterSpacingEm,
      },
      m,
      style.shadow,
    ),
  )

  // Dato grande: el número y, a su derecha, la unidad alineada abajo con él.
  const heroTop = top + logo.height + metrics.heroMarginTop
  const heroBottom = heroTop + measured.heroHeight
  const numberHeight = measured.numberSize * number.lineHeight
  const numberEl = textOf(
    {
      role: 'hero',
      text: card.hero.value,
      x: left,
      y: baselineIn(heroBottom - numberHeight, numberHeight, measured.numberSize),
      weight: number.weight,
      size: measured.numberSize,
      family: MONTSERRAT,
      color: style.ink,
      letterSpacingEm: number.letterSpacingEm,
    },
    m,
    style.shadow,
  )
  const unitHeight = u.size * u.lineHeight
  elements.push(
    numberEl,
    textOf(
      {
        role: 'unit',
        text: card.hero.unit,
        x: left + numberEl.width + u.gap,
        y: baselineIn(heroBottom - unitHeight, unitHeight, u.size),
        weight: u.weight,
        size: u.size,
        family: MONTSERRAT,
        color: style.accent,
        letterSpacingEm: u.letterSpacingEm,
      },
      m,
      style.shadow,
    ),
  )

  const cells = measured.cells
  if (cells === null) return elements

  // Línea fina y fila de ejercicios (D-12). Sin celdas no hay ni la una ni la otra (D-13).
  const ruleTop = heroBottom + metrics.ruleMarginTop
  const ruleHeight = YEAR_LAYOUT.facts.ruleHeight
  elements.push({
    kind: 'rule',
    x: left,
    y: ruleTop,
    width: YEAR_LAYOUT.content.width,
    height: ruleHeight,
    color: style.rule,
  })
  const c = PIECE_CARD.block.cell
  const cellsTop = ruleTop + ruleHeight + metrics.rulePadTop
  const prefixHeight = cells.prefixSize * c.prefix.lineHeight
  const valueTop = cellsTop + prefixHeight + c.value.gap
  const valueHeight = cells.valueSize * c.value.lineHeight
  const labelTop = valueTop + valueHeight + c.label.gap
  const labelHeight = cells.labelSize * c.label.lineHeight
  let x = left
  card.cells.forEach((cell, index) => {
    if (cell.prefix !== '') {
      elements.push(
        textOf(
          {
            role: 'gridPrefix',
            text: cell.prefix,
            x,
            y: baselineIn(cellsTop, prefixHeight, cells.prefixSize),
            weight: c.prefix.weight,
            size: cells.prefixSize,
            family: MONTSERRAT,
            color: style.accent,
            letterSpacingEm: c.prefix.letterSpacingEm,
          },
          m,
          style.shadow,
        ),
      )
    }
    const valueY = baselineIn(valueTop, valueHeight, cells.valueSize)
    const valueEl = textOf(
      {
        role: 'gridValue',
        text: cell.value,
        x,
        y: valueY,
        weight: c.value.weight,
        size: cells.valueSize,
        family: MONTSERRAT,
        color: style.ink,
        letterSpacingEm: c.value.letterSpacingEm,
      },
      m,
      style.shadow,
    )
    elements.push(valueEl)
    if (cell.small !== '') {
      elements.push(
        textOf(
          {
            role: 'gridSmall',
            text: cell.small,
            x: x + valueEl.width + c.small.gapEm * cells.smallSize,
            y: valueY,
            weight: c.value.weight,
            size: cells.smallSize,
            family: MONTSERRAT,
            color: style.ink,
            letterSpacingEm: c.small.letterSpacingEm,
          },
          m,
          style.shadow,
        ),
      )
    }
    elements.push(
      textOf(
        {
          role: 'gridLabel',
          text: cell.label,
          x,
          y: baselineIn(labelTop, labelHeight, cells.labelSize),
          weight: c.label.weight,
          size: cells.labelSize,
          family: MONTSERRAT,
          color: style.accent,
          letterSpacingEm: c.label.letterSpacingEm,
        },
        m,
        style.shadow,
      ),
    )
    x += (cells.widths[index] ?? 0) + cells.gap
  })
  return elements
}

// ─── bloque de la invitación ─────────────────────────────────────────────────

interface PlainMeasure {
  kickerSize: number
  numberSize: number
  unitSize: number
  height: number
}

/** Mide la invitación: logo, sobretítulo, número grande y la unidad en hasta dos renglones. */
function measurePlain(card: PlainCard, m: Measure): PlainMeasure {
  const { kicker, number, unit, logo, content } = YEAR_LAYOUT
  const lineHeight = PIECE_CARD.plain.inviteLineHeight
  const kickerSize = fitSize(
    (size) => m(card.kicker, fontOf(kicker.weight, size, MONTSERRAT), kicker.letterSpacingEm),
    kicker.size,
    content.width,
    unit.minSize,
  )
  const numberSize = fitSize(
    (size) => m(card.hero.value, fontOf(number.weight, size, MONTSERRAT), number.letterSpacingEm),
    number.size,
    content.width,
    number.minSize,
  )
  const unitSize = fitSize(
    (size) =>
      Math.max(
        0,
        ...card.hero.unitLines.map((line) =>
          m(line, fontOf(unit.weight, size, MONTSERRAT), unit.letterSpacingEm),
        ),
      ),
    unit.size,
    content.width,
    unit.minSize,
  )
  const height =
    logo.height +
    kicker.marginTop +
    kickerSize * lineHeight +
    number.marginTop +
    numberSize * number.lineHeight +
    (card.hero.unitLines.length === 0
      ? 0
      : unit.marginTop + card.hero.unitLines.length * unitSize * lineHeight)
  return { kickerSize, numberSize, unitSize, height }
}

function placePlain(
  card: PlainCard,
  measured: PlainMeasure,
  top: number,
  style: BlockStyle,
  m: Measure,
): PieceElement[] {
  const { kicker, number, unit, logo, content } = YEAR_LAYOUT
  const lineHeight = PIECE_CARD.plain.inviteLineHeight
  const left = content.x
  const elements: PieceElement[] = [logoOf(left, top, style)]

  const kickerTop = top + logo.height + kicker.marginTop
  const kickerHeight = measured.kickerSize * lineHeight
  elements.push(
    textOf(
      {
        role: 'kicker',
        text: card.kicker,
        x: left,
        y: baselineIn(kickerTop, kickerHeight, measured.kickerSize),
        weight: kicker.weight,
        size: measured.kickerSize,
        family: MONTSERRAT,
        color: style.accent,
        letterSpacingEm: kicker.letterSpacingEm,
      },
      m,
      style.shadow,
    ),
  )

  const numberTop = kickerTop + kickerHeight + number.marginTop
  const numberHeight = measured.numberSize * number.lineHeight
  elements.push(
    textOf(
      {
        role: 'hero',
        text: card.hero.value,
        x: left,
        y: baselineIn(numberTop, numberHeight, measured.numberSize),
        weight: number.weight,
        size: measured.numberSize,
        family: MONTSERRAT,
        color: style.ink,
        letterSpacingEm: number.letterSpacingEm,
      },
      m,
      style.shadow,
    ),
  )

  const unitTop = numberTop + numberHeight + unit.marginTop
  const unitHeight = measured.unitSize * lineHeight
  card.hero.unitLines.forEach((line, index) => {
    elements.push(
      textOf(
        {
          role: 'unit',
          text: line,
          x: left,
          y: baselineIn(unitTop + index * unitHeight, unitHeight, measured.unitSize),
          weight: unit.weight,
          size: measured.unitSize,
          family: MONTSERRAT,
          color: style.accent,
          letterSpacingEm: unit.letterSpacingEm,
        },
        m,
        style.shadow,
      ),
    )
  })
  return elements
}

// ─── pieza completa ──────────────────────────────────────────────────────────

/**
 * Relieve de la superficie sin foto: llega `reliefReach` px por debajo del tope del bloque de datos
 * (sin pasar del alto de la imagen escalada) y se funde hacia el crema. `imageOffsetY` encuadra el
 * motivo como la posición de fondo del sketch.
 */
function reliefElement(id: PieceRelief, dataTop: number): YearReliefElement {
  const relief = PIECE_RELIEFS[id]
  const imageHeight = relief.width * RELIEF_IMAGE_ASPECT
  const clipHeight = Math.min(dataTop + PIECE_CARD.plain.reliefReach, imageHeight)
  return {
    kind: 'relief',
    src: relief.src,
    x: (YEAR_LAYOUT.canvas.width - relief.width) * relief.posX,
    y: 0,
    width: relief.width,
    // `+ 0` evita un cero negativo cuando la posición vertical es 0.
    imageOffsetY: (clipHeight - imageHeight) * relief.posY + 0,
    clipHeight,
    fadeFrom: PIECE_CARD.plain.fadeFrom,
    filter: relief.filter,
  }
}

/**
 * Ubica todos los elementos de una pieza de 1080 x 1920 sin foto: relieve, bloque de datos anclado
 * abajo y franja del código (la misma del año; en la invitación sin el beneficio, por
 * `invite.compact`). Con menos ejercicios el bloque es más bajo y empieza más abajo.
 */
export function layoutPieceCard(
  card: PieceCard,
  invite: PieceInvite,
  surface: PieceSurface,
  measure: Measure,
  overrides?: { codeBottomGap?: number },
): PieceCardLayout {
  if (surface.photo) {
    // se completa en la tarea 2 de este plan
    void overrides
    return { background: YEAR_PALETTE.dark, elements: [], dataTop: 0, dataBottom: 0, band: null }
  }
  const metrics: BlockMetrics = PIECE_CARD.plain
  const style = SOLID_STYLE
  const anchor =
    YEAR_LAYOUT.band.top -
    (card.kind === 'period' ? PIECE_CARD.plain.bottomGap.period : PIECE_CARD.plain.bottomGap.invite)

  let top: number
  let block: PieceElement[]
  if (card.kind === 'period') {
    const measured = measurePeriod(card, metrics, measure)
    top = anchor - measured.height
    block = placePeriod(card, measured, top, metrics, style, measure)
  } else {
    const measured = measurePlain(card, measure)
    top = anchor - measured.height
    block = placePlain(card, measured, top, style, measure)
  }

  const band = layoutCodeBand(invite, measure)
  const elements: PieceElement[] = [
    reliefElement(surface.relief, top),
    ...block,
    ...(band?.elements ?? []).map((element) => shaded(element, false)),
  ]
  return {
    background: YEAR_PALETTE.cream,
    elements,
    dataTop: top,
    dataBottom: anchor,
    band: band === null ? null : { top: band.top, bottom: band.bottom },
  }
}

/** Fuentes que pide el layout sin foto, para que `ensureFonts` espere a todos los pesos. */
export function pieceCardFontSpecs(): string[] {
  const { kicker, number, unit, band } = YEAR_LAYOUT
  const { title, unit: periodUnit, cell } = PIECE_CARD.block
  return [
    ...new Set([
      fontOf(number.weight, number.size, MONTSERRAT),
      fontOf(title.weight, title.size, MONTSERRAT),
      fontOf(periodUnit.weight, periodUnit.size, MONTSERRAT),
      fontOf(kicker.weight, kicker.size, MONTSERRAT),
      fontOf(unit.weight, unit.size, MONTSERRAT),
      fontOf(cell.prefix.weight, cell.prefix.size, MONTSERRAT),
      fontOf(cell.value.weight, cell.value.startSize, MONTSERRAT),
      fontOf(cell.label.weight, cell.label.size, MONTSERRAT),
      fontOf(band.labelWeight, band.labelSize, MONTSERRAT),
      fontOf(band.mainWeight, band.mainSize, MONTSERRAT),
      fontOf(band.rightWeight, band.rightSize, MONTSERRAT),
      fontOf(band.footWeight, band.footSize, GEOLOGICA),
    ]),
  ]
}
