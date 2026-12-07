import { ENCUENTROS_COPY, hiddenSheetNotice, noPlanNotice } from 'src/constants/encuentros-copy'
import { formatAura } from 'src/utils/aura-format'
import { attendeesSubtitle, type EncuentroCtaState } from 'src/utils/encuentro-view'
import { parseDateParts } from 'src/utils/tz'
import type { EncuentroAttendeesView } from 'src/types/encuentros'

/**
 * Textos y reglas puras de la hoja "Quiénes van" (fase 214, plan 25, UI-SPEC Pantalla 3).
 * La app no reordena ni filtra a los anotados: acá solo se arman textos de lo que manda el servidor.
 */

const DAYS_LONG_CAP = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']

/** Subconjunto de `Attendee` que alimenta el nombre. */
export interface AttendeeNameInput {
  firstName: string
  lastInitial: string | null
  isMe: boolean
}

/** "Sofía M." / "Sofía" (sin inicial) / "Vos" (uno mismo). Nunca el apellido completo. */
export function attendeeName(a: AttendeeNameInput): string {
  if (a.isMe) return 'Vos'
  const initial = a.lastInitial?.trim() ?? ''
  return initial ? `${a.firstName} ${initial}.` : a.firstName
}

/** `aria-label` de la celda: "Sofía M., 320 de Aura" o solo el nombre si `aura` es null. */
export function attendeeAriaLabel(a: AttendeeNameInput & { aura: number | null }): string {
  const name = attendeeName(a)
  return a.aura === null ? name : `${name}, ${formatAura(a.aura)} de Aura`
}

/** Hora como la muestra la card de Reservas: sin cero a la izquierda ("8:30"), sin segundos. */
export function displayTime(time: string): string {
  const parts = time.split(':')
  return `${parseInt(parts[0], 10)}:${parts[1]}`
}

/** "Viernes 20 · 18:00" a partir de la fecha ("YYYY-MM-DD", ya en la zona de la sede) y la hora. */
export function sheetTitle(date: string, startTime: string): string {
  const { y, m, d } = parseDateParts(date)
  const weekday = DAYS_LONG_CAP[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
  return `${weekday} ${d} · ${displayTime(startTime)}`
}

/**
 * Estado del horario que ya calcula `ReservasPage`:
 * - `isBooked`: reservado o ya asistido (`isSlotBooked` / `isSlotAttended`).
 * - `isPast`, `isHoliday`: `isSlotPast` / `isSlotHoliday`.
 * - `isFull`: `slot.isFull`.
 * - `canJoinWaitlist`: `canJoinWaitlist(slot)`.
 * - `specialBlocked`: actividad especial cuyo estado no es 'reservable'.
 */
export interface SheetFooterInput {
  startTime: string
  isBooked: boolean
  isPast: boolean
  isHoliday: boolean
  isFull: boolean
  canJoinWaitlist: boolean
  specialBlocked: boolean
}

export type SheetFooterAction =
  | { kind: 'reserve'; label: string }
  | { kind: 'waitlist'; label: string }
  | { kind: 'close'; label: string }

export function sheetFooterAction(s: SheetFooterInput): SheetFooterAction {
  const close: SheetFooterAction = { kind: 'close', label: 'Cerrar' }
  if (s.isBooked || s.isPast || s.isHoliday || s.specialBlocked) return close
  if (s.isFull) {
    return s.canJoinWaitlist ? { kind: 'waitlist', label: 'Anotarme en la lista de espera' } : close
  }
  return { kind: 'reserve', label: `Reservar ${displayTime(s.startTime)}` }
}

/** Lo que la hoja "Quiénes van" necesita del horario (lo arma `ReservasPage`). */
export interface AttendeesSheetSlot {
  scheduleId: number
  /** YYYY-MM-DD, en la zona de la sede. */
  date: string
  startTime: string
  activityName: string
  maxCapacity: number
  /** Estado del horario para el pie. */
  footer: SheetFooterInput
}

/**
 * Fase 219 (plan 11): de qué es la hoja. Un horario de Reservas (`slot`, igual que siempre) o un
 * encuentro en modo "Asisto" (`encuentro`). El reservable no arma lista propia (D-07): usa `slot`.
 */
export type AttendeesSheetSource =
  | ({ kind: 'slot' } & AttendeesSheetSlot)
  | {
      kind: 'encuentro'
      encuentroId: number
      title: string
      /** YYYY-MM-DD, en la zona de la sede. */
      date: string
      capacity: number | null
      /** false: el encabezado y las notas no dicen cuántos están en lista (solo sin cupo). */
      showGoingCount: boolean
      /** Estado del botón de la página (D-12): decide el pie de la hoja. */
      ctaState: EncuentroCtaState
      /** Texto propio del botón de anotarse (`goingLabel`); null o sin él, "Quiero ir". */
      goingLabel?: string | null
    }

/** Subtítulo de la hoja de un encuentro: "132 en lista · sábado 19 de diciembre" o "30 de 30 lugares · 4 en lista de espera". */
export function encuentroSheetSubtitle(
  input: Pick<EncuentroAttendeesView, 'capacity' | 'total' | 'waitlistCount' | 'date'>,
  showCount: boolean = true,
): string {
  return attendeesSubtitle(input, showCount)
}

export type EncuentroSheetFooter =
  | { kind: 'attend'; label: string }
  | { kind: 'waitlist'; label: string }
  | { kind: 'reserve'; label: string }
  | { kind: 'close'; label: string }

/** Pie de la hoja de un encuentro (D-12 / DP-13): las mismas acciones que la barra de la página. */
export function encuentroSheetFooter(
  state: EncuentroCtaState,
  goingLabel?: string | null,
): EncuentroSheetFooter {
  switch (state) {
    case 'asisto':
      return { kind: 'attend', label: goingLabel?.trim() || ENCUENTROS_COPY.attend }
    case 'lleno':
      return { kind: 'waitlist', label: ENCUENTROS_COPY.waitlistPage }
    case 'reservar':
      return { kind: 'reserve', label: `${ENCUENTROS_COPY.reserve} →` }
    default:
      return { kind: 'close', label: 'Cerrar' }
  }
}

/** Nota cuando quien mira no ve la lista con nombres: oculto o sin plan vigente (218 D-01). */
export function encuentroHiddenNotice(
  input: {
    reason: EncuentroAttendeesView['reason']
    total: number
  },
  showCount: boolean = true,
): string {
  if (!showCount) {
    return input.reason === 'oculto'
      ? ENCUENTROS_COPY.hiddenSheetNoticeNoCount
      : ENCUENTROS_COPY.noPlanNoticeNoCount
  }
  return input.reason === 'oculto' ? hiddenSheetNotice(input.total) : noPlanNotice(input.total)
}
