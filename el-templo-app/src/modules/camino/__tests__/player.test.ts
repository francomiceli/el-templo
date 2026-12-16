import { describe, it, expect } from 'vitest'
import { CAMINO_CHAPTERS, METODO_COPY, caminoChapter } from '../camino-content'
import type { CaminoChapter, CaminoScreen } from '../camino-content'
import {
  advanceCaminoPlayer,
  answerCaminoScreen,
  caminoCanAdvance,
  caminoCloseCoin,
  caminoCompleteBody,
  caminoModeWrites,
  caminoScreensFor,
  caminoSkipAvailable,
  caminoTapAdvances,
  startCaminoPlayer,
} from '../player'
import type { CaminoPlayerMode, CaminoPlayerState } from '../player'

// Fase 228, plan 12: la máquina pura del reproductor. Todo con el contenido REAL de `camino-content.ts`:
// ningún texto se copia acá (las respuestas salen de `screen.correct` / `screen.options`).

const ALL_MODES: CaminoPlayerMode[] = ['splash', 'pingpong', 'metodo', 'dev']
const FULL_MODES: CaminoPlayerMode[] = ['splash', 'pingpong', 'dev']
const FULL_COUNTS: [number, number][] = [
  [1, 7],
  [2, 6],
  [3, 7],
  [4, 7],
  [5, 7],
  [6, 6],
  [7, 7],
]
const METODO_COUNTS: [number, number][] = [
  [1, 4],
  [2, 4],
  [3, 4],
  [4, 5],
  [5, 5],
  [6, 4],
  [7, 5],
]

function chapterOf(step: number): CaminoChapter {
  const c = caminoChapter(step)
  if (!c) throw new Error(`Sin capítulo ${step}`)
  return c
}

/** El capítulo I abre con la pantalla `apertura`; los demás con `bienvenida`. */
function chapterWith(kind: CaminoScreen['kind']): CaminoChapter {
  return chapterOf(kind === 'bienvenida' ? 2 : 1)
}

/** La pantalla de un `kind` (bienvenida y cierre comparten forma, por eso no sirve `Extract` solo). */
type ScreenOf<K extends CaminoScreen['kind']> = CaminoScreen extends infer S
  ? S extends { kind: infer X }
    ? K extends X
      ? S
      : never
    : never
  : never

function screenOfKind<K extends CaminoScreen['kind']>(
  chapter: CaminoChapter,
  kind: K,
): ScreenOf<K> {
  const s = chapter.screens.find((x) => x.kind === kind)
  if (!s) throw new Error(`Capítulo ${chapter.step} sin pantalla ${kind}`)
  return s as ScreenOf<K>
}

function questionsOf(chapter: CaminoChapter) {
  return chapter.screens.filter(
    (s): s is Extract<CaminoScreen, { kind: 'pregunta' }> => s.kind === 'pregunta',
  )
}

function wrongChoice(q: Extract<CaminoScreen, { kind: 'pregunta' }>): string {
  const w = q.options.find((o) => o !== q.correct)
  if (w === undefined) throw new Error('Pregunta sin opción incorrecta')
  return w
}

/** Una respuesta válida para cada pantalla que pide una. */
function validChoice(screen: CaminoScreen): string | null {
  if (screen.kind === 'pregunta') return screen.correct
  if (screen.kind === 'objetivo' || screen.kind === 'dolor') return screen.options[0]?.key ?? null
  return null
}

describe('player (228-12)', () => {
  describe('caminoScreensFor', () => {
    it.each(FULL_COUNTS)(
      'capítulo %i en splash, pingpong y dev: %i pantallas, las mismas y en orden',
      (step, n) => {
        const chapter = chapterOf(step)
        for (const mode of FULL_MODES) {
          const screens = caminoScreensFor(chapter, mode)
          expect(screens).toHaveLength(n)
          expect(screens.map((s) => s.n)).toEqual(chapter.screens.map((s) => s.n))
          expect(screens).toEqual(chapter.screens)
        }
      },
    )

    it.each(METODO_COUNTS)('capítulo %i en modo metodo: %i pantallas', (step, n) => {
      expect(caminoScreensFor(chapterOf(step), 'metodo')).toHaveLength(n)
    })

    it('modo metodo: 31 pantallas en total', () => {
      const total = CAMINO_CHAPTERS.reduce(
        (acc, c) => acc + caminoScreensFor(c, 'metodo').length,
        0,
      )
      expect(total).toBe(31)
    })

    it('modo metodo: sin preguntas, objetivo ni dolor, y ninguna con «Saltear»', () => {
      for (const c of CAMINO_CHAPTERS) {
        for (const s of caminoScreensFor(c, 'metodo')) {
          expect(['pregunta', 'objetivo', 'dolor']).not.toContain(s.kind)
          expect(s.skip).toBe(false)
        }
      }
    })

    it('modo metodo: conserva el orden y los números de las pantallas que quedan', () => {
      for (const c of CAMINO_CHAPTERS) {
        const esperado = c.screens
          .filter((s) => s.kind !== 'pregunta' && s.kind !== 'objetivo' && s.kind !== 'dolor')
          .map((s) => s.n)
        expect(caminoScreensFor(c, 'metodo').map((s) => s.n)).toEqual(esperado)
      }
    })

    it('modo metodo: el cierre va con el botón de El método, sin segundo botón y sin moneda (A13, A14)', () => {
      for (const c of CAMINO_CHAPTERS) {
        const screens = caminoScreensFor(c, 'metodo')
        const cierre = screens[screens.length - 1]
        expect(cierre?.kind).toBe('cierre')
        if (cierre?.kind !== 'cierre') continue
        expect(cierre.primary).toBe(METODO_COPY.cierrePrimary)
        expect(cierre.secondary).toBeNull()
        expect(cierre.coin).toBeNull()
      }
    })

    it('modo metodo: el cierre pierde solo la línea «se abre con tu próxima clase.»', () => {
      for (const c of CAMINO_CHAPTERS) {
        const original = screenOfKind(c, 'cierre')
        const cierre = screenOfKind({ ...c, screens: caminoScreensFor(c, 'metodo') }, 'cierre')
        const sinLinea = original.paragraphs.filter(
          (p) => !/se abre con tu próxima clase\.$/.test(p),
        )
        expect(cierre.paragraphs).toEqual(sinLinea)
        expect(cierre.paragraphs.some((p) => /se abre con tu próxima clase/.test(p))).toBe(false)
      }
    })

    it('modo metodo: los capítulos 064 a 068 pierden un párrafo y 063 y 069 quedan iguales', () => {
      for (const c of CAMINO_CHAPTERS) {
        const original = screenOfKind(c, 'cierre')
        const cierre = screenOfKind({ ...c, screens: caminoScreensFor(c, 'metodo') }, 'cierre')
        const diff = original.paragraphs.length - cierre.paragraphs.length
        expect(diff).toBe(c.step >= 2 && c.step <= 6 ? 1 : 0)
      }
    })

    it('modo metodo: el resto de los campos del cierre queda igual al original (A14)', () => {
      for (const c of CAMINO_CHAPTERS) {
        const original = screenOfKind(c, 'cierre')
        const cierre = screenOfKind({ ...c, screens: caminoScreensFor(c, 'metodo') }, 'cierre')
        expect(cierre.kicker).toBe(original.kicker)
        expect(cierre.title).toBe(original.title)
        expect(cierre.romans).toEqual(original.romans)
        expect(cierre.romanStates).toEqual(original.romanStates)
        expect(cierre.hint).toBe(original.hint)
        expect(cierre.n).toBe(original.n)
        expect(cierre.kind).toBe(original.kind)
      }
    })

    it('modo metodo: las láminas y la bienvenida no cambian salvo `skip`', () => {
      for (const c of CAMINO_CHAPTERS) {
        for (const s of caminoScreensFor(c, 'metodo')) {
          if (s.kind === 'cierre') continue
          const original = c.screens.find((x) => x.n === s.n)
          expect(s).toEqual({ ...original, skip: false })
        }
      }
    })

    it('ningún modo modifica CAMINO_CHAPTERS (R-04)', () => {
      const antes = structuredClone(CAMINO_CHAPTERS)
      for (const mode of ALL_MODES) {
        for (const c of CAMINO_CHAPTERS) caminoScreensFor(c, mode)
      }
      expect(CAMINO_CHAPTERS).toEqual(antes)
    })

    it('el resultado no se puede alterar (array congelado)', () => {
      const screens = caminoScreensFor(chapterOf(1), 'metodo')
      expect(Object.isFrozen(screens)).toBe(true)
    })
  })

  describe('startCaminoPlayer', () => {
    it('arranca en la primera pantalla, sin aviso y sin respuestas', () => {
      expect(startCaminoPlayer()).toEqual({ index: 0, feedback: null, answers: {} })
    })

    it('devuelve un estado nuevo cada vez', () => {
      const a = startCaminoPlayer()
      const b = startCaminoPlayer()
      expect(a).not.toBe(b)
      expect(a.answers).not.toBe(b.answers)
    })
  })

  describe('answerCaminoScreen: preguntas', () => {
    it('opción correcta: fija «¡Correcto!» con el texto ok del contenido', () => {
      const q = questionsOf(chapterOf(1))[0]!
      const r = answerCaminoScreen(startCaminoPlayer(), q, q.correct)
      expect(r.correct).toBe(true)
      expect(r.state.feedback).toEqual({ correct: true, text: q.ok })
      expect(r.state.answers[q.n]).toBe(q.correct)
    })

    it('opción incorrecta: fija el texto bad del contenido', () => {
      const q = questionsOf(chapterOf(1))[0]!
      const mala = wrongChoice(q)
      const r = answerCaminoScreen(startCaminoPlayer(), q, mala)
      expect(r.correct).toBe(false)
      expect(r.state.feedback).toEqual({ correct: false, text: q.bad })
      expect(r.state.answers[q.n]).toBe(mala)
    })

    it('segunda respuesta en la misma pregunta: no cambia nada (sin reintento, P-11)', () => {
      const q = questionsOf(chapterOf(2))[0]!
      const primera = answerCaminoScreen(startCaminoPlayer(), q, wrongChoice(q))
      const segunda = answerCaminoScreen(primera.state, q, q.correct)
      expect(segunda.state).toEqual(primera.state)
      expect(segunda.correct).toBe(false)
      const otraVez = answerCaminoScreen(segunda.state, q, wrongChoice(q))
      expect(otraVez.state).toEqual(primera.state)
      expect(otraVez.correct).toBe(false)
    })

    it('segunda respuesta tras acertar: sigue correcta y no cambia nada', () => {
      const q = questionsOf(chapterOf(2))[0]!
      const primera = answerCaminoScreen(startCaminoPlayer(), q, q.correct)
      const segunda = answerCaminoScreen(primera.state, q, wrongChoice(q))
      expect(segunda.state).toEqual(primera.state)
      expect(segunda.correct).toBe(true)
    })

    it('opción que no está entre las opciones: estado sin cambios y correct null', () => {
      const q = questionsOf(chapterOf(1))[0]!
      const inicio = startCaminoPlayer()
      const r = answerCaminoScreen(inicio, q, 'esta opción no existe')
      expect(r.state).toEqual(inicio)
      expect(r.correct).toBeNull()
      expect(caminoCanAdvance(q, r.state)).toBe(false)
    })

    it('no muta el estado que recibe', () => {
      const q = questionsOf(chapterOf(1))[0]!
      const inicio = startCaminoPlayer()
      const copia = structuredClone(inicio)
      answerCaminoScreen(inicio, q, q.correct)
      expect(inicio).toEqual(copia)
    })

    it('cada pregunta de los siete capítulos tiene una opción correcta entre sus opciones y una incorrecta', () => {
      for (const c of CAMINO_CHAPTERS) {
        for (const q of questionsOf(c)) {
          expect(q.options).toContain(q.correct)
          expect(wrongChoice(q)).not.toBe(q.correct)
        }
      }
    })
  })

  describe('answerCaminoScreen: objetivo y dolor', () => {
    it('objetivo: una clave válida se guarda, sin aviso y con correct null', () => {
      const obj = screenOfKind(chapterOf(1), 'objetivo')
      const r = answerCaminoScreen(startCaminoPlayer(), obj, 'fuerza')
      expect(r.state.answers[obj.n]).toBe('fuerza')
      expect(r.state.feedback).toBeNull()
      expect(r.correct).toBeNull()
    })

    it('objetivo: elegir otra clave reemplaza la anterior (una sola opción, P-05)', () => {
      const obj = screenOfKind(chapterOf(1), 'objetivo')
      const a = answerCaminoScreen(startCaminoPlayer(), obj, 'fuerza')
      const b = answerCaminoScreen(a.state, obj, 'calistenia')
      expect(b.state.answers[obj.n]).toBe('calistenia')
      expect(Object.keys(b.state.answers)).toHaveLength(1)
    })

    it('objetivo: una clave que no está entre las opciones no cambia nada', () => {
      const obj = screenOfKind(chapterOf(1), 'objetivo')
      const inicio = startCaminoPlayer()
      for (const mala of ['tiempo', '', 'FUERZA', 'Ganar fuerza']) {
        const r = answerCaminoScreen(inicio, obj, mala)
        expect(r.state).toEqual(inicio)
        expect(r.correct).toBeNull()
      }
    })

    it('dolor: las 6 claves son válidas y cada una se guarda', () => {
      const dolor = screenOfKind(chapterOf(3), 'dolor')
      expect(dolor.options).toHaveLength(6)
      for (const o of dolor.options) {
        const r = answerCaminoScreen(startCaminoPlayer(), dolor, o.key)
        expect(r.state.answers[dolor.n]).toBe(o.key)
        expect(r.state.feedback).toBeNull()
        expect(r.correct).toBeNull()
      }
    })

    it('dolor: elegir otra clave reemplaza la anterior', () => {
      const dolor = screenOfKind(chapterOf(3), 'dolor')
      const a = answerCaminoScreen(startCaminoPlayer(), dolor, 'tiempo')
      const b = answerCaminoScreen(a.state, dolor, 'nada')
      expect(b.state.answers[dolor.n]).toBe('nada')
    })

    it('dolor: una clave de objetivo no vale', () => {
      const dolor = screenOfKind(chapterOf(3), 'dolor')
      const inicio = startCaminoPlayer()
      const r = answerCaminoScreen(inicio, dolor, 'fuerza')
      expect(r.state).toEqual(inicio)
    })

    it('elegir una opción de objetivo borra el aviso de una pregunta anterior', () => {
      const cap = chapterOf(1)
      const q = questionsOf(cap)[0]!
      const obj = screenOfKind(cap, 'objetivo')
      const conAviso = answerCaminoScreen(startCaminoPlayer(), q, q.correct).state
      expect(conAviso.feedback).not.toBeNull()
      const r = answerCaminoScreen(conAviso, obj, 'fuerza')
      expect(r.state.feedback).toBeNull()
      expect(r.state.answers[q.n]).toBe(q.correct)
    })
  })

  describe('answerCaminoScreen: pantallas sin respuesta', () => {
    it.each(['apertura', 'bienvenida', 'lamina', 'cierre'] as const)(
      '%s: no cambia nada',
      (kind) => {
        const screen = screenOfKind(chapterWith(kind), kind)
        const inicio = startCaminoPlayer()
        const r = answerCaminoScreen(inicio, screen, 'cualquier cosa')
        expect(r.state).toEqual(inicio)
        expect(r.correct).toBeNull()
      },
    )
  })

  describe('advanceCaminoPlayer', () => {
    it("la última pantalla devuelve 'fin'", () => {
      const s: CaminoPlayerState = { index: 6, feedback: null, answers: {} }
      expect(advanceCaminoPlayer(s, 7)).toBe('fin')
    })

    it("un índice pasado del final también devuelve 'fin' (nunca fuera de rango)", () => {
      expect(advanceCaminoPlayer({ index: 9, feedback: null, answers: {} }, 7)).toBe('fin')
    })

    it("un capítulo de una sola pantalla termina de una en 'fin'", () => {
      expect(advanceCaminoPlayer(startCaminoPlayer(), 1)).toBe('fin')
    })

    it('en otro índice suma uno, borra el aviso y conserva las respuestas', () => {
      const s: CaminoPlayerState = {
        index: 2,
        feedback: { correct: true, text: 'x' },
        answers: { 3: 'a' },
      }
      const r = advanceCaminoPlayer(s, 7)
      expect(r).toEqual({ index: 3, feedback: null, answers: { 3: 'a' } })
    })

    it('no muta el estado que recibe', () => {
      const s: CaminoPlayerState = {
        index: 0,
        feedback: { correct: false, text: 'x' },
        answers: { 1: 'a' },
      }
      const copia = structuredClone(s)
      advanceCaminoPlayer(s, 7)
      expect(s).toEqual(copia)
    })
  })

  describe('caminoCompleteBody', () => {
    it('capítulo I con objetivo elegido: { goal }', () => {
      const cap = chapterOf(1)
      const obj = screenOfKind(cap, 'objetivo')
      const s = answerCaminoScreen(startCaminoPlayer(), obj, 'fuerza').state
      expect(caminoCompleteBody(cap, s)).toEqual({ goal: 'fuerza' })
    })

    it('capítulo III con dolor elegido: { painPoint }', () => {
      const cap = chapterOf(3)
      const dolor = screenOfKind(cap, 'dolor')
      const s = answerCaminoScreen(startCaminoPlayer(), dolor, 'constancia').state
      expect(caminoCompleteBody(cap, s)).toEqual({ painPoint: 'constancia' })
    })

    it('capítulo I y III sin respuesta: {}', () => {
      expect(caminoCompleteBody(chapterOf(1), startCaminoPlayer())).toEqual({})
      expect(caminoCompleteBody(chapterOf(3), startCaminoPlayer())).toEqual({})
    })

    it('el capítulo II y los demás nunca mandan nada, aunque haya respuestas', () => {
      for (const c of CAMINO_CHAPTERS) {
        if (c.step === 1 || c.step === 3) continue
        const answers: Record<number, string> = {}
        for (const s of c.screens) answers[s.n] = 'fuerza'
        expect(caminoCompleteBody(c, { index: 0, feedback: null, answers })).toEqual({})
        const conDolor: Record<number, string> = {}
        for (const s of c.screens) conDolor[s.n] = 'tiempo'
        expect(caminoCompleteBody(c, { index: 0, feedback: null, answers: conDolor })).toEqual({})
      }
    })

    it('capítulo I ignora un dolor y capítulo III ignora un objetivo', () => {
      const cap1 = chapterOf(1)
      const cap3 = chapterOf(3)
      const obj = screenOfKind(cap1, 'objetivo')
      const dolor = screenOfKind(cap3, 'dolor')
      expect(
        caminoCompleteBody(cap1, { index: 0, feedback: null, answers: { [obj.n]: 'tiempo' } }),
      ).toEqual({})
      expect(
        caminoCompleteBody(cap3, { index: 0, feedback: null, answers: { [dolor.n]: 'fuerza' } }),
      ).toEqual({})
    })

    it('el número de capítulo manda: la misma pantalla en otro capítulo no manda nada', () => {
      const cap1 = chapterOf(1)
      const cap3 = chapterOf(3)
      const obj = screenOfKind(cap1, 'objetivo')
      const dolor = screenOfKind(cap3, 'dolor')
      const conObjetivo = { index: 0, feedback: null, answers: { [obj.n]: 'fuerza' } }
      const conDolor = { index: 0, feedback: null, answers: { [dolor.n]: 'tiempo' } }
      for (const step of [2, 3, 4, 7] as const) {
        expect(caminoCompleteBody({ ...cap1, step }, conObjetivo)).toEqual({})
      }
      for (const step of [1, 2, 4, 7] as const) {
        expect(caminoCompleteBody({ ...cap3, step }, conDolor)).toEqual({})
      }
    })

    it('una clave inventada nunca sale (lista cerrada, T-228-12-01)', () => {
      const cap = chapterOf(1)
      const obj = screenOfKind(cap, 'objetivo')
      for (const mala of ['hackeo', '', 'Fuerza', '__proto__']) {
        expect(
          caminoCompleteBody(cap, { index: 0, feedback: null, answers: { [obj.n]: mala } }),
        ).toEqual({})
      }
    })

    it('las respuestas de las preguntas no se cuelan en el cuerpo', () => {
      const cap = chapterOf(1)
      const q = questionsOf(cap)[0]!
      const s = answerCaminoScreen(startCaminoPlayer(), q, q.correct).state
      expect(caminoCompleteBody(cap, s)).toEqual({})
    })

    it('las únicas claves posibles son goal y painPoint, nunca las dos, nunca userId (T-228-12-03)', () => {
      for (const c of CAMINO_CHAPTERS) {
        let state = startCaminoPlayer()
        for (const s of c.screens) {
          const choice = validChoice(s)
          if (choice !== null) state = answerCaminoScreen(state, s, choice).state
        }
        const body = caminoCompleteBody(c, state)
        const keys = Object.keys(body)
        expect(keys.length).toBeLessThanOrEqual(1)
        for (const k of keys) expect(['goal', 'painPoint']).toContain(k)
      }
    })
  })

  describe('caminoCanAdvance', () => {
    it('pregunta: no se puede avanzar sin responder y sí al responder', () => {
      const q = questionsOf(chapterOf(1))[0]!
      expect(caminoCanAdvance(q, startCaminoPlayer())).toBe(false)
      const r = answerCaminoScreen(startCaminoPlayer(), q, wrongChoice(q))
      expect(caminoCanAdvance(q, r.state)).toBe(true)
    })

    it('objetivo y dolor: «Listo» aparece recién al elegir', () => {
      const obj = screenOfKind(chapterOf(1), 'objetivo')
      const dolor = screenOfKind(chapterOf(3), 'dolor')
      expect(caminoCanAdvance(obj, startCaminoPlayer())).toBe(false)
      expect(caminoCanAdvance(dolor, startCaminoPlayer())).toBe(false)
      expect(
        caminoCanAdvance(obj, answerCaminoScreen(startCaminoPlayer(), obj, 'fuerza').state),
      ).toBe(true)
      expect(
        caminoCanAdvance(dolor, answerCaminoScreen(startCaminoPlayer(), dolor, 'nada').state),
      ).toBe(true)
    })

    it.each(['apertura', 'bienvenida', 'lamina', 'cierre'] as const)(
      '%s: siempre se puede avanzar',
      (kind) => {
        expect(caminoCanAdvance(screenOfKind(chapterWith(kind), kind), startCaminoPlayer())).toBe(
          true,
        )
      },
    )

    it('la respuesta de una pregunta no habilita otra pregunta', () => {
      const [q1, q2] = questionsOf(chapterOf(1))
      const s = answerCaminoScreen(startCaminoPlayer(), q1!, q1!.correct).state
      expect(caminoCanAdvance(q2!, s)).toBe(false)
    })
  })

  describe('caminoTapAdvances', () => {
    it.each([
      ['apertura', true],
      ['bienvenida', true],
      ['lamina', true],
      ['pregunta', false],
      ['objetivo', false],
      ['cierre', false],
    ] as const)('%s: %s', (kind, esperado) => {
      expect(caminoTapAdvances(screenOfKind(chapterWith(kind), kind))).toBe(esperado)
    })

    it('dolor: false', () => {
      expect(caminoTapAdvances(screenOfKind(chapterOf(3), 'dolor'))).toBe(false)
    })
  })

  describe('caminoSkipAvailable', () => {
    it('modo metodo: nunca hay «Saltear»', () => {
      for (const c of CAMINO_CHAPTERS) {
        for (const s of c.screens) expect(caminoSkipAvailable(s, 'metodo')).toBe(false)
      }
    })

    it('el cierre nunca tiene «Saltear», en ningún modo', () => {
      for (const c of CAMINO_CHAPTERS) {
        for (const mode of ALL_MODES) {
          expect(caminoSkipAvailable(screenOfKind(c, 'cierre'), mode)).toBe(false)
        }
      }
    })

    it('en los otros modos sigue lo que dice cada pantalla', () => {
      for (const c of CAMINO_CHAPTERS) {
        for (const s of c.screens) {
          for (const mode of FULL_MODES) expect(caminoSkipAvailable(s, mode)).toBe(s.skip)
        }
      }
    })
  })

  describe('siempre hay salida', () => {
    /** Estados representativos: vacío, todo respondido bien, todo respondido mal. */
    function states(c: CaminoChapter): CaminoPlayerState[] {
      const vacio = startCaminoPlayer()
      let bien = startCaminoPlayer()
      let mal = startCaminoPlayer()
      for (const s of c.screens) {
        const choice = validChoice(s)
        if (choice !== null) bien = answerCaminoScreen(bien, s, choice).state
        if (s.kind === 'pregunta') mal = answerCaminoScreen(mal, s, wrongChoice(s)).state
      }
      return [vacio, bien, mal]
    }

    it('desde cualquier pantalla, en cualquier modo y estado, hay un botón que saca al alumno', () => {
      let revisadas = 0
      for (const c of CAMINO_CHAPTERS) {
        for (const mode of ALL_MODES) {
          for (const screen of caminoScreensFor(c, mode)) {
            for (const state of states(c)) {
              const salida =
                caminoSkipAvailable(screen, mode) ||
                caminoCanAdvance(screen, state) ||
                caminoTapAdvances(screen)
              expect(salida, `capítulo ${c.step} pantalla ${screen.n} modo ${mode}`).toBe(true)
              revisadas += 1
            }
          }
        }
      }
      expect(revisadas).toBeGreaterThan(0)
    })

    it('toda pantalla que bloquea el avance (pregunta, objetivo, dolor) ofrece «Saltear» en los modos con preguntas', () => {
      for (const c of CAMINO_CHAPTERS) {
        for (const mode of FULL_MODES) {
          for (const screen of caminoScreensFor(c, mode)) {
            if (caminoCanAdvance(screen, startCaminoPlayer())) continue
            expect(
              caminoSkipAvailable(screen, mode),
              `capítulo ${c.step} pantalla ${screen.n}`,
            ).toBe(true)
          }
        }
      }
    })

    it('en modo metodo ninguna pantalla bloquea el avance', () => {
      for (const c of CAMINO_CHAPTERS) {
        for (const screen of caminoScreensFor(c, 'metodo')) {
          expect(caminoCanAdvance(screen, startCaminoPlayer())).toBe(true)
        }
      }
    })

    it.each(ALL_MODES)(
      'avanzando desde el inicio sin responder nada se llega a fin en modo %s',
      (mode) => {
        for (const c of CAMINO_CHAPTERS) {
          const total = caminoScreensFor(c, mode).length
          let state: CaminoPlayerState | 'fin' = startCaminoPlayer()
          let pasos = 0
          while (state !== 'fin') {
            state = advanceCaminoPlayer(state, total)
            pasos += 1
            expect(pasos).toBeLessThanOrEqual(total)
          }
          expect(pasos).toBe(total)
        }
      },
    )

    it('cada capítulo termina con un cierre en todos los modos', () => {
      for (const c of CAMINO_CHAPTERS) {
        for (const mode of ALL_MODES) {
          const screens = caminoScreensFor(c, mode)
          expect(screens[screens.length - 1]?.kind).toBe('cierre')
        }
      }
    })
  })

  describe('recorrido completo', () => {
    it("capítulo I en pingpong: bien, mal, objetivo y 'fin' en exactamente 7 pasos", () => {
      const cap = chapterOf(1)
      const screens = caminoScreensFor(cap, 'pingpong')
      let state: CaminoPlayerState | 'fin' = startCaminoPlayer()
      let preguntasBien = 0
      let preguntasMal = 0
      let pasos = 0
      while (state !== 'fin') {
        const screen = screens[state.index]!
        if (screen.kind === 'pregunta') {
          if (preguntasBien === 0) {
            const r = answerCaminoScreen(state, screen, screen.correct)
            expect(r.correct).toBe(true)
            state = r.state
            preguntasBien += 1
          } else {
            const r = answerCaminoScreen(state, screen, wrongChoice(screen))
            expect(r.correct).toBe(false)
            state = r.state
            preguntasMal += 1
          }
        } else if (screen.kind === 'objetivo') {
          state = answerCaminoScreen(state, screen, 'resistencia').state
        }
        expect(caminoCanAdvance(screen, state)).toBe(true)
        state = advanceCaminoPlayer(state, screens.length)
        pasos += 1
      }
      expect(pasos).toBe(7)
      expect(preguntasBien).toBe(1)
      expect(preguntasMal).toBe(1)
    })

    it('el cuerpo del capítulo I tras el recorrido lleva el objetivo elegido', () => {
      const cap = chapterOf(1)
      const obj = screenOfKind(cap, 'objetivo')
      let state = startCaminoPlayer()
      state = answerCaminoScreen(state, obj, 'resistencia').state
      state = advanceCaminoPlayer(state, 7) as CaminoPlayerState
      expect(caminoCompleteBody(cap, state)).toEqual({ goal: 'resistencia' })
    })
  })
})

describe('caminoModeWrites (228-27: leer en El método no escribe)', () => {
  it.each(['splash', 'pingpong'] as const)('%s escribe y registra', (mode) => {
    expect(caminoModeWrites(mode)).toBe(true)
  })

  it.each(['metodo', 'dev'] as const)('%s no escribe ni registra', (mode) => {
    expect(caminoModeWrites(mode)).toBe(false)
  })

  it('cubre los cuatro modos: exactamente dos escriben', () => {
    expect(ALL_MODES.filter((m) => caminoModeWrites(m))).toEqual(['splash', 'pingpong'])
  })
})

// Fase 228, plan 30 (Franco, 16-12): la moneda del cierre muestra lo que el servidor acreditó de verdad en ESE pedido.
describe('caminoCloseCoin: la moneda del cierre sale del monto real', () => {
  function cierreDe(step: number, mode: CaminoPlayerMode): CaminoScreen {
    const chapter = caminoChapter(step)
    if (chapter === null) throw new Error(`sin capítulo ${step}`)
    const screens = caminoScreensFor(chapter, mode)
    const last = screens[screens.length - 1]
    if (last === undefined) throw new Error('sin pantallas')
    return last
  }

  it.each([1, 2, 3, 4, 5, 6, 7])(
    'el cierre del capítulo %i lleva moneda en los modos con Aura',
    (step) => {
      for (const mode of FULL_MODES) {
        const coin = caminoCloseCoin(cierreDe(step, mode), 1)
        expect(coin, `modo ${mode}`).not.toBeNull()
        expect(coin?.symbol).toBe('✦')
        expect(coin?.label).toBe('AURA')
      }
    },
  )

  it('con 1 dice +1 y con 6 dice +6 (el cierre que completa los siete)', () => {
    expect(caminoCloseCoin(cierreDe(2, 'pingpong'), 1)?.amount).toBe('+1')
    expect(caminoCloseCoin(cierreDe(7, 'pingpong'), 6)?.amount).toBe('+6')
    expect(caminoCloseCoin(cierreDe(1, 'splash'), 1)?.amount).toBe('+1')
  })

  it('el monto es el que se pasa, sin inventar ninguno del contenido', () => {
    for (const n of [1, 2, 5, 6, 12]) {
      expect(caminoCloseCoin(cierreDe(3, 'pingpong'), n)?.amount).toBe(`+${n}`)
    }
  })

  it('con 0 (ya estaba cobrado) no se ve ninguna moneda pero el lugar queda', () => {
    const coin = caminoCloseCoin(cierreDe(4, 'pingpong'), 0)
    expect(coin).not.toBeNull()
    expect(coin?.amount).toBeNull()
  })

  it('con monto desconocido (null, undefined, negativo, no entero, NaN) no se ve ninguna moneda', () => {
    for (const awarded of [null, undefined, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      const coin = caminoCloseCoin(cierreDe(5, 'pingpong'), awarded)
      expect(coin?.amount, `awarded=${String(awarded)}`).toBeNull()
    }
  })

  it('en El método no hay moneda ni lugar para ella, con cualquier monto', () => {
    for (const step of [1, 2, 3, 4, 5, 6, 7]) {
      for (const awarded of [null, 0, 1, 6]) {
        expect(caminoCloseCoin(cierreDe(step, 'metodo'), awarded)).toBeNull()
      }
    }
  })

  it('una pantalla que no es un cierre nunca lleva moneda', () => {
    for (const c of CAMINO_CHAPTERS) {
      for (const screen of c.screens) {
        if (screen.kind === 'cierre') continue
        expect(caminoCloseCoin(screen, 6), `${c.roman} pantalla ${screen.n}`).toBeNull()
      }
    }
  })

  it('el contenido de los siete cierres no trae ningún monto escrito', () => {
    for (const c of CAMINO_CHAPTERS) {
      const last = c.screens[c.screens.length - 1]
      if (last?.kind !== 'cierre') throw new Error('sin cierre')
      expect(last.coin, `capítulo ${c.roman}`).toEqual({ symbol: '✦', label: 'AURA' })
    }
  })
})
