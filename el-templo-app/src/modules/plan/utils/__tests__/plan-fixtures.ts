import type { PlanHistoryItem, PlanSummary, PlanSummaryItem } from '../../types'

// Fixtures compartidas por los tests de plan-timeline y plan-card.
// Todo relativo al año en curso: los tests no vencen con el calendario.
export const Y = new Date().getFullYear()
export const TODAY = `${Y}-10-28`
export const d = (mmdd: string, year = Y): string => `${year}-${mmdd}`

/** Día calendario a N días de TODAY, sin pasar por la zona del equipo. */
export const inDays = (n: number): string =>
  new Date(Date.UTC(Y, 9, 28 + n)).toISOString().slice(0, 10)

export function item(over: Partial<PlanSummaryItem> = {}): PlanSummaryItem {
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

export function summary(over: Partial<PlanSummary> = {}): PlanSummary {
  return { current: null, next: null, history: [], hasUnseen: false, ...over }
}

export const hist = (over: Partial<PlanHistoryItem> = {}): PlanHistoryItem => ({
  id: 99,
  planName: 'Libre mensual',
  startDate: d('09-01'),
  endDate: d('09-30'),
  ...over,
})
