import type { SharePeriodResponse } from 'src/modules/share/period-api'
import { sharedNote } from 'src/modules/share/achievement-copy'
import { periodRangeText, type PeriodItem, type PeriodKind } from 'src/modules/share/period-notice'
import { PERIOD_TITLES, periodCard, sessionsUnit } from 'src/modules/share/piece-copy'
import type { ExerciseLine } from 'src/modules/share/year-types'

// Fase 227 (plan 15; D-09 a D-11; UI-SPEC B): qué muestra la tarjeta «Tu resumen» de Ágora. Puro:
// sin Vue, sin stores, sin red, sin reloj. El servidor ya decidió QUÉ período es (la semana desde
// su viernes y el último mes cerrado, D-09; el mes sigue todo el mes siguiente, D-10): acá solo se
// eligen pestañas y se arman los textos. Los rótulos, la unidad y el período salen de las mismas
// funciones que usa la pieza y el aviso, así no se duplican.

const SERVER_TABS: readonly PeriodKind[] = ['week', 'month']

/**
 * Las pestañas disponibles, en orden semana, mes. No elegible o sin ninguno de los dos: ninguna, y
 * la tarjeta no se dibuja (D-11). Con solo uno aparece con lo que hay, sin control (supuesto 1).
 */
export function periodTabs(data: SharePeriodResponse): PeriodKind[] {
  if (!data.eligible) return []
  return SERVER_TABS.filter((kind) => data[kind] !== null)
}

/**
 * La pestaña con que abre la tarjeta: la primera que todavía no se compartió, en orden semana,
 * mes; si todas se compartieron, la primera (la semana si está). Null sin pestañas (D-09).
 */
export function initialPeriodTab(data: SharePeriodResponse): PeriodKind | null {
  const tabs = periodTabs(data)
  if (!data.eligible || tabs.length === 0) return null
  const pending = tabs.find((kind) => data[kind]?.shared === false)
  return pending ?? tabs[0]
}

/**
 * La línea de ejercicios de la tarjeta: «+ de 15 dominadas · + de 1 min de vertical · …», solo los
 * que llegan al mínimo y en el orden de la pieza (las celdas de `periodCard`). Sin celdas: "".
 */
export function exerciseLineText(lines: ExerciseLine[]): string {
  return periodCard('week', 0, lines)
    .cells.map((cell) => {
      const prefix = cell.prefix.toLowerCase()
      const label = cell.label.toLowerCase()
      return cell.small === ''
        ? `${prefix} ${cell.value} ${label}`
        : `${prefix} ${cell.value} ${cell.small.toLowerCase()} de ${label}`
    })
    .join(EXERCISE_SEPARATOR)
}

/** El separador entre ejercicios de la línea. Ningún ejercicio lo contiene. */
export const EXERCISE_SEPARATOR = ' · '

/**
 * La línea de ejercicios partida en sus ejercicios, para que la tarjeta los dibuje uno por
 * elemento (cada uno entero en un renglón; el corte cae solo entre ejercicios). "" da [].
 */
export function splitExerciseLine(line: string): string[] {
  return line === '' ? [] : line.split(EXERCISE_SEPARATOR)
}

export interface PeriodCardView {
  kind: PeriodKind
  label: string
  value: string
  unit: string
  range: string
  exercises: string
  shared: boolean
  aura: number | null
  sharedNote: string | null
}

/** Todo lo que dibuja la tarjeta para una pestaña. `aura` solo si es positiva (gimnasio: null). */
export function periodCardView(
  kind: PeriodKind,
  item: PeriodItem,
  auraPerShare: number | null,
): PeriodCardView {
  const aura =
    auraPerShare !== null && Number.isFinite(auraPerShare) && auraPerShare > 0 ? auraPerShare : null
  return {
    kind,
    label: PERIOD_TITLES[kind],
    value: String(item.sessions),
    unit: sessionsUnit(item.sessions),
    range: periodRangeText(kind, item.start, item.end),
    exercises: exerciseLineText(item.exercises),
    shared: item.shared,
    aura,
    sharedNote: item.shared ? sharedNote(aura) : null,
  }
}
