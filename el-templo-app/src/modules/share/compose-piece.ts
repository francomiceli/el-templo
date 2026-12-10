/**
 * El generador único de imágenes para compartir (fase 223, plan 09, SC-1).
 *
 * `composePiece` dibuja cualquier pieza en un canvas de 1080 x 1920 y devuelve un JPEG, con o sin
 * foto (sketch 055, dirección B, ronda 3, y D-34 a D-36). Con foto, los datos van encima de la
 * foto con un velo oscuro abajo; sin foto, la pieza sale con el templo de Sunión en terracota.
 * La imagen no lleva el nombre del alumno, ni dirección web, ni QR.
 *
 * La foto no sale del teléfono (D-13): entra por parámetro, se usa solo para dibujar el canvas y
 * solo sale dentro del `Blob` resultante. Este archivo no importa cliente de red ni stores, y no
 * registra la foto ni el contenido de la pieza en los logs.
 *
 * Todo texto se dibuja con `fillText` (nunca como marcado) y ninguna medida sale del DOM visible:
 * las posiciones las calcula `layoutPiece` con `ctx.measureText`. Cada recurso opcional (logo,
 * fondo sin foto, silueta) tiene salida: si no carga, la pieza se arma igual. Solo la foto es
 * obligatoria cuando se pasa: si no se puede leer, la función rechaza con un error claro.
 */
import { figureFor, loadAnatomy } from 'src/components/anatomy/anatomia'
import {
  canvasToJpegBlob,
  drawCover,
  ensureFonts,
  loadImage,
  releaseImage,
  toImageSrc,
} from 'src/utils/canvas-compose'
import { createLogger } from 'src/utils/logger'
import { drawFigure } from './figure-canvas'
import { layoutPiece, PIECE, wrapSegments } from './piece-layout'
import type { Measure, PieceLayout } from './piece-layout'
import type { PieceSpec } from './types'

const logger = createLogger('share-compose')

export interface ComposePieceOptions {
  /** Foto elegida (data URL o base64 pelado), o null para la pieza sin foto. */
  photo: string | null
  /** Género del alumno, solo para elegir la silueta del mapa. */
  gender: string | null
}

/** Color de respaldo si el fondo sin foto no carga (el degradado va encima igual). */
const FALLBACK_BG = '#3a1e10'
/** Filtro del fondo sin foto (`.vB.nofoto .ph` del sketch). */
const NO_PHOTO_FILTER = 'sepia(.55) saturate(.7) contrast(1.05)'
/** Alto de línea "normal" de Montserrat, para los rótulos que el sketch deja sin `line-height`. */
const MONTSERRAT_LINE = 1.219
/** Distancia de la base del número a la base de su caja con `line-height` .78 (en em). */
const NUMBER_BASELINE_UP = 0.0315

type SpacingContext = CanvasRenderingContext2D & { letterSpacing?: string }

function hasLetterSpacing(ctx: CanvasRenderingContext2D): boolean {
  return 'letterSpacing' in ctx
}

/** Tamaño en píxeles de una fuente CSS escrita como `800 31.5px 'Montserrat', sans-serif`. */
export function fontSizeOf(font: string): number {
  const match = /(\d+(?:\.\d+)?)px/.exec(font)
  return match ? Number(match[1]) : 0
}

/** Medida de texto sobre `ctx.measureText`, con el espaciado entre letras incluido. */
export function makeMeasure(ctx: CanvasRenderingContext2D): Measure {
  const spacingCtx: SpacingContext = ctx
  return (text, font, letterSpacingEm) => {
    const spacing = letterSpacingEm * fontSizeOf(font)
    ctx.font = font
    if (hasLetterSpacing(ctx)) {
      spacingCtx.letterSpacing = `${spacing}px`
      const width = ctx.measureText(text).width
      spacingCtx.letterSpacing = '0px'
      return width
    }
    return ctx.measureText(text).width + [...text].length * spacing
  }
}

interface TextStyle {
  font: string
  color: string
  letterSpacingEm: number
  /** Si el texto es más ancho, se achica en horizontal hasta entrar (nunca se sale ni se corta). */
  maxWidth?: number
}

/**
 * Dibuja un texto con espaciado entre letras (con `ctx.letterSpacing` si existe, o letra por letra
 * si no) y garantiza que no pase de `maxWidth`.
 */
export function drawSpaced(
  ctx: CanvasRenderingContext2D,
  measure: Measure,
  text: string,
  x: number,
  y: number,
  style: TextStyle,
): void {
  if (text.length === 0) return
  const spacingCtx: SpacingContext = ctx
  const spacing = style.letterSpacingEm * fontSizeOf(style.font)
  const width = measure(text, style.font, style.letterSpacingEm)
  const squash =
    style.maxWidth !== undefined && width > style.maxWidth && width > 0 ? style.maxWidth / width : 1

  ctx.save()
  try {
    if (squash < 1) {
      ctx.translate(x, y)
      ctx.scale(squash, 1)
      ctx.translate(-x, -y)
    }
    ctx.font = style.font
    ctx.fillStyle = style.color
    if (hasLetterSpacing(ctx)) {
      spacingCtx.letterSpacing = `${spacing}px`
      ctx.fillText(text, x, y)
      spacingCtx.letterSpacing = '0px'
    } else if (spacing === 0) {
      ctx.fillText(text, x, y)
    } else {
      let cursor = x
      for (const char of text) {
        ctx.fillText(char, cursor, y)
        cursor += ctx.measureText(char).width + spacing
      }
    }
  } finally {
    ctx.restore()
  }
}

/** Fuentes que usa la pieza, para esperar a que estén listas antes de medir y dibujar. */
function fontSpecs(): string[] {
  return [
    ...new Set([
      PIECE.kicker.font,
      PIECE.heroCompact.numberFont,
      PIECE.heroCompact.unitFont,
      PIECE.heroBig.numberFont,
      PIECE.heroBig.unitFont,
      PIECE.routes.labelFont,
      PIECE.routes.namesFont,
      PIECE.cta.font,
      PIECE.cta.strongFont,
    ]),
  ]
}

function rgba(color: readonly [number, number, number], alpha: number): string {
  return `rgba(${color[0]},${color[1]},${color[2]},${alpha})`
}

/** Fondo: la foto con su velo, o el templo de Sunión en terracota. */
async function drawBackground(
  ctx: CanvasRenderingContext2D,
  photo: string | null,
  loaded: HTMLImageElement[],
): Promise<void> {
  const { width, height } = PIECE.canvas
  if (photo !== null) {
    let img: HTMLImageElement
    try {
      img = await loadImage(toImageSrc(photo))
    } catch {
      // El mensaje de `loadImage` lleva el comienzo de la foto: no se propaga ni se registra.
      throw new Error('No se pudo leer la foto elegida')
    }
    loaded.push(img)
    drawCover(ctx, img, width, height)
    const veil = ctx.createLinearGradient(0, 0, 0, height)
    for (const [stop, alpha] of PIECE.veilWithPhoto.stops) {
      veil.addColorStop(stop, rgba(PIECE.veilWithPhoto.color, alpha))
    }
    ctx.fillStyle = veil
    ctx.fillRect(0, 0, width, height)
    return
  }

  const noPhoto = PIECE.noPhoto
  try {
    const img = await loadImage(noPhoto.image)
    loaded.push(img)
    const filterable = 'filter' in ctx
    if (filterable) ctx.filter = NO_PHOTO_FILTER
    try {
      drawCover(ctx, img, width, height, noPhoto.anchorX, noPhoto.anchorY)
    } finally {
      if (filterable) ctx.filter = 'none'
    }
  } catch (err: unknown) {
    logger.warn('el fondo de la pieza no cargó, se usa el color liso', {
      error: err instanceof Error ? err.message : String(err),
    })
    ctx.fillStyle = FALLBACK_BG
    ctx.fillRect(0, 0, width, height)
  }
  const gradient = ctx.createLinearGradient(
    noPhoto.gradient.from.x,
    noPhoto.gradient.from.y,
    noPhoto.gradient.to.x,
    noPhoto.gradient.to.y,
  )
  for (const [stop, color] of noPhoto.gradient.stops) gradient.addColorStop(stop, color)
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, width, height)
}

async function drawLogo(ctx: CanvasRenderingContext2D, loaded: HTMLImageElement[]): Promise<void> {
  try {
    const img = await loadImage(PIECE.logo.src)
    loaded.push(img)
    if (img.width <= 0) return
    ctx.drawImage(
      img,
      PIECE.logo.x,
      PIECE.logo.y,
      PIECE.logo.width,
      (PIECE.logo.width * img.height) / img.width,
    )
  } catch (err: unknown) {
    logger.warn('el logo de la pieza no cargó, se sigue sin logo', {
      error: err instanceof Error ? err.message : String(err),
    })
  }
}

/** Línea de invitación: filete superior y renglones, tramo por tramo. */
function drawCta(
  ctx: CanvasRenderingContext2D,
  measure: Measure,
  cta: NonNullable<PieceLayout['cta']>,
): void {
  const width = PIECE.cta.right - PIECE.cta.left
  ctx.fillStyle = PIECE.cta.ruleColor
  ctx.fillRect(PIECE.cta.left, cta.ruleY, width, PIECE.cta.ruleWidth)
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  cta.lines.forEach((line, index) => {
    const y = cta.firstBaselineY + index * cta.lineHeight
    const total = line.reduce((sum, run) => sum + run.width, 0)
    const squash = total > width && total > 0 ? width / total : 1
    ctx.save()
    try {
      if (squash < 1) {
        ctx.translate(PIECE.cta.left, y)
        ctx.scale(squash, 1)
        ctx.translate(-PIECE.cta.left, -y)
      }
      let x = PIECE.cta.left
      for (const run of line) {
        drawSpaced(ctx, measure, run.text, x, y, {
          font: run.strong ? PIECE.cta.strongFont : PIECE.cta.font,
          color: run.strong ? PIECE.cta.strongColor : PIECE.cta.color,
          letterSpacingEm: run.strong ? PIECE.cta.strongLetterSpacingEm : 0,
        })
        x += run.width
      }
    } finally {
      ctx.restore()
    }
  })
}

/** Bloque de datos, apilado de abajo hacia arriba desde `layout.data.bottom`. */
function drawData(ctx: CanvasRenderingContext2D, measure: Measure, layout: PieceLayout): void {
  const { left, right } = layout.data
  const available = right - left
  const hero = layout.hero
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  let cursor = layout.data.bottom

  // 1. Rutas con mayor intensidad.
  if (layout.routes) {
    const lineHeight = fontSizeOf(PIECE.routes.namesFont) * PIECE.routes.namesLineHeight
    const namesTop = cursor - layout.routes.lines.length * lineHeight
    layout.routes.lines.forEach((text, index) => {
      drawSpaced(ctx, measure, text, left, namesTop + (index + 0.5) * lineHeight, {
        font: PIECE.routes.namesFont,
        color: PIECE.routes.namesColor,
        letterSpacingEm: 0,
        maxWidth: available,
      })
    })
    const labelHeight = fontSizeOf(PIECE.routes.labelFont) * PIECE.routes.namesLineHeight
    const labelTop = namesTop - PIECE.routes.labelGap - labelHeight
    drawSpaced(ctx, measure, layout.routes.label, left, labelTop + labelHeight / 2, {
      font: PIECE.routes.labelFont,
      color: PIECE.routes.labelColor,
      letterSpacingEm: PIECE.routes.labelLetterSpacingEm,
      maxWidth: available,
    })
    cursor = labelTop - PIECE.routes.labelMarginTop
  }

  // 2. Número con su unidad (el último renglón de la unidad queda a la base del número).
  const numberBoxHeight = hero.numberSize * hero.lineHeight
  const unitBlockHeight = hero.unitLines.length * hero.unitSize * hero.unitLineHeight
  const heroHeight = Math.max(numberBoxHeight, unitBlockHeight)
  const heroTop = cursor - heroHeight
  const numberBaseline = cursor - hero.numberSize * NUMBER_BASELINE_UP
  const numberWidth = hero.value ? measure(hero.value, hero.numberFont, hero.letterSpacingEm) : 0
  const unitWidth = Math.max(0, ...hero.unitLines.map((line) => measure(line, hero.unitFont, 0)))
  const rowWidth = numberWidth + (unitWidth > 0 ? hero.gap + unitWidth : 0)
  const squash = rowWidth > available && rowWidth > 0 ? available / rowWidth : 1
  ctx.save()
  try {
    if (squash < 1) {
      ctx.translate(left, 0)
      ctx.scale(squash, 1)
      ctx.translate(-left, 0)
    }
    ctx.textBaseline = 'alphabetic'
    drawSpaced(ctx, measure, hero.value, left, numberBaseline, {
      font: hero.numberFont,
      color: PIECE.cta.color,
      letterSpacingEm: hero.letterSpacingEm,
    })
    const unitLineHeight = hero.unitSize * hero.unitLineHeight
    hero.unitLines.forEach((line, index) => {
      const fromLast = hero.unitLines.length - 1 - index
      drawSpaced(
        ctx,
        measure,
        line,
        left + numberWidth + hero.gap,
        numberBaseline - fromLast * unitLineHeight,
        {
          font: hero.unitFont,
          color: PIECE.cta.color,
          letterSpacingEm: 0,
        },
      )
    })
  } finally {
    ctx.restore()
  }
  cursor = heroTop - hero.marginTop

  // 3. Rótulo de la pieza (puede ocupar más de un renglón si no entra).
  const kickerStyle = {
    font: PIECE.kicker.font,
    letterSpacing: PIECE.kicker.letterSpacingEm,
  }
  const kickerLines = wrapSegments(
    [{ text: layout.kicker.text, strong: false }],
    available,
    measure,
    {
      font: kickerStyle.font,
      letterSpacingEm: kickerStyle.letterSpacing,
      strongFont: kickerStyle.font,
      strongLetterSpacingEm: kickerStyle.letterSpacing,
    },
  ).map((line) => line.map((run) => run.text).join(''))
  const kickerLineHeight = fontSizeOf(PIECE.kicker.font) * MONTSERRAT_LINE
  const kickerTop = cursor - kickerLines.length * kickerLineHeight
  kickerLines.forEach((text, index) => {
    drawSpaced(ctx, measure, text, left, kickerTop + (index + 0.5) * kickerLineHeight, {
      font: PIECE.kicker.font,
      color: PIECE.kicker.color,
      letterSpacingEm: PIECE.kicker.letterSpacingEm,
      maxWidth: available,
    })
  })
}

/** Mapa de músculos, de frente y contra el margen derecho. Sin silueta, la pieza sale igual. */
async function drawMap(
  ctx: CanvasRenderingContext2D,
  figure: NonNullable<PieceLayout['figure']>,
  gender: string | null,
): Promise<void> {
  try {
    const anatomy = await loadAnatomy()
    drawFigure(ctx, figureFor(anatomy, gender), figure.lit, {
      height: figure.height,
      right: figure.right,
      bottom: figure.bottom,
    })
  } catch (err: unknown) {
    logger.warn('el mapa de músculos no se pudo dibujar, la pieza sale sin él', {
      error: err instanceof Error ? err.message : String(err),
    })
  }
}

/**
 * Arma la imagen de la pieza: JPEG de `PIECE.canvas.width` x `PIECE.canvas.height`.
 * Rechaza (y registra sin foto ni contenido) si la foto no se puede leer, si no hay canvas 2D o
 * si el navegador no puede exportar el JPEG.
 */
export async function composePiece(spec: PieceSpec, options: ComposePieceOptions): Promise<Blob> {
  const loaded: HTMLImageElement[] = []
  let canvas: HTMLCanvasElement | null = null
  try {
    canvas = document.createElement('canvas')
    canvas.width = PIECE.canvas.width
    canvas.height = PIECE.canvas.height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D no disponible')

    await ensureFonts(fontSpecs())
    await drawBackground(ctx, options.photo, loaded)
    await drawLogo(ctx, loaded)

    const measure = makeMeasure(ctx)
    const layout = layoutPiece(spec, measure)
    if (layout.cta) drawCta(ctx, measure, layout.cta)
    drawData(ctx, measure, layout)
    if (layout.figure) await drawMap(ctx, layout.figure, options.gender)

    return await canvasToJpegBlob(canvas, PIECE.jpegQuality)
  } catch (err: unknown) {
    logger.error('no se pudo armar la pieza', {
      error: err instanceof Error ? err.message : String(err),
      kind: spec.key.kind,
    })
    throw err
  } finally {
    for (const img of loaded) releaseImage(img)
    if (canvas) {
      // Libera la memoria del bitmap (en iOS los canvas grandes pesan hasta que se sueltan).
      canvas.width = 0
      canvas.height = 0
    }
  }
}
