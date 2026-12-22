import { boot } from 'quasar/wrappers'
import type { Router } from 'vue-router'
import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { useAuthStore } from 'src/stores/useAuthStore'
import { useSharePieceStore } from 'src/stores/useSharePieceStore'
import {
  isVideoSource,
  offerRestoredPhoto,
  offerRestoredVideo,
  restoredPhotoOf,
  restoredVideoOf,
  takeResumePoint,
} from 'src/modules/share/share-resume'
import { clearVideoCache } from 'src/modules/share/video-cache'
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
function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

/** Borra lo que quedó del video, sin frenar el arranque: ni espera ni rechaza. */
function dropVideoCache(): void {
  try {
    void clearVideoCache().catch((err: unknown) => {
      log.warn('No se pudo limpiar la caché del video', { err: messageOf(err) })
    })
  } catch (err: unknown) {
    log.warn('No se pudo limpiar la caché del video', { err: messageOf(err) })
  }
}

/** Android devuelve el video por `appRestoredResult`; si no se puede escuchar, se avisa que se perdió. */
async function expectRestoredVideo(): Promise<void> {
  try {
    await App.addListener('appRestoredResult', (event) => {
      const restored = restoredVideoOf(event)
      // Resultados de otros plugins: no son el video, se ignoran.
      if (restored !== null) offerRestoredVideo(restored)
    })
  } catch (err: unknown) {
    log.warn('No se pudo escuchar el video recuperado', { err: messageOf(err) })
    offerRestoredVideo({ kind: 'lost' })
  }
}

export default boot(async ({ router }) => {
  if (!Capacitor.isNativePlatform()) return

  try {
    await resumeShare(router)
  } catch (err: unknown) {
    // El arranque nunca falla por volver a Compartir.
    log.warn('No se pudo retomar Compartir', { err: messageOf(err) })
  }
})

async function resumeShare(router: Router): Promise<void> {
  const point = await takeResumePoint()
  // La caché del video se borra DESPUÉS de leer el punto: si hay un video por recuperar, no se toca.
  const recovering =
    point !== null && (point.source === 'video-camera' || point.source === 'video-gallery')
  if (!recovering) dropVideoCache()
  if (point === null) return
  // Sin sesión no hay a quién devolverle la pieza (ya quedó borrada al leerla).
  if (!useAuthStore().isAuthenticated) return

  useSharePieceStore().resume(point.piece)
  log.info('Volviendo a Compartir tras el reinicio de la app', {
    source: point.source,
    kind: point.piece.key.kind,
  })

  if (isVideoSource(point.source)) {
    if (point.source === 'video-export') {
      offerRestoredVideo({ kind: 'export-failed' })
    } else if (Capacitor.getPlatform() === 'android') {
      await expectRestoredVideo()
    } else {
      offerRestoredVideo({ kind: 'lost' })
    }
  } else if (Capacitor.getPlatform() === 'android' && point.source === 'camera') {
    try {
      await App.addListener('appRestoredResult', (event) => {
        const restored = restoredPhotoOf(event)
        // Resultados de otros plugins: no son la foto, se ignoran.
        if (restored !== null) offerRestoredPhoto(restored)
      })
    } catch (err: unknown) {
      log.warn('No se pudo escuchar la foto recuperada', { err: messageOf(err) })
      offerRestoredPhoto({ kind: 'lost' })
    }
  } else {
    offerRestoredPhoto({ kind: 'lost' })
  }

  void router
    .isReady()
    .then(() => router.push({ name: 'compartir' }))
    .catch((err: unknown) => {
      log.warn('No se pudo volver a Compartir', { err: messageOf(err) })
    })
}
