/**
 * Decisión pura del guard global de navegación (Phase 180, D-21).
 *
 * `resolveGuardRedirect` es un MOVE mecánico de la lógica que vivía en el
 * `beforeEach` de `router/index.ts` (auth, home-si-público, onboarding,
 * crash-recovery del bar challenge) + los dos casos nuevos de esta fase:
 *
 *   - `authAgnosticRoutes` (`magic-link`, la ruta `/r/trial`): NO se suma a
 *     `publicRoutes` a propósito. Si lo hiciera, el segundo `if`
 *     (`authenticated && isPublicRoute → home`) mandaría a home al usuario
 *     que YA está logueado — exactamente el caso D-04 "misma sesión" —
 *     perdiendo el destino que el canje todavía tiene que resolver. Por eso
 *     este caso se resuelve ANTES de ambos `if` de auth: ni login (sin
 *     sesión, el canje todavía no ocurrió) ni home (con sesión).
 *
 *   - Excepción de onboarding (D-21, T-180-52): el `isFreemium` del input
 *     exceptúa el guard de onboarding SOLO cuando es `true` — un socio
 *     `member` sin onboarding que NO es freemium sigue yendo a `onboarding`
 *     sin cambios. El caller decide cómo deriva `isFreemium` (ver
 *     `src/composables/useMagicLink.ts#isMagicLinkOnboardingBypass`).
 *
 * Sin dependencias de Pinia ni del router: función pura, testeable con
 * inputs planos (`test/router-guard.test.ts`).
 */

import type { CaminoEntryMode } from 'src/modules/camino/entry'

export const publicRoutes = ['login', 'register', 'forgot-password']

/**
 * Rutas que se saltean AMBOS `if` de auth — ni login ni home (D-03/D-04).
 * Fase 194 (D-06): `invitacion` (`/invitacion/:code`) se abre con o sin sesión; la propia
 * landing decide (sin sesión → crear cuenta / ya tengo cuenta; con sesión → activar).
 * Fase 225 (plan 11): `mi-2026-demo` es la página de ejemplo del resumen del año, que no pide sesión.
 * Esa ruta solo se registra con `import.meta.env.DEV` (router/routes.ts): en producción el nombre
 * no existe, así que listarlo acá no abre nada.
 * Fase 225.1 (plan 09): la pantalla de prueba de las piezas tampoco pide sesión y su ruta también
 * existe solo en desarrollo.
 * Fase 226 (plan 16): la pantalla de prueba de las hazañas, igual (solo desarrollo, sin sesión).
 * Fase 227 (plan 19): la pantalla de prueba de la tanda de avisos y de la tarjeta de Ágora, igual.
 */
export const authAgnosticRoutes = [
  'magic-link',
  'invitacion',
  'mi-2026-demo',
  'compartir-demo',
  'hazanas-demo',
  'resumen-demo',
]

/**
 * Fase 194 (D-06): "Activar invitación" requiere sesión (protegida como cualquier otra) pero NO la
 * intercepta el onboarding: la persona que se acaba de registrar o loguear desde el link tiene que
 * poder activar sus accesos antes de completar el onboarding. Después vuelve al flujo normal.
 */
export const onboardingExemptRoutes = ['onboarding', 'activar-invitacion']

export interface GuardInput {
  toName?: string
  toPath: string
  fromName?: string
  isAuthenticated: boolean
  role?: string
  onboardingCompleted: boolean
  /** D-21: true cuando el usuario acaba de canjear un magic-link como freemium. */
  isFreemium: boolean
  hasActiveBarAttempt: boolean
  /**
   * Fase 228 (plan 16): cómo entra el alumno según el servidor (ver `modules/camino/entry.ts`).
   * OPCIONAL: sin este campo y sin `caminoSplash` el resultado es idéntico al de hoy (P, R y D).
   * `'nuevo'` y `'desconocido'` NUNCA van al cuestionario (REQ-01, REQ-06, REQ-08, F1): el cuestionario
   * viejo no tiene salida, así que ante la duda el alumno entra a Mi Templo. Solo `'viejo'` (o `undefined`)
   * conserva la regla de hoy.
   */
  caminoMode?: CaminoEntryMode
  /** Fase 228: el adaptador ya decidió que ESTA entrada a Mi Templo pasa por el splash (F2, F10). */
  caminoSplash?: boolean
}

export function resolveGuardRedirect(input: GuardInput): { name: string } | true {
  const {
    toName,
    toPath,
    fromName,
    isAuthenticated,
    role,
    onboardingCompleted,
    isFreemium,
    hasActiveBarAttempt,
    caminoMode,
    caminoSplash,
  } = input

  // D-03/D-04: la ruta del canje no es ni pública-solo-sin-sesión ni
  // protegida — se saltea la decisión de auth por completo.
  const isAuthAgnosticRoute = !!toName && authAgnosticRoutes.includes(toName)
  if (isAuthAgnosticRoute) {
    return true
  }

  const isPublicRoute = !!toName && publicRoutes.includes(toName)

  // No autenticado intentando acceder a una ruta protegida.
  if (!isAuthenticated && !isPublicRoute) {
    return { name: 'login' }
  }

  // Autenticado intentando acceder a login/register.
  if (isAuthenticated && isPublicRoute) {
    return { name: 'home' }
  }

  // Fase 228 (REQ-08): el cuestionario no tiene salida, así que nadie del camino nuevo ni con el estado
  // desconocido puede caer ahí, ni siquiera si una pantalla navega a `onboarding` a mano (LoginPage, con
  // `needsOnboarding`). Va ANTES de la regla del cuestionario y después de la de auth. Con `'viejo'` o sin
  // el campo no hace nada: la ruta `onboarding` sigue exenta como hoy.
  if (
    isAuthenticated &&
    toName === 'onboarding' &&
    (caminoMode === 'nuevo' || caminoMode === 'desconocido')
  ) {
    return { name: 'home' }
  }

  // Onboarding guard — mandatorio para members que no lo completaron
  // (D-15, D-17), EXCEPTO cuando `isFreemium` (D-21, T-180-52): el objetivo
  // de la fase es eliminar pasos entre el click del magic-link y la reserva,
  // así que un freemium recién canjeado no se topa con el onboarding
  // intermedio. Un member NO freemium sin onboarding sigue yendo a onboarding.
  if (
    isAuthenticated &&
    !(toName && onboardingExemptRoutes.includes(toName)) &&
    role === 'member' &&
    !onboardingCompleted &&
    !isFreemium &&
    // Fase 228 (REQ-01, REQ-06, F1): un dato que falta del camino nuevo nunca manda al cuestionario.
    (caminoMode === undefined || caminoMode === 'viejo')
  ) {
    return { name: 'onboarding' }
  }

  // Bar Challenge crash-recovery guard (post-launch 2026-05-22): en iOS,
  // abrir la cámara nativa puede matar el WKWebView. Cuando Capacitor
  // relanza, aterriza en `/` → home. Si hay un intento activo persistido,
  // redirigimos al timer en vez de mostrar Mi Templo.
  //
  // SÓLO en navegación inicial (`fromName` undefined). Evita interceptar al
  // usuario cuando navega intencionalmente fuera del timer.
  const isInitialNav = fromName === undefined
  const isHomeBound = toName === 'home' || toPath === '/' || toPath === '/mi-templo'
  if (isAuthenticated && isInitialNav && isHomeBound && hasActiveBarAttempt) {
    return { name: 'desafio-barra-timer' }
  }

  // Fase 228 (F2, F10): el adaptador ya verificó que es una ENTRADA, con perfil fresco, que el servidor
  // ofreció el splash y que la ruta existe. Acá solo se confirma que el destino es Mi Templo: un deep link
  // o una notificación nunca se desvían.
  if (isAuthenticated && caminoSplash === true && isHomeBound && toName !== 'camino-splash') {
    return { name: 'camino-splash' }
  }

  return true
}
