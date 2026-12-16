import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CAMINO_CHAPTERS } from '../camino-content'
import type { CaminoChapter, CaminoScreen } from '../camino-content'
import { caminoVisualFor } from '../camino-visuals'
import type { CaminoBodyGap } from '../camino-visuals'
import {
  caminoDevAnswerChoice,
  caminoDevAwarded,
  caminoDots,
  caminoFlow,
  caminoKicker,
  caminoIsFinalClose,
  caminoOptionView,
  caminoRomanClass,
  parseCaminoDevQuery,
} from '../screen-view'
import { findAll, parseHtml, type ElementNode } from '../../../../test/camino/sketch-html'

const here = dirname(fileURLToPath(import.meta.url))
const sketchHtml = (sketch: string): string =>
  readFileSync(
    join(here, '..', '..', '..', '..', '..', '.planning', 'sketches', sketch, 'index.html'),
    'utf8',
  )

const allScreens = CAMINO_CHAPTERS.flatMap((c) => c.screens)
function pick<K extends CaminoScreen['kind']>(
  kind: K,
  chapter?: number,
): Extract<CaminoScreen, { kind: K }> {
  const pool = chapter === undefined ? allScreens : (CAMINO_CHAPTERS[chapter - 1]?.screens ?? [])
  const found = pool.find((s) => s.kind === kind)
  if (!found) throw new Error(`no hay pantalla ${kind}`)
  return found as Extract<CaminoScreen, { kind: K }>
}

describe('caminoRomanClass', () => {
  it('traduce el estado del contenido a la clase del HTML', () => {
    expect(caminoRomanClass('done')).toBe('done')
    expect(caminoRomanClass('next')).toBe('next')
    expect(caminoRomanClass('done-now')).toBe('done now')
    expect(caminoRomanClass('none')).toBe('')
    expect(caminoRomanClass(undefined)).toBe('')
  })

  it('el cierre del capítulo II marca I hecho, II recién hecho y el resto sin marcar', () => {
    const cierre = CAMINO_CHAPTERS[1]?.screens.at(-1)
    if (cierre?.kind !== 'cierre') throw new Error('sin cierre')
    expect(cierre.romanStates.map(caminoRomanClass)).toEqual([
      'done',
      'done now',
      '',
      '',
      '',
      '',
      '',
    ])
  })
})

describe('caminoDots', () => {
  it('un punto por pantalla: hechos antes, uno actual, el resto vacíos', () => {
    expect(caminoDots(7, 0)).toEqual(['now', '', '', '', '', '', ''])
    expect(caminoDots(7, 3)).toEqual(['done', 'done', 'done', 'now', '', '', ''])
    expect(caminoDots(4, 3)).toEqual(['done', 'done', 'done', 'now'])
  })

  it('un total raro no lanza', () => {
    expect(caminoDots(0, 0)).toEqual([])
    expect(caminoDots(-3, 1)).toEqual([])
    expect(caminoDots(Number.NaN, 0)).toEqual([])
  })
})

describe('caminoOptionView', () => {
  const pregunta = pick('pregunta', 1)
  const wrong = pregunta.options.find((o) => o !== pregunta.correct) ?? ''
  const third = pregunta.options.find((o) => o !== pregunta.correct && o !== wrong) ?? ''

  it('sin responder, ninguna opción tiene clase ni ícono', () => {
    for (const o of pregunta.options) {
      expect(caminoOptionView(pregunta, {}, o)).toEqual({ cls: '', icon: '' })
    }
  })

  it('respondida bien: la correcta ok con check, el resto dim', () => {
    const answers = { [pregunta.n]: pregunta.correct }
    expect(caminoOptionView(pregunta, answers, pregunta.correct)).toEqual({
      cls: 'ok',
      icon: 'check_circle',
    })
    expect(caminoOptionView(pregunta, answers, wrong)).toEqual({ cls: 'dim', icon: '' })
    expect(caminoOptionView(pregunta, answers, third)).toEqual({ cls: 'dim', icon: '' })
  })

  it('respondida mal: la correcta ok, la elegida bad con cancel, la otra dim', () => {
    const answers = { [pregunta.n]: wrong }
    expect(caminoOptionView(pregunta, answers, pregunta.correct)).toEqual({
      cls: 'ok',
      icon: 'check_circle',
    })
    expect(caminoOptionView(pregunta, answers, wrong)).toEqual({ cls: 'bad', icon: 'cancel' })
    expect(caminoOptionView(pregunta, answers, third)).toEqual({ cls: 'dim', icon: '' })
  })

  it('la respuesta de otra pantalla no cuenta', () => {
    expect(caminoOptionView(pregunta, { [pregunta.n + 1]: wrong }, wrong)).toEqual({
      cls: '',
      icon: '',
    })
  })

  it('objetivo y dolor: la elegida pick con check, las otras sin clase y con el ícono oculto por CSS', () => {
    for (const screen of [pick('objetivo'), pick('dolor')]) {
      const keys = screen.options.map((o) => o.key as string)
      const answers = { [screen.n]: keys[1] ?? '' }
      keys.forEach((key, i) => {
        expect(caminoOptionView(screen, answers, key)).toEqual({
          cls: i === 1 ? 'pick' : '',
          icon: 'check_circle',
        })
      })
    }
  })

  it('una pantalla que no es de opciones no tiene estado', () => {
    expect(caminoOptionView(pick('lamina'), { 2: 'x' }, 'x')).toEqual({ cls: '', icon: '' })
  })
})

describe('caminoIsFinalClose', () => {
  it('solo el cierre del VII (los siete romanos hechos y moneda)', () => {
    const finals = allScreens.filter(caminoIsFinalClose)
    expect(finals).toHaveLength(1)
    expect(CAMINO_CHAPTERS[6]?.screens.at(-1)).toBe(finals[0])
  })

  it('con la moneda en los siete cierres, ninguno de los otros seis es «final»', () => {
    for (const c of CAMINO_CHAPTERS.slice(0, 6)) {
      const cierre = c.screens.at(-1)
      expect(cierre?.kind).toBe('cierre')
      if (cierre?.kind !== 'cierre') continue
      expect(cierre.coin, `capítulo ${c.roman}`).not.toBeNull()
      expect(caminoIsFinalClose(cierre), `capítulo ${c.roman}`).toBe(false)
    }
  })

  it('el cierre del VII sin moneda (El método) deja de ser «final»', () => {
    const cierre = CAMINO_CHAPTERS[6]?.screens.at(-1)
    if (cierre?.kind !== 'cierre') throw new Error('sin cierre')
    expect(caminoIsFinalClose({ ...cierre, coin: null })).toBe(false)
  })
})

describe('caminoDevAwarded', () => {
  it('sin ?a= es el nominal: +1 por ping pong y +6 en el VII', () => {
    for (const step of [1, 2, 3, 4, 5, 6]) expect(caminoDevAwarded(step, null)).toBe(1)
    expect(caminoDevAwarded(7, null)).toBe(6)
  })

  it('?a= manda, también el 0 (sin moneda)', () => {
    expect(caminoDevAwarded(3, 0)).toBe(0)
    expect(caminoDevAwarded(7, 1)).toBe(1)
  })
})

describe('caminoFlow', () => {
  it('sin figura, solo los párrafos en orden', () => {
    expect(caminoFlow(2, false, 1)).toEqual([
      { kind: 'body', index: 0 },
      { kind: 'body', index: 1 },
    ])
    expect(caminoFlow(0, false, 0)).toEqual([])
  })

  it('la figura va después de figureAt párrafos', () => {
    expect(caminoFlow(2, true, 0).map((i) => i.kind)).toEqual(['figure', 'body', 'body'])
    expect(caminoFlow(2, true, 1).map((i) => i.kind)).toEqual(['body', 'figure', 'body'])
    expect(caminoFlow(2, true, 2).map((i) => i.kind)).toEqual(['body', 'body', 'figure'])
  })

  it('figureAt fuera de rango o raro se acota y no lanza', () => {
    expect(caminoFlow(2, true, 9).map((i) => i.kind)).toEqual(['body', 'body', 'figure'])
    expect(caminoFlow(2, true, -4).map((i) => i.kind)).toEqual(['figure', 'body', 'body'])
    expect(caminoFlow(2, true, Number.NaN).map((i) => i.kind)).toEqual(['figure', 'body', 'body'])
    expect(caminoFlow(0, true, 3)).toEqual([{ kind: 'figure' }])
  })

  it('con el contenido real: todas las figuras caen donde dice el HTML (índice de párrafo)', () => {
    for (const screen of allScreens) {
      if (screen.kind !== 'lamina' || screen.figure === null) continue
      const flow = caminoFlow(screen.paragraphs.length, true, screen.figureAt)
      expect(flow.filter((i) => i.kind === 'figure')).toHaveLength(1)
      expect(flow.findIndex((i) => i.kind === 'figure')).toBe(screen.figureAt)
      expect(flow.filter((i) => i.kind === 'body')).toHaveLength(screen.paragraphs.length)
    }
  })
})

describe('caminoKicker', () => {
  it('el dolor usa el lead; el resto, su kicker', () => {
    const dolor = pick('dolor')
    expect(caminoKicker(dolor)).toBe(dolor.lead)
    expect(dolor.kicker).toBeNull()
    for (const s of allScreens) {
      if (s.kind !== 'dolor') expect(caminoKicker(s)).toBe(s.kicker)
    }
  })
})

describe('parseCaminoDevQuery', () => {
  it('lee s, r y f válidos', () => {
    expect(parseCaminoDevQuery({ s: '4', r: 'mal', f: 'fa2' }, 7)).toEqual({
      index: 3,
      answer: 'mal',
      still: 'fa2',
      awarded: null,
    })
    expect(parseCaminoDevQuery({ s: '1', r: 'bien', f: 'final' }, 7)).toEqual({
      index: 0,
      answer: 'bien',
      still: 'final',
      awarded: null,
    })
    expect(parseCaminoDevQuery({ s: '7', r: 'none', f: 'fa1' }, 7)).toEqual({
      index: 6,
      answer: 'none',
      still: 'fa1',
      awarded: null,
    })
  })

  it('sin query, los valores por defecto', () => {
    expect(parseCaminoDevQuery({}, 7)).toEqual({
      index: 0,
      answer: 'none',
      still: null,
      awarded: null,
    })
  })

  it('s fuera de 1..total o no numérico va a la primera pantalla', () => {
    for (const s of ['0', '8', '-1', '2.5', 'abc', '', ' 3', '3 ', '99999', '1e1']) {
      expect(parseCaminoDevQuery({ s }, 7).index, `s=${JSON.stringify(s)}`).toBe(0)
    }
    expect(parseCaminoDevQuery({ s: '6' }, 6).index).toBe(5)
    expect(parseCaminoDevQuery({ s: '7' }, 6).index).toBe(0)
  })

  it('valores raros (repetidos, objetos, mayúsculas, números) vuelven al defecto y nunca lanzan', () => {
    const raros: unknown[] = [['1', '2'], null, undefined, 3, {}, true, 'BIEN', 'Mal', 'x', '']
    for (const v of raros) {
      expect(() => parseCaminoDevQuery({ s: v, r: v, f: v }, 7)).not.toThrow()
      expect(parseCaminoDevQuery({ s: v, r: v, f: v }, 7)).toEqual({
        index: 0,
        answer: 'none',
        still: null,
        awarded: null,
      })
    }
  })

  it('a: el monto de la moneda de las capturas, solo con 1 a 3 cifras', () => {
    expect(parseCaminoDevQuery({ a: '1' }, 7).awarded).toBe(1)
    expect(parseCaminoDevQuery({ a: '6' }, 7).awarded).toBe(6)
    expect(parseCaminoDevQuery({ a: '0' }, 7).awarded).toBe(0)
    for (const a of ['-1', '1.5', 'x', '', '1234', ' 1', ['1'], null, 3]) {
      expect(parseCaminoDevQuery({ a }, 7).awarded, `a=${JSON.stringify(a)}`).toBeNull()
    }
  })

  it('un total raro no lanza y manda a la primera', () => {
    expect(parseCaminoDevQuery({ s: '3' }, 0).index).toBe(0)
    expect(parseCaminoDevQuery({ s: '3' }, Number.NaN).index).toBe(0)
  })
})

describe('caminoDevAnswerChoice', () => {
  const pregunta = pick('pregunta', 1)

  it('pregunta bien = la correcta; mal = la primera que no es la correcta', () => {
    expect(caminoDevAnswerChoice(pregunta, 'bien')).toBe(pregunta.correct)
    const mal = caminoDevAnswerChoice(pregunta, 'mal')
    expect(mal).toBe(pregunta.options.find((o) => o !== pregunta.correct))
    expect(mal).not.toBe(pregunta.correct)
  })

  it('objetivo y dolor: la opción de índice 1, bien o mal', () => {
    const goal = pick('objetivo')
    const pain = pick('dolor')
    for (const answer of ['bien', 'mal'] as const) {
      expect(caminoDevAnswerChoice(goal, answer)).toBe(goal.options[1]?.key)
      expect(caminoDevAnswerChoice(pain, answer)).toBe(pain.options[1]?.key)
    }
  })

  it('none y las pantallas sin respuesta no responden nada', () => {
    expect(caminoDevAnswerChoice(pregunta, 'none')).toBeNull()
    expect(caminoDevAnswerChoice(pick('objetivo'), 'none')).toBeNull()
    expect(caminoDevAnswerChoice(pick('lamina'), 'bien')).toBeNull()
    expect(caminoDevAnswerChoice(pick('apertura'), 'mal')).toBeNull()
    expect(caminoDevAnswerChoice(pick('cierre'), 'bien')).toBeNull()
  })
})

// ───────────────────── Decoración contra los HTML ─────────────────────

const px = (style: string | undefined, prop: string): number | undefined => {
  const m = new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*(\\d+)px`).exec(style ?? '')
  return m ? Number(m[1]) : undefined
}

function sketchScreens(chapter: CaminoChapter): Map<number, ElementNode> {
  const root = parseHtml(sketchHtml(chapter.sketch))
  const secs = findAll(root, (el) => el.tag === 'section' && el.classes.includes('screen'))
  return new Map(secs.map((s) => [Number(s.attrs['data-s']), s]))
}

describe('camino-visuals contra los siete HTML', () => {
  describe.each(CAMINO_CHAPTERS.map((c): [string, CaminoChapter] => [c.sketch, c]))(
    '%s',
    (_sketch, chapter) => {
      const screens = sketchScreens(chapter)

      it('titleGap y bodyGaps son los px de los style inline, pantalla por pantalla', () => {
        expect(screens.size).toBe(chapter.screens.length)
        for (const screen of chapter.screens) {
          const sec = screens.get(screen.n)
          if (!sec) throw new Error(`el HTML no tiene la pantalla ${screen.n}`)
          const visual = caminoVisualFor(chapter.sketch, screen.n)

          const titles = findAll(sec, (el) => el.classes.includes('q-title'))
          expect(px(titles[0]?.attrs.style, 'margin-bottom'), `título ${screen.n}`).toBe(
            visual.titleGap,
          )

          const bodies = findAll(sec, (el) => el.classes.includes('body'))
          const fromHtml: CaminoBodyGap[] = bodies.map((b) => {
            const gap: CaminoBodyGap = {}
            const top = px(b.attrs.style, 'margin-top')
            const bottom = px(b.attrs.style, 'margin-bottom')
            if (top !== undefined) gap.top = top
            if (bottom !== undefined) gap.bottom = bottom
            return gap
          })
          const hasAny = fromHtml.some((g) => g.top !== undefined || g.bottom !== undefined)
          if (!hasAny) {
            expect(visual.bodyGaps, `párrafos ${screen.n}`).toBeUndefined()
          } else {
            expect(visual.bodyGaps, `párrafos ${screen.n}`).toEqual(fromHtml)
          }
        }
      })

      it('el ancho del párrafo de la bienvenida es el del CSS del HTML (290 o 320)', () => {
        const css = /\.welcome \.body \{ max-width: (\d+)px/.exec(sketchHtml(chapter.sketch))
        for (const screen of chapter.screens) {
          const visual = caminoVisualFor(chapter.sketch, screen.n)
          if (screen.kind === 'bienvenida') {
            expect(css, 'el HTML debe tener .welcome .body').not.toBeNull()
            expect(visual.welcomeBodyWidth, `bienvenida ${screen.n}`).toBe(Number(css?.[1]))
          } else {
            expect(visual.welcomeBodyWidth, `pantalla ${screen.n}`).toBeUndefined()
          }
        }
      })

      it('los escalones con etiqueta llevan margin-top:30px en el HTML (lo deduce la vista del contenido)', () => {
        for (const screen of chapter.screens) {
          const sec = screens.get(screen.n)
          const stairs = sec ? findAll(sec, (el) => el.classes.includes('stairs')) : []
          if (stairs.length === 0) continue
          const labelled =
            screen.kind === 'lamina' &&
            screen.figure?.kind === 'escalones' &&
            screen.figure.bars.some((b) => b.label !== null)
          expect(px(stairs[0]?.attrs.style, 'margin-top'), `escalones ${screen.n}`).toBe(
            labelled ? 30 : undefined,
          )
        }
      })
    },
  )

  it('una pantalla sin ajustes devuelve {} y una desconocida también', () => {
    expect(caminoVisualFor('063-splash-primer-login', 1)).toEqual({})
    expect(caminoVisualFor('069-ping-pong-7-aura', 99)).toEqual({})
  })

  it('los valores puntuales de los HTML', () => {
    expect(caminoVisualFor('064-ping-pong-2-clase', 2).titleGap).toBe(14)
    expect(caminoVisualFor('065-ping-pong-3-semana', 2)).toEqual({
      titleGap: 4,
      bodyGaps: [{ bottom: 14 }],
    })
    expect(caminoVisualFor('067-ping-pong-5-formatos', 3).bodyGaps).toEqual([{ top: 12 }])
    expect(caminoVisualFor('065-ping-pong-3-semana', 1).welcomeBodyWidth).toBe(290)
    expect(caminoVisualFor('066-ping-pong-4-ejercicios', 1).welcomeBodyWidth).toBe(320)
  })
})

describe('sin textos del alumno en los helpers', () => {
  it('screen-view.ts y camino-visuals.ts no escriben ningún texto de las pantallas', () => {
    for (const file of ['screen-view.ts', 'camino-visuals.ts']) {
      const source = readFileSync(join(here, '..', file), 'utf8')
      expect(source, file).not.toMatch(/Saltear|Tocá para|¡Correcto!|Casi\./)
    }
  })
})
