import { caminoChapter } from './camino-content'

/**
 * Fase 228, plan 20 (P-12, T-11, A11, F9, F10): decisión PURA (sin Vue ni router) de a dónde navegar cuando la
 * cola de avisos trae un ping pong (`kind: 'camino_step'`). Es lo único de la fase que interrumpe al alumno sin
 * que toque nada, así que es muy conservadora:
 *
 * - Solo salta desde Mi Templo (`CAMINO_AUTO_STEP_ALLOWED_ROUTES`). Ante la duda sobre una ruta, NO salta: un
 *   deep link, un toque de notificación o cualquier pantalla donde el alumno ya esté haciendo algo gana.
 * - `CAMINO_AUTO_STEP_BLOCKED_ROUTES` es una segunda defensa explícita (y la documentación de lo que nunca se
 *   interrumpe): una ruta bloqueada gana aunque alguien la agregue a la lista de permitidas.
 * - Salta una sola vez por apertura (`alreadyHandled`).
 * - Solo si la cola respondió rápido (`CAMINO_AUTO_STEP_MAX_WAIT_MS`): una respuesta tardía aparecería de golpe
 *   cuando el alumno ya está haciendo otra cosa en Mi Templo. Sin dato de cuánto tardó, no salta.
 * - Vuelve a validar el `step` (entero de 2 a 7 con capítulo): no confía en lo que ya validó el store.
 */

/** Las únicas rutas desde donde se salta solo: Mi Templo (el aterrizaje normal de una apertura). */
export const CAMINO_AUTO_STEP_ALLOWED_ROUTES = ['mi-templo'] as const

/**
 * Rutas que NUNCA se interrumpen con un ping pong, por nombre de ruta. `metodo-capitulo` (leer El método, A11) la
 * crea el plan 228-27: acá es solo un nombre en la lista.
 */
export const CAMINO_AUTO_STEP_BLOCKED_ROUTES = [
  // El propio reproductor, el splash y la ruta de desarrollo
  'camino-splash',
  'camino-ping-pong',
  'camino-dev',
  // Leer El método
  'metodo-capitulo',
  // El cuestionario viejo
  'onboarding',
  // Entrar: login, registro, olvidé mi contraseña, canje y activar
  'login',
  'register',
  'forgot-password',
  'magic-link',
  'invitacion',
  'activar-invitacion',
  // Reservar, marcar asistencia y pagar o consultar un plan
  'reservas',
  'check-in',
  'planes',
  'contacto-ventas',
  'volver',
  // Compartir y los resúmenes
  'compartir',
  'mi-2026',
  'mis-hazanas',
  // Entrenar en curso
  'day-player',
  'stretch-player',
  'free-block-player',
  'class-block',
  'session-summary',
  'goalPlan-session',
  'desafio-barra-timer',
  // Otras pantallas donde el alumno está haciendo algo
  'profile',
  'change-password',
  'notifications',
  'encuentro',
  'guia',
  'training',
] as const

/** Lo máximo que puede haber tardado la cola de avisos en responder para que el salto siga siendo razonable. */
export const CAMINO_AUTO_STEP_MAX_WAIT_MS = 5000

export interface CaminoAutoStepInput {
  /** Lo que trajo la cola de avisos (puede ser cualquier cosa: no se confía en la forma). */
  prompt: { kind: string; step?: unknown } | null
  /** Nombre de la ruta actual (`route.name`), o null si no es un texto. */
  currentRouteName: string | null
  /** Ya se atendió un salto en esta apertura (una sola vez). */
  alreadyHandled?: boolean
  /** Cuánto tardó la cola en responder, en ms. Sin dato (null o undefined), no salta. */
  waitedMs?: number | null
}

export interface CaminoAutoStepTarget {
  name: 'camino-ping-pong'
  params: { step: string }
}

function isValidStep(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 2 &&
    value <= 7 &&
    caminoChapter(value) !== null
  )
}

export function resolveCaminoAutoStepRoute(
  input: CaminoAutoStepInput,
): CaminoAutoStepTarget | null {
  if (input.alreadyHandled === true) return null

  const waited = input.waitedMs
  if (typeof waited !== 'number' || !Number.isFinite(waited) || waited < 0) return null
  if (waited > CAMINO_AUTO_STEP_MAX_WAIT_MS) return null

  const route = input.currentRouteName
  if (typeof route !== 'string') return null
  if ((CAMINO_AUTO_STEP_BLOCKED_ROUTES as readonly string[]).includes(route)) return null
  if (!(CAMINO_AUTO_STEP_ALLOWED_ROUTES as readonly string[]).includes(route)) return null

  const prompt = input.prompt
  if (prompt === null || typeof prompt !== 'object') return null
  if (prompt.kind !== 'camino_step') return null
  if (!isValidStep(prompt.step)) return null

  return { name: 'camino-ping-pong', params: { step: String(prompt.step) } }
}
