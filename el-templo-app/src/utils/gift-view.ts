import { AURA_AMOUNTS_UI } from 'src/constants/aura-amounts'
import { giftReasonLabel } from 'src/constants/gift-reasons'
import type { GiftUnavailableReason, GivenGift, PendingGift } from 'src/types/aura-gifts'

/**
 * Textos y decisiones de vista del regalo de Aura (fase 215, plan 16, UI-SPEC Pantallas 1 y 2).
 * Son puros: reciben el "hoy" de la sede (`todayLocal`, YYYY-MM-DD) como parámetro y nunca leen
 * el reloj ni la zona del teléfono. La app no decide ninguna regla del regalo: acá solo se
 * arman textos de lo que manda el servidor. Ningún texto promete privacidad (D-22).
 */

/** "18:00" a partir de "18:00" o "18:00:00"; sin cero a la izquierda ("8:30"), como Reservas. */
function displayTime(time: string): string {
  const parts = time.split(':')
  return `${parseInt(parts[0] ?? '0', 10)}:${parts[1] ?? '00'}`
}

/** La clase es de hoy; cualquier otra fecha de `pending` se trata como "ayer" (D-12). */
function isToday(sessionDate: string, todayLocal: string): boolean {
  return sessionDate === todayLocal
}

// ---------------------------------------------------------------------------
// Card de hoy (Pantalla 1)
// ---------------------------------------------------------------------------

export type GiftCardState =
  | { kind: 'offer'; first: PendingGift; count: number }
  | { kind: 'given'; gift: GivenGift }
  | { kind: 'hidden' }

/**
 * Qué muestra la fila de regalo de la card: lo pendiente manda sobre lo ya dado; sin nada,
 * `null` (no hay fila). Lo decide el servidor: la app no filtra ni reordena. `hidden` (#31) es el
 * texto para quien no da Aura solo porque está oculto: solo sale si el servidor lo dice
 * (`unavailableReason === 'oculto'`) y no hay nada más para mostrar; la app nunca lo deduce.
 */
export function giftCardState(
  pending: PendingGift[],
  givenToday: GivenGift[],
  unavailableReason: GiftUnavailableReason | null = null,
): GiftCardState | null {
  const first = pending[0]
  if (first) return { kind: 'offer', first, count: pending.length }
  const gift = givenToday[0]
  if (gift) return { kind: 'given', gift }
  if (unavailableReason === 'oculto') return { kind: 'hidden' }
  return null
}

/** Partes del texto para quien está oculto (#31): la parte `strong` es el nombre del interruptor. */
export const HIDDEN_GIFT_NOTICE: ReadonlyArray<{ text: string; strong: boolean }> = [
  { text: 'Para dar Aura, activá ', strong: false },
  { text: 'Aparecer en las listas', strong: true },
  { text: ' en tu Perfil', strong: false },
]

/** El mismo texto plano, para el `aria-label` del botón. */
export const HIDDEN_GIFT_NOTICE_TEXT = HIDDEN_GIFT_NOTICE.map((part) => part.text).join('')

/** Ayuda bajo el botón dorado: uno de hoy, uno de ayer o varios. Vacío si no hay pendientes. */
export function giftCardHelp(pending: PendingGift[], todayLocal: string): string {
  const first = pending[0]
  if (!first) return ''
  const today = isToday(first.sessionDate, todayLocal)
  if (pending.length > 1) {
    return `Tenés ${pending.length} regalos de Aura para dar. El primero vence ${
      today ? 'mañana' : 'hoy'
    } a la noche.`
  }
  return today
    ? 'Tenés un regalo de Aura por la clase de hoy. Podés darlo hasta mañana a la noche.'
    : 'Tenés un regalo de Aura por la clase de ayer. Podés darlo hasta hoy a la noche.'
}

/** `aria-label` del botón dorado de la card. */
export function giftCardAriaLabel(first: PendingGift, todayLocal: string): string {
  const day = isToday(first.sessionDate, todayLocal) ? 'hoy' : 'ayer'
  return `Dale Aura a un compañero de tu clase de ${day} de las ${displayTime(first.startTime)}`
}

/**
 * Fila "Le diste Aura a Sofía · Buena energía" (nombre de pila). Si quien recibió hoy está oculto
 * o no tiene nombre (`receiver.anonymous`) no se nombra a nadie ni se dice "Alguien": "Diste 2 de
 * Aura por Buena energía". Sin `amount` del servidor se usa lo que vale hoy el regalo de un alumno
 * (`AURA_AMOUNTS_UI.giftMember`); los regalos anteriores a la fase 220.1 traen su `amount` (1).
 */
export function givenTodayText(g: {
  receiver: { firstName: string; anonymous?: boolean }
  reason: GivenGift['reason']
  amount?: number
}): string {
  if (g.receiver.anonymous === true) {
    return `Diste ${g.amount ?? AURA_AMOUNTS_UI.giftMember} de Aura por ${giftReasonLabel(g.reason)}`
  }
  return `Le diste Aura a ${g.receiver.firstName} · ${giftReasonLabel(g.reason)}`
}

// ---------------------------------------------------------------------------
// Hoja "Dar Aura" (Pantalla 2)
// ---------------------------------------------------------------------------

/** "Hoy 18:00 · elegí a una sola persona" / "Ayer 18:00 · …". */
export function sheetSubtitle(
  cls: Pick<PendingGift, 'sessionDate' | 'startTime'>,
  todayLocal: string,
): string {
  const day = isToday(cls.sessionDate, todayLocal) ? 'Hoy' : 'Ayer'
  return `${day} ${displayTime(cls.startTime)} · elegí a una sola persona`
}

/**
 * UAT 2026-12-02 (H18): con varias clases pendientes, la hoja abre en la MÁS RECIENTE (la que el
 * alumno tiene en la cabeza) y deja pasar a las otras con un toque. Antes abría siempre la que vence
 * antes y había que regalar en esa para llegar a la de hoy. La lista del servidor sigue ordenada
 * "vence antes primero": acá solo se elige cuál se abre.
 */
export function mostRecentGift(pending: readonly PendingGift[]): PendingGift | null {
  let best: PendingGift | null = null
  for (const g of pending) {
    if (
      best === null ||
      g.sessionDate > best.sessionDate ||
      (g.sessionDate === best.sessionDate && g.startTime > best.startTime)
    ) {
      best = g
    }
  }
  return best
}

/** Las clases pendientes en el orden del selector de la hoja: la más reciente primero. */
export function giftClassesForSelector(pending: readonly PendingGift[]): PendingGift[] {
  return [...pending].sort(
    (a, b) =>
      b.sessionDate.localeCompare(a.sessionDate) ||
      b.startTime.localeCompare(a.startTime) ||
      b.attendanceId - a.attendanceId,
  )
}

/** Subtítulo de la hoja cuando hay que elegir la clase (el día y la hora ya están en los botones). */
export const SHEET_SUBTITLE_MULTI = 'Elegí la clase y a una sola persona'

/** Botón del selector de clases: "Hoy 19:00" / "Ayer 8:00 · vence hoy". */
export function giftClassChipLabel(g: PendingGift, todayLocal: string): string {
  const day = isToday(g.sessionDate, todayLocal) ? 'Hoy' : 'Ayer'
  const base = `${day} ${displayTime(g.startTime)}`
  return g.expiresOn === todayLocal ? `${base} · vence hoy` : base
}

/** "Sofía M." / "Sofía" (sin inicial). Nunca el apellido completo. */
export function candidateName(c: { firstName: string; lastInitial: string | null }): string {
  const initial = c.lastInitial?.trim() ?? ''
  return initial ? `${c.firstName} ${initial}.` : c.firstName
}

export interface SheetFooterInput {
  /** Nombre de pila de la persona elegida, o null si no hay. */
  person: string | null
  /** Hay un motivo elegido. */
  reason: boolean
  sending: boolean
}

/** Texto del botón del pie: dice lo que falta. */
export function sheetFooterLabel(s: SheetFooterInput): string {
  if (s.sending) return 'Dando Aura…'
  if (s.person && s.reason) return `Darle Aura a ${s.person}`
  if (s.person) return 'Elegí un motivo'
  if (s.reason) return 'Elegí a quién'
  return 'Elegí a quién y por qué'
}

/**
 * Ayuda de la hoja, con o sin persona elegida (nombre de pila). Fase 220.1 D-06 (UI-SPEC §3, DP-9):
 * dice cuánto suma cada uno antes de regalar. Los números salen de `AURA_AMOUNTS_UI`. Se conserva el
 * aviso con el nombre de quien regala (fase 215 D-22): ningún texto promete discreción.
 */
export function sheetHelp(person: string | null): string {
  const who = person ?? 'Tu compañero'
  return `${who} suma ${AURA_AMOUNTS_UI.giftMember} de Aura y vos sumás ${AURA_AMOUNTS_UI.giftGiver} por regalar. Le llega un aviso con tu nombre y el motivo.`
}

/**
 * Nota única bajo la grilla con las personas apagadas por el tope semanal (D-05).
 * `names` son los nombres ya armados con `candidateName`. Sin nadie apagado: `null`.
 */
export function weeklyCapNote(names: string[]): string | null {
  if (names.length === 0) return null
  if (names.length === 1) {
    return `${names[0]} ya recibió 2 regalos tuyos esta semana. Vas a poder darle de nuevo el lunes.`
  }
  const who = names.length === 2 ? `${names[0]} y ${names[1]}` : `${names.length} compañeros`
  return `${who} ya recibieron 2 regalos tuyos esta semana. Vas a poder darles de nuevo el lunes.`
}

/** `aria-label` de la celda apagada por el tope semanal. */
export function blockedAriaLabel(name: string): string {
  return `${name} Ya le diste 2 esta semana`
}

/** Aviso corto de confirmación tras el 201 (fase 220.1, UI-SPEC §3): lo que recibió y lo que sumaste. */
export function giveSuccessMessage(firstName: string): string {
  return `Le diste ${AURA_AMOUNTS_UI.giftMember} de Aura a ${firstName}. Sumaste ${AURA_AMOUNTS_UI.giftGiver}.`
}

// ---------------------------------------------------------------------------
// Errores al dar
// ---------------------------------------------------------------------------

/** Lo que la pantalla lee de un error HTTP (status y `code` del cuerpo, si los hay). */
export interface GiveErrorInput {
  status?: number | null
  code?: string | null
}

/** Qué hace la hoja ante un error: el aviso y los efectos sobre la hoja y el store. */
export interface GiveErrorOutcome {
  message: string
  type: 'warning' | 'info' | 'negative'
  /** Cierra la hoja. */
  close: boolean
  /** Vuelve a pedir los candidatos (la hoja sigue abierta). */
  reloadCandidates: boolean
  /** Borra la elección de persona. */
  clearSelection: boolean
  /** Vuelve a pedir `pending` al store. */
  reloadPending: boolean
}

function outcome(
  message: string,
  type: GiveErrorOutcome['type'],
  effects: Partial<Omit<GiveErrorOutcome, 'message' | 'type'>> = {},
): GiveErrorOutcome {
  return {
    message,
    type,
    close: false,
    reloadCandidates: false,
    clearSelection: false,
    reloadPending: false,
    ...effects,
  }
}

/**
 * Mapea el error de `POST /members/aura/gifts` a su texto y efectos (UI-SPEC, tabla Respuestas).
 * `name` es el nombre de pila de la persona elegida (null si se perdió).
 */
export function giveErrorOutcome(err: GiveErrorInput, name: string | null): GiveErrorOutcome {
  if (err.status === 429) {
    return outcome('Esperá un momento y probá de nuevo.', 'warning')
  }
  switch (err.code) {
    case 'REGALO_TOPE_SEMANAL':
      return outcome(
        `Ya le diste 2 a ${name ?? 'esa persona'} esta semana. Elegí a otra persona.`,
        'warning',
        { reloadCandidates: true },
      )
    case 'REGALO_YA_DADO':
      return outcome('Ya diste el regalo de esta clase.', 'info', {
        close: true,
        reloadPending: true,
      })
    case 'REGALO_VENCIDO':
      return outcome('Se terminó el plazo para dar este regalo.', 'info', {
        close: true,
        reloadPending: true,
      })
    case 'REGALO_NO_DISPONIBLE':
    case 'REGALO_NO_ENCONTRADO':
      return notInList(name)
    default:
      break
  }
  if (err.status === 404) return notInList(name)
  return outcome('No pudimos dar el Aura. Probá de nuevo.', 'negative')
}

function notInList(name: string | null): GiveErrorOutcome {
  return outcome(
    `${name ?? 'Esa persona'} ya no está en la lista. Elegí a otra persona.`,
    'warning',
    {
      reloadCandidates: true,
      clearSelection: true,
    },
  )
}
