/**
 * Abre el menú del sistema con el MP4 armado (fase 229, plan 08). Solo nativo: sin respaldo a
 * «solo texto» ni descarga (si el video no sale, la pantalla avisa). Nunca rechaza.
 */
import { Capacitor } from '@capacitor/core'
import { isShareCanceled } from 'src/utils/share-canceled'
import { createLogger } from 'src/utils/logger'
import type { SendOutcome } from './send-image'

const log = createLogger('send-video')

export interface SendVideoDeps {
  isNative(): boolean
  share(opts: { text: string; uri: string }): Promise<{ activityType?: string }>
}

export function defaultSendVideoDeps(): SendVideoDeps {
  return {
    isNative: () => Capacitor.isNativePlatform(),
    share: async ({ text, uri }) => {
      const shareMod: typeof import('@capacitor/share') = await import('@capacitor/share')
      return shareMod.Share.share({ text, files: [uri], dialogTitle: 'Compartir' })
    },
  }
}

export async function sendVideo(
  uri: string,
  text: string,
  deps: SendVideoDeps = defaultSendVideoDeps(),
): Promise<SendOutcome> {
  try {
    if (!deps.isNative()) return { kind: 'failed' }
    const result = await deps.share({ text, uri })
    const target = result?.activityType
    return {
      kind: 'shared',
      target: typeof target === 'string' && target.length > 0 ? target : null,
      withImage: true,
    }
  } catch (err: unknown) {
    if (isShareCanceled(err)) return { kind: 'canceled' }
    log.warn('no se pudo abrir el menú con el video', {
      err: err instanceof Error ? err.name : 'unknown',
    })
    return { kind: 'failed' }
  }
}
