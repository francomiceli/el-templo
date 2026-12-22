/**
 * Dibujo de las piezas de semana, mes, invitación y hazaña (fase 225.1, plan 05; hazaña, fase 226).
 *
 * `composePieceCard` pinta en un canvas de 1080 x 1920 exactamente lo que ubica `layoutPieceCard`
 * (planes 04 y 04b) y devuelve un JPEG. Sin foto dibuja el relieve elegido sobre crema, con la
 * misma función que las tarjetas del año; con foto, la foto entera, el velo y el fundido que pide
 * el layout.
 *
 * La hazaña (fase 226) suma elementos `svg`: el halo, la moneda y el fondo de la contramarca se
 * cargan como imagen `data:` (la misma fuente de moneda que la pantalla) y se dibujan en su caja;
 * si alguno no carga la pieza se rechaza entera, nunca sale con una moneda a medias.
 *
 * Dos PNG salen del mismo diseño «con foto», sin la foto: el que se pega al video
 * (`composePieceSticker`, de 1080 x 1920) y el sticker que el alumno guarda para sus historias
 * (`composePieceCutout`, fase 232: los datos sobre una placa, del tamaño de la placa).
 *
 * Qué NO hace: no decide ninguna medida ni color (dibuja lo que el layout devuelve), no registra
 * la foto ni el contenido de la pieza, y no importa red, stores ni servicios: la foto entra por
 * parámetro y solo puede salir dentro del JPEG.
 *
 * Igual que el año (`composeYearCard`): rechaza si no cargan el relieve, el logo o las monedas (una
 * pieza sin ellos no es la que se diseñó) y también si la foto elegida no se puede leer. La pantalla muestra
 * el error y deja reintentar. Ningún mensaje lleva direcciones ni datos de la foto.
 */
import {
  canvasToJpegBlob,
  canvasToPngBlob,
  drawCover,
  ensureFonts,
  loadImage,
  releaseImage,
  toImageSrc,
} from 'src/utils/canvas-compose'
import { createLogger } from 'src/utils/logger'
import { coinDataUrl } from './achievement-coin'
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
import { layoutPieceCard, pieceCardFontSpecs, stickerPlateOf } from './piece-card-layout'
import type {
  PieceCardLayout,
  PieceElement,
  PieceGradientElement,
  PieceLogoElement,
  PiecePhotoElement,
  PieceRelief,
  PieceStickerPlate,
  PieceSurface,
  PieceSvgElement,
  PieceTextElement,
} from './piece-card-layout'
import type { PieceCard } from './piece-copy'
import type { Measure } from './text-wrap'
import type { PieceInvite } from './types'
import { YEAR_LAYOUT } from './year-layout'
import type { YearReliefElement } from './year-layout'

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

/** El relieve del layout, con un error propio: el de `loadImage` trae el comienzo de la dirección. */
async function drawPieceRelief(
  ctx: CanvasRenderingContext2D,
  el: YearReliefElement,
  res: CardResources,
): Promise<void> {
  try {
    await drawRelief(ctx, el, res)
  } catch {
    throw new Error('No se pudo cargar el relieve')
  }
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
  } catch {
    throw new Error('No se pudo cargar el logo')
  } finally {
    ctx.restore()
  }
}

/**
 * Un dibujo SVG del layout (halo, moneda, contramarca) como imagen `data:` en su caja. Error propio:
 * ni el SVG ni su dirección viajan en el mensaje.
 */
async function drawPieceSvg(
  ctx: CanvasRenderingContext2D,
  el: PieceSvgElement,
  res: CardResources,
): Promise<void> {
  let img: HTMLImageElement
  try {
    img = await loadImage(coinDataUrl(el.svg), { width: el.width, height: el.height })
  } catch {
    throw new Error('No se pudo cargar la moneda')
  }
  res.images.push(img)
  ctx.drawImage(img, el.x, el.y, el.width, el.height)
}

/**
 * Recorre los elementos del layout y los pinta. `photo` null no pinta el elemento de foto: la pieza
 * sin foto y el sticker transparente del video comparten este recorrido.
 */
async function drawElements(
  ctx: CanvasRenderingContext2D,
  measure: Measure,
  elements: PieceElement[],
  photo: string | null,
  res: CardResources,
): Promise<void> {
  for (const el of elements) {
    switch (el.kind) {
      case 'photo':
        if (photo !== null) await drawPhoto(ctx, el, photo, res)
        break
      case 'gradient':
        drawGradient(ctx, el)
        break
      case 'relief':
        await drawPieceRelief(ctx, el, res)
        break
      case 'logo':
        await drawPieceLogo(ctx, el, res)
        break
      case 'svg':
        await drawPieceSvg(ctx, el, res)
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
}

/**
 * Arma la imagen de una pieza: JPEG de 1080 x 1920. Rechaza (y registra sin datos del alumno) si no
 * cargan el relieve, el logo o la moneda, si la foto no se puede leer, si no hay canvas 2D o si el navegador no
 * puede exportar el JPEG.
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

    await drawElements(ctx, measure, layout.elements, options.photo, res)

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

interface Overlay {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  measure: Measure
  /** El layout «con foto» de la pieza. */
  layout: PieceCardLayout
  res: CardResources
}

/**
 * Lo común a los dos PNG transparentes: las fuentes, la medida, el layout «con foto», la exportación
 * y la liberación. `paint` decide el tamaño del lienzo y qué se pinta; `failure` es el mensaje del
 * log, que no lleva datos del alumno.
 */
async function composeOverlay(
  card: PieceCard,
  invite: PieceInvite,
  failure: string,
  paint: (overlay: Overlay) => Promise<void>,
): Promise<Blob> {
  const res: CardResources = { images: [], canvases: [] }
  try {
    const { width, height } = YEAR_LAYOUT.canvas
    const { canvas, ctx } = createCanvas(res, width, height)
    await ensureFonts(pieceCardFontSpecs())
    const measure = makeMeasure(ctx)
    const layout = layoutPieceCard(card, invite, { photo: true }, measure)
    await paint({ canvas, ctx, measure, layout, res })
    return await canvasToPngBlob(canvas)
  } catch (err: unknown) {
    logger.error(failure, {
      error: err instanceof Error ? err.message : String(err),
      kind: card.kind,
    })
    throw err
  } finally {
    for (const img of res.images) releaseImage(img)
    for (const canvas of res.canvases) releaseCanvas(canvas)
  }
}

/**
 * Sticker del video: PNG transparente de 1080 x 1920 con el diseño «con foto» sin la foto ni el
 * color de fondo (velos, logo, textos con sombra y franja del código). Se superpone al video.
 */
export async function composePieceSticker(card: PieceCard, invite: PieceInvite): Promise<Blob> {
  return composeOverlay(
    card,
    invite,
    'no se pudo armar el sticker',
    async ({ ctx, measure, layout, res }) => {
      ctx.textBaseline = 'alphabetic'
      ctx.textAlign = 'left'
      await drawElements(ctx, measure, layout.elements, null, res)
    },
  )
}

/**
 * La placa redondeada, desde el origen del lienzo. Con `arcTo`: `roundRect` no existe en iOS 15 ni
 * en los WebView viejos.
 */
function drawPlate(
  ctx: CanvasRenderingContext2D,
  plate: PieceStickerPlate,
  width: number,
  height: number,
): void {
  const { radius } = plate
  ctx.fillStyle = plate.color
  ctx.beginPath()
  ctx.moveTo(radius, 0)
  ctx.arcTo(width, 0, width, height, radius)
  ctx.arcTo(width, height, 0, height, radius)
  ctx.arcTo(0, height, 0, 0, radius)
  ctx.arcTo(0, 0, width, 0, radius)
  ctx.closePath()
  ctx.fill()
}

/**
 * Sticker suelto (D-05): PNG del tamaño de la placa, transparente fuera de ella, con la placa y los
 * datos del diseño «con foto» (sin la foto ni sus degradés). Con el código oculto, `invite.code` llega
 * en null y el código no se escribe.
 */
export async function composePieceCutout(card: PieceCard, invite: PieceInvite): Promise<Blob> {
  return composeOverlay(
    card,
    invite,
    'no se pudo armar el sticker suelto',
    async ({ canvas, ctx, measure, layout, res }) => {
      const plate = stickerPlateOf(layout)
      const width = Math.round(plate.width)
      const height = Math.round(plate.height)
      // Cambiar el tamaño reinicia el estado del contexto: todo se configura después.
      canvas.width = width
      canvas.height = height
      drawPlate(ctx, plate, width, height)
      ctx.translate(-plate.x, -plate.y)
      ctx.textBaseline = 'alphabetic'
      ctx.textAlign = 'left'
      const data = layout.elements.filter((e) => e.kind !== 'photo' && e.kind !== 'gradient')
      await drawElements(ctx, measure, data, null, res)
    },
  )
}
