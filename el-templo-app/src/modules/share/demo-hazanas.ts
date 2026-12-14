import { achievementNoticeOf } from './achievement-notice'
import { achievementPendingPiece } from './achievement-copy'
import { ACHIEVEMENT_FAMILY, ACHIEVEMENT_REF_BASE } from './achievement-types'
import type {
  AchievementCountMedal,
  AchievementPodiumItem,
  AchievementTenureMedal,
  AchievementsData,
} from './achievement-types'
import type { PendingPiece } from './piece-spec'

// Fase 226 (plan 16): alumnos de EJEMPLO con sus hazañas, solo para desarrollo. DATOS DE MENTIRA:
// ningún alumno real, ningún id de usuario, ningún pedido al servidor. Los números salen de los
// alumnos del sketch 059 (Sofía, Tomás y Joaquín) más un menor y un alumno de «peor caso» de ancho.
// Solo los alcanza la ruta `hazanas-demo` (y la pantalla de prueba de las piezas), que
// `router/routes.ts` registra únicamente con `import.meta.env.DEV`. Archivo puro: no toca el DOM, la
// red ni los stores.

/** Los alumnos de ejemplo: con todo, intermedio, nuevo, menor y el de las cifras más anchas. */
export const DEMO_STUDENT_IDS = ['todo', 'intermedio', 'nuevo', 'menor', 'maximo'] as const
export type DemoStudentId = (typeof DEMO_STUDENT_IDS)[number]

/** Lo que muestra la pantalla de prueba: la barra de Mi Templo, «Mis hazañas» o el aviso. */
export const DEMO_HAZANA_VIEWS = ['barra', 'hazanas', 'aviso'] as const
export type DemoHazanaView = (typeof DEMO_HAZANA_VIEWS)[number]

/** Los anchos de teléfono que se pueden pedir (px); sin pedir uno, cada vista usa el suyo. */
export const DEMO_WIDTHS = [320, 360, 390, 430] as const
export type DemoWidth = (typeof DEMO_WIDTHS)[number]

export interface DemoStudent {
  /** Nombre de pila de ejemplo. */
  name: string
  /** Aura ganada de ejemplo (la ficha dorada de la barra). */
  aura: number
  data: AchievementsData
}

/** Un día fijo de ejemplo (viernes): las hazañas no cambian con el calendario. */
const DEMO_TODAY = '2026-12-11'

const AURA_PER_SHARE = 2

function ref(family: number, dato: number): number {
  return family * ACHIEVEMENT_REF_BASE + dato
}

interface TenureInput {
  months: number
  step: number | null
  nextStep: number
  shared?: boolean
  isNew?: boolean
}

function tenure(input: TenureInput, canShare: boolean): AchievementTenureMedal {
  const { months, step, nextStep } = input
  return {
    months,
    step,
    nextStep,
    missing: nextStep - months,
    shareRef: canShare && step !== null ? ref(ACHIEVEMENT_FAMILY.tenure, step) : null,
    shared: canShare && step !== null && input.shared === true,
    isNew: canShare && step !== null && input.isNew === true,
  }
}

interface CountInput {
  count: number
  step: number | null
  nextStep: number | null
  shared?: boolean
  isNew?: boolean
}

function counted(family: number, input: CountInput, canShare: boolean): AchievementCountMedal {
  const { count, step, nextStep } = input
  return {
    count,
    step,
    nextStep,
    missing: nextStep === null ? null : nextStep - count,
    shareRef: canShare && step !== null ? ref(family, step) : null,
    shared: canShare && step !== null && input.shared === true,
    isNew: canShare && step !== null && input.isNew === true,
  }
}

/** Un podio de ejemplo: `yymmdd` es el lunes de la semana, `yymm` el mes. */
function podium(
  kind: 'week' | 'month',
  dato: number,
  period: { start: string; end: string },
  place: number,
  flags: { shared?: boolean; isNew?: boolean } = {},
): AchievementPodiumItem {
  return {
    ref: ref(
      kind === 'week' ? ACHIEVEMENT_FAMILY.podiumWeek : ACHIEVEMENT_FAMILY.podiumMonth,
      dato,
    ),
    kind,
    start: period.start,
    end: period.end,
    place,
    shared: flags.shared === true,
    isNew: flags.isNew === true,
  }
}

/** Los cuatro podios de Sofía (el más nuevo primero, como los manda el servidor). */
function sofiaPodiums(): AchievementPodiumItem[] {
  return [
    podium('week', 261130, { start: '2026-11-30', end: '2026-12-06' }, 1, { isNew: true }),
    podium('month', 2611, { start: '2026-11-01', end: '2026-11-30' }, 2),
    podium('week', 261116, { start: '2026-11-16', end: '2026-11-22' }, 3, { shared: true }),
    podium('month', 2610, { start: '2026-10-01', end: '2026-10-31' }, 1, { shared: true }),
  ]
}

/**
 * Diez podios, el tope de lo que lista «Mis hazañas»: para mirar la lista que se desliza por dentro
 * de la tarjeta. El más nuevo primero; las semanas arrancan en lunes reales.
 */
function manyPodiums(): AchievementPodiumItem[] {
  return [
    podium('week', 261130, { start: '2026-11-30', end: '2026-12-06' }, 1, { isNew: true }),
    podium('month', 2611, { start: '2026-11-01', end: '2026-11-30' }, 2),
    podium('week', 261123, { start: '2026-11-23', end: '2026-11-29' }, 2),
    podium('week', 261116, { start: '2026-11-16', end: '2026-11-22' }, 3, { shared: true }),
    podium('week', 261109, { start: '2026-11-09', end: '2026-11-15' }, 1),
    podium('week', 261102, { start: '2026-11-02', end: '2026-11-08' }, 2, { shared: true }),
    podium('month', 2610, { start: '2026-10-01', end: '2026-10-31' }, 1, { shared: true }),
    podium('week', 261019, { start: '2026-10-19', end: '2026-10-25' }, 3),
    podium('week', 261012, { start: '2026-10-12', end: '2026-10-18' }, 1, { shared: true }),
    podium('month', 2609, { start: '2026-09-01', end: '2026-09-30' }, 3),
  ]
}

function build(options: {
  canShare: boolean
  tenure: TenureInput
  sessions: CountInput
  specials: CountInput
  podiums: AchievementPodiumItem[]
  podiumCount?: number
}): AchievementsData {
  const { canShare } = options
  const podiums = options.podiums.map((item) =>
    canShare ? item : { ...item, shared: false, isNew: false },
  )
  return {
    eligible: true,
    canShare,
    podiumsEnabled: true,
    auraPerShare: AURA_PER_SHARE,
    today: DEMO_TODAY,
    medals: {
      tenure: tenure(options.tenure, canShare),
      sessions: counted(ACHIEVEMENT_FAMILY.sessions, options.sessions, canShare),
      specials: counted(ACHIEVEMENT_FAMILY.specials, options.specials, canShare),
      podium: { count: options.podiumCount ?? podiums.length, recent: podiums },
    },
  }
}

/** DE MENTIRA: los alumnos de ejemplo, uno por caso que se quiere mirar. */
export const DEMO_STUDENTS: Record<DemoStudentId, DemoStudent> = {
  // Sofía: 25 meses, 130 sesiones, 3 especiales y 4 podios.
  todo: {
    name: 'Sofía',
    aura: 1240,
    data: build({
      canShare: true,
      tenure: { months: 25, step: 24, nextStep: 36, isNew: true },
      sessions: { count: 130, step: 100, nextStep: 150, isNew: true },
      specials: { count: 3, step: 1, nextStep: 5, shared: true },
      podiums: sofiaPodiums(),
    }),
  },
  // Tomás: 6 meses, 62 sesiones, ninguna especial y un podio.
  intermedio: {
    name: 'Tomás',
    aura: 386,
    data: build({
      canShare: true,
      tenure: { months: 6, step: 6, nextStep: 12, shared: true },
      sessions: { count: 62, step: 50, nextStep: 100, isNew: true },
      specials: { count: 0, step: null, nextStep: 1 },
      podiums: [
        podium('week', 261130, { start: '2026-11-30', end: '2026-12-06' }, 3, { isNew: true }),
      ],
    }),
  },
  // Joaquín: 1 mes y 7 sesiones, todavía sin ninguna hazaña.
  nuevo: {
    name: 'Joaquín',
    aura: 24,
    data: build({
      canShare: true,
      tenure: { months: 1, step: null, nextStep: 3 },
      sessions: { count: 7, step: null, nextStep: 25 },
      specials: { count: 0, step: null, nextStep: 1 },
      podiums: [],
    }),
  },
  // Un menor: ve sus monedas pero no comparte. Como manda el servidor, sin `shareRef` ni «nuevo».
  menor: {
    name: 'Valentina',
    aura: 210,
    data: build({
      canShare: false,
      tenure: { months: 8, step: 6, nextStep: 12 },
      sessions: { count: 40, step: 25, nextStep: 50 },
      specials: { count: 1, step: 1, nextStep: 5 },
      podiums: [podium('month', 2611, { start: '2026-11-01', end: '2026-11-30' }, 2)],
    }),
  },
  // El peor caso de ancho de la barra: nombre largo y las cuatro monedas con cifras de dos dígitos
  // (diez años de antigüedad, contados las sesiones desde el estreno, 25 especiales y 12 podios).
  maximo: {
    name: 'María Guadalupe',
    aura: 12480,
    data: build({
      canShare: true,
      tenure: { months: 124, step: 120, nextStep: 132, shared: true },
      sessions: { count: 57, step: 50, nextStep: 100, shared: true },
      specials: { count: 25, step: 25, nextStep: null, shared: true },
      podiums: manyPodiums(),
      podiumCount: 12,
    }),
  },
}

export interface HazanasDemoQuery {
  vista: DemoHazanaView
  alumno: DemoStudentId
  /** El `ref` de la hazaña del aviso, solo si el alumno la tiene y se puede avisar; si no, null. */
  aviso: number | null
  /** Ancho pedido del teléfono; null deja el de cada vista. */
  ancho: DemoWidth | null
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

function widthOf(value: string | null): DemoWidth | null {
  return DEMO_WIDTHS.find((candidate) => String(candidate) === value) ?? null
}

/**
 * DE MENTIRA: lee la URL de la pantalla de prueba de las hazañas. Un valor ausente o fuera de la
 * lista cae al de por defecto, cada uno por su cuenta. El `aviso` se valida contra las hazañas del
 * alumno pedido: un `ref` ajeno o mal formado queda en null.
 */
export function parseHazanasDemoQuery(query: Record<string, unknown>): HazanasDemoQuery {
  const alumno = oneOf(firstText(query, 'alumno'), DEMO_STUDENT_IDS, 'todo')
  const rawAviso = firstText(query, 'aviso')
  const aviso = rawAviso !== null && /^\d{1,9}$/.test(rawAviso) ? Number(rawAviso) : null
  const valid = aviso !== null && achievementNoticeOf(aviso, DEMO_STUDENTS[alumno].data) !== null
  return {
    vista: oneOf(firstText(query, 'vista'), DEMO_HAZANA_VIEWS, 'barra'),
    alumno,
    aviso: valid ? aviso : null,
    ancho: widthOf(firstText(query, 'ancho')),
  }
}

/** DE MENTIRA: el aviso que se muestra sin pedir uno: el escalón de sesiones, si lo tiene. */
export function defaultNoticeRef(alumno: DemoStudentId): number | null {
  const candidate = DEMO_STUDENTS[alumno].data.medals.sessions.shareRef
  return candidate !== null && achievementNoticeOf(candidate, DEMO_STUDENTS[alumno].data) !== null
    ? candidate
    : null
}

/** DE MENTIRA: la pieza de una hazaña de Sofía, armada por el camino real (`achievementPendingPiece`). */
export function demoAchievementPiece(
  kind: 'sesiones' | 'antiguedad' | 'especiales' | 'podio',
): PendingPiece {
  const { medals } = DEMO_STUDENTS.todo.data
  const target =
    kind === 'sesiones'
      ? medals.sessions.shareRef
      : kind === 'antiguedad'
        ? medals.tenure.shareRef
        : kind === 'especiales'
          ? medals.specials.shareRef
          : (medals.podium.recent[0]?.ref ?? null)
  const piece = target === null ? null : achievementPendingPiece(target, DEMO_STUDENTS.todo.data)
  if (piece === null) throw new Error(`La hazaña de ejemplo «${kind}» no se puede armar`)
  return piece
}
