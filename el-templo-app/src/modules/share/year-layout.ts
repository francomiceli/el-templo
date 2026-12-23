/**
 * Medidas de las tarjetas del resumen del año y ubicación de cada texto (fase 225, plan 07).
 *
 * Puro: sin DOM, sin canvas y sin Vue. El dibujo (plan 08) inyecta `measure` con `ctx.measureText`;
 * los tests usan una medida falsa. `layoutYearCard` solo calcula una lista ordenada de elementos
 * que el dibujo pinta tal cual, sin decidir nada.
 *
 * Todas las medidas salen del sketch 057, ronda 4 (clase `.r2`, paleta cálida). El sketch está
 * dibujado sobre un lienzo de 360 x 640: el factor para llegar a 1080 x 1920 es 3.
 *
 * Las posiciones `y` de los textos son la LÍNEA BASE (el dibujo usa `textBaseline = 'alphabetic'`).
 * Se calculan como en CSS: el renglón mide `altura de línea`, la tipografía ocupa 1,219 em
 * (Montserrat y Geologica tienen métricas parecidas) y el texto se centra en el renglón.
 */
import { wrapSegments } from './text-wrap'
import type { Measure, WrapStyle } from './text-wrap'
import { NO_CODE_TRIAL_SESSIONS } from './share-copy'
import type { PieceInvite } from './types'
import type { YearCardSpec, YearFact, YearListRow } from './year-types'

export const MONTSERRAT = "'Montserrat', sans-serif"
export const GEOLOGICA = "'Geologica', sans-serif"

/** Paleta cálida (D-21), sin azul. */
export const YEAR_PALETTE = {
  cream: '#f2ede5',
  ink: '#3d3732',
  dark: '#2e2a26',
  accent: '#96593a',
  tan: '#c9a57c',
  label: '#4d463f',
  aura: '#b08a35',
  /** Texto del pie de la franja: crema al 92% (`.cod p` tiene opacity .92). */
  creamSoft: 'rgba(242, 237, 229, .92)',
  /** Durazno de los rótulos sobre una foto (sketch 058, `.pf`). */
  peach: '#f3cfa8',
  /** Crema de las letras sobre una foto (más claro que el del fondo de las tarjetas). */
  photoCream: '#f6f1e8',
  /** Pie de la franja sobre una foto: crema de la foto al 92%. */
  photoCreamSoft: 'rgba(246, 241, 232, .92)',
  /** Línea fina que separa los datos de la franja sobre una foto. */
  photoRule: 'rgba(246, 241, 232, .6)',
} as const

export const YEAR_LAYOUT = {
  canvas: { width: 1080, height: 1920 },
  /** Instagram tapa arriba el nombre de usuario (250 px) y abajo la barra de respuesta. */
  safeTop: 250,
  safeBottom: 1580,
  /** `.r2 .cu`: left/right 24, top 162. */
  content: { x: 72, width: 936, y: 486 },
  /** `.rel`: alto 200, fondo al 170%, posición 4% 0%, fundido desde el 66%. */
  relief: {
    src: '/bars-open.webp',
    clipHeight: 600,
    width: 1836,
    x: (1080 - 1836) * 0.04,
    fadeFrom: 0.66,
    filter: 'grayscale(.6) sepia(.28) brightness(1.06) contrast(.96)',
  },
  /** `.lk`: 110 x 25, teñido de tinta. */
  logo: { src: '/desafio-aura/el-templo.png', width: 330, height: 75 },
  /** `.kick`: 10.5 px, .2em, margen 11. */
  kicker: { weight: 800, size: 31.5, letterSpacingEm: 0.2, marginTop: 33 },
  /** `.tit`: 24 px / 1.05, margen 5. */
  title: { weight: 800, size: 72, lineHeight: 1.05, letterSpacingEm: -0.01, marginTop: 15 },
  /** `.frase .tit` de la bienvenida: 37 px / 1, margen 10. */
  welcomeTitle: { weight: 900, size: 111, lineHeight: 1, letterSpacingEm: -0.02, marginTop: 30 },
  /** Si no hay sobretítulo el título toma el lugar (margen del sobretítulo). */
  titleMarginNoKicker: 33,
  /** `.num`: 112 px / .8, -.05em, margen 11 (`.l5`: 92 px con cinco caracteres). */
  number: {
    weight: 900,
    size: 336,
    sizeFiveChars: 276,
    minSize: 60,
    lineHeight: 0.8,
    // El sketch usaba -.05em, pero en Montserrat 900 a este tamaño los dígitos se funden
    // («142», «19:00»): -.02em los mantiene juntos sin que se toquen (orquestador, 225-11).
    letterSpacingEm: -0.02,
    marginTop: 33,
  },
  /** `.num.tm`: línea del tiempo o de la franja, margen 16, -.03em. */
  line: {
    sizeShort: 216,
    sizeSeven: 198,
    sizeLong: 168,
    letterSpacingEm: -0.03,
    marginTop: 48,
  },
  /** `.num .au`: «✦» a la mitad, elevado .32em, margen .08em. */
  star: { ratio: 0.5, raiseEm: 0.32, marginEm: 0.08 },
  /** `.uni`: 13 px, .22em, mayúsculas, margen 10. */
  unit: {
    weight: 800,
    size: 39,
    letterSpacingEm: 0.22,
    marginTop: 30,
    minSize: 20,
    /** D-30: una unidad larga se parte en hasta `maxLines` renglones sin bajar de `wrapMinSize`. */
    wrapMinSize: 33,
    maxLines: 2,
  },
  /**
   * D-36: la tarjeta de ejercicios es una grilla de 2 columnas (1 a 4 celdas, de a dos por fila):
   * «+ DE» chico, el número y la etiqueta debajo. `startSize` es el tamaño del número según la
   * cantidad de celdas; se achica de a `step` px hasta `minSize` si no entra en la media columna
   * o si pisa la franja del código.
   */
  grid: {
    columns: 2,
    columnGap: 48,
    marginTop: 42,
    rowGap: 42,
    startSize: { 1: 168, 2: 168, 3: 132, 4: 132 },
    minSize: 60,
    step: 6,
    valueWeight: 900,
    prefixSize: 36,
    prefixWeight: 800,
    prefixLetterSpacingEm: 0.06,
    prefixGap: 6,
    labelWeight: 800,
    labelSize: 36,
    labelMinSize: 26,
    labelLetterSpacingEm: 0.22,
    labelLineHeight: 1.15,
    labelMaxLines: 2,
    labelGap: 18,
    bottomClearance: 36,
  },
  /** `.st`: borde 1,5 px tostado y datos. */
  facts: {
    ruleHeight: 4.5,
    normal: {
      marginTop: 36,
      padTop: 30,
      gap: 72,
      valueSize: 78,
      labelSize: 36,
      labelMargin: 9,
      labelLineHeight: 1.2,
    },
    three: {
      marginTop: 36,
      padTop: 30,
      gap: 48,
      valueSize: 78,
      labelSize: 33,
      labelMargin: 9,
      labelLineHeight: 1.2,
      labelMax: 300,
    },
    four: {
      marginTop: 21,
      padTop: 24,
      gap: 30,
      valueSize: 66,
      labelSize: 33,
      labelMargin: 6,
      labelLineHeight: 1.15,
      labelMax: 216,
    },
    welcome: {
      marginTop: 54,
      padTop: 30,
      gap: 54,
      valueSize: 78,
      labelSize: 36,
      labelMargin: 9,
      labelLineHeight: 1.2,
      labelMax: 324,
    },
    valueWeight: 900,
    valueLetterSpacingEm: -0.02,
    /** `.w b`: valor de texto («Miércoles»), 19 px / 26 px, sin espaciado. */
    wideSize: 57,
    wideLineHeight: 78,
    labelWeight: 600,
    /** Una etiqueta de más de 24 caracteres puede ir en dos renglones (`.lg`). */
    longLabelChars: 24,
  },
  /** `.cod`: franja del código de y 1347 hasta abajo. */
  band: {
    top: 1347,
    padTop: 30,
    labelWeight: 800,
    labelSize: 25.5,
    labelLetterSpacingEm: 0.2,
    mainWeight: 900,
    mainSize: 81,
    mainSizeNoCode: 57,
    mainMargin: 9,
    mainMarginNoCode: 18,
    mainMinSize: 36,
    mainLetterSpacingEm: 0.02,
    rightWeight: 800,
    rightSize: 36,
    rightLineHeight: 1.15,
    rightLetterSpacingEm: 0.05,
    rightPadBottom: 3,
    footWeight: 500,
    footSize: 31.5,
    footMargin: 18,
    gap: 30,
    /** Sobre una foto no hay rectángulo: el aire entre la línea fina y la fila del código. */
    fadePadTop: 27,
  },
  /** Alto de línea de una tipografía sin `line-height` (1,219 em) y su ascenso. */
  lineNormal: 1.219,
  ascent: 0.968,
} as const

/** Las tres imágenes de relieve miden 1536 x 1024 (medido el 2026-12-10): alto sobre ancho. */
export const RELIEF_IMAGE_ASPECT = 1024 / 1536

export type YearTextRole =
  | 'kicker'
  | 'title'
  | 'heroLead'
  | 'hero'
  | 'heroStar'
  | 'unit'
  | 'gridPrefix'
  | 'gridValue'
  | 'gridLabel'
  /** El «MIN» chico pegado al número de la pieza de semana y mes; las tarjetas del año no lo usan. */
  | 'gridSmall'
  /** Las letras L M M J V S D de la tira de días de la pieza de semana. */
  | 'weekDay'
  | 'factValue'
  | 'factStar'
  | 'factLabel'
  | 'bandLabel'
  | 'bandMain'
  | 'bandRight'
  | 'bandFoot'
  // Fase 226, solo la pieza de hazaña: el número de la contramarca de la moneda, el «º» del puesto
  // del podio y el nombre y el período del pie.
  | 'coinMark'
  | 'heroSup'
  | 'foot'

/** Un texto ya ubicado. `y` es la línea base; `width` es el ancho medido. */
export interface YearTextElement {
  kind: 'text'
  role: YearTextRole
  text: string
  x: number
  y: number
  font: string
  size: number
  color: string
  align: 'left' | 'right'
  letterSpacingEm: number
  width: number
}

export interface YearRuleElement {
  kind: 'rule'
  x: number
  y: number
  width: number
  height: number
  color: string
}

export interface YearBandElement {
  kind: 'band'
  x: number
  y: number
  width: number
  height: number
  color: string
}

export interface YearLogoElement {
  kind: 'logo'
  src: string
  x: number
  y: number
  width: number
  height: number
  /** El PNG se tiñe de este color. */
  color: string
}

export interface YearReliefElement {
  kind: 'relief'
  src: string
  /** Esquina superior izquierda de la imagen ya escalada (queda cortada por el lienzo). */
  x: number
  y: number
  width: number
  /**
   * Corrimiento vertical de la imagen DENTRO de la zona visible (ausente = 0). Sirve para
   * encuadrar relieves cuyo motivo no está arriba de la imagen.
   */
  imageOffsetY?: number
  /** Alto de la zona visible: arriba de esto no se dibuja nada. */
  clipHeight: number
  /** Fracción de `clipHeight` desde la que se funde a transparente. */
  fadeFrom: number
  filter: string
}

export type YearElement =
  | YearTextElement
  | YearRuleElement
  | YearBandElement
  | YearLogoElement
  | YearReliefElement

export interface YearCardLayout {
  background: string
  /** En orden de dibujo. */
  elements: YearElement[]
  /** Borde inferior del último renglón de datos (debe quedar sobre la franja). */
  contentBottom: number
}

export const fontOf = (weight: number, size: number, family: string): string =>
  `${weight} ${size}px ${family}`

/** Línea base de un renglón de `lineHeight` px que empieza en `top`. */
export function baselineIn(top: number, lineHeight: number, size: number): number {
  const { lineNormal, ascent } = YEAR_LAYOUT
  return top + (lineHeight - lineNormal * size) / 2 + ascent * size
}

/** Mayor tamaño (hasta `start`) con el que `widthAt(size)` entra en `maxWidth`. */
export function fitSize(
  widthAt: (size: number) => number,
  start: number,
  maxWidth: number,
  min: number,
): number {
  let size = start
  for (let i = 0; i < 40; i += 1) {
    const width = widthAt(size)
    if (width <= maxWidth || size <= min) return size
    const next = Math.floor((size * maxWidth) / width)
    size = Math.max(min, next < size ? next : size - 1)
  }
  return size
}

/** Fuentes que pide el layout, para que `ensureFonts` espere a todos los pesos. */
export function yearFontSpecs(): string[] {
  const { kicker, title, welcomeTitle, number, unit, facts, band } = YEAR_LAYOUT
  return [
    ...new Set([
      fontOf(number.weight, number.size, MONTSERRAT),
      fontOf(welcomeTitle.weight, welcomeTitle.size, MONTSERRAT),
      fontOf(title.weight, title.size, MONTSERRAT),
      fontOf(kicker.weight, kicker.size, MONTSERRAT),
      fontOf(unit.weight, unit.size, MONTSERRAT),
      fontOf(facts.valueWeight, facts.normal.valueSize, MONTSERRAT),
      fontOf(facts.labelWeight, facts.normal.labelSize, GEOLOGICA),
      fontOf(band.mainWeight, band.mainSize, MONTSERRAT),
      fontOf(band.rightWeight, band.rightSize, MONTSERRAT),
      fontOf(band.footWeight, band.footSize, GEOLOGICA),
    ]),
  ]
}

/** Reparte `text` en renglones de hasta `maxWidth` (una palabra más ancha queda sola). */
export function wrapText(
  text: string,
  maxWidth: number,
  measure: Measure,
  font: string,
  letterSpacingEm: number,
): string[] {
  if (text === '') return []
  const style: WrapStyle = {
    font,
    letterSpacingEm,
    strongFont: font,
    strongLetterSpacingEm: letterSpacingEm,
  }
  return wrapSegments([{ text, strong: false }], maxWidth, measure, style).map((line) =>
    line.map((run) => run.text).join(''),
  )
}

export interface TextInput {
  role: YearTextRole
  text: string
  x: number
  y: number
  weight: number
  size: number
  family: string
  color: string
  letterSpacingEm: number
  align?: 'left' | 'right'
}

export function makeText(input: TextInput, measure: Measure): YearTextElement {
  const font = fontOf(input.weight, input.size, input.family)
  return {
    kind: 'text',
    role: input.role,
    text: input.text,
    x: input.x,
    y: input.y,
    font,
    size: input.size,
    color: input.color,
    align: input.align ?? 'left',
    letterSpacingEm: input.letterSpacingEm,
    width: measure(input.text, font, input.letterSpacingEm),
  }
}

// ─── datos chicos ────────────────────────────────────────────────────────────

interface FactVariant {
  marginTop: number
  padTop: number
  gap: number
  valueSize: number
  labelSize: number
  labelMargin: number
  labelLineHeight: number
}

interface FactItem {
  fact: YearFact
  valueSize: number
  valueLetterSpacingEm: number
  valueLineHeight: number
  valueFont: string
  starWidth: number
  valueWidth: number
  labelFont: string
  labelLines: string[]
  width: number
}

function buildFactItems(
  facts: readonly YearFact[],
  variant: FactVariant,
  labelMax: (fact: YearFact) => number,
  measure: Measure,
): FactItem[] {
  const f = YEAR_LAYOUT.facts
  return facts.map((fact) => {
    const wide = fact.wide === true
    const valueSize = wide ? Math.min(f.wideSize, variant.valueSize) : variant.valueSize
    const valueLetterSpacingEm = wide ? 0 : f.valueLetterSpacingEm
    const valueFont = fontOf(f.valueWeight, valueSize, MONTSERRAT)
    const starWidth = fact.aura ? measure('✦', valueFont, valueLetterSpacingEm) : 0
    const valueWidth = starWidth + measure(fact.value, valueFont, valueLetterSpacingEm)
    const labelFont = fontOf(f.labelWeight, variant.labelSize, GEOLOGICA)
    const max = labelMax(fact)
    const labelLines = wrapText(fact.label, max, measure, labelFont, 0)
    const labelWidth = Math.max(0, ...labelLines.map((line) => measure(line, labelFont, 0)))
    return {
      fact,
      valueSize,
      valueLetterSpacingEm,
      valueLineHeight: wide ? f.wideLineHeight : valueSize,
      valueFont,
      starWidth,
      valueWidth,
      labelFont,
      labelLines,
      width: Math.max(valueWidth, labelWidth),
    }
  })
}

interface FactsResult {
  elements: YearElement[]
  bottom: number
}

/** Raya, valores y etiquetas de los datos chicos, a partir de `top` (borde inferior de lo anterior). */
function layoutFacts(
  facts: readonly YearFact[],
  welcome: boolean,
  top: number,
  measure: Measure,
): FactsResult {
  if (facts.length === 0) return { elements: [], bottom: top }
  const f = YEAR_LAYOUT.facts
  const { x: left, width: columnWidth } = YEAR_LAYOUT.content
  const count = facts.length
  const variant: FactVariant = welcome
    ? f.welcome
    : count >= 4
      ? f.four
      : count === 3
        ? f.three
        : f.normal
  const spread = !welcome && count >= 4
  const share = Math.floor((columnWidth - (count - 1) * variant.gap) / count)

  // Ancho máximo de la etiqueta de cada dato antes de partirla en renglones.
  const firstMax = (fact: YearFact): number => {
    if (welcome) return f.welcome.labelMax
    if (count >= 4) return f.four.labelMax
    if (count === 3) return f.three.labelMax
    return fact.label.length > f.longLabelChars ? share : columnWidth
  }
  const total = (items: FactItem[]): number =>
    items.reduce((sum, item) => sum + item.width, 0) + (count - 1) * variant.gap

  // Si todo junto no entra en 936, se angostan las etiquetas de a poco (se parten más). Un valor
  // de texto («Miércoles») o una palabra larga no se parten: el recorte se detiene en 96 px.
  let items = buildFactItems(facts, variant, firstMax, measure)
  for (let cut = 12; total(items) > columnWidth && columnWidth - cut >= 96; cut += 12) {
    items = buildFactItems(
      facts,
      variant,
      (fact) => Math.min(firstMax(fact), columnWidth - cut),
      measure,
    )
  }

  const gap = spread
    ? Math.max(
        variant.gap,
        (columnWidth - items.reduce((sum, item) => sum + item.width, 0)) / (count - 1),
      )
    : variant.gap

  const ruleY = top + variant.marginTop
  const rowTop = ruleY + f.ruleHeight + variant.padTop
  const elements: YearElement[] = [
    {
      kind: 'rule',
      x: left,
      y: ruleY,
      width: columnWidth,
      height: f.ruleHeight,
      color: YEAR_PALETTE.tan,
    },
  ]
  let bottom = rowTop
  let x = left
  for (const item of items) {
    const valueBaseline = baselineIn(rowTop, item.valueLineHeight, item.valueSize)
    let valueX = x
    if (item.fact.aura) {
      elements.push(
        makeText(
          {
            role: 'factStar',
            text: '✦',
            x,
            y: valueBaseline,
            weight: f.valueWeight,
            size: item.valueSize,
            family: MONTSERRAT,
            color: YEAR_PALETTE.aura,
            letterSpacingEm: item.valueLetterSpacingEm,
          },
          measure,
        ),
      )
      valueX = x + item.starWidth
    }
    elements.push(
      makeText(
        {
          role: 'factValue',
          text: item.fact.value,
          x: valueX,
          y: valueBaseline,
          weight: f.valueWeight,
          size: item.valueSize,
          family: MONTSERRAT,
          color: YEAR_PALETTE.ink,
          letterSpacingEm: item.valueLetterSpacingEm,
        },
        measure,
      ),
    )
    const labelLineHeight = variant.labelSize * variant.labelLineHeight
    const labelTop = rowTop + item.valueLineHeight + variant.labelMargin
    item.labelLines.forEach((line, index) => {
      const lineTop = labelTop + index * labelLineHeight
      elements.push(
        makeText(
          {
            role: 'factLabel',
            text: line,
            x,
            y: baselineIn(lineTop, labelLineHeight, variant.labelSize),
            weight: f.labelWeight,
            size: variant.labelSize,
            family: GEOLOGICA,
            color: YEAR_PALETTE.label,
            letterSpacingEm: 0,
          },
          measure,
        ),
      )
    })
    bottom = Math.max(bottom, labelTop + item.labelLines.length * labelLineHeight)
    x += item.width + gap
  }
  return { elements, bottom }
}

// ─── franja del código ───────────────────────────────────────────────────────
//
// Una sola franja para todas las piezas (fase 225.1, D-22). Superficie `solid`: la de las tarjetas
// del año, que no cambia de aspecto. Superficie `fade`: sin rectángulo y con una línea fina arriba,
// para ir sobre el fundido de una foto. `invite.compact` omite el beneficio de la derecha.

/** Cuenta sin arroba y sin espacios; null si no hay. */
function cleanHandle(handle: string | null): string | null {
  return handle?.trim().replace(/^@+/, '') || null
}

function sessionsLine(sessions: number | null): string {
  if (sessions === null || sessions <= 0) return 'SESIONES GRATIS'
  return sessions === 1 ? '1 SESIÓN GRATIS' : `${sessions} SESIONES GRATIS`
}

export interface CodeBandOptions {
  /**
   * `solid` (por defecto): rectángulo de tinta desde `top` hasta abajo, como en las tarjetas
   * del año. `fade`: sin rectángulo, con una línea fina arriba, para ir sobre un fundido de foto.
   */
  surface?: 'solid' | 'fade'
  /**
   * Solo en `solid`: dónde empieza el rectángulo. Por defecto `band.top`, el de las tarjetas del
   * año y la hazaña sin foto; la pieza de semana, mes e invitación lo baja (fase 232, D-06).
   */
  top?: number
  /** Donde termina el pie de texto. Obligatorio en `fade`; en `solid` se ignora. */
  bottom?: number
}

export interface CodeBand {
  elements: YearElement[]
  /** Borde superior de la franja: el rectángulo en `solid`, la línea fina en `fade`. */
  top: number
  /** Borde inferior del pie de texto. */
  bottom: number
}

/** Colores de cada superficie. Los tamaños y las posiciones son los mismos en las dos. */
const BAND_COLORS = {
  solid: {
    label: YEAR_PALETTE.tan,
    main: YEAR_PALETTE.cream,
    right: YEAR_PALETTE.tan,
    foot: YEAR_PALETTE.creamSoft,
  },
  fade: {
    label: YEAR_PALETTE.peach,
    main: YEAR_PALETTE.photoCream,
    right: YEAR_PALETTE.peach,
    foot: YEAR_PALETTE.photoCreamSoft,
  },
} as const

/**
 * La franja del código, única para todas las piezas. La usan las tarjetas del año (superficie
 * sólida, con el beneficio a la derecha) y la pieza de invitación (`invite.compact`: sin el
 * beneficio, porque el número grande ya lo dice; y, con foto, superficie `fade`).
 *
 * Quien pasa `bottom` decide dónde termina el pie del código: todo se ubica hacia arriba desde ahí,
 * así que un solo valor mueve la franja entera. Sin código ni cuenta no hay nada que mostrar: null.
 */
export function layoutCodeBand(
  invite: PieceInvite,
  measure: Measure,
  options: CodeBandOptions = {},
): CodeBand | null {
  const b = YEAR_LAYOUT.band
  const code = invite.code?.trim() || null
  const handle = cleanHandle(invite.handle)
  if (code === null && handle === null) return null

  const surface = options.surface ?? 'solid'
  const fadeBottom = options.bottom
  if (surface === 'fade' && fadeBottom === undefined) {
    throw new Error('layoutCodeBand: la superficie fade necesita `bottom`')
  }
  const colors = BAND_COLORS[surface]

  const withCode = code !== null
  const label = withCode ? 'USÁ EL CÓDIGO' : 'ESCRIBÍ A'
  const main = withCode ? code : `@${handle ?? ''}`
  const foot = withCode
    ? handle !== null
      ? `En la app, o envialo a @${handle}`
      : 'En la app'
    : 'Y vení a probar El Templo'
  // D-20: la invitación compacta no repite el beneficio (el número grande ya lo dice).
  const rightLines =
    invite.compact === true
      ? []
      : [sessionsLine(withCode ? invite.accesses : NO_CODE_TRIAL_SESSIONS), 'DE PRUEBA']

  const rightFont = fontOf(b.rightWeight, b.rightSize, MONTSERRAT)
  const rightWidth =
    rightLines.length === 0
      ? 0
      : Math.max(...rightLines.map((line) => measure(line, rightFont, b.rightLetterSpacingEm)))
  const startSize = withCode ? b.mainSize : b.mainSizeNoCode
  const mainRoom =
    rightLines.length === 0
      ? YEAR_LAYOUT.content.width
      : YEAR_LAYOUT.content.width - rightWidth - b.gap
  const mainSize = fitSize(
    (size) => measure(main, fontOf(b.mainWeight, size, MONTSERRAT), b.mainLetterSpacingEm),
    startSize,
    mainRoom,
    b.mainMinSize,
  )

  const { x: left, width } = YEAR_LAYOUT.content
  const rightEdge = left + width
  const labelHeight = b.labelSize * YEAR_LAYOUT.lineNormal
  const mainMargin = withCode ? b.mainMargin : b.mainMarginNoCode
  const leftHeight = labelHeight + mainMargin + mainSize
  const rightLineHeight = b.rightSize * b.rightLineHeight
  const rightHeight =
    rightLines.length === 0 ? 0 : rightLines.length * rightLineHeight + b.rightPadBottom
  const footHeight = b.footSize * YEAR_LAYOUT.lineNormal
  const ruleHeight = YEAR_LAYOUT.facts.ruleHeight
  const rowHeight = Math.max(leftHeight, rightHeight)

  // Primero se calculan los altos; recién después, desde dónde arranca la fila.
  let top: number
  let rowBottom: number
  if (surface === 'solid') {
    top = options.top ?? b.top
    rowBottom = top + b.padTop + rowHeight
  } else {
    rowBottom = (fadeBottom ?? 0) - footHeight - b.footMargin
    top = rowBottom - rowHeight - b.fadePadTop - ruleHeight
  }
  const bottom = rowBottom + b.footMargin + footHeight

  const leftTop = rowBottom - leftHeight
  const mainTop = leftTop + labelHeight + mainMargin
  const rightTop = rowBottom - rightHeight

  const elements: YearElement[] = [
    surface === 'solid'
      ? {
          kind: 'band',
          x: 0,
          y: top,
          width: YEAR_LAYOUT.canvas.width,
          height: YEAR_LAYOUT.canvas.height - top,
          color: YEAR_PALETTE.ink,
        }
      : {
          kind: 'rule',
          x: left,
          y: top,
          width,
          height: ruleHeight,
          color: YEAR_PALETTE.photoRule,
        },
    makeText(
      {
        role: 'bandLabel',
        text: label,
        x: left,
        y: baselineIn(leftTop, labelHeight, b.labelSize),
        weight: b.labelWeight,
        size: b.labelSize,
        family: MONTSERRAT,
        color: colors.label,
        letterSpacingEm: b.labelLetterSpacingEm,
      },
      measure,
    ),
    makeText(
      {
        role: 'bandMain',
        text: main,
        x: left,
        y: baselineIn(mainTop, mainSize, mainSize),
        weight: b.mainWeight,
        size: mainSize,
        family: MONTSERRAT,
        color: colors.main,
        letterSpacingEm: b.mainLetterSpacingEm,
      },
      measure,
    ),
  ]
  rightLines.forEach((line, index) => {
    elements.push(
      makeText(
        {
          role: 'bandRight',
          text: line,
          x: rightEdge,
          y: baselineIn(rightTop + index * rightLineHeight, rightLineHeight, b.rightSize),
          weight: b.rightWeight,
          size: b.rightSize,
          family: MONTSERRAT,
          color: colors.right,
          letterSpacingEm: b.rightLetterSpacingEm,
          align: 'right',
        },
        measure,
      ),
    )
  })
  elements.push(
    makeText(
      {
        role: 'bandFoot',
        text: foot,
        x: left,
        y: baselineIn(rowBottom + b.footMargin, footHeight, b.footSize),
        weight: b.footWeight,
        size: b.footSize,
        family: GEOLOGICA,
        color: colors.foot,
        letterSpacingEm: 0,
      },
      measure,
    ),
  )
  return { elements, top, bottom }
}

// ─── tarjeta completa ────────────────────────────────────────────────────────

/** Tamaño de la línea del tiempo o de la franja según su largo (216, 198 o 168). */
function lineStartSize(text: string): number {
  const l = YEAR_LAYOUT.line
  if (text.length <= 6) return l.sizeShort
  return text.length === 7 ? l.sizeSeven : l.sizeLong
}

/**
 * Ubica todos los elementos de una tarjeta de 1080 x 1920: relieve, logo, sobretítulo, título,
 * número (o línea), unidad, datos y franja del código. La bienvenida (`spec.welcome`, sin
 * `hero`) lleva título grande y un solo dato.
 */
export function layoutYearCard(
  spec: YearCardSpec,
  invite: PieceInvite,
  measure: Measure,
): YearCardLayout {
  const L = YEAR_LAYOUT
  const { x: left, width: columnWidth } = L.content
  const welcome = spec.welcome === true

  const elements: YearElement[] = [
    {
      kind: 'relief',
      src: L.relief.src,
      x: L.relief.x,
      y: 0,
      width: L.relief.width,
      clipHeight: L.relief.clipHeight,
      fadeFrom: L.relief.fadeFrom,
      filter: L.relief.filter,
    },
    {
      kind: 'logo',
      src: L.logo.src,
      x: left,
      y: L.content.y,
      width: L.logo.width,
      height: L.logo.height,
      color: YEAR_PALETTE.ink,
    },
  ]
  let cursor = L.content.y + L.logo.height

  const kicker = spec.kicker.trim()
  if (kicker !== '') {
    const k = L.kicker
    const top = cursor + k.marginTop
    const height = k.size * L.lineNormal
    elements.push(
      makeText(
        {
          role: 'kicker',
          text: kicker,
          x: left,
          y: baselineIn(top, height, k.size),
          weight: k.weight,
          size: k.size,
          family: MONTSERRAT,
          color: YEAR_PALETTE.accent,
          letterSpacingEm: k.letterSpacingEm,
        },
        measure,
      ),
    )
    cursor = top + height
  }

  const t = welcome ? L.welcomeTitle : L.title
  const titleTop = cursor + (kicker !== '' ? t.marginTop : L.titleMarginNoKicker)
  const titleFont = fontOf(t.weight, t.size, MONTSERRAT)
  const titleLineHeight = t.size * t.lineHeight
  // D-37: la tarjeta del porcentaje no dibuja título (el nombre es solo de la pantalla).
  const titleLines =
    spec.hideTitle === true
      ? []
      : wrapText(spec.title, columnWidth, measure, titleFont, t.letterSpacingEm)
  titleLines.forEach((line, index) => {
    elements.push(
      makeText(
        {
          role: 'title',
          text: line,
          x: left,
          y: baselineIn(titleTop + index * titleLineHeight, titleLineHeight, t.size),
          weight: t.weight,
          size: t.size,
          family: MONTSERRAT,
          color: YEAR_PALETTE.ink,
          letterSpacingEm: t.letterSpacingEm,
        },
        measure,
      ),
    )
  })
  if (titleLines.length > 0) cursor = titleTop + titleLines.length * titleLineHeight

  const cells = spec.list ?? []
  if (cells.length > 0 && !welcome) {
    const grid = layoutGrid(cells.slice(0, 4), cursor, measure)
    elements.push(...grid.elements)
    elements.push(...(layoutCodeBand(invite, measure)?.elements ?? []))
    return { background: YEAR_PALETTE.cream, elements, contentBottom: grid.bottom }
  }

  // El número grande se achica de a 6 px si, con el `lead` y la unidad en dos renglones, los datos
  // no terminan antes de la franja del código.
  let sizeCap = Number.POSITIVE_INFINITY
  let body = layoutHeroAndFacts(spec, welcome, cursor, sizeCap, measure)
  while (body.bottom > L.band.top && body.heroSize !== null && body.heroSize > L.number.minSize) {
    sizeCap = Math.max(L.number.minSize, body.heroSize - L.grid.step)
    body = layoutHeroAndFacts(spec, welcome, cursor, sizeCap, measure)
  }
  elements.push(...body.elements)
  elements.push(...(layoutCodeBand(invite, measure)?.elements ?? []))

  return { background: YEAR_PALETTE.cream, elements, contentBottom: body.bottom }
}

interface BodyResult {
  elements: YearElement[]
  bottom: number
  /** Tamaño del número grande; null si la tarjeta no lo tiene. */
  heroSize: number | null
}

/** La unidad del número grande: un renglón, o hasta dos si un renglón quedaría por debajo de 33 px. */
function layoutUnit(text: string, measure: Measure): { size: number; lines: string[] } {
  const u = YEAR_LAYOUT.unit
  const width = YEAR_LAYOUT.content.width
  const fontAt = (size: number): string => fontOf(u.weight, size, MONTSERRAT)
  const oneLine = (size: number): number => measure(text, fontAt(size), u.letterSpacingEm)
  const single = fitSize(oneLine, u.size, width, u.minSize)
  if (single >= u.wrapMinSize) return { size: single, lines: [text] }
  const wrapAt = (size: number): string[] =>
    wrapText(text, width, measure, fontAt(size), u.letterSpacingEm)
  const fits = (size: number): boolean => {
    const lines = wrapAt(size)
    return (
      lines.length <= u.maxLines &&
      lines.every((line) => measure(line, fontAt(size), u.letterSpacingEm) <= width)
    )
  }
  let size = u.size
  while (size > u.minSize && !fits(size)) size -= 1
  return { size, lines: wrapAt(size) }
}

/** Número grande (con su `lead` y su unidad) y datos chicos, a partir de `top`. */
function layoutHeroAndFacts(
  spec: YearCardSpec,
  welcome: boolean,
  top: number,
  sizeCap: number,
  measure: Measure,
): BodyResult {
  const L = YEAR_LAYOUT
  const { x: left, width: columnWidth } = L.content
  const elements: YearElement[] = []
  let cursor = top
  let heroSize: number | null = null

  const hero = spec.hero
  if (hero !== null && !welcome) {
    const n = L.number
    const u = L.unit
    const lead = hero.lead?.trim() ?? ''
    let leadBottom: number | null = null
    if (lead !== '') {
      const leadText = lead.toUpperCase()
      const leadSize = fitSize(
        (s) => measure(leadText, fontOf(u.weight, s, MONTSERRAT), u.letterSpacingEm),
        u.size,
        columnWidth,
        u.wrapMinSize,
      )
      const leadTop = cursor + n.marginTop
      const leadHeight = leadSize * L.lineNormal
      elements.push(
        makeText(
          {
            role: 'heroLead',
            text: leadText,
            x: left,
            y: baselineIn(leadTop, leadHeight, leadSize),
            weight: u.weight,
            size: leadSize,
            family: MONTSERRAT,
            color: YEAR_PALETTE.accent,
            letterSpacingEm: u.letterSpacingEm,
          },
          measure,
        ),
      )
      leadBottom = leadTop + leadHeight
      cursor = leadBottom
    }
    const isLine = hero.mode === 'line'
    const text = isLine ? hero.value.toUpperCase() : hero.value
    const letterSpacingEm = isLine ? L.line.letterSpacingEm : n.letterSpacingEm
    const hasStar = hero.aura === true && !isLine
    const startSize = isLine ? lineStartSize(text) : text.length >= 5 ? n.sizeFiveChars : n.size
    const starFont = (size: number): string => fontOf(n.weight, size * L.star.ratio, MONTSERRAT)
    const widthAt = (size: number): number => {
      const body = measure(text, fontOf(n.weight, size, MONTSERRAT), letterSpacingEm)
      if (!hasStar) return body
      const starSize = size * L.star.ratio
      return measure('✦', starFont(size), 0) + starSize * L.star.marginEm + body
    }
    const size = fitSize(widthAt, Math.min(startSize, sizeCap), columnWidth, n.minSize)
    heroSize = size
    // Con `lead`, el número queda a la separación de la unidad del renglón de arriba.
    const gapAbove = leadBottom !== null ? u.marginTop : isLine ? L.line.marginTop : n.marginTop
    const numberTop = cursor + gapAbove
    const height = size * n.lineHeight
    const baseline = baselineIn(numberTop, height, size)
    let numberX = left
    if (hasStar) {
      const starSize = size * L.star.ratio
      const star = makeText(
        {
          role: 'heroStar',
          text: '✦',
          x: left,
          y: baseline - L.star.raiseEm * starSize,
          weight: n.weight,
          size: starSize,
          family: MONTSERRAT,
          color: YEAR_PALETTE.aura,
          letterSpacingEm: 0,
        },
        measure,
      )
      elements.push(star)
      numberX = left + star.width + starSize * L.star.marginEm
    }
    elements.push(
      makeText(
        {
          role: 'hero',
          text,
          x: numberX,
          y: baseline,
          weight: n.weight,
          size,
          family: MONTSERRAT,
          color: YEAR_PALETTE.ink,
          letterSpacingEm,
        },
        measure,
      ),
    )
    cursor = numberTop + height

    const unit = layoutUnit(hero.unit.toUpperCase(), measure)
    const unitTop = cursor + u.marginTop
    const unitLineHeight = unit.size * L.lineNormal
    unit.lines.forEach((line, index) => {
      elements.push(
        makeText(
          {
            role: 'unit',
            text: line,
            x: left,
            y: baselineIn(unitTop + index * unitLineHeight, unitLineHeight, unit.size),
            weight: u.weight,
            size: unit.size,
            family: MONTSERRAT,
            color: YEAR_PALETTE.accent,
            letterSpacingEm: u.letterSpacingEm,
          },
          measure,
        ),
      )
    })
    cursor = unitTop + unit.lines.length * unitLineHeight
  }

  const facts = layoutFacts(spec.facts.slice(0, 4), welcome, cursor, measure)
  elements.push(...facts.elements)
  return { elements, bottom: facts.bottom, heroSize }
}

// ─── grilla de ejercicios (tarjeta 4) ────────────────────────────────────────

interface GridBuild {
  elements: YearElement[]
  bottom: number
  /** Cada etiqueta entra en `labelMaxLines` renglones y ninguna palabra se sale de la columna. */
  labelsFit: boolean
  /** Cada número entra en la media columna. */
  valuesFit: boolean
}

/** Celdas «+ DE / número / etiqueta» a partir de `top`, con el número a `size` y la etiqueta a `labelSize`. */
function buildGrid(
  cells: readonly YearListRow[],
  top: number,
  size: number,
  labelSize: number,
  measure: Measure,
): GridBuild {
  const g = YEAR_LAYOUT.grid
  const { x: left, width: columnWidth } = YEAR_LAYOUT.content
  const cellWidth = (columnWidth - g.columnGap * (g.columns - 1)) / g.columns
  const valueFont = fontOf(g.valueWeight, size, MONTSERRAT)
  const labelFont = fontOf(g.labelWeight, labelSize, MONTSERRAT)
  const prefixHeight = g.prefixSize * YEAR_LAYOUT.lineNormal
  const numberHeight = size * YEAR_LAYOUT.number.lineHeight
  const labelLineHeight = labelSize * g.labelLineHeight

  let labelsFit = true
  let valuesFit = true
  const elements: YearElement[] = []
  let cursor = top + g.marginTop
  for (let start = 0; start < cells.length; start += g.columns) {
    const row = cells.slice(start, start + g.columns)
    const wrapped = row.map((cell) =>
      wrapText(cell.label.toUpperCase(), cellWidth, measure, labelFont, g.labelLetterSpacingEm),
    )
    const rowLines = Math.max(...wrapped.map((lines) => lines.length))
    const numberTop = cursor + prefixHeight + g.prefixGap
    const labelTop = numberTop + numberHeight + g.labelGap
    row.forEach((cell, col) => {
      const x = left + col * (cellWidth + g.columnGap)
      const lines = wrapped[col] ?? []
      if (
        lines.length > g.labelMaxLines ||
        lines.some((line) => measure(line, labelFont, g.labelLetterSpacingEm) > cellWidth)
      ) {
        labelsFit = false
      }
      if (measure(cell.value, valueFont, YEAR_LAYOUT.number.letterSpacingEm) > cellWidth) {
        valuesFit = false
      }
      elements.push(
        makeText(
          {
            role: 'gridPrefix',
            text: cell.prefix.toUpperCase(),
            x,
            y: baselineIn(cursor, prefixHeight, g.prefixSize),
            weight: g.prefixWeight,
            size: g.prefixSize,
            family: MONTSERRAT,
            color: YEAR_PALETTE.accent,
            letterSpacingEm: g.prefixLetterSpacingEm,
          },
          measure,
        ),
        makeText(
          {
            role: 'gridValue',
            text: cell.value,
            x,
            y: baselineIn(numberTop, numberHeight, size),
            weight: g.valueWeight,
            size,
            family: MONTSERRAT,
            color: YEAR_PALETTE.ink,
            letterSpacingEm: YEAR_LAYOUT.number.letterSpacingEm,
          },
          measure,
        ),
      )
      lines.forEach((line, lineIndex) => {
        elements.push(
          makeText(
            {
              role: 'gridLabel',
              text: line,
              x,
              y: baselineIn(labelTop + lineIndex * labelLineHeight, labelLineHeight, labelSize),
              weight: g.labelWeight,
              size: labelSize,
              family: MONTSERRAT,
              color: YEAR_PALETTE.accent,
              letterSpacingEm: g.labelLetterSpacingEm,
            },
            measure,
          ),
        )
      })
    })
    cursor = labelTop + rowLines * labelLineHeight + g.rowGap
  }
  return { elements, bottom: cursor - g.rowGap, labelsFit, valuesFit }
}

/**
 * Tarjeta de ejercicios: de 1 a 4 celdas en dos columnas. Primero se achica la etiqueta si no entra
 * en su media columna; después el número (de a 6 px) si no entra o si el conjunto pisa la franja.
 */
function layoutGrid(
  cells: readonly YearListRow[],
  top: number,
  measure: Measure,
): { elements: YearElement[]; bottom: number } {
  const g = YEAR_LAYOUT.grid
  const count = Math.min(4, Math.max(1, cells.length)) as 1 | 2 | 3 | 4
  let size: number = g.startSize[count]
  let labelSize: number = g.labelSize
  let built = buildGrid(cells, top, size, labelSize, measure)
  while (!built.labelsFit && labelSize > g.labelMinSize) {
    labelSize -= 1
    built = buildGrid(cells, top, size, labelSize, measure)
  }
  const limit = YEAR_LAYOUT.band.top - g.bottomClearance
  while ((!built.valuesFit || built.bottom > limit) && size > g.minSize) {
    size = Math.max(g.minSize, size - g.step)
    built = buildGrid(cells, top, size, labelSize, measure)
  }
  return { elements: built.elements, bottom: built.bottom }
}
