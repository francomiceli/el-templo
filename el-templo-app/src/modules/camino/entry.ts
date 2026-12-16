/**
 * Decisión de entrada de Tu camino (fase 228, plan 16). Funciones PURAS: sin Vue, sin Pinia, sin router.
 *
 * Qué resuelve: con la respuesta del servidor (`camino` en `/auth/me`, login y canje) decide en qué modo
 * entra el alumno y si hoy se le ofrece el splash. El guard (`router/guards.ts`) usa el modo; el adaptador
 * (`router/index.ts`) arma los campos con `resolveCaminoGuardFields`.
 *
 * Reglas que no se negocian (R-01: nada deja al alumno afuera de Mi Templo):
 *  - REQ-01 / F1: ante cualquier duda el modo es `desconocido` y el guard lo trata como «entra a Mi Templo».
 *    Perfil null, perfil sin `camino`, `camino` con forma rara y perfil viejo (`profileStale`) son
 *    `desconocido`. NUNCA se manda a un alumno al cuestionario viejo por un dato que falta del camino nuevo.
 *  - A15: un perfil `profileStale` NUNCA decide con su `camino` viejo: gana el `desconocido`.
 *  - REQ-06: la app nueva contra una API que no devuelve `camino` entra a Mi Templo.
 *  - REQ-08: quien ya entró por el camino nuevo (`nuevo`) nunca ve el cuestionario, esté encendido o apagado.
 *  - F2: el splash solo se ofrece al ENTRAR (arranque, login, registro, invitación, cuestionario) hacia Mi
 *    Templo y con perfil fresco. Si el perfil llega tarde, el splash no salta en medio de la apertura: queda
 *    para la próxima.
 *  - F10: un deep link o una notificación nunca se desvían al splash; y si la ruta `camino-splash` no existe
 *    (o su chunk no carga), el alumno va a Mi Templo.
 *
 * Tabla de puertas (modo → a dónde manda el guard a un alumno sin marca vieja):
 *   nuevo       → Mi Templo (con splash si corresponde); `onboarding` → home
 *   viejo       → cuestionario (como hoy)
 *   desconocido → Mi Templo, sin splash; `onboarding` → home
 */
import type { CaminoAuthInfo } from 'src/types/camino'

export type CaminoEntryMode = 'nuevo' | 'viejo' | 'desconocido'

/** Rutas a las que se puede desviar al splash: solo la entrada a Mi Templo. */
export const CAMINO_SPLASH_TARGETS: readonly string[] = ['home', 'mi-templo']

/**
 * Rutas desde las que se entra a la app. `undefined` (sin ruta anterior) es el arranque en frío.
 * Un deep link o una notificación llegan con la ruta de destino real, no con `home`.
 */
export const CAMINO_ENTRY_FROM: readonly string[] = [
  'login',
  'register',
  'activar-invitacion',
  'onboarding',
]

/** Rutas del reproductor que, si su chunk no carga, caen a Mi Templo (F10). */
export const CAMINO_PLAYER_ROUTES: readonly string[] = ['camino-splash', 'camino-ping-pong']

/** Dónde cae el alumno cuando una pantalla del camino no se puede cargar. */
export const CAMINO_FALLBACK_PATH = '/mi-templo'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Lee la clave `camino` de una respuesta del servidor. Solo acepta la forma exacta
 * (`mode` nuevo o viejo, `splashPending` y `on` booleanos); cualquier otra cosa es `undefined`.
 */
export function readCaminoAuthInfo(value: unknown): CaminoAuthInfo | undefined {
  if (!isRecord(value)) return undefined
  const { mode, splashPending, on } = value
  if (mode !== 'nuevo' && mode !== 'viejo') return undefined
  if (typeof splashPending !== 'boolean' || typeof on !== 'boolean') return undefined
  return { mode, splashPending, on }
}

/** Modo de entrada del perfil. Todo lo que no sea una respuesta válida del servidor es `desconocido`. */
export function resolveCaminoEntryMode(
  profile: { camino?: unknown } | null | undefined,
): CaminoEntryMode {
  if (!profile) return 'desconocido'
  const info = readCaminoAuthInfo(profile.camino)
  return info ? info.mode : 'desconocido'
}

/**
 * true SOLO con modo `nuevo`, splash pendiente en el servidor, módulo encendido, sin marca local, perfil
 * fresco y destino Mi Templo. Un deep link o una notificación nunca se desvían al splash.
 */
export function shouldOfferCaminoSplash(i: {
  mode: CaminoEntryMode
  splashPending: boolean
  on: boolean
  localShown: boolean
  profileFresh: boolean
  targetName: string | null
}): boolean {
  return (
    i.mode === 'nuevo' &&
    i.splashPending &&
    i.on &&
    !i.localShown &&
    i.profileFresh &&
    i.targetName !== null &&
    CAMINO_SPLASH_TARGETS.includes(i.targetName)
  )
}

/** true si la navegación es una ENTRADA a la app (arranque en frío o viniendo de login, registro, etc.). */
export function isCaminoEntryNavigation(fromName: string | undefined): boolean {
  return fromName === undefined || CAMINO_ENTRY_FROM.includes(fromName)
}

/**
 * Los dos campos que el adaptador del router le pasa al guard. Nunca lanza.
 * `profileStale` gana sobre cualquier `camino` que traiga el perfil (A15).
 */
export function resolveCaminoGuardFields(i: {
  profile: { camino?: unknown } | null
  profileStale: boolean
  toName: string | undefined
  fromName: string | undefined
  localShown: boolean
  splashRouteExists: boolean
}): { caminoMode: CaminoEntryMode; caminoSplash: boolean } {
  const { profile, profileStale } = i
  const caminoMode: CaminoEntryMode = profileStale ? 'desconocido' : resolveCaminoEntryMode(profile)
  const info = profile ? readCaminoAuthInfo(profile.camino) : undefined
  const caminoSplash =
    i.splashRouteExists &&
    isCaminoEntryNavigation(i.fromName) &&
    shouldOfferCaminoSplash({
      mode: caminoMode,
      splashPending: info?.splashPending ?? false,
      on: info?.on ?? false,
      localShown: i.localShown,
      profileFresh: profile !== null && !profileStale,
      targetName: i.toName ?? null,
    })
  return { caminoMode, caminoSplash }
}

/** Ruta de caída cuando falla la carga del chunk de una pantalla del reproductor; `null` si no es del camino. */
export function caminoNavigationFallback(toName: string | null | undefined): string | null {
  return typeof toName === 'string' && CAMINO_PLAYER_ROUTES.includes(toName)
    ? CAMINO_FALLBACK_PATH
    : null
}
