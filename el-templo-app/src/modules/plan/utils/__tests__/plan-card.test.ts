import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { PLAN_CARD_COPY } from 'src/constants/oraculo-copy'
import type { PlanSummary } from '../../types'
import { buildPlanCard, type PlanCardInput, type PlanCardModel } from '../plan-card'
import {
  buildPlanTimeline,
  EXPIRING_SOON_DAYS,
  type CurrentNode,
  type GapNode,
  type NextNode,
  type PlanTimelineModel,
} from '../plan-timeline'
import { d, hist, inDays, item, summary, TODAY } from './plan-fixtures'

// Fase 220 (plan 03): un describe por fila de la tabla de estados del UI-SPEC (Pantalla 2).
// Los textos que la tarjeta comparte con "Tu plan" se comparan contra buildPlanTimeline() para el
// mismo resumen; los propios de la tarjeta, contra PLAN_CARD_COPY. Fechas relativas a TODAY.

const COPY = PLAN_CARD_COPY

function card(s: PlanSummary | null, over: Partial<PlanCardInput> = {}): PlanCardModel {
  return buildPlanCard({
    summary: s,
    today: TODAY,
    loadFailed: false,
    hasUnseenPlan: false,
    ...over,
  })
}

const timeline = (s: PlanSummary): PlanTimelineModel => buildPlanTimeline(s, TODAY)

function nodeOf<K extends 'current' | 'gap' | 'next'>(s: PlanSummary, kind: K) {
  const m = timeline(s)
  if (m.kind !== 'timeline') throw new Error(`se esperaba timeline, vino ${m.kind}`)
  const found = m.nodes.find((n) => n.kind === kind)
  if (!found) throw new Error(`falta el nodo ${kind}`)
  return found as K extends 'current' ? CurrentNode : K extends 'gap' ? GapNode : NextNode
}
const curOf = (s: PlanSummary): CurrentNode => nodeOf(s, 'current')
const nextOf = (s: PlanSummary): NextNode => nodeOf(s, 'next')
const gapOf = (s: PlanSummary): GapNode => nodeOf(s, 'gap')

function noPlanOf(s: PlanSummary) {
  const m = timeline(s)
  if (m.kind !== 'no-plan') throw new Error(`se esperaba no-plan, vino ${m.kind}`)
  return m
}
function welcomeOf(s: PlanSummary) {
  const m = timeline(s)
  if (m.kind !== 'welcome') throw new Error(`se esperaba welcome, vino ${m.kind}`)
  return m
}

// ---- resúmenes de cada situación --------------------------------------------------------------
const regular = (days: number, over: Parameters<typeof item>[0] = {}): PlanSummary =>
  summary({ current: item({ endDate: inDays(days), ...over }) })

const pase = (over: Parameters<typeof item>[0] = {}) =>
  item({
    planCategory: 'especial',
    planName: 'Pase Yoga',
    classesPerWeek: null,
    classesRemaining: 3,
    classesBudget: 8,
    endDate: inDays(2),
    ...over,
  })

const proxima = (over: Parameters<typeof item>[0] = {}) =>
  item({
    id: 2,
    status: 'scheduled',
    startDate: inDays(3),
    endDate: inDays(33),
    isNew: true,
    ...over,
  })

const otroPlan = { planId: 11, planName: 'Libre mensual' }

const conProxima = (days: number, nextOver: Parameters<typeof item>[0] = {}): PlanSummary =>
  summary({ current: item({ endDate: inDays(days) }), next: proxima(nextOver) })

const hoySinPlan = (): PlanSummary =>
  summary({ next: proxima(), history: [hist({ endDate: d('10-25') })] })

const vencido = (endDate: string | null = d('10-10')): PlanSummary =>
  summary({ history: [hist({ planName: 'Mensual 2x semana', endDate })] })

const bienvenida = (): PlanSummary => summary()

describe('plan-card · 1. Cargando', () => {
  it('sin resumen y sin falla: solo la pista, sin título ni situación', () => {
    const m = card(null)
    expect(m.state).toBe('loading')
    expect(m.title).toBeNull()
    expect(m.situation).toBeNull()
    expect(m.dial).toEqual({ kind: 'track' })
    expect(m.dialSrText).toBeNull()
    expect(m.cta).toBe(COPY.ctaView)
    expect(m.tone).toBe('base')
    expect(m.busy).toBe(true)
  })

  it('con resumen pero sin "hoy" de la sede (sin perfil): también cargando', () => {
    const m = card(regular(22), { today: null })
    expect(m.state).toBe('loading')
    expect(m.busy).toBe(true)
    expect(m.title).toBeNull()
  })
})

describe('plan-card · 2. Error de carga', () => {
  it('la carga falló y no hay resumen: error, nunca "Todavía no tenés plan"', () => {
    const m = card(null, { loadFailed: true })
    expect(m.state).toBe('error')
    expect(m.title).toBe(COPY.errorTitle)
    expect(m.situation).toBe(COPY.errorHint)
    expect(m.dial).toEqual({ kind: 'icon', icon: 'error_outline' })
    expect(m.dialSrText).toBeNull()
    expect(m.cta).toBe(COPY.ctaView)
    expect(m.tone).toBe('base')
    expect(m.busy).toBe(false)
    expect(JSON.stringify(m)).not.toContain(COPY.noPlanYet)
  })

  it('DP-15: sin "hoy" y con falla sigue siendo error (no carga eterna)', () => {
    const m = card(null, { loadFailed: true, today: null })
    expect(m.state).toBe('error')
    expect(m.busy).toBe(false)
  })

  it('con falla pero con un resumen anterior: se dibuja el resumen, no el error', () => {
    const m = card(regular(22), { loadFailed: true })
    expect(m.state).toBe('active')
    expect(m.title).toBe('Mensual 3x semana')
  })
})

describe('plan-card · 3. Plan vigente', () => {
  it('plan regular a 22 días: nombre, meta, aro de días y "Ver planes"', () => {
    const s = regular(22)
    const c = curOf(s)
    const m = card(s)
    expect(m.state).toBe('active')
    expect(m.title).toBe(c.name)
    expect(m.situation).toBe(c.meta)
    expect(m.situation).toBe('3 clases por semana')
    expect(m.dial).toEqual({
      kind: 'ring',
      value: '22',
      unit: COPY.dial.days,
      progress: c.progress ?? -1,
    })
    expect(m.dialSrText).toBe(c.daysLeftLabel)
    expect(m.dialSrText).toBe('quedan 22 días')
    expect(m.cta).toBe(COPY.ctaView)
    expect(m.tone).toBe('base')
    expect(m.busy).toBe(false)
  })

  it('sin meta (el plan no trae clases por semana): la situación es el rango', () => {
    const s = regular(22, { classesPerWeek: null })
    const c = curOf(s)
    expect(c.meta).toBeNull()
    expect(card(s).situation).toBe(c.range)
  })

  it('pase especial sin tope a 1 día: "1" / "día" y "Ver planes"', () => {
    const s = summary({
      current: pase({ classesBudget: null, classesRemaining: null, endDate: inDays(1) }),
    })
    const m = card(s)
    expect(m.state).toBe('active')
    expect(m.dial).toMatchObject({ kind: 'ring', value: '1', unit: COPY.dial.day })
    expect(m.cta).toBe(COPY.ctaView)
    expect(m.dialSrText).toBe('queda 1 día')
  })

  it('el progreso del aro es exactamente el del nodo actual', () => {
    const s = regular(10)
    const c = curOf(s)
    expect(c.progress).not.toBeNull()
    expect(card(s).dial).toMatchObject({ progress: c.progress })
  })
})

describe('plan-card · 4. Por vencer', () => {
  it(`plan regular a ${EXPIRING_SOON_DAYS} días: "Vence pronto", aro con ese número y "Renovar"`, () => {
    const s = regular(EXPIRING_SOON_DAYS)
    const c = curOf(s)
    const m = card(s)
    expect(m.state).toBe('expiring')
    expect(m.situation).toBe(c.pill?.text)
    expect(m.situation).toBe('Vence pronto')
    expect(m.dial).toMatchObject({
      kind: 'ring',
      value: String(EXPIRING_SOON_DAYS),
      unit: COPY.dial.days,
    })
    expect(m.cta).toBe(COPY.ctaRenew)
    expect(m.dialSrText).toBe(c.daysLeftLabel)
  })

  it('a 1 día: "1" / "día" y "Renovar"', () => {
    const m = card(regular(1))
    expect(m.state).toBe('expiring')
    expect(m.dial).toMatchObject({ value: '1', unit: COPY.dial.day })
    expect(m.cta).toBe(COPY.ctaRenew)
  })

  it(`a ${EXPIRING_SOON_DAYS + 1} días ya no: vigente, "Ver planes" y la meta`, () => {
    const s = regular(EXPIRING_SOON_DAYS + 1)
    const m = card(s)
    expect(m.state).toBe('active')
    expect(m.cta).toBe(COPY.ctaView)
    expect(m.situation).toBe(curOf(s).meta)
  })

  it('un pase especial a 1 día no está "por vencer"', () => {
    const m = card(summary({ current: pase({ endDate: inDays(1) }) }))
    expect(m.state).not.toBe('expiring')
    expect(m.cta).toBe(COPY.ctaView)
  })
})

describe('plan-card · 5. Vence hoy', () => {
  it('plan regular con fin hoy: "Vence hoy", aro "Hoy" sin leyenda ni arco y "Renovar"', () => {
    const m = card(regular(0))
    expect(m.state).toBe('ends-today')
    expect(m.situation).toBe(COPY.endsToday)
    expect(m.dial).toEqual({ kind: 'ring', value: COPY.dial.today, unit: null, progress: 0 })
    expect(m.cta).toBe(COPY.ctaRenew)
    expect(m.dialSrText).toBeNull()
  })

  it('pase especial sin tope con fin hoy: "Ver planes" (nunca "Renovar")', () => {
    const m = card(
      summary({
        current: pase({ classesBudget: null, classesRemaining: null, endDate: inDays(0) }),
      }),
    )
    expect(m.state).toBe('ends-today')
    expect(m.situation).toBe(COPY.endsToday)
    expect(m.cta).toBe(COPY.ctaView)
  })
})

describe('plan-card · 6. Con próxima membresía cargada', () => {
  it('mismo plan: "Después sigue …" armado con label y name del nodo next', () => {
    const s = conProxima(22)
    const n = nextOf(s)
    const m = card(s)
    expect(n.label).toBe('Después sigue')
    expect(m.situation).toBe(`${n.label} ${n.name}`)
    expect(m.cta).toBe(COPY.ctaView)
  })

  it('otro plan: "Después cambia a …"', () => {
    const s = conProxima(22, otroPlan)
    const n = nextOf(s)
    expect(n.label).toBe('Después cambia a')
    expect(card(s).situation).toBe(`${n.label} ${n.name}`)
    expect(card(s).situation).toBe('Después cambia a Libre mensual')
  })

  it('por vencer con próxima: nunca "Renovar", y el reloj es el del plan actual', () => {
    const s = conProxima(EXPIRING_SOON_DAYS)
    const m = card(s)
    expect(m.cta).toBe(COPY.ctaView)
    expect(m.dial).toMatchObject({
      kind: 'ring',
      value: String(EXPIRING_SOON_DAYS),
      unit: COPY.dial.days,
    })
  })

  it('vence hoy con próxima: "Ver planes", aro "Hoy" y la situación es la próxima', () => {
    const s = conProxima(0)
    const n = nextOf(s)
    const m = card(s)
    expect(m.cta).toBe(COPY.ctaView)
    expect(m.situation).toBe(`${n.label} ${n.name}`)
    expect(m.dial).toEqual({ kind: 'ring', value: COPY.dial.today, unit: null, progress: 0 })
  })

  it('el estado de la tarjeta sigue siendo el del plan actual', () => {
    expect(card(conProxima(22)).state).toBe('active')
    expect(card(conProxima(1)).state).toBe('expiring')
    expect(card(conProxima(0)).state).toBe('ends-today')
  })
})

describe('plan-card · 7. Pase especial con saldo de clases', () => {
  it('saldo 3 de 8: meta, aro "3" / "clases" con el saldo como arco y "Ver planes"', () => {
    const s = summary({ current: pase() })
    const c = curOf(s)
    const m = card(s)
    expect(m.state).toBe('class-pass')
    expect(m.title).toBe(c.name)
    expect(m.situation).toBe(c.meta)
    expect(m.situation).toBe('Te quedan 3 de 8 clases')
    expect(m.dial).toEqual({
      kind: 'ring',
      value: '3',
      unit: COPY.dial.classes,
      progress: c.progress ?? -1,
    })
    expect(m.dialSrText).toBeNull()
    expect(m.cta).toBe(COPY.ctaView)
  })

  it('saldo 1: "1" / "clase"', () => {
    const m = card(summary({ current: pase({ classesRemaining: 1 }) }))
    expect(m.dial).toMatchObject({ value: '1', unit: COPY.dial.class })
  })

  it('saldo 0: "0" / "clases" y sin arco', () => {
    const m = card(summary({ current: pase({ classesRemaining: 0 }) }))
    expect(m.dial).toEqual({ kind: 'ring', value: '0', unit: COPY.dial.classes, progress: 0 })
  })

  it('DP-32: pase con saldo que vence hoy: "Vence hoy" gana, el aro sigue con el saldo', () => {
    const s = summary({ current: pase({ endDate: inDays(0) }) })
    const c = curOf(s)
    const m = card(s)
    expect(m.state).toBe('class-pass')
    expect(m.situation).toBe(COPY.endsToday)
    expect(m.dial).toEqual({
      kind: 'ring',
      value: '3',
      unit: COPY.dial.classes,
      progress: c.progress ?? -1,
    })
    expect(m.dialSrText).toBe(c.meta)
    expect(m.dialSrText).toBe('Te quedan 3 de 8 clases')
    expect(m.cta).toBe(COPY.ctaView)
  })

  it('un plan regular con tope mensual NO es un pase con saldo', () => {
    const m = card(regular(22, { classesBudget: 30, classesRemaining: 30, classesPerWeek: 6 }))
    expect(m.state).toBe('active')
    expect(m.situation).toBe('6 clases por semana')
    expect(m.dial).toMatchObject({ value: '22', unit: COPY.dial.days })
  })
})

describe('plan-card · 8. En pausa', () => {
  it('con pauseEndDate: el texto de la pill, ícono pause y "Ver planes"', () => {
    const s = summary({ current: item({ status: 'paused', pauseEndDate: inDays(12) }) })
    const c = curOf(s)
    const m = card(s)
    expect(m.state).toBe('paused')
    expect(m.situation).toBe(c.pill?.text)
    expect(m.situation).toMatch(/^En pausa hasta el /)
    expect(m.dial).toEqual({ kind: 'icon', icon: 'pause' })
    expect(m.dialSrText).toBeNull()
    expect(m.cta).toBe(COPY.ctaView)
  })

  it('sin fecha: "En pausa"', () => {
    const m = card(summary({ current: item({ status: 'paused' }) }))
    expect(m.situation).toBe('En pausa')
  })

  it('con 1 o 2 días de plan: sigue "Ver planes" (la pausa no es "por vencer")', () => {
    for (const days of [1, 2]) {
      const m = card(summary({ current: item({ status: 'paused', endDate: inDays(days) }) }))
      expect(m.state).toBe('paused')
      expect(m.cta).toBe(COPY.ctaView)
    }
  })

  it('con próxima cargada gana el texto de la pausa', () => {
    const s = summary({
      current: item({ status: 'paused', pauseEndDate: inDays(12) }),
      next: proxima(),
    })
    expect(card(s).situation).toBe(curOf(s).pill?.text)
  })
})

describe('plan-card · 9. Sin fecha de fin', () => {
  it('endDate null: la meta, ícono all_inclusive y "Ver planes"', () => {
    const s = summary({ current: item({ endDate: null }) })
    const m = card(s)
    expect(m.state).toBe('open-ended')
    expect(m.situation).toBe(curOf(s).meta)
    expect(m.dial).toEqual({ kind: 'icon', icon: 'all_inclusive' })
    expect(m.dialSrText).toBeNull()
    expect(m.cta).toBe(COPY.ctaView)
  })

  it('sin meta: el rango "Desde el …"', () => {
    const s = summary({ current: item({ endDate: null, classesPerWeek: null }) })
    expect(card(s).situation).toBe(curOf(s).range)
    expect(card(s).situation).toBe('Desde el 20 oct')
  })
})

describe('plan-card · 10. Hoy sin plan, con próxima cargada', () => {
  it('título del nodo gap, situación "Después sigue …", ícono schedule', () => {
    const s = hoySinPlan()
    const n = nextOf(s)
    const m = card(s)
    expect(m.state).toBe('gap')
    expect(m.title).toBe(gapOf(s).title)
    expect(m.title).toBe('Hoy no tenés plan')
    expect(m.situation).toBe(`${n.label} ${n.name}`)
    expect(m.dial).toEqual({ kind: 'icon', icon: 'schedule' })
    expect(m.dialSrText).toBeNull()
    expect(m.cta).toBe(COPY.ctaView)
    expect(m.tone).toBe('base')
  })
})

describe('plan-card · 11. Vencido (sin plan activo)', () => {
  it('"Sin plan activo", "Venció el …", ícono event_busy, "Renovar" y tarjeta oscura', () => {
    const s = vencido()
    const model = noPlanOf(s)
    const m = card(s)
    expect(m.state).toBe('no-plan')
    expect(m.title).toBe(model.title)
    expect(m.situation).toBe(COPY.expiredOn(model.expiredOn ?? ''))
    expect(m.situation).toBe('Venció el 10 oct')
    expect(m.dial).toEqual({ kind: 'icon', icon: 'event_busy' })
    expect(m.dialSrText).toBeNull()
    expect(m.cta).toBe(COPY.ctaRenew)
    expect(m.tone).toBe('sin-plan')
    expect(m.dot).toBe(false)
  })

  it('el último plan sin fecha de fin: "Tu último plan venció"', () => {
    expect(card(vencido(null)).situation).toBe(COPY.expired)
  })

  it('D-15: el plan vencido no prende el punto aunque el plan tenga fecha vieja', () => {
    expect(card(vencido(), { hasUnseenPlan: false }).dot).toBe(false)
  })
})

describe('plan-card · 12. Bienvenida', () => {
  it('"Elegí tu plan", "Todavía no tenés plan", ícono add_circle_outline y "Ver planes"', () => {
    const s = bienvenida()
    const m = card(s)
    expect(m.state).toBe('welcome')
    expect(m.title).toBe(welcomeOf(s).title)
    expect(m.title).toBe('Elegí tu plan')
    expect(m.situation).toBe(COPY.noPlanYet)
    expect(m.dial).toEqual({ kind: 'icon', icon: 'add_circle_outline' })
    expect(m.dialSrText).toBeNull()
    expect(m.cta).toBe(COPY.ctaView)
    expect(m.tone).toBe('base')
  })
})

describe('plan-card · 13. Novedad: plan cargado sin ver', () => {
  const NEW = { hasUnseenPlan: true }

  it('con plan actual: "Te cargamos un plan nuevo" y punto; título, reloj, botón y tono de su fila', () => {
    for (const s of [regular(22), regular(2), regular(0), summary({ current: pase() })]) {
      const sin = card(s)
      const con = card(s, NEW)
      expect(con.situation).toBe(COPY.newPlan)
      expect(con.dot).toBe(true)
      expect(con.title).toBe(sin.title)
      expect(con.dial).toEqual(sin.dial)
      expect(con.cta).toBe(sin.cta)
      expect(con.tone).toBe(sin.tone)
      expect(con.state).toBe(sin.state)
    }
  })

  it('con plan actual y próxima: también "Te cargamos un plan nuevo"', () => {
    expect(card(conProxima(22), NEW).situation).toBe(COPY.newPlan)
  })

  it('con solo próxima (fila 10): "Te cargamos un plan nuevo"', () => {
    const m = card(hoySinPlan(), NEW)
    expect(m.situation).toBe(COPY.newPlan)
    expect(m.state).toBe('gap')
    expect(m.dot).toBe(true)
  })

  it('sobre vencido (11) y bienvenida (12): la situación es la de su fila, con punto', () => {
    for (const s of [vencido(), vencido(null), bienvenida()]) {
      const sin = card(s)
      const con = card(s, NEW)
      expect(con.situation).toBe(sin.situation)
      expect(con.situation).not.toBe(COPY.newPlan)
      expect(con.dot).toBe(true)
      expect(con.tone).toBe(sin.tone)
    }
  })

  it('DP-17: el punto sale también cargando y con error', () => {
    expect(card(null, NEW).dot).toBe(true)
    expect(card(null, { ...NEW, loadFailed: true }).dot).toBe(true)
    expect(card(regular(22), { ...NEW, today: null }).dot).toBe(true)
    expect(card(null, NEW).state).toBe('loading')
    expect(card(null, { ...NEW, loadFailed: true }).state).toBe('error')
  })

  it('cargando y error mantienen su situación aunque haya novedad', () => {
    expect(card(null, NEW).situation).toBeNull()
    expect(card(null, { ...NEW, loadFailed: true }).situation).toBe(COPY.errorHint)
  })

  it('en pausa con novedad: la situación es la novedad y el reloj sigue en pausa', () => {
    const m = card(summary({ current: item({ status: 'paused', pauseEndDate: inDays(12) }) }), NEW)
    expect(m.situation).toBe(COPY.newPlan)
    expect(m.dial).toEqual({ kind: 'icon', icon: 'pause' })
    expect(m.state).toBe('paused')
  })

  it('novedad sobre un aro de días: el reloj dice los días para el lector de pantalla', () => {
    const s = regular(22)
    expect(card(s, NEW).dialSrText).toBe(curOf(s).daysLeftLabel)
  })

  it('novedad sobre un pase con saldo: el reloj dice el saldo para el lector de pantalla', () => {
    const s = summary({ current: pase() })
    expect(card(s, NEW).dialSrText).toBe(curOf(s).meta)
  })

  it('novedad sobre "Hoy": el reloj dice "vence hoy" porque la situación ya no lo dice', () => {
    const s = regular(0)
    expect(card(s, NEW).dialSrText).toBe(curOf(s).daysLeftLabel)
    expect(card(s, NEW).dialSrText).toBe('vence hoy')
  })
})

describe('plan-card · transversales', () => {
  const TODOS: { name: string; summary: PlanSummary | null; over?: Partial<PlanCardInput> }[] = [
    { name: 'cargando', summary: null },
    { name: 'error', summary: null, over: { loadFailed: true } },
    { name: 'vigente', summary: regular(22) },
    { name: 'vigente sin meta', summary: regular(22, { classesPerWeek: null }) },
    { name: 'por vencer', summary: regular(EXPIRING_SOON_DAYS) },
    { name: 'vence hoy', summary: regular(0) },
    { name: 'con próxima', summary: conProxima(22) },
    { name: 'con próxima (otro plan)', summary: conProxima(22, otroPlan) },
    { name: 'pase con saldo', summary: summary({ current: pase() }) },
    {
      name: 'pase con saldo que vence hoy',
      summary: summary({ current: pase({ endDate: inDays(0) }) }),
    },
    {
      name: 'en pausa',
      summary: summary({ current: item({ status: 'paused', pauseEndDate: inDays(12) }) }),
    },
    { name: 'sin fecha de fin', summary: summary({ current: item({ endDate: null }) }) },
    { name: 'hoy sin plan', summary: hoySinPlan() },
    { name: 'vencido', summary: vencido() },
    { name: 'vencido sin fecha', summary: vencido(null) },
    { name: 'bienvenida', summary: bienvenida() },
  ]

  it('el rótulo es "Tu plan" en todos los casos (propuesta 12)', () => {
    for (const c of TODOS) {
      for (const hasUnseenPlan of [false, true]) {
        expect(card(c.summary, { ...c.over, hasUnseenPlan }).label).toBe(COPY.label)
      }
    }
  })

  it('el punto es exactamente hasUnseenPlan en TODOS los casos', () => {
    for (const c of TODOS) {
      expect(card(c.summary, { ...c.over, hasUnseenPlan: false }).dot, c.name).toBe(false)
      expect(card(c.summary, { ...c.over, hasUnseenPlan: true }).dot, c.name).toBe(true)
    }
  })

  it('el punto NO sale de summary.hasUnseen (misma fuente que el botón de la barra)', () => {
    const conAviso: PlanSummary = { ...regular(22), hasUnseen: true }
    expect(card(conAviso, { hasUnseenPlan: false }).dot).toBe(false)
    const sinAviso: PlanSummary = { ...regular(22), hasUnseen: false }
    expect(card(sinAviso, { hasUnseenPlan: true }).dot).toBe(true)
  })

  it("tone es 'sin-plan' SOLO en el vencido", () => {
    for (const c of TODOS) {
      const m = card(c.summary, c.over)
      expect(m.tone === 'sin-plan', c.name).toBe(c.name.startsWith('vencido'))
    }
  })

  it('busy es true SOLO cargando', () => {
    for (const c of TODOS) {
      expect(card(c.summary, c.over).busy, c.name).toBe(c.name === 'cargando')
    }
  })

  it('el botón dice "Ver planes" o "Renovar", y "Renovar" solo sin plan activo o por vencer sin próxima', () => {
    const renew = TODOS.filter((c) => card(c.summary, c.over).cta === COPY.ctaRenew).map(
      (c) => c.name,
    )
    expect(renew).toEqual(['por vencer', 'vence hoy', 'vencido', 'vencido sin fecha'])
    for (const c of TODOS) {
      expect([COPY.ctaView, COPY.ctaRenew], c.name).toContain(card(c.summary, c.over).cta)
    }
  })

  it('con próxima cargada nunca "Renovar", sea cual sea el vencimiento', () => {
    for (const days of [0, 1, EXPIRING_SOON_DAYS, 22]) {
      expect(card(conProxima(days)).cta).toBe(COPY.ctaView)
    }
  })

  it('fin ya pasado sin pausa: ícono schedule, sin número', () => {
    const m = card(summary({ current: item({ endDate: inDays(-2) }) }))
    expect(m.dial).toEqual({ kind: 'icon', icon: 'schedule' })
    expect(m.dialSrText).toBeNull()
  })

  it('el aro nunca trae un progreso fuera de 0..100', () => {
    for (const c of TODOS) {
      const m = card(c.summary, c.over)
      if (m.dial.kind === 'ring') {
        expect(m.dial.progress, c.name).toBeGreaterThanOrEqual(0)
        expect(m.dial.progress, c.name).toBeLessThanOrEqual(100)
      }
    }
  })

  it('ningún modelo trae un monto ni "veces por semana"', () => {
    for (const c of TODOS) {
      for (const hasUnseenPlan of [false, true]) {
        const json = JSON.stringify(card(c.summary, { ...c.over, hasUnseenPlan }))
        expect(json, c.name).not.toMatch(/\$|€|ARS|EUR/)
        expect(json, c.name).not.toContain('veces por semana')
      }
    }
  })

  it('el alumno nunca lee "ranking"', () => {
    for (const c of TODOS) {
      expect(JSON.stringify(card(c.summary, c.over)).toLowerCase(), c.name).not.toContain('ranking')
    }
  })
})

describe('plan-card · lectura del archivo (una sola regla, sin variantes)', () => {
  const SOURCE = readFileSync(fileURLToPath(new URL('../plan-card.ts', import.meta.url)), 'utf8')
  const CODE = SOURCE.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

  it('se leyó el código (no un archivo vacío)', () => {
    expect(CODE.length).toBeGreaterThan(800)
    expect(CODE).toContain('buildPlanTimeline(')
    expect(CODE).toContain('PLAN_CARD_COPY.')
  })

  it('DP-12: no conoce el 3 de "por vencer", no mira la categoría ni arma fechas', () => {
    for (const prohibido of [
      'EXPIRING_SOON_DAYS',
      'planCategory',
      'formatShortDateEs',
      'daysBetween',
      'classesBudget',
      'classesRemaining',
      'pauseEndDate',
    ]) {
      expect(CODE, prohibido).not.toContain(prohibido)
    }
  })

  it('llama a buildPlanTimeline una sola vez', () => {
    expect(CODE.match(/buildPlanTimeline\(/g)).toHaveLength(1)
  })

  it('DP-7: no sabe de variantes (sin clases, medidas, colores ni degradés)', () => {
    for (const prohibido of ['oraculo-plan', 'px', 'rgb', 'gradient']) {
      expect(CODE, prohibido).not.toContain(prohibido)
    }
    expect(CODE).not.toMatch(/#[0-9a-fA-F]{3,6}/)
  })

  it('solo importa el modelo de Tu plan, los tipos y los textos (nada de Vue, stores ni router)', () => {
    const imports = [...CODE.matchAll(/from '([^']+)'/g)].map((m) => m[1]).sort()
    expect(imports).toEqual(['../types', './plan-timeline', 'src/constants/oraculo-copy'])
  })

  it('el punto sale de hasUnseenPlan y nunca de summary.hasUnseen', () => {
    expect(CODE).toContain('hasUnseenPlan')
    expect(CODE).not.toMatch(/\.hasUnseen\b/)
  })
})
