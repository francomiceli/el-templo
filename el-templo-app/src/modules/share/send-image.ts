/**
 * Única salida de una imagen hacia el menú de compartir del teléfono (D-29).
 *
 * En Android el plugin de compartir rechaza un data URL ("Unsupported url"), así que ahí el menú se
 * abre con el texto y el link, sin la imagen. Regla de la fase: nadie pierde la posibilidad de
 * invitar que tiene hoy. El plan 223-16 agrega, SOLO en este archivo, el camino por archivo temporal
 * con el plugin de archivos, que es el que hace llegar la imagen en Android. Nadie más llama a
 * `Share.share` con una imagen.
 *
 * La cadena, en este orden:
 *  1. imagen + texto con el link (nativo: data URL; web: Web Share con un File);
 *  2. si eso falla por algo que no es una cancelación: solo el texto con el link;
 *  3. si eso también falla: se descarga la imagen.
 * Si el alumno cierra el menú sin elegir nada, la cadena se corta: no se reintenta ni se descarga.
 *
 * Siempre es el menú del sistema: no se abre ninguna app de destino en forma directa.
 */
import { Capacitor } from '@capacitor/core'
import { createLogger } from 'src/utils/logger'
import { blobToDataUrl, downloadBlob } from 'src/utils/blob-io'
import { isShareCanceled } from 'src/utils/share-canceled'

const log = createLogger('send-image')

export const SHARE_FILE_NAME = 'el-templo.jpg'

const SHARE_TITLE = 'El Templo'
const SHARE_DIALOG_TITLE = 'Compartir'

export type SendOutcome =
  | { kind: 'shared'; target: string | null; withImage: boolean }
  | { kind: 'canceled' }
  | { kind: 'downloaded' }
  | { kind: 'failed' }

export interface SendDeps {
  isNative(): boolean
  nativeShare(opts: { text: string; dataUrl: string }): Promise<{ activityType?: string }>
  nativeShareText(opts: { text: string }): Promise<{ activityType?: string }>
  webCanShareFile(file: File): boolean
  webShare(data: { files: File[]; text: string }): Promise<void>
  webCanShareText(): boolean
  webShareText(text: string): Promise<void>
  toDataUrl(blob: Blob): Promise<string>
  download(blob: Blob, filename: string): void
}

export function defaultSendDeps(): SendDeps {
  return {
    isNative: () => Capacitor.isNativePlatform(),
    nativeShare: async ({ text, dataUrl }) => {
      const shareMod: typeof import('@capacitor/share') = await import('@capacitor/share')
      return shareMod.Share.share({
        title: SHARE_TITLE,
        text,
        url: dataUrl,
        dialogTitle: SHARE_DIALOG_TITLE,
      })
    },
    // Sin `url` y sin `files`: el link ya va dentro del texto.
    nativeShareText: async ({ text }) => {
      const shareMod: typeof import('@capacitor/share') = await import('@capacitor/share')
      return shareMod.Share.share({
        title: SHARE_TITLE,
        text,
        dialogTitle: SHARE_DIALOG_TITLE,
      })
    },
    webCanShareFile: (file) =>
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] }),
    webShare: async (data) => {
      if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
        throw new Error('Web Share no disponible')
      }
      await navigator.share(data)
    },
    webCanShareText: () =>
      typeof navigator !== 'undefined' && typeof navigator.share === 'function',
    webShareText: async (text) => {
      if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
        throw new Error('Web Share no disponible')
      }
      await navigator.share({ text })
    },
    toDataUrl: blobToDataUrl,
    download: downloadBlob,
  }
}

function errMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

/** El canal es opcional (D-30): si la plataforma no informa la app elegida, queda null. */
function targetOf(result: { activityType?: string } | undefined): string | null {
  const t = result?.activityType
  return typeof t === 'string' && t.length > 0 ? t : null
}

/**
 * Paso 1: imagen + texto. `null` = no se pudo, seguir con el paso 2.
 *
 * PUNTO DE CAMBIO del plan 223-16: acá es donde se arma el archivo que recibe el menú del teléfono
 * (hoy un data URL, que Android rechaza). El resto de la cadena no cambia.
 */
async function shareWithImage(
  blob: Blob,
  text: string,
  deps: SendDeps,
): Promise<SendOutcome | null> {
  try {
    if (deps.isNative()) {
      const dataUrl = await deps.toDataUrl(blob)
      if (!dataUrl) throw new Error('No se pudo leer la imagen')
      const result = await deps.nativeShare({ text, dataUrl })
      return { kind: 'shared', target: targetOf(result), withImage: true }
    }
    const file = new File([blob], SHARE_FILE_NAME, { type: 'image/jpeg' })
    if (!deps.webCanShareFile(file)) return null
    await deps.webShare({ files: [file], text })
    return { kind: 'shared', target: null, withImage: true }
  } catch (err: unknown) {
    if (isShareCanceled(err)) return { kind: 'canceled' }
    log.warn('share with image failed → text only', { err: errMessage(err) })
    return null
  }
}

/** Paso 2: solo el texto con el link. `null` = no se pudo, seguir con la descarga. */
async function shareTextOnly(text: string, deps: SendDeps): Promise<SendOutcome | null> {
  try {
    if (deps.isNative()) {
      const result = await deps.nativeShareText({ text })
      return { kind: 'shared', target: targetOf(result), withImage: false }
    }
    if (!deps.webCanShareText()) return null
    await deps.webShareText(text)
    return { kind: 'shared', target: null, withImage: false }
  } catch (err: unknown) {
    if (isShareCanceled(err)) return { kind: 'canceled' }
    log.warn('share text only failed → download', { err: errMessage(err) })
    return null
  }
}

/**
 * Entrega la imagen al menú de compartir del teléfono junto con `text` (la frase y el link).
 * No lanza nunca: termina en compartido, cancelado, descargado o fallado.
 */
export async function sendImage(
  blob: Blob,
  text: string,
  deps: SendDeps = defaultSendDeps(),
): Promise<SendOutcome> {
  try {
    const withImage = await shareWithImage(blob, text, deps)
    if (withImage) return withImage

    const textOnly = await shareTextOnly(text, deps)
    if (textOnly) return textOnly

    deps.download(blob, SHARE_FILE_NAME)
    return { kind: 'downloaded' }
  } catch (err: unknown) {
    log.warn('send image failed', { err: errMessage(err) })
    return { kind: 'failed' }
  }
}

/**
 * Solo el texto con el link, sin imagen (el mismo camino del paso 2 de la cadena). Es el respaldo de
 * la pantalla Compartir cuando la imagen no se puede armar: el alumno no pierde la posibilidad de
 * invitar. No lanza nunca: termina en compartido, cancelado o fallado (sin menú de texto en la
 * plataforma, `failed`: quien llama copia el link).
 */
export async function sendTextOnly(
  text: string,
  deps: SendDeps = defaultSendDeps(),
): Promise<SendOutcome> {
  try {
    return (await shareTextOnly(text, deps)) ?? { kind: 'failed' }
  } catch (err: unknown) {
    log.warn('send text only failed', { err: errMessage(err) })
    return { kind: 'failed' }
  }
}
