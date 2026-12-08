import {
  AGORA_COPY,
  OLIMPO_GATE_COPY,
  boardAnnounce,
  breakdownAmount,
  breakdownLineAria,
  breakdownOpenAria,
  breakdownTitle,
  closedDates,
  closedMe,
  closedMeNone,
  closedMeNotice,
  closedTitle,
  coverPlaceAria,
  emptyInviteParts,
  emptyPeriodTitle,
  meAria,
  meGap,
  meNoAura,
  meNoRankAria,
  meOtherBranch,
  meTied,
  moreTied,
  periodAnnounce,
  periodRuleReset,
  periodShort,
  podiumAllShare,
  podiumGroup,
  podiumMeFirst,
  podiumRoom,
  rankLabel,
  rowAria,
  whenCloses,
  whenNow,
} from 'src/constants/agora-copy'
import { PLAN_CARD_COPY } from 'src/constants/oraculo-copy'
import type {
  OlimpoBoardData,
  OlimpoAccessReason,
  OlimpoBoardEntry,
  OlimpoBreakdown,
  OlimpoMe,
  OlimpoMeKind,
  OlimpoMeasure,
  OlimpoPeriod,
  OlimpoPeriodKey,
  OlimpoPeriodKind,
  OlimpoSelection,
  OlimpoTable,
  OlimpoTextPart,
} from 'src/types/agora'
import { formatAura } from 'src/utils/aura-format'
import { attendeeName } from 'src/utils/attendees-view'

/**
 * Modelo de vista del Olimpo (fase 221, plan 14; el detalle de la dirección D, sketch 051). Funciones puras: sin Vue, sin stores.
 *
 * Regla de una sola regla (UI-SPEC): la pantalla dibuja lo que manda el servidor, en su orden. Acá NO se
 * calculan puestos, no se reordena, no se compara Aura entre filas ni se decide quién entra de un empate ni
 * cuándo empieza un período: el servidor manda `rank`, `shared`, `repeat`, `cut`, `me` y las fechas de cada
 * período, y estas funciones solo los convierten en textos y en banderas de estilo.
 */

// ── La lista ────────────────────────────────────────────────────────────────

/** D-28: el primer puesto va destacado, el número repetido atenuado, el resto normal. */
export type OlimpoRowTone = 'first' | 'dim' | 'normal'

export interface OlimpoRowView {
  /** "1.º", "2.º", … */
  rankLabel: string
  tone: OlimpoRowTone
  /** Línea arriba de la fila: entre filas de DISTINTO puesto (entre empatados no hay). */
  separator: boolean
  /** "Martina G.", "Martina" o "Vos". */
  name: string
  firstName: string
  lastInitial: string | null
  photoUrl: string | null
  isMe: boolean
  /** El número ya formateado ("1.240"). */
  auraText: string
  aria: string
  /** Clave opaca para pedir el desglose; `null` = la fila no se puede tocar (el servidor no la mandó). */
  ref: string | null
}

/** Una vista por fila, en el mismo orden en que las manda el servidor. */
export function olimpoRowViews(board: OlimpoBoardData): OlimpoRowView[] {
  return board.rows.map((row, index) => {
    const name = attendeeName(row)
    const tone: OlimpoRowTone = row.rank === 1 ? 'first' : row.repeat ? 'dim' : 'normal'
    return {
      rankLabel: rankLabel(row.rank),
      tone,
      separator: index > 0 && !row.repeat,
      name,
      firstName: row.firstName,
      lastInitial: row.lastInitial,
      photoUrl: row.photoUrl,
      isMe: row.isMe,
      auraText: formatAura(row.aura),
      aria: rowAria({ rank: row.rank, name, aura: row.aura, shared: row.shared }),
      ref: row.ref ?? null,
    }
  })
}

/** D-14b: "y 15 más con 2 de Aura", solo si el servidor mandó `cut`. */
export function olimpoCutLine(board: OlimpoBoardData): string | null {
  return board.cut ? moreTied(board.cut.more, board.cut.aura) : null
}

// ── Fila propia (D-15) ──────────────────────────────────────────────────────

export interface OlimpoMeView {
  kind: OlimpoMeKind
  /** "34.º" con puesto, "—" sin Aura, `null` mirando otra sede. */
  rankText: string | null
  /** "Vos". */
  name: string
  /** "con 1 más" o "sin Aura todavía"; `null` si no hay nada que agregar. */
  detail: string | null
  /** Sketch 051: "A 1 de Aura del puesto de arriba" (solo con puesto y si el servidor manda `above`). */
  gapText: string | null
  /** El número ya formateado; `null` si no hay Aura que mostrar. */
  auraText: string | null
  /** Solo mirando otra sede: "Tu Aura suma en Mario Bravo.". */
  branchText: string | null
  aria: string
  /** Clave opaca del desglose propio; solo con puesto y si el servidor la mandó. */
  ref: string | null
}

/** `null` si quien mira es del equipo: la fila no existe. */
export function olimpoMeView(
  me: OlimpoMe | null,
  kind: OlimpoPeriodKind,
  period: OlimpoPeriodKey,
): OlimpoMeView | null {
  if (!me) return null
  if (me.kind === 'otra_sede') {
    const branchText = meOtherBranch(me.branchName ?? '')
    return {
      kind: me.kind,
      rankText: null,
      name: AGORA_COPY.me,
      detail: null,
      gapText: null,
      auraText: null,
      branchText,
      aria: branchText,
      ref: null,
    }
  }
  if (me.kind === 'puesto' && me.rank !== null) {
    return {
      kind: me.kind,
      rankText: rankLabel(me.rank),
      name: AGORA_COPY.me,
      detail: me.tiedWith > 0 ? meTied(me.tiedWith) : null,
      gapText: me.above ? meGap(me.above.aura - me.aura) : null,
      auraText: formatAura(me.aura),
      branchText: null,
      aria: meAria({ rank: me.rank, aura: me.aura, tiedWith: me.tiedWith }),
      ref: me.ref ?? null,
    }
  }
  return {
    kind: 'sin_aura',
    rankText: '—',
    name: AGORA_COPY.me,
    detail: meNoAura(kind, period),
    gapText: null,
    auraText: null,
    branchText: null,
    aria: meNoRankAria(kind),
    ref: null,
  }
}

// ── Desglose de una fila (2026-12-08) ───────────────────────────────────────

/** De quién es el desglose que se abre: lo que la hoja necesita para su encabezado y para pedirlo. */
export interface OlimpoBreakdownTarget {
  ref: string
  /** "El Aura de Martina G." o "Tu Aura". */
  title: string
  firstName: string
  lastInitial: string | null
  photoUrl: string | null
}

/** El destino de una fila de la lista o del podio; `null` si no se puede tocar. */
export function breakdownTargetOfRow(
  row: Pick<OlimpoRowView, 'ref' | 'name' | 'firstName' | 'lastInitial' | 'photoUrl' | 'isMe'>,
): OlimpoBreakdownTarget | null {
  if (!row.ref) return null
  return {
    ref: row.ref,
    title: row.isMe ? AGORA_COPY.breakdownMineTitle : breakdownTitle(row.name),
    firstName: row.firstName,
    lastInitial: row.lastInitial,
    photoUrl: row.photoUrl,
  }
}

/** El destino de la fila propia de abajo (quien mira no está entre los que se muestran). */
export function breakdownTargetOfMe(
  me: Pick<OlimpoMeView, 'ref'> | null,
  photo: { url: string | null; firstName: string; lastInitial: string | null },
): OlimpoBreakdownTarget | null {
  if (!me?.ref) return null
  return {
    ref: me.ref,
    title: AGORA_COPY.breakdownMineTitle,
    firstName: photo.firstName,
    lastInitial: photo.lastInitial,
    photoUrl: photo.url,
  }
}

/** Nombre accesible del botón que abre el desglose de una fila. */
export function breakdownButtonAria(row: Pick<OlimpoRowView, 'name' | 'isMe'>): string {
  return row.isMe ? AGORA_COPY.breakdownMineAria : breakdownOpenAria(row.name)
}

export interface OlimpoBreakdownLineView {
  key: string
  label: string
  /** "+20" o "−5". */
  amountText: string
  negative: boolean
  aria: string
}

export interface OlimpoBreakdownView {
  lines: OlimpoBreakdownLineView[]
  /** El total ya formateado, sin signo ("46"). */
  totalText: string
}

/** Los renglones tal como llegan, en su orden: acá no se suma, no se ordena ni se agrupa. */
export function olimpoBreakdownView(data: OlimpoBreakdown): OlimpoBreakdownView {
  return {
    lines: data.lines.map((line) => ({
      key: line.key,
      label: line.label,
      amountText: breakdownAmount(line.aura),
      negative: line.aura < 0,
      aria: breakdownLineAria(line.label, line.aura),
    })),
    totalText: formatAura(data.total),
  }
}

/**
 * La fila propia fija de abajo solo hace falta si quien mira NO está ya en la lista (UAT 2026-12-02: con el
 * alumno primero y solo, se veía dos veces). Si está en la lista, su fila ya va resaltada ahí (D-15).
 */
export function showOwnRow(
  me: OlimpoMeView | null,
  rows: readonly Pick<OlimpoRowView, 'isMe'>[],
): boolean {
  return me !== null && !rows.some((r) => r.isMe)
}

// ── Controles ───────────────────────────────────────────────────────────────

/** D-10: el control de tablas decide su modo solo por la cantidad. */
export function olimpoTablesMode(count: number): 'none' | 'pair' | 'scroll' {
  if (count <= 1) return 'none'
  return count === 2 ? 'pair' : 'scroll'
}

/**
 * Teclado de un grupo de botones con un solo punto de tabulación: devuelve el índice al que se mueve el foco,
 * o `null` si la tecla no es de navegación.
 */
export function rovingIndex(current: number, count: number, key: string): number | null {
  if (count <= 0) return null
  if (key === 'ArrowRight') return (current + 1) % count
  if (key === 'ArrowLeft') return (current - 1 + count) % count
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  return null
}

/** Clave del caché del store: dos tablas con la misma sede y el mismo período no comparten entrada. */
export function olimpoComboKey(sel: OlimpoSelection): string {
  return `${sel.table}|${sel.scope}|${sel.period}`
}

/** La clave de la lista CERRADA (período pasado) de la tabla y la sede elegidas: la de la pieza quieta. */
export function olimpoClosedKey(sel: OlimpoSelection): string {
  return olimpoComboKey({ ...sel, period: 'pasada' })
}

/** Qué dibuja el contenedor de la lista según lo que hay guardado para la combinación elegida. */
export function olimpoBoardState(
  entry: OlimpoBoardEntry | null | undefined,
): 'loading' | 'error' | 'empty' | 'board' {
  if (!entry || entry.status === 'loading') return 'loading'
  if (entry.status === 'error' || !entry.data) return 'error'
  return entry.data.rows.length === 0 ? 'empty' : 'board'
}

/** Filas de esqueleto al cambiar de tabla, sede o período: tantas como tenía la lista anterior, mínimo 3. */
export function skeletonRowCount(previousRows: number): number {
  return Math.max(3, previousRows)
}

// ── Tooltip de la regla ─────────────────────────────────────────────────────

/** La frase propia de la tabla (llega de la API) y las tres comunes; la última depende del período. */
export function ruleSentences(rule: string, kind: OlimpoPeriodKind): string[] {
  return [rule, AGORA_COPY.ruleTie, AGORA_COPY.ruleCut, periodRuleReset(kind)]
}

// ── Carteles y lista vacía (plan 18) ────────────────────────────────────────

export type OlimpoGateAction = 'perfil' | 'planes'

export interface OlimpoGateView {
  title: string
  body: string
  /** Texto del botón, o `null` si el cartel no lo tiene. */
  cta: string | null
  action: OlimpoGateAction | null
}

/** Cartel de quien no puede ver el Olimpo, según el motivo que manda el servidor. `null` con `ok`. */
export function olimpoGateView(reason: OlimpoAccessReason): OlimpoGateView | null {
  if (reason === 'oculto') {
    return {
      title: OLIMPO_GATE_COPY.ocultoTitle,
      body: OLIMPO_GATE_COPY.ocultoBody,
      cta: OLIMPO_GATE_COPY.ocultoCta,
      action: 'perfil',
    }
  }
  if (reason === 'menor') {
    return {
      title: OLIMPO_GATE_COPY.menorTitle,
      body: OLIMPO_GATE_COPY.menorBody,
      cta: null,
      action: null,
    }
  }
  if (reason === 'sin_plan') {
    return {
      title: OLIMPO_GATE_COPY.sinPlanTitle,
      body: OLIMPO_GATE_COPY.sinPlanBody,
      cta: PLAN_CARD_COPY.ctaView,
      action: 'planes',
    }
  }
  return null
}

/**
 * A dónde lleva el botón de un cartel (el del panel del Olimpo y el de la portada): el interruptor de la
 * comunidad está en el Perfil; sin plan, a los planes.
 */
export function olimpoGateRoute(
  action: OlimpoGateAction,
): { path: string; hash: string } | { name: string } {
  return action === 'perfil' ? { path: '/profile', hash: '#comunidad' } : { name: 'planes' }
}

export interface OlimpoEmptyView {
  title: string
  /** "Tu próxima clase te deja **1.º en Mario Bravo**." */
  body: OlimpoTextPart[]
}

/** Lista vacía de ahora (típico del lunes): el título del período y la invitación con el puesto que espera. */
export function olimpoEmptyView(kind: OlimpoPeriodKind, scopeName: string): OlimpoEmptyView {
  return { title: emptyPeriodTitle(kind), body: emptyInviteParts(scopeName) }
}

/** Anuncio para el lector de pantalla al llegar la lista: "Sumada · semana, Mario Bravo, esta semana". */
export function boardAnnounceText(input: {
  tableName: string
  scopeName: string
  kind: OlimpoPeriodKind
}): string {
  return boardAnnounce(input.tableName, input.scopeName, periodAnnounce(input.kind))
}

// ── Los dos selectores: qué × cuándo (sketch 051) ───────────────────────────

export interface OlimpoAxes {
  /** Las medidas en el orden en que el servidor las manda por primera vez (Sumada, Recibida). */
  measures: Array<{ key: OlimpoMeasure; name: string }>
  /** Los tamaños de período en el mismo orden (Semana, Mes). */
  kinds: Array<{ kind: OlimpoPeriodKind; name: string }>
  tables: readonly OlimpoTable[]
}

/**
 * Las tablas como una grilla de dos ejes. Devuelve `null` si no hay grilla completa: falta `measure` o
 * `measureName` en alguna tabla, un cruce se repite o falta uno. Con `null` el panel usa las pestañas de siempre.
 * Los nombres de las tablas no se escriben acá: llegan del servidor (`measureName`) y el orden también.
 */
export function olimpoAxes(tables: readonly OlimpoTable[]): OlimpoAxes | null {
  if (tables.length === 0) return null
  const measures: OlimpoAxes['measures'] = []
  const kinds: OlimpoAxes['kinds'] = []
  const seen = new Set<string>()
  for (const table of tables) {
    if (!table.measure || !table.measureName) return null
    const cross = `${table.measure}|${table.period}`
    if (seen.has(cross)) return null
    seen.add(cross)
    if (!measures.some((m) => m.key === table.measure)) {
      measures.push({ key: table.measure, name: table.measureName })
    }
    if (!kinds.some((k) => k.kind === table.period)) {
      kinds.push({ kind: table.period, name: periodShort(table.period) })
    }
  }
  if (measures.length * kinds.length !== tables.length) return null
  return { measures, kinds, tables }
}

/** La tabla de un cruce (qué, cuándo), o `null` si no existe. */
export function olimpoAxesTable(
  axes: OlimpoAxes,
  measure: OlimpoMeasure,
  kind: OlimpoPeriodKind,
): OlimpoTable | null {
  return axes.tables.find((t) => t.measure === measure && t.period === kind) ?? null
}

// ── El texto del tiempo y las fechas (sin navegar) ──────────────────────────

const MONTH_NAME_FMT = new Intl.DateTimeFormat('es-AR', { timeZone: 'UTC', month: 'long' })

function parseYmd(date: string): { y: number; m: number; d: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(date)
  if (!match) return null
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) }
}

/** "diciembre" a partir del primer día del mes que manda el servidor; `null` si la fecha no se entiende. */
export function monthNameFromStart(start: string | null | undefined): string | null {
  const parsed = start ? parseYmd(start) : null
  if (!parsed) return null
  return MONTH_NAME_FMT.format(Date.UTC(parsed.y, parsed.m - 1, parsed.d))
}

/** "23 al 29 de noviembre" o "30 de noviembre al 6 de diciembre". Las dos fechas las manda el servidor. */
function rangeLabel(start: string, end: string): string {
  const from = parseYmd(start)
  const to = parseYmd(end)
  if (!from || !to) return ''
  const fromMonth = monthNameFromStart(start) ?? ''
  const toMonth = monthNameFromStart(end) ?? ''
  if (from.y === to.y && from.m === to.m) return `${from.d} al ${to.d} de ${toMonth}`
  return `${from.d} de ${fromMonth} al ${to.d} de ${toMonth}`
}

export interface OlimpoWhenView {
  /** "Esta semana" o el nombre del mes ("Diciembre"). */
  label: string
  /** "cierra el domingo", "cierra el 31" o "recién empieza" con la lista vacía; `null` sin la fecha. */
  closes: string | null
}

/** El renglón chico sobre la bajada. El día del cierre se lee de `periods[esta].end`: no se calcula ninguna fecha. */
export function olimpoWhenView(
  kind: OlimpoPeriodKind,
  periods: readonly OlimpoPeriod[] | null | undefined,
  isEmpty: boolean,
): OlimpoWhenView {
  const current = periods?.find((p) => p.key === 'esta') ?? null
  const label = whenNow(kind, kind === 'month' ? monthNameFromStart(current?.start) : null)
  if (isEmpty) return { label, closes: AGORA_COPY.whenJustStarted }
  const endDay = current ? parseYmd(current.end)?.d : undefined
  return { label, closes: whenCloses(kind, endDay ?? null) }
}

// ── El podio (sketch 051, dirección D) ──────────────────────────────────────

/** Lugares del podio. */
export const PODIUM_SEATS = 3

export interface OlimpoPodiumGroup {
  rank: number
  rankLabel: string
  aura: number
  auraText: string
  /** Cuántas personas comparten el puesto, con las que quedaron fuera de la lista por el corte. */
  total: number
  /** Hasta tres caras: las primeras del puesto, como llegan. */
  faces: OlimpoRowView[]
  hasMe: boolean
}

export interface OlimpoPodiumItem {
  kind: 'seat' | 'group' | 'free'
  /** El puesto que dice el rótulo (en un lugar libre, el que le toca). */
  rank: number
  rankLabel: string
  /** Es del 1.º: más grande, con el laurel si son uno o dos. */
  first: boolean
  /** Tres o más en el 1.º: el medallón es más chico. */
  many: boolean
  /** Todos empatan en el 1.º y no hay otro puesto: una sola pieza que ocupa todo el podio. */
  all: boolean
  laurel: boolean
  avatarSize: 64 | 56 | 52 | 40
  /** Una cara por persona (un lugar), hasta tres en un grupo y ninguna en un lugar libre. */
  faces: OlimpoRowView[]
  name: string
  /** `null` en un lugar libre. */
  auraText: string | null
  isMe: boolean
  /** Lugar en la fila de pantalla (CSS `order`): con tres, 2.º a la izquierda, 1.º al medio, 3.º a la derecha. */
  slot: number
  aria: string
}

export interface OlimpoPodium {
  /** Los que ocupan un lugar entero cada uno, en el orden del servidor. */
  seats: OlimpoRowView[]
  /** El puesto que no entró entero, si lo hay: el podio termina ahí. */
  group: OlimpoPodiumGroup | null
  emptySeats: number
  /** Cuántas filas de `board.rows` ya están en el podio: la lista arranca en esa posición. */
  listFrom: number
  /** Lo que se dibuja, en el orden de lectura (los lectores de pantalla), cada uno con su lugar en pantalla. */
  items: OlimpoPodiumItem[]
}

const SCREEN_SLOT_OF_THREE = [1, 0, 2] as const

/**
 * La regla del podio, una sola para todos los estados. Hay tres lugares y se recorre cada puesto en el orden que
 * manda el servidor: si todos los de ese puesto entran en los lugares que quedan, van uno por uno; si no, ese
 * puesto va como grupo, el podio termina ahí y la lista arranca en ese puesto. No ordena ni calcula puestos: lee
 * `rank` y `cut`. Un corte solo se suma si es del Aura del último puesto (misma regla que la portada).
 */
export function olimpoPodium(board: OlimpoBoardData): OlimpoPodium {
  const views = olimpoRowViews(board)
  const rows = board.rows
  const seats: OlimpoRowView[] = []
  const seatRanks: number[] = []
  let group: OlimpoPodiumGroup | null = null
  let listFrom = 0

  const ranks = [...new Set(rows.map((r) => r.rank))].filter((r) => r <= PODIUM_SEATS)
  const last = rows[rows.length - 1]
  for (const rank of ranks) {
    const indexes = rows.flatMap((r, i) => (r.rank === rank ? [i] : []))
    const first = rows[indexes[0] ?? 0]
    if (!first) break
    const cutMore =
      last && last.rank === rank && board.cut && board.cut.aura === first.aura ? board.cut.more : 0
    const total = indexes.length + cutMore
    if (seats.length + total <= PODIUM_SEATS) {
      for (const i of indexes) {
        const view = views[i]
        if (view) {
          seats.push(view)
          seatRanks.push(rank)
        }
      }
      listFrom += indexes.length
      continue
    }
    const faces = indexes.flatMap((i) => (views[i] ? [views[i] as OlimpoRowView] : [])).slice(0, 3)
    group = {
      rank,
      rankLabel: rankLabel(rank),
      aura: first.aura,
      auraText: formatAura(first.aura),
      total,
      faces,
      hasMe: indexes.some((i) => rows[i]?.isMe === true),
    }
    break
  }

  const emptySeats = group || listFrom < rows.length ? 0 : Math.max(0, PODIUM_SEATS - seats.length)
  const firsts = seatRanks.filter((r) => r === 1).length
  const many = firsts > 2

  const items: OlimpoPodiumItem[] = seats.map((view, i) => {
    const rank = seatRanks[i] ?? 0
    const first = rank === 1
    return {
      kind: 'seat',
      rank,
      rankLabel: view.rankLabel,
      first,
      many: first && many,
      all: false,
      laurel: first && !many,
      avatarSize: first ? (many ? 56 : 64) : 52,
      faces: [view],
      name: view.name,
      auraText: view.auraText,
      isMe: view.isMe,
      slot: 0,
      aria: view.aria,
    }
  })
  if (group) {
    const all = seats.length === 0
    const lead = group.faces[0]
    const leadName = lead ? (lead.isMe ? AGORA_COPY.me : lead.firstName) : ''
    const name = all
      ? podiumAllShare(group.total, group.rank)
      : podiumGroup(leadName, group.total - 1)
    items.push({
      kind: 'group',
      rank: group.rank,
      rankLabel: group.rankLabel,
      first: group.rank === 1,
      many: false,
      all,
      laurel: false,
      avatarSize: 40,
      faces: group.faces,
      name,
      auraText: group.auraText,
      isMe: false,
      slot: 0,
      aria: coverPlaceAria({ rank: group.rank, name, aura: group.aura, group: true }),
    })
  }
  for (let i = 0; i < emptySeats; i++) {
    const rank = seats.length + i + 1
    items.push({
      kind: 'free',
      rank,
      rankLabel: rankLabel(rank),
      first: false,
      many: false,
      all: false,
      laurel: false,
      avatarSize: 52,
      faces: [],
      name: AGORA_COPY.podiumFree,
      auraText: null,
      isMe: false,
      slot: 0,
      aria: '',
    })
  }
  items.forEach((item, i) => {
    item.slot = items.length === PODIUM_SEATS ? (SCREEN_SLOT_OF_THREE[i] ?? i) : i
  })

  return { seats, group, emptySeats, listFrom, items }
}

export interface OlimpoNotes {
  /** "Vas primero. Le llevás 3 de Aura a quien te sigue." */
  first: OlimpoTextPart[] | null
  /** "Hay lugar en el podio. ..." */
  room: OlimpoTextPart[] | null
}

/**
 * Las frases sueltas de debajo del podio. `first`: quien mira va primero y sin empate (se lleva la diferencia con
 * la primera fila de otro puesto). `room`: el podio tiene lugares libres y se sabe qué mide la tabla.
 */
export function olimpoNotes(
  board: OlimpoBoardData,
  podium: OlimpoPodium,
  measure: OlimpoMeasure | undefined,
): OlimpoNotes {
  const top = board.rows[0]
  let first: OlimpoTextPart[] | null = null
  if (top && top.isMe && !top.shared) {
    const next = board.rows.find((r) => r.rank > top.rank)
    first = podiumMeFirst(next ? top.aura - next.aura : null)
  }
  const room = podium.emptySeats > 0 && measure ? podiumRoom(measure) : null
  return { first, room }
}

// ── La pieza quieta: "Así terminó la semana pasada" ─────────────────────────

export interface OlimpoClosedView {
  title: string
  /** "23 al 29 de noviembre · Mario Bravo". */
  dates: string
  /** Los tres primeros de la lista cerrada, como llegan. */
  top: OlimpoRowView[]
  /** Tu resultado; `null` si quien mira es del equipo o la lista es de otra sede. */
  me: OlimpoTextPart[] | null
  /** Llegó por el aviso del lunes: tu puesto va en grande. */
  hero: boolean
}

/** La lista de la semana (o el mes) pasada hecha pieza quieta. No es un control: sin botones ni enlaces. */
export function olimpoClosedView(
  kind: OlimpoPeriodKind,
  periods: readonly OlimpoPeriod[] | null | undefined,
  scopeName: string,
  board: OlimpoBoardData,
  fromNotice: boolean,
): OlimpoClosedView {
  const closed = periods?.find((p) => p.key === 'pasada') ?? null
  const dates = closed ? rangeLabel(closed.start, closed.end) : ''
  const title = closedTitle(kind, kind === 'month' ? monthNameFromStart(closed?.start) : null)
  const top = olimpoRowViews(board).slice(0, 3)

  const me = board.me
  let meParts: OlimpoTextPart[] | null = null
  if (me && me.kind === 'puesto' && me.rank !== null) {
    meParts = fromNotice ? closedMeNotice(me.rank, me.aura) : closedMe(me.rank, me.aura)
  } else if (me && me.kind === 'sin_aura') {
    meParts = [{ text: closedMeNone(kind), kind: 'plain' }]
  }

  return { title, dates: closedDates(dates, scopeName), top, me: meParts, hero: fromNotice }
}

/**
 * Cuándo existe la pieza quieta, una sola regla: la lista cerrada tiene al menos una persona y además se llegó por
 * el aviso o la lista de ahora está vacía. `null` = todavía no llegó esa lista.
 */
export function showClosedPiece(input: {
  closedFirst: boolean
  currentRows: number | null
  closedRows: number | null
}): boolean {
  if (input.closedRows === null || input.closedRows <= 0) return false
  return input.closedFirst || input.currentRows === 0
}
