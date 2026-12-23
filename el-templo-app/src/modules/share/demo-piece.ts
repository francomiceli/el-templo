import { buildInvitePiece } from './build-invite-piece'
import { demoAchievementPiece } from './demo-hazanas'
import { isDemoCodeMode } from './demo-shared'
import type { DemoCodeMode } from './demo-shared'
import type { PendingPiece } from './piece-spec'
import type { ExerciseLine } from './year-types'

// Fase 223 (plan 13), 225.1 (plan 09) y 226 (plan 16): piezas de EJEMPLO, solo para desarrollo. Sirven
// para ver la pieza de semana, la de mes y la de invitación antes de que existan para el alumno (fase
// 227) y las cuatro piezas de hazaña (sesiones, antigüedad, especiales y podio) de la fase 226.
// Nada de lo que hay acá es de un alumno: los datos son DE MENTIRA (los números son los ejemplos de
// D-15). Solo las alcanza la ruta `compartir-demo`, que `router/routes.ts` registra únicamente con
// `import.meta.env.DEV`. Este archivo no toca el DOM ni la red: lee la URL ya parseada y arma datos.

/** DE MENTIRA: las piezas que se pueden pedir por la URL. */
export const DEMO_PIECE_IDS = [
  'semana',
  'mes',
  'invitacion',
  'hazana-sesiones',
  'hazana-antiguedad',
  'hazana-especiales',
  'hazana-podio',
] as const
export type DemoPieceId = (typeof DEMO_PIECE_IDS)[number]

/** DE MENTIRA: los fondos que se pueden pedir: los tres relieves y cuatro fotos de prueba. */
export const DEMO_BACKGROUND_IDS = [
  'anillas',
  'barra',
  'templo',
  'foto-clara',
  'foto-oscura',
  'foto-color',
  'foto-bn',
] as const
export type DemoBackgroundId = (typeof DEMO_BACKGROUND_IDS)[number]

/** DE MENTIRA: `indice` (enlaces), `pieza` (la imagen sola) o `app` (la pantalla Compartir real). */
export type DemoVista = 'indice' | 'pieza' | 'app'

const DEMO_VISTAS: readonly DemoVista[] = ['indice', 'pieza', 'app']

/** DE MENTIRA: todo lo que la pantalla de prueba lee de la URL. */
export interface DemoPieceQuery {
  vista: DemoVista
  pieza: DemoPieceId
  ejercicios: 0 | 1 | 2 | 3 | 4
  cifras: boolean
  sesiones: number | null
  /** Días con sesión para la tira: 1 = lunes … 7 = domingo (en el mes, 1 a 31). Vacío = sin `days`. */
  dias: number[]
  /** Familias pedidas por nombre (`familias=vertical,squats,rows`); si hay, mandan sobre `ejercicios`. */
  familias: DemoFamily[] | null
  codigo: DemoCodeMode
  fondo: DemoBackgroundId
}

/** DE MENTIRA: lo que `parseDemoQuery` devuelve cuando la URL no dice nada. */
const DEFAULT_QUERY: DemoPieceQuery = {
  vista: 'indice',
  pieza: 'semana',
  ejercicios: 4,
  cifras: false,
  sesiones: null,
  dias: [],
  familias: null,
  codigo: 'normal',
  fondo: 'anillas',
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

function exercisesCount(value: string | null): DemoPieceQuery['ejercicios'] {
  switch (value) {
    case '0':
      return 0
    case '1':
      return 1
    case '2':
      return 2
    case '3':
      return 3
    case '4':
      return 4
    default:
      return DEFAULT_QUERY.ejercicios
  }
}

function sessionsCount(value: string | null): number | null {
  if (value === null || !/^\d{1,3}$/.test(value)) return null
  return Number(value)
}

/** `dias=1,2,4,5`: números de 1 a 31, sin repetir y en orden. Lo que no es número se ignora. */
function daysList(value: string | null): number[] {
  if (value === null) return []
  const days = value
    .split(',')
    .filter((part) => /^\d{1,2}$/.test(part.trim()))
    .map((part) => Number(part.trim()))
    .filter((day) => day >= 1 && day <= 31)
  return [...new Set(days)].sort((a, b) => a - b)
}

/** `familias=vertical,squats,rows,pushUps`: solo las familias que existen; vacío = null. */
function familiesList(value: string | null): DemoFamily[] | null {
  if (value === null) return null
  const known = Object.keys(FAMILY_UNIT)
  const families = value
    .split(',')
    .map((part) => part.trim())
    .filter((part): part is DemoFamily => known.includes(part))
  return families.length > 0 ? families : null
}

function codeMode(value: string | null): DemoCodeMode {
  if (value === '0') return 'sin'
  if (value === '1') return 'normal'
  return isDemoCodeMode(value) ? value : DEFAULT_QUERY.codigo
}

/**
 * DE MENTIRA: lee la URL de la pantalla de prueba. Cualquier valor ausente o inválido cae al valor
 * por defecto, cada uno por su cuenta. Un parámetro repetido toma el primero.
 */
export function parseDemoQuery(query: Record<string, unknown>): DemoPieceQuery {
  const cifras = firstText(query, 'cifras')
  return {
    vista: oneOf(firstText(query, 'vista'), DEMO_VISTAS, DEFAULT_QUERY.vista),
    pieza: oneOf(firstText(query, 'pieza'), DEMO_PIECE_IDS, DEFAULT_QUERY.pieza),
    ejercicios: exercisesCount(firstText(query, 'ejercicios')),
    cifras: cifras === '1' || cifras === '4',
    sesiones: sessionsCount(firstText(query, 'sesiones')),
    dias: daysList(firstText(query, 'dias')),
    familias: familiesList(firstText(query, 'familias')),
    codigo: codeMode(firstText(query, 'codigo')),
    fondo: oneOf(firstText(query, 'fondo'), DEMO_BACKGROUND_IDS, DEFAULT_QUERY.fondo),
  }
}

type DemoFamily = ExerciseLine['family']

/** Cuáles de las cuatro familias entran según la cantidad pedida (D-12 y D-13). */
const FAMILIES_BY_COUNT: Record<DemoPieceQuery['ejercicios'], readonly DemoFamily[]> = {
  4: ['pullUps', 'vertical', 'plank', 'squats'],
  3: ['pullUps', 'plank', 'squats'],
  2: ['pullUps', 'squats'],
  1: ['plank'],
  0: [],
}

const FAMILY_UNIT: Record<DemoFamily, ExerciseLine['unit']> = {
  pullUps: 'reps',
  vertical: 'minutes',
  plank: 'minutes',
  squats: 'reps',
  rows: 'reps',
  pushUps: 'reps',
  lunges: 'reps',
  frontLever: 'minutes',
}

/** DE MENTIRA: los pisos de la semana típica, del mes típico (D-15) y de los números de cuatro cifras. */
const AT_LEAST: Record<'week' | 'month' | 'wide', Record<DemoFamily, number>> = {
  week: {
    pullUps: 15,
    vertical: 1,
    plank: 1,
    squats: 75,
    rows: 20,
    pushUps: 30,
    lunges: 40,
    frontLever: 1,
  },
  month: {
    pullUps: 75,
    vertical: 2,
    plank: 3,
    squats: 300,
    rows: 80,
    pushUps: 120,
    lunges: 150,
    frontLever: 2,
  },
  wide: {
    pullUps: 1000,
    vertical: 120,
    plank: 120,
    squats: 1000,
    rows: 1000,
    pushUps: 1000,
    lunges: 1000,
    frontLever: 120,
  },
}

const DEMO_REFS = { week: 20261207, month: 202612 } as const
const DEMO_SESSIONS = { week: 4, month: 14 } as const
/** DE MENTIRA: la fecha de cada día pedido: del lunes del `ref` (semana) o desde el día 1 (mes). */
function demoDays(kind: 'week' | 'month', days: readonly number[]): string[] {
  return days.map((day) => {
    const date =
      kind === 'week' ? new Date(Date.UTC(2026, 11, 6 + day)) : new Date(Date.UTC(2026, 11, day))
    return date.toISOString().slice(0, 10)
  })
}

const DEMO_LEADS = {
  week: 'Mirá mi semana en El Templo.',
  month: 'Mirá mi mes en El Templo.',
} as const

/** DE MENTIRA: una semana o un mes de ejemplo, con la forma que tendrá el contrato real. */
export function demoPeriodPiece(
  kind: 'week' | 'month',
  options: {
    ejercicios: 0 | 1 | 2 | 3 | 4
    cifras: boolean
    sesiones: number | null
    dias?: readonly number[]
    familias?: readonly DemoFamily[] | null
  },
): PendingPiece {
  const floors = AT_LEAST[options.cifras ? 'wide' : kind]
  const families = options.familias ?? FAMILIES_BY_COUNT[options.ejercicios]
  const days = options.dias ?? []
  const exercises: ExerciseLine[] = families.map((family) => ({
    family,
    unit: FAMILY_UNIT[family],
    atLeast: floors[family],
  }))
  return {
    key: { kind, ref: DEMO_REFS[kind] },
    content: {
      // El título («MI SEMANA», «MI MES») lo pone la app según el tipo de pieza; acá va un
      // sobretítulo cualquiera porque el contrato lo exige.
      kicker: kind === 'week' ? 'MI SEMANA' : 'MI MES',
      hero: { value: String(options.sesiones ?? DEMO_SESSIONS[kind]), unit: 'sesiones' },
      exercises,
      ...(days.length > 0 ? { days: demoDays(kind, days) } : {}),
      messageLead: DEMO_LEADS[kind],
    },
    compact: false,
  }
}

/** DE MENTIRA: la invitación, armada con el armador REAL (3 sesiones gratis, a nombre de «Franco»). */
export function demoInvitationPiece(): PendingPiece {
  return buildInvitePiece('Franco', 3)
}

/** DE MENTIRA: la pieza que pide la URL. */
export function demoPending(query: DemoPieceQuery): PendingPiece {
  switch (query.pieza) {
    case 'invitacion':
      return demoInvitationPiece()
    case 'hazana-sesiones':
      return demoAchievementPiece('sesiones')
    case 'hazana-antiguedad':
      return demoAchievementPiece('antiguedad')
    case 'hazana-especiales':
      return demoAchievementPiece('especiales')
    case 'hazana-podio':
      return demoAchievementPiece('podio')
    default:
      break
  }
  return demoPeriodPiece(query.pieza === 'mes' ? 'month' : 'week', {
    ejercicios: query.ejercicios,
    cifras: query.cifras,
    sesiones: query.sesiones,
    dias: query.dias,
    familias: query.familias,
  })
}

/** DE MENTIRA: la parte de la URL (sin el `?`) de una variante; solo lo que se pasó. */
export function demoQueryString(query: Partial<DemoPieceQuery>): string {
  const params = new URLSearchParams()
  if (query.vista !== undefined) params.set('vista', query.vista)
  if (query.pieza !== undefined) params.set('pieza', query.pieza)
  if (query.ejercicios !== undefined) params.set('ejercicios', String(query.ejercicios))
  if (query.cifras !== undefined) params.set('cifras', query.cifras ? '1' : '0')
  if (query.sesiones !== undefined && query.sesiones !== null) {
    params.set('sesiones', String(query.sesiones))
  }
  if (query.dias !== undefined && query.dias.length > 0) params.set('dias', query.dias.join(','))
  if (query.familias !== undefined && query.familias !== null) {
    params.set('familias', query.familias.join(','))
  }
  if (query.codigo !== undefined) params.set('codigo', query.codigo)
  if (query.fondo !== undefined) params.set('fondo', query.fondo)
  return params.toString()
}
