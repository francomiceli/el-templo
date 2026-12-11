import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { drawSpaced, fontSizeOf, makeMeasure } from '../canvas-text'
import { createFakeCanvasEnv } from './helpers/fake-canvas'
import type { FakeCtx } from './helpers/fake-canvas'

// Fase 225.1, plan 07: los casos de `fontSizeOf` y del espaciado entre letras que antes se
// probaban a través del compositor de la 223 (que se borra). Acá se prueban las funciones
// directamente, sobre el canvas falso compartido. El contexto falso mide 0,6 em por carácter más
// el espaciado vigente.

const env = createFakeCanvasEnv()

beforeEach(() => {
  env.install()
})

afterEach(() => {
  env.uninstall()
})

const KICKER_FONT = "800 30px 'Montserrat', sans-serif"
const KICKER_EM = 0.18

interface Ctxs {
  ctx: CanvasRenderingContext2D
  fake: FakeCtx
}

function newCtx(): Ctxs {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('el canvas falso no dio contexto')
  return { ctx, fake: env.main().ctx }
}

describe('fontSizeOf', () => {
  it('lee el tamaño en píxeles de una fuente CSS', () => {
    expect(fontSizeOf("800 31.5px 'Montserrat', sans-serif")).toBe(31.5)
    expect(fontSizeOf('sans-serif')).toBe(0)
  })

  it('lee un tamaño entero', () => {
    expect(fontSizeOf(KICKER_FONT)).toBe(30)
  })
})

describe('makeMeasure', () => {
  it('con soporte nativo mide con el espaciado puesto y lo deja en 0 px', () => {
    const { ctx, fake } = newCtx()
    const width = makeMeasure(ctx)('HOLA', KICKER_FONT, KICKER_EM)
    // 4 letras de 0,6 em + 0,18 em de espaciado, sobre 30 px.
    expect(width).toBeCloseTo(4 * (30 * 0.6 + 30 * KICKER_EM))
    expect(fake.letterSpacing).toBe('0px')
    expect(fake.font).toBe(KICKER_FONT)
  })

  it('sin soporte nativo suma el espaciado de cada letra', () => {
    env.withLetterSpacing = false
    const { ctx } = newCtx()
    const width = makeMeasure(ctx)('HOLA', KICKER_FONT, KICKER_EM)
    expect(width).toBeCloseTo(4 * (30 * 0.6) + 4 * (30 * KICKER_EM))
  })

  it('con espaciado 0 mide solo el texto', () => {
    const { ctx } = newCtx()
    expect(makeMeasure(ctx)('HOLA', KICKER_FONT, 0)).toBeCloseTo(4 * 30 * 0.6)
  })
})

describe('espaciado entre letras', () => {
  it('con soporte nativo: una sola llamada con el espaciado en píxeles', () => {
    const { ctx, fake } = newCtx()
    const measure = makeMeasure(ctx)
    drawSpaced(ctx, measure, 'HOLA', 60, 100, {
      font: KICKER_FONT,
      color: '#f3c9ae',
      letterSpacingEm: KICKER_EM,
    })
    expect(fake.texts).toHaveLength(1)
    const drawn = fake.texts[0]
    expect(drawn?.text).toBe('HOLA')
    expect(drawn?.fillStyle).toBe('#f3c9ae')
    // El ancho se midió con `letterSpacing` puesto: 4 letras + 4 espaciados de 5,4 px.
    expect(drawn?.width).toBeCloseTo(4 * (30 * 0.6 + 30 * KICKER_EM))
    expect(fake.letterSpacing).toBe('0px')
  })

  it('sin soporte: letra por letra, avanzando el espaciado, sin pasar del ancho', () => {
    env.withLetterSpacing = false
    const { ctx, fake } = newCtx()
    const measure = makeMeasure(ctx)
    const maxWidth = 200
    drawSpaced(ctx, measure, 'HOLA', 60, 100, {
      font: KICKER_FONT,
      color: '#fff',
      letterSpacingEm: KICKER_EM,
      maxWidth,
    })
    expect(fake.texts.map((t) => t.text).join('')).toBe('HOLA')
    expect(fake.texts).toHaveLength(4)
    for (let i = 1; i < fake.texts.length; i++) {
      expect(fake.texts[i]?.x).toBeGreaterThan(fake.texts[i - 1]?.x as number)
    }
    for (const t of fake.texts) expect(t.x + t.width).toBeLessThanOrEqual(60 + maxWidth)
  })

  it('sin soporte y sin espaciado dibuja el texto de una vez', () => {
    env.withLetterSpacing = false
    const { ctx, fake } = newCtx()
    drawSpaced(ctx, makeMeasure(ctx), 'HOLA', 60, 100, {
      font: KICKER_FONT,
      color: '#fff',
      letterSpacingEm: 0,
    })
    expect(fake.texts.map((t) => t.text)).toEqual(['HOLA'])
  })

  it('un texto más ancho que maxWidth se achica en horizontal hasta entrar', () => {
    const { ctx, fake } = newCtx()
    const measure = makeMeasure(ctx)
    drawSpaced(ctx, measure, 'UN-CODIGO-LARGUISIMO', 60, 100, {
      font: KICKER_FONT,
      color: '#fff',
      letterSpacingEm: KICKER_EM,
      maxWidth: 300,
    })
    const drawn = fake.texts[0]
    expect(drawn?.x).toBeCloseTo(60)
    expect(drawn?.width).toBeLessThanOrEqual(300 + 0.001)
  })

  it('un texto que entra no se achica', () => {
    const { ctx, fake } = newCtx()
    const measure = makeMeasure(ctx)
    const natural = measure('HOLA', KICKER_FONT, KICKER_EM)
    drawSpaced(ctx, measure, 'HOLA', 60, 100, {
      font: KICKER_FONT,
      color: '#fff',
      letterSpacingEm: KICKER_EM,
      maxWidth: 500,
    })
    expect(fake.texts[0]?.width).toBeCloseTo(natural)
  })

  it('un texto vacío no dibuja nada', () => {
    const { ctx, fake } = newCtx()
    drawSpaced(ctx, makeMeasure(ctx), '', 60, 100, {
      font: KICKER_FONT,
      color: '#fff',
      letterSpacingEm: KICKER_EM,
    })
    expect(fake.texts).toHaveLength(0)
  })

  it('al terminar deja el color como estaba (el dibujo va entre save y restore)', () => {
    const { ctx, fake } = newCtx()
    fake.fillStyle = '#123456'
    drawSpaced(ctx, makeMeasure(ctx), 'HOLA', 60, 100, {
      font: KICKER_FONT,
      color: '#fff',
      letterSpacingEm: KICKER_EM,
    })
    expect(fake.fillStyle).toBe('#123456')
  })
})
