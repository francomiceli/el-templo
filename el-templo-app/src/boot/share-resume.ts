import { boot } from 'quasar/wrappers'
import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { useAuthStore } from 'src/stores/useAuthStore'
import { useSharePieceStore } from 'src/stores/useSharePieceStore'
import {
  offerRestoredPhoto,
  restoredPhotoOf,
  takeResumePoint,
} from 'src/modules/share/share-resume'
import { createLogger } from 'src/utils/logger'

const log = createLogger('ShareResumeBoot')

/**
 * Vuelve a la pantalla de Compartir cuando el teléfono cerró la app con la cámara (o la galería)
 * abierta y la abrió de cero al terminar. Ver `src/modules/share/share-resume.ts`.
 *
 * Si al arrancar hay una pieza anotada y sigue la misma sesión, se vuelve a abrir Compartir con esa
 * pieza. La foto solo se recupera con la cámara de Android: Capacitor la entrega por el evento
 * `appRestoredResult` de `@capacitor/app` (lo retiene hasta que alguien lo escucha). En la galería
 * de Android y en iPhone el teléfono no la devuelve: el alumno la elige otra vez.
 *
 * Va después de `auth` (necesita saber si hay sesión). No espera al router: los boot files corren
 * antes de instalarlo.
 */
export default boot(async ({ router }) => {
  if (!Capacitor.isNativePlatform()) return

  const point = await takeResumePoint()
  if (point === null) return
  // Sin sesión no hay a quién devolverle la pieza (ya quedó borrada al leerla).
  if (!useAuthStore().isAuthenticated) return

  useSharePieceStore().resume(point.piece)
  log.info('Volviendo a Compartir tras el reinicio de la app', {
    source: point.source,
    kind: point.piece.key.kind,
  })

  if (Capacitor.getPlatform() === 'android' && point.source === 'camera') {
    try {
      await App.addListener('appRestoredResult', (event) => {
        const restored = restoredPhotoOf(event)
        // Resultados de otros plugins: no son la foto, se ignoran.
        if (restored !== null) offerRestoredPhoto(restored)
      })
    } catch (err: unknown) {
      log.warn('No se pudo escuchar la foto recuperada', {
        err: err instanceof Error ? err.message : String(err),
      })
      offerRestoredPhoto({ kind: 'lost' })
    }
  } else {
    offerRestoredPhoto({ kind: 'lost' })
  }

  void router
    .isReady()
    .then(() => router.push({ name: 'compartir' }))
    .catch((err: unknown) => {
      log.warn('No se pudo volver a Compartir', {
        err: err instanceof Error ? err.message : String(err),
      })
    })
})
