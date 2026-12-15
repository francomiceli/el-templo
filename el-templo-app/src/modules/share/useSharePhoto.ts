import { ref } from 'vue'
import { Capacitor } from '@capacitor/core'
import { ensureCameraPermission } from 'src/utils/camera-permission'
import { loadImage, releaseImage } from 'src/utils/canvas-compose'
import { photoFailureCause } from 'src/utils/photo-failure'
import { photoErrorMessage } from 'src/utils/photo-messages'
import { createLogger } from 'src/utils/logger'
import { SHARE_COPY } from './share-copy'
import type { RestoredPhoto } from './share-resume'

// Fase 223 (plan 11): la foto opcional de la pieza para compartir (D-12, D-13, D-33).
//
// Reglas que este archivo cumple (amenazas T-223-45..47):
//  - D-12: la foto sale de la cámara o de la galería del teléfono. NO se usa la foto de perfil.
//  - D-13: la foto no sale del teléfono. Este archivo no hace ningún pedido de red, no usa un
//    store y no escribe en ningún almacenamiento: vive en memoria (`photo`) mientras la pantalla
//    está abierta y `cleanup()` la suelta.
//  - D-33: se achica antes de guardarla (lado mayor de 1920 px como máximo, JPEG 0,85), así que
//    una foto de varios megas no cuelga un teléfono viejo. En la web además se rechaza lo que
//    pesa más de 15 MB.
//  - Los logs llevan solo la etapa y el nombre o el texto corto del error. Nunca la foto (ni
//    entera ni recortada).

type CameraModule = typeof import('@capacitor/camera')

/** Lado mayor de la foto que se guarda en memoria: sobra para un lienzo de 1080 x 1920. */
export const SHARE_PHOTO_MAX_SIDE = 1920
/** Calidad JPEG de la foto reducida en la web. */
export const SHARE_PHOTO_QUALITY = 0.85
/** Tope de peso del archivo en la web. */
export const SHARE_PHOTO_MAX_BYTES = 15 * 1024 * 1024

/** De dónde salió la foto: solo para los logs. */
type PhotoFrom = 'camera' | 'photos' | 'file'

/** Medidas de la foto reducida, sin agrandar nunca. Puro. */
export function fitWithin(
  width: number,
  height: number,
  maxSide: number,
): { width: number; height: number } {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error('La imagen no tiene medidas válidas')
  }
  const longest = Math.max(width, height)
  if (longest <= maxSide) return { width, height }
  const scale = maxSide / longest
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

export function useSharePhoto() {
  const log = createLogger('useSharePhoto')

  /** Data URL JPEG de la foto elegida, o null. Solo en memoria. */
  const photo = ref<string | null>(null)
  const picking = ref(false)
  const error = ref<string | null>(null)
  const isNative = Capacitor.isNativePlatform()

  /** Sube con cada `cleanup()`: una foto que llega después de salir de la pantalla se descarta. */
  let generation = 0

  /**
   * Cámara o galería del sistema (solo nativo). `true` si quedó una foto; `false` si el alumno
   * canceló (no es un error: queda como estaba) o si algo falló (con `error`). Nunca el selector
   * "Prompt" del plugin: su hoja viene en inglés.
   */
  async function pickNative(which: 'camera' | 'photos'): Promise<boolean> {
    error.value = null
    if (!isNative || picking.value) return false
    picking.value = true
    const mine = generation
    try {
      let cam: CameraModule
      try {
        cam = await import('@capacitor/camera')
      } catch (err: unknown) {
        log.error('camera plugin unavailable', {
          stage: 'plugin',
          from: which,
          ...photoFailureCause(err),
        })
        error.value = photoErrorMessage({ response: { status: 400 } })
        return false
      }
      const { Camera, CameraResultType, CameraSource } = cam

      if (which === 'camera' && !(await ensureCameraPermission(Camera, log))) {
        error.value = photoErrorMessage({ code: 'PERMISSION' })
        return false
      }

      try {
        const result = await Camera.getPhoto({
          source: which === 'camera' ? CameraSource.Camera : CameraSource.Photos,
          resultType: CameraResultType.Base64,
          quality: 85,
          width: SHARE_PHOTO_MAX_SIDE,
          height: SHARE_PHOTO_MAX_SIDE,
          correctOrientation: true,
          saveToGallery: false,
        })
        if (!result.base64String) {
          log.error('getPhoto returned no image', { stage: 'empty', from: which })
          error.value = photoErrorMessage({ response: { status: 400 } })
          return false
        }
        if (mine !== generation) return false
        photo.value = `data:image/jpeg;base64,${result.base64String}`
        return true
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err)
        // Cancelar la cámara o la galería no es un error.
        if (/cancel/i.test(message)) return false
        if (/denied|permission/i.test(message)) {
          error.value = photoErrorMessage({ code: 'PERMISSION' })
          return false
        }
        log.error('getPhoto failed', { stage: 'pick', from: which, ...photoFailureCause(err) })
        error.value = photoErrorMessage({ response: { status: 400 } })
        return false
      }
    } finally {
      picking.value = false
    }
  }

  function pickFromCamera(): Promise<boolean> {
    return pickNative('camera')
  }

  function pickFromGallery(): Promise<boolean> {
    return pickNative('photos')
  }

  /**
   * Web: archivo elegido en un `<input type="file">`. Rechaza lo que no es una imagen o pesa más
   * de 15 MB, y deja la foto reducida como data URL JPEG. `true` si quedó una foto.
   */
  async function pickFromFile(file: File): Promise<boolean> {
    error.value = null
    if (picking.value) return false
    if (!file.type.startsWith('image/')) {
      error.value = photoErrorMessage({ code: 'DECODE' })
      return false
    }
    if (file.size > SHARE_PHOTO_MAX_BYTES) {
      error.value = photoErrorMessage({ response: { status: 400 } })
      return false
    }
    picking.value = true
    const mine = generation
    const url = URL.createObjectURL(file)
    let img: HTMLImageElement | null = null
    try {
      img = await loadImage(url)
      const { width, height } = fitWithin(img.naturalWidth, img.naturalHeight, SHARE_PHOTO_MAX_SIDE)
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('El canvas no tiene contexto 2d')
      ctx.drawImage(img, 0, 0, width, height)
      if (mine !== generation) return false
      photo.value = canvas.toDataURL('image/jpeg', SHARE_PHOTO_QUALITY)
      return true
    } catch (err: unknown) {
      // Solo la etapa y el nombre del error: nada que pueda llevar la foto.
      log.warn('share photo prepare failed', {
        stage: 'prepare',
        from: 'file' satisfies PhotoFrom,
        error: err instanceof Error ? err.name : 'unknown',
      })
      error.value = photoErrorMessage({ code: 'DECODE' })
      return false
    } finally {
      releaseImage(img)
      URL.revokeObjectURL(url)
      picking.value = false
    }
  }

  /**
   * Lo que pasó con la foto que se estaba eligiendo cuando el teléfono cerró la app (ver
   * `share-resume.ts`). Si llegó, queda como cualquier otra: solo en memoria. Si el alumno había
   * cancelado no cambia nada, y si se perdió queda el aviso para que la elija otra vez.
   */
  function adopt(restored: RestoredPhoto): void {
    if (restored.kind === 'canceled') return
    if (restored.kind === 'photo') {
      error.value = null
      photo.value = restored.dataUrl
      return
    }
    error.value = SHARE_COPY.photoLost
  }

  /** Saca la foto elegida. */
  function clear(): void {
    photo.value = null
    error.value = null
  }

  /** Suelta la foto al salir de la pantalla. */
  function cleanup(): void {
    generation += 1
    photo.value = null
    error.value = null
    picking.value = false
  }

  return {
    photo,
    picking,
    error,
    isNative,
    pickFromCamera,
    pickFromGallery,
    pickFromFile,
    adopt,
    clear,
    cleanup,
  }
}
