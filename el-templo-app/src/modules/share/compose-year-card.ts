/**
 * Dibujo de las tarjetas del resumen del año (fase 225, plan 08).
 *
 * `composeYearCard` pinta en un canvas de 1080 x 1920 exactamente lo que ubica `layoutYearCard`
 * (plan 07) y devuelve un JPEG: fondo crema, relieve de las anillas con tono y fundido, logo teñido,
 * textos, regla de los datos y la franja oscura del código. No decide posiciones ni recalcula nada:
 * las líneas base son las del layout (`textBaseline = 'alphabetic'`), la medida de texto es la real
 * del canvas (`ctx.measureText`) y las fuentes se cargan antes de medir.
 *
 * La tarjeta no lleva foto, ni nombre, ni mapa del cuerpo (D-19): la función no recibe ninguno. Los
 * dos únicos activos (relieve y logo) salen del propio repo, sin red. Si cualquiera de los dos no
 * carga la función rechaza (la tarjeta sin logo o sin relieve no es la que se diseñó), y siempre
 * suelta las imágenes y todos los canvas, aun con error (en iOS un canvas grande pesa hasta que se
 * suelta).
 */
import { canvasToJpegBlob, ensureFonts, loadImage, releaseImage } from 'src/utils/canvas-compose'
import { createLogger } from 'src/utils/logger'
import { drawSpaced, makeMeasure } from './canvas-text'
import type { PieceInvite } from './types'
import { layoutYearCard, YEAR_LAYOUT, YEAR_PALETTE, yearFontSpecs } from './year-layout'
import type {
  YearBandElement,
  YearLogoElement,
  YearReliefElement,
  YearRuleElement,
  YearTextElement,
} from './year-layout'
import type { YearCardSpec } from './year-types'

const logger = createLogger('share-compose-year')

/** Calidad del JPEG (la misma que las piezas de la 223; la pieza nueva también la usa). */
export const CARD_JPEG_QUALITY = 0.85
/** Sin `ctx.filter`: crema semitransparente encima (lava el color) y una pasada con `multiply`. */
const FALLBACK_WASH_ALPHA = 0.3
const FALLBACK_MULTIPLY_ALPHA = 0.45

/**
 * Lo que hay que soltar al final: imágenes y canvas (el principal y los auxiliares). Se exporta
 * con las primitivas de dibujo para que la pieza nueva las use sin copiarlas.
 */
export interface CardResources {
  images: HTMLImageElement[]
  canvases: HTMLCanvasElement[]
}

/** Crea un canvas 2D y lo anota para soltarlo al final. */
export function createCanvas(
  res: CardResources,
  width: number,
  height: number,
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas')
  res.canvases.push(canvas)
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D no disponible')
  return { canvas, ctx }
}

/** Si el navegador sabe aplicar `ctx.filter` (en algunos iOS la propiedad no existe). */
function supportsFilter(ctx: CanvasRenderingContext2D): boolean {
  return 'filter' in ctx
}

/** Suelta un canvas auxiliar apenas se usó (no esperar al final: iOS no soporta muchos vivos). */
export function releaseCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0
  canvas.height = 0
}

/** Relieve de las anillas: tono del sketch, y fundido a transparente hacia abajo. */
export async function drawRelief(
  ctx: CanvasRenderingContext2D,
  el: YearReliefElement,
  res: CardResources,
): Promise<void> {
  const img = await loadImage(el.src)
  res.images.push(img)
  const { width } = YEAR_LAYOUT.canvas
  const { canvas: aux, ctx: auxCtx } = createCanvas(res, width, el.clipHeight)
  const height = img.width > 0 ? (el.width * img.height) / img.width : 0

  const filterable = supportsFilter(auxCtx)
  if (filterable) auxCtx.filter = el.filter
  try {
    // La imagen se corre DENTRO del recorte (`imageOffsetY`) y el recorte se pega en `el.y`. Antes
    // se usaba `el.y` en los dos lados, lo que solo era correcto con `y = 0` (el año). Los relieves
    // «La barra» y «El templo» necesitan correr la imagen sin mover la zona visible.
    auxCtx.drawImage(img, el.x, el.imageOffsetY ?? 0, el.width, height)
  } finally {
    if (filterable) auxCtx.filter = 'none'
  }
  if (!filterable) {
    // Aproximación del tono: crema que lava el color y una pasada de `multiply`.
    auxCtx.fillStyle = YEAR_PALETTE.cream
    auxCtx.globalAlpha = FALLBACK_WASH_ALPHA
    auxCtx.fillRect(0, 0, width, el.clipHeight)
    auxCtx.globalCompositeOperation = 'multiply'
    auxCtx.globalAlpha = FALLBACK_MULTIPLY_ALPHA
    auxCtx.fillRect(0, 0, width, el.clipHeight)
    auxCtx.globalCompositeOperation = 'source-over'
    auxCtx.globalAlpha = 1
  }

  // Fundido: opaco hasta `fadeFrom` y transparente al llegar al borde de abajo.
  const fade = auxCtx.createLinearGradient(0, el.clipHeight * el.fadeFrom, 0, el.clipHeight)
  fade.addColorStop(0, 'rgba(0,0,0,1)')
  fade.addColorStop(1, 'rgba(0,0,0,0)')
  auxCtx.globalCompositeOperation = 'destination-in'
  auxCtx.fillStyle = fade
  auxCtx.fillRect(0, 0, width, el.clipHeight)
  auxCtx.globalCompositeOperation = 'source-over'

  ctx.drawImage(aux, 0, el.y)
  releaseCanvas(aux)
}

/** Logo completo teñido: se dibuja en un canvas auxiliar y `source-in` lo pinta de un solo color. */
export async function drawLogo(
  ctx: CanvasRenderingContext2D,
  el: YearLogoElement,
  res: CardResources,
): Promise<void> {
  const img = await loadImage(el.src)
  res.images.push(img)
  const { canvas: aux, ctx: auxCtx } = createCanvas(res, el.width, el.height)
  auxCtx.drawImage(img, 0, 0, el.width, el.height)
  auxCtx.globalCompositeOperation = 'source-in'
  auxCtx.fillStyle = el.color
  auxCtx.fillRect(0, 0, el.width, el.height)
  auxCtx.globalCompositeOperation = 'source-over'
  ctx.drawImage(aux, el.x, el.y)
  releaseCanvas(aux)
}

export function drawBlock(
  ctx: CanvasRenderingContext2D,
  el: YearRuleElement | YearBandElement,
): void {
  ctx.fillStyle = el.color
  ctx.fillRect(el.x, el.y, el.width, el.height)
}

/** Un texto ya ubicado por el layout: línea base en `y`; el alineado a la derecha termina en `x`. */
export function drawText(
  ctx: CanvasRenderingContext2D,
  measure: ReturnType<typeof makeMeasure>,
  el: YearTextElement,
): void {
  const x = el.align === 'right' ? el.x - el.width : el.x
  drawSpaced(ctx, measure, el.text, x, el.y, {
    font: el.font,
    color: el.color,
    letterSpacingEm: el.letterSpacingEm,
  })
}

/**
 * Arma la imagen de una tarjeta del año: JPEG de 1080 x 1920 con el diseño crema. Rechaza (y
 * registra sin datos del alumno) si no cargan el relieve o el logo, si no hay canvas 2D o si el
 * navegador no puede exportar el JPEG.
 */
export async function composeYearCard(spec: YearCardSpec, invite: PieceInvite): Promise<Blob> {
  const res: CardResources = { images: [], canvases: [] }
  try {
    const { width, height } = YEAR_LAYOUT.canvas
    const { canvas, ctx } = createCanvas(res, width, height)

    // Primero las fuentes: medir con la de reserva movería todo el layout.
    await ensureFonts(yearFontSpecs())
    const measure = makeMeasure(ctx)
    const layout = layoutYearCard(spec, invite, measure)

    ctx.fillStyle = layout.background
    ctx.fillRect(0, 0, width, height)
    ctx.textBaseline = 'alphabetic'
    ctx.textAlign = 'left'

    for (const el of layout.elements) {
      switch (el.kind) {
        case 'relief':
          await drawRelief(ctx, el, res)
          break
        case 'logo':
          await drawLogo(ctx, el, res)
          break
        case 'rule':
        case 'band':
          drawBlock(ctx, el)
          break
        case 'text':
          drawText(ctx, measure, el)
          break
      }
    }

    return await canvasToJpegBlob(canvas, CARD_JPEG_QUALITY)
  } catch (err: unknown) {
    logger.error('no se pudo armar la tarjeta del año', {
      error: err instanceof Error ? err.message : String(err),
      n: spec.n,
    })
    throw err
  } finally {
    for (const img of res.images) releaseImage(img)
    // Libera la memoria de todos los bitmaps (en iOS pesan hasta que se sueltan).
    for (const canvas of res.canvases) releaseCanvas(canvas)
  }
}
