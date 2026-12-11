/**
 * Dibujo de las piezas de semana, mes e invitación (fase 225.1, plan 05).
 *
 * `composePieceCard` pinta en un canvas de 1080 x 1920 exactamente lo que ubica `layoutPieceCard`
 * (planes 04 y 04b) y devuelve un JPEG. Sin foto dibuja el relieve elegido sobre crema, con la
 * misma función que las tarjetas del año; con foto, la foto entera, el velo y el fundido que pide
 * el layout.
 *
 * Qué NO hace: no decide ninguna medida ni color (dibuja lo que el layout devuelve), no registra
 * la foto ni el contenido de la pieza, y no importa red, stores ni servicios: la foto entra por
 * parámetro y solo puede salir dentro del JPEG.
 *
 * Diferencia deliberada con el año: `composeYearCard` rechaza si no cargan el relieve o el logo; la
 * pieza no, porque el alumno puede estar compartiendo sin buena conexión y una pieza crema sin
 * relieve (o sin logo) sigue siendo válida. Sí rechaza si la foto elegida no se puede leer.
 */
import {
  canvasToJpegBlob,
  drawCover,
  ensureFonts,
  loadImage,
  releaseImage,
  toImageSrc,
} from 'src/utils/canvas-compose'
import { createLogger } from 'src/utils/logger'
import { makeMeasure } from './canvas-text'
import {
  CARD_JPEG_QUALITY,
  createCanvas,
  drawBlock,
  drawLogo,
  drawRelief,
  drawText,
  releaseCanvas,
} from './compose-year-card'
import type { CardResources } from './compose-year-card'
import { layoutPieceCard, pieceCardFontSpecs } from './piece-card-layout'
import type {
  PieceGradientElement,
  PieceLogoElement,
  PiecePhotoElement,
  PieceRelief,
  PieceSurface,
  PieceTextElement,
} from './piece-card-layout'
import type { PieceCard } from './piece-copy'
import type { Measure } from './text-wrap'
import type { PieceInvite } from './types'
import { YEAR_LAYOUT } from './year-layout'

const logger = createLogger('share-compose-piece')

export interface ComposePieceCardOptions {
  /** Data URL o base64 pelado; null para la pieza sin foto. */
  photo: string | null
  /** Relieve de la pieza sin foto; con foto no se usa. */
  relief: PieceRelief
}

/**
 * Sombras de los datos sobre la foto, en px del lienzo: `.pf.t1 .info { text-shadow: 0 1px 2px …,
 * 0 2px 14px … }` y `.pf .lk { drop-shadow(0 1px 3px …) }` del sketch, por 3. La ancha se pinta
 * primero y la fina después. Son los únicos números propios del compositor (no son posiciones).
 */
export const PIECE_SHADOW = {
  text: [
    { offsetY: 6, blur: 42, color: 'rgba(0, 0, 0, .6)' },
    { offsetY: 3, blur: 6, color: 'rgba(0, 0, 0, .7)' },
  ],
  logo: { offsetY: 3, blur: 9, color: 'rgba(0, 0, 0, .55)' },
} as const

/** La foto entera cubriendo el lienzo, sin filtro ni tinte (D-05). */
async function drawPhoto(
  ctx: CanvasRenderingContext2D,
  el: PiecePhotoElement,
  photo: string,
  res: CardResources,
): Promise<void> {
  let img: HTMLImageElement
  try {
    img = await loadImage(toImageSrc(photo))
  } catch {
    // El mensaje de `loadImage` trae el comienzo de la foto: no se propaga.
    throw new Error('No se pudo leer la foto elegida')
  }
  res.images.push(img)
  drawCover(ctx, img, el.width, el.height)
}

/** Degradé vertical con las paradas del layout (velo y fundido). */
function drawGradient(ctx: CanvasRenderingContext2D, el: PieceGradientElement): void {
  const gradient = ctx.createLinearGradient(0, el.y, 0, el.y + el.height)
  for (const stop of el.stops) gradient.addColorStop(stop.offset, stop.color)
  ctx.fillStyle = gradient
  ctx.fillRect(el.x, el.y, el.width, el.height)
}

/** Un texto del layout: con foto, dos pasadas (sombra ancha y fina) y el texto nítido arriba. */
function drawPieceText(
  ctx: CanvasRenderingContext2D,
  measure: Measure,
  el: PieceTextElement,
): void {
  if (!el.shadow) {
    drawText(ctx, measure, el)
    return
  }
  for (const shadow of PIECE_SHADOW.text) {
    // `save`/`restore` acotan la sombra: lo que se dibuje después no la hereda.
    ctx.save()
    try {
      ctx.shadowColor = shadow.color
      ctx.shadowBlur = shadow.blur
      ctx.shadowOffsetY = shadow.offsetY
      drawText(ctx, measure, el)
    } finally {
      ctx.restore()
    }
  }
}

/** El relieve o el logo que no cargan no tiran la pieza: se avisa (sin datos del alumno) y sigue. */
function warnMissing(what: string, err: unknown): void {
  logger.warn(`${what} no cargó, la pieza sigue sin él`, {
    error: err instanceof Error ? err.message : String(err),
  })
}

/** Logo teñido, con su sombra si el layout la pide (con foto). */
async function drawPieceLogo(
  ctx: CanvasRenderingContext2D,
  el: PieceLogoElement,
  res: CardResources,
): Promise<void> {
  ctx.save()
  try {
    if (el.shadow) {
      ctx.shadowColor = PIECE_SHADOW.logo.color
      ctx.shadowBlur = PIECE_SHADOW.logo.blur
      ctx.shadowOffsetY = PIECE_SHADOW.logo.offsetY
    }
    await drawLogo(ctx, el, res)
  } catch (err: unknown) {
    warnMissing('el logo', err)
  } finally {
    ctx.restore()
  }
}

/**
 * Arma la imagen de una pieza: JPEG de 1080 x 1920. Rechaza (y registra sin datos del alumno) si la
 * foto no se puede leer, si no hay canvas 2D o si el navegador no puede exportar el JPEG.
 */
export async function composePieceCard(
  card: PieceCard,
  invite: PieceInvite,
  options: ComposePieceCardOptions,
): Promise<Blob> {
  const res: CardResources = { images: [], canvases: [] }
  try {
    const { width, height } = YEAR_LAYOUT.canvas
    const { canvas, ctx } = createCanvas(res, width, height)

    // Primero las fuentes: medir con la de reserva movería todo el layout.
    await ensureFonts(pieceCardFontSpecs())
    const measure = makeMeasure(ctx)
    const surface: PieceSurface =
      options.photo !== null ? { photo: true } : { photo: false, relief: options.relief }
    const layout = layoutPieceCard(card, invite, surface, measure)

    ctx.fillStyle = layout.background
    ctx.fillRect(0, 0, width, height)
    ctx.textBaseline = 'alphabetic'
    ctx.textAlign = 'left'

    for (const el of layout.elements) {
      switch (el.kind) {
        case 'photo':
          if (options.photo !== null) await drawPhoto(ctx, el, options.photo, res)
          break
        case 'gradient':
          drawGradient(ctx, el)
          break
        case 'relief':
          try {
            await drawRelief(ctx, el, res)
          } catch (err: unknown) {
            warnMissing('el relieve', err)
          }
          break
        case 'logo':
          await drawPieceLogo(ctx, el, res)
          break
        case 'rule':
        case 'band':
          drawBlock(ctx, el)
          break
        case 'text':
          drawPieceText(ctx, measure, el)
          break
      }
    }

    return await canvasToJpegBlob(canvas, CARD_JPEG_QUALITY)
  } catch (err: unknown) {
    logger.error('no se pudo armar la pieza', {
      error: err instanceof Error ? err.message : String(err),
      kind: card.kind,
      photo: options.photo !== null,
    })
    throw err
  } finally {
    for (const img of res.images) releaseImage(img)
    // Libera la memoria de todos los bitmaps (en iOS pesan hasta que se sueltan).
    for (const canvas of res.canvases) releaseCanvas(canvas)
  }
}
