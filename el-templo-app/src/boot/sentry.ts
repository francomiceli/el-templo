import { boot } from 'quasar/wrappers'
import * as Sentry from '@sentry/vue'
import { watch } from 'vue'
import { NETWORK_ERROR_MESSAGE } from 'src/utils/network-error'
import { getAppVersion } from 'src/utils/app-version'
import { applySentryUserContext } from 'src/utils/sentry-context'
import { useUserStore } from 'src/stores/useUserStore'
import { useCaminoStore } from 'src/stores/useCaminoStore'

const IGNORED_ERRORS = [
  'Importing a module script failed',
  'Failed to fetch dynamically imported module',
  'Unable to preload CSS',
  'Load failed',
  'NetworkError when attempting to fetch resource',
  'ResizeObserver loop',
  'Script error.',
  'The play() request was interrupted',
  // iOS/WKWebView equivalent of the above: html5-qrcode's internal video.play()
  // rejects with this AbortError when the user navigates away from /check-in
  // before the camera stream starts. Benign teardown race, not a real failure.
  'The operation was aborted',
]

const DENY_URLS = [
  /extensions\//i,
  /^chrome-extension:\/\//i,
  /^moz-extension:\/\//i,
  /^safari-extension:\/\//i,
  // Scripts que inyecta el navegador interno de Instagram/Facebook al abrir un
  // link (p.ej. iabjs://navigation_performance_logger_android tira "Java object
  // is gone" al cerrar la vista). No es código nuestro.
  /^iabjs:\/\//i,
]

function shouldDropEvent(event: Sentry.ErrorEvent): boolean {
  const message = event.exception?.values?.[0]?.value || event.message || ''
  if (IGNORED_ERRORS.some((ignored) => message.includes(ignored))) return true

  const frames = event.exception?.values?.[0]?.stacktrace?.frames || []
  if (frames.some((f) => f.filename && DENY_URLS.some((re) => re.test(f.filename!)))) return true

  // Cortes de conexión del cliente: los stores loguean el fallo con
  // `createLogger().error()`, que llega como captureMessage con el detalle de
  // red en `extra` (p.ej. `{ error: 'Error de red…' }`). No es un bug de la app
  // sino falta de internet del alumno, y esas llamadas son fail-open, así que
  // no reportamos. Se escanea todo `extra` porque distintos call-sites usan
  // claves distintas (`error`, a veces junto a `avisoId`/`type`).
  const extraValues = Object.values(event.extra ?? {})
  if (extraValues.some((v) => typeof v === 'string' && v.includes(NETWORK_ERROR_MESSAGE))) {
    return true
  }

  return false
}

export default boot(({ app, router }) => {
  const dsn = import.meta.env.VITE_SENTRY_DSN
  if (!dsn) return

  Sentry.init({
    app,
    dsn,
    environment: import.meta.env.VITE_APP_ENVIRONMENT || import.meta.env.MODE,
    integrations: [Sentry.browserTracingIntegration({ router })],
    // Solo usamos Sentry para ERRORES, no para performance/traces. La app de
    // alumnos es la que más spans genera (cada navegación traza); al 0.2 la
    // cuota mensual de spans se consumía en días. Se baja a una muestra fina
    // (los errores son cuota aparte y no se ven afectados).
    tracesSampleRate: import.meta.env.PROD ? 0.02 : 1.0,
    beforeSend(event) {
      if (shouldDropEvent(event)) return null
      return event
    },
  })

  // Fase 228 (228-21, T-17, R-07): usuario (solo id), versión de la app y etiquetas `camino` / `primer_mes`
  // para filtrar los errores de los alumnos nuevos. Mejor esfuerzo: nada de esto puede frenar la app, y la
  // versión (async) llega cuando llega sin bloquear el arranque. La versión va como etiqueta `app_version`
  // y NO como `release`, porque `Sentry.init` es sincrónico y no hay una versión de build confiable.
  try {
    const userStore = useUserStore()
    const caminoStore = useCaminoStore()
    let appVersion: string | null = null
    const sync = (): void =>
      applySentryUserContext(userStore.profile ?? null, {
        sentry: Sentry,
        appVersion,
        card: caminoStore.state?.card ?? null,
      })
    watch([() => userStore.profile, () => caminoStore.state?.card], sync, { immediate: true })
    getAppVersion()
      .then((v) => {
        appVersion = v
        sync()
      })
      .catch(() => {
        // Sin versión, el resto de las etiquetas igual se ponen. No se loguea: el logger reporta a Sentry.
      })
  } catch {
    // Sentry no puede romper el arranque.
  }
})
