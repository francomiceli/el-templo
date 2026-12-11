import { drawCover, loadImage, releaseImage } from 'src/utils/canvas-compose'

// SOLO DESARROLLO: fotos de prueba; no agrega archivos al repo. Dos se dibujan en el momento (una
// clara y una oscura, para ver la lectura de los datos sobre los dos extremos, D-06) y dos son
// imágenes que la app ya trae (una a color y una en blanco y negro). Las alcanza solo la pantalla de
// prueba de las piezas, que `router/routes.ts` registra únicamente con `import.meta.env.DEV`.

export type DemoPhotoKind = 'foto-clara' | 'foto-oscura' | 'foto-color' | 'foto-bn'

const PHOTO_WIDTH = 1080
const PHOTO_HEIGHT = 1920
const PHOTO_QUALITY = 0.9

/** Las dos imágenes que la app ya trae en `public/`. */
const BUNDLED_PHOTOS = {
  'foto-color': '/agora-olimpo.webp',
  'foto-bn': '/bar-train.webp',
} as const

interface Stop {
  at: number
  color: string
}

function newCanvas(
  width: number,
  height: number,
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('No hay canvas 2D para la foto de prueba')
  return { canvas, ctx }
}

function verticalGradient(ctx: CanvasRenderingContext2D, stops: readonly Stop[]): CanvasGradient {
  const gradient = ctx.createLinearGradient(0, 0, 0, PHOTO_HEIGHT)
  for (const stop of stops) gradient.addColorStop(stop.at, stop.color)
  return gradient
}

function blob(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
): void {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
  ctx.fill()
}

/** Foto clara: degradé de blanco cálido a crema, manchas claras y formas más oscuras arriba. */
function paintLight(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = verticalGradient(ctx, [
    { at: 0, color: '#fffaf2' },
    { at: 0.55, color: '#f7ead7' },
    { at: 1, color: '#eadbc3' },
  ])
  ctx.fillRect(0, 0, PHOTO_WIDTH, PHOTO_HEIGHT)
  blob(ctx, 220, 520, 260, 'rgba(255, 255, 255, .7)')
  blob(ctx, 860, 900, 330, 'rgba(255, 244, 226, .8)')
  blob(ctx, 480, 1380, 380, 'rgba(255, 255, 255, .55)')
  // Formas más oscuras arriba: lo difícil de leer sobre una foto clara.
  ctx.fillStyle = 'rgba(150, 105, 70, .55)'
  ctx.fillRect(80, 330, 340, 460)
  blob(ctx, 780, 470, 170, 'rgba(120, 82, 54, .5)')
  ctx.fillStyle = 'rgba(190, 150, 110, .45)'
  ctx.fillRect(560, 640, 400, 120)
}

/** Foto oscura: degradé oscuro cálido con una zona más clara arriba. */
function paintDark(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = verticalGradient(ctx, [
    { at: 0, color: '#4a3a2e' },
    { at: 0.45, color: '#2a211a' },
    { at: 1, color: '#14100d' },
  ])
  ctx.fillRect(0, 0, PHOTO_WIDTH, PHOTO_HEIGHT)
  blob(ctx, 760, 420, 340, 'rgba(214, 160, 110, .45)')
  blob(ctx, 250, 760, 240, 'rgba(160, 100, 64, .3)')
  ctx.fillStyle = 'rgba(95, 62, 40, .5)'
  ctx.fillRect(0, 1100, PHOTO_WIDTH, 260)
}

async function generated(paint: (ctx: CanvasRenderingContext2D) => void): Promise<string> {
  const { canvas, ctx } = newCanvas(PHOTO_WIDTH, PHOTO_HEIGHT)
  try {
    paint(ctx)
    return canvas.toDataURL('image/jpeg', PHOTO_QUALITY)
  } finally {
    canvas.width = 0
    canvas.height = 0
  }
}

async function bundled(src: string): Promise<string> {
  const img = await loadImage(src)
  const { canvas, ctx } = newCanvas(PHOTO_WIDTH, PHOTO_HEIGHT)
  try {
    drawCover(ctx, img, PHOTO_WIDTH, PHOTO_HEIGHT)
    return canvas.toDataURL('image/jpeg', PHOTO_QUALITY)
  } finally {
    releaseImage(img)
    canvas.width = 0
    canvas.height = 0
  }
}

/** Devuelve la foto de prueba pedida como data URL JPEG de 1080 x 1920. */
export async function demoPhoto(kind: DemoPhotoKind): Promise<string> {
  switch (kind) {
    case 'foto-clara':
      return generated(paintLight)
    case 'foto-oscura':
      return generated(paintDark)
    case 'foto-color':
    case 'foto-bn':
      return bundled(BUNDLED_PHOTOS[kind])
  }
}
