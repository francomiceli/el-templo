import { periodText } from './achievement-copy'
import { PERIOD_TITLES, sessionsUnit } from './piece-copy'
import type { PendingPiece } from './piece-spec'
import { SHARE_COPY } from './share-copy'
import type { PieceContent } from './types'
import type { ExerciseLine } from './year-types'

// Fase 227 (plan 11; D-01, D-02; UI-SPEC Surface A y «Copywriting Contract › Tanda de avisos»): los
// textos del aviso de semana y de mes, armados en la app desde fechas y números (hechos en el
// servidor, palabras en la app).
//
// `periodNoticeCopy` es LA fuente del título y la bajada del aviso de semana y mes: el título del
// servidor es de respaldo para apps viejas; este es el que se ve. La app nueva nunca lee el título
// ni el subtítulo de las piezas `week` y `month` que manda el servidor.
//
// Puro: sin Vue, sin stores, sin red, sin reloj.

export type PeriodKind = 'week' | 'month'

/** Un período de la ruta `/period` (plan 06): lo que la app necesita para dibujar la pieza. */
export interface PeriodItem {
  ref: number
  start: string
  end: string
  sessions: number
  /** Fechas con sesión del período ('YYYY-MM-DD'). Un servidor anterior no lo manda. */
  days?: string[]
  exercises: ExerciseLine[]
  shared: boolean
}

function iso(date: Date): string {
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(date.getUTCDate()).padStart(2, '0')
  return `${date.getUTCFullYear()}-${mm}-${dd}`
}

/**
 * Las fechas de un período a partir de su `ref`: semana `YYYYMMDD` (de un lunes real) → del lunes
 * al domingo; mes `YYYYMM` → primero y último día. Inválido → null. Sin zona horaria (`Date.UTC`).
 */
export function periodWindowOfRef(
  kind: PeriodKind,
  ref: number,
): { start: string; end: string } | null {
  if (!Number.isInteger(ref) || ref <= 0) return null
  if (kind === 'month') {
    if (ref < 100000 || ref > 999999) return null
    const year = Math.floor(ref / 100)
    const month = ref % 100
    if (month < 1 || month > 12) return null
    return {
      start: iso(new Date(Date.UTC(year, month - 1, 1))),
      end: iso(new Date(Date.UTC(year, month, 0))),
    }
  }
  if (ref < 10000000 || ref > 99999999) return null
  const year = Math.floor(ref / 10000)
  const month = Math.floor(ref / 100) % 100
  const day = ref % 100
  const monday = new Date(Date.UTC(year, month - 1, day))
  const real =
    monday.getUTCFullYear() === year &&
    monday.getUTCMonth() === month - 1 &&
    monday.getUTCDate() === day
  if (!real || monday.getUTCDay() !== 1) return null
  return { start: iso(monday), end: iso(new Date(Date.UTC(year, month - 1, day + 6))) }
}

/** «Del 7 al 13 de diciembre», «Del 30 de noviembre al 6 de diciembre» o «Noviembre de 2026». */
export function periodRangeText(kind: PeriodKind, start: string, end: string): string {
  const text = periodText(kind, start, end)
  const plain = kind === 'month' ? text.replace(/^de /, '') : text
  return plain.charAt(0).toUpperCase() + plain.slice(1)
}

export interface PeriodNoticeCopy {
  title: string
  body: string
}

const NOTICE_TITLES: Record<PeriodKind, string> = {
  week: 'Tu semana en El Templo',
  month: 'Tu mes en El Templo',
}

const NOTICE_ASK_WITH_AURA = 'Ponele una foto tuya, compartila y sumá Aura.'

/**
 * Título y bajada del aviso. Solo promete Aura si el servidor confirmó un monto positivo
 * (T-227-29: nada se promete de memoria).
 */
export function periodNoticeCopy(
  kind: PeriodKind,
  start: string,
  end: string,
  aura: number | null,
): PeriodNoticeCopy {
  const range = periodRangeText(kind, start, end)
  const promises = aura !== null && Number.isFinite(aura) && aura > 0
  return {
    title: NOTICE_TITLES[kind],
    body: `${range}. ${promises ? NOTICE_ASK_WITH_AURA : SHARE_COPY.splashSubtitle}`,
  }
}

const MESSAGE_LEADS: Record<PeriodKind, string> = {
  week: 'Mirá mi semana en El Templo.',
  month: 'Mirá mi mes en El Templo.',
}

/** El contenido de la pieza de semana o mes: las sesiones como número grande y los ejercicios. */
export function periodPieceContent(
  kind: PeriodKind,
  item: Pick<PeriodItem, 'sessions' | 'exercises' | 'days'>,
): PieceContent {
  return {
    kicker: PERIOD_TITLES[kind],
    hero: { value: String(item.sessions), unit: sessionsUnit(item.sessions) },
    exercises: item.exercises,
    ...(item.days === undefined ? {} : { days: item.days }),
    messageLead: MESSAGE_LEADS[kind],
  }
}

/** La pieza lista para la pantalla de compartir. */
export function periodPendingPiece(kind: PeriodKind, item: PeriodItem): PendingPiece {
  return { key: { kind, ref: item.ref }, content: periodPieceContent(kind, item), compact: false }
}
