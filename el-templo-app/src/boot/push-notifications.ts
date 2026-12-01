import { boot } from 'quasar/wrappers'
import { Capacitor } from '@capacitor/core'
import { PushNotifications } from '@capacitor/push-notifications'
import { FirebaseMessaging } from '@capacitor-firebase/messaging'
import { useAuthStore } from 'src/stores/useAuthStore'
import { useNotificationStore } from 'src/stores/useNotificationStore'
import { useNotificationsInboxStore } from 'src/stores/useNotificationsInboxStore'
import { api } from 'src/boot/axios'
import { createLogger } from 'src/utils/logger'
import { isAgoraPushRoute } from 'src/utils/agora-deep-link'
import { APP_SECTIONS, CONTACT_SALES_ROUTE, FALLBACK_ROUTE } from 'src/config/destinations'

const log = createLogger('PushNotificationsBoot')

/** Única forma de ruta de encuentro que se acepta (T-219-45): sin `..`, sin query, sin barra final. */
const ENCUENTRO_ROUTE_RE = /^\/encuentros\/\d+$/

/**
 * Resuelve la ruta interna a la que navega el tap de una push, en el orden
 * fijo de D-03/D-04 (nunca devuelve `undefined` ni una ruta vacía):
 * 1. `destination === 'whatsapp_sales'` → /contacto-ventas (con ?text= si
 *    vino `whatsappText`, que salta directo a WhatsApp, D-03).
 * 2. `route` con la forma exacta `/encuentros/<n>` (fase 219, Hallazgo 1) o con una de las dos
 *    formas de Ágora (fase 221, `isAgoraPushRoute`) → esa ruta. Va ANTES del destino de sección:
 *    el servidor manda el aviso con destino `mi_templo` (la app vieja, que no tiene esas páginas,
 *    abre Mi Templo) y, además, esta ruta (la app nueva abre la página). Cualquier otra ruta de
 *    `/encuentros` o de `/agora` no pasa este paso.
 * 3. `destination === 'app_section'` con `destinationSection` conocida →
 *    la ruta curada de esa sección.
 * 4. `route` (compat app vieja / fallback server-side, D-04).
 * 5. `/mi-templo` — nunca un 404.
 */
export function resolveTapRoute(data: Record<string, string> | undefined): string {
  if (!data) return FALLBACK_ROUTE

  if (data.destination === 'whatsapp_sales') {
    const text = data.whatsappText
    return text ? `${CONTACT_SALES_ROUTE}?text=${encodeURIComponent(text)}` : CONTACT_SALES_ROUTE
  }

  if (typeof data.route === 'string' && ENCUENTRO_ROUTE_RE.test(data.route)) {
    return data.route
  }

  if (typeof data.route === 'string' && isAgoraPushRoute(data.route)) {
    return data.route
  }

  if (data.destination === 'app_section' && data.destinationSection) {
    const section = APP_SECTIONS.find((s) => s.key === data.destinationSection)
    if (section) return section.route
  }

  if (typeof data.route === 'string' && data.route.trim() !== '') {
    return data.route
  }

  return FALLBACK_ROUTE
}

export type TapNavigationDecision =
  | { kind: 'navigate'; route: string }
  | { kind: 'login'; pendingRoute: string | null }

/**
 * Decide a dónde ir al tocar una push (Fase 213, P-13 / H-4). Pura.
 * - Sin sesión: va al login y deja el destino guardado para retomarlo después de loguearse
 *   (mismo modelo que `boot/deep-links.ts`). `/mi-templo` no se guarda: es donde se aterriza.
 * - Con sesión: navega directo (comportamiento de siempre para todos los destinos).
 * - Ruta vacía: se trata como `/mi-templo`.
 */
export function decideTapNavigation(input: {
  isAuthenticated: boolean
  route: string
}): TapNavigationDecision {
  const route = input.route.trim() === '' ? FALLBACK_ROUTE : input.route
  if (!input.isAuthenticated) {
    return { kind: 'login', pendingRoute: route === FALLBACK_ROUTE ? null : route }
  }
  return { kind: 'navigate', route }
}

/** Parte del router que usa el toque (permite testearlo sin Vue Router real). */
export interface TapRouter {
  push: (to: string) => Promise<unknown>
  currentRoute: { value: { name?: string | symbol | null } }
}

/**
 * Ejecuta la decisión del toque. `router.push` devuelve una promesa que NO lanza de forma
 * síncrona (el `try/catch` anterior era código muerto): se espera de verdad. Si con sesión
 * un guard termina mandando al login (sesión vencida), el destino queda guardado.
 */
export async function applyTapNavigation(input: {
  route: string
  isAuthenticated: boolean
  router: TapRouter
  setPendingRoute: (route: string | null) => void
}): Promise<void> {
  const { router, setPendingRoute } = input
  const decision = decideTapNavigation({
    isAuthenticated: input.isAuthenticated,
    route: input.route,
  })

  if (decision.kind === 'login') {
    if (decision.pendingRoute) setPendingRoute(decision.pendingRoute)
    try {
      await router.push('/login')
    } catch (err: unknown) {
      log.error(
        'Failed to navigate to login from notification tap',
        err instanceof Error ? { message: err.message } : { message: String(err) },
      )
    }
    return
  }

  try {
    await router.push(decision.route)
    if (router.currentRoute.value.name === 'login' && decision.route !== FALLBACK_ROUTE) {
      setPendingRoute(decision.route)
    }
  } catch (err: unknown) {
    log.error(
      'Failed to navigate from notification tap',
      err instanceof Error ? { message: err.message } : { message: String(err) },
    )
    setPendingRoute(decision.route)
  }
}

/**
 * Platform strategy:
 * - Android: use @capacitor/push-notifications. The plugin already returns an
 *   FCM token (Firebase SDK is baked into Android plugin builds via
 *   google-services.json), so behavior is unchanged from the pre-iOS setup.
 * - iOS: use @capacitor-firebase/messaging. The built-in @capacitor/push-notifications
 *   returns raw APNs tokens on iOS, which the backend's firebase-admin sender
 *   can't use. The Firebase Messaging plugin handles APNs→FCM token exchange
 *   and returns an FCM token that the backend can send to.
 */
export default boot(async ({ router }) => {
  if (!Capacitor.isNativePlatform()) {
    log.info('Not a native platform, skipping push notification setup')
    return
  }

  const store = useNotificationStore()
  const platform = Capacitor.getPlatform() as 'ios' | 'android'

  async function sendTokenToBackend(token: string) {
    try {
      await api.post('/notifications/token', { token, platform })
      log.info('FCM token registered with backend')
    } catch (err: unknown) {
      log.error(
        'Failed to register FCM token with backend',
        err instanceof Error ? { message: err.message } : { message: String(err) },
      )
    }
  }

  // Fase 215 (D-17): con la app abierta llega una push: se actualiza el número de la campana. No se
  // muestra nada (D-29). Sin sesión no hay bandeja que consultar.
  function refreshInboxCount(): void {
    if (useAuthStore().isAuthenticated) void useNotificationsInboxStore().refreshCount()
  }

  function handleTapNavigation(
    data: Record<string, string> | undefined,
    notificationId: string | undefined,
  ) {
    const route = resolveTapRoute(data)
    log.info('Notification tapped', { route, notificationId })

    // Report opened to backend (per D-32)
    if (notificationId) {
      api
        .post(`/notifications/${notificationId}/opened`)
        .catch((err: unknown) =>
          log.error(
            'Failed to report notification opened',
            err instanceof Error ? { message: err.message } : { message: String(err) },
          ),
        )
    }

    // Navigate to target route (per D-28). Sin sesión guarda el destino y va al login
    // (P-13/H-4, modelo boot/deep-links.ts); MiTemplo lo consume al montar tras loguearse.
    void applyTapNavigation({
      route,
      isAuthenticated: useAuthStore().isAuthenticated,
      router,
      setPendingRoute: store.setPendingRoute,
    })
  }

  if (platform === 'android') {
    // ── Android: @capacitor/push-notifications ─────────────────────────────

    await PushNotifications.addListener('registration', async (token) => {
      log.info('FCM token received (android)')
      store.setFcmToken(token.value)
      await sendTokenToBackend(token.value)
    })

    await PushNotifications.addListener('registrationError', (error) => {
      log.warn('Push notification registration failed (android)', { error: error.error })
    })

    await PushNotifications.addListener('pushNotificationReceived', (notification) => {
      log.info('Foreground notification suppressed', { title: notification.title })
      // Per D-29: Do NOT show anything when app is in foreground
      refreshInboxCount()
    })

    await PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
      const data = action.notification.data as Record<string, string> | undefined
      handleTapNavigation(data, data?.notificationId)
    })

    const permResult = await PushNotifications.checkPermissions()
    const status =
      permResult.receive === 'granted'
        ? 'granted'
        : permResult.receive === 'denied'
          ? 'denied'
          : 'prompt'
    store.setPermissionStatus(status)

    if (status === 'granted') {
      try {
        await PushNotifications.register()
      } catch (err: unknown) {
        log.error(
          'Failed to register for push notifications (android)',
          err instanceof Error ? { message: err.message } : { message: String(err) },
        )
      }
    }
  } else if (platform === 'ios') {
    // ── iOS: @capacitor-firebase/messaging ─────────────────────────────────

    await FirebaseMessaging.addListener('tokenReceived', async (event) => {
      log.info('FCM token received (ios)')
      store.setFcmToken(event.token)
      await sendTokenToBackend(event.token)
    })

    await FirebaseMessaging.addListener('notificationReceived', (event) => {
      log.info('Foreground notification suppressed', {
        title: event.notification.title,
      })
      // Per D-29: Do NOT show anything when app is in foreground
      refreshInboxCount()
    })

    await FirebaseMessaging.addListener('notificationActionPerformed', (event) => {
      const data = event.notification.data as Record<string, string> | undefined
      handleTapNavigation(data, data?.notificationId)
    })

    const permResult = await FirebaseMessaging.checkPermissions()
    const status =
      permResult.receive === 'granted'
        ? 'granted'
        : permResult.receive === 'denied'
          ? 'denied'
          : 'prompt'
    store.setPermissionStatus(status)

    // Token delivery is handled exclusively via the `tokenReceived` listener
    // above. Calling getToken() here races APNs registration and throws on
    // fresh boots; the listener fires reliably once the APNs→FCM exchange
    // completes, so the eager fetch is redundant.
  }
})

// deploy: fase 193 comunicaciones (fix de tests de tenancy en el mismo push)
