import { describe, it, expect } from 'vitest'
import type { PeriodItem } from 'src/modules/share/period-notice'
import type { SharePeriodResponse } from 'src/modules/share/period-api'
import type { ExerciseLine } from 'src/modules/share/year-types'
import {
  exerciseLineText,
  splitExerciseLine,
  EXERCISE_SEPARATOR,
  initialPeriodTab,
  periodCardView,
  periodTabs,
} from '../agora-period-card'

// Fase 227, plan 15 (D-09, D-10, D-11; supuesto 1): qué muestra la tarjeta «Tu resumen» de Ágora.

function week(over: Partial<PeriodItem> = {}): PeriodItem {
  return {
    ref: 20261207,
    start: '2026-12-07',
    end: '2026-12-13',
    sessions: 4,
    exercises: [],
    shared: false,
    ...over,
  }
}
function month(over: Partial<PeriodItem> = {}): PeriodItem {
  return {
    ref: 202611,
    start: '2026-11-01',
    end: '2026-11-30',
    sessions: 12,
    exercises: [],
    shared: false,
    ...over,
  }
}
function data(w: PeriodItem | null, m: PeriodItem | null): SharePeriodResponse {
  return { eligible: true, today: '2026-12-14', auraPerShare: 2, week: w, month: m }
}

const LINES: ExerciseLine[] = [
  { family: 'squats', unit: 'reps', atLeast: 75 },
  { family: 'plank', unit: 'minutes', atLeast: 1 },
  { family: 'vertical', unit: 'minutes', atLeast: 1 },
  { family: 'pullUps', unit: 'reps', atLeast: 15 },
]

describe('periodTabs (D-09, D-11, supuesto 1)', () => {
  it('no elegible: ninguna', () => {
    expect(periodTabs({ eligible: false })).toEqual([])
  })
  it('ni semana ni mes: ninguna (D-11, no hay tarjeta)', () => {
    expect(periodTabs(data(null, null))).toEqual([])
  })
  it('solo el mes: solo el mes', () => {
    expect(periodTabs(data(null, month()))).toEqual(['month'])
  })
  it('solo la semana: solo la semana', () => {
    expect(periodTabs(data(week(), null))).toEqual(['week'])
  })
  it('las dos: semana y después mes', () => {
    expect(periodTabs(data(week(), month()))).toEqual(['week', 'month'])
  })
})

describe('initialPeriodTab (D-09)', () => {
  it('sin pestañas: null', () => {
    expect(initialPeriodTab({ eligible: false })).toBeNull()
    expect(initialPeriodTab(data(null, null))).toBeNull()
  })
  it('las dos sin compartir: la semana', () => {
    expect(initialPeriodTab(data(week(), month()))).toBe('week')
  })
  it('semana compartida y mes no: el mes', () => {
    expect(initialPeriodTab(data(week({ shared: true }), month()))).toBe('month')
  })
  it('mes compartido y semana no: la semana', () => {
    expect(initialPeriodTab(data(week(), month({ shared: true })))).toBe('week')
  })
  it('las dos compartidas: la semana', () => {
    expect(initialPeriodTab(data(week({ shared: true }), month({ shared: true })))).toBe('week')
  })
  it('solo el mes: el mes, esté o no compartido', () => {
    expect(initialPeriodTab(data(null, month()))).toBe('month')
    expect(initialPeriodTab(data(null, month({ shared: true })))).toBe('month')
  })
  it('solo la semana compartida: la semana', () => {
    expect(initialPeriodTab(data(week({ shared: true }), null))).toBe('week')
  })
})

describe('exerciseLineText (D-13 de la 225.1)', () => {
  it('las cuatro familias, en el orden de la pieza', () => {
    expect(exerciseLineText(LINES)).toBe(
      '+ de 15 dominadas · + de 1 min de vertical · + de 1 min de plancha · + de 75 squats',
    )
  })
  it('con una sola, solo esa', () => {
    expect(exerciseLineText([{ family: 'squats', unit: 'reps', atLeast: 75 }])).toBe(
      '+ de 75 squats',
    )
  })
  it('sin líneas: vacío', () => {
    expect(exerciseLineText([])).toBe('')
  })
  it('una línea que no llega al mínimo o con otra unidad no se dice', () => {
    expect(
      exerciseLineText([
        { family: 'pullUps', unit: 'reps', atLeast: 0 },
        { family: 'plank', unit: 'reps', atLeast: 3 },
      ]),
    ).toBe('')
  })
})

describe('splitExerciseLine', () => {
  it('parte la línea en sus ejercicios, enteros, y vuelve a unirse igual', () => {
    const line = exerciseLineText(LINES)
    expect(splitExerciseLine(line)).toEqual([
      '+ de 15 dominadas',
      '+ de 1 min de vertical',
      '+ de 1 min de plancha',
      '+ de 75 squats',
    ])
    expect(splitExerciseLine(line).join(EXERCISE_SEPARATOR)).toBe(line)
  })
  it('sin ejercicios: lista vacía', () => {
    expect(splitExerciseLine('')).toEqual([])
  })
})

describe('periodCardView', () => {
  it('semana: rótulo, número, unidad, período y Aura', () => {
    expect(periodCardView('week', week(), 2)).toEqual({
      kind: 'week',
      label: 'MI SEMANA',
      value: '4',
      unit: 'SESIONES',
      range: 'Del 7 al 13 de diciembre',
      exercises: '',
      shared: false,
      aura: 2,
      sharedNote: null,
    })
  })
  it('compartida: la nota «Ya sumaste el +2»', () => {
    const view = periodCardView('week', week({ shared: true }), 2)
    expect(view.shared).toBe(true)
    expect(view.sharedNote).toBe('Ya sumaste el +2')
  })
  it('sin Aura (gimnasio): ni ficha ni nota, aunque esté compartida', () => {
    const view = periodCardView('week', week({ shared: true }), null)
    expect(view.aura).toBeNull()
    expect(view.sharedNote).toBeNull()
    expect(periodCardView('week', week(), 0).aura).toBeNull()
  })
  it('una sola sesión: «SESIÓN»', () => {
    expect(periodCardView('week', week({ sessions: 1 }), 2).unit).toBe('SESIÓN')
  })
  it('mes: «MI MES» y «Noviembre de 2026»', () => {
    const view = periodCardView('month', month(), 2)
    expect(view.label).toBe('MI MES')
    expect(view.range).toBe('Noviembre de 2026')
    expect(view.value).toBe('12')
  })
  it('lleva la línea de ejercicios del período', () => {
    expect(periodCardView('week', week({ exercises: LINES }), 2).exercises).toContain(
      '+ de 15 dominadas',
    )
  })
})
