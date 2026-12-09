import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { coverRect } from 'src/utils/canvas-compose'
import { composePiece, fontSizeOf } from '../compose-piece'
import { PIECE } from '../piece-layout'
import type { PieceInvite, PieceRoute, PieceSpec } from '../types'

// Fase 223, plan 09: `composePiece` con un navegador simulado (canvas 2D que anota lo que se le
// pide, imágenes falsas que cargan o fallan, `document` mínimo). No prueba cómo se ve: prueba qué
// se dibuja, dónde, y que nunca queda fuera del ancho ni colgada una promesa.

const hoisted = vi.hoisted(() => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  anatomy: { fail: false },
}))

vi.mock('src/utils/logger', () => ({ createLogger: () => hoisted.logger }))
vi.mock('src/components/anatomy/anatomia', async (importOriginal) => {
  const original = await importOriginal<typeof import('src/components/anatomy/anatomia')>()
  return {
    ...original,
    loadAnatomy: () =>
      hoisted.anatomy.fail
        ? Promise.reject(new Error('chunk no disponible'))
        : original.loadAnatomy(),
  }
})

interface TextCall {
  text: string
  font: string
  fillStyle: string
  letterSpacing: string | undefined
  y: number
  left: number
  right: number
}

interface DrawImageCall {
  args: unknown[]
}

class FakeCtx {
  fillStyle: unknown = ''
  strokeStyle: unknown = ''
  lineWidth = 1
  lineJoin = ''
  font = ''
  textAlign = ''
  textBaseline = ''
  filter = 'none'
  letterSpacing: string | undefined = '0px'
  texts: TextCall[] = []
  images: DrawImageCall[] = []
  fillRects: { fillStyle: unknown; x: number; y: number; w: number; h: number }[] = []
  filters: string[] = []
  gradients: { args: number[]; stops: [number, string][] }[] = []
  fills: unknown[] = []
  private stack: { tx: number; ty: number; sx: number; sy: number }[] = []
  private t = { tx: 0, ty: 0, sx: 1, sy: 1 }

  save() {
    this.stack.push({ ...this.t })
  }
  restore() {
    const top = this.stack.pop()
    if (top) this.t = top
  }
  translate(x: number, y: number) {
    this.t.tx += this.t.sx * x
    this.t.ty += this.t.sy * y
  }
  scale(a: number, b: number) {
    this.t.sx *= a
    this.t.sy *= b
  }
  measureText(text: string) {
    const spacing = this.letterSpacing ? Number.parseFloat(this.letterSpacing) : 0
    return { width: [...text].length * (fontSizeOf(this.font) * 0.6 + spacing) }
  }
  fillText(text: string, x: number, y: number) {
    const width = this.measureText(text).width
    this.texts.push({
      text,
      font: this.font,
      fillStyle: String(this.fillStyle),
      letterSpacing: this.letterSpacing,
      y: this.t.ty + this.t.sy * y,
      left: this.t.tx + this.t.sx * x,
      right: this.t.tx + this.t.sx * (x + width),
    })
  }
  fillRect(x: number, y: number, w: number, h: number) {
    this.fillRects.push({ fillStyle: this.fillStyle, x, y, w, h })
  }
  drawImage(...args: unknown[]) {
    this.images.push({ args })
    this.filters.push(this.filter)
  }
  createLinearGradient(...args: number[]) {
    const gradient = { args, stops: [] as [number, string][] }
    this.gradients.push(gradient)
    return {
      addColorStop: (stop: number, color: string) => {
        gradient.stops.push([stop, color])
      },
    }
  }
  fill(path: unknown) {
    this.fills.push({ path, fillStyle: this.fillStyle })
  }
  stroke() {}
}

class FakePath2D {
  static created = 0
  constructor(public d: string) {
    FakePath2D.created += 1
  }
}

const SIZES: Record<string, [number, number]> = {
  vertical: [1080, 2400],
  wide: [3000, 1000],
  'agora-olimpo.webp': [2000, 1333],
  'el-templo.png': [336, 76],
}

const state = {
  failing: [] as string[],
  images: [] as FakeImage[],
}

class FakeImage {
  width = 0
  height = 0
  released = false
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  crossOrigin = ''
  src_ = ''
  set src(value: string) {
    this.src_ = value
    state.images.push(this)
    queueMicrotask(() => {
      const key = Object.keys(SIZES).find((k) => value.includes(k))
      const bad = value.endsWith('corrupt') || state.failing.some((f) => value.includes(f))
      if (!key || bad) {
        this.onerror?.()
        return
      }
      const size = SIZES[key] as [number, number]
      this.width = size[0]
      this.height = size[1]
      this.onload?.()
    })
  }
  removeAttribute() {
    this.released = true
  }
}

interface FakeCanvas {
  width: number
  height: number
  getContext: () => FakeCtx | null
  toBlob: (cb: (b: Blob | null) => void, type: string, quality: number) => void
}

let ctx: FakeCtx
let canvas: FakeCanvas
let toBlobArgs: { type: string; quality: number } | null
let blobIsNull: boolean
let hasContext: boolean
let withLetterSpacing: boolean
let fetchSpy: ReturnType<typeof vi.fn>

beforeEach(() => {
  hoisted.anatomy.fail = false
  for (const fn of Object.values(hoisted.logger)) fn.mockClear()
  state.failing = []
  state.images = []
  FakePath2D.created = 0
  toBlobArgs = null
  blobIsNull = false
  hasContext = true
  withLetterSpacing = true
  ctx = new FakeCtx()
  canvas = {
    width: 0,
    height: 0,
    getContext: () => (hasContext ? ctx : null),
    toBlob: (cb, type, quality) => {
      toBlobArgs = { type, quality }
      cb(blobIsNull ? null : new Blob(['jpeg'], { type }))
    },
  }
  fetchSpy = vi.fn()
  vi.stubGlobal('fetch', fetchSpy)
  vi.stubGlobal('XMLHttpRequest', fetchSpy)
  vi.stubGlobal('Image', FakeImage)
  vi.stubGlobal('Path2D', FakePath2D)
  vi.stubGlobal('document', {
    createElement: (tag: string) => {
      if (tag !== 'canvas') throw new Error(`no simulado: ${tag}`)
      if (!withLetterSpacing) delete ctx.letterSpacing
      return canvas
    },
    createElementNS: () => ({
      style: {},
      setAttribute: () => undefined,
      appendChild: () => undefined,
      remove: () => undefined,
      getBBox: () => ({ x: 0, y: 0, width: 100, height: 200 }),
    }),
    body: { appendChild: () => undefined },
    fonts: { load: vi.fn(() => Promise.resolve([])) },
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const ROUTE_ZONES = ['chest', 'triceps']

function route(label: string): PieceRoute {
  return { label, zones: ROUTE_ZONES }
}

function makeSpec(
  over: {
    routes?: PieceRoute[]
    invite?: Partial<PieceInvite>
    kicker?: string
    value?: string
    unit?: string
  } = {},
): PieceSpec {
  return {
    key: { kind: 'week', ref: 1 },
    content: {
      kicker: over.kicker ?? 'Mi semana de entrenamiento',
      hero: { value: over.value ?? '4', unit: over.unit ?? 'sesiones' },
      routes: over.routes ?? [],
      messageLead: 'lead',
    },
    invite: { code: 'ABC-DEF', handle: 'eltemplo', accesses: 3, compact: false, ...over.invite },
    auraOffer: null,
  }
}

function allText(): string {
  return ctx.texts.map((t) => t.text).join('|')
}

function photoSrc(token: string): string {
  return `data:image/jpeg;base64,${token}`
}

describe('fondo', () => {
  it('sin foto: el templo de Sunión anclado, con sepia, y el degradado de terracota', async () => {
    await composePiece(makeSpec(), { photo: null, gender: null })
    const first = ctx.images[0]
    expect((first?.args[0] as FakeImage).src_).toBe(PIECE.noPhoto.image)
    const r = coverRect(2000, 1333, 1080, 1920, PIECE.noPhoto.anchorX, PIECE.noPhoto.anchorY)
    expect(first?.args.slice(1)).toEqual([r.sx, r.sy, r.sw, r.sh, 0, 0, 1080, 1920])
    // El filtro estuvo puesto al dibujar el fondo y se devolvió a "none".
    expect(ctx.filters[0]).toContain('sepia')
    expect(ctx.filter).toBe('none')
    const g = ctx.gradients[0]
    expect(g?.args).toEqual([264, -71, 816, 1991])
    expect(g?.stops).toHaveLength(3)
  })

  it('con foto vertical: cubre sin deformar, sin filtro y con el velo de abajo', async () => {
    await composePiece(makeSpec(), { photo: photoSrc('vertical'), gender: null })
    const first = ctx.images[0]
    expect((first?.args[0] as FakeImage).src_).toBe(photoSrc('vertical'))
    const [sx, sy, sw, sh] = first?.args.slice(1, 5) as number[]
    expect(sw / sh).toBeCloseTo(1080 / 1920, 6)
    expect(sw).toBeCloseTo(1080, 6)
    expect(sx).toBeCloseTo(0, 6)
    expect((sy as number) + (sh as number)).toBeLessThanOrEqual(2400 + 1e-6)
    expect(ctx.filters[0]).toBe('none')
    const veil = ctx.gradients[0]
    expect(veil?.args).toEqual([0, 0, 0, 1920])
    expect(veil?.stops).toHaveLength(5)
    expect(veil?.stops[4]).toEqual([1, 'rgba(18,13,10,0.95)'])
  })

  it('con foto apaisada: se recorta para cubrir, no se deforma', async () => {
    await composePiece(makeSpec(), { photo: photoSrc('wide'), gender: null })
    const [sx, sy, sw, sh] = ctx.images[0]?.args.slice(1, 5) as number[]
    expect(sh).toBeCloseTo(1000, 6)
    expect(sw).toBeLessThan(3000)
    expect(sw / sh).toBeCloseTo(1080 / 1920, 6)
    expect(sx).toBeCloseTo((3000 - (sw as number)) / 2, 6)
    expect(sy).toBeCloseTo(0, 6)
  })

  it('un base64 pelado se completa como JPEG', async () => {
    await composePiece(makeSpec(), { photo: 'vertical', gender: null })
    expect((ctx.images[0]?.args[0] as FakeImage).src_).toBe(photoSrc('vertical'))
  })

  it('el logo va en su lugar con alto proporcional', async () => {
    await composePiece(makeSpec(), { photo: null, gender: null })
    const logo = ctx.images.find((c) => (c.args[0] as FakeImage).src_ === PIECE.logo.src)
    expect(logo?.args.slice(1)).toEqual([
      PIECE.logo.x,
      PIECE.logo.y,
      PIECE.logo.width,
      (336 * 76) / 336,
    ])
  })
})

describe('rutas y mapa de músculos', () => {
  it('0 rutas: sin rótulo, sin mapa y con el número grande', async () => {
    await composePiece(makeSpec({ routes: [] }), { photo: null, gender: null })
    expect(allText()).not.toContain(PIECE.routes.label)
    expect(FakePath2D.created).toBe(0)
    expect(ctx.texts.some((t) => t.font === PIECE.heroBig.numberFont)).toBe(true)
    expect(ctx.texts.some((t) => t.font === PIECE.heroCompact.numberFont)).toBe(false)
  })

  it('4 rutas: rótulo, nombres, número compacto y mapa con las zonas resaltadas', async () => {
    const routes = ['Ruta uno', 'Ruta dos', 'Ruta tres', 'Ruta cuatro'].map(route)
    await composePiece(makeSpec({ routes }), { photo: null, gender: 'female' })
    expect(ctx.texts.filter((t) => t.text === PIECE.routes.label)).toHaveLength(1)
    for (const r of routes) expect(allText()).toContain(r.label)
    expect(ctx.texts.some((t) => t.font === PIECE.heroCompact.numberFont)).toBe(true)
    expect(FakePath2D.created).toBeGreaterThan(0)
    expect(
      ctx.fills.some((f) => (f as { fillStyle: unknown }).fillStyle === PIECE.figurePalette.lit),
    ).toBe(true)
  })

  it('más de 4 rutas: se dibujan 4', async () => {
    const routes = ['Alfa', 'Beta', 'Gama', 'Delta', 'Epsilon', 'Zeta'].map(route)
    await composePiece(makeSpec({ routes }), { photo: null, gender: null })
    expect(allText()).toContain('Delta')
    expect(allText()).not.toContain('Epsilon')
    expect(allText()).not.toContain('Zeta')
  })

  it('un nombre de ruta larguísimo, de una sola palabra, no se sale del ancho', async () => {
    const routes = [route('A'.repeat(90)), route('Otra')]
    await composePiece(makeSpec({ routes }), { photo: photoSrc('vertical'), gender: null })
    const names = ctx.texts.filter((t) => t.font === PIECE.routes.namesFont)
    expect(names.length).toBeGreaterThan(0)
    for (const t of names) {
      expect(t.left).toBeGreaterThanOrEqual(PIECE.data.left - 1e-6)
      expect(t.right).toBeLessThanOrEqual(PIECE.data.rightWithFigure + 1e-6)
    }
  })

  it('un nombre largo de varias palabras se parte en renglones dentro del ancho', async () => {
    const long = 'Empuje horizontal con barra y mancuernas para pecho y hombros avanzado'
    await composePiece(makeSpec({ routes: [route(long), route(long)] }), {
      photo: null,
      gender: null,
    })
    const names = ctx.texts.filter((t) => t.font === PIECE.routes.namesFont)
    expect(names.length).toBeGreaterThan(1)
    for (const t of names) expect(t.right).toBeLessThanOrEqual(PIECE.data.rightWithFigure + 1e-6)
  })
})

describe('línea de invitación', () => {
  const isCta = (font: string) => font === PIECE.cta.font || font === PIECE.cta.strongFont

  it('sin código ni cuenta: no hay filete ni texto de invitación', async () => {
    await composePiece(makeSpec({ invite: { code: null, handle: null } }), {
      photo: null,
      gender: null,
    })
    expect(ctx.fillRects.some((r) => r.fillStyle === PIECE.cta.ruleColor)).toBe(false)
    expect(ctx.texts.some((t) => isCta(t.font))).toBe(false)
  })

  it('línea corta de un renglón: un solo renglón, con el código y la cuenta destacados', async () => {
    await composePiece(makeSpec({ invite: { code: 'ABC', handle: null, compact: true } }), {
      photo: null,
      gender: null,
    })
    const lines = new Set(ctx.texts.filter((t) => isCta(t.font)).map((t) => Math.round(t.y)))
    expect(lines.size).toBe(1)
    const strong = ctx.texts.filter((t) => t.font === PIECE.cta.strongFont)
    expect(strong.map((t) => t.text)).toEqual(['ABC'])
    expect(strong[0]?.fillStyle).toBe(PIECE.cta.strongColor)
    expect(ctx.fillRects.filter((r) => r.fillStyle === PIECE.cta.ruleColor)).toHaveLength(1)
  })

  it('línea de 2 renglones: el filete sube y los renglones quedan dentro de los márgenes', async () => {
    await composePiece(makeSpec({ invite: { code: 'ABC', handle: null } }), {
      photo: null,
      gender: null,
    })
    const ys = [...new Set(ctx.texts.filter((t) => isCta(t.font)).map((t) => t.y))].sort(
      (a, b) => a - b,
    )
    expect(ys).toHaveLength(2)
    expect((ys[1] as number) - (ys[0] as number)).toBeCloseTo(
      PIECE.cta.fontSize * PIECE.cta.lineHeight,
      6,
    )
    const rule = ctx.fillRects.find((r) => r.fillStyle === PIECE.cta.ruleColor)
    expect(rule?.y).toBeLessThan(ys[0] as number)
    for (const t of ctx.texts.filter((x) => isCta(x.font))) {
      expect(t.left).toBeGreaterThanOrEqual(PIECE.cta.left - 1e-6)
      expect(t.right).toBeLessThanOrEqual(PIECE.cta.right + 1e-6)
    }
  })

  it('un código larguísimo, imposible de partir, no se sale del ancho', async () => {
    await composePiece(makeSpec({ invite: { code: 'X'.repeat(80), handle: null } }), {
      photo: null,
      gender: null,
    })
    for (const t of ctx.texts.filter((x) => isCta(x.font))) {
      expect(t.right).toBeLessThanOrEqual(PIECE.cta.right + 1e-6)
    }
  })

  it('el bloque de datos sube cuando la línea ocupa 2 renglones', async () => {
    await composePiece(makeSpec({ invite: { code: 'ABC', handle: null, compact: true } }), {
      photo: null,
      gender: null,
    })
    const oneLine = ctx.texts.find((t) => t.font === PIECE.heroBig.numberFont)?.y as number
    ctx = new FakeCtx()
    await composePiece(makeSpec({ invite: { code: 'ABC', handle: null } }), {
      photo: null,
      gender: null,
    })
    const twoLines = ctx.texts.find((t) => t.font === PIECE.heroBig.numberFont)?.y as number
    expect(twoLines).toBeLessThan(oneLine)
  })
})

describe('texto del bloque de datos', () => {
  it('un número larguísimo se achica en horizontal y no pasa del margen derecho', async () => {
    await composePiece(makeSpec({ value: '1234567890', routes: [route('Ruta')] }), {
      photo: null,
      gender: null,
    })
    for (const t of ctx.texts.filter((x) => x.font === PIECE.heroCompact.numberFont)) {
      expect(t.right).toBeLessThanOrEqual(PIECE.data.rightWithFigure + 1e-6)
    }
  })

  it('un rótulo largo se parte en renglones y ninguno pasa del ancho', async () => {
    const kicker = 'Mi semana de entrenamiento en el templo con todo el equipo completo'
    await composePiece(makeSpec({ kicker, routes: [route('Ruta')] }), { photo: null, gender: null })
    const lines = new Set(
      ctx.texts.filter((t) => t.font === PIECE.kicker.font).map((t) => Math.round(t.y)),
    )
    expect(lines.size).toBeGreaterThan(1)
    for (const t of ctx.texts.filter((x) => x.font === PIECE.kicker.font)) {
      expect(t.right).toBeLessThanOrEqual(PIECE.data.rightWithFigure + 1e-6)
    }
  })

  it('la unidad de varios renglones (variante grande) queda a la derecha del número', async () => {
    await composePiece(makeSpec({ value: '3', unit: 'sesiones\ngratis\nde prueba' }), {
      photo: null,
      gender: null,
    })
    const number = ctx.texts.find((t) => t.font === PIECE.heroBig.numberFont)
    const units = ctx.texts.filter((t) => t.font === PIECE.heroBig.unitFont)
    expect(units.map((u) => u.text)).toEqual(['sesiones', 'gratis', 'de prueba'])
    for (const u of units) expect(u.left).toBeGreaterThan(number?.right as number)
    expect(units[2]?.y).toBeCloseTo(number?.y as number, 6)
  })

  it('nada se dibuja fuera del lienzo ni del margen izquierdo, en ningún caso', async () => {
    const casos: [PieceSpec, string | null][] = [
      [makeSpec(), null],
      [makeSpec({ routes: [route('A'.repeat(90))] }), photoSrc('wide')],
      [
        makeSpec({ invite: { code: null, handle: null }, routes: [route('x')] }),
        photoSrc('vertical'),
      ],
    ]
    for (const [spec, photo] of casos) {
      ctx = new FakeCtx()
      await composePiece(spec, { photo, gender: null })
      for (const t of ctx.texts) {
        expect(t.left).toBeGreaterThanOrEqual(PIECE.margin - 1e-6)
        expect(t.right).toBeLessThanOrEqual(PIECE.canvas.width - PIECE.margin + 1e-6)
        expect(t.y).toBeGreaterThan(0)
        expect(t.y).toBeLessThan(PIECE.canvas.height)
      }
    }
  })

  it('no dibuja nombre del alumno, dirección web ni código QR', async () => {
    await composePiece(makeSpec({ routes: [route('Ruta')] }), { photo: null, gender: null })
    expect(allText()).not.toMatch(/https?:|www\.|\.com|\.ar/i)
  })
})

describe('espaciado entre letras', () => {
  it('con soporte nativo: una sola llamada con el espaciado en píxeles', async () => {
    await composePiece(makeSpec(), { photo: null, gender: null })
    const kicker = ctx.texts.filter((t) => t.font === PIECE.kicker.font)
    expect(kicker).toHaveLength(1)
    expect(kicker[0]?.letterSpacing).toBe(
      `${fontSizeOf(PIECE.kicker.font) * PIECE.kicker.letterSpacingEm}px`,
    )
    expect(ctx.letterSpacing).toBe('0px')
  })

  it('sin soporte: letra por letra, avanzando el espaciado, sin pasar del ancho', async () => {
    withLetterSpacing = false
    await composePiece(makeSpec({ kicker: 'Hola' }), { photo: null, gender: null })
    const kicker = ctx.texts.filter((t) => t.font === PIECE.kicker.font)
    expect(kicker.map((t) => t.text).join('')).toBe('HOLA')
    expect(kicker).toHaveLength(4)
    for (let i = 1; i < kicker.length; i++) {
      expect(kicker[i]?.left).toBeGreaterThan(kicker[i - 1]?.left as number)
    }
    for (const t of ctx.texts) expect(t.right).toBeLessThanOrEqual(PIECE.canvas.width)
  })
})

describe('salida', () => {
  it('devuelve un JPEG de calidad 0.85 sobre un lienzo de 1080 x 1920', async () => {
    const blob = await composePiece(makeSpec(), { photo: null, gender: null })
    expect(blob.type).toBe('image/jpeg')
    expect(toBlobArgs).toEqual({ type: 'image/jpeg', quality: 0.85 })
    expect(PIECE.canvas).toEqual({ width: 1080, height: 1920 })
  })

  it('espera las fuentes de la pieza antes de dibujar', async () => {
    await composePiece(makeSpec(), { photo: null, gender: null })
    const load = (globalThis.document as unknown as { fonts: { load: ReturnType<typeof vi.fn> } })
      .fonts.load
    const specs = load.mock.calls.map((c) => String(c[0]))
    expect(specs.some((s) => s.includes('Montserrat'))).toBe(true)
    expect(specs.some((s) => s.includes('Geologica'))).toBe(true)
  })
})

describe('la foto no sale del teléfono', () => {
  it('no hace ningún pedido de red', async () => {
    await composePiece(makeSpec({ routes: [route('Ruta')] }), {
      photo: photoSrc('vertical'),
      gender: null,
    })
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('suelta las imágenes y el lienzo al terminar', async () => {
    await composePiece(makeSpec(), { photo: photoSrc('vertical'), gender: null })
    expect(state.images.length).toBeGreaterThan(0)
    for (const img of state.images) expect(img.released).toBe(true)
    expect(canvas.width).toBe(0)
    expect(canvas.height).toBe(0)
  })

  it('también los suelta cuando falla', async () => {
    blobIsNull = true
    await expect(
      composePiece(makeSpec(), { photo: photoSrc('vertical'), gender: null }),
    ).rejects.toThrow()
    for (const img of state.images) expect(img.released).toBe(true)
    expect(canvas.width).toBe(0)
  })
})

describe('fallas sin colgar', () => {
  it('foto corrupta: rechaza con un error claro y registra sin la foto', async () => {
    await expect(
      composePiece(makeSpec(), { photo: photoSrc('corrupt'), gender: null }),
    ).rejects.toThrow('No se pudo leer la foto elegida')
    expect(hoisted.logger.error).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(hoisted.logger.error.mock.calls)).not.toContain('corrupt')
    expect(JSON.stringify(hoisted.logger.error.mock.calls)).not.toContain('base64')
  })

  it('el logo no carga: la pieza sale igual y se avisa', async () => {
    state.failing = ['el-templo.png']
    const blob = await composePiece(makeSpec(), { photo: null, gender: null })
    expect(blob.type).toBe('image/jpeg')
    expect(hoisted.logger.warn).toHaveBeenCalled()
    expect(ctx.images.some((c) => (c.args[0] as FakeImage).src_ === PIECE.logo.src)).toBe(false)
  })

  it('el fondo sin foto no carga: color liso con el degradado encima', async () => {
    state.failing = ['agora-olimpo.webp']
    const blob = await composePiece(makeSpec(), { photo: null, gender: null })
    expect(blob.type).toBe('image/jpeg')
    expect(ctx.fillRects[0]?.fillStyle).toBe('#3a1e10')
    expect(ctx.gradients[0]?.args).toEqual([264, -71, 816, 1991])
    expect(hoisted.logger.warn).toHaveBeenCalled()
  })

  it('la silueta no carga: la pieza sale sin mapa', async () => {
    hoisted.anatomy.fail = true
    const blob = await composePiece(makeSpec({ routes: [route('Ruta')] }), {
      photo: null,
      gender: null,
    })
    expect(blob.type).toBe('image/jpeg')
    expect(FakePath2D.created).toBe(0)
    expect(allText()).toContain('Ruta')
    expect(hoisted.logger.warn).toHaveBeenCalled()
  })

  it('el navegador no puede exportar el JPEG: rechaza', async () => {
    blobIsNull = true
    await expect(composePiece(makeSpec(), { photo: null, gender: null })).rejects.toThrow('toBlob')
    expect(hoisted.logger.error).toHaveBeenCalledTimes(1)
  })

  it('sin canvas 2D: rechaza con un error claro', async () => {
    hasContext = false
    await expect(composePiece(makeSpec(), { photo: null, gender: null })).rejects.toThrow(
      'Canvas 2D no disponible',
    )
  })
})

describe('fontSizeOf', () => {
  it('lee el tamaño en píxeles de una fuente CSS', () => {
    expect(fontSizeOf("800 31.5px 'Montserrat', sans-serif")).toBe(31.5)
    expect(fontSizeOf('sans-serif')).toBe(0)
  })
})
