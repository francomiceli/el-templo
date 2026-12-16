/**
 * Fase 228. Tipos del camino nuevo: los de contenido (228-10) y, abajo, el espejo de la API (228-15).
 *
 * `CaminoPainPoint` son las mismas 6 claves de `PainPoint` del cuestionario viejo porque se guardan en la
 * misma columna `pain_point` (T-14).
 */

/** Número de capítulo del camino: 1 a 7 (I a VII). */
export type CaminoStepNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7

/** Objetivo que elige el alumno en el primer login (P-05). Mismo orden que `CAMINO_GOALS` de la API. */
export type CaminoGoal = 'calistenia' | 'fuerza' | 'resistencia' | 'bajar_peso'

/** Lo que no le funcionó hasta ahora. Mismas claves que `PainPoint` del cuestionario de onboarding. */
export type CaminoPainPoint =
  | 'tiempo'
  | 'constancia'
  | 'no_se_por_donde'
  | 'ambiente'
  | 'resultados'
  | 'nada'

// ---------------------------------------------------------------------------------------------
// Espejo de la API (228-15). Espejo de `el-templo-api/src/modules/camino/{rules,types,schemas}.ts`;
// los campos nuevos del perfil son siempre opcionales para que la app nueva compile contra una
// API vieja (REQ-06).
// ---------------------------------------------------------------------------------------------

/** `nuevo`: entra al camino de 7 capítulos; `viejo`: sigue el cuestionario de siempre. */
export type CaminoMode = 'nuevo' | 'viejo'

/** Qué tarjeta de Tu camino ve el alumno. */
export type CaminoCardKind = 'pingpong' | 'viejo' | 'none'

export type CaminoStepStatus = 'completado' | 'salteado' | 'disponible' | 'bloqueado'

export interface CaminoStepView {
  step: number
  status: CaminoStepStatus
}

/** Respuesta de `GET /members/camino/state` y de las tres escrituras. */
export interface CaminoState {
  eligible: boolean
  mode: CaminoMode
  on: boolean
  card: CaminoCardKind
  /** Siempre 7; todo `bloqueado` si no es elegible. */
  steps: CaminoStepView[]
  completedCount: number
  completed: boolean
  goal: CaminoGoal | null
  aura: { firstStep: number | null; complete: number | null }
  /** Lo que acreditó ESTE pedido (0 en un GET). */
  auraAwarded: number
}

/** La clave `camino` de `/auth/me`, login y canje (solo llega si la app mandó `camino=2`). */
export interface CaminoAuthInfo {
  mode: CaminoMode
  splashPending: boolean
  on: boolean
}

export type CaminoEventKind =
  | 'shown'
  | 'skipped'
  | 'answered'
  | 'completed'
  | 'error'
  | 'reached_home'

/** Un evento del lote de `POST /members/camino/events`. */
export interface CaminoEventInput {
  event: CaminoEventKind
  step?: number
  screen?: number
  choice?: string
  correct?: boolean
  errorCode?: string
  appVersion?: string
  platform?: 'ios' | 'android' | 'web'
}

/** Cuerpo de completar un capítulo: nunca la identidad del alumno (sale del token). */
export interface CaminoCompleteBody {
  goal?: CaminoGoal
  painPoint?: CaminoPainPoint
}

/** Una ruta del catálogo de El método (228-26). `displayName` es null en las que no tienen nombre en la base. */
export interface CaminoCatalogRoute {
  code: string
  displayName: string | null
  /** La línea de «qué trabaja», o null si todavía no se cargó. */
  description: string | null
}

/** Un formato usado en alguna clase del gimnasio (228-26). */
export interface CaminoCatalogFormat {
  id: number
  name: string
  description: string | null
}

/** Respuesta de `GET /members/camino/catalog`: las rutas (árbol primero) y los formatos usados en clase. */
export interface CaminoCatalog {
  routes: CaminoCatalogRoute[]
  formats: CaminoCatalogFormat[]
}
