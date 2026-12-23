/**
 * La galería única (fotos y videos, D-09) y el guardado del sticker en las fotos (D-05), fase 232.
 * Sin pantalla: lo elegido entra por `targets`, que son el estado de la foto (`useSharePhoto`) y el
 * del video (`useShareVideo`), así que queda en los mismos estados que ya usa Compartir. Ninguna
 * acción rechaza.
 *
 * La foto se lee a memoria apenas llega: el archivo del plugin se reutiliza (la elección siguiente
 * lo sobrescribe y, si falla, lo borra), así que la ruta no se guarda nunca. Una elección cancelada
 * o fallida no toca la foto ni el video que el alumno ya tenía.
 *
 * Lo que falla en la galería queda en `failed` y no como aviso del video: puede haber sido una foto,
 * y no hay nada para reintentar. Los avisos propios de `video.adopt` siguen siendo del video.
 *
 * Sin red (CapacitorHttp rompe los Blob) y sin registrar nada: el sticker no suma Aura.
 */
import { ref } from 'vue'
import type { Ref } from 'vue'
import { createLogger } from 'src/utils/logger'
import type { RestoredMedia, RestoredPhoto } from './share-resume'
import { readPoster, writeStickerForPhotos } from './video-cache'
import { TemploVideo, videoSupported } from './video-plugin'
import { isPickedPhoto, isPickedVideo, mediaFeaturesOf, videoErrorCodeOf } from './video-types'
import type { MediaFeatures, PickedVideo, TemploVideoPlugin } from './video-types'

const log = createLogger('useShareMedia')

/** Nombre con el que queda el PNG en las fotos del teléfono. */
const STICKER_NAME = 'el-templo-sticker'

/** `'unsupported'`: app instalada sin la galería única; la pantalla usa los dos caminos de antes. */
export type PickResult = 'photo' | 'video' | 'none' | 'unsupported'
export type StickerResult = 'saved' | 'permission' | 'failed'

export interface ShareMediaTargets {
  photo: { adopt(restored: RestoredPhoto): void }
  video: { adopt(picked: PickedVideo): Promise<boolean> }
}

export interface ShareMediaDeps {
  supported(): boolean
  plugin: Pick<TemploVideoPlugin, 'isAvailable' | 'pickMedia' | 'saveImage'>
  /** Lee un JPEG de la caché como data URL. */
  readPhoto(path: string): Promise<string>
  writeSticker(blob: Blob): Promise<string>
}

export interface UseShareMedia {
  features: Ref<MediaFeatures>
  /** Cuando ya se sabe qué puede este teléfono. Nunca rechaza. */
  ready: Promise<void>
  picking: Ref<boolean>
  saving: Ref<boolean>
  lost: Ref<boolean>
  /** La galería no devolvió nada que sirva. Se apaga con `pick()` y con `cleanup()`. */
  failed: Ref<boolean>
  pick(): Promise<PickResult>
  adoptRestored(restored: RestoredMedia): Promise<void>
  saveSticker(blob: Blob): Promise<StickerResult>
  cleanup(): void
}

function defaultDeps(): ShareMediaDeps {
  return {
    supported: videoSupported,
    plugin: TemploVideo,
    readPhoto: readPoster,
    writeSticker: writeStickerForPhotos,
  }
}

function errorName(err: unknown): string {
  return err instanceof Error ? err.name : 'unknown'
}

export function useShareMedia(
  targets: ShareMediaTargets,
  overrides: Partial<ShareMediaDeps> = {},
): UseShareMedia {
  const deps: ShareMediaDeps = { ...defaultDeps(), ...overrides }

  const features = ref<MediaFeatures>({ pickMedia: false, saveImage: false })
  const picking = ref(false)
  const saving = ref(false)
  const lost = ref(false)
  const failed = ref(false)
  // Cada `cleanup()` suma uno: lo que llega de una generación vieja se descarta.
  let generation = 0
  // El guardado en curso: un segundo toque recibe su resultado, sin escribir otra vez.
  let savingNow: Promise<StickerResult> | null = null

  async function detect(): Promise<void> {
    const mine = generation
    try {
      // Preguntar por `isAvailable` es lo único que distingue a las apps instaladas sin lo nuevo.
      if (!deps.supported()) return
      const info = await deps.plugin.isAvailable()
      if (mine === generation) features.value = mediaFeaturesOf(info)
    } catch (err: unknown) {
      log.warn('no se pudo saber qué puede el teléfono', { code: videoErrorCodeOf(err) })
    }
  }

  const ready = detect()

  /** Lee la foto a memoria. `null` si no se pudo. */
  async function readPhoto(path: string): Promise<string | null> {
    try {
      return await deps.readPhoto(path)
    } catch (err: unknown) {
      log.warn('no se pudo leer la foto', { err: errorName(err) })
      return null
    }
  }

  function markFailed(code: string): void {
    log.warn('no se pudo usar lo elegido en la galería', { code })
    failed.value = true
  }

  async function openLibrary(mine: number): Promise<PickResult> {
    await ready
    if (mine !== generation) return 'none'
    if (!features.value.pickMedia) return 'unsupported'
    let raw: unknown
    try {
      raw = await deps.plugin.pickMedia()
    } catch (err: unknown) {
      const code = videoErrorCodeOf(err)
      // Cancelar la galería no es un error.
      if (mine === generation && code !== 'CANCELED') markFailed(code)
      return 'none'
    }
    if (mine !== generation) return 'none'
    if (isPickedPhoto(raw)) {
      const dataUrl = await readPhoto(raw.photoPath)
      if (mine !== generation) return 'none'
      if (dataUrl === null) {
        markFailed('UNREADABLE')
        return 'none'
      }
      targets.photo.adopt({ kind: 'photo', dataUrl })
      return 'photo'
    }
    if (isPickedVideo(raw)) {
      return (await targets.video.adopt(raw)) ? 'video' : 'none'
    }
    markFailed('UNREADABLE')
    return 'none'
  }

  async function pick(): Promise<PickResult> {
    if (picking.value) return 'none'
    const mine = generation
    picking.value = true
    lost.value = false
    failed.value = false
    try {
      return await openLibrary(mine)
    } finally {
      if (mine === generation) picking.value = false
    }
  }

  async function adoptRestored(restored: RestoredMedia): Promise<void> {
    if (restored.kind === 'canceled') return
    if (restored.kind === 'lost') {
      lost.value = true
      return
    }
    // Con otra elección en curso, lo recuperado llegó tarde: no la pisa.
    if (picking.value) return
    const mine = generation
    picking.value = true
    try {
      if (restored.kind === 'video') {
        await targets.video.adopt(restored.picked)
        return
      }
      const dataUrl = await readPhoto(restored.path)
      if (mine !== generation) return
      if (dataUrl === null) lost.value = true
      else targets.photo.adopt({ kind: 'photo', dataUrl })
    } finally {
      if (mine === generation) picking.value = false
    }
  }

  async function writeAndSave(blob: Blob, mine: number): Promise<StickerResult> {
    await ready
    if (mine !== generation || !features.value.saveImage) return 'failed'
    let path: string
    try {
      path = await deps.writeSticker(blob)
    } catch (err: unknown) {
      // Escribir en la caché no es un tema de permisos del alumno.
      log.warn('no se pudo escribir el sticker', { err: errorName(err) })
      return 'failed'
    }
    if (mine !== generation) return 'failed'
    try {
      const result = await deps.plugin.saveImage({ path, name: STICKER_NAME })
      return result?.saved === true ? 'saved' : 'failed'
    } catch (err: unknown) {
      const code = videoErrorCodeOf(err)
      log.warn('no se pudo guardar el sticker', { code })
      return code === 'PERMISSION' ? 'permission' : 'failed'
    }
  }

  function saveSticker(blob: Blob): Promise<StickerResult> {
    if (savingNow !== null) return savingNow
    const mine = generation
    saving.value = true
    const run = writeAndSave(blob, mine).finally(() => {
      if (mine !== generation) return
      saving.value = false
      savingNow = null
    })
    savingNow = run
    return run
  }

  function cleanup(): void {
    generation += 1
    savingNow = null
    picking.value = false
    saving.value = false
    lost.value = false
    failed.value = false
  }

  return {
    features,
    ready,
    picking,
    saving,
    lost,
    failed,
    pick,
    adoptRestored,
    saveSticker,
    cleanup,
  }
}
