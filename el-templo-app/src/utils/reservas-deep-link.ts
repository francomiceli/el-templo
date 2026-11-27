import type { DayOfWeek } from 'src/types/scheduling'

/**
 * Salto a Reservas desde un encuentro reservable (fase 219, EVT-04 / D-07).
 *
 * La URL trae `?fecha=YYYY-MM-DD&horario=<id>&sede=<id>`. Todo lo que viene de la URL
 * se valida acá: Reservas nunca reserva sola, solo ubica y resalta la card.
 */
export interface ReservasDeepLink {
  date: string
  scheduleId: number
  branchId: number | null
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const POSITIVE_INT = /^[1-9]\d*$/

/** Solo strings: un array de query (`?fecha=a&fecha=b`) o un valor que no sea string se rechaza. */
function positiveInt(value: unknown): number | null {
  if (typeof value !== 'string' || !POSITIVE_INT.test(value)) return null
  const n = Number(value)
  return Number.isSafeInteger(n) ? n : null
}

function isRealIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false
  const d = new Date(`${value}T12:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value
}

export function parseReservasDeepLink(query: Record<string, unknown>): ReservasDeepLink | null {
  const date = query.fecha
  if (typeof date !== 'string' || !isRealIsoDate(date)) return null
  const scheduleId = positiveInt(query.horario)
  if (scheduleId === null) return null
  return { date, scheduleId, branchId: positiveInt(query.sede) }
}

/**
 * Lunes de la semana de `date` (ISO) y su día 1..6. Un domingo da `null`: la grilla
 * de Reservas va de lunes a sábado.
 */
export function deepLinkWeekAndDay(
  date: string,
): { mondayIso: string; dayOfWeek: DayOfWeek } | null {
  if (!isRealIsoDate(date)) return null
  const anchor = new Date(`${date}T12:00:00Z`)
  const utcDay = anchor.getUTCDay() // 0 = domingo
  if (utcDay === 0) return null
  anchor.setUTCDate(anchor.getUTCDate() - (utcDay - 1))
  return { mondayIso: anchor.toISOString().slice(0, 10), dayOfWeek: utcDay as DayOfWeek }
}
