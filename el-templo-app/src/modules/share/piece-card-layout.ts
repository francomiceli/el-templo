/**
 * Layout de las piezas nuevas de compartir (fase 225.1, plan 04): semana, mes e invitación, en el
 * formato de las tarjetas del resumen del año. Dos superficies: SIN foto (crema con relieve, D-01 y
 * D-02) y CON foto (la foto entera de fondo, D-05 a D-09). Las dos arman el bloque de datos con las
 * mismas funciones de medir y de ubicar: cambia el juego de medidas y el de colores, no el armado.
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
 *
 * Fase 226 (plan 13): la pieza de una hazaña (`layoutAchievementCard`). Su contrato es la S3 del
 * sketch 059, dibujada a 360 x 640 y escalada por 3 (cada medida de `PIECE_CARD.achievement` dice
 * de qué regla sale). La moneda, el halo y el fondo de la contramarca son elementos `svg` SIN texto:
 * un SVG usado como imagen en el lienzo no usa las fuentes de la página, así que el número de la
 * contramarca se escribe aparte con `fillText` (roles `coinMark`).
 *
 * Fase 232 (D-08): la hazaña también acepta foto o video. Sin foto es la de siempre (moneda grande y
 * centrada sobre el relieve); con foto la moneda se achica, va abajo a la derecha, sin halo, y los
 * datos bajan hasta la franja con los colores de foto.
 */
import type { Measure } from './text-wrap'
import { coinSvg, contramarkSvg, haloSvg } from './achievement-coin'
import type { AchievementCard, PeriodCard, PieceCard, PieceCell, PlainCard } from './piece-copy'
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
  CodeBand,
  TextInput,
  YearBandElement,
  YearElement,
  YearLogoElement,
  YearReliefElement,
  YearRuleElement,
  YearTextElement,
} from './year-layout'

// ─── relieves (D-02) ─────────────────────────────────────────────────────────

export type PieceRelief = 'anillas' | 'barra' | 'templo'

export const PIECE_RELIEF_IDS: readonly PieceRelief[] = ['anillas', 'barra', 'templo']
export const DEFAULT_PIECE_RELIEF: PieceRelief = 'anillas'

/** `RELIEVES` del sketch: el filtro de la barra, más claro que el de las anillas. */
const BAR_FILTER = 'grayscale(.55) sepia(.3) brightness(1.5) contrast(.82)'
/** El templo es una foto a color: gris completo y sepia. */
const TEMPLE_FILTER = 'grayscale(1) sepia(.62) brightness(1.24) contrast(.9)'

/**
 * Las tres imágenes de relieve. `width` es el ancho ya escalado (`size` del sketch por 1080: 170%
 * y 150%); `posX` y `posY` son la posición de fondo del sketch (`pos`), como fracción.
 */
export const PIECE_RELIEFS: Record<
  PieceRelief,
  {
    label: string
    /** Nombre corto, para «Anillas · deslizá para cambiar» (fase 232). */
    short: string
    src: string
    width: number
    posX: number
    posY: number
    filter: string
  }
> = {
  anillas: {
    label: 'Las anillas',
    short: 'Anillas',
    src: YEAR_LAYOUT.relief.src,
    width: YEAR_LAYOUT.relief.width,
    posX: 0.04,
    posY: 0,
    filter: YEAR_LAYOUT.relief.filter,
  },
  barra: {
    label: 'La barra',
    short: 'Barra',
    src: '/bar-train2.webp',
    width: 1620,
    posX: 0.5,
    posY: 0.04,
    filter: BAR_FILTER,
  },
  // Franco, 2026-12-12: en lugar de «El atleta», un templo de los que ya tiene la app. Es una foto
  // con cielo: va en gris completo y sepia para que se lea como los otros dos relieves.
  templo: {
    label: 'El templo',
    short: 'Templo',
    src: '/temple3.webp',
    width: 1300,
    posX: 0.5,
    posY: 0.1,
    filter: TEMPLE_FILTER,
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
    /**
     * Tira de días de «Mi semana» (2026-12-18): L M M J V S D en siete columnas iguales del ancho de
     * la columna, entre el dato grande y la línea fina. El día con sesión va con la letra llena y
     * una marca debajo; los demás, atenuados (`dimAlpha` sobre el color de la tinta).
     */
    strip: {
      letters: ['L', 'M', 'M', 'J', 'V', 'S', 'D'],
      weight: 800,
      size: 39,
      lineHeight: 1.2,
      letterSpacingEm: 0.08,
      marginTop: 42,
      markGap: 9,
      markWidth: 33,
      markHeight: 6,
      dimAlpha: 0.38,
    },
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
    /**
     * D-06 (fase 232): la franja de semana, mes e invitación empieza más abajo que la del año. Las
     * tarjetas del año y la hazaña sin foto siguen con `YEAR_LAYOUT.band.top`.
     */
    bandTop: 1488,
    /** El logo de las tarjetas del año (330 x 75): el mismo sin foto. */
    logoWidth: YEAR_LAYOUT.logo.width,
    logoHeight: YEAR_LAYOUT.logo.height,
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
  /** Pieza de una hazaña (sketch 059, S3, por 3). Cada medida lleva la regla de la que sale. */
  achievement: {
    /** `.card .top`: alto 300. El relieve llega hasta ahí y se funde desde el 55% (`mask`). */
    reliefBottom: 900,
    reliefFadeFrom: 0.55,
    /** `.card .halo`: 250 x 250 con el centro en top 168. Color de la crema de la pieza. */
    halo: { size: 750, centerY: 504, color: YEAR_PALETTE.cream },
    /** `.card .medal`: top 92 y la moneda de 150 px, centrada. */
    coin: { size: 450, top: 276 },
    /**
     * `.coin .cm` con la moneda de 150 px: fuente `round(150 x .2)` = 30, corrimiento `round(150 x
     * .14)` = 21 a la derecha y `round(30 x .35)` = 11 abajo; relleno .2em .32em .18em; el «año»
     * va en un `small` de .78em con margen izquierdo .12em; el número a -.01em.
     */
    mark: {
      fontSize: 90,
      shift: 63,
      bottom: 33,
      padTop: 0.2,
      padBottom: 0.18,
      padSide: 0.32,
      weight: 900,
      letterSpacingEm: -0.01,
      color: '#fbecc6',
      unit: { ratio: 0.78, weight: 800, letterSpacingEm: 0, gapEm: 0.12 },
    },
    /** `.card .cab` (top 288, gap 12, alineado abajo) con el logo de 104 x 23 y `.tit` con relleno inferior 2. */
    cab: { top: 864, logoWidth: 312, logoHeight: 69, gap: 36, titlePadBottom: 6 },
    /**
     * `.card .hero` (top 322, gap 12) con `.v` de 84 px / .8 a -.03em y su `sup` de .42em (arriba,
     * corrido .1em, margen izquierdo .02em); la unidad `.e` sube 1 px (3).
     */
    hero: {
      top: 966,
      weight: 900,
      size: 252,
      lineHeight: 0.8,
      letterSpacingEm: -0.03,
      supRatio: 0.42,
      supDropEm: 0.1,
      supMarginEm: 0.02,
      gap: 36,
      unitBottomInset: 3,
    },
    /** `.card .rule`: top 404, alto 1,5, de 24 a 24 px de los bordes. */
    rule: { y: 1212, height: 4.5, color: '#d1b48e' },
    /** `.card .foot`: top 414, 8,5 px / 1,25 a .18em, gap 10. `minSize` si no entran los dos textos. */
    foot: {
      top: 1242,
      weight: 800,
      size: 25.5,
      minSize: 18,
      lineHeight: 1.25,
      letterSpacingEm: 0.18,
      gap: 30,
    },
    /**
     * Con foto o video (D-08, sketch 071): la moneda de `coinSize`, sin halo, y la contramarca a la
     * misma escala (`coinSize / coin.size`). `unitGap` es el aire entre el pie de la contramarca y el
     * primer renglón de la unidad; `heroClearance`, el que separa al número grande de la medalla. Las
     * demás distancias del bloque salen de las de arriba.
     */
    photo: { coinSize: 270, unitGap: 21, heroClearance: 24 },
  },
  /**
   * Superficie con foto (sketch 058, reglas `.pf`, por 3). El bloque de semana y mes lee los mismos
   * nombres que `plain` (`BlockMetrics`) y la invitación los de `invite` (`PlainMetrics`).
   */
  photo: {
    /**
     * D-08: distancia del pie del código al borde de abajo de la pieza. Si en el teléfono la barra
     * de Instagram tapa el código, se sube este número y nada más: la franja y los datos se mueven
     * juntos.
     */
    codeBottomGap: 170,
    /** Aire entre el borde de abajo de los datos y la línea fina de la franja. */
    dataGap: 36,
    /** `.pf .lk`: 88 x 20. */
    logoWidth: 264,
    logoHeight: 60,
    /** `.pf .hero` margen 12 y `.pf .hero .v` de 60 px. */
    heroMarginTop: 36,
    heroSize: 180,
    /** `.pf .st`: margen 10 y relleno 8. */
    ruleMarginTop: 30,
    rulePadTop: 24,
    /** La invitación: `.pf .kick`, `.pf .num` y `.pf .uni`. */
    invite: {
      /** `.pf .lk` margen inferior 10 y `.pf .kick` de 9,5 px. */
      kickerSize: 28.5,
      kickerMarginTop: 30,
      /** `.pf .kick` margen inferior 9 y `.pf .num` de 58 px. */
      numberSize: 174,
      numberMarginTop: 27,
      /** `.pf .numrow` gap 10, `.pf .uni` de 11,5 px, interlineado 1,3 y margen inferior 1. */
      unitSize: 34.5,
      unitGap: 30,
      unitLineHeight: 1.3,
      unitBottomInset: 3,
    },
    /** `.pf.t1 .velo`, más bajo y más suave (D-07, fase 232): llega a su alfa y sigue hasta abajo. */
    veil: {
      /** Negro cálido: 24, 16, 10. */
      color: '#18100a',
      alpha: 0.5,
      /** Dónde arranca (alfa 0) y dónde llega a su alfa, en px sobre el borde de abajo de los datos. */
      startAbove: 500,
      fullAbove: 250,
    },
    /**
     * Oscurecido extra detrás del título (UAT 5): el durazno de «MI SEMANA», «MI MES» y «TE INVITO A
     * EL TEMPLO» se leía a ~3:1 sobre una foto muy clara. Es una franja del color del velo, a todo
     * el ancho, con alfa `alpha` desde `holdAbove` px sobre el logo hasta `holdBelow` px bajo la
     * línea del título, y bordes suaves de `fadeAbove` y `fadeBelow` px. `alpha` es la intensidad:
     * un solo número.
     */
    titleScrim: {
      alpha: 0.42,
      holdAbove: 12,
      holdBelow: 12,
      fadeAbove: 120,
      fadeBelow: 200,
    },
    /**
     * `.pf .fade`: pegado al borde de abajo. Arranca `reach` px sobre la línea fina de la franja y
     * las paradas van en px desde su inicio. `opacity` multiplica todas las opacidades (D-07).
     */
    fade: {
      reach: 200,
      opacity: 0.82,
      stops: [
        { at: 0, alpha: 0 },
        { at: 190, alpha: 0.55 },
        { at: 322, alpha: 0.93 },
      ],
      /** Desde acá es el oscuro del año, parejo, hasta el borde de abajo. */
      solidAt: 425,
    },
  },
  /**
   * Sticker suelto (fase 232, D-05): PNG transparente recortado a los datos, sobre una placa
   * redondeada con `pad` px de aire alrededor. `color` al `alpha` deja ver la foto de la historia.
   */
  sticker: { pad: 60, radius: 60, color: '#2e2925', alpha: 0.82 },
} as const

/** Juego de medidas del bloque: lo que cambia entre una superficie y otra (plan 04b). */
export interface BlockMetrics {
  logoWidth: number
  logoHeight: number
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

/** Medidas de la invitación: lo que cambia entre una superficie y otra (el logo viene de `BlockMetrics`). */
export interface PlainMetrics {
  kickerSize: number
  kickerMarginTop: number
  kickerLineHeight: number
  numberSize: number
  numberMarginTop: number
  unitSize: number
  unitLineHeight: number
  /** Debajo del número (sin foto) o a su derecha, alineada abajo con él (con foto, D-20). */
  unitPlacement:
    | { kind: 'below'; marginTop: number }
    | { kind: 'beside'; gap: number; bottomInset: number }
}

/** Sin foto: todo sale de las tarjetas del año, con el interlineado de la regla `.card .kick`. */
const SOLID_PLAIN: PlainMetrics = {
  kickerSize: YEAR_LAYOUT.kicker.size,
  kickerMarginTop: YEAR_LAYOUT.kicker.marginTop,
  kickerLineHeight: PIECE_CARD.plain.inviteLineHeight,
  numberSize: YEAR_LAYOUT.number.size,
  numberMarginTop: YEAR_LAYOUT.number.marginTop,
  unitSize: YEAR_LAYOUT.unit.size,
  unitLineHeight: PIECE_CARD.plain.inviteLineHeight,
  unitPlacement: { kind: 'below', marginTop: YEAR_LAYOUT.unit.marginTop },
}

/** Con foto: sobretítulo de 28,5, número de 174 y la unidad a su derecha. */
const PHOTO_PLAIN: PlainMetrics = {
  kickerSize: PIECE_CARD.photo.invite.kickerSize,
  kickerMarginTop: PIECE_CARD.photo.invite.kickerMarginTop,
  kickerLineHeight: PIECE_CARD.plain.inviteLineHeight,
  numberSize: PIECE_CARD.photo.invite.numberSize,
  numberMarginTop: PIECE_CARD.photo.invite.numberMarginTop,
  unitSize: PIECE_CARD.photo.invite.unitSize,
  unitLineHeight: PIECE_CARD.photo.invite.unitLineHeight,
  unitPlacement: {
    kind: 'beside',
    gap: PIECE_CARD.photo.invite.unitGap,
    bottomInset: PIECE_CARD.photo.invite.unitBottomInset,
  },
}

/** Sin foto (D-01): tinta sobre crema, rótulos terracota, línea fina tostada. */
const SOLID_STYLE: BlockStyle = {
  ink: YEAR_PALETTE.ink,
  accent: YEAR_PALETTE.accent,
  rule: YEAR_PALETTE.tan,
  logo: YEAR_PALETTE.ink,
  shadow: false,
}

/** Con foto (D-06): números en crema, rótulos en durazno, línea fina clara y sombra en todo. */
const PHOTO_STYLE: BlockStyle = {
  ink: YEAR_PALETTE.photoCream,
  accent: YEAR_PALETTE.peach,
  rule: YEAR_PALETTE.photoRule,
  logo: YEAR_PALETTE.photoCream,
  shadow: true,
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

/** Un dibujo SVG sin texto (la moneda, el halo, la contramarca de la hazaña) dentro de su caja. */
export interface PieceSvgElement {
  kind: 'svg'
  svg: string
  x: number
  y: number
  width: number
  height: number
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
  | PieceSvgElement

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

function logoOf(
  x: number,
  y: number,
  size: { logoWidth: number; logoHeight: number },
  style: BlockStyle,
): PieceLogoElement {
  return {
    kind: 'logo',
    src: YEAR_LAYOUT.logo.src,
    x,
    y,
    width: size.logoWidth,
    height: size.logoHeight,
    color: style.logo,
    shadow: style.shadow,
  }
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
  /** Alto de la tira de días con su aire de arriba; 0 si no hay tira. */
  stripHeight: number
  cells: CellsMeasure | null
  height: number
}

/** Alto de la tira de días (letras y marca), sin el aire de arriba. */
function stripBodyHeight(): number {
  const s = PIECE_CARD.block.strip
  return s.size * s.lineHeight + s.markGap + s.markHeight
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
  const stripHeight =
    card.weekDays === null ? 0 : PIECE_CARD.block.strip.marginTop + stripBodyHeight()
  const height =
    metrics.logoHeight +
    metrics.heroMarginTop +
    heroHeight +
    stripHeight +
    (cells === null ? 0 : metrics.ruleMarginTop + rule + metrics.rulePadTop + cells.height)
  return { numberSize, heroHeight, stripHeight, cells, height }
}

/**
 * Ubica la tira de días con su borde de arriba en `top`: siete columnas iguales del ancho de la
 * columna, cada letra centrada en la suya. Con sesión, la letra va llena y lleva una marca debajo;
 * sin sesión, la letra va atenuada y sin marca.
 */
function placeStrip(
  days: readonly boolean[],
  top: number,
  style: BlockStyle,
  m: Measure,
): PieceElement[] {
  const s = PIECE_CARD.block.strip
  const { x: left, width } = YEAR_LAYOUT.content
  const pitch = width / s.letters.length
  const letterHeight = s.size * s.lineHeight
  const elements: PieceElement[] = []
  s.letters.forEach((letter, index) => {
    const marked = days[index] === true
    const centre = left + pitch * (index + 0.5)
    const letterWidth = m(letter, fontOf(s.weight, s.size, MONTSERRAT), s.letterSpacingEm)
    elements.push(
      textOf(
        {
          role: 'weekDay',
          text: letter,
          x: centre - letterWidth / 2,
          y: baselineIn(top, letterHeight, s.size),
          weight: s.weight,
          size: s.size,
          family: MONTSERRAT,
          color: marked ? style.ink : withAlpha(style.ink, s.dimAlpha),
          letterSpacingEm: s.letterSpacingEm,
        },
        m,
        style.shadow,
      ),
    )
    if (marked) {
      elements.push({
        kind: 'rule',
        x: centre - s.markWidth / 2,
        y: top + letterHeight + s.markGap,
        width: s.markWidth,
        height: s.markHeight,
        color: style.accent,
      })
    }
  })
  return elements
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
  const { number } = YEAR_LAYOUT
  const t = PIECE_CARD.block.title
  const u = PIECE_CARD.block.unit
  const elements: PieceElement[] = [logoOf(left, top, metrics, style)]

  // Fila de arriba: el renglón del título comparte el borde inferior del logo.
  const titleHeight = t.size * t.lineHeight
  elements.push(
    textOf(
      {
        role: 'title',
        text: card.title,
        x: left + metrics.logoWidth + t.gap,
        y: baselineIn(top + metrics.logoHeight - titleHeight, titleHeight, t.size),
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
  const heroTop = top + metrics.logoHeight + metrics.heroMarginTop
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

  // Tira de días (solo la semana): se ve aunque no haya celdas de ejercicios.
  let blockBottom = heroBottom
  if (card.weekDays !== null) {
    const stripTop = heroBottom + PIECE_CARD.block.strip.marginTop
    elements.push(...placeStrip(card.weekDays, stripTop, style, m))
    blockBottom = stripTop + stripBodyHeight()
  }

  const cells = measured.cells
  if (cells === null) return elements

  // Línea fina y fila de ejercicios (D-12). Sin celdas no hay ni la una ni la otra (D-13).
  const ruleTop = blockBottom + metrics.ruleMarginTop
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
function measurePlain(
  card: PlainCard,
  metrics: PlainMetrics,
  logoHeight: number,
  m: Measure,
): PlainMeasure {
  const { kicker, number, unit, content } = YEAR_LAYOUT
  const kickerSize = fitSize(
    (size) => m(card.kicker, fontOf(kicker.weight, size, MONTSERRAT), kicker.letterSpacingEm),
    metrics.kickerSize,
    content.width,
    unit.minSize,
  )
  const numberSize = fitSize(
    (size) => m(card.hero.value, fontOf(number.weight, size, MONTSERRAT), number.letterSpacingEm),
    metrics.numberSize,
    content.width,
    number.minSize,
  )
  const placement = metrics.unitPlacement
  // Debajo del número la unidad tiene todo el ancho. A su derecha, el que le deja el número.
  const unitRoom =
    placement.kind === 'below'
      ? content.width
      : content.width -
        m(card.hero.value, fontOf(number.weight, numberSize, MONTSERRAT), number.letterSpacingEm) -
        placement.gap
  const unitSize = fitSize(
    (size) =>
      Math.max(
        0,
        ...card.hero.unitLines.map((line) =>
          m(line, fontOf(unit.weight, size, MONTSERRAT), unit.letterSpacingEm),
        ),
      ),
    metrics.unitSize,
    unitRoom,
    unit.minSize,
  )
  const unitBelow =
    placement.kind === 'below' && card.hero.unitLines.length > 0
      ? placement.marginTop + card.hero.unitLines.length * unitSize * metrics.unitLineHeight
      : 0
  const height =
    logoHeight +
    metrics.kickerMarginTop +
    kickerSize * metrics.kickerLineHeight +
    metrics.numberMarginTop +
    numberSize * number.lineHeight +
    unitBelow
  return { kickerSize, numberSize, unitSize, height }
}

function placePlain(
  card: PlainCard,
  measured: PlainMeasure,
  top: number,
  metrics: PlainMetrics,
  logoSize: { logoWidth: number; logoHeight: number },
  style: BlockStyle,
  m: Measure,
): PieceElement[] {
  const { kicker, number, unit, content } = YEAR_LAYOUT
  const left = content.x
  const elements: PieceElement[] = [logoOf(left, top, logoSize, style)]

  const kickerTop = top + logoSize.logoHeight + metrics.kickerMarginTop
  const kickerHeight = measured.kickerSize * metrics.kickerLineHeight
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

  const numberTop = kickerTop + kickerHeight + metrics.numberMarginTop
  const numberHeight = measured.numberSize * number.lineHeight
  const numberEl = textOf(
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
  )
  elements.push(numberEl)

  // La unidad: debajo del número, o a su derecha con el último renglón alineado abajo con él.
  const unitHeight = measured.unitSize * metrics.unitLineHeight
  const placement = metrics.unitPlacement
  const unitX = placement.kind === 'below' ? left : left + numberEl.width + placement.gap
  const unitTop =
    placement.kind === 'below'
      ? numberTop + numberHeight + placement.marginTop
      : numberTop + numberHeight - placement.bottomInset - card.hero.unitLines.length * unitHeight
  card.hero.unitLines.forEach((line, index) => {
    elements.push(
      textOf(
        {
          role: 'unit',
          text: line,
          x: unitX,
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

/** Mide y ubica el bloque de datos de la pieza, con su borde de abajo en `anchor`. */
function layoutBlock(
  card: PeriodCard | PlainCard,
  anchor: number,
  metrics: BlockMetrics,
  plain: PlainMetrics,
  style: BlockStyle,
  measure: Measure,
): { top: number; block: PieceElement[] } {
  if (card.kind === 'period') {
    const measured = measurePeriod(card, metrics, measure)
    const top = anchor - measured.height
    return { top, block: placePeriod(card, measured, top, metrics, style, measure) }
  }
  const measured = measurePlain(card, plain, metrics.logoHeight, measure)
  const top = anchor - measured.height
  return { top, block: placePlain(card, measured, top, plain, metrics, style, measure) }
}

/** `#rrggbb` con un alfa, como `rgba(r, g, b, alfa)`. */
function withAlpha(hex: string, alpha: number): string {
  const value = Number.parseInt(hex.slice(1), 16)
  return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${alpha})`
}

/**
 * Invitación de referencia para ubicar los datos cuando no hay código ni cuenta: la franja de una
 * pieza con código normal, sin beneficio, que es donde estarían si la hubiera.
 */
const REFERENCE_INVITE: PieceInvite = {
  code: 'FRAN-7K2Q',
  handle: null,
  accesses: null,
  compact: true,
}

/**
 * Velo (D-06): oscurece la foto detrás de los datos. Arranca transparente `startAbove` px sobre el
 * borde de abajo de los datos, llega a su alfa `fullAbove` px sobre él y sigue igual hasta el borde
 * de abajo de la pieza (el fundido va encima).
 */
function veilElement(dataBottom: number): PieceGradientElement {
  const { veil } = PIECE_CARD.photo
  const top = dataBottom - veil.startAbove
  const height = YEAR_LAYOUT.canvas.height - top
  return {
    kind: 'gradient',
    x: 0,
    y: top,
    width: YEAR_LAYOUT.canvas.width,
    height,
    stops: [
      { offset: 0, color: withAlpha(veil.color, 0) },
      {
        offset: (veil.startAbove - veil.fullAbove) / height,
        color: withAlpha(veil.color, veil.alpha),
      },
      { offset: 1, color: withAlpha(veil.color, veil.alpha) },
    ],
  }
}

/**
 * Fundido al oscuro (D-07): desde `reach` px sobre la línea fina de la franja hasta el borde de
 * abajo. Sus paradas van en px desde su inicio; desde `solidAt` es el oscuro del año. Ninguna parada
 * es opaca: todas van multiplicadas por `opacity`, para que la foto se siga viendo.
 */
function fadeElement(bandTop: number): PieceGradientElement {
  const { fade } = PIECE_CARD.photo
  const top = bandTop - fade.reach
  const height = YEAR_LAYOUT.canvas.height - top
  return {
    kind: 'gradient',
    x: 0,
    y: top,
    width: YEAR_LAYOUT.canvas.width,
    height,
    stops: [
      ...fade.stops.map((stop) => ({
        offset: stop.at / height,
        color: withAlpha(YEAR_PALETTE.dark, stop.alpha * fade.opacity),
      })),
      { offset: fade.solidAt / height, color: withAlpha(YEAR_PALETTE.dark, fade.opacity) },
      { offset: 1, color: withAlpha(YEAR_PALETTE.dark, fade.opacity) },
    ],
  }
}

/** Subida suave (smoothstep) de 0 a 1: 5 paradas por borde alcanzan para que no se vea el escalón. */
const EASE_STEPS = [0, 0.25, 0.5, 0.75, 1] as const
const smooth = (t: number): number => t * t * (3 - 2 * t)

/**
 * Oscurecido detrás del título (UAT 5): una franja a todo el ancho del color del velo que cubre el
 * logo y la línea del título (`title` o `kicker`), con los bordes fundidos para que no se note como
 * un rectángulo. Va encima de la foto y del velo y debajo de los textos.
 */
function titleScrimElement(block: readonly PieceElement[]): PieceGradientElement | null {
  const { titleScrim: scrim, veil } = PIECE_CARD.photo
  const logo = block.find((e): e is PieceLogoElement => e.kind === 'logo')
  const titleLine = block.find(
    (e): e is PieceTextElement => e.kind === 'text' && (e.role === 'title' || e.role === 'kicker'),
  )
  if (logo === undefined || titleLine === undefined) return null
  // Los renglones son de mayúsculas: la línea base es el borde de abajo de las letras.
  const holdTop = logo.y - scrim.holdAbove
  const holdBottom = titleLine.y + scrim.holdBelow
  const top = holdTop - scrim.fadeAbove
  const height = holdBottom + scrim.fadeBelow - top
  const stops = [
    ...EASE_STEPS.map((t) => ({
      offset: (t * scrim.fadeAbove) / height,
      alpha: scrim.alpha * smooth(t),
    })),
    ...EASE_STEPS.map((t) => ({
      offset: (height - scrim.fadeBelow + t * scrim.fadeBelow) / height,
      alpha: scrim.alpha * (1 - smooth(t)),
    })),
  ]
  return {
    kind: 'gradient',
    x: 0,
    y: top,
    width: YEAR_LAYOUT.canvas.width,
    height,
    stops: stops.map((s) => ({ offset: s.offset, color: withAlpha(veil.color, s.alpha) })),
  }
}

/**
 * La franja sobre el fundido, con su pie a `codeBottomGap` del borde de abajo, y el borde de abajo
 * de los datos (`anchor`). Sin código ni cuenta no hay franja (`band` null) y los datos quedan donde
 * estarían con una.
 */
function photoBandOf(
  invite: PieceInvite,
  measure: Measure,
  codeBottomGap: number,
): { band: CodeBand | null; anchor: number } {
  const bottom = YEAR_LAYOUT.canvas.height - codeBottomGap
  const band = layoutCodeBand(invite, measure, { surface: 'fade', bottom })
  const bandTop =
    band?.top ??
    layoutCodeBand(REFERENCE_INVITE, measure, { surface: 'fade', bottom })?.top ??
    bottom
  return { band, anchor: bandTop - PIECE_CARD.photo.dataGap }
}

/**
 * Orden de dibujo sobre la foto: la foto sin teñir, el velo, el fundido, el oscurecido del título,
 * `extras` (la moneda de la hazaña), el bloque de datos y la franja del código.
 */
function photoLayoutOf(
  anchor: number,
  band: CodeBand | null,
  extras: readonly PieceElement[],
  block: readonly PieceElement[],
  dataTop: number,
): PieceCardLayout {
  const photo: PiecePhotoElement = { kind: 'photo', x: 0, y: 0, width: 1080, height: 1920 }
  const scrim = titleScrimElement(block)
  return {
    background: YEAR_PALETTE.dark,
    elements: [
      photo,
      veilElement(anchor),
      ...(band === null ? [] : [fadeElement(band.top)]),
      ...(scrim === null ? [] : [scrim]),
      ...extras,
      ...block,
      ...(band?.elements ?? []).map((element) => shaded(element, false)),
    ],
    dataTop,
    dataBottom: anchor,
    band: band === null ? null : { top: band.top, bottom: band.bottom },
  }
}

/**
 * Pieza CON foto: la foto de fondo sin teñir, el velo, el fundido, el oscurecido del título, el
 * bloque de datos en crema con sombra y la franja del código sobre el fundido. Todo se ubica hacia arriba desde `codeBottomGap`
 * (D-08): un solo valor mueve la franja, el fundido, el velo y los datos.
 */
function layoutPhotoCard(
  card: PeriodCard | PlainCard,
  invite: PieceInvite,
  measure: Measure,
  codeBottomGap: number,
): PieceCardLayout {
  const { band, anchor } = photoBandOf(invite, measure, codeBottomGap)
  const { top, block } = layoutBlock(
    card,
    anchor,
    PIECE_CARD.photo,
    PHOTO_PLAIN,
    PHOTO_STYLE,
    measure,
  )
  return photoLayoutOf(anchor, band, [], block, top)
}

// ─── pieza de una hazaña (fase 226) ──────────────────────────────────────────

/** Tamaño del «º» del puesto: .42 del número. */
const supSizeOf = (numberSize: number): number => numberSize * PIECE_CARD.achievement.hero.supRatio

/** El «º» comparte el espaciado absoluto del número (en CSS el `letter-spacing` heredado es en px). */
const supSpacingEm = (): number =>
  PIECE_CARD.achievement.hero.letterSpacingEm / PIECE_CARD.achievement.hero.supRatio

/** Tamaño de la «unidad» chica de la contramarca («años»), según el de la letra grande. */
const markUnitSize = (fontSize: number): number => fontSize * PIECE_CARD.achievement.mark.unit.ratio

/** Cuánto se achica la contramarca: lo mismo que la moneda respecto de la de sin foto. */
const coinScaleOf = (coinSize: number): number => coinSize / PIECE_CARD.achievement.coin.size

/** Colores sin foto: los de la pieza crema, con la línea fina de la hazaña. */
const SOLID_ACHIEVEMENT_STYLE: BlockStyle = {
  ...SOLID_STYLE,
  rule: PIECE_CARD.achievement.rule.color,
}

interface AchievementMeasure {
  numberSize: number
  /** Ancho del número más el «º» (si hay), que es lo que ocupa `.v` en el sketch. */
  heroWidth: number
  unitWidth: number
  footSize: number
}

/**
 * Mide la pieza de hazaña: lo que se achica (el número y el pie), sin ubicar nada. `heroRoom` es el
 * ancho máximo del número con su «º» cuando tiene algo a la derecha (la moneda, con foto).
 */
function measureAchievement(
  card: AchievementCard,
  m: Measure,
  heroRoom: number = YEAR_LAYOUT.content.width,
): AchievementMeasure {
  const a = PIECE_CARD.achievement
  const { number } = YEAR_LAYOUT
  const unitFont = fontOf(PIECE_CARD.block.unit.weight, PIECE_CARD.block.unit.size, MONTSERRAT)
  const unitWidth = Math.max(
    0,
    ...card.hero.unitLines.map((line) => m(line, unitFont, PIECE_CARD.block.unit.letterSpacingEm)),
  )
  const heroWidthAt = (size: number): number => {
    const value = m(
      card.hero.value,
      fontOf(a.hero.weight, size, MONTSERRAT),
      a.hero.letterSpacingEm,
    )
    if (card.hero.sup === '') return value
    const supSize = supSizeOf(size)
    return (
      value +
      a.hero.supMarginEm * supSize +
      m(card.hero.sup, fontOf(a.hero.weight, supSize, MONTSERRAT), supSpacingEm())
    )
  }
  const unitGap = card.hero.unitLines.length > 0 ? a.hero.gap + unitWidth : 0
  const columnSize = fitSize(
    (size) => heroWidthAt(size) + unitGap,
    a.hero.size,
    YEAR_LAYOUT.content.width,
    number.minSize,
  )
  const numberSize = fitSize(heroWidthAt, columnSize, heroRoom, number.minSize)
  const footWidthAt = (size: number): number => {
    const font = fontOf(a.foot.weight, size, MONTSERRAT)
    const name = m(card.foot.name, font, a.foot.letterSpacingEm)
    if (card.foot.period === null) return name
    return name + a.foot.gap + m(card.foot.period, font, a.foot.letterSpacingEm)
  }
  const footSize = fitSize(footWidthAt, a.foot.size, YEAR_LAYOUT.content.width, a.foot.minSize)
  return { numberSize, heroWidth: heroWidthAt(numberSize), unitWidth, footSize }
}

interface MarkMeasure {
  fontSize: number
  value: YearTextElement
  unit: YearTextElement | null
  /** Desde el comienzo del número hasta el de la unidad chica. */
  unitOffset: number
  /** La caja del fondo, en enteros. */
  width: number
  height: number
}

/**
 * Mide la contramarca a una escala. El tamaño de la letra vive en `font` además de en `size`, así
 * que se arman los textos con la letra ya escalada (no se escala la caja).
 */
function measureMark(
  mark: NonNullable<AchievementCard['mark']>,
  scale: number,
  m: Measure,
): MarkMeasure {
  const k = PIECE_CARD.achievement.mark
  const fs = k.fontSize * scale
  const valueFont = fontOf(k.weight, fs, MONTSERRAT)
  const textOfMark = (text: string, weight: number, size: number, spacing: number) =>
    makeText(
      {
        role: 'coinMark',
        text,
        x: 0,
        y: 0,
        weight,
        size,
        family: MONTSERRAT,
        color: k.color,
        letterSpacingEm: spacing,
      },
      m,
    )
  const value = textOfMark(mark.value, k.weight, fs, k.letterSpacingEm)
  const unitSize = markUnitSize(fs)
  const hasUnit = mark.unit !== ''
  // En el sketch hay un espacio (de la letra grande) y después el margen de la chica.
  const unitOffset = hasUnit ? m(' ', valueFont, k.letterSpacingEm) + k.unit.gapEm * unitSize : 0
  const unit = hasUnit
    ? textOfMark(mark.unit, k.unit.weight, unitSize, k.unit.letterSpacingEm)
    : null
  const inner = value.width + unitOffset + (unit?.width ?? 0)
  // El svg pide enteros: la caja se redondea y el texto se ubica adentro.
  const width = Math.round(inner + 2 * k.padSide * fs)
  const height = Math.round(fs * (1 + k.padTop + k.padBottom))
  return { fontSize: fs, value, unit, unitOffset, width, height }
}

/** Dónde va la moneda, de qué tamaño y si lleva el halo. */
interface CoinPlacement {
  x: number
  y: number
  size: number
  halo: boolean
}

/**
 * La moneda (con su halo si lo lleva) y, en antigüedad, sesiones y especiales, la contramarca: el
 * fondo es un `svg` y el número («2 años», «100», «×5») se escribe encima con `coinMark`. Va abajo a
 * la derecha de la moneda, corrida `shift` hacia afuera, como `.coin .cm` del sketch.
 */
function placeCoin(card: AchievementCard, place: CoinPlacement, m: Measure): PieceElement[] {
  const a = PIECE_CARD.achievement
  const { canvas } = YEAR_LAYOUT
  const elements: PieceElement[] = []
  if (place.halo) {
    elements.push({
      kind: 'svg',
      svg: haloSvg(a.halo.size, a.halo.color),
      x: (canvas.width - a.halo.size) / 2,
      y: a.halo.centerY - a.halo.size / 2,
      width: a.halo.size,
      height: a.halo.size,
    })
  }
  elements.push({
    kind: 'svg',
    svg: coinSvg({ key: card.medalKey, metal: card.metal, size: place.size }),
    x: place.x,
    y: place.y,
    width: place.size,
    height: place.size,
  })
  if (card.mark === null) return elements

  const k = a.mark
  const scale = coinScaleOf(place.size)
  const { fontSize: fs, value, unit, unitOffset, width, height } = measureMark(card.mark, scale, m)
  const left = place.x + place.size + k.shift * scale - width
  const top = place.y + place.size + k.bottom * scale - height
  const baseline = baselineIn(top + k.padTop * fs, fs, fs)
  const textX = left + k.padSide * fs
  elements.push(
    { kind: 'svg', svg: contramarkSvg(width, height), x: left, y: top, width, height },
    { ...value, x: textX, y: baseline, shadow: false },
  )
  if (unit !== null) {
    elements.push({ ...unit, x: textX + value.width + unitOffset, y: baseline, shadow: false })
  }
  return elements
}

/** Tope del primer renglón de la unidad: el último se alinea abajo con la caja del número. */
function unitTopOf(card: AchievementCard, heroBottom: number): number {
  const a = PIECE_CARD.achievement
  const u = PIECE_CARD.block.unit
  return heroBottom - a.hero.unitBottomInset - card.hero.unitLines.length * u.size * u.lineHeight
}

/** Alturas del bloque de la hazaña: fijas sin foto, apoyadas sobre la franja con foto. */
interface AchievementRows {
  cabTop: number
  heroTop: number
  ruleY: number
  footTop: number
}

/**
 * El bloque de datos de la hazaña, igual en las dos superficies: la fila del logo con «MI HAZAÑA»,
 * el número grande con su «º» y su unidad, la regla y el pie.
 */
function placeAchievementBlock(
  card: AchievementCard,
  measured: AchievementMeasure,
  rows: AchievementRows,
  style: BlockStyle,
  m: Measure,
): PieceElement[] {
  const a = PIECE_CARD.achievement
  const left = YEAR_LAYOUT.content.x
  const t = PIECE_CARD.block.title
  const u = PIECE_CARD.block.unit

  // Fila del logo y el título: el renglón del título comparte el borde de abajo del logo, menos el relleno.
  const logoSize = { logoWidth: a.cab.logoWidth, logoHeight: a.cab.logoHeight }
  const titleHeight = t.size * t.lineHeight
  const elements: PieceElement[] = [
    logoOf(left, rows.cabTop, logoSize, style),
    textOf(
      {
        role: 'title',
        text: card.title,
        x: left + a.cab.logoWidth + a.cab.gap,
        y: baselineIn(
          rows.cabTop + a.cab.logoHeight - a.cab.titlePadBottom - titleHeight,
          titleHeight,
          t.size,
        ),
        weight: t.weight,
        size: t.size,
        family: MONTSERRAT,
        color: style.accent,
        letterSpacingEm: t.letterSpacingEm,
      },
      m,
      style.shadow,
    ),
  ]

  // Número grande: la caja es de `lineHeight` (.8) y la unidad se alinea abajo con ella.
  const numberHeight = measured.numberSize * a.hero.lineHeight
  const heroBottom = rows.heroTop + numberHeight
  const numberEl = textOf(
    {
      role: 'hero',
      text: card.hero.value,
      x: left,
      y: baselineIn(rows.heroTop, numberHeight, measured.numberSize),
      weight: a.hero.weight,
      size: measured.numberSize,
      family: MONTSERRAT,
      color: style.ink,
      letterSpacingEm: a.hero.letterSpacingEm,
    },
    m,
    style.shadow,
  )
  elements.push(numberEl)
  if (card.hero.sup !== '') {
    // `vertical-align: top` pone el renglón del «º» pegado al tope de la línea, corrido .1em.
    const supSize = supSizeOf(measured.numberSize)
    const supHeight = supSize * a.hero.lineHeight
    elements.push(
      textOf(
        {
          role: 'heroSup',
          text: card.hero.sup,
          x: left + numberEl.width + a.hero.supMarginEm * supSize,
          y: baselineIn(rows.heroTop + a.hero.supDropEm * supSize, supHeight, supSize),
          weight: a.hero.weight,
          size: supSize,
          family: MONTSERRAT,
          color: style.ink,
          letterSpacingEm: supSpacingEm(),
        },
        m,
        style.shadow,
      ),
    )
  }
  const unitHeight = u.size * u.lineHeight
  const unitX = left + measured.heroWidth + a.hero.gap
  const unitTop = unitTopOf(card, heroBottom)
  card.hero.unitLines.forEach((line, index) => {
    elements.push(
      textOf(
        {
          role: 'unit',
          text: line,
          x: unitX,
          y: baselineIn(unitTop + index * unitHeight, unitHeight, u.size),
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
  })

  elements.push({
    kind: 'rule',
    x: left,
    y: rows.ruleY,
    width: YEAR_LAYOUT.content.width,
    height: a.rule.height,
    color: style.rule,
  })

  // Pie: el nombre de la moneda a la izquierda y, en el podio, el período alineado a la derecha.
  const footHeight = measured.footSize * a.foot.lineHeight
  const footY = baselineIn(rows.footTop, footHeight, measured.footSize)
  const footBase = {
    role: 'foot',
    y: footY,
    weight: a.foot.weight,
    size: measured.footSize,
    family: MONTSERRAT,
    color: style.accent,
    letterSpacingEm: a.foot.letterSpacingEm,
  } as const
  elements.push(textOf({ ...footBase, text: card.foot.name, x: left }, m, style.shadow))
  if (card.foot.period !== null) {
    elements.push(
      textOf(
        {
          ...footBase,
          text: card.foot.period,
          x: left + YEAR_LAYOUT.content.width,
          align: 'right',
        },
        m,
        style.shadow,
      ),
    )
  }
  return elements
}

/**
 * La pieza de una hazaña SIN foto (S3 del sketch 059): relieve arriba, halo, moneda con su
 * contramarca, la fila del logo con «MI HAZAÑA», el número grande con su unidad, la regla, el pie con
 * el nombre de la moneda (y el período en el podio) y la franja del código. Medir y ubicar van
 * separados: lo único que se achica es el número (si el número, el «º» y la unidad no entran) y el pie.
 */
function layoutAchievementCard(
  card: AchievementCard,
  invite: PieceInvite,
  relief: PieceRelief,
  measure: Measure,
): PieceCardLayout {
  const a = PIECE_CARD.achievement
  const measured = measureAchievement(card, measure)

  // El relieve llega hasta `reliefBottom`: `reliefElement` suma `reliefReach` al tope que se le da.
  const reliefEl: YearReliefElement = {
    ...reliefElement(relief, a.reliefBottom - PIECE_CARD.plain.reliefReach),
    fadeFrom: a.reliefFadeFrom,
  }
  const coin: CoinPlacement = {
    x: (YEAR_LAYOUT.canvas.width - a.coin.size) / 2,
    y: a.coin.top,
    size: a.coin.size,
    halo: true,
  }
  const rows: AchievementRows = {
    cabTop: a.cab.top,
    heroTop: a.hero.top,
    ruleY: a.rule.y,
    footTop: a.foot.top,
  }
  const elements: PieceElement[] = [
    reliefEl,
    ...placeCoin(card, coin, measure),
    ...placeAchievementBlock(card, measured, rows, SOLID_ACHIEVEMENT_STYLE, measure),
  ]

  const band = layoutCodeBand(invite, measure)
  elements.push(...(band?.elements ?? []).map((element) => shaded(element, false)))
  return {
    background: YEAR_PALETTE.cream,
    elements,
    dataTop: a.cab.top,
    dataBottom: a.foot.top + measured.footSize * a.foot.lineHeight,
    band: band === null ? null : { top: band.top, bottom: band.bottom },
  }
}

/**
 * La pieza de una hazaña CON foto o video (D-08): los datos bajan hasta la franja, ubicados de abajo
 * hacia arriba con las mismas distancias que sin foto (así la base del número no se mueve aunque se
 * achique), y la moneda chica va abajo a la derecha, apoyada sobre los renglones de la unidad.
 */
function layoutAchievementPhotoCard(
  card: AchievementCard,
  invite: PieceInvite,
  measure: Measure,
  codeBottomGap: number,
): PieceCardLayout {
  const a = PIECE_CARD.achievement
  const { coinSize, unitGap, heroClearance } = a.photo
  const { x: left, width } = YEAR_LAYOUT.content
  const { band, anchor } = photoBandOf(invite, measure, codeBottomGap)

  // La contramarca termina en el borde derecho de la columna y la moneda, `shift` antes que ella.
  const scale = coinScaleOf(coinSize)
  const rightEdge = left + width
  const coinX = rightEdge - a.mark.shift * scale - coinSize
  const markLeft =
    card.mark === null ? coinX : rightEdge - measureMark(card.mark, scale, measure).width
  const heroRoom = Math.min(coinX, markLeft) - heroClearance - left
  const measured = measureAchievement(card, measure, heroRoom)

  const footTop = anchor - measured.footSize * a.foot.lineHeight
  const ruleY = footTop - (a.foot.top - a.rule.y)
  const heroBottom = ruleY - (a.rule.y - (a.hero.top + a.hero.size * a.hero.lineHeight))
  const heroTop = heroBottom - measured.numberSize * a.hero.lineHeight
  const cabTop = heroTop - (a.hero.top - a.cab.top)

  const coin: CoinPlacement = {
    x: coinX,
    y: unitTopOf(card, heroBottom) - unitGap - coinSize - a.mark.bottom * scale,
    size: coinSize,
    halo: false,
  }
  const rows: AchievementRows = { cabTop, heroTop, ruleY, footTop }
  return photoLayoutOf(
    anchor,
    band,
    placeCoin(card, coin, measure),
    placeAchievementBlock(card, measured, rows, PHOTO_STYLE, measure),
    Math.min(cabTop, coin.y),
  )
}

/**
 * Ubica todos los elementos de una pieza de 1080 x 1920: con foto, la foto, el velo, el fundido y la
 * franja a `codeBottomGap` del borde de abajo; sin foto, relieve, bloque de datos anclado abajo y
 * franja del código (la misma del año; en la invitación sin el beneficio, por `invite.compact`).
 * Con menos ejercicios el bloque es más bajo y empieza más abajo.
 *
 * `overrides.codeBottomGap` existe solo para probar D-08: la app nunca lo pasa. Sin foto se ignora.
 * Una hazaña (fase 226) tiene su propio layout en las dos superficies.
 */
export function layoutPieceCard(
  card: PieceCard,
  invite: PieceInvite,
  surface: PieceSurface,
  measure: Measure,
  overrides?: { codeBottomGap?: number },
): PieceCardLayout {
  if (surface.photo) {
    const codeBottomGap = overrides?.codeBottomGap ?? PIECE_CARD.photo.codeBottomGap
    return card.kind === 'achievement'
      ? layoutAchievementPhotoCard(card, invite, measure, codeBottomGap)
      : layoutPhotoCard(card, invite, measure, codeBottomGap)
  }
  if (card.kind === 'achievement') {
    return layoutAchievementCard(card, invite, surface.relief, measure)
  }
  const { bandTop } = PIECE_CARD.plain
  const anchor =
    bandTop -
    (card.kind === 'period' ? PIECE_CARD.plain.bottomGap.period : PIECE_CARD.plain.bottomGap.invite)
  const { top, block } = layoutBlock(
    card,
    anchor,
    PIECE_CARD.plain,
    SOLID_PLAIN,
    SOLID_STYLE,
    measure,
  )

  const band = layoutCodeBand(invite, measure, { top: bandTop })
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

/** La placa del sticker suelto, en coordenadas de la pieza de 1080 x 1920. */
export interface PieceStickerPlate {
  x: number
  y: number
  width: number
  height: number
  radius: number
  color: string
}

/**
 * Caja de la placa de un layout con foto: la columna de contenido y, de alto, desde el borde de
 * arriba de los datos (en la hazaña, la moneda) hasta el pie de la franja, o hasta el borde de abajo
 * de los datos si no hay franja.
 */
export function stickerPlateOf(layout: PieceCardLayout): PieceStickerPlate {
  const { pad, radius, color, alpha } = PIECE_CARD.sticker
  const { x: left, width } = YEAR_LAYOUT.content
  const top = layout.dataTop - pad
  const bottom = (layout.band?.bottom ?? layout.dataBottom) + pad
  return {
    x: left - pad,
    y: top,
    width: width + 2 * pad,
    height: bottom - top,
    radius,
    color: withAlpha(color, alpha),
  }
}

/** Fuentes que pide el layout (las dos superficies), para que `ensureFonts` espere a todos los pesos. */
export function pieceCardFontSpecs(): string[] {
  const { kicker, number, unit, band } = YEAR_LAYOUT
  const { title, unit: periodUnit, cell } = PIECE_CARD.block
  const { hero, mark, foot, photo } = PIECE_CARD.achievement
  // La contramarca de la hazaña con foto: la misma letra, a la escala de la moneda chica.
  const photoMarkSize = mark.fontSize * coinScaleOf(photo.coinSize)
  return [
    ...new Set([
      fontOf(number.weight, number.size, MONTSERRAT),
      fontOf(number.weight, PIECE_CARD.plain.heroSize, MONTSERRAT),
      fontOf(number.weight, PIECE_CARD.photo.heroSize, MONTSERRAT),
      fontOf(number.weight, PIECE_CARD.photo.invite.numberSize, MONTSERRAT),
      fontOf(title.weight, title.size, MONTSERRAT),
      fontOf(periodUnit.weight, periodUnit.size, MONTSERRAT),
      fontOf(kicker.weight, kicker.size, MONTSERRAT),
      fontOf(kicker.weight, PIECE_CARD.photo.invite.kickerSize, MONTSERRAT),
      fontOf(unit.weight, unit.size, MONTSERRAT),
      fontOf(unit.weight, PIECE_CARD.photo.invite.unitSize, MONTSERRAT),
      fontOf(cell.prefix.weight, cell.prefix.size, MONTSERRAT),
      fontOf(cell.value.weight, cell.value.startSize, MONTSERRAT),
      fontOf(cell.label.weight, cell.label.size, MONTSERRAT),
      fontOf(band.labelWeight, band.labelSize, MONTSERRAT),
      fontOf(band.mainWeight, band.mainSize, MONTSERRAT),
      fontOf(band.rightWeight, band.rightSize, MONTSERRAT),
      fontOf(band.footWeight, band.footSize, GEOLOGICA),
      // Pieza de hazaña (fase 226): el número, su «º», la contramarca y el pie.
      fontOf(hero.weight, hero.size, MONTSERRAT),
      fontOf(hero.weight, supSizeOf(hero.size), MONTSERRAT),
      fontOf(mark.weight, mark.fontSize, MONTSERRAT),
      fontOf(mark.unit.weight, markUnitSize(mark.fontSize), MONTSERRAT),
      fontOf(mark.weight, photoMarkSize, MONTSERRAT),
      fontOf(mark.unit.weight, markUnitSize(photoMarkSize), MONTSERRAT),
      fontOf(foot.weight, foot.size, MONTSERRAT),
    ]),
  ]
}
