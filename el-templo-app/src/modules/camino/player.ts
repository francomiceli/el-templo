/**
 * Tu camino (fase 228) — máquina pura del reproductor.
 *
 * Decide qué pantallas se muestran en cada modo, qué pasa al tocar una opción, cuándo se puede avanzar y qué
 * cuerpo se manda al completar un capítulo. Sin Vue, sin red, sin reloj y sin almacenamiento: las pantallas
 * Vue (228-13), el splash (228-17) y El método (228-27) se apoyan en estas funciones.
 *
 * Los textos salen todos de `camino-content.ts`; acá no se escribe ninguno. Ninguna función modifica
 * `CAMINO_CHAPTERS` (R-04): siempre se devuelven copias.
 */
import type { CaminoGoal, CaminoPainPoint } from 'src/types/camino'
import { METODO_COPY } from './camino-content'
import type { CaminoChapter, CaminoCoin, CaminoScreen } from './camino-content'

/**
 * `splash`: primer login (063). `pingpong`: los ping pongs de las clases siguientes. `metodo`: repaso desde
 * El método, sin preguntas ni «Saltear». `dev`: la ruta de desarrollo con todo.
 */
export type CaminoPlayerMode = 'splash' | 'pingpong' | 'metodo' | 'dev'

/**
 * Solo el splash y el ping pong escriben en la API y registran eventos. El método (repaso) y la ruta de
 * desarrollo no dejan rastro: leer no es completar (P-14, T-228-27-02). Es la única guarda de la fase.
 */
export function caminoModeWrites(mode: CaminoPlayerMode): boolean {
  return mode === 'splash' || mode === 'pingpong'
}

export interface CaminoPlayerState {
  index: number
  /** Aviso de la última pregunta respondida; se borra al avanzar. */
  feedback: { correct: boolean; text: string } | null
  /** Respuesta elegida por número de pantalla (opción de la pregunta, o clave de objetivo / dolor). */
  answers: Record<number, string>
}

/** Cuerpo de completar: solo estas dos claves, nunca la identidad del alumno (sale del token). */
export interface CaminoCompleteBody {
  goal?: CaminoGoal
  painPoint?: CaminoPainPoint
}

/** Línea del cierre que anuncia el capítulo siguiente; en El método no se abre nada, así que se quita. */
const NEXT_CHAPTER_LINE = /se abre con tu próxima clase\.$/

const METODO_HIDDEN_KINDS: readonly CaminoScreen['kind'][] = ['pregunta', 'objetivo', 'dolor']

function forMetodo(screen: CaminoScreen): CaminoScreen {
  if (screen.kind === 'cierre') {
    return {
      ...screen,
      skip: false,
      primary: METODO_COPY.cierrePrimary,
      secondary: null,
      coin: null,
      paragraphs: screen.paragraphs.filter((p) => !NEXT_CHAPTER_LINE.test(p)),
    }
  }
  return { ...screen, skip: false }
}

/** Pantallas del capítulo para el modo dado. El resultado es nuevo y está congelado. */
export function caminoScreensFor(
  chapter: CaminoChapter,
  mode: CaminoPlayerMode,
): readonly CaminoScreen[] {
  if (mode !== 'metodo') return Object.freeze([...chapter.screens])
  return Object.freeze(
    chapter.screens.filter((s) => !METODO_HIDDEN_KINDS.includes(s.kind)).map(forMetodo),
  )
}

/** La moneda del cierre tal como se dibuja: `amount` null = el espacio queda reservado pero la moneda no se ve. */
export interface CaminoCloseCoin extends CaminoCoin {
  amount: string | null
}

/**
 * Cuánto se muestra en la moneda del cierre (decisión de Franco del 16-12, fase 228 plan 30): SOLO lo que el
 * servidor acreditó de verdad en ESE pedido de completar, nunca un monto del contenido.
 *
 *  - `awarded` entero mayor que 0 → «+N» (1 en cada cierre, 6 en el que completa los siete).
 *  - 0 (ya estaba cobrado), `null`/`undefined` (la respuesta no llegó, falló o tardó) o cualquier valor que no
 *    sea un entero positivo → la moneda NO se ve. El espacio sigue reservado para que el cierre no salte cuando
 *    llegue la respuesta y para que el alumno pueda seguir igual (R-01: nada de esto frena el cierre).
 *  - Pantalla que no es un cierre, o cierre sin moneda (El método: leer no da Aura) → `null`: sin moneda ni espacio.
 */
export function caminoCloseCoin(
  screen: CaminoScreen,
  awarded: number | null | undefined,
): CaminoCloseCoin | null {
  if (screen.kind !== 'cierre' || screen.coin === null) return null
  const shown =
    typeof awarded === 'number' && Number.isInteger(awarded) && awarded > 0 ? `+${awarded}` : null
  return { ...screen.coin, amount: shown }
}

export function startCaminoPlayer(): CaminoPlayerState {
  return { index: 0, feedback: null, answers: {} }
}

/**
 * Registra la respuesta del alumno. Una pregunta se responde una sola vez (P-11, sin reintento); objetivo y
 * dolor admiten cambiar de opción. Una opción que no existe, o una pantalla sin respuesta, no cambia nada.
 */
export function answerCaminoScreen(
  s: CaminoPlayerState,
  screen: CaminoScreen,
  choice: string,
): { state: CaminoPlayerState; correct: boolean | null } {
  if (screen.kind === 'pregunta') {
    const previous = s.answers[screen.n]
    if (previous !== undefined) return { state: s, correct: previous === screen.correct }
    if (!screen.options.includes(choice)) return { state: s, correct: null }
    const correct = choice === screen.correct
    return {
      state: {
        ...s,
        answers: { ...s.answers, [screen.n]: choice },
        feedback: { correct, text: correct ? screen.ok : screen.bad },
      },
      correct,
    }
  }
  if (screen.kind === 'objetivo' || screen.kind === 'dolor') {
    if (!screen.options.some((o) => o.key === choice)) return { state: s, correct: null }
    return {
      state: { ...s, answers: { ...s.answers, [screen.n]: choice }, feedback: null },
      correct: null,
    }
  }
  return { state: s, correct: null }
}

/** Pasa a la pantalla siguiente; después de la última devuelve `'fin'`. */
export function advanceCaminoPlayer(
  s: CaminoPlayerState,
  total: number,
): CaminoPlayerState | 'fin' {
  if (s.index + 1 >= total) return 'fin'
  return { index: s.index + 1, feedback: null, answers: s.answers }
}

/** Cuerpo del pedido de completar: `goal` solo en el capítulo I y `painPoint` solo en el III. */
export function caminoCompleteBody(
  chapter: CaminoChapter,
  s: CaminoPlayerState,
): CaminoCompleteBody {
  if (chapter.step === 1) {
    for (const screen of chapter.screens) {
      if (screen.kind !== 'objetivo') continue
      const chosen = screen.options.find((o) => o.key === s.answers[screen.n])
      if (chosen !== undefined) return { goal: chosen.key }
    }
  }
  if (chapter.step === 3) {
    for (const screen of chapter.screens) {
      if (screen.kind !== 'dolor') continue
      const chosen = screen.options.find((o) => o.key === s.answers[screen.n])
      if (chosen !== undefined) return { painPoint: chosen.key }
    }
  }
  return {}
}

/** Pregunta, objetivo y dolor piden una respuesta antes del «Seguir» / «Listo»; el resto avanza siempre. */
export function caminoCanAdvance(screen: CaminoScreen, s: CaminoPlayerState): boolean {
  if (screen.kind === 'pregunta' || screen.kind === 'objetivo' || screen.kind === 'dolor') {
    return s.answers[screen.n] !== undefined
  }
  return true
}

/** Las pantallas con «Tocá para…» avanzan con un toque en cualquier parte. */
export function caminoTapAdvances(screen: CaminoScreen): boolean {
  return screen.kind === 'apertura' || screen.kind === 'bienvenida' || screen.kind === 'lamina'
}

/** «Saltear» lo dice cada pantalla, salvo en El método (ahí se repasa, no se saltea). */
export function caminoSkipAvailable(screen: CaminoScreen, mode: CaminoPlayerMode): boolean {
  return mode !== 'metodo' && screen.skip
}
