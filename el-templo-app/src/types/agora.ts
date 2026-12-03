import type { MemberEncuentro } from 'src/types/encuentros'

/**
 * Espejo de las respuestas de Ágora de la API (fase 221): `GET /api/members/encuentros/upcoming`, `/past`,
 * `/unseen-count` y `GET /api/members/aura/olimpo`. Los nombres de campo son los del servidor.
 */

// ── Encuentros ──────────────────────────────────────────────────────────────

export interface UpcomingEncuentroItem {
  encuentro: MemberEncuentro
  /** Nuevo para quien mira (misma regla que `unseenCount`). */
  isNew: boolean
}

export interface UpcomingEncuentrosResponse {
  items: UpcomingEncuentroItem[]
  unseenCount: number
}

/** Qué cuenta `count` de un pasado: los anotados o los que fueron (asistencia tomada). */
export type PastCountKind = 'anotados' | 'fueron'

export interface PastEncuentro {
  id: number
  title: string
  /** "YYYY-MM-DD" en la zona de la sede. */
  date: string
  cover: MemberEncuentro['cover']
  count: number
  countKind: PastCountKind
}

export interface PastEncuentrosResponse {
  items: PastEncuentro[]
}

export interface UnseenCountResponse {
  count: number
}

// ── Olimpo ──────────────────────────────────────────────────────────────────

/** De qué tamaño es el período de una tabla (D-29). */
export type OlimpoPeriodKind = 'week' | 'month'
/** Período elegido: el actual o el anterior. */
export type OlimpoPeriodKey = 'esta' | 'pasada'

/** Fechas "YYYY-MM-DD", ambas incluidas (lunes y domingo, o día 1 y último día del mes). */
export interface OlimpoPeriod {
  key: OlimpoPeriodKey
  start: string
  end: string
}

export type OlimpoAccessReason = 'ok' | 'sin_plan' | 'menor' | 'oculto'

export interface OlimpoAccess {
  canSee: boolean
  reason: OlimpoAccessReason
}

/** Qué mide una tabla (sketch 051): todo el Aura sumada o solo la recibida (regalos). */
export type OlimpoMeasure = 'sumada' | 'recibida'

export interface OlimpoTable {
  key: string
  /**
   * Los dos ejes de la tabla (qué × cuándo): `measure` + `period`. Opcionales: con un servidor que no los manda
   * (app nueva, API vieja) el panel vuelve a las pestañas de siempre.
   */
  measure?: OlimpoMeasure
  /** La palabra del selector ("Sumada", "Recibida"). */
  measureName?: string
  name: string
  blurb: string
  rule: string
  period: OlimpoPeriodKind
}

/** `key` es "todas" o el id de la sede en texto. */
export interface OlimpoScope {
  key: string
  name: string
  mine: boolean
}

export interface OlimpoRow {
  rank: number
  /** Alguien más tiene su misma Aura (se vea o no en la lista). */
  shared: boolean
  /** Mismo puesto que la fila de arriba. */
  repeat: boolean
  firstName: string
  lastInitial: string | null
  photoUrl: string | null
  aura: number
  isMe: boolean
}

export type OlimpoMeKind = 'puesto' | 'sin_aura' | 'otra_sede'

export interface OlimpoMe {
  kind: OlimpoMeKind
  /** Solo con `puesto`. */
  rank: number | null
  aura: number
  tiedWith: number
  /**
   * El puesto distinto inmediatamente superior (solo su puesto y su Aura, nunca quién es). `null` si va primero
   * o no tiene puesto. Es lo que permite decir "estás a 2 de Aura" aunque ese puesto no esté entre los 10.
   */
  above: { rank: number; aura: number } | null
  /** Solo con `otra_sede`: la sede donde suma. */
  branchName: string | null
}

export interface OlimpoCut {
  more: number
  aura: number
}

export interface OlimpoBoardData {
  rows: OlimpoRow[]
  cut: OlimpoCut | null
  /** `null` = quien mira es del equipo. */
  me: OlimpoMe | null
}

export interface OlimpoSelection {
  table: string
  scope: string
  period: OlimpoPeriodKey
}

export interface OlimpoResponse {
  access: OlimpoAccess
  tables: OlimpoTable[]
  scopes: OlimpoScope[]
  /** Los períodos de la tabla elegida, en el orden esta, pasada. */
  periods: OlimpoPeriod[]
  selected: OlimpoSelection | null
  board: OlimpoBoardData | null
}

/**
 * Un trozo de texto con énfasis: `strong` va en negrita y `aura` es un número de Aura (lleva la chispa). Los
 * textos con partes fuertes (podio, pieza quieta, tu fila) los arman las funciones de `agora-copy.ts`.
 */
export interface OlimpoTextPart {
  text: string
  kind: 'plain' | 'strong' | 'aura'
}

/** Una combinación (tabla, sede, período) ya pedida: lo que guarda el store y lee el panel. */
export interface OlimpoBoardEntry {
  status: 'loading' | 'ok' | 'error'
  data: OlimpoBoardData | null
}
