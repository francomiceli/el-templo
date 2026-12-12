import { achievementNoticeOf } from './achievement-notice'
import type { AchievementNotice } from './achievement-notice'
import { DEMO_STUDENTS } from './demo-hazanas'
import { demoPeriodPiece } from './demo-piece'
import type { PieceRelief } from './piece-card-layout'
import type { PeriodItem, PeriodKind } from './period-notice'
import type { SharePeriodResponse } from './period-api'
import type { PieceKey } from './types'

// Fase 227 (plan 19; D-19): datos de EJEMPLO para ver la tanda de avisos y la tarjeta «Tu resumen» de
// Ágora sin servidor, solo en desarrollo. DATOS DE MENTIRA: ningún alumno real, ningún id de
// usuario, ningún pedido al servidor. Los números salen de Sofía (la alumna de ejemplo de las
// hazañas) y de la semana y el mes típicos de la pieza de ejemplo. Solo los alcanza la ruta
// `resumen-demo`, que `router/routes.ts` registra únicamente con `import.meta.env.DEV`. Archivo
// puro: no toca la red, el DOM ni los stores.

/** DE MENTIRA: lo que muestra la pantalla de prueba: la tanda de avisos o la tarjeta de Ágora. */
export const DEMO_RESUMEN_VISTAS = ['tanda', 'tarjeta'] as const
export type DemoResumenVista = (typeof DEMO_RESUMEN_VISTAS)[number]

/** Cuántos avisos tiene la tanda de ejemplo. */
export const DEMO_AVISOS = [1, 3, 5] as const
export type DemoAvisos = (typeof DEMO_AVISOS)[number]

/** Los casos de la tarjeta: con semana y mes, solo mes, con la semana ya compartida o sin nada. */
export const DEMO_CASOS = ['ambas', 'mes', 'compartida', 'nada'] as const
export type DemoCaso = (typeof DEMO_CASOS)[number]

export const DEMO_RELIEVES = [
  'anillas',
  'barra',
  'atleta',
] as const satisfies readonly PieceRelief[]

/** Los anchos del marco que se pueden pedir con `ancho` (px). */
export const DEMO_ANCHOS = [320, 360, 390, 430] as const
export type DemoAncho = (typeof DEMO_ANCHOS)[number]

export interface ResumenDemoQuery {
  vista: DemoResumenVista
  avisos: DemoAvisos
  /** El aviso en que abre la tanda (0 es el primero). */
  en: number
  /** Los avisos que ya se compartieron, sin repetir y de menor a mayor. */
  compartido: number[]
  /** Mostrar la pista de deslizar. */
  pista: boolean
  caso: DemoCaso
  relieve: PieceRelief
  /** La pestaña con que abre la tarjeta; null deja la que elige la regla real. */
  pestana: PeriodKind | null
  /** El ancho real del marco del teléfono, en px. */
  ancho: DemoAncho
}

/** El primer valor de un parámetro, solo si es texto. */
function firstText(query: Record<string, unknown>, name: string): string | null {
  const raw = query[name]
  const first: unknown = Array.isArray(raw) ? (raw[0] as unknown) : raw
  return typeof first === 'string' ? first : null
}

function oneOf<T extends string>(value: string | null, allowed: readonly T[], fallback: T): T {
  return allowed.find((candidate) => candidate === value) ?? fallback
}

function avisosOf(value: string | null): DemoAvisos {
  return DEMO_AVISOS.find((candidate) => String(candidate) === value) ?? 3
}

function indexOf(value: string | null, count: number): number {
  if (value === null || !/^\d{1,3}$/.test(value)) return 0
  const index = Number(value)
  return index < count ? index : 0
}

function sharedOf(value: string | null, count: number): number[] {
  if (value === null) return []
  const indexes = value
    .split(',')
    .filter((part) => /^\d{1,3}$/.test(part))
    .map(Number)
    .filter((index) => index < count)
  return [...new Set(indexes)].sort((a, b) => a - b)
}

function anchoOf(value: string | null): DemoAncho {
  return DEMO_ANCHOS.find((candidate) => String(candidate) === value) ?? 390
}

/**
 * DE MENTIRA: lee la URL de la pantalla de prueba. Un valor ausente o fuera de la lista cae al de
 * por defecto, cada uno por su cuenta; un parámetro repetido toma el primero. `en` y `compartido`
 * se validan contra la cantidad de avisos pedida.
 */
export function parseResumenDemoQuery(query: Record<string, unknown>): ResumenDemoQuery {
  const avisos = avisosOf(firstText(query, 'avisos'))
  const pestana = firstText(query, 'pestana')
  return {
    vista: oneOf(firstText(query, 'vista'), DEMO_RESUMEN_VISTAS, 'tanda'),
    avisos,
    en: indexOf(firstText(query, 'en'), avisos),
    compartido: sharedOf(firstText(query, 'compartido'), avisos),
    pista: firstText(query, 'pista') === '1',
    caso: oneOf(firstText(query, 'caso'), DEMO_CASOS, 'ambas'),
    relieve: oneOf(firstText(query, 'relieve'), DEMO_RELIEVES, 'anillas'),
    pestana: pestana === 'week' || pestana === 'month' ? pestana : null,
    ancho: anchoOf(firstText(query, 'ancho')),
  }
}

/** DE MENTIRA: el Aura por compartir que informa el servidor de ejemplo. */
export const DEMO_AURA_PER_SHARE = 2
const DEMO_TODAY = '2026-12-14'

function weekItem(shared: boolean): PeriodItem {
  const piece = demoPeriodPiece('week', { ejercicios: 4, cifras: false, sesiones: 4 })
  return {
    ref: 20261207,
    start: '2026-12-07',
    end: '2026-12-13',
    sessions: 4,
    exercises: piece.content.exercises,
    shared,
  }
}

function monthItem(withExercises: boolean): PeriodItem {
  const piece = demoPeriodPiece('month', {
    ejercicios: withExercises ? 4 : 0,
    cifras: false,
    sesiones: 14,
  })
  return {
    ref: 202611,
    start: '2026-11-01',
    end: '2026-11-30',
    sessions: 14,
    exercises: piece.content.exercises,
    shared: false,
  }
}

/** DE MENTIRA: la respuesta de `GET /members/share/period` para el caso pedido. */
export function demoPeriodResponse(caso: DemoCaso): SharePeriodResponse {
  const base = { eligible: true, today: DEMO_TODAY, auraPerShare: DEMO_AURA_PER_SHARE } as const
  switch (caso) {
    case 'mes':
      return { ...base, week: null, month: monthItem(false) }
    case 'compartida':
      return { ...base, week: weekItem(true), month: monthItem(true) }
    case 'nada':
      return { ...base, week: null, month: null }
    default:
      return { ...base, week: weekItem(false), month: monthItem(true) }
  }
}

/** Un aviso de la tanda de ejemplo, todavía sin imagen: una hazaña con su aviso, o un período. */
export type DemoBatchEntry =
  | { type: 'achievement'; key: PieceKey; notice: AchievementNotice }
  | { type: 'period'; key: PieceKey; kind: PeriodKind; item: PeriodItem }

function achievementEntry(ref: number | null): DemoBatchEntry | null {
  if (ref === null) return null
  const notice = achievementNoticeOf(ref, DEMO_STUDENTS.todo.data)
  return notice === null ? null : { type: 'achievement', key: { kind: 'achievement', ref }, notice }
}

/**
 * DE MENTIRA: los avisos de la tanda, en el orden real (hazañas, mes, semana). Con 1: solo la
 * semana. Con 3: el podio de la semana, el mes y la semana. Con 5: el podio, las 100 sesiones, la
 * antigüedad, el mes y la semana.
 */
export function demoBatchPieces(avisos: DemoAvisos): DemoBatchEntry[] {
  const { medals } = DEMO_STUDENTS.todo.data
  const week = weekItem(false)
  const month = monthItem(true)
  const entries: (DemoBatchEntry | null)[] = []
  if (avisos >= 3) entries.push(achievementEntry(medals.podium.recent[0]?.ref ?? null))
  if (avisos >= 5) {
    entries.push(achievementEntry(medals.sessions.shareRef))
    entries.push(achievementEntry(medals.tenure.shareRef))
  }
  if (avisos >= 3) {
    entries.push({
      type: 'period',
      key: { kind: 'month', ref: month.ref },
      kind: 'month',
      item: month,
    })
  }
  entries.push({ type: 'period', key: { kind: 'week', ref: week.ref }, kind: 'week', item: week })
  return entries.filter((entry): entry is DemoBatchEntry => entry !== null)
}
