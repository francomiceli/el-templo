/**
 * Funciones de base para armar imágenes en canvas (fase 223, plan 09).
 *
 * Salen del compositor del Desafío de la Barra (`useImageComposer`), que ahora las importa de acá,
 * y las usa también el generador de piezas para compartir (`modules/share/compose-piece.ts`).
 * Todo lo que hay acá corre en el teléfono: ninguna función hace un pedido de red por su cuenta
 * (cargar una imagen `data:` o `blob:` no sale del dispositivo).
 */

/** Recorte de origen que llena el destino sin deformar la imagen. */
export interface CoverRect {
  sx: number
  sy: number
  sw: number
  sh: number
}

/**
 * Carga una imagen. Rechaza con un error claro si no se puede decodificar (foto corrupta). Con
 * `size` el elemento lleva ancho y alto explícitos antes de recibir la dirección: WebKit los pide
 * para dibujar un SVG en el lienzo.
 */
export function loadImage(
  src: string,
  size?: { width: number; height: number },
): Promise<HTMLImageElement> {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error(`No se pudo cargar la imagen: ${src.slice(0, 64)}`))
    img.crossOrigin = 'anonymous'
    if (size) {
      img.width = size.width
      img.height = size.height
    }
    img.src = src
  })
}

/** Deja pasar un `data:` y completa un base64 pelado como JPEG. */
export function toImageSrc(input: string): string {
  if (input.startsWith('data:')) return input
  return `data:image/jpeg;base64,${input}`
}

/**
 * Suelta una imagen que ya no se usa (libera la memoria de la decodificación). Segura de llamar
 * con una imagen ya liberada.
 */
export function releaseImage(img: HTMLImageElement | null | undefined): void {
  if (!img) return
  img.onload = null
  img.onerror = null
  img.removeAttribute('src')
}

/**
 * Recorte "cover": toma de la imagen (`srcW` x `srcH`) la porción con la proporción del destino
 * (`dstW` x `dstH`), anclada en la fracción dada de lo que sobra (0 = borde izquierdo o superior,
 * 1 = derecho o inferior, 0.5 = centrado). El recorte nunca se sale de la imagen.
 */
export function coverRect(
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  anchorX = 0.5,
  anchorY = 0.5,
): CoverRect {
  if (srcW <= 0 || srcH <= 0 || dstW <= 0 || dstH <= 0) return { sx: 0, sy: 0, sw: srcW, sh: srcH }
  const ax = Math.min(1, Math.max(0, anchorX))
  const ay = Math.min(1, Math.max(0, anchorY))
  const scale = Math.max(dstW / srcW, dstH / srcH)
  const sw = Math.min(srcW, dstW / scale)
  const sh = Math.min(srcH, dstH / scale)
  return { sx: (srcW - sw) * ax, sy: (srcH - sh) * ay, sw, sh }
}

/** Dibuja `img` llenando `dstW` x `dstH` desde el origen, recortada (no deformada). */
export function drawCover(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource & { width: number; height: number },
  dstW: number,
  dstH: number,
  anchorX = 0.5,
  anchorY = 0.5,
): void {
  const { sx, sy, sw, sh } = coverRect(img.width, img.height, dstW, dstH, anchorX, anchorY)
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dstW, dstH)
}

/** Tiempo máximo de espera de las fuentes antes de dibujar con las de respaldo. */
const FONT_WAIT_MS = 4000

/**
 * Espera a que las fuentes (`'800 31px Montserrat'`...) estén listas; sin esto el canvas usa la
 * del sistema. Tolerante: si la API no existe, una fuente falla o tarda demasiado, se sigue con
 * el respaldo del `font-family` y no queda ninguna promesa colgada.
 */
export async function ensureFonts(specs: readonly string[]): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, FONT_WAIT_MS)
  })
  const loading = Promise.all(
    specs.map((spec) =>
      document.fonts.load(spec).then(
        () => undefined,
        () => undefined,
      ),
    ),
  ).then(() => undefined)
  try {
    await Promise.race([loading, timeout])
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}

/** Exporta el canvas a JPEG. Rechaza si el navegador devuelve null. */
export function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob)
        else reject(new Error('canvas.toBlob devolvió null'))
      },
      'image/jpeg',
      quality,
    )
  })
}

/** Exporta el canvas a PNG (con transparencia). Rechaza si el navegador devuelve null. */
export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('canvas.toBlob devolvió null'))
    }, 'image/png')
  })
}
