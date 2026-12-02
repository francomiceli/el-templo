import {
  AGORA_COPY,
  OLIMPO_GATE_COPY,
  boardAnnounce,
  emptyLastPeriod,
  emptyPeriodTitle,
  meAria,
  meNoAura,
  meNoRankAria,
  meOtherBranch,
  meTied,
  moreTied,
  periodAnnounce,
  periodGroupAria,
  periodNextAria,
  periodPrevAria,
  periodRuleReset,
  periodTitle,
  rankLabel,
  rowAria,
  seeLastPeriod,
} from 'src/constants/agora-copy'
import { PLAN_CARD_COPY } from 'src/constants/oraculo-copy'
import { weekRangeLabel } from 'src/modules/training/utils/weekLabels'
import type {
  OlimpoBoardData,
  OlimpoAccessReason,
  OlimpoBoardEntry,
  OlimpoMe,
  OlimpoMeKind,
  OlimpoPeriod,
  OlimpoPeriodKey,
  OlimpoPeriodKind,
  OlimpoSelection,
} from 'src/types/agora'
import { formatAura } from 'src/utils/aura-format'
import { attendeeName } from 'src/utils/attendees-view'

/**
 * Modelo de vista del Olimpo (fase 221, plan 14). Funciones puras: sin Vue, sin stores.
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
  /** El número ya formateado; `null` si no hay Aura que mostrar. */
  auraText: string | null
  /** Solo mirando otra sede: "Tu Aura suma en Mario Bravo.". */
  branchText: string | null
  aria: string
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
      auraText: null,
      branchText,
      aria: branchText,
    }
  }
  if (me.kind === 'puesto' && me.rank !== null) {
    return {
      kind: me.kind,
      rankText: rankLabel(me.rank),
      name: AGORA_COPY.me,
      detail: me.tiedWith > 0 ? meTied(me.tiedWith) : null,
      auraText: formatAura(me.aura),
      branchText: null,
      aria: meAria({ rank: me.rank, aura: me.aura, tiedWith: me.tiedWith }),
    }
  }
  return {
    kind: 'sin_aura',
    rankText: '—',
    name: AGORA_COPY.me,
    detail: meNoAura(kind, period),
    auraText: null,
    branchText: null,
    aria: meNoRankAria(kind),
  }
}

/**
 * La fila propia fija de abajo solo hace falta si quien mira NO está ya en la lista (UAT 2026-12-02: con el
 * alumno primero y solo, se veía dos veces). Si está en la lista, su fila ya va resaltada ahí (D-15).
 */
export function showOwnRow(me: OlimpoMeView | null, rows: readonly Pick<OlimpoRowView, 'isMe'>[]): boolean {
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

// ── Barra del período (D-16, D-29) ──────────────────────────────────────────

export interface OlimpoPeriodBarView {
  /** "Esta semana", "Semana pasada", "Este mes", "Mes pasado". */
  title: string
  /** "30 de noviembre al 6 de diciembre" o "diciembre de 2026"; vacío si todavía no llegaron las fechas. */
  dates: string
  /** Período al que lleva la flecha izquierda, o `null` si no tiene destino. */
  prev: OlimpoPeriodKey | null
  /** Período al que lleva la flecha derecha, o `null` si no tiene destino. */
  next: OlimpoPeriodKey | null
  groupAria: string
  prevAria: string
  nextAria: string
}

const MONTH_YEAR_FMT = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'UTC',
  month: 'long',
  year: 'numeric',
})

/** "diciembre de 2026" a partir del primer día del mes que manda el servidor ("YYYY-MM-DD"). */
function monthLabel(start: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(start)
  if (!match) return ''
  return MONTH_YEAR_FMT.format(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
}

/** Las fechas las escribe la app pero las manda el servidor: acá no se calcula ninguna. */
export function periodBarView(
  kind: OlimpoPeriodKind,
  periods: readonly OlimpoPeriod[] | null | undefined,
  selected: OlimpoPeriodKey,
): OlimpoPeriodBarView {
  const current = periods?.find((p) => p.key === selected)
  let dates = ''
  if (current) dates = kind === 'month' ? monthLabel(current.start) : weekRangeLabel(current.start)
  return {
    title: periodTitle(kind, selected),
    dates,
    prev: selected === 'esta' ? 'pasada' : null,
    next: selected === 'pasada' ? 'esta' : null,
    groupAria: periodGroupAria(kind),
    prevAria: periodPrevAria(kind),
    nextAria: periodNextAria(kind),
  }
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
  /** `null` en el período pasado: solo va la frase. */
  title: string | null
  body: string
  /** Hay enlace para ir al período pasado (solo desde el período en curso). */
  link: boolean
  linkText: string | null
}

/** Lista vacía (típico del lunes): con enlace al período pasado si es el que está en curso. */
export function olimpoEmptyView(kind: OlimpoPeriodKind, period: OlimpoPeriodKey): OlimpoEmptyView {
  if (period === 'esta') {
    return {
      title: emptyPeriodTitle(kind),
      body: AGORA_COPY.emptyBody,
      link: true,
      linkText: seeLastPeriod(kind),
    }
  }
  return { title: null, body: emptyLastPeriod(kind), link: false, linkText: null }
}

/** Anuncio para el lector de pantalla al llegar la lista: "Aura de la semana, Mario Bravo, esta semana". */
export function boardAnnounceText(input: {
  tableName: string
  scopeName: string
  kind: OlimpoPeriodKind
  period: OlimpoPeriodKey
}): string {
  return boardAnnounce(input.tableName, input.scopeName, periodAnnounce(input.kind, input.period))
}
