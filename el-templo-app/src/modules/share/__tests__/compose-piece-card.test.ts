import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { composePieceCard } from '../compose-piece-card'
import {
  layoutPieceCard,
  PIECE_CARD,
  PIECE_RELIEFS,
  pieceCardFontSpecs,
} from '../piece-card-layout'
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
const RELIEFS: PieceRelief[] = ['anillas', 'barra', 'templo']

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
      y: PIECE_CARD.plain.bandTop,
      h: YEAR_LAYOUT.canvas.height - PIECE_CARD.plain.bandTop,
    })
    const label = ctx.texts.find((t) => t.text === 'USÁ EL CÓDIGO')
    expect(band?.seq).toBeLessThan(label?.seq ?? 0)
  })

  it('la invitación compacta dice «TE INVITO A EL TEMPLO» y no repite el beneficio en la franja', async () => {
    await composePieceCard(INVITATION, COMPACT_INVITE, { photo: null, relief: 'barra' })
    const calls = env.main().ctx.texts
    expect(calls.some((t) => t.text === 'TE INVITO A EL TEMPLO')).toBe(true)
    const inBand = calls.filter((t) => t.y > PIECE_CARD.plain.bandTop)
    expect(inBand.length).toBeGreaterThan(0)
    expect(inBand.some((t) => t.text === 'DE PRUEBA')).toBe(false)
    expect(inBand.some((t) => t.text === 'USÁ EL CÓDIGO')).toBe(true)
  })

  it('sin código ni cuenta no hay franja y la pieza igual sale', async () => {
    const blob = await composePieceCard(WEEK, NOTHING, { photo: null, relief: 'anillas' })
    expect(blob.size).toBeGreaterThan(0)
    expect(env.main().ctx.rects.some((r) => r.y === PIECE_CARD.plain.bandTop)).toBe(false)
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

// ─── con foto ────────────────────────────────────────────────────────────────

const PHOTO = 'data:image/jpeg;base64,AAAA'
const PHOTO_SURFACE: PieceSurface = { photo: true }
const WITH_PHOTO = { photo: PHOTO, relief: 'anillas' } as const

interface ShadowPass {
  text: string
  blur: number
  offsetY: number
}

/** Qué pasadas de texto manda el layout: dos con sombra para los datos, una sin sombra para la franja. */
function expectedPasses(elements: PieceElement[]): ShadowPass[] {
  return textElements(elements).flatMap((el) =>
    el.shadow
      ? [
          { text: el.text, blur: 42, offsetY: 6 },
          { text: el.text, blur: 6, offsetY: 3 },
        ]
      : [{ text: el.text, blur: 0, offsetY: 0 }],
  )
}

describe('composePieceCard con foto: la foto, el velo y el fundido', () => {
  it('carga la foto y el logo, y ningún relieve', async () => {
    await composePieceCard(WEEK, INVITE, WITH_PHOTO)
    expect(env.images.map((i) => i.src_).sort()).toEqual([PHOTO, YEAR_LAYOUT.logo.src].sort())
  })

  it('el fondo es el oscuro del año y la foto es lo primero que se dibuja encima', async () => {
    await composePieceCard(WEEK, INVITE, WITH_PHOTO)
    const ctx = env.main().ctx
    expect(ctx.rects[0]?.fillStyle).toBe(YEAR_PALETTE.dark)
    const photo = ctx.draws[0]
    expect((photo?.source as { src_: string }).src_).toBe(PHOTO)
    expect(photo?.seq).toBeGreaterThan(ctx.rects[0]?.seq ?? Infinity)
  })

  it('cubre el lienzo entero con un recorte 9:16 de la foto, sin filtro', async () => {
    await composePieceCard(WEEK, INVITE, WITH_PHOTO)
    const photo = env.main().ctx.draws[0]
    const [sx = 0, sy = 0, sw = 0, sh = 0, dx, dy, dw, dh] = photo?.args ?? []
    expect([dx, dy, dw, dh]).toEqual([0, 0, 1080, 1920])
    expect(sw / sh).toBeCloseTo(1080 / 1920, 6)
    // El recorte nunca se sale de la imagen de 1200 x 1600.
    expect(sx).toBeGreaterThanOrEqual(0)
    expect(sy).toBeGreaterThanOrEqual(0)
    expect(sx + sw).toBeLessThanOrEqual(1200 + 1e-6)
    expect(sy + sh).toBeLessThanOrEqual(1600 + 1e-6)
    expect(photo?.filter).toBe('none')
    expect(photo?.composite).toBe('source-over')
  })

  it('crea tres degradés verticales (velo, fundido y oscurecido del título) con las paradas del layout, después de la foto y antes de todo texto', async () => {
    await composePieceCard(WEEK, INVITE, WITH_PHOTO)
    const ctx = env.main().ctx
    const expected = layoutOf(WEEK, INVITE, PHOTO_SURFACE).elements.flatMap((el) =>
      el.kind === 'gradient' ? [el] : [],
    )
    expect(expected).toHaveLength(3)
    expect(ctx.gradients).toHaveLength(3)
    ctx.gradients.forEach((gradient, index) => {
      const el = expected[index]
      expect(gradient.args).toEqual([0, el?.y, 0, (el?.y ?? 0) + (el?.height ?? 0)])
      expect(gradient.stops).toEqual(el?.stops.map((s) => [s.offset, s.color]))
    })
    const firstText = Math.min(...ctx.texts.map((t) => t.seq))
    const photoSeq = ctx.draws[0]?.seq ?? Infinity
    const filled = ctx.rects.filter((r) => typeof r.fillStyle === 'object')
    expect(filled).toHaveLength(3)
    for (const rect of filled) {
      expect(rect.seq).toBeGreaterThan(photoSeq)
      expect(rect.seq).toBeLessThan(firstText)
    }
  })

  it('cada degradé se pinta en la caja del layout', async () => {
    await composePieceCard(WEEK, INVITE, WITH_PHOTO)
    const expected = layoutOf(WEEK, INVITE, PHOTO_SURFACE).elements.flatMap((el) =>
      el.kind === 'gradient' ? [el] : [],
    )
    const filled = env.main().ctx.rects.filter((r) => typeof r.fillStyle === 'object')
    filled.forEach((rect, index) => {
      const el = expected[index]
      expect([rect.x, rect.y, rect.w, rect.h]).toEqual([el?.x, el?.y, el?.width, el?.height])
    })
  })

  it('con un base64 pelado (sin «data:») también compone', async () => {
    const blob = await composePieceCard(WEEK, INVITE, { photo: 'AAAA', relief: 'anillas' })
    expect(blob.type).toBe('image/jpeg')
    expect(env.images.some((i) => i.src_ === PHOTO)).toBe(true)
  })

  it('la invitación también compone con foto', async () => {
    await composePieceCard(INVITATION, COMPACT_INVITE, WITH_PHOTO)
    expect(textsOf()).toContain('TE INVITO A EL TEMPLO')
  })

  it('no toca ningún filtro: ni el de los relieves ni el de la foto', async () => {
    await composePieceCard(WEEK, INVITE, WITH_PHOTO)
    for (const canvas of env.canvases) {
      for (const draw of canvas.ctx.draws) expect(draw.filter).toBe('none')
    }
  })
})

describe('composePieceCard con foto: sombras', () => {
  it('los datos se dibujan dos veces (sombra ancha y fina) y la franja una vez sin sombra', async () => {
    await composePieceCard(WEEK, INVITE, WITH_PHOTO)
    const drawn = env.main().ctx.texts.map((t) => ({
      text: t.text,
      blur: t.shadowBlur,
      offsetY: t.shadowOffsetY,
    }))
    expect(drawn).toEqual(expectedPasses(layoutOf(WEEK, INVITE, PHOTO_SURFACE).elements))
  })

  it('«MI SEMANA» sale con la sombra ancha primero y la fina después', async () => {
    await composePieceCard(WEEK, INVITE, WITH_PHOTO)
    const passes = env.main().ctx.texts.filter((t) => t.text === 'MI SEMANA')
    expect(passes).toHaveLength(2)
    expect(passes.map((t) => [t.shadowBlur, t.shadowOffsetY])).toEqual([
      [42, 6],
      [6, 3],
    ])
    expect(passes.map((t) => t.shadowColor)).toEqual(['rgba(0, 0, 0, .6)', 'rgba(0, 0, 0, .7)'])
    expect(passes[0]?.x).toBe(passes[1]?.x)
    expect(passes[0]?.y).toBe(passes[1]?.y)
  })

  it('los textos de la franja del código salen una sola vez y sin sombra', async () => {
    await composePieceCard(WEEK, INVITE, WITH_PHOTO)
    for (const word of ['USÁ EL CÓDIGO', 'AB-7K2Q']) {
      const passes = env.main().ctx.texts.filter((t) => t.text === word)
      expect(passes).toHaveLength(1)
      expect(passes[0]?.shadowBlur).toBe(0)
    }
  })

  it('la línea fina de la franja se pinta con el color claro de la foto', async () => {
    await composePieceCard(WEEK, INVITE, WITH_PHOTO)
    const fine = env.main().ctx.rects.filter((r) => r.fillStyle === YEAR_PALETTE.photoRule)
    expect(fine.length).toBeGreaterThan(0)
  })

  it('el logo se pega con su sombra, teñido de crema, y nada más lleva sombra en las imágenes', async () => {
    await composePieceCard(WEEK, INVITE, WITH_PHOTO)
    const ctx = env.main().ctx
    const logo = ctx.draws[1]
    expect(logo?.shadowBlur).toBe(9)
    expect(logo?.shadowOffsetY).toBe(3)
    expect(logo?.shadowColor).toBe('rgba(0, 0, 0, .55)')
    expect(ctx.draws[0]?.shadowBlur).toBe(0)
    const tint = (env.canvases[1] as FakeCanvas).ctx.rects.find((r) => r.composite === 'source-in')
    expect(tint?.fillStyle).toBe(YEAR_PALETTE.photoCream)
  })

  it('la sombra no se filtra: al terminar el contexto quedó sin sombra', async () => {
    await composePieceCard(WEEK, INVITE, WITH_PHOTO)
    expect(env.main().ctx.shadowBlur).toBe(0)
    expect(env.main().ctx.shadowOffsetY).toBe(0)
  })

  it('sin foto no hay sombra en ninguna pasada ni en el logo', async () => {
    await composePieceCard(WEEK, INVITE, { photo: null, relief: 'barra' })
    const ctx = env.main().ctx
    for (const draw of ctx.draws) expect(draw.shadowBlur).toBe(0)
    for (const text of ctx.texts) expect(text.shadowBlur).toBe(0)
  })

  it('con la invitación, el sobretítulo y el número también llevan las dos pasadas', async () => {
    await composePieceCard(INVITATION, COMPACT_INVITE, WITH_PHOTO)
    const drawn = env.main().ctx.texts.map((t) => ({
      text: t.text,
      blur: t.shadowBlur,
      offsetY: t.shadowOffsetY,
    }))
    expect(drawn).toEqual(
      expectedPasses(layoutOf(INVITATION, COMPACT_INVITE, PHOTO_SURFACE).elements),
    )
  })
})

// ─── cuando algo no carga ────────────────────────────────────────────────────

describe('composePieceCard: cuando algo no carga', () => {
  it('si la foto no carga rechaza con un mensaje claro que no trae la foto', async () => {
    env.failing = ['data:']
    const error = await composePieceCard(WEEK, INVITE, WITH_PHOTO).catch((err: unknown) => err)
    expect(error).toBeInstanceOf(Error)
    expect((error as Error).message).toBe('No se pudo leer la foto elegida')
    expect((error as Error).message).not.toContain('AAAA')
  })

  it('si la foto no carga, el log no recibe la foto, el código ni los textos de la pieza', async () => {
    env.failing = ['data:']
    await expect(composePieceCard(WEEK, INVITE, WITH_PHOTO)).rejects.toThrow()
    expect(hoisted.logger.error).toHaveBeenCalledTimes(1)
    const logged = JSON.stringify(hoisted.logger.error.mock.calls)
    expect(logged).not.toContain('AAAA')
    expect(logged).not.toContain('base64')
    expect(logged).not.toContain(INVITE.code ?? 'sin-codigo')
    for (const word of ['MI SEMANA', 'SESIONES', 'DOMINADAS']) expect(logged).not.toContain(word)
    expect(hoisted.logger.error.mock.calls[0]?.[1]).toEqual({
      error: 'No se pudo leer la foto elegida',
      kind: 'period',
      photo: true,
    })
  })

  it('si la foto no carga, suelta los canvas y las imágenes', async () => {
    env.failing = ['data:']
    await expect(composePieceCard(WEEK, INVITE, WITH_PHOTO)).rejects.toThrow()
    for (const c of env.canvases) {
      expect(c.width).toBe(0)
      expect(c.height).toBe(0)
    }
    expect(env.images.every((i) => i.released || i.src_ === PHOTO)).toBe(true)
  })

  it('si el relieve no carga, rechaza con un mensaje propio y no entrega ninguna imagen (UAT 15)', async () => {
    env.failing = ['bars-open']
    const error = await composePieceCard(WEEK, INVITE, { photo: null, relief: 'anillas' }).catch(
      (err: unknown) => err,
    )
    expect(error).toBeInstanceOf(Error)
    expect((error as Error).message).toBe('No se pudo cargar el relieve')
    // Ni la dirección del archivo ni nada de la pieza viajan en el mensaje.
    expect((error as Error).message).not.toContain('bars-open')
    expect(hoisted.logger.warn).not.toHaveBeenCalled()
    expect(hoisted.logger.error).toHaveBeenCalledTimes(1)
    expect(hoisted.logger.error.mock.calls[0]?.[1]).toEqual({
      error: 'No se pudo cargar el relieve',
      kind: 'period',
      photo: false,
    })
  })

  it.each([
    ['sin foto', { photo: null, relief: 'templo' }],
    ['con foto', WITH_PHOTO],
  ] as const)(
    'si el logo no carga %s, rechaza con un mensaje propio (UAT 15)',
    async (_name, options) => {
      env.failing = ['el-templo.png']
      const error = await composePieceCard(WEEK, INVITE, options).catch((err: unknown) => err)
      expect(error).toBeInstanceOf(Error)
      expect((error as Error).message).toBe('No se pudo cargar el logo')
      expect((error as Error).message).not.toContain('el-templo.png')
      expect(hoisted.logger.warn).not.toHaveBeenCalled()
      expect(hoisted.logger.error).toHaveBeenCalledTimes(1)
    },
  )

  it('si el relieve o el logo no cargan, el log no lleva el código, los textos ni la foto', async () => {
    for (const failing of [['bars-open'], ['el-templo.png']]) {
      hoisted.logger.error.mockClear()
      env.failing = failing
      await expect(
        composePieceCard(WEEK, INVITE, { photo: null, relief: 'anillas' }),
      ).rejects.toThrow()
      const logged = JSON.stringify(hoisted.logger.error.mock.calls)
      expect(logged).not.toContain('AB-7K2Q')
      expect(logged).not.toContain('MI SEMANA')
      expect(logged).not.toContain('bars-open')
      expect(logged).not.toContain('el-templo.png')
    }
    env.failing = ['el-templo.png']
    hoisted.logger.error.mockClear()
    await expect(composePieceCard(WEEK, INVITE, WITH_PHOTO)).rejects.toThrow()
    const logged = JSON.stringify(hoisted.logger.error.mock.calls)
    expect(logged).not.toContain('AAAA')
    expect(logged).not.toContain('base64')
  })

  it.each([
    ['el relieve', ['bars-open'], { photo: null, relief: 'anillas' }],
    ['el logo sin foto', ['el-templo.png'], { photo: null, relief: 'anillas' }],
    ['el logo con foto', ['el-templo.png'], WITH_PHOTO],
  ] as const)(
    'si no carga %s, suelta todos los canvas y las imágenes',
    async (_n, failing, options) => {
      env.failing = [...failing]
      await expect(composePieceCard(WEEK, INVITE, options)).rejects.toThrow()
      expect(env.canvases.length).toBeGreaterThan(0)
      for (const c of env.canvases) {
        expect(c.width).toBe(0)
        expect(c.height).toBe(0)
      }
      // La imagen que no cargó nunca llegó a la lista de recursos: las demás se sueltan todas.
      expect(env.images.every((i) => i.released || failing.some((f) => i.src_.includes(f)))).toBe(
        true,
      )
    },
  )

  it('si no cargan ni el relieve ni el logo, rechaza (primero el relieve, que va antes)', async () => {
    env.failing = ['bars-open', 'el-templo.png']
    await expect(
      composePieceCard(WEEK, INVITE, { photo: null, relief: 'anillas' }),
    ).rejects.toThrow('No se pudo cargar el relieve')
  })

  it('un reintento con los recursos de vuelta compone bien (el error no deja nada pegado)', async () => {
    env.failing = ['bars-open']
    await expect(
      composePieceCard(WEEK, INVITE, { photo: null, relief: 'anillas' }),
    ).rejects.toThrow()
    env.failing = []
    const blob = await composePieceCard(WEEK, INVITE, { photo: null, relief: 'anillas' })
    expect(blob.type).toBe('image/jpeg')
  })

  it('si el navegador no exporta el JPEG rechaza, registra y suelta todo', async () => {
    env.blobIsNull = true
    await expect(composePieceCard(WEEK, INVITE, WITH_PHOTO)).rejects.toThrow('toBlob')
    expect(hoisted.logger.error).toHaveBeenCalledTimes(1)
    for (const c of env.canvases) {
      expect(c.width).toBe(0)
      expect(c.height).toBe(0)
    }
    expect(env.images.every((i) => i.released)).toBe(true)
  })

  it('con foto, al terminar bien también suelta la foto, el logo y todos los canvas', async () => {
    await composePieceCard(WEEK, INVITE, WITH_PHOTO)
    expect(env.images).toHaveLength(2)
    expect(env.images.every((i) => i.released)).toBe(true)
    for (const c of env.canvases) {
      expect(c.width).toBe(0)
      expect(c.height).toBe(0)
    }
  })
})

// ─── la foto no sale del teléfono ────────────────────────────────────────────

describe('composePieceCard: la foto no sale del teléfono', () => {
  it('no hace ningún pedido de red, con foto ni sin foto', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    vi.stubGlobal('XMLHttpRequest', fetchSpy)
    await composePieceCard(WEEK, INVITE, WITH_PHOTO)
    await composePieceCard(WEEK, INVITE, { photo: null, relief: 'anillas' })
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('no dibuja direcciones web ni código QR en ningún texto', async () => {
    await composePieceCard(WEEK, INVITE, WITH_PHOTO)
    await composePieceCard(INVITATION, COMPACT_INVITE, { photo: null, relief: 'barra' })
    for (const canvas of env.canvases) {
      for (const drawn of textsOf(canvas)) expect(drawn).not.toMatch(/https?:|www\.|\.com|\.ar/i)
    }
  })
})
