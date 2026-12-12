// Fase 227 (plan 11; D-05, D-07, D-08; UI-SPEC Surface A): las reglas de la tanda de avisos al abrir
// la app, sin pantalla. Puro: sin Vue, sin stores, sin red, sin reloj y sin medir el layout (el
// carrusel se mueve con CSS + `transform`; el umbral sale de la diferencia de puntero).

/** Desplazamiento mínimo, en px, para pasar al aviso siguiente o anterior (D-05). */
export const SWIPE_MIN_PX = 40

/** En el primero y el último, el arrastre hacia afuera se frena a un tercio (D-05). */
export const EDGE_RESISTANCE = 1 / 3

/** Nombre accesible del carrusel de avisos. */
export const BATCH_ARIA_LABEL = 'Tus avisos'

/**
 * El aviso en el que queda parada la tanda al soltar: `dx` es la diferencia de puntero (negativa =
 * deslizó hacia la izquierda = va al siguiente). Menos de `SWIPE_MIN_PX` no cambia nada.
 */
export function nextIndex(index: number, count: number, dx: number): number {
  if (dx <= -SWIPE_MIN_PX) return Math.min(index + 1, count - 1)
  if (dx >= SWIPE_MIN_PX) return Math.max(index - 1, 0)
  return index
}

/** Cuánto se mueve el aviso mientras el dedo arrastra: libre en el medio, a un tercio en los bordes. */
export function dragOffset(index: number, count: number, dx: number): number {
  if (count <= 1) return dx * EDGE_RESISTANCE
  if ((index === 0 && dx > 0) || (index === count - 1 && dx < 0)) return dx * EDGE_RESISTANCE
  return dx
}

/** Qué hace la tanda al volver de la pantalla de compartir (D-08). */
export type ReturnStep = { reopen: false } | { reopen: true; index: number }

/**
 * Al volver de compartir: si tocó «Compartir» la tanda vuelve parada en el aviso siguiente (en el
 * mismo si era el último); con un solo aviso y «Compartir» no reaparece; si no tocó «Compartir»,
 * vuelve en el mismo.
 */
export function returnStep(input: { index: number; count: number; tapped: boolean }): ReturnStep {
  const { index, count, tapped } = input
  if (!tapped) return { reopen: true, index }
  if (count <= 1) return { reopen: false }
  return { reopen: true, index: Math.min(index + 1, count - 1) }
}

/** Lo que lee el lector de pantalla del aviso en el que está parada la tanda: «Aviso 2 de 3». */
export function batchLabel(index: number, count: number): string {
  return `Aviso ${index + 1} de ${count}`
}

/** Identifica una tanda por sus piezas, en orden: `kind:ref` unidas con `|`. */
export function batchIdOf(pieces: readonly { kind: string; ref: number }[]): string {
  return pieces.map((piece) => `${piece.kind}:${piece.ref}`).join('|')
}
