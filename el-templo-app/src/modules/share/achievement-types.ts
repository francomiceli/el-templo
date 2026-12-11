// Fase 226 (plan 09): contrato de `GET /members/share/achievements` en la app, el orden de las
// medallitas y la decodificación del `ref` de una hazaña.
//
// ESPEJO de la API (la app no importa de su paquete). Si cambia algo allá hay que cambiarlo acá:
//   - `el-templo-api/src/modules/share/achievement-rules.ts`: `ACHIEVEMENT_REF_BASE`,
//     `ACHIEVEMENT_FAMILY`, `MEDAL_ORDER`, `SESSION_STEPS`, `SPECIAL_STEPS`, `podiumPeriodOfRef`.
//   - `el-templo-api/src/modules/share/schemas.ts`: `shareAchievementsResponseSchema` (todo campo
//     nuevo se declara ahí o el servidor lo descarta en silencio).
// Un test (`achievement-types.test.ts`) lee el archivo de reglas de la API y compara las
// constantes: si se desalinean, cae ese test.
//
// D-01: hay cuatro medallitas, en este orden: antigüedad, sesiones, actividades especiales, podio.
// D-02: no existe la medallita de Aura. Los HECHOS son números y códigos; las palabras («La
// Tenaz», «×3») las arma la app en otro archivo. Archivo puro: solo tipos, constantes y funciones
// sin efectos.

/** Las cuatro medallitas, en el orden en que se leen (D-01). */
export type MedalKey = 'tenure' | 'sessions' | 'specials' | 'podium'

export const MEDAL_ORDER: readonly MedalKey[] = ['tenure', 'sessions', 'specials', 'podium']

/** Multiplicador de la familia dentro del `ref`: `ref = familia × 1.000.000 + dato`. */
export const ACHIEVEMENT_REF_BASE = 1_000_000

/** Familias del `ref` (el número que va delante del dato). */
export const ACHIEVEMENT_FAMILY = {
  tenure: 1,
  sessions: 2,
  specials: 3,
  podiumWeek: 4,
  podiumMonth: 5,
} as const

export type AchievementFamily = 1 | 2 | 3 | 4 | 5

/** Escalones de sesiones (días distintos con sesión) y de actividades especiales. */
export const SESSION_STEPS = [25, 50, 100, 150, 200] as const
export const SPECIAL_STEPS = [1, 5, 10, 25] as const

// ─── Respuesta de GET /achievements ──────────────────────────────────────────

/** Campos que comparten las tres medallitas de escalones. */
export interface AchievementStepMedal {
  /** Escalón actual; null si todavía no llegó al primero. */
  step: number | null
  /** Próximo escalón; null si ya tiene el último. */
  nextStep: number | null
  /** Lo que falta para el próximo escalón; null si ya tiene el último. */
  missing: number | null
  /** `ref` para compartir el escalón actual; null sin escalón o si no puede compartir (menor). */
  shareRef: number | null
  /** Ya compartió este escalón. */
  shared: boolean
  /** Se ganó después del estreno y todavía no se le avisó. */
  isNew: boolean
}

/** Antigüedad: `months` son los meses completos que lleva. */
export interface AchievementTenureMedal extends AchievementStepMedal {
  months: number
}

/** Sesiones y especiales: `count` es la cantidad que lleva. */
export interface AchievementCountMedal extends AchievementStepMedal {
  count: number
}

/** Un podio cerrado del alumno. `ref` es solo el identificador de la hazaña. */
export interface AchievementPodiumItem {
  ref: number
  kind: 'week' | 'month'
  /** Primer día del período (`YYYY-MM-DD`): el lunes de la semana o el día 1 del mes. */
  start: string
  /** Último día del período. */
  end: string
  place: number
  shared: boolean
  isNew: boolean
}

export interface AchievementPodiumMedal {
  /** Cuántos podios lleva en total (semana y mes juntos). */
  count: number
  /** Los más recientes primero. */
  recent: AchievementPodiumItem[]
}

export interface AchievementMedals {
  tenure: AchievementTenureMedal
  sessions: AchievementCountMedal
  specials: AchievementCountMedal
  podium: AchievementPodiumMedal
}

export interface AchievementsData {
  eligible: true
  /** false en los menores: ven sus hazañas pero no comparten. */
  canShare: boolean
  /** La gamificación del gimnasio está prendida (sin eso no hay podios). */
  podiumsEnabled: boolean
  /** Aura que suma compartir una hazaña por primera vez; null si no suma. */
  auraPerShare: number | null
  /** Hoy en la zona de la sede (`YYYY-MM-DD`). */
  today: string
  medals: AchievementMedals
}

export type AchievementsResponse = { eligible: false } | AchievementsData

// ─── Decodificación del ref ──────────────────────────────────────────────────

/** Familia del `ref` (1 a 5), o null si no es un entero con una familia válida y un dato. */
export function achievementFamilyOf(ref: number): AchievementFamily | null {
  if (!Number.isInteger(ref) || ref < ACHIEVEMENT_REF_BASE) return null
  const family = Math.floor(ref / ACHIEVEMENT_REF_BASE)
  if (family < 1 || family > 5) return null
  if (ref % ACHIEVEMENT_REF_BASE === 0) return null
  return family as AchievementFamily
}

/** Dato del `ref` (lo que va después de la familia), o null si el `ref` no es válido. */
export function achievementDatoOf(ref: number): number | null {
  return achievementFamilyOf(ref) === null ? null : ref % ACHIEVEMENT_REF_BASE
}

/** Medallita a la que pertenece una familia: semana y mes son el mismo podio. */
export function medalKeyOfFamily(family: AchievementFamily): MedalKey {
  switch (family) {
    case ACHIEVEMENT_FAMILY.tenure:
      return 'tenure'
    case ACHIEVEMENT_FAMILY.sessions:
      return 'sessions'
    case ACHIEVEMENT_FAMILY.specials:
      return 'specials'
    default:
      return 'podium'
  }
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

/**
 * Período de un `ref` de podio, con la misma decodificación que la API (`YYMMDD` del lunes para la
 * semana, `YYMM` para el mes, con ida y vuelta por `Date.UTC`). Null si no es un podio o si la
 * fecha no existe o la semana no empieza un lunes.
 */
export function podiumPeriodOfRef(ref: number): { kind: 'week' | 'month'; start: string } | null {
  const family = achievementFamilyOf(ref)
  const dato = achievementDatoOf(ref)
  if (dato === null) return null
  if (family === ACHIEVEMENT_FAMILY.podiumWeek) {
    const yy = Math.floor(dato / 10000)
    const mm = Math.floor(dato / 100) % 100
    const dd = dato % 100
    const year = 2000 + yy
    const date = new Date(Date.UTC(year, mm - 1, dd))
    const real =
      date.getUTCFullYear() === year && date.getUTCMonth() === mm - 1 && date.getUTCDate() === dd
    if (!real || date.getUTCDay() !== 1) return null
    return { kind: 'week', start: `${year}-${pad2(mm)}-${pad2(dd)}` }
  }
  if (family === ACHIEVEMENT_FAMILY.podiumMonth) {
    const yy = Math.floor(dato / 100)
    const mm = dato % 100
    if (mm < 1 || mm > 12) return null
    return { kind: 'month', start: `${2000 + yy}-${pad2(mm)}-01` }
  }
  return null
}
