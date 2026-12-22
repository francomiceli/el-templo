/**
 * Estado y acciones del video en Compartir (fase 229, plan 08). Sin pantalla: la pantalla (plan 09)
 * solo muestra lo que dejan estos refs. Ninguna acción rechaza: toda falla termina en un aviso
 * (`notice`) y el alumno sigue con foto o fondo. El video nunca entra como datos: solo rutas; el
 * cuadro de vista previa (JPEG) y el sticker (PNG) son imágenes fijas.
 *
 * Todo lo que toca el teléfono entra por `ShareVideoDeps`, para probar sin plugin.
 */
import { ref } from 'vue'
import type { Ref } from 'vue'
import type { PluginListenerHandle } from '@capacitor/core'
import { ensureCameraPermission } from 'src/utils/camera-permission'
import { createLogger } from 'src/utils/logger'
import { clearVideoCache, readPoster, writeSticker } from './video-cache'
import { SHARE_COPY } from './share-copy'
import { videoErrorNotice } from './video-errors'
import type { VideoNotice } from './video-errors'
import { TemploVideo, videoSupported } from './video-plugin'
import {
  VIDEO_COMPOSE_GRACE_MS,
  VIDEO_COMPOSE_TIMEOUT_MS,
  VIDEO_MAX_MS,
  VIDEO_MAX_SECONDS,
  clampPercent,
  isComposedVideo,
  isPickedVideo,
  videoErrorCodeOf,
} from './video-types'
import type { ComposedVideo, PickedVideo, TemploVideoPlugin, VideoErrorCode } from './video-types'

const log = createLogger('useShareVideo')

type TimerHandle = ReturnType<typeof setTimeout>

export interface ShareVideoDeps {
  supported(): boolean
  /** Sin lo de la fase 232: la galería única y el guardado del sticker van por otro lado. */
  plugin: Omit<TemploVideoPlugin, 'pickMedia' | 'saveImage'>
  ensureCamera(): Promise<boolean>
  writeSticker(blob: Blob): Promise<string>
  readPoster(path: string): Promise<string>
  clearCache(): Promise<void>
  now(): number
  setTimer(fn: () => void, ms: number): TimerHandle
  clearTimer(handle: TimerHandle): void
}

async function defaultEnsureCamera(): Promise<boolean> {
  const cam: typeof import('@capacitor/camera') = await import('@capacitor/camera')
  return ensureCameraPermission(cam.Camera, log)
}

function defaultDeps(): ShareVideoDeps {
  return {
    supported: videoSupported,
    plugin: TemploVideo,
    ensureCamera: defaultEnsureCamera,
    writeSticker,
    readPoster,
    clearCache: clearVideoCache,
    now: () => Date.now(),
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (handle) => clearTimeout(handle),
  }
}

export interface UseShareVideo {
  video: Ref<PickedVideo | null>
  poster: Ref<string | null>
  picking: Ref<boolean>
  building: Ref<boolean>
  percent: Ref<number>
  notice: Ref<VideoNotice | null>
  supported: boolean
  pickFromGallery(): Promise<boolean>
  record(): Promise<boolean>
  adopt(picked: PickedVideo): Promise<boolean>
  fail(code: VideoErrorCode): void
  lost(): void
  build(sticker: Blob): Promise<ComposedVideo | null>
  cancelBuild(): Promise<void>
  clear(): void
  cleanup(): void
}

export function useShareVideo(overrides: Partial<ShareVideoDeps> = {}): UseShareVideo {
  const deps: ShareVideoDeps = { ...defaultDeps(), ...overrides }
  const supported = safeSupported(deps)

  const video = ref<PickedVideo | null>(null)
  const poster = ref<string | null>(null)
  const picking = ref(false)
  const building = ref(false)
  const percent = ref(0)
  const notice = ref<VideoNotice | null>(null)
  // Cada `clear()`/`cleanup()` suma uno: lo que llega de una generación vieja se descarta.
  let generation = 0
  // «Cancelar» tocado antes de que el plugin tenga algo que cancelar (escribiendo el sticker).
  let cancelAsked = false

  function fail(code: VideoErrorCode): void {
    log.warn('video con aviso', { code })
    const next = videoErrorNotice(code)
    if (next) notice.value = next
  }

  /** El video no volvió tras el reinicio de la app: el alumno lo elige de nuevo. */
  function lost(): void {
    log.warn('video perdido tras el reinicio')
    notice.value = { tone: 'info', text: SHARE_COPY.videoLost }
  }

  async function safeCancel(): Promise<void> {
    try {
      await deps.plugin.cancel()
    } catch (err: unknown) {
      log.warn('cancel falló', { code: videoErrorCodeOf(err) })
    }
  }

  /** Lee el cuadro y deja el video elegido. Devuelve false (con aviso) si algo no sirve. */
  async function accept(raw: unknown, mine: number): Promise<boolean> {
    if (mine !== generation) return false
    if (!isPickedVideo(raw)) {
      fail('UNREADABLE')
      return false
    }
    let frame: string
    try {
      frame = await deps.readPoster(raw.posterPath)
    } catch (err: unknown) {
      if (mine === generation) {
        log.warn('no se pudo leer el cuadro', { err: err instanceof Error ? err.name : 'unknown' })
        fail('UNREADABLE')
      }
      return false
    }
    if (mine !== generation) return false
    video.value = raw
    poster.value = frame
    notice.value = null
    return true
  }

  async function acquire(run: () => Promise<unknown>): Promise<boolean> {
    if (!supported || picking.value || building.value) return false
    const mine = generation
    picking.value = true
    try {
      return await accept(await run(), mine)
    } catch (err: unknown) {
      if (mine === generation) fail(videoErrorCodeOf(err))
      return false
    } finally {
      if (mine === generation) picking.value = false
    }
  }

  function pickFromGallery(): Promise<boolean> {
    return acquire(() => deps.plugin.pickVideo())
  }

  /** Sin cámara no hay nada que pedir: se avisa antes de molestar con el permiso. Si no se sabe, se sigue. */
  async function hasCamera(): Promise<boolean> {
    try {
      const info = await deps.plugin.isAvailable()
      return info.canRecord !== false
    } catch {
      return true
    }
  }

  function record(): Promise<boolean> {
    return acquire(async () => {
      if (!(await hasCamera())) throw { code: 'NO_CAMERA' }
      if (!(await deps.ensureCamera())) throw { code: 'PERMISSION' }
      return deps.plugin.recordVideo({ maxSeconds: VIDEO_MAX_SECONDS })
    })
  }

  function adopt(picked: PickedVideo): Promise<boolean> {
    return acquire(() => Promise.resolve(picked))
  }

  async function build(sticker: Blob): Promise<ComposedVideo | null> {
    if (!supported || video.value === null || building.value) return null
    const mine = generation
    const source = video.value.source
    building.value = true
    cancelAsked = false
    percent.value = 0
    notice.value = null
    const started = deps.now()
    let handle: PluginListenerHandle | null = null
    let timer: TimerHandle | null = null
    try {
      let stickerPath: string
      try {
        stickerPath = await deps.writeSticker(sticker)
      } catch (err: unknown) {
        // Escribir en la caché no es un tema de permisos del alumno: aviso genérico.
        log.warn('no se pudo escribir el sticker', {
          err: err instanceof Error ? err.name : 'unknown',
        })
        if (mine === generation) fail('FAILED')
        return null
      }
      handle = await deps.plugin.addListener('progress', (event) => {
        if (mine === generation) percent.value = clampPercent(event.percent)
      })
      // El alumno canceló mientras se preparaba: no se arma nada (el plugin aún no tenía qué cortar).
      if (cancelAsked) return null
      const clock = new Promise<'timeout'>((resolve) => {
        timer = deps.setTimer(
          () => resolve('timeout'),
          VIDEO_COMPOSE_TIMEOUT_MS + VIDEO_COMPOSE_GRACE_MS,
        )
      })
      const composing = deps.plugin.compose({
        source,
        stickerPath,
        maxDurationMs: VIDEO_MAX_MS,
        timeoutMs: VIDEO_COMPOSE_TIMEOUT_MS,
      })
      // Si gana el reloj, un rechazo tardío del plugin no debe quedar sin atender.
      composing.catch(() => undefined)
      const first = await Promise.race([composing, clock])
      if (first === 'timeout') {
        void safeCancel()
        if (mine === generation) fail('TIMEOUT')
        return null
      }
      if (mine !== generation) return null
      if (!isComposedVideo(first)) {
        fail('FAILED')
        return null
      }
      log.info('video armado', { ms: deps.now() - started })
      return first
    } catch (err: unknown) {
      if (mine === generation) fail(videoErrorCodeOf(err))
      return null
    } finally {
      if (timer !== null) deps.clearTimer(timer)
      if (handle !== null) {
        try {
          await handle.remove()
        } catch {
          // El listener ya no importa: seguir.
        }
      }
      if (mine === generation) building.value = false
    }
  }

  async function cancelBuild(): Promise<void> {
    if (building.value) cancelAsked = true
    await safeCancel()
  }

  function reset(): void {
    generation += 1
    video.value = null
    poster.value = null
    picking.value = false
    building.value = false
    percent.value = 0
    notice.value = null
  }

  function clear(): void {
    reset()
  }

  function cleanup(): void {
    const wasBuilding = building.value
    reset()
    if (wasBuilding) void safeCancel()
    void Promise.resolve()
      .then(() => deps.clearCache())
      .catch((err: unknown) => {
        log.warn('clearCache falló', { err: err instanceof Error ? err.name : 'unknown' })
      })
  }

  return {
    video,
    poster,
    picking,
    building,
    percent,
    notice,
    supported,
    pickFromGallery,
    record,
    adopt,
    fail,
    lost,
    build,
    cancelBuild,
    clear,
    cleanup,
  }
}

function safeSupported(deps: ShareVideoDeps): boolean {
  try {
    return deps.supported()
  } catch {
    return false
  }
}
