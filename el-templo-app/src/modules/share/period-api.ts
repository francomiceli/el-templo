import { api } from 'src/boot/axios'
import { createLogger } from 'src/utils/logger'
import type { PeriodItem } from './period-notice'

// Fase 227 (plan 15; D-09 a D-11, T-227-36): cliente de `GET /members/share/period`, los datos de
// la tarjeta «Tu resumen» de Ágora. La app llama sin el prefijo `/api`, igual que `year-api.ts`.
//
// NO atrapa los errores del pedido: decide quien llama (el composable de la tarjeta). SÍ valida la
// FORMA de lo que llega: la respuesta puede venir de una versión del servidor distinta, y algo con
// otra forma se trata como `{ eligible: false }` (la tarjeta no se dibuja) y se registra, en vez de
// romper la pantalla de Ágora.
//
// Hechos en el servidor, palabras en la app: acá solo hay números, fechas y códigos.

const log = createLogger('share-period-api')

export type SharePeriodResponse =
  | { eligible: false }
  | {
      eligible: true
      today: string
      auraPerShare: number | null
      week: PeriodItem | null
      month: PeriodItem | null
    }

const NOT_ELIGIBLE: SharePeriodResponse = { eligible: false }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isPeriodItem(value: unknown): value is PeriodItem {
  return (
    isRecord(value) &&
    typeof value.ref === 'number' &&
    Number.isFinite(value.ref) &&
    typeof value.start === 'string' &&
    typeof value.end === 'string' &&
    typeof value.sessions === 'number' &&
    Number.isFinite(value.sessions) &&
    Array.isArray(value.exercises) &&
    (value.days === undefined ||
      (Array.isArray(value.days) && value.days.every((day) => typeof day === 'string'))) &&
    typeof value.shared === 'boolean'
  )
}

function isPeriodOrNull(value: unknown): value is PeriodItem | null {
  return value === null || isPeriodItem(value)
}

/** Devuelve la respuesta si tiene la forma del contrato del plan 06; si no, null. */
function parsePeriodResponse(body: unknown): SharePeriodResponse | null {
  if (!isRecord(body) || typeof body.eligible !== 'boolean') return null
  if (!body.eligible) return NOT_ELIGIBLE
  const { today, auraPerShare, week, month } = body
  if (typeof today !== 'string') return null
  if (
    auraPerShare !== null &&
    (typeof auraPerShare !== 'number' || !Number.isFinite(auraPerShare))
  ) {
    return null
  }
  if (!isPeriodOrNull(week) || !isPeriodOrNull(month)) return null
  return { eligible: true, today, auraPerShare, week, month }
}

export async function fetchSharePeriod(): Promise<SharePeriodResponse> {
  const { data } = await api.get<unknown>('/members/share/period')
  const parsed = parsePeriodResponse(data)
  if (parsed === null) {
    log.error('La respuesta de /members/share/period no tiene la forma esperada')
    return { eligible: false }
  }
  return parsed
}
