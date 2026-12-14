/**
 * Gesto de deslizar de costado para pasar de tarjeta (sketch 061, dirección B · La mesa).
 *
 * Puro: recibe cuánto se movió el dedo y cuánto tardó, y dice si eso alcanza para pasar a la tarjeta
 * siguiente, a la anterior, o si la tarjeta vuelve a su lugar. No toca el DOM ni mide nada en pantalla.
 */

/** Arrastre largo: con esta distancia se pasa de tarjeta, sin importar la velocidad. */
export const SWIPE_DISTANCE_PX = 56
/** Golpe corto y rápido: alcanza con esta distancia si el dedo fue más rápido que `SWIPE_FLICK_SPEED`. */
export const SWIPE_FLICK_PX = 24
/** Velocidad mínima del golpe corto, en px por milisegundo. */
export const SWIPE_FLICK_SPEED = 0.5
/** El gesto es de costado solo si se movió bastante más a lo ancho que a lo alto. */
export const SWIPE_AXIS_RATIO = 1.5
/** Hasta acá es un toque, no un arrastre: la tarjeta todavía no sigue al dedo. */
export const SWIPE_START_PX = 8

export type SwipeResult = 'next' | 'prev' | null

export interface SwipeInput {
  /** Movimiento horizontal del dedo desde que apoyó: negativo = hacia la izquierda. */
  dx: number
  /** Movimiento vertical del dedo desde que apoyó. */
  dy: number
  /** Tiempo que duró el gesto, en milisegundos. */
  ms: number
}

/** Dedo hacia la izquierda = tarjeta siguiente; hacia la derecha = la anterior. */
export function resolveSwipe({ dx, dy, ms }: SwipeInput): SwipeResult {
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || !Number.isFinite(ms)) return null
  const distance = Math.abs(dx)
  if (distance < Math.abs(dy) * SWIPE_AXIS_RATIO) return null
  const fastEnough = ms > 0 && distance / ms >= SWIPE_FLICK_SPEED
  const passes = distance >= SWIPE_DISTANCE_PX || (distance >= SWIPE_FLICK_PX && fastEnough)
  if (!passes) return null
  return dx < 0 ? 'next' : 'prev'
}

/**
 * El dedo recién empezó a moverse: ¿ya es un arrastre de costado (`drag`), es un movimiento vertical
 * que no es nuestro (`ignore`), o todavía no se sabe (`wait`)?
 */
export function swipeIntent(dx: number, dy: number): 'drag' | 'ignore' | 'wait' {
  const ax = Math.abs(dx)
  const ay = Math.abs(dy)
  if (ax < SWIPE_START_PX && ay < SWIPE_START_PX) return 'wait'
  return ax > ay ? 'drag' : 'ignore'
}
