import { PLAN_CARD_COPY } from 'src/constants/oraculo-copy'
import type { PlanSummary } from '../types'
import {
  buildPlanTimeline,
  type CurrentNode,
  type GapNode,
  type NextNode,
  type PlanTimelineModel,
} from './plan-timeline'

/**
 * Modelo de la tarjeta de planes de Oráculo (fase 220, D-09 y D-20). Función pura: del resumen del
 * plan, "hoy" en la sede y el aviso de plan cargado sale exactamente lo que la tarjeta dibuja.
 *
 * Una sola regla (DP-12): este archivo no decide nada por su cuenta. Lee el modelo de "Tu plan"
 * (`buildPlanTimeline`), así que "por vencer", los días, el saldo y las fechas son los de "Tu plan".
 *
 * No sabe de variantes (DP-7): no devuelve clases, colores ni medidas. Cómo se dibuja es cosa del
 * componente.
 *
 * El punto sale de `hasUnseenPlan` (la misma función pura que el botón de la barra), nunca de
 * `summary.hasUnseen`: así el botón y la tarjeta no se contradicen. El plan vencido o por vencer no
 * lo prende (D-15). El punto sale en todos los estados, también cargando y con error (DP-17).
 */

export type PlanCardIcon =
  | 'error_outline'
  | 'pause'
  | 'all_inclusive'
  | 'schedule'
  | 'event_busy'
  | 'add_circle_outline'

export type PlanCardDial =
  /** Cargando: solo la pista. */
  | { kind: 'track' }
  /** Aro con número. `progress` 0..100; con 0 no se dibuja el arco. */
  | { kind: 'ring'; value: string; unit: string | null; progress: number }
  | { kind: 'icon'; icon: PlanCardIcon }

export type PlanCardState =
  | 'loading'
  | 'error'
  | 'welcome'
  | 'no-plan'
  | 'gap'
  | 'paused'
  | 'class-pass'
  | 'open-ended'
  | 'ends-today'
  | 'expiring'
  | 'active'

export interface PlanCardModel {
  state: PlanCardState
  /** "Tu plan", fijo en todos los estados. */
  label: string
  /** Null = barra de esqueleto. */
  title: string | null
  /** Null = barra de esqueleto. */
  situation: string | null
  dial: PlanCardDial
  /** Lo que dice el reloj para el lector de pantalla. Null si la situación ya lo dice. */
  dialSrText: string | null
  /** "Ver planes" o "Renovar". Los dos llevan a la misma pantalla. */
  cta: string
  tone: 'base' | 'sin-plan'
  /** Punto de "plan cargado" al lado del rótulo. */
  dot: boolean
  /** True solo cargando. */
  busy: boolean
}

export interface PlanCardInput {
  summary: PlanSummary | null
  /** "Hoy" en la sede (`branchToday()`); null sin perfil. */
  today: string | null
  /** Última carga fallida (`usePlanSummaryStore().lastLoadOk === false`). */
  loadFailed: boolean
  /** Aviso de plan cargado sin ver (`oraculoNotices(...).plan`). */
  hasUnseenPlan: boolean
}

/** Lo que tienen todos los estados. Cada estado pisa solo lo suyo. */
function baseCard(input: PlanCardInput): PlanCardModel {
  return {
    state: 'active',
    label: PLAN_CARD_COPY.label,
    title: null,
    situation: null,
    dial: { kind: 'track' },
    dialSrText: null,
    cta: PLAN_CARD_COPY.ctaView,
    tone: 'base',
    dot: input.hasUnseenPlan,
    busy: false,
  }
}

function icon(name: PlanCardIcon): PlanCardDial {
  return { kind: 'icon', icon: name }
}

// ---- Estados sin plan actual ------------------------------------------------------------------

function loadingCard(input: PlanCardInput): PlanCardModel {
  return { ...baseCard(input), state: 'loading', busy: true }
}

function errorCard(input: PlanCardInput): PlanCardModel {
  return {
    ...baseCard(input),
    state: 'error',
    title: PLAN_CARD_COPY.errorTitle,
    situation: PLAN_CARD_COPY.errorHint,
    dial: icon('error_outline'),
  }
}

function welcomeCard(input: PlanCardInput, model: { title: string }): PlanCardModel {
  return {
    ...baseCard(input),
    state: 'welcome',
    title: model.title,
    situation: PLAN_CARD_COPY.noPlanYet,
    dial: icon('add_circle_outline'),
  }
}

function noPlanCard(
  input: PlanCardInput,
  model: { title: string; expiredOn: string | null },
): PlanCardModel {
  return {
    ...baseCard(input),
    state: 'no-plan',
    title: model.title,
    situation:
      model.expiredOn === null ? PLAN_CARD_COPY.expired : PLAN_CARD_COPY.expiredOn(model.expiredOn),
    dial: icon('event_busy'),
    cta: PLAN_CARD_COPY.ctaRenew,
    tone: 'sin-plan',
  }
}

function nextText(next: NextNode): string {
  return `${next.label} ${next.name}`
}

function gapCard(input: PlanCardInput, gapTitle: string, next: NextNode | null): PlanCardModel {
  const situation = input.hasUnseenPlan
    ? PLAN_CARD_COPY.newPlan
    : next === null
      ? null
      : nextText(next)
  return {
    ...baseCard(input),
    state: 'gap',
    title: gapTitle,
    situation,
    dial: icon('schedule'),
  }
}

// ---- Estado con plan actual: una función chica por decisión -----------------------------------

/** Línea de situación. Gana la primera que se cumple. */
function situationOf(input: PlanCardInput, current: CurrentNode, next: NextNode | null): string {
  if (input.hasUnseenPlan) return PLAN_CARD_COPY.newPlan
  if (current.state === 'paused') return current.pill?.text ?? current.range
  if (next !== null) return nextText(next)
  if (current.daysLeft === 0) return PLAN_CARD_COPY.endsToday
  if (current.state === 'expiring') return current.pill?.text ?? current.range
  return current.meta ?? current.range
}

/** Reloj. Gana el primero que se cumple. */
function dialOf(current: CurrentNode): PlanCardDial {
  const progress = current.progress ?? 0
  if (current.state === 'paused') return icon('pause')
  if (current.classesLeft !== null) {
    return {
      kind: 'ring',
      value: String(current.classesLeft),
      unit: current.classesLeft === 1 ? PLAN_CARD_COPY.dial.class : PLAN_CARD_COPY.dial.classes,
      progress,
    }
  }
  if (current.daysLeft === null) return icon('all_inclusive')
  if (current.daysLeft === 0) {
    return { kind: 'ring', value: PLAN_CARD_COPY.dial.today, unit: null, progress: 0 }
  }
  if (current.daysLeft > 0) {
    return {
      kind: 'ring',
      value: String(current.daysLeft),
      unit: current.daysLeft === 1 ? PLAN_CARD_COPY.dial.day : PLAN_CARD_COPY.dial.days,
      progress,
    }
  }
  return icon('schedule')
}

/**
 * Lo que dice el reloj para el lector de pantalla: los días en un aro de días, el saldo en un aro de
 * clases. Nada si es un ícono o si la situación ya lo dice (no se lee dos veces).
 */
function dialSrTextOf(current: CurrentNode, dial: PlanCardDial, situation: string): string | null {
  if (dial.kind !== 'ring') return null
  const text = current.classesLeft !== null ? current.meta : current.daysLeftLabel
  if (text === null || text === situation) return null
  if (dial.value === PLAN_CARD_COPY.dial.today && situation === PLAN_CARD_COPY.endsToday)
    return null
  return text
}

function currentStateOf(current: CurrentNode): PlanCardState {
  if (current.state === 'paused') return 'paused'
  if (current.classesLeft !== null) return 'class-pass'
  if (current.daysLeft === null) return 'open-ended'
  if (current.daysLeft === 0) return 'ends-today'
  if (current.state === 'expiring') return 'expiring'
  return 'active'
}

/** "Renovar" solo por vencer y sin próxima cargada. Con próxima, siempre "Ver planes". */
function currentCtaOf(current: CurrentNode, next: NextNode | null): string {
  return current.state === 'expiring' && next === null
    ? PLAN_CARD_COPY.ctaRenew
    : PLAN_CARD_COPY.ctaView
}

function currentCard(
  input: PlanCardInput,
  current: CurrentNode,
  next: NextNode | null,
): PlanCardModel {
  const situation = situationOf(input, current, next)
  const dial = dialOf(current)
  return {
    ...baseCard(input),
    state: currentStateOf(current),
    title: current.name,
    situation,
    dial,
    dialSrText: dialSrTextOf(current, dial, situation),
    cta: currentCtaOf(current, next),
  }
}

function fromTimeline(input: PlanCardInput, model: PlanTimelineModel): PlanCardModel {
  if (model.kind === 'welcome') return welcomeCard(input, model)
  if (model.kind === 'no-plan') return noPlanCard(input, model)
  const current = model.nodes.find((n): n is CurrentNode => n.kind === 'current') ?? null
  const next = model.nodes.find((n): n is NextNode => n.kind === 'next') ?? null
  if (current !== null) return currentCard(input, current, next)
  const gap = model.nodes.find((n): n is GapNode => n.kind === 'gap')
  // Sin actual, "Tu plan" siempre arma el nodo de hueco. Si algún día faltara, es un modelo roto:
  // se dice que no se pudo cargar, nunca "Todavía no tenés plan".
  if (gap === undefined) return errorCard(input)
  return gapCard(input, gap.title, next)
}

export function buildPlanCard(input: PlanCardInput): PlanCardModel {
  // El error va primero: una falla nunca se dibuja como carga eterna ni como "sin plan" (DP-15).
  if (input.summary === null && input.loadFailed) return errorCard(input)
  if (input.summary === null || input.today === null) return loadingCard(input)
  return fromTimeline(input, buildPlanTimeline(input.summary, input.today))
}
