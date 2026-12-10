import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fontSizeOf } from '../compose-piece'
import { composeYearCard } from '../compose-year-card'
import type { PieceInvite } from '../types'
import { welcomeCardSpec, yearCardSpec } from '../year-copy'
import { YEAR_LAYOUT, YEAR_PALETTE, yearFontSpecs } from '../year-layout'
import type { YearCard, YearCardSpec } from '../year-types'

// Fase 225, plan 08: `composeYearCard` con un navegador simulado. Cada `createElement('canvas')`
// devuelve un canvas nuevo con su contexto que anota lo que se le pide. No prueba cómo se ve:
// prueba qué se dibuja, en qué orden, que nada se salga del lienzo y que todo se libere.

const hoisted = vi.hoisted(() => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

vi.mock('src/utils/logger', () => ({ createLogger: () => hoisted.logger }))

interface TextCall {
  text: string
  font: string
  fillStyle: string
  baseline: string
  align: string
  x: number
  y: number
  width: number
}

interface DrawCall {
  source: unknown
  args: number[]
  filter: string
  composite: string
  alpha: number
}

interface RectCall {
  fillStyle: unknown
  composite: string
  alpha: number
  x: number
  y: number
  w: number
  h: number
}

class FakeCtx {
  fillStyle: unknown = ''
  font = ''
  textAlign = 'start'
  textBaseline = 'top'
  globalAlpha = 1
  globalCompositeOperation = 'source-over'
  letterSpacing: string | undefined = '0px'
  filter: string | undefined = 'none'
  texts: TextCall[] = []
  draws: DrawCall[] = []
  rects: RectCall[] = []
  gradients: { args: number[]; stops: [number, string][] }[] = []
  filtersSet: string[] = []
  failOnText = false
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
    if (this.failOnText) throw new Error('fillText falló')
    this.texts.push({
      text,
      font: this.font,
      fillStyle: String(this.fillStyle),
      baseline: this.textBaseline,
      align: this.textAlign,
      x: this.t.tx + this.t.sx * x,
      y: this.t.ty + this.t.sy * y,
      width: this.measureText(text).width * this.t.sx,
    })
  }
  fillRect(x: number, y: number, w: number, h: number) {
    this.rects.push({
      fillStyle: this.fillStyle,
      composite: this.globalCompositeOperation,
      alpha: this.globalAlpha,
      x,
      y,
      w,
      h,
    })
  }
  drawImage(source: unknown, ...args: number[]) {
    this.draws.push({
      source,
      args,
      filter: String(this.filter),
      composite: this.globalCompositeOperation,
      alpha: this.globalAlpha,
    })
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
}

class FakeCanvas {
  width = 0
  height = 0
  ctx = new FakeCtx()
  toBlobArgs: { type: string; quality: number } | null = null
  getContext() {
    return this.ctx
  }
  toBlob(cb: (b: Blob | null) => void, type: string, quality: number) {
    this.toBlobArgs = { type, quality }
    cb(state.blobIsNull ? null : new Blob(['jpeg'], { type }))
  }
}

const SIZES: Record<string, [number, number]> = {
  'bars-open.webp': [1536, 1024],
  'el-templo.png': [958, 216],
}

const state = {
  failing: [] as string[],
  images: [] as FakeImage[],
  canvases: [] as FakeCanvas[],
  blobIsNull: false,
  withFilter: true,
  withLetterSpacing: true,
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
      const bad = state.failing.some((f) => value.includes(f))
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

const fontLoad = vi.fn((_spec: string) => Promise.resolve([]))

beforeEach(() => {
  for (const fn of Object.values(hoisted.logger)) fn.mockClear()
  fontLoad.mockClear()
  state.failing = []
  state.images = []
  state.canvases = []
  state.blobIsNull = false
  state.withFilter = true
  state.withLetterSpacing = true
  vi.stubGlobal('Image', FakeImage)
  vi.stubGlobal('document', {
    createElement: (tag: string) => {
      if (tag !== 'canvas') throw new Error(`no simulado: ${tag}`)
      const canvas = new FakeCanvas()
      if (!state.withFilter) delete canvas.ctx.filter
      if (!state.withLetterSpacing) delete canvas.ctx.letterSpacing
      state.canvases.push(canvas)
      return canvas
    },
    fonts: { load: fontLoad },
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const INVITE: PieceInvite = {
  code: 'FRAN-7K2Q',
  handle: 'eltemplomdp',
  accesses: 3,
  compact: false,
}

const NO_CODE: PieceInvite = { code: null, handle: 'eltemplomdp', accesses: null, compact: false }

const CARDS: YearCard[] = [
  { n: 1, ref: 20261, sessions: 36, weeks: 23, recordWeek: 4 },
  {
    n: 2,
    ref: 20262,
    hour: '07:00',
    band: null,
    atHeroCount: 14,
    weekday: 2,
    earlyLate: { kind: 'early', count: 22 },
  },
  {
    n: 5,
    ref: 20265,
    aura: 229,
    activities: 3,
    checkIns: 14,
    auraGiven: 12,
    auraReceived: 18,
  },
  {
    n: 6,
    ref: 20266,
    sessions: 36,
    weeks: 23,
    hour: '07:00',
    aura: 229,
  },
]

function specOf(card: YearCard): YearCardSpec {
  const spec = yearCardSpec(card)
  if (spec === null) throw new Error(`la tarjeta ${card.n} no se pudo dibujar`)
  return spec
}

const SPECS = CARDS.map(specOf)
const FIRST = SPECS[0] as YearCardSpec

/** El canvas principal es el primero que se crea. */
function main(): FakeCanvas {
  const first = state.canvases[0]
  if (!first) throw new Error('no se creó ningún canvas')
  return first
}

function texts(): string[] {
  return main().ctx.texts.map((t) => t.text)
}

describe('composeYearCard: salida', () => {
  it('devuelve el JPEG de 1080 x 1920 con calidad 0,85', async () => {
    const blob = await composeYearCard(FIRST, INVITE)
    expect(blob.type).toBe('image/jpeg')
    expect(main().toBlobArgs).toEqual({ type: 'image/jpeg', quality: 0.85 })
    expect(main().ctx.rects[0]).toMatchObject({ x: 0, y: 0, w: 1080, h: 1920 })
  })

  it('el fondo es crema y es lo primero que se pinta', async () => {
    await composeYearCard(FIRST, INVITE)
    const first = main().ctx.rects[0]
    expect(first?.fillStyle).toBe(YEAR_PALETTE.cream)
    expect(first?.composite).toBe('source-over')
  })

  it('las tarjetas con número grande (1, 2, 5, 6) y la bienvenida se dibujan con su título', async () => {
    const all = [...SPECS, welcomeCardSpec({ months: 3, weeks: 13 })]
    expect(all).toHaveLength(5)
    for (const spec of all) {
      state.canvases = []
      await composeYearCard(spec, INVITE)
      const drawn = texts().join(' ')
      for (const word of spec.title.split(' ')) expect(drawn).toContain(word)
    }
  })
})

describe('composeYearCard: fuentes', () => {
  it('pide a ensureFonts todas las fuentes del layout antes de dibujar texto', async () => {
    await composeYearCard(FIRST, INVITE)
    const requested = fontLoad.mock.calls.map((c) => c[0])
    expect(requested).toEqual(yearFontSpecs())
    expect(requested.length).toBeGreaterThan(0)
  })
})

describe('composeYearCard: orden de dibujo', () => {
  it('fondo, relieve, logo y recién después textos, regla y franja', async () => {
    await composeYearCard(FIRST, INVITE)
    const ctx = main().ctx
    // Los dos únicos drawImage sobre el canvas principal son los canvas auxiliares (relieve y logo).
    expect(ctx.draws).toHaveLength(2)
    const [reliefDraw, logoDraw] = ctx.draws
    expect(reliefDraw?.source).toBe(state.canvases[1])
    expect(logoDraw?.source).toBe(state.canvases[2])
    expect(reliefDraw?.args).toEqual([0, 0])
    expect(logoDraw?.args).toEqual([72, 486])
    // Primer texto después del relieve y el logo; la franja oscura antes de sus textos.
    const bandRect = ctx.rects.find((r) => r.fillStyle === YEAR_PALETTE.ink && r.w === 1080)
    expect(bandRect).toMatchObject({ x: 0, y: 1347, h: 573 })
    const firstText = ctx.texts[0]
    expect(firstText?.text).toBe('MI 2026 EN EL TEMPLO')
    const bandText = ctx.texts.find((t) => t.text === 'USÁ EL CÓDIGO')
    expect(bandText).toBeDefined()
  })

  it('la franja oscura se pinta antes que sus textos y la regla antes que los datos', async () => {
    const order: string[] = []
    const rectSpy = vi.spyOn(FakeCtx.prototype, 'fillRect').mockImplementation(function (
      this: FakeCtx,
      _x: number,
      y: number,
      w: number,
    ) {
      order.push(w === 1080 && y === 1347 ? 'banda' : w === 936 ? 'regla' : 'otro')
    })
    const textSpy = vi.spyOn(FakeCtx.prototype, 'fillText').mockImplementation(function (
      this: FakeCtx,
      text: string,
    ) {
      order.push(`texto:${text}`)
    })
    try {
      await composeYearCard(FIRST, INVITE)
    } finally {
      rectSpy.mockRestore()
      textSpy.mockRestore()
    }
    const band = order.indexOf('banda')
    const rule = order.indexOf('regla')
    expect(band).toBeGreaterThan(-1)
    expect(rule).toBeGreaterThan(-1)
    expect(order.indexOf('texto:USÁ EL CÓDIGO')).toBeGreaterThan(band)
    expect(order.indexOf('texto:36')).toBeLessThan(rule)
    expect(order.indexOf('texto:23')).toBeGreaterThan(rule)
  })
})

describe('composeYearCard: relieve', () => {
  it('con soporte de ctx.filter aplica el tono del sketch solo al dibujar el relieve', async () => {
    await composeYearCard(FIRST, INVITE)
    const reliefCanvas = state.canvases[1] as FakeCanvas
    const image = reliefCanvas.ctx.draws[0]
    expect(image?.filter).toBe(YEAR_LAYOUT.relief.filter)
    expect(image?.args).toEqual([
      YEAR_LAYOUT.relief.x,
      0,
      YEAR_LAYOUT.relief.width,
      (YEAR_LAYOUT.relief.width * 1024) / 1536,
    ])
    expect(reliefCanvas.ctx.filter).toBe('none')
    // La imagen del relieve sale del repo, sin red.
    const src = state.images.find((i) => i.src_.includes('bars-open'))?.src_
    expect(src).toBe(YEAR_LAYOUT.relief.src)
    expect(src?.startsWith('http')).toBe(false)
  })

  it('sin soporte de ctx.filter no lo toca y aproxima el tono con una capa crema y multiply', async () => {
    state.withFilter = false
    await composeYearCard(FIRST, INVITE)
    const reliefCanvas = state.canvases[1] as FakeCanvas
    expect(reliefCanvas.ctx.draws[0]?.filter).toBe('undefined')
    const tint = reliefCanvas.ctx.rects.filter((r) => r.composite === 'multiply')
    expect(tint).toHaveLength(1)
    expect(tint[0]?.fillStyle).toBe(YEAR_PALETTE.cream)
    expect(tint[0]?.alpha).toBeGreaterThan(0)
    expect(tint[0]?.alpha).toBeLessThan(1)
    const wash = reliefCanvas.ctx.rects.find(
      (r) => r.composite === 'source-over' && r.alpha < 1 && r.fillStyle === YEAR_PALETTE.cream,
    )
    expect(wash).toBeDefined()
  })

  it('el fundido usa destination-in con un gradiente que baja a transparente desde el 66%', async () => {
    await composeYearCard(FIRST, INVITE)
    const ctx = (state.canvases[1] as FakeCanvas).ctx
    const { clipHeight, fadeFrom } = YEAR_LAYOUT.relief
    const fade = ctx.rects.find((r) => r.composite === 'destination-in')
    expect(fade).toMatchObject({ x: 0, y: 0, w: 1080, h: clipHeight })
    const gradient = ctx.gradients[0]
    expect(gradient?.args).toEqual([0, clipHeight * fadeFrom, 0, clipHeight])
    expect(gradient?.stops[0]?.[0]).toBe(0)
    expect(gradient?.stops[0]?.[1]).toMatch(/,\s*1\)$/)
    expect(gradient?.stops[1]?.[1]).toMatch(/,\s*0\)$/)
    expect((state.canvases[1] as FakeCanvas).height).toBe(0)
  })
})

describe('composeYearCard: logo', () => {
  it('se tiñe de tinta en un canvas auxiliar con source-in y se dibuja en su lugar', async () => {
    await composeYearCard(FIRST, INVITE)
    const logoCanvas = state.canvases[2] as FakeCanvas
    const [image] = logoCanvas.ctx.draws
    expect((image?.source as FakeImage).src_).toBe(YEAR_LAYOUT.logo.src)
    expect(image?.args).toEqual([0, 0, YEAR_LAYOUT.logo.width, YEAR_LAYOUT.logo.height])
    const tint = logoCanvas.ctx.rects.find((r) => r.composite === 'source-in')
    expect(tint?.fillStyle).toBe(YEAR_PALETTE.ink)
    expect(tint).toMatchObject({
      x: 0,
      y: 0,
      w: YEAR_LAYOUT.logo.width,
      h: YEAR_LAYOUT.logo.height,
    })
  })
})

describe('composeYearCard: textos', () => {
  it('todo texto va con línea base alfabética y entra en el lienzo', async () => {
    for (const spec of SPECS) {
      for (const invite of [INVITE, NO_CODE]) {
        state.canvases = []
        await composeYearCard(spec, invite)
        for (const t of main().ctx.texts) {
          expect(t.baseline).toBe('alphabetic')
          expect(t.align).toBe('left')
          expect(t.x).toBeGreaterThanOrEqual(0)
          expect(t.x + t.width).toBeLessThanOrEqual(1080 + 1e-6)
          expect(t.y).toBeGreaterThanOrEqual(YEAR_LAYOUT.safeTop)
          expect(t.y).toBeLessThanOrEqual(YEAR_LAYOUT.safeBottom)
        }
      }
    }
  })

  it('los textos alineados a la derecha se dibujan terminando en el borde de la columna', async () => {
    await composeYearCard(FIRST, INVITE)
    const right = main().ctx.texts.find((t) => t.text === '3 SESIONES GRATIS')
    expect(right).toBeDefined()
    expect((right?.x ?? 0) + (right?.width ?? 0)).toBeCloseTo(1008, 3)
  })

  it('sin letterSpacing en el navegador dibuja letra por letra y sigue entrando', async () => {
    state.withLetterSpacing = false
    await composeYearCard(FIRST, INVITE)
    const ctx = main().ctx
    expect(ctx.texts.length).toBeGreaterThan(20)
    expect(ctx.texts.some((t) => t.text === 'M')).toBe(true)
    for (const t of ctx.texts) expect(t.x).toBeLessThanOrEqual(1080)
  })
})

describe('composeYearCard: franja del código (D-20)', () => {
  it('con código: el código y las sesiones de prueba de la invitación', async () => {
    await composeYearCard(FIRST, INVITE)
    expect(texts()).toEqual(
      expect.arrayContaining(['USÁ EL CÓDIGO', 'FRAN-7K2Q', '3 SESIONES GRATIS', 'DE PRUEBA']),
    )
    expect(texts()).not.toContain('ESCRIBÍ A')
  })

  it('sin código: «ESCRIBÍ A», la cuenta y 1 sesión gratis', async () => {
    await composeYearCard(FIRST, NO_CODE)
    expect(texts()).toEqual(
      expect.arrayContaining(['ESCRIBÍ A', '@eltemplomdp', '1 SESIÓN GRATIS', 'DE PRUEBA']),
    )
    expect(texts().some((t) => t.includes('FRAN-'))).toBe(false)
  })

  it('sin código ni cuenta no hay franja y la tarjeta igual sale', async () => {
    const blob = await composeYearCard(FIRST, {
      code: null,
      handle: null,
      accesses: null,
      compact: false,
    })
    expect(blob.size).toBeGreaterThan(0)
    expect(main().ctx.rects.some((r) => r.y === 1347)).toBe(false)
  })
})

describe('composeYearCard: la grilla de ejercicios y el porcentaje (plan 18, D-36, D-37)', () => {
  it('la tarjeta 4 con cuatro celdas dibuja «+ DE», cada número y cada etiqueta en mayúsculas', async () => {
    const spec = specOf({
      n: 4,
      ref: 20264,
      lines: [
        { family: 'pullUps', unit: 'reps', atLeast: 5000 },
        { family: 'vertical', unit: 'minutes', atLeast: 120 },
        { family: 'plank', unit: 'minutes', atLeast: 120 },
        { family: 'squats', unit: 'reps', atLeast: 5000 },
      ],
    })
    expect(spec.list).toHaveLength(4)
    const blob = await composeYearCard(spec, INVITE)
    expect(blob.type).toBe('image/jpeg')
    expect(main().ctx.rects[0]).toMatchObject({ x: 0, y: 0, w: 1080, h: 1920 })
    const calls = main().ctx.texts
    expect(calls.filter((t) => t.text === '+ DE')).toHaveLength(4)
    expect(calls.filter((t) => t.text === '5000')).toHaveLength(2)
    expect(calls.filter((t) => t.text === '120')).toHaveLength(2)
    const drawn = calls.map((t) => t.text).join(' ')
    for (const word of ['DOMINADAS', 'MINUTOS', 'VERTICAL', 'PLANCHA', 'SENTADILLAS']) {
      expect(drawn).toContain(word)
    }
    // Todo con línea base alfabética y dentro de la zona segura.
    for (const t of calls) {
      expect(t.baseline).toBe('alphabetic')
      expect(t.y).toBeGreaterThanOrEqual(YEAR_LAYOUT.safeTop)
      expect(t.y).toBeLessThanOrEqual(YEAR_LAYOUT.safeBottom)
    }
  })

  it('la tarjeta 4 con dos celdas dibuja cada «+ DE»', async () => {
    const spec = specOf({
      n: 4,
      ref: 20264,
      lines: [
        { family: 'pullUps', unit: 'reps', atLeast: 200 },
        { family: 'vertical', unit: 'minutes', atLeast: 120 },
      ],
    })
    await composeYearCard({ ...spec, list: spec.list?.slice(0, 2) }, INVITE)
    expect(main().ctx.texts.filter((t) => t.text === '+ DE')).toHaveLength(2)
  })

  it('la tarjeta 4 con tres celdas dibuja cada «+ DE» y cada número', async () => {
    const spec = specOf({
      n: 4,
      ref: 20264,
      lines: [
        { family: 'pullUps', unit: 'reps', atLeast: 200 },
        { family: 'vertical', unit: 'minutes', atLeast: 120 },
        { family: 'squats', unit: 'reps', atLeast: 5000 },
      ],
    })
    await composeYearCard(spec, INVITE)
    const calls = main().ctx.texts
    expect(calls.filter((t) => t.text === '+ DE')).toHaveLength(3)
    for (const n of ['200', '120', '5000']) expect(calls.some((t) => t.text === n)).toBe(true)
  })

  it('la tarjeta 3 dibuja «DENTRO DEL», «10%» y la unidad partida, y no dibuja el título', async () => {
    const spec = specOf({ n: 3, ref: 20263, branch: null, all: 10 })
    await composeYearCard(spec, INVITE)
    const calls = main().ctx.texts
    expect(calls.some((t) => t.text === 'DENTRO DEL')).toBe(true)
    expect(calls.some((t) => t.text === '10%')).toBe(true)
    expect(calls.some((t) => t.text === 'Mi constancia')).toBe(false)
    // La unidad larga sale partida en renglones: unidos dicen la frase completa.
    const unit = calls.filter(
      (t) => t.font.startsWith('800 ') && t.fillStyle === YEAR_PALETTE.accent,
    )
    expect(unit.map((t) => t.text).join(' ')).toContain('QUE MÁS ENTRENÓ EN TODAS LAS SEDES')
  })
})

describe('composeYearCard: sin datos personales (D-19)', () => {
  it('solo carga el relieve y el logo: ninguna foto ni mapa del cuerpo', async () => {
    await composeYearCard(FIRST, INVITE)
    expect(state.images.map((i) => i.src_).sort()).toEqual(
      [YEAR_LAYOUT.logo.src, YEAR_LAYOUT.relief.src].sort(),
    )
  })

  it('la firma no recibe foto ni nombre', () => {
    expect(composeYearCard.length).toBe(2)
  })
})

describe('composeYearCard: liberación', () => {
  it('al terminar suelta las imágenes y todos los canvas', async () => {
    await composeYearCard(FIRST, INVITE)
    expect(state.images.length).toBe(2)
    expect(state.images.every((i) => i.released)).toBe(true)
    expect(state.canvases.length).toBe(3)
    for (const c of state.canvases) {
      expect(c.width).toBe(0)
      expect(c.height).toBe(0)
    }
  })

  it('si una imagen no carga, el error sube y todo queda liberado', async () => {
    state.failing = ['el-templo.png']
    await expect(composeYearCard(FIRST, INVITE)).rejects.toThrow()
    expect(state.images.every((i) => i.released || i.src_.includes('el-templo.png'))).toBe(true)
    for (const c of state.canvases) {
      expect(c.width).toBe(0)
      expect(c.height).toBe(0)
    }
    expect(hoisted.logger.error).toHaveBeenCalledTimes(1)
  })

  it('si el relieve no carga, el error sube y el canvas principal queda en 0', async () => {
    state.failing = ['bars-open.webp']
    await expect(composeYearCard(FIRST, INVITE)).rejects.toThrow()
    expect(main().width).toBe(0)
    expect(main().height).toBe(0)
    // El relieve va primero: el logo ni se llegó a pedir.
    expect(state.images.map((i) => i.src_)).toEqual([YEAR_LAYOUT.relief.src])
  })

  it('si el dibujo del texto lanza, igual libera imágenes y canvas y vuelve a lanzar', async () => {
    const spy = vi.spyOn(FakeCtx.prototype, 'fillText').mockImplementation(() => {
      throw new Error('fillText falló')
    })
    try {
      await expect(composeYearCard(FIRST, INVITE)).rejects.toThrow('fillText falló')
    } finally {
      spy.mockRestore()
    }
    expect(state.images.every((i) => i.released)).toBe(true)
    for (const c of state.canvases) {
      expect(c.width).toBe(0)
      expect(c.height).toBe(0)
    }
  })

  it('si el navegador no exporta el JPEG, rechaza y libera', async () => {
    state.blobIsNull = true
    await expect(composeYearCard(FIRST, INVITE)).rejects.toThrow('toBlob')
    for (const c of state.canvases) expect(c.width).toBe(0)
    expect(state.images.every((i) => i.released)).toBe(true)
  })
})
