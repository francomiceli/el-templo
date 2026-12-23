import { boot } from 'quasar/wrappers'
import type { Router } from 'vue-router'
import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { useAuthStore } from 'src/stores/useAuthStore'
import { useSharePieceStore } from 'src/stores/useSharePieceStore'
import {
  isVideoSource,
  keepsCache,
  offerRestoredMedia,
  offerRestoredPhoto,
  offerRestoredVideo,
  restoredMediaOf,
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
 * pieza. Lo elegido solo se recupera en Android: Capacitor lo entrega por el evento
 * `appRestoredResult` de `@capacitor/app` (lo retiene hasta que alguien lo escucha). Vale para la
 * cámara de fotos, el video (`video-camera`, `video-gallery`) y la galería única (`media`); en estos
 * tres últimos la caché del plugin se conserva (`keepsCache`). La galería vieja de fotos y el iPhone
 * no devuelven nada: el alumno lo elige otra vez.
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

/**
 * Android devuelve lo elegido por `appRestoredResult`; si no se puede escuchar, se avisa que se
 * perdió.
 */
async function expectRestored<T>(
  parse: (event: unknown) => T | null,
  offer: (restored: T) => void,
  lost: T,
): Promise<void> {
  try {
    await App.addListener('appRestoredResult', (event) => {
      const restored = parse(event)
      // Resultados de otros plugins o métodos: no son lo que se esperaba, se ignoran.
      if (restored !== null) offer(restored)
    })
  } catch (err: unknown) {
    log.warn('No se pudo escuchar lo que se estaba eligiendo', { err: messageOf(err) })
    offer(lost)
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
  // La caché del video se borra DESPUÉS de leer el punto: si hay algo por recuperar (un video, o lo
  // elegido en la galería única), no se toca.
  const recovering = point !== null && keepsCache(point.source)
  if (!recovering) dropVideoCache()
  if (point === null) return
  // Sin sesión no hay a quién devolverle la pieza (ya quedó borrada al leerla).
  if (!useAuthStore().isAuthenticated) return

  useSharePieceStore().resume(point.piece)
  log.info('Volviendo a Compartir tras el reinicio de la app', {
    source: point.source,
    kind: point.piece.key.kind,
  })

  const android = Capacitor.getPlatform() === 'android'
  if (point.source === 'media') {
    if (android) {
      await expectRestored(restoredMediaOf, offerRestoredMedia, { kind: 'lost' })
    } else {
      offerRestoredMedia({ kind: 'lost' })
    }
  } else if (isVideoSource(point.source)) {
    if (point.source === 'video-export') {
      offerRestoredVideo({ kind: 'export-failed' })
    } else if (android) {
      await expectRestored(restoredVideoOf, offerRestoredVideo, { kind: 'lost' })
    } else {
      offerRestoredVideo({ kind: 'lost' })
    }
  } else if (android && point.source === 'camera') {
    await expectRestored(restoredPhotoOf, offerRestoredPhoto, { kind: 'lost' })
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
