import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { PlanHistoryItem, PlanSummary, PlanSummaryItem } from '../../types'
import { buildPlanCard } from '../plan-card'
import { buildPlanTimeline } from '../plan-timeline'

// Fase 220 (plan 08, D-21): la tarjeta de planes de Oráculo es "Tu plan". El modelo solo decide cuál de
// tres cosas se dibuja (cargando, error, lista) y si lleva el punto; lo que dice la tarjeta lista es
// EXACTAMENTE el modelo de Planes. Todo relativo al año en curso: no vence con el calendario.

const Y = new Date().getFullYear()
const TODAY = `${Y}-10-28`
const d = (mmdd: string): string => `${Y}-${mmdd}`

function item(over: Partial<PlanSummaryItem> = {}): PlanSummaryItem {
  return {
    id: 1,
    planId: 10,
    planName: 'Mensual 3x semana',
    planCategory: 'regular',
    status: 'active',
    startDate: d('10-20'),
    endDate: d('11-19'),
    pauseEndDate: null,
    classesPerWeek: 3,
    classesRemaining: null,
    classesBudget: null,
    isNew: false,
    ...over,
  }
}

function summary(over: Partial<PlanSummary> = {}): PlanSummary {
  return { current: null, next: null, history: [], hasUnseen: false, ...over }
}

const lastPlan = (): PlanHistoryItem => ({
  id: 99,
  planName: 'Libre mensual',
  startDate: d('09-01'),
  endDate: d('09-30'),
})

interface Input {
  summary: PlanSummary | null
  today: string | null
  loadFailed: boolean
  hasUnseenPlan: boolean
}

function card(over: Partial<Input> = {}): ReturnType<typeof buildPlanCard> {
  return buildPlanCard({
    summary: summary({ current: item() }),
    today: TODAY,
    loadFailed: false,
    hasUnseenPlan: false,
    ...over,
  })
}

describe('buildPlanCard: lista (la tarjeta dice lo mismo que Planes)', () => {
  it('con plan vigente, el modelo es el de Tu plan, tal cual', () => {
    const s = summary({ current: item(), next: item({ id: 2, startDate: d('11-20') }) })
    const model = card({ summary: s })
    expect(model.state).toBe('ready')
    if (model.state !== 'ready') throw new Error('se esperaba ready')
    expect(model.timeline).toEqual(buildPlanTimeline(s, TODAY))
    expect(model.timeline.kind).toBe('timeline')
  })

  it('con un plan por vencer, tampoco hay una segunda regla: sigue siendo el modelo de Tu plan', () => {
    const s = summary({ current: item({ endDate: d('10-30') }) })
    const model = card({ summary: s })
    if (model.state !== 'ready') throw new Error('se esperaba ready')
    expect(model.timeline).toEqual(buildPlanTimeline(s, TODAY))
  })

  it('sin plan vigente pero con historial, la tarjeta es la de "Sin plan activo" de Planes', () => {
    const s = summary({ history: [lastPlan()] })
    const model = card({ summary: s })
    if (model.state !== 'ready') throw new Error('se esperaba ready')
    expect(model.timeline.kind).toBe('no-plan')
    expect(model.timeline).toEqual(buildPlanTimeline(s, TODAY))
  })

  it('un alumno que nunca tuvo plan ve la bienvenida de Planes', () => {
    const s = summary()
    const model = card({ summary: s })
    if (model.state !== 'ready') throw new Error('se esperaba ready')
    expect(model.timeline.kind).toBe('welcome')
    expect(model.timeline).toEqual(buildPlanTimeline(s, TODAY))
  })

  it('"hoy" entra al modelo: con otro día el resultado cambia con el de Planes', () => {
    const s = summary({ current: item({ endDate: d('11-19') }) })
    const other = `${Y}-11-17`
    const model = card({ summary: s, today: other })
    if (model.state !== 'ready') throw new Error('se esperaba ready')
    expect(model.timeline).toEqual(buildPlanTimeline(s, other))
    expect(model.timeline).not.toEqual(buildPlanTimeline(s, TODAY))
  })
})

describe('buildPlanCard: cargando y error', () => {
  it('sin resumen y sin falla: cargando', () => {
    expect(card({ summary: null }).state).toBe('loading')
  })

  it('sin resumen, con "hoy" y sin falla: cargando (el perfil llegó, el resumen todavía no)', () => {
    expect(card({ summary: null, today: TODAY, loadFailed: false }).state).toBe('loading')
  })

  it('con resumen pero sin "hoy" (sin perfil todavía): cargando', () => {
    expect(card({ today: null }).state).toBe('loading')
  })

  it('sin resumen y con la carga fallida: error (nunca cargando eterno ni "sin plan")', () => {
    expect(card({ summary: null, loadFailed: true }).state).toBe('error')
  })

  it('sin resumen, sin "hoy" y con la carga fallida: error', () => {
    expect(card({ summary: null, today: null, loadFailed: true }).state).toBe('error')
  })

  it('con resumen pero sin "hoy" y con la carga fallida: error (no hay nada que dibujar)', () => {
    expect(card({ today: null, loadFailed: true }).state).toBe('error')
  })

  it('un resumen anterior gana sobre una falla posterior: se sigue mostrando', () => {
    const s = summary({ current: item() })
    const model = card({ summary: s, loadFailed: true })
    expect(model.state).toBe('ready')
  })
})

describe('buildPlanCard: el punto sale solo de hasUnseenPlan (D-11, D-13)', () => {
  const states: [string, Partial<Input>][] = [
    ['lista', { summary: summary({ current: item() }) }],
    ['lista sin plan', { summary: summary({ history: [lastPlan()] }) }],
    ['cargando', { summary: null }],
    ['error', { summary: null, loadFailed: true }],
  ]

  for (const [name, over] of states) {
    it(`${name}: hasNotice es hasUnseenPlan`, () => {
      expect(card({ ...over, hasUnseenPlan: true }).hasNotice).toBe(true)
      expect(card({ ...over, hasUnseenPlan: false }).hasNotice).toBe(false)
    })
  }

  it('el "sin ver" del resumen del servidor no prende el punto (lo manda el aviso de la barra)', () => {
    const s = summary({ current: item({ isNew: true }), hasUnseen: true })
    expect(card({ summary: s, hasUnseenPlan: false }).hasNotice).toBe(false)
  })

  it('el aviso prende el punto aunque el resumen no tenga nada sin ver', () => {
    const s = summary({ current: item(), hasUnseen: false })
    expect(card({ summary: s, hasUnseenPlan: true }).hasNotice).toBe(true)
  })

  it('un plan por vencer o vencido no prende el punto por sí solo (D-15)', () => {
    const expiring = summary({ current: item({ endDate: d('10-29') }) })
    const expired = summary({ history: [lastPlan()] })
    expect(card({ summary: expiring }).hasNotice).toBe(false)
    expect(card({ summary: expired }).hasNotice).toBe(false)
  })
})

describe('plan-card.ts: lectura del archivo', () => {
  const SOURCE = readFileSync(fileURLToPath(new URL('../plan-card.ts', import.meta.url)), 'utf8')
  const CODE = SOURCE.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

  it('arma el modelo de Planes con una sola llamada a buildPlanTimeline y no decide nada más', () => {
    expect(CODE.match(/buildPlanTimeline\(/g) ?? []).toHaveLength(1)
    for (const forbidden of [
      'EXPIRING_SOON_DAYS',
      'daysLeft',
      'classesRemaining',
      'formatShortDateEs',
      'oraculo-copy',
    ]) {
      expect(CODE, forbidden).not.toContain(forbidden)
    }
  })

  it('el punto no lee el resumen', () => {
    expect(CODE).not.toMatch(/\.hasUnseen(?!Plan)/)
    expect(CODE).not.toMatch(/hasNotice:\s*input\.summary/)
  })
})
