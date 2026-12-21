import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { composePieceCard, composePieceSticker } from '../compose-piece-card'
import { periodCard, plainCard } from '../piece-copy'
import type { PieceCard } from '../piece-copy'
import { YEAR_PALETTE } from '../year-layout'
import { createFakeCanvasEnv } from './helpers/fake-canvas'
import type { FakeCanvas } from './helpers/fake-canvas'
import { FOUR, INVITE, NOTHING } from './helpers/piece-layout-helpers'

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

const WEEK: PieceCard = periodCard('week', 4, FOUR)
const MONTH: PieceCard = periodCard('month', 12, FOUR)
const INVITATION: PieceCard = plainCard('Te invito a El Templo', {
  value: '3',
  unit: 'sesiones gratis\nde prueba',
})
const PHOTO = 'data:image/jpeg;base64,AAAA'
const CASES: [string, PieceCard, typeof INVITE][] = [
  ['semana', WEEK, INVITE],
  ['semana sin código', WEEK, NOTHING],
  ['mes', MONTH, INVITE],
  ['invitación', INVITATION, { ...INVITE, compact: true }],
]

function textsOf(c: FakeCanvas): string[] {
  return c.ctx.texts.map((t) => t.text)
}

describe('composePieceSticker', () => {
  it('pide un PNG y no pinta el color de fondo ni foto', async () => {
    const blob = await composePieceSticker(WEEK, INVITE)
    expect(blob.type).toBe('image/png')
    expect(env.main().toBlobArgs?.type).toBe('image/png')
    const fills = env.main().ctx.rects
    // Ningún relleno de color liso sobre el lienzo entero (los velos son degradés).
    expect(fills.some((r) => r.w === 1080 && r.h === 1920 && typeof r.fillStyle === 'string')).toBe(
      false,
    )
    // La foto es lo único que llegaría como imagen cargada: acá no se carga ninguna.
    expect(env.images.some((i) => i.src_ === PHOTO)).toBe(false)
  })

  it.each(CASES)(
    'dibuja los mismos textos que la pieza con foto (%s)',
    async (_n, card, invite) => {
      await composePieceSticker(card, invite)
      const sticker = textsOf(env.main())
      env.uninstall()
      env.install()
      await composePieceCard(card, invite, { photo: PHOTO, relief: 'anillas' })
      expect(sticker.length).toBeGreaterThan(3)
      expect(sticker).toEqual(textsOf(env.main()))
    },
  )

  it.each(CASES)(
    'velos y logo iguales a los de la pieza con foto (%s)',
    async (_n, card, invite) => {
      await composePieceSticker(card, invite)
      const grads = env.main().ctx.gradients.length
      expect(grads).toBeGreaterThan(0)
      const logos = env.main().ctx.draws.length
      env.uninstall()
      env.install()
      await composePieceCard(card, invite, { photo: PHOTO, relief: 'anillas' })
      // La pieza con foto suma un dibujo más: la foto misma.
      expect(env.main().ctx.gradients.length).toBe(grads)
      expect(env.main().ctx.draws.length).toBe(logos + 1)
    },
  )

  it('si falla el logo rechaza y suelta imágenes y lienzos', async () => {
    env.failing = ['el-templo.png']
    await expect(composePieceSticker(WEEK, INVITE)).rejects.toThrow('No se pudo cargar el logo')
    for (const c of env.canvases) expect(c.width).toBe(0)
    expect(hoisted.logger.error).toHaveBeenCalledTimes(1)
  })

  it('si el navegador no exporta el PNG rechaza', async () => {
    env.blobIsNull = true
    await expect(composePieceSticker(WEEK, INVITE)).rejects.toThrow()
  })
})
