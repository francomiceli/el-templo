/**
 * Navegador simulado para probar los compositores sin un canvas real (fase 225.1, plan 05).
 *
 * Cada `document.createElement('canvas')` devuelve un canvas nuevo cuyo contexto anota, en orden, lo
 * que se le pide y el estado vigente en ese momento (sombra, filtro, color, modo de composición).
 * `Image` carga de mentira con el tamaño natural de cada archivo. No prueba cómo se ve: prueba qué
 * se dibuja, en qué orden y que todo se suelte.
 *
 * El compositor y `canvas-compose` corren REALES: solo se reemplazan `document` e `Image`. Así el
 * mensaje de error de `loadImage` (que trae el comienzo de la foto) es el verdadero.
 *
 * El test del año (`compose-year-card.test.ts`) trae su propio canvas falso y no se toca: esta
 * duplicación es deuda conocida.
 */
import { vi } from 'vitest'
import { fontSizeOf } from '../../canvas-text'
import type { Measure } from '../../text-wrap'

export interface FakeTextCall {
  seq: number
  text: string
  font: string
  fillStyle: string
  baseline: string
  align: string
  x: number
  y: number
  width: number
  shadowBlur: number
  shadowColor: string
  shadowOffsetY: number
}

export interface FakeDrawCall {
  seq: number
  source: unknown
  args: number[]
  filter: string
  composite: string
  alpha: number
  shadowBlur: number
  shadowColor: string
  shadowOffsetY: number
  /** Corrimiento del origen (`translate`) vigente al dibujar: `args` no lo incluye. */
  offset: { x: number; y: number }
}

/** Un `fill` de un trazado: con qué color y qué se trazó desde el último `beginPath`. */
export interface FakeFillCall {
  seq: number
  fillStyle: unknown
  path: { op: 'moveTo' | 'arcTo' | 'closePath'; args: number[] }[]
}

export interface FakeRectCall {
  seq: number
  fillStyle: unknown
  composite: string
  alpha: number
  x: number
  y: number
  w: number
  h: number
}

export interface FakeGradient {
  seq: number
  args: number[]
  stops: [number, string][]
}

export interface FakeCtx {
  fillStyle: unknown
  font: string
  textAlign: string
  textBaseline: string
  globalAlpha: number
  globalCompositeOperation: string
  letterSpacing: string | undefined
  filter: string | undefined
  shadowBlur: number
  shadowColor: string
  shadowOffsetX: number
  shadowOffsetY: number
  texts: FakeTextCall[]
  draws: FakeDrawCall[]
  rects: FakeRectCall[]
  gradients: FakeGradient[]
  fills: FakeFillCall[]
}

export interface FakeCanvas {
  width: number
  height: number
  ctx: FakeCtx
  toBlobArgs: { type: string; quality: number } | null
  /** El tamaño al exportar: después se pone en 0 para liberar la memoria. */
  blobSize: { width: number; height: number } | null
}

export interface FakeImage {
  width: number
  height: number
  released: boolean
  src_: string
}

export interface FakeCanvasEnv {
  canvases: FakeCanvas[]
  images: FakeImage[]
  /** Fuentes (subcadenas) que fallan al cargar. */
  failing: string[]
  blobIsNull: boolean
  /** Si es true, `getContext` devuelve null (sin canvas 2D). */
  noContext: boolean
  /** Sin `ctx.filter` ni `ctx.letterSpacing` en el navegador. */
  withFilter: boolean
  withLetterSpacing: boolean
  /** Las fuentes que se pidieron con su orden respecto de los dibujos. */
  fontLoads: { spec: string; seq: number }[]
  /** El canvas principal es el primero que se crea. */
  main(): FakeCanvas
  /** Instala `document` e `Image` falsos (llamar en `beforeEach`). */
  install(): void
  /** Los vuelve a sacar (llamar en `afterEach`). */
  uninstall(): void
}

/** Tamaño natural por subcadena de la ruta: los tres relieves, el logo y la foto del alumno. */
const NATURAL_SIZES: [string, [number, number]][] = [
  ['bars-open.webp', [1536, 1024]],
  ['bar-train2.webp', [1536, 1024]],
  ['bar-train3.webp', [1536, 1024]],
  ['temple3.webp', [960, 640]],
  ['el-templo.png', [958, 216]],
]
const PHOTO_SIZE: [number, number] = [1200, 1600]

/** La medida del contexto falso: 0,6 em por carácter más el espaciado. Sirve para armar el layout igual. */
export const fakeMeasure: Measure = (text, font, letterSpacingEm) => {
  const size = fontSizeOf(font)
  return [...text].length * (size * 0.6 + letterSpacingEm * size)
}

export function createFakeCanvasEnv(): FakeCanvasEnv {
  let seq = 0
  const tick = (): number => {
    seq += 1
    return seq
  }

  const env: FakeCanvasEnv = {
    canvases: [],
    images: [],
    failing: [],
    blobIsNull: false,
    noContext: false,
    withFilter: true,
    withLetterSpacing: true,
    fontLoads: [],
    main(): FakeCanvas {
      const first = env.canvases[0]
      if (!first) throw new Error('no se creó ningún canvas')
      return first
    },
    install(): void {
      seq = 0
      env.canvases = []
      env.images = []
      env.failing = []
      env.blobIsNull = false
      env.noContext = false
      env.withFilter = true
      env.withLetterSpacing = true
      env.fontLoads = []
      vi.stubGlobal('Image', FakeImageClass)
      vi.stubGlobal('document', {
        createElement: (tag: string): FakeCanvas => {
          if (tag !== 'canvas') throw new Error(`no simulado: ${tag}`)
          return makeCanvas()
        },
        fonts: {
          load: (spec: string): Promise<unknown[]> => {
            env.fontLoads.push({ spec, seq: tick() })
            return Promise.resolve([])
          },
        },
      })
    },
    uninstall(): void {
      vi.unstubAllGlobals()
    },
  }

  interface Snapshot {
    tx: number
    ty: number
    sx: number
    sy: number
    fillStyle: unknown
    font: string
    alpha: number
    composite: string
    filter: string | undefined
    shadowBlur: number
    shadowColor: string
    shadowOffsetX: number
    shadowOffsetY: number
  }

  class Ctx implements FakeCtx {
    fillStyle: unknown = ''
    font = ''
    textAlign = 'start'
    textBaseline = 'top'
    globalAlpha = 1
    globalCompositeOperation = 'source-over'
    letterSpacing: string | undefined = '0px'
    filter: string | undefined = 'none'
    shadowBlur = 0
    shadowColor = 'rgba(0, 0, 0, 0)'
    shadowOffsetX = 0
    shadowOffsetY = 0
    texts: FakeTextCall[] = []
    draws: FakeDrawCall[] = []
    rects: FakeRectCall[] = []
    gradients: FakeGradient[] = []
    fills: FakeFillCall[] = []
    private path: FakeFillCall['path'] = []
    private stack: Snapshot[] = []
    private t = { tx: 0, ty: 0, sx: 1, sy: 1 }

    // Como el contexto real, `save`/`restore` guardan también el estilo y la sombra.
    save(): void {
      this.stack.push({
        ...this.t,
        fillStyle: this.fillStyle,
        font: this.font,
        alpha: this.globalAlpha,
        composite: this.globalCompositeOperation,
        filter: this.filter,
        shadowBlur: this.shadowBlur,
        shadowColor: this.shadowColor,
        shadowOffsetX: this.shadowOffsetX,
        shadowOffsetY: this.shadowOffsetY,
      })
    }
    restore(): void {
      const top = this.stack.pop()
      if (!top) return
      this.t = { tx: top.tx, ty: top.ty, sx: top.sx, sy: top.sy }
      this.fillStyle = top.fillStyle
      this.font = top.font
      this.globalAlpha = top.alpha
      this.globalCompositeOperation = top.composite
      if ('filter' in this) this.filter = top.filter
      this.shadowBlur = top.shadowBlur
      this.shadowColor = top.shadowColor
      this.shadowOffsetX = top.shadowOffsetX
      this.shadowOffsetY = top.shadowOffsetY
    }
    translate(x: number, y: number): void {
      this.t.tx += this.t.sx * x
      this.t.ty += this.t.sy * y
    }
    scale(a: number, b: number): void {
      this.t.sx *= a
      this.t.sy *= b
    }
    beginPath(): void {
      this.path = []
    }
    moveTo(x: number, y: number): void {
      this.path.push({ op: 'moveTo', args: [x, y] })
    }
    arcTo(x1: number, y1: number, x2: number, y2: number, radius: number): void {
      this.path.push({ op: 'arcTo', args: [x1, y1, x2, y2, radius] })
    }
    closePath(): void {
      this.path.push({ op: 'closePath', args: [] })
    }
    fill(): void {
      this.fills.push({ seq: tick(), fillStyle: this.fillStyle, path: [...this.path] })
    }
    measureText(text: string): { width: number } {
      const spacing = this.letterSpacing ? Number.parseFloat(this.letterSpacing) : 0
      return { width: [...text].length * (fontSizeOf(this.font) * 0.6 + spacing) }
    }
    fillText(text: string, x: number, y: number): void {
      this.texts.push({
        seq: tick(),
        text,
        font: this.font,
        fillStyle: String(this.fillStyle),
        baseline: this.textBaseline,
        align: this.textAlign,
        x: this.t.tx + this.t.sx * x,
        y: this.t.ty + this.t.sy * y,
        width: this.measureText(text).width * this.t.sx,
        shadowBlur: this.shadowBlur,
        shadowColor: this.shadowColor,
        shadowOffsetY: this.shadowOffsetY,
      })
    }
    fillRect(x: number, y: number, w: number, h: number): void {
      this.rects.push({
        seq: tick(),
        fillStyle: this.fillStyle,
        composite: this.globalCompositeOperation,
        alpha: this.globalAlpha,
        x,
        y,
        w,
        h,
      })
    }
    drawImage(source: unknown, ...args: number[]): void {
      this.draws.push({
        seq: tick(),
        source,
        args,
        filter: String(this.filter),
        composite: this.globalCompositeOperation,
        alpha: this.globalAlpha,
        shadowBlur: this.shadowBlur,
        shadowColor: this.shadowColor,
        shadowOffsetY: this.shadowOffsetY,
        offset: { x: this.t.tx, y: this.t.ty },
      })
    }
    createLinearGradient(...args: number[]): {
      addColorStop: (stop: number, color: string) => void
    } {
      const gradient: FakeGradient = { seq: tick(), args, stops: [] }
      this.gradients.push(gradient)
      return {
        addColorStop: (stop: number, color: string): void => {
          gradient.stops.push([stop, color])
        },
      }
    }
  }

  function makeCanvas(): FakeCanvas {
    const ctx = new Ctx()
    if (!env.withFilter) delete ctx.filter
    if (!env.withLetterSpacing) delete ctx.letterSpacing
    const canvas = {
      width: 0,
      height: 0,
      ctx,
      toBlobArgs: null as { type: string; quality: number } | null,
      blobSize: null as { width: number; height: number } | null,
      getContext(): FakeCtx | null {
        return env.noContext ? null : ctx
      },
      toBlob(cb: (b: Blob | null) => void, type: string, quality: number): void {
        canvas.toBlobArgs = { type, quality }
        canvas.blobSize = { width: canvas.width, height: canvas.height }
        cb(env.blobIsNull ? null : new Blob(['jpeg'], { type }))
      },
    }
    env.canvases.push(canvas)
    return canvas
  }

  class FakeImageClass implements FakeImage {
    width = 0
    height = 0
    released = false
    onload: (() => void) | null = null
    onerror: (() => void) | null = null
    crossOrigin = ''
    src_ = ''
    set src(value: string) {
      this.src_ = value
      env.images.push(this)
      queueMicrotask(() => {
        const bad = env.failing.some((fragment) => value.includes(fragment))
        const natural = value.startsWith('data:')
          ? PHOTO_SIZE
          : NATURAL_SIZES.find(([name]) => value.includes(name))?.[1]
        if (bad || natural === undefined) {
          this.onerror?.()
          return
        }
        this.width = natural[0]
        this.height = natural[1]
        this.onload?.()
      })
    }
    removeAttribute(): void {
      this.released = true
    }
  }

  return env
}
