import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { composePieceCutout } from '../compose-piece-card'
import {
  PIECE_CARD,
  PIECE_RELIEFS,
  PIECE_RELIEF_IDS,
  layoutPieceCard,
  stickerPlateOf,
} from '../piece-card-layout'
import type { PieceCardLayout, PieceSvgElement, PieceTextElement } from '../piece-card-layout'
import { periodCard, pieceCardOf, plainCard } from '../piece-copy'
import type { PieceCard } from '../piece-copy'
import type { PieceInvite } from '../types'
import { YEAR_LAYOUT } from '../year-layout'
import { createFakeCanvasEnv, fakeMeasure } from './helpers/fake-canvas'
import { FOUR, INVITE, NOTHING, NO_CODE } from './helpers/piece-layout-helpers'

// Fase 232, plan 01 (D-05): el sticker suelto. Un PNG del tamaño de la placa, transparente fuera de
// ella, con los datos de la pieza «con foto». Navegador simulado: prueba qué se dibuja y dónde.

const hoisted = vi.hoisted(() => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))
vi.mock('src/utils/logger', () => ({ createLogger: () => hoisted.logger }))

const env = createFakeCanvasEnv()
beforeEach(() => {
  for (const fn of Object.values(hoisted.logger)) fn.mockClear()
  env.install()
})
afterEach(() => env.uninstall())

const achievement = (ref: number, value: string, unit: string): PieceCard =>
  pieceCardOf({
    key: { kind: 'achievement', ref },
    content: { kicker: 'X', hero: { value, unit }, exercises: [], messageLead: 'Mirá' },
    invite: INVITE,
    auraOffer: null,
  })

const WEEK: PieceCard = periodCard('week', 4, FOUR)
const ACHIEVEMENTS: [string, PieceCard][] = [
  ['hazaña de sesiones', achievement(2000100, '100', 'SESIONES\nEN EL TEMPLO')],
  ['hazaña de antigüedad', achievement(1000024, '2', 'AÑOS\nEN EL TEMPLO')],
  ['hazaña de especiales', achievement(3000005, '5', 'ACTIVIDADES\nESPECIALES')],
  ['hazaña de podio', achievement(4261130, '1', 'PODIO\nDE LA SEMANA')],
]
const CARDS: [string, PieceCard][] = [
  ['semana', WEEK],
  ['mes', periodCard('month', 12, FOUR)],
  [
    'invitación',
    plainCard('Te invito a El Templo', { value: '3', unit: 'sesiones gratis\nde prueba' }),
  ],
  ...ACHIEVEMENTS,
]
const INVITES: [string, PieceInvite][] = [
  ['con código', INVITE],
  ['sin código', NO_CODE],
  ['sin código ni cuenta', NOTHING],
]
const EVERY: [string, string, PieceCard, PieceInvite][] = CARDS.flatMap(([name, card]) =>
  INVITES.map(([inviteName, invite]): [string, string, PieceCard, PieceInvite] => [
    name,
    inviteName,
    card,
    invite,
  ]),
)

const layoutOf = (card: PieceCard, invite: PieceInvite = INVITE): PieceCardLayout =>
  layoutPieceCard(card, invite, { photo: true }, fakeMeasure)

const textsOf = (layout: PieceCardLayout): PieceTextElement[] =>
  layout.elements.filter((e): e is PieceTextElement => e.kind === 'text')

/** Lo que se escribió, sin las pasadas repetidas de la sombra. */
const drawnTexts = (): string[] => [...new Set(env.main().ctx.texts.map((t) => t.text))]

describe('stickerPlateOf', () => {
  it('las medidas aprobadas: 60 de aire y de radio, #2e2925 al 82 %', () => {
    expect(PIECE_CARD.sticker).toEqual({ pad: 60, radius: 60, color: '#2e2925', alpha: 0.82 })
  })

  it.each(EVERY)('%s, %s: la columna más 60 por lado, de los datos al pie', (_n, _i, card, inv) => {
    const layout = layoutOf(card, inv)
    const plate = stickerPlateOf(layout)
    expect(plate.x).toBe(12)
    expect(plate.width).toBe(1056)
    expect(plate.y).toBeCloseTo(layout.dataTop - 60, 6)
    const bottom = layout.band?.bottom ?? layout.dataBottom
    expect(plate.y + plate.height).toBeCloseTo(bottom + 60, 6)
    expect(plate.radius).toBe(60)
    expect(plate.color).toBe('rgba(46, 41, 37, 0.82)')
  })

  it('con franja termina bajo su pie y sin franja bajo los datos', () => {
    const withBand = layoutOf(WEEK)
    const none = layoutOf(WEEK, NOTHING)
    expect(withBand.band).not.toBeNull()
    expect(none.band).toBeNull()
    expect(stickerPlateOf(withBand).height).toBeGreaterThan(stickerPlateOf(none).height)
  })
})

describe('composePieceCutout: el PNG de la placa', () => {
  it.each(EVERY)(
    '%s, %s: PNG del tamaño de la placa, no de la pieza',
    async (_n, _i, card, inv) => {
      const blob = await composePieceCutout(card, inv)
      expect(blob.type).toBe('image/png')
      expect(env.main().toBlobArgs?.type).toBe('image/png')
      const plate = stickerPlateOf(layoutOf(card, inv))
      expect(env.main().blobSize).toEqual({
        width: Math.round(plate.width),
        height: Math.round(plate.height),
      })
      expect(env.main().blobSize?.height).toBeLessThan(YEAR_LAYOUT.canvas.height)
    },
  )

  it('lo primero que se pinta es la placa redondeada, trazada con arcTo', async () => {
    await composePieceCutout(WEEK, INVITE)
    const ctx = env.main().ctx
    expect(ctx.fills).toHaveLength(1)
    const [plate] = ctx.fills
    const size = env.main().blobSize as { width: number; height: number }
    expect(plate?.fillStyle).toBe('rgba(46, 41, 37, 0.82)')
    expect(plate?.path.map((p) => p.op)).toEqual([
      'moveTo',
      'arcTo',
      'arcTo',
      'arcTo',
      'arcTo',
      'closePath',
    ])
    expect(plate?.path[0]?.args).toEqual([60, 0])
    expect(plate?.path.slice(1, 5).map((p) => p.args)).toEqual([
      [size.width, 0, size.width, size.height, 60],
      [size.width, size.height, 0, size.height, 60],
      [0, size.height, 0, 0, 60],
      [0, 0, size.width, 0, 60],
    ])
    const others = [...ctx.draws, ...ctx.texts, ...ctx.rects].map((c) => c.seq)
    expect(others.length).toBeGreaterThan(5)
    expect(Math.min(...others)).toBeGreaterThan(plate?.seq ?? Infinity)
  })

  it.each(EVERY)(
    '%s, %s: sin degradés, foto ni relieve, y sin relleno del lienzo (esquinas transparentes)',
    async (_n, _i, card, inv) => {
      await composePieceCutout(card, inv)
      const ctx = env.main().ctx
      expect(ctx.gradients).toHaveLength(0)
      const reliefs = PIECE_RELIEF_IDS.map((id) => PIECE_RELIEFS[id].src)
      for (const img of env.images) {
        expect(img.src_.startsWith('data:image/jpeg')).toBe(false)
        expect(reliefs.some((src) => img.src_.includes(src))).toBe(false)
      }
      // Los únicos rectángulos son las líneas finas: ninguno tapa la placa.
      for (const rect of ctx.rects) expect(rect.h).toBeLessThan(10)
    },
  )

  it.each(EVERY)('%s, %s: los mismos textos que la pieza con foto', async (_n, _i, card, inv) => {
    await composePieceCutout(card, inv)
    const expected = [...new Set(textsOf(layoutOf(card, inv)).map((t) => t.text))]
    expect(expected.length).toBeGreaterThan(2)
    expect(drawnTexts()).toEqual(expected)
  })

  it.each(CARDS)(
    '%s: cada texto cae dentro de la placa, corrido a su esquina',
    async (_n, card) => {
      await composePieceCutout(card, INVITE)
      const plate = stickerPlateOf(layoutOf(card))
      const size = env.main().blobSize as { width: number; height: number }
      const first = textsOf(layoutOf(card))[0] as PieceTextElement
      const drawn = env.main().ctx.texts.find((t) => t.text === first.text)
      expect(drawn?.y).toBeCloseTo(first.y - plate.y, 6)
      for (const t of env.main().ctx.texts) {
        // Los alineados a la derecha se dibujan desde su borde izquierdo: todo queda adentro.
        expect(t.x, t.text).toBeGreaterThanOrEqual(0)
        expect(t.x + t.width, t.text).toBeLessThanOrEqual(size.width)
        expect(t.y, t.text).toBeGreaterThan(0)
        expect(t.y, t.text).toBeLessThan(size.height)
      }
    },
  )

  it.each(ACHIEVEMENTS)('%s: la medalla entera queda dentro de la placa', async (_n, card) => {
    await composePieceCutout(card, INVITE)
    const layout = layoutOf(card)
    const svgs = layout.elements.filter((e): e is PieceSvgElement => e.kind === 'svg')
    const draws = env
      .main()
      .ctx.draws.filter((d) =>
        (d.source as { src_?: string }).src_?.startsWith('data:image/svg+xml'),
      )
    expect(draws).toHaveLength(svgs.length)
    const size = env.main().blobSize as { width: number; height: number }
    for (const draw of draws) {
      const [x = 0, y = 0, width = 0, height = 0] = draw.args
      expect(x + draw.offset.x).toBeGreaterThanOrEqual(0)
      expect(y + draw.offset.y).toBeGreaterThanOrEqual(0)
      expect(x + draw.offset.x + width).toBeLessThanOrEqual(size.width)
      expect(y + draw.offset.y + height).toBeLessThanOrEqual(size.height)
    }
    expect(draws[0]?.args[2]).toBe(PIECE_CARD.achievement.photo.coinSize)
  })

  it.each(CARDS)('%s: con el código oculto no aparece en ningún texto', async (_n, card) => {
    const code = INVITE.code as string
    await composePieceCutout(card, { ...INVITE, code: null })
    expect(env.main().ctx.texts.length).toBeGreaterThan(2)
    for (const t of env.main().ctx.texts) expect(t.text).not.toContain(code)
  })
})

describe('composePieceCutout: cuando algo falla', () => {
  const sessions = ACHIEVEMENTS[0]?.[1] as PieceCard

  it.each([
    ['el logo', 'el-templo.png', 'No se pudo cargar el logo'],
    ['la moneda', 'data:image/svg+xml', 'No se pudo cargar la moneda'],
  ])('si no carga %s rechaza y suelta imágenes y lienzos', async (_n, failing, message) => {
    env.failing = [failing]
    await expect(composePieceCutout(sessions, INVITE)).rejects.toThrow(message)
    expect(env.images.every((i) => i.released || i.src_.includes(failing))).toBe(true)
    for (const c of env.canvases) {
      expect(c.width).toBe(0)
      expect(c.height).toBe(0)
    }
    expect(hoisted.logger.error).toHaveBeenCalledTimes(1)
    expect(hoisted.logger.error.mock.calls[0]?.[1]).toEqual({
      error: message,
      kind: 'achievement',
    })
    const logged = JSON.stringify(hoisted.logger.error.mock.calls)
    expect(logged).not.toContain(INVITE.code as string)
    expect(logged).not.toContain('SESIONES')
  })

  it('al terminar bien suelta imágenes y lienzos', async () => {
    await composePieceCutout(sessions, INVITE)
    expect(env.images.length).toBeGreaterThan(1)
    expect(env.images.every((i) => i.released)).toBe(true)
    for (const c of env.canvases) expect(c.width).toBe(0)
  })

  it('si el navegador no exporta el PNG rechaza', async () => {
    env.blobIsNull = true
    await expect(composePieceCutout(WEEK, INVITE)).rejects.toThrow()
  })
})
