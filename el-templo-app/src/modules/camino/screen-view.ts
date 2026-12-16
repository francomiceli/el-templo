/**
 * Tu camino (fase 228) — helpers puros de la vista del reproductor.
 *
 * Sin Vue, sin red y sin textos del alumno (todo texto sale de `camino-content.ts`). Los componentes solo
 * dibujan lo que estas funciones deciden: clases de los romanos, puntos de avance, estado de cada opción
 * y la lectura de la query de la ruta de desarrollo.
 */
import { AURA_AMOUNTS_UI } from 'src/constants/aura-amounts'
import type { CaminoRomanState, CaminoScreen } from './camino-content'

/** Clase CSS del número romano según el estado que trae el contenido (`screen.romanStates`). */
export function caminoRomanClass(state: CaminoRomanState | undefined): string {
  switch (state) {
    case 'done':
      return 'done'
    case 'next':
      return 'next'
    case 'done-now':
      return 'done now'
    default:
      return ''
  }
}

export type CaminoDotState = 'done' | 'now' | ''

/** Un punto por pantalla del capítulo: `done` antes de la actual, `now` en la actual. */
export function caminoDots(total: number, index: number): CaminoDotState[] {
  const count = Number.isInteger(total) && total > 0 ? total : 0
  return Array.from({ length: count }, (_, i): CaminoDotState => {
    if (i < index) return 'done'
    return i === index ? 'now' : ''
  })
}

export interface CaminoOptionView {
  cls: '' | 'ok' | 'bad' | 'dim' | 'pick'
  icon: '' | 'check_circle' | 'cancel'
}

/**
 * Estado visual de una opción. `option` es el texto de la opción en una pregunta y la clave en objetivo y
 * dolor. Pregunta sin responder: sin clase y sin ícono. Respondida: la correcta `ok`, la elegida si estaba
 * mal `bad`, el resto `dim`. Objetivo y dolor: la elegida `pick`; todas llevan el ícono (el CSS lo oculta
 * en las que no están elegidas, como en el HTML).
 */
export function caminoOptionView(
  screen: CaminoScreen,
  answers: Record<number, string>,
  option: string,
): CaminoOptionView {
  const chosen = answers[screen.n]
  if (screen.kind === 'pregunta') {
    if (chosen === undefined) return { cls: '', icon: '' }
    if (option === screen.correct) return { cls: 'ok', icon: 'check_circle' }
    if (option === chosen) return { cls: 'bad', icon: 'cancel' }
    return { cls: 'dim', icon: '' }
  }
  if (screen.kind === 'objetivo' || screen.kind === 'dolor') {
    return { cls: option === chosen ? 'pick' : '', icon: 'check_circle' }
  }
  return { cls: '', icon: '' }
}

/**
 * El último cierre (VII): los siete romanos hechos y moneda. En El método no hay moneda y no es «final».
 * Desde el plan 30 los siete cierres llevan moneda, así que lo que distingue al último son los romanos todos hechos.
 */
export function caminoIsFinalClose(screen: CaminoScreen): boolean {
  return (
    screen.kind === 'cierre' &&
    screen.coin !== null &&
    screen.romanStates.length > 0 &&
    screen.romanStates.every((state) => state === 'done')
  )
}

export type CaminoFlowItem = { kind: 'body'; index: number } | { kind: 'figure' }

/**
 * Orden de los párrafos y la figura dentro de la tarjeta de una lámina: la figura va después de
 * `figureAt` párrafos (el HTML la pone entre `.body`). `figureAt` fuera de rango se acota; sin figura,
 * solo los párrafos.
 */
export function caminoFlow(
  paragraphCount: number,
  hasFigure: boolean,
  figureAt: number,
): CaminoFlowItem[] {
  const count = Number.isInteger(paragraphCount) && paragraphCount > 0 ? paragraphCount : 0
  const items: CaminoFlowItem[] = Array.from({ length: count }, (_, index) => ({
    kind: 'body',
    index,
  }))
  if (!hasFigure) return items
  const at = Math.min(Math.max(Number.isInteger(figureAt) ? figureAt : 0, 0), count)
  items.splice(at, 0, { kind: 'figure' })
  return items
}

/** Línea cursiva de arriba de la tarjeta: en el dolor es el `lead`, en el resto el `kicker`. */
export function caminoKicker(screen: CaminoScreen): string | null {
  if (screen.kind === 'dolor') return screen.lead
  return screen.kicker
}

// ───────────────────────── Ruta de desarrollo ─────────────────────────

export type CaminoDevAnswer = 'none' | 'bien' | 'mal'
export type CaminoDevStill = 'fa1' | 'fa2' | 'final'

export interface CaminoDevQuery {
  /** Índice 0-based de la pantalla. */
  index: number
  answer: CaminoDevAnswer
  still: CaminoDevStill | null
  /** `?a=N`: Aura con la que se dibuja la moneda del cierre (solo desarrollo); null = el nominal. */
  awarded: number | null
}

/**
 * Lee `?s=N&r=none|bien|mal&f=fa1|fa2|final&a=N` (el `#p=N&r=…&f=…` de los sketches). Cualquier valor raro
 * (vacío, repetido, fuera de rango, no numérico) vuelve al valor por defecto. Nunca lanza.
 */
export function parseCaminoDevQuery(
  query: { s?: unknown; r?: unknown; f?: unknown; a?: unknown },
  total: number,
): CaminoDevQuery {
  let index = 0
  if (typeof query.s === 'string' && /^\d{1,4}$/.test(query.s)) {
    const s = Number(query.s)
    if (s >= 1 && s <= total) index = s - 1
  }
  const answer: CaminoDevAnswer = query.r === 'bien' || query.r === 'mal' ? query.r : 'none'
  const still: CaminoDevStill | null =
    query.f === 'fa1' || query.f === 'fa2' || query.f === 'final' ? query.f : null
  const awarded = typeof query.a === 'string' && /^\d{1,3}$/.test(query.a) ? Number(query.a) : null
  return { index, answer, still, awarded }
}

/**
 * Monto con el que la ruta de desarrollo dibuja la moneda del cierre. `?a=` manda (`a=0` = sin moneda); sin eso,
 * el nominal del camino nuevo: +1 por ping pong y +6 en el VII (el +1 y el +5 de los siete juntos). Solo
 * desarrollo y capturas: el reproductor del alumno usa lo que acreditó el servidor.
 */
export function caminoDevAwarded(step: number, override: number | null): number {
  if (override !== null) return override
  return step === 7
    ? AURA_AMOUNTS_UI.caminoStep + AURA_AMOUNTS_UI.caminoCompleto
    : AURA_AMOUNTS_UI.caminoStep
}

/**
 * Qué responder en la ruta de desarrollo, igual que el script de los sketches: pregunta `bien` = la
 * correcta, `mal` = la primera opción que no es la correcta; objetivo y dolor = la opción de índice 1.
 * Otras pantallas, o `none`, no responden nada (`null`).
 */
export function caminoDevAnswerChoice(
  screen: CaminoScreen,
  answer: CaminoDevAnswer,
): string | null {
  if (answer === 'none') return null
  if (screen.kind === 'pregunta') {
    if (answer === 'bien') return screen.correct
    return screen.options.find((o) => o !== screen.correct) ?? null
  }
  if (screen.kind === 'objetivo' || screen.kind === 'dolor') {
    return screen.options[1]?.key ?? null
  }
  return null
}
