import { describe, expect, it } from 'vitest'
import {
  SWIPE_DISTANCE_PX,
  SWIPE_FLICK_PX,
  SWIPE_START_PX,
  resolveSwipe,
  swipeIntent,
} from '../swipe'

describe('resolveSwipe (sketch 061 B: pasar de tarjeta deslizando)', () => {
  it('arrastre largo hacia la izquierda: tarjeta siguiente', () => {
    expect(resolveSwipe({ dx: -120, dy: 4, ms: 600 })).toBe('next')
  })

  it('arrastre largo hacia la derecha: tarjeta anterior', () => {
    expect(resolveSwipe({ dx: 120, dy: -6, ms: 600 })).toBe('prev')
  })

  it('justo en la distancia mínima pasa; un píxel menos y lento, no', () => {
    expect(resolveSwipe({ dx: -SWIPE_DISTANCE_PX, dy: 0, ms: 2000 })).toBe('next')
    expect(resolveSwipe({ dx: -(SWIPE_DISTANCE_PX - 1), dy: 0, ms: 2000 })).toBeNull()
  })

  it('golpe corto y rápido también pasa', () => {
    expect(resolveSwipe({ dx: -30, dy: 2, ms: 40 })).toBe('next')
    expect(resolveSwipe({ dx: 30, dy: 2, ms: 40 })).toBe('prev')
  })

  it('golpe corto pero lento: la tarjeta vuelve a su lugar', () => {
    expect(resolveSwipe({ dx: -30, dy: 0, ms: 400 })).toBeNull()
  })

  it('por debajo de la distancia del golpe corto nunca pasa, por rápido que sea', () => {
    expect(resolveSwipe({ dx: -(SWIPE_FLICK_PX - 1), dy: 0, ms: 5 })).toBeNull()
  })

  it('un movimiento más vertical que horizontal no pasa de tarjeta', () => {
    expect(resolveSwipe({ dx: -80, dy: 90, ms: 200 })).toBeNull()
    expect(resolveSwipe({ dx: -80, dy: 60, ms: 200 })).toBeNull()
  })

  it('sin movimiento, o con duración cero, no pasa ni rompe', () => {
    expect(resolveSwipe({ dx: 0, dy: 0, ms: 0 })).toBeNull()
    expect(resolveSwipe({ dx: -30, dy: 0, ms: 0 })).toBeNull()
    expect(resolveSwipe({ dx: -200, dy: 0, ms: 0 })).toBe('next')
  })

  it('con datos que no son números no pasa', () => {
    expect(resolveSwipe({ dx: Number.NaN, dy: 0, ms: 100 })).toBeNull()
    expect(resolveSwipe({ dx: -100, dy: Number.POSITIVE_INFINITY, ms: 100 })).toBeNull()
    expect(resolveSwipe({ dx: -100, dy: 0, ms: Number.NaN })).toBeNull()
  })
})

describe('swipeIntent: cuándo la tarjeta empieza a seguir al dedo', () => {
  it('mientras el dedo casi no se movió, se espera', () => {
    expect(swipeIntent(0, 0)).toBe('wait')
    expect(swipeIntent(SWIPE_START_PX - 1, -(SWIPE_START_PX - 1))).toBe('wait')
  })

  it('se movió más a lo ancho: es un arrastre', () => {
    expect(swipeIntent(-12, 3)).toBe('drag')
    expect(swipeIntent(12, -3)).toBe('drag')
  })

  it('se movió más a lo alto (o igual): no es nuestro', () => {
    expect(swipeIntent(3, 12)).toBe('ignore')
    expect(swipeIntent(10, 10)).toBe('ignore')
  })
})
