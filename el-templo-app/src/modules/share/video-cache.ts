/**
 * Caché del video en Compartir (fase 229, plan 08). Único archivo del video que toca
 * `@capacitor/filesystem`: escribe los stickers (PNG: el del video y, desde la 232, el que va a las
 * fotos), lee el cuadro de vista previa o la foto elegida (JPEG) y borra lo que dejó el plugin. El
 * video en sí nunca pasa por acá: solo viajan rutas.
 */
import { Capacitor } from '@capacitor/core'
import { blobToBase64 } from 'src/utils/blob-io'
import { createLogger } from 'src/utils/logger'
import { TemploVideo } from './video-plugin'
import { PHOTOS_STICKER_PATH, VIDEO_STICKER_PATH } from './video-types'

const log = createLogger('video-cache')

/** Importación dinámica única del plugin de archivos (una app vieja puede no traerlo). */
function loadFs() {
  return import('@capacitor/filesystem')
}

async function writeCachePng(path: string, blob: Blob): Promise<string> {
  const data = await blobToBase64(blob)
  const fsMod = await loadFs()
  const written = await fsMod.Filesystem.writeFile({
    path,
    data,
    directory: fsMod.Directory.Cache,
    recursive: true,
  })
  return written.uri
}

/** Escribe el sticker del video en la caché y devuelve su `uri`. */
export function writeSticker(blob: Blob): Promise<string> {
  return writeCachePng(VIDEO_STICKER_PATH, blob)
}

/** Escribe el sticker que se va a guardar en las fotos (`saveImage` lo toma de la caché). */
export function writeStickerForPhotos(blob: Blob): Promise<string> {
  return writeCachePng(PHOTOS_STICKER_PATH, blob)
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

async function deleteCachePng(path: string): Promise<void> {
  try {
    const fsMod = await loadFs()
    await fsMod.Filesystem.deleteFile({ path, directory: fsMod.Directory.Cache })
  } catch (err: unknown) {
    log.debug('sin sticker para borrar', { err: err instanceof Error ? err.name : 'unknown' })
  }
}

/** Borra los stickers y la carpeta del plugin. Nunca rechaza; en web no hace nada. */
export async function clearVideoCache(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  await deleteCachePng(VIDEO_STICKER_PATH)
  await deleteCachePng(PHOTOS_STICKER_PATH)
  try {
    await TemploVideo.clearCache()
  } catch (err: unknown) {
    log.warn('no se pudo limpiar la caché del video', {
      err: err instanceof Error ? err.name : 'unknown',
    })
  }
}
