import { SHARE_COPY } from './share-copy'
import type { VideoErrorCode } from './video-types'

export interface VideoNotice {
  tone: 'info' | 'error'
  text: string
}

/** Aviso en español para cada código del plugin. Cancelar no es un error: sin aviso. */
export function videoErrorNotice(code: VideoErrorCode): VideoNotice | null {
  switch (code) {
    case 'CANCELED':
      return null
    case 'PERMISSION':
      return { tone: 'info', text: SHARE_COPY.videoPermission }
    case 'NO_CAMERA':
      return { tone: 'info', text: SHARE_COPY.videoNoCamera }
    case 'UNREADABLE':
      return { tone: 'error', text: SHARE_COPY.videoUnreadable }
    case 'UNAVAILABLE':
      return { tone: 'info', text: SHARE_COPY.videoUnavailable }
    case 'BUSY':
      return { tone: 'info', text: SHARE_COPY.videoBusy }
    case 'TIMEOUT':
      return { tone: 'error', text: SHARE_COPY.videoTimeout }
    case 'ENCODER':
    case 'FAILED':
      return { tone: 'error', text: SHARE_COPY.videoFailed }
    default: {
      const unreachable: never = code
      return unreachable
    }
  }
}
