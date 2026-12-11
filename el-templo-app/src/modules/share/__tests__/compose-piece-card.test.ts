import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { composePieceCard } from '../compose-piece-card'
import { layoutPieceCard, PIECE_RELIEFS, pieceCardFontSpecs } from '../piece-card-layout'
import type { PieceElement, PieceRelief, PieceSurface } from '../piece-card-layout'
import { periodCard, plainCard } from '../piece-copy'
import type { PieceCard } from '../piece-copy'
import { YEAR_LAYOUT, YEAR_PALETTE } from '../year-layout'
import { createFakeCanvasEnv, fakeMeasure } from './helpers/fake-canvas'
import type { FakeCanvas } from './helpers/fake-canvas'
import { FOUR, INVITE, NOTHING } from './helpers/piece-layout-helpers'

// Fase 225.1, plan 05: `composePieceCard` con un navegador simulado. No prueba cómo se ve: prueba
// qué se dibuja, en qué orden, que nada se filtre al log y que todo se libere.

const hoisted = vi.hoisted(() => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

vi.mock('src/utils/logger', () => ({ createLogger: () => hoisted.logger }))

const env = createFakeCanvasEnv()

beforeEach(() => {
  for (const fn of Object.values(hoisted.logger)) fn.mockClear()
  env.install()
})

afterEach(() => {
  env.uninstall()
})

const WEEK: PieceCard = periodCard('week', 4, FOUR)
const COMPACT_INVITE = { ...INVITE, compact: true }
const INVITATION: PieceCard = plainCard('Te invito a El Templo', {
  value: '3',
  unit: 'sesiones gratis\nde prueba',
})
const RELIEFS: PieceRelief[] = ['anillas', 'barra', 'atleta']

const NO_PHOTO = (relief: PieceRelief): PieceSurface => ({ photo: false, relief })

/** El layout de la pieza con la misma medida que usa el canvas falso. */
function layoutOf(card: PieceCard, invite = INVITE, surface: PieceSurface = NO_PHOTO('anillas')) {
  return layoutPieceCard(card, invite, surface, fakeMeasure)
}

function textsOf(canvas: FakeCanvas = env.main()): string[] {
  return canvas.ctx.texts.map((t) => t.text)
}

function textElements(elements: PieceElement[]) {
  return elements.flatMap((el) => (el.kind === 'text' ? [el] : []))
}

describe('composePieceCard sin foto: salida', () => {
  it('devuelve el JPEG pedido con calidad 0,85 sobre el canvas principal de 1080 x 1920', async () => {
    const blob = await composePieceCard(WEEK, INVITE, { photo: null, relief: 'anillas' })
    expect(blob.type).toBe('image/jpeg')
    expect(env.main().toBlobArgs).toEqual({ type: 'image/jpeg', quality: 0.85 })
    expect(env.main().ctx.rects[0]).toMatchObject({ x: 0, y: 0, w: 1080, h: 1920 })
  })

  it('lo primero que se pinta es el fondo crema del lienzo entero', async () => {
    await composePieceCard(WEEK, INVITE, { photo: null, relief: 'anillas' })
    const first = env.main().ctx.rects[0]
    expect(first?.fillStyle).toBe(YEAR_PALETTE.cream)
    expect(first?.composite).toBe('source-over')
    expect(first?.alpha).toBe(1)
  })

  it('pide a ensureFonts las fuentes del layout, y las pide antes del primer texto', async () => {
    await composePieceCard(WEEK, INVITE, { photo: null, relief: 'anillas' })
    expect(env.fontLoads.map((f) => f.spec)).toEqual(pieceCardFontSpecs())
    const lastFont = Math.max(...env.fontLoads.map((f) => f.seq))
    const firstText = Math.min(...env.main().ctx.texts.map((t) => t.seq))
    expect(lastFont).toBeLessThan(firstText)
  })
})

describe('composePieceCard sin foto: relieve y logo', () => {
  it.each(RELIEFS)('con «%s» carga solo ese relieve y el logo', async (relief) => {
    await composePieceCard(WEEK, INVITE, { photo: null, relief })
    expect(env.images.map((i) => i.src_).sort()).toEqual(
      [PIECE_RELIEFS[relief].src, YEAR_LAYOUT.logo.src].sort(),
    )
  })

  it.each(RELIEFS)(
    'con «%s» lo dibuja en un canvas auxiliar con su filtro y lo pega en 0, 0',
    async (relief) => {
      await composePieceCard(WEEK, INVITE, { photo: null, relief })
      const el = layoutOf(WEEK, INVITE, NO_PHOTO(relief)).elements.find((e) => e.kind === 'relief')
      expect(el).toBeDefined()
      if (el?.kind !== 'relief') return
      const aux = env.canvases[1] as FakeCanvas
      const image = aux.ctx.draws[0]
      expect(image?.filter).toBe(PIECE_RELIEFS[relief].filter)
      expect(image?.args).toEqual([el.x, el.imageOffsetY, el.width, (el.width * 1024) / 1536])
      const pasted = env.main().ctx.draws[0]
      expect(pasted?.source).toBe(aux)
      expect(pasted?.args).toEqual([0, 0])
    },
  )

  it('el logo se tiñe de tinta y se pega en su lugar con el tamaño del layout', async () => {
    await composePieceCard(WEEK, INVITE, { photo: null, relief: 'anillas' })
    const logo = layoutOf(WEEK).elements.find((e) => e.kind === 'logo')
    if (logo?.kind !== 'logo') throw new Error('el layout no trae logo')
    const aux = env.canvases[2] as FakeCanvas
    expect(aux.ctx.draws[0]?.args).toEqual([0, 0, logo.width, logo.height])
    const tint = aux.ctx.rects.find((r) => r.composite === 'source-in')
    expect(tint?.fillStyle).toBe(YEAR_PALETTE.ink)
    expect(env.main().ctx.draws[1]?.args).toEqual([logo.x, logo.y])
  })

  it('el relieve y el logo se pegan antes de cualquier texto', async () => {
    await composePieceCard(WEEK, INVITE, { photo: null, relief: 'anillas' })
    const ctx = env.main().ctx
    const firstText = Math.min(...ctx.texts.map((t) => t.seq))
    expect(ctx.draws).toHaveLength(2)
    for (const draw of ctx.draws) expect(draw.seq).toBeLessThan(firstText)
  })
})

describe('composePieceCard sin foto: textos y franja', () => {
  it('dibuja los datos de la semana y la franja del código', async () => {
    await composePieceCard(WEEK, INVITE, { photo: null, relief: 'anillas' })
    const drawn = textsOf()
    for (const word of ['MI SEMANA', '4', 'SESIONES', 'MIN', 'AB-7K2Q', 'USÁ EL CÓDIGO']) {
      expect(drawn).toContain(word)
    }
    expect(drawn.join(' ')).toContain('DOMINADAS')
  })

  it('dibuja exactamente los textos del layout, en su orden', async () => {
    await composePieceCard(WEEK, INVITE, { photo: null, relief: 'anillas' })
    const expected = textElements(layoutOf(WEEK).elements).map((el) => el.text)
    expect(textsOf()).toEqual(expected)
  })

  it('todo texto va con línea base alfabética, alineado a la izquierda y sin sombra', async () => {
    await composePieceCard(WEEK, INVITE, { photo: null, relief: 'anillas' })
    const calls = env.main().ctx.texts
    expect(calls.length).toBeGreaterThan(10)
    for (const t of calls) {
      expect(t.baseline).toBe('alphabetic')
      expect(t.align).toBe('left')
      expect(t.shadowBlur).toBe(0)
    }
  })

  it('pinta el rectángulo de la franja con tinta, desde su borde hasta abajo, antes de sus textos', async () => {
    await composePieceCard(WEEK, INVITE, { photo: null, relief: 'anillas' })
    const ctx = env.main().ctx
    const band = ctx.rects.find((r) => r.fillStyle === YEAR_PALETTE.ink && r.w === 1080)
    expect(band).toMatchObject({
      x: 0,
      y: YEAR_LAYOUT.band.top,
      h: YEAR_LAYOUT.canvas.height - YEAR_LAYOUT.band.top,
    })
    const label = ctx.texts.find((t) => t.text === 'USÁ EL CÓDIGO')
    expect(band?.seq).toBeLessThan(label?.seq ?? 0)
  })

  it('la invitación compacta dice «TE INVITO A EL TEMPLO» y no repite el beneficio en la franja', async () => {
    await composePieceCard(INVITATION, COMPACT_INVITE, { photo: null, relief: 'barra' })
    const calls = env.main().ctx.texts
    expect(calls.some((t) => t.text === 'TE INVITO A EL TEMPLO')).toBe(true)
    const inBand = calls.filter((t) => t.y > YEAR_LAYOUT.band.top)
    expect(inBand.length).toBeGreaterThan(0)
    expect(inBand.some((t) => t.text === 'DE PRUEBA')).toBe(false)
    expect(inBand.some((t) => t.text === 'USÁ EL CÓDIGO')).toBe(true)
  })

  it('sin código ni cuenta no hay franja y la pieza igual sale', async () => {
    const blob = await composePieceCard(WEEK, NOTHING, { photo: null, relief: 'anillas' })
    expect(blob.size).toBeGreaterThan(0)
    expect(env.main().ctx.rects.some((r) => r.y === YEAR_LAYOUT.band.top)).toBe(false)
  })
})

describe('composePieceCard sin foto: liberación', () => {
  it('al terminar suelta todas las imágenes y deja en 0 todos los canvas', async () => {
    await composePieceCard(WEEK, INVITE, { photo: null, relief: 'anillas' })
    expect(env.images).toHaveLength(2)
    expect(env.images.every((i) => i.released)).toBe(true)
    expect(env.canvases).toHaveLength(3)
    for (const c of env.canvases) {
      expect(c.width).toBe(0)
      expect(c.height).toBe(0)
    }
  })

  it('sin contexto 2D rechaza y suelta el canvas igual', async () => {
    env.noContext = true
    await expect(
      composePieceCard(WEEK, INVITE, { photo: null, relief: 'anillas' }),
    ).rejects.toThrow('Canvas 2D no disponible')
    expect(env.canvases.length).toBeGreaterThan(0)
    for (const c of env.canvases) expect(c.width).toBe(0)
    expect(hoisted.logger.error).toHaveBeenCalledTimes(1)
  })
})
