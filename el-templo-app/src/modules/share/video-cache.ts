/**
 * Caché del video en Compartir (fase 229, plan 08). Único archivo del video que toca
 * `@capacitor/filesystem`: escribe el sticker (PNG), lee el cuadro de vista previa (JPEG) y borra
 * lo que dejó el plugin. El video en sí nunca pasa por acá: solo viajan rutas.
 */
import { Capacitor } from '@capacitor/core'
import { blobToBase64 } from 'src/utils/blob-io'
import { createLogger } from 'src/utils/logger'
import { TemploVideo } from './video-plugin'
import { VIDEO_STICKER_PATH } from './video-types'

const log = createLogger('video-cache')

/** Importación dinámica única del plugin de archivos (una app vieja puede no traerlo). */
function loadFs() {
  return import('@capacitor/filesystem')
}

/** Escribe el sticker en la caché y devuelve su `uri`. */
export async function writeSticker(blob: Blob): Promise<string> {
  const data = await blobToBase64(blob)
  const fsMod = await loadFs()
  const written = await fsMod.Filesystem.writeFile({
    path: VIDEO_STICKER_PATH,
    data,
    directory: fsMod.Directory.Cache,
    recursive: true,
  })
  return written.uri
}

/** El plugin devuelve `file://`; esto es un cinturón de seguridad para iOS. */
export function normalizeFileUri(path: string): string {
  return path.startsWith('file://') ? path : `file://${path}`
}

/** Lee el cuadro de vista previa que dejó el plugin y lo devuelve como data URL JPEG. */
export async function readPoster(path: string): Promise<string> {
  const fsMod = await loadFs()
  const read = await fsMod.Filesystem.readFile({ path: normalizeFileUri(path) })
  const data = read.data
  if (typeof data !== 'string' || data.length === 0) throw new Error('cuadro vacío')
  return `data:image/jpeg;base64,${data}`
}

/** Borra el sticker y la carpeta del plugin. Nunca rechaza; en web no hace nada. */
export async function clearVideoCache(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  try {
    const fsMod = await loadFs()
    await fsMod.Filesystem.deleteFile({
      path: VIDEO_STICKER_PATH,
      directory: fsMod.Directory.Cache,
    })
  } catch (err: unknown) {
    log.debug('sin sticker para borrar', { err: err instanceof Error ? err.name : 'unknown' })
  }
  try {
    await TemploVideo.clearCache()
  } catch (err: unknown) {
    log.warn('no se pudo limpiar la caché del video', {
      err: err instanceof Error ? err.name : 'unknown',
    })
  }
}
