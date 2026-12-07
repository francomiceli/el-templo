import {
  ENCUENTROS_COPY,
  attendViaLinkLabel,
  attendWithAura,
  capacityLabel,
  changeDetail,
  goingWithAura,
  waitlistCountLabel,
} from 'src/constants/encuentros-copy'
import { displayTime } from 'src/utils/attendees-view'
import { daysBetween } from 'src/utils/short-date'
import { parseDateParts, todayInTz } from 'src/utils/tz'
import type {
  ChangedField,
  EncuentroAttendeesView,
  EncuentroErrorCode,
  EncuentroOtherDate,
  MemberEncuentro,
  MemberEncuentroFace,
} from 'src/types/encuentros'

/**
 * Fase 219 (D-23): modelo de vista de los encuentros.
 *
 * PURA: sin stores, sin axios, sin reloj. El reloj (`now`) entra por parámetro, y las fechas son
 * "YYYY-MM-DD" del día calendario de la sede (nunca se pasan por `new Date('YYYY-MM-DD')`, que corre
 * un día en la Argentina). Los componentes reciben el resultado de estas funciones y solo lo pintan;
 * todos los textos salen de `ENCUENTROS_COPY` (D-25).
 */

/**
 * Alto del esqueleto de la tarjeta del encuentro, medido de sus estilos para que al llegar el dato no salte
 * el layout (Mi Templo y la fila de Ágora lo comparten). EncuentroCard (sin aviso): borde 2 + encabezado 28
 * (padding 12 + línea de 16) + cuerpo 106 (8 + datos 86 + 12) + pie 64. Los datos, con título de un renglón
 * y lugar: título 22 + fecha 22 + lugar 20 + "Ver toda la información" 22 (pasan los 80 de la miniatura).
 * Con aviso suma 36 y con el botón del enlace (ya anotado) 56, que el esqueleto no reserva. Si cambia el
 * diseño de la tarjeta, se actualiza acá.
 */
export const ENCUENTRO_CARD_SKELETON_PX = 200

// ── Estado del botón (D-12) ─────────────────────────────────────────────────

export type EncuentroCtaState =
  | 'asisto'
  | 'lleno'
  | 'vas'
  | 'espera'
  | 'reservar'
  | 'reservado'
  | 'cancelado'
  | 'empezado'
  | 'no_habilitado'

function isFull(e: MemberEncuentro): boolean {
  return e.capacity !== null && e.goingCount >= e.capacity
}

/**
 * Orden de precedencia: cancelado, vas / espera / reservado, empezado, no_habilitado, reservar,
 * lleno, asisto. Quien ya está anotado sigue viendo "En lista" aunque el encuentro haya empezado.
 */
export function encuentroCtaState(e: MemberEncuentro): EncuentroCtaState {
  if (e.status === 'cancelado') return 'cancelado'
  if (e.viewer.state === 'asiste') return 'vas'
  if (e.viewer.state === 'espera') return 'espera'
  if (e.viewer.state === 'reservado') return 'reservado'
  if (e.started) return 'empezado'
  if (!e.viewer.eligible) return 'no_habilitado'
  if (e.mode === 'reservable') return 'reservar'
  if (isFull(e)) return 'lleno'
  return 'asisto'
}

// ── Contador y caras ────────────────────────────────────────────────────────

export interface GoingCounter {
  /** Lo que va en negrita: "132" o "14"; vacío si no hay nadie anotado. */
  main: string
  /** Lo que acompaña: "en lista" o "de 20 lugares"; vacío si no hay nadie anotado. */
  suffix: string
  /** Segundo renglón ("4 en lista de espera") si hay gente esperando. */
  waitLine: string | null
}

/**
 * ¿El admin apagó "Mostrar cuántos van"? Solo vale sin cupo: con cupo el número se ve siempre, aunque
 * el servidor mande `false` (doble control, como el enlace https).
 */
export function isGoingCountHidden(
  e: Pick<MemberEncuentro, 'showGoingCount' | 'capacity'>,
): boolean {
  return e.showGoingCount === false && e.capacity === null
}

/** D-20. */
export function goingCounter(e: MemberEncuentro): GoingCounter {
  const waitLine = e.waitlistCount > 0 ? waitlistCountLabel(e.waitlistCount) : null
  // UAT 2026-12-02: con 0 anotados no se muestra nada ("Sé el primero" desalentaba).
  if (e.goingCount <= 0) return { main: '', suffix: '', waitLine }
  // Sin número: solo "en lista" al lado de las caras.
  if (isGoingCountHidden(e)) return { main: '', suffix: ENCUENTROS_COPY.goingNoCount, waitLine }
  return {
    main: String(e.goingCount),
    suffix: e.capacity === null ? ENCUENTROS_COPY.goingNoCount : capacityLabel(e.capacity),
    waitLine,
  }
}

/**
 * Contador del pie de la tarjeta. Sin número, "en lista" solo tiene sentido pegado a las caras: si quien mira
 * no ve ninguna (está oculto, sin plan o la lista todavía no existe) no queda un "en lista" suelto, va vacío
 * (2026-12-03, reporte de un alumno oculto). Con número se muestra igual que siempre.
 */
export function cardGoingCounter(e: MemberEncuentro, faceCount: number): GoingCounter {
  const counter = goingCounter(e)
  if (isGoingCountHidden(e) && faceCount === 0) return { ...counter, main: '', suffix: '' }
  return counter
}

/**
 * Cuántas caras lleva el pie de la tarjeta: 3 sin cupo y sin Aura de fondo, 2 con cupo o con el Aura
 * de fondo de la fase 220.1 (UI-SPEC §1: el número necesita lugar); 0 si quien mira no puede ver la
 * lista (oculto o sin plan), está en la espera, el cupo está lleno o la lista todavía no existe.
 * Nunca más caras de las que mandó el servidor.
 */
export function cardFaceCount(e: MemberEncuentro, state: EncuentroCtaState): number {
  if (!e.viewer.canSeeList || !e.listAvailable) return 0
  if (state === 'espera' || state === 'lleno') return 0
  const wanted = e.capacity === null && asistoAuraBackdrop(e) === null ? 3 : 2
  return Math.min(wanted, e.faces.length)
}

/**
 * "Vos, Martina y 130 más" / "Martina, Lucas y 130 más" / "Martina y Lucas" / "Martina".
 * Solo nombres de pila (nunca la inicial). `total` es la cantidad de anotados.
 */
export function namesLine(
  faces: MemberEncuentroFace[],
  total: number,
  showCount: boolean = true,
): string {
  const names = faces.slice(0, 2).map((f) => (f.isMe ? 'Vos' : f.firstName))
  if (names.length === 0) return ''
  const rest = total - names.length
  // Sin número: "Vos, Martina y otros". Con 1 o 2 anotados no sobra nadie y quedan los nombres.
  if (rest > 0 && !showCount) return `${names.join(', ')} ${ENCUENTROS_COPY.namesAndOthers}`
  if (rest > 0) return `${names.join(', ')} y ${rest} más`
  return names.join(' y ')
}

// ── Fechas en español ───────────────────────────────────────────────────────

const WEEKDAYS_LONG = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const WEEKDAYS_SHORT = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
const MONTHS_LONG = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
]
const MONTHS_SHORT = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
]

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

interface DateWords {
  weekdayLong: string
  weekdayShort: string
  day: number
  monthLong: string
  monthShort: string
}

function dateWords(date: string): DateWords {
  const { y, m, d } = parseDateParts(date)
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  return {
    weekdayLong: WEEKDAYS_LONG[weekday] ?? '',
    weekdayShort: WEEKDAYS_SHORT[weekday] ?? '',
    day: d,
    monthLong: MONTHS_LONG[m - 1] ?? '',
    monthShort: MONTHS_SHORT[m - 1] ?? '',
  }
}

/** "sábado 19 de diciembre" (minúscula: va dentro de una frase). */
export function longDateEs(date: string): string {
  const w = dateWords(date)
  return `${w.weekdayLong} ${w.day} de ${w.monthLong}`
}

/** "Sábado 19 de diciembre · 21:00" (tarjeta). La hora va sin cero inicial. */
export function cardDateLine(date: string, startTime: string): string {
  return `${capitalize(longDateEs(date))} · ${displayTime(startTime)}`
}

/** "Sábado 19 de diciembre, 21:00 hs" (página). */
export function longDateLine(date: string, startTime: string): string {
  return `${capitalize(longDateEs(date))}, ${displayTime(startTime)} hs`
}

/** Ficha de fecha de la miniatura y de la portada: mes en mayúsculas y día. */
export function dateBadge(date: string): { month: string; day: number } {
  const w = dateWords(date)
  return { month: w.monthShort.toUpperCase(), day: w.day }
}

/** Kicker de la portada: "SÁBADO · 21:00 HS". */
export function pageKicker(date: string, startTime: string): string {
  return `${dateWords(date).weekdayLong.toUpperCase()} · ${displayTime(startTime)} HS`
}

/** "sáb 5 dic" (chips de otras fechas). */
function chipDateLabel(date: string): string {
  const w = dateWords(date)
  return `${w.weekdayShort} ${w.day} ${w.monthShort}`
}

function localDay(now: Date): string {
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const dd = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${mm}-${dd}`
}

/**
 * "hoy", "mañana", "en N días" (2 a 13) y "en N semanas" (desde 14, semanas hacia abajo). Hermana de
 * `relativeDaysLabel`. Con `tz` (la zona de la sede) "hoy" es el día de esa zona; sin ella, el del
 * teléfono. Una fecha pasada se trata como "hoy".
 */
export function relativeFutureLabel(date: string, now: Date, tz?: string): string {
  const today = tz ? todayInTz(tz, now) : localDay(now)
  const days = daysBetween(today, date)
  if (days <= 0) return 'hoy'
  if (days === 1) return 'mañana'
  if (days < 14) return `en ${days} días`
  return `en ${Math.floor(days / 7)} semanas`
}

// ── Avisos y Aura ───────────────────────────────────────────────────────────

export interface ChangeNotice {
  kind: 'cambio' | 'cancelado'
  /** Nombre de ícono de Material. */
  icon: 'edit_location_alt' | 'schedule' | 'event_busy'
  /** Texto de la tarjeta (en la página es el renglón fuerte). */
  title: string
  /** Segundo renglón de la página. */
  detail: string
}

const FIELD_TITLE: Record<ChangedField, string> = {
  lugar: ENCUENTROS_COPY.noticeChangedPlace,
  hora: ENCUENTROS_COPY.noticeChangedTime,
  fecha: ENCUENTROS_COPY.noticeChangedDate,
}

function changeDetailFor(e: MemberEncuentro, field: ChangedField): string {
  if (field === 'lugar') {
    const place = e.place.name.trim()
    return place ? changeDetail.lugar(place) : changeDetail.varios
  }
  if (field === 'hora') return changeDetail.hora(displayTime(e.startTime))
  return changeDetail.fecha(longDateEs(e.date))
}

/**
 * Aviso sobre la tarjeta y la página: solo para quien tiene inscripción viva (anotado o en la espera).
 * La cancelación gana sobre el cambio.
 */
export function changeNotice(e: MemberEncuentro): ChangeNotice | null {
  const enrolled = e.viewer.state === 'asiste' || e.viewer.state === 'espera'
  if (!enrolled) return null
  if (e.status === 'cancelado') {
    return {
      kind: 'cancelado',
      icon: 'event_busy',
      title: ENCUENTROS_COPY.noticeCancelledCard,
      detail: ENCUENTROS_COPY.noticeCancelledDetail,
    }
  }
  const fields = e.change?.fields ?? []
  const first = fields[0]
  if (first === undefined) return null
  if (fields.length > 1) {
    return {
      kind: 'cambio',
      icon: 'schedule',
      title: ENCUENTROS_COPY.noticeChangedMany,
      detail: changeDetail.varios,
    }
  }
  return {
    kind: 'cambio',
    icon: first === 'lugar' ? 'edit_location_alt' : 'schedule',
    title: FIELD_TITLE[first],
    detail: changeDetailFor(e, first),
  }
}

/**
 * Fase 220.1 (D-09, D-10), sketch 047: el Aura que lleva la ficha del botón de anotarse, o null si no
 * corresponde mostrar ninguna. Solo cuando el botón que se ve es el de anotarse (reusa `encuentroCtaState` a
 * propósito: no puede haber ficha con otro botón a la vista), el encuentro no es reservable y da más de 0.
 * Se escribe `!(auraAmount > 0)` para que `NaN` también dé null. El número es el Aura real del encuentro
 * (`auraAmount`), nunca uno escrito a mano. La tarjeta de Ágora (fase 221) lo hereda (D-11). `auraPill` es
 * la pastilla de la PÁGINA del encuentro y no cambia. (El nombre viene de cuando el número era el fondo
 * del pie.)
 */
export function asistoAuraBackdrop(e: MemberEncuentro): number | null {
  if (e.mode === 'reservable' || !(e.auraAmount > 0)) return null
  return encuentroCtaState(e) === 'asisto' ? e.auraAmount : null
}

// ── Botón de anotarse (sketch 047, "la ficha que te llevás") ────────────────

/**
 * Cuántas veces invita la ficha del botón antes de quedarse quieta: 0 sin Aura (o con un valor
 * inválido), 1 con 1, 2 con 2 o 3, 3 con 4 o más.
 */
export function inviteTimes(aura: number): 0 | 1 | 2 | 3 {
  if (!(aura >= 1)) return 0
  if (aura < 2) return 1
  if (aura < 4) return 2
  return 3
}

/** Fases del botón de anotarse: reposo, recompensa (apenas soltás), anotado y baja (o falla). */
export type CtaPhase = 'rest' | 'reward' | 'going' | 'leave'
export type CtaEvent = 'tap' | 'going-on' | 'going-off' | 'request-ended' | 'anim-end'

/**
 * Máquina de fases del botón de anotarse. PURA. `going` = el estado del encuentro ya es "vas".
 *
 * `going-on` en `reward` no cambia nada: todavía puede estar corriendo la animación. Cuando la animación
 * ya terminó, el componente avisa `anim-end` (con `going` verdadero) en vez de `going-on`.
 * Cualquier combinación que no está en la tabla deja la misma fase. La fase inicial es
 * `going ? 'going' : 'rest'`: abrir la pantalla ya anotado nunca festeja.
 */
export function nextCtaPhase(phase: CtaPhase, event: CtaEvent, going: boolean): CtaPhase {
  switch (phase) {
    case 'rest':
      if (event === 'tap') return 'reward'
      if (event === 'going-on') return 'going'
      return phase
    case 'reward':
      if (event === 'anim-end') return going ? 'going' : 'reward'
      if (event === 'request-ended') return going ? 'reward' : 'leave'
      return phase
    case 'going':
      return event === 'going-off' ? 'leave' : phase
    case 'leave':
      return event === 'anim-end' ? 'rest' : phase
  }
}

/** Etiqueta de a quién está abierto el encuentro. */
export function whoLabel(e: MemberEncuentro): string {
  if (e.mode === 'reservable') return ENCUENTROS_COPY.whoReservable
  return e.whoCanJoin === 'todos' ? ENCUENTROS_COPY.whoEveryone : ENCUENTROS_COPY.whoActive
}

// ── Otras fechas (D-29) ─────────────────────────────────────────────────────

export interface EncuentroDateChip {
  id: number
  date: string
  startTime: string
  /** "Esta", "En lista", "En espera", "Lleno", "Se canceló" o "Sin anotarte". */
  label: string
  current: boolean
  /** Fecha cancelada: va tachada. */
  struck: boolean
  /** "sáb 5 dic". */
  dateLabel: string
}

/** Chip de una fecha del grupo, visto desde quien mira. */
export function otherDateChip(chip: EncuentroOtherDate, currentId: number): EncuentroDateChip {
  const base = {
    id: chip.id,
    date: chip.date,
    startTime: chip.startTime,
    dateLabel: chipDateLabel(chip.date),
  }
  if (chip.id === currentId) {
    return { ...base, label: ENCUENTROS_COPY.chipCurrent, current: true, struck: false }
  }
  if (chip.status === 'cancelado') {
    return { ...base, label: ENCUENTROS_COPY.chipCancelled, current: false, struck: true }
  }
  let label: string = ENCUENTROS_COPY.chipNone
  if (chip.viewerState === 'asiste') label = ENCUENTROS_COPY.chipGoing
  else if (chip.viewerState === 'espera') label = ENCUENTROS_COPY.chipWaiting
  else if (chip.full) label = ENCUENTROS_COPY.chipFull
  return { ...base, label, current: false, struck: false }
}

/**
 * Todos los chips de "Otras fechas", incluida la actual, ordenados por fecha y hora. El servidor manda
 * solo las demás fechas del grupo: sin otras fechas no hay grupo y la lista queda vacía.
 */
export function allDateChips(e: MemberEncuentro): EncuentroDateChip[] {
  if (e.otherDates.length === 0) return []
  const current: EncuentroOtherDate = {
    id: e.id,
    date: e.date,
    startTime: e.startTime,
    status: e.status,
    viewerState: 'none',
    full: false,
  }
  return [...e.otherDates, current]
    .sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`))
    .map((c) => otherDateChip(c, e.id))
}

/**
 * Subtítulo de la hoja de la lista: "132 en lista · sábado 19 de diciembre" o "30 de 30 lugares · 4 en lista
 * de espera". Sin número (`showCount` falso y sin cupo): "en lista · sábado 19 de diciembre".
 */
export function attendeesSubtitle(
  view: Pick<EncuentroAttendeesView, 'capacity' | 'total' | 'waitlistCount' | 'date'>,
  showCount: boolean = true,
): string {
  if (view.capacity === null) {
    if (!showCount) return `${ENCUENTROS_COPY.goingNoCount} · ${longDateEs(view.date)}`
    return `${view.total} ${ENCUENTROS_COPY.goingNoCount} · ${longDateEs(view.date)}`
  }
  const base = `${view.total} ${capacityLabel(view.capacity)}`
  return view.waitlistCount > 0 ? `${base} · ${waitlistCountLabel(view.waitlistCount)}` : base
}

// ── Enlace externo ──────────────────────────────────────────────────────────

/** Solo se dibuja un enlace que empiece con https:// (la API ya lo filtra: este es el segundo control). */
export function isHttpsUrl(url: string | null | undefined): url is string {
  return typeof url === 'string' && /^https:\/\//i.test(url.trim())
}

/** El botón del enlace externo: a dónde lleva, qué dice y si va destacado (oscuro) o claro. */
export interface EncuentroLink {
  url: string
  label: string
  premium: boolean
}

type LinkFields = Pick<MemberEncuentro, 'linkUrl' | 'linkLabel' | 'linkPremium'>

type ReplacesFields = LinkFields & Pick<MemberEncuentro, 'linkReplacesGoing'>

/** Botón del enlace externo, o null si no hay enlace o no es https. Texto vacío: "Comprar entradas". */
export function linkButton(e: LinkFields): EncuentroLink | null {
  if (!isHttpsUrl(e.linkUrl)) return null
  return {
    url: e.linkUrl.trim(),
    label: e.linkLabel?.trim() || ENCUENTROS_COPY.linkButtonDefault,
    premium: e.linkPremium === true,
  }
}

/**
 * El botón del enlace que ve el alumno, en la tarjeta y en la página: solo quien ya está anotado ("En lista" o
 * "Reservado"), y ocupa el lugar del botón de anotarse. En cualquier otro estado (incluido cancelado y
 * lista de espera), null: el enlace se revela al anotarse.
 */
export function goingLinkButton(e: LinkFields, state: EncuentroCtaState): EncuentroLink | null {
  return state === 'vas' || state === 'reservado' ? linkButton(e) : null
}

/**
 * Pedido de Franco (2026-12-04): el botón del enlace puede ocupar el lugar de "Quiero ir" ANTES de anotarse (con
 * la misma ficha de Aura), y al tocarlo abre el enlace y anota. Devuelve ese botón, o null si no aplica:
 * hace falta que el admin haya activado la opción, un enlace válido (el mismo que dibuja `linkButton`) y que
 * el botón de anotarse esté libre (`asisto`). En cualquier otro estado (lleno y lista de espera, no
 * habilitado, cancelado, empezado, reservable, ya anotado) el botón se comporta como siempre. Una API vieja
 * no manda el campo: cuenta como apagado.
 */
export function replacesGoingLinkButton(
  e: ReplacesFields,
  state: EncuentroCtaState,
): EncuentroLink | null {
  if (e.linkReplacesGoing !== true || state !== 'asisto') return null
  return linkButton(e)
}

/**
 * La palabra del botón de anotarse: la que escribió el admin para este encuentro o, sin ella (null, vacía
 * o solo espacios, o una API vieja que no manda el campo), "Quiero ir".
 */
export function attendButtonLabel(e: Pick<MemberEncuentro, 'goingLabel'>): string {
  return e.goingLabel?.trim() || ENCUENTROS_COPY.attend
}

/**
 * Nombre accesible del botón de anotarse (tarjeta y barra de la página). "Quiero ir. Sumás 5 de Aura"; ya
 * anotado, "En lista. Sumaste 5 de Aura"; con el enlace en el lugar de "Quiero ir", "Comprar entrada: abre el
 * enlace y te anota al encuentro. Sumás 5 de Aura". Las fichas "+N" son decorativas: el dato va acá.
 */
export function attendAriaLabel(e: MemberEncuentro, state: EncuentroCtaState): string {
  if (state === 'vas') return goingWithAura(e.viewer.auraEarned)
  const aura = asistoAuraBackdrop(e)
  const link = replacesGoingLinkButton(e, state)
  if (link !== null) return attendViaLinkLabel(link.label, aura)
  const label = attendButtonLabel(e)
  return aura !== null ? attendWithAura(label, aura) : label
}

/**
 * Cuánto queda a la vista "Sumaste ✦N", ya terminada la confirmación, antes de irse hacia arriba y dejarle
 * el lugar al botón del enlace.
 */
export const LINK_REVEAL_HOLD_MS = 900

/**
 * ¿El festejo de anotarse ("Sumaste") sigue ocupando el lugar del botón? PURA. Recibe la fase a la que
 * acaba de pasar el botón de anotarse y si el festejo estaba en curso:
 *   - `reward`: empieza el festejo.
 *   - `going` con festejo en curso: sigue (quien llama lo suelta pasados `LINK_REVEAL_HOLD_MS`).
 *   - cualquier otra (falla, baja, reposo, o `going` sin festejo): no hay festejo.
 */
export function celebratingAfterPhase(phase: CtaPhase, celebrating: boolean): boolean {
  if (phase === 'reward') return true
  return phase === 'going' && celebrating
}

/**
 * ¿Se dibuja el botón del enlace en el lugar del de anotarse? Hace falta un enlace, estar anotado y que
 * el festejo ya haya pasado. Abrir la pantalla ya anotado lo muestra de entrada (no hay festejo).
 */
export function showsLinkButton(
  link: EncuentroLink | null,
  going: boolean,
  celebrating: boolean,
): boolean {
  return link !== null && going && !celebrating
}

// ── Mapa (T-219-39) ─────────────────────────────────────────────────────────

const MAPS_SEARCH = 'https://www.google.com/maps/search/?api=1&query='

/** URL de búsqueda de Google Maps. Siempre se arma acá con la consulta codificada: nunca se abre una URL que venga del servidor. */
export function mapsUrl(query: string | null | undefined): string | null {
  const text = query?.trim() ?? ''
  return text ? `${MAPS_SEARCH}${encodeURIComponent(text)}` : null
}

/** "Cómo llegar" de un encuentro: la dirección escrita, o el nombre de la sede; sin ninguna, null (el link no se muestra). */
export function mapsUrlFor(e: MemberEncuentro): string | null {
  const address = e.place.address?.trim() ?? ''
  if (address) return mapsUrl(address)
  return e.place.branchId === null ? null : mapsUrl(e.place.name)
}

// ── Errores ─────────────────────────────────────────────────────────────────

/** Texto de un error de la API del alumno según su `code`. Un código desconocido o ausente da el genérico de la acción. */
export function errorMessageForCode(
  code: EncuentroErrorCode | string | null | undefined,
  action: 'attend' | 'leave',
): string {
  switch (code) {
    case 'ENCUENTRO_LLENO':
      return ENCUENTROS_COPY.fullJustNow
    case 'ENCUENTRO_NO_HABILITADO':
      return ENCUENTROS_COPY.notAllowedNote
    case 'ENCUENTRO_EMPEZADO':
      return action === 'leave' ? ENCUENTROS_COPY.leaveTooLate : ENCUENTROS_COPY.startedNote
    case 'ENCUENTRO_CANCELADO':
      return ENCUENTROS_COPY.cancelledNote
    case 'ENCUENTRO_NO_ENCONTRADO':
      return ENCUENTROS_COPY.unavailable
    case 'ENCUENTRO_RESERVABLE':
      return ENCUENTROS_COPY.reservableViaReservas
    default:
      return action === 'leave' ? ENCUENTROS_COPY.leaveError : ENCUENTROS_COPY.attendError
  }
}
