import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { coinDataUrl } from '../achievement-coin'
import { composePieceCard } from '../compose-piece-card'
import { layoutPieceCard, PIECE_RELIEFS } from '../piece-card-layout'
import type { PieceCardLayout, PieceSurface, PieceSvgElement } from '../piece-card-layout'
import { pieceCardOf } from '../piece-copy'
import type { PieceCard } from '../piece-copy'
import type { PieceSpec } from '../types'
import { YEAR_LAYOUT } from '../year-layout'
import { createFakeCanvasEnv, fakeMeasure } from './helpers/fake-canvas'
import type { FakeDrawCall } from './helpers/fake-canvas'
import { INVITE } from './helpers/piece-layout-helpers'

// Fase 226, plan 14: `composePieceCard` dibuja la pieza de hazaña (halo, moneda y contramarca como
// imágenes SVG, más el relieve, el logo y los textos). Navegador simulado: prueba qué se dibuja, en
// qué orden, que una moneda que no carga no deje una imagen a medias y que todo se suelte.

const hoisted = vi.hoisted(() => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

vi.mock('src/utils/logger', () => ({ createLogger: () => hoisted.logger }))

const env = createFakeCanvasEnv()

/** Tamaño que tenía cada imagen en el momento de asignarle la dirección (WebKit lo necesita antes). */
let sizesAtSrc: { src: string; width: number; height: number }[] = []

beforeEach(() => {
  for (const fn of Object.values(hoisted.logger)) fn.mockClear()
  env.install()
  sizesAtSrc = []
  const Base = Image as unknown as new () => { width: number; height: number }
  // Un proxy anota el tamaño del elemento justo cuando se le asigna la dirección.
  class RecordingImage {
    constructor() {
      return new Proxy(new Base(), {
        set(target, prop, value: unknown): boolean {
          if (prop === 'src' && typeof value === 'string') {
            sizesAtSrc.push({ src: value, width: target.width, height: target.height })
          }
          return Reflect.set(target, prop, value)
        },
      })
    }
  }
  vi.stubGlobal('Image', RecordingImage)
})

afterEach(() => {
  env.uninstall()
})

const SOLID: PieceSurface = { photo: false, relief: 'anillas' }
const OPTIONS = { photo: null, relief: 'anillas' } as const
const PHOTO = 'data:image/jpeg;base64,AAAA'

function achievementCard(ref: number, value: string, unit: string): PieceCard {
  const spec: PieceSpec = {
    key: { kind: 'achievement', ref },
    content: { kicker: 'X', hero: { value, unit }, exercises: [], messageLead: 'Mirá' },
    invite: INVITE,
    auraOffer: null,
  }
  const card = pieceCardOf(spec)
  expect(card.kind).toBe('achievement')
  return card
}

const SESSIONS = achievementCard(2000100, '100', 'SESIONES\nEN EL TEMPLO')
const PODIUM = achievementCard(4261130, '2', 'PODIO\nDE LA SEMANA')

function layoutOf(card: PieceCard, surface: PieceSurface = SOLID): PieceCardLayout {
  return layoutPieceCard(card, INVITE, surface, fakeMeasure)
}

const svgsOf = (layout: PieceCardLayout): PieceSvgElement[] =>
  layout.elements.filter((e): e is PieceSvgElement => e.kind === 'svg')

const isSvgDraw = (draw: FakeDrawCall): boolean =>
  (draw.source as { src_?: string }).src_?.startsWith('data:image/svg+xml') === true

describe('la pieza de hazaña: qué se carga', () => {
  it('sesiones: el relieve, el logo y tres SVG (halo, moneda, contramarca)', async () => {
    const blob = await composePieceCard(SESSIONS, INVITE, OPTIONS)
    expect(blob.type).toBe('image/jpeg')
    const sources = env.images.map((i) => i.src_)
    expect(sources.filter((s) => s.includes(PIECE_RELIEFS.anillas.src))).toHaveLength(1)
    expect(sources.filter((s) => s.includes(YEAR_LAYOUT.logo.src))).toHaveLength(1)
    const svgs = sources.filter((s) => s.startsWith('data:image/svg+xml'))
    expect(svgs).toHaveLength(3)
    expect(sources).toHaveLength(5)
  })

  it('cada SVG es el del layout, como data URL (la moneda sale de la misma fuente que la pantalla)', async () => {
    await composePieceCard(SESSIONS, INVITE, OPTIONS)
    const expected = svgsOf(layoutOf(SESSIONS)).map((el) => coinDataUrl(el.svg))
    const loaded = env.images.map((i) => i.src_).filter((s) => s.startsWith('data:image/svg+xml'))
    expect(loaded).toEqual(expected)
  })

  it('el podio pide dos SVG (halo y moneda), sin contramarca', async () => {
    await composePieceCard(PODIUM, INVITE, OPTIONS)
    const svgs = env.images.map((i) => i.src_).filter((s) => s.startsWith('data:image/svg+xml'))
    expect(svgs).toHaveLength(2)
    expect(env.images).toHaveLength(4)
  })

  it('cada SVG se carga con el ancho y el alto de su caja ya puestos (WebKit)', async () => {
    await composePieceCard(SESSIONS, INVITE, OPTIONS)
    const els = svgsOf(layoutOf(SESSIONS))
    const sized = sizesAtSrc.filter((s) => s.src.startsWith('data:image/svg+xml'))
    expect(sized.map((s) => [s.width, s.height])).toEqual(els.map((el) => [el.width, el.height]))
  })
})

describe('la pieza de hazaña: qué se dibuja', () => {
  it('dibuja cada SVG en la caja del layout: x, y, ancho y alto', async () => {
    await composePieceCard(SESSIONS, INVITE, OPTIONS)
    const els = svgsOf(layoutOf(SESSIONS))
    const draws = env.main().ctx.draws.filter(isSvgDraw)
    expect(els).toHaveLength(3)
    expect(draws.map((d) => d.args)).toEqual(els.map((el) => [el.x, el.y, el.width, el.height]))
  })

  it('el podio dibuja solo el halo y la moneda', async () => {
    await composePieceCard(PODIUM, INVITE, OPTIONS)
    const els = svgsOf(layoutOf(PODIUM))
    const draws = env.main().ctx.draws.filter(isSvgDraw)
    expect(draws.map((d) => d.args)).toEqual(els.map((el) => [el.x, el.y, el.width, el.height]))
    expect(draws).toHaveLength(2)
  })

  it('el orden es el del layout: relieve, halo, moneda, contramarca, su texto y el logo', async () => {
    await composePieceCard(SESSIONS, INVITE, OPTIONS)
    const ctx = env.main().ctx
    const [relief, halo, coin, mark, logo] = ctx.draws
    expect(ctx.draws).toHaveLength(5)
    expect(isSvgDraw(halo as FakeDrawCall)).toBe(true)
    expect(isSvgDraw(coin as FakeDrawCall)).toBe(true)
    expect(isSvgDraw(mark as FakeDrawCall)).toBe(true)
    expect(isSvgDraw(relief as FakeDrawCall)).toBe(false)
    expect(isSvgDraw(logo as FakeDrawCall)).toBe(false)
    const seqs = ctx.draws.map((d) => d.seq)
    expect(seqs).toEqual([...seqs].sort((a, b) => a - b))
    // El número de la contramarca se escribe después de la moneda y de su fondo.
    const markText = ctx.texts.find((t) => t.text === '100' && t.font.includes('90'))
    expect(markText).toBeDefined()
    expect(markText?.seq).toBeGreaterThan((mark as FakeDrawCall).seq)
  })

  it('los textos del layout se dibujan en su orden, sin sombra', async () => {
    await composePieceCard(SESSIONS, INVITE, OPTIONS)
    const expected = layoutOf(SESSIONS).elements.flatMap((el) => (el.kind === 'text' ? [el] : []))
    const texts = env.main().ctx.texts
    expect(texts.map((t) => t.text)).toEqual(expected.map((el) => el.text))
    for (const t of texts) expect(t.shadowBlur).toBe(0)
  })

  it('las imágenes SVG se pegan sin filtro, sin sombra y sin transparencia', async () => {
    await composePieceCard(SESSIONS, INVITE, OPTIONS)
    for (const draw of env.main().ctx.draws.filter(isSvgDraw)) {
      expect(draw.filter).toBe('none')
      expect(draw.shadowBlur).toBe(0)
      expect(draw.alpha).toBe(1)
      expect(draw.composite).toBe('source-over')
    }
  })

  it('con una foto en las opciones, la hazaña dibuja la foto, sin relieve ni halo', async () => {
    await composePieceCard(SESSIONS, INVITE, { photo: PHOTO, relief: 'anillas' })
    const sources = env.images.map((i) => i.src_)
    expect(sources.filter((s) => s === PHOTO)).toHaveLength(1)
    expect(sources.some((s) => s.includes(PIECE_RELIEFS.anillas.src))).toBe(false)
    // La foto, el logo, la moneda y la contramarca.
    expect(sources).toHaveLength(4)
    expect(env.main().ctx.gradients).toHaveLength(3)
  })
})

describe('la pieza de hazaña: cuando algo no carga', () => {
  it('si la moneda no carga, rechaza con un mensaje propio y no entrega ninguna imagen', async () => {
    const coin = svgsOf(layoutOf(SESSIONS))[1]
    if (coin === undefined) throw new Error('el layout no trae moneda')
    env.failing = [coinDataUrl(coin.svg)]
    const error = await composePieceCard(SESSIONS, INVITE, OPTIONS).catch((err: unknown) => err)
    expect(error).toBeInstanceOf(Error)
    expect((error as Error).message).toBe('No se pudo cargar la moneda')
    expect((error as Error).message).not.toContain('svg')
  })

  it.each([
    ['el halo', 0],
    ['la moneda', 1],
    ['la contramarca', 2],
  ])('si no carga %s, el log no lleva el SVG ni el contenido de la pieza', async (_name, index) => {
    const el = svgsOf(layoutOf(SESSIONS))[index]
    if (el === undefined) throw new Error('el layout no trae el SVG')
    env.failing = [coinDataUrl(el.svg)]
    await expect(composePieceCard(SESSIONS, INVITE, OPTIONS)).rejects.toThrow(
      'No se pudo cargar la moneda',
    )
    expect(hoisted.logger.error).toHaveBeenCalledTimes(1)
    expect(hoisted.logger.error.mock.calls[0]?.[1]).toEqual({
      error: 'No se pudo cargar la moneda',
      kind: 'achievement',
      photo: false,
    })
    const logged = JSON.stringify(hoisted.logger.error.mock.calls)
    expect(logged).not.toContain('<svg')
    expect(logged).not.toContain('%3Csvg')
    expect(logged).not.toContain('image/svg')
    expect(logged).not.toContain('SESIONES')
    expect(logged).not.toContain(INVITE.code ?? 'sin-codigo')
  })

  it('si la moneda no carga, suelta todas las imágenes cargadas y deja en 0 los canvas', async () => {
    const coin = svgsOf(layoutOf(SESSIONS))[1]
    if (coin === undefined) throw new Error('el layout no trae moneda')
    const failing = coinDataUrl(coin.svg)
    env.failing = [failing]
    await expect(composePieceCard(SESSIONS, INVITE, OPTIONS)).rejects.toThrow()
    expect(env.images.length).toBeGreaterThan(2)
    expect(env.images.every((i) => i.released || i.src_ === failing)).toBe(true)
    for (const c of env.canvases) {
      expect(c.width).toBe(0)
      expect(c.height).toBe(0)
    }
  })

  it('si falla el relieve o el logo con la hazaña, mantiene su mensaje propio', async () => {
    env.failing = ['bars-open']
    await expect(composePieceCard(SESSIONS, INVITE, OPTIONS)).rejects.toThrow(
      'No se pudo cargar el relieve',
    )
    env.failing = ['el-templo.png']
    await expect(composePieceCard(SESSIONS, INVITE, OPTIONS)).rejects.toThrow(
      'No se pudo cargar el logo',
    )
  })

  it('un reintento con la moneda de vuelta compone bien', async () => {
    env.failing = ['image/svg+xml']
    await expect(composePieceCard(SESSIONS, INVITE, OPTIONS)).rejects.toThrow()
    env.failing = []
    const blob = await composePieceCard(SESSIONS, INVITE, OPTIONS)
    expect(blob.type).toBe('image/jpeg')
  })

  it('al terminar bien suelta todas las imágenes y todos los canvas', async () => {
    await composePieceCard(SESSIONS, INVITE, OPTIONS)
    expect(env.images).toHaveLength(5)
    expect(env.images.every((i) => i.released)).toBe(true)
    for (const c of env.canvases) {
      expect(c.width).toBe(0)
      expect(c.height).toBe(0)
    }
  })

  it('si el navegador no exporta el JPEG rechaza y suelta las monedas igual', async () => {
    env.blobIsNull = true
    await expect(composePieceCard(SESSIONS, INVITE, OPTIONS)).rejects.toThrow('toBlob')
    expect(env.images.every((i) => i.released)).toBe(true)
  })
})
