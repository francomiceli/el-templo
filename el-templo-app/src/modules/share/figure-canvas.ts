/**
 * La figura de frente en canvas (fase 223, plan 09).
 *
 * D-34 y D-36: la figura es un adorno contra el margen derecho de la pieza y resalta solo las
 * zonas de las rutas listadas (las calcula `litZonesOf`). Reutiliza la silueta de la app
 * (`anatomia.json`, vista de frente): no trae otra ni depende de ninguna imagen externa.
 * Los colores salen de `PIECE.figurePalette` (paleta "fantasma" del sketch 055).
 */
import type { FiguraElegida } from 'src/components/anatomy/anatomia'
import { NON_MUSCLE_SLUGS } from 'src/components/anatomy/zones'
import { PIECE } from './piece-layout'

export interface FigureBox {
  x: number
  y: number
  width: number
  height: number
}

export interface FigureTarget {
  /** Alto que debe tener la figura en el lienzo. */
  height: number
  /** X del borde derecho de la figura. */
  right: number
  /** Y de la base de la figura. */
  bottom: number
}

/** Margen que se suma por lado al medir (como el viewBox de `BodyFigure`). */
const BOX_MARGIN = 2
/** Grosores de trazo en unidades de la figura (sketch: 0.7 los músculos, 1.4 el contorno). */
const MUSCLE_STROKE = 0.7
const OUTLINE_STROKE = 1.4

/**
 * Encaje (puro): escala para que el alto de la figura sea `target.height` y desplazamiento para
 * que su borde derecho quede en `target.right` y su base en `target.bottom`. Con una caja de alto
 * 0 devuelve escala 0 (no se dibuja nada, sin infinitos).
 */
export function figureFit(
  box: FigureBox,
  target: FigureTarget,
): { scale: number; dx: number; dy: number; width: number } {
  const scale = box.height > 0 && target.height > 0 ? target.height / box.height : 0
  return {
    scale,
    dx: target.right - (box.x + box.width) * scale,
    dy: target.bottom - (box.y + box.height) * scale,
    width: box.width * scale,
  }
}

const boxCache = new Map<string, FigureBox>()

/**
 * Mide el contorno con `getBBox()` sobre un `<svg>` propio, fuera de pantalla, que se quita
 * enseguida (nunca se mide el DOM visible ni se escribe estado: en iOS eso puede colgar la
 * app en bucle). Suma 2 de margen por lado y recuerda el resultado por contorno.
 */
export function measureFigureBox(outlineD: string): FigureBox {
  const cached = boxCache.get(outlineD)
  if (cached) return cached
  const svgNs = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(svgNs, 'svg')
  svg.style.position = 'absolute'
  svg.style.left = '-9999px'
  svg.style.width = '0'
  svg.style.height = '0'
  try {
    const path = document.createElementNS(svgNs, 'path')
    path.setAttribute('d', outlineD)
    svg.appendChild(path)
    document.body.appendChild(svg)
    const bb = path.getBBox()
    const box: FigureBox = {
      x: bb.x - BOX_MARGIN,
      y: bb.y - BOX_MARGIN,
      width: bb.width + BOX_MARGIN * 2,
      height: bb.height + BOX_MARGIN * 2,
    }
    boxCache.set(outlineD, box)
    return box
  } finally {
    svg.remove()
  }
}

/**
 * Dibuja solo la vista de frente. Orden: contorno relleno, cada grupo (resaltado si su slug está
 * en `lit`, piel si no es músculo) con trazo fino y el contorno encima, sin relleno.
 */
export function drawFigure(
  ctx: CanvasRenderingContext2D,
  figure: FiguraElegida,
  lit: readonly string[],
  target: FigureTarget,
): void {
  const outlineD = figure.outline[0]
  if (!outlineD) return
  const fit = figureFit(measureFigureBox(outlineD), target)
  if (fit.scale <= 0) return
  const palette = PIECE.figurePalette
  const litSet = new Set(lit)

  ctx.save()
  try {
    ctx.translate(fit.dx, fit.dy)
    ctx.scale(fit.scale, fit.scale)
    ctx.lineJoin = 'round'

    const outline = new Path2D(outlineD)
    ctx.fillStyle = palette.base
    ctx.fill(outline)

    ctx.lineWidth = MUSCLE_STROKE
    ctx.strokeStyle = palette.outline
    for (const group of figure.front) {
      ctx.fillStyle = NON_MUSCLE_SLUGS.has(group.slug)
        ? palette.base
        : litSet.has(group.slug)
          ? palette.lit
          : palette.muscle
      for (const path of group.p) {
        const shape = new Path2D(path[0])
        ctx.fill(shape)
        ctx.stroke(shape)
      }
    }

    ctx.lineWidth = OUTLINE_STROKE
    ctx.stroke(outline)
  } finally {
    ctx.restore()
  }
}
