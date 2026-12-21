import { describe, expect, it } from 'vitest'
import { SHARE_COPY } from '../share-copy'
import { VIDEO_ERROR_CODES, type VideoErrorCode } from '../video-types'
import { videoErrorNotice } from '../video-errors'

const EXPECTED: Record<Exclude<VideoErrorCode, 'CANCELED'>, [string, 'info' | 'error']> = {
  PERMISSION: [SHARE_COPY.videoPermission, 'info'],
  NO_CAMERA: [SHARE_COPY.videoNoCamera, 'info'],
  UNREADABLE: [SHARE_COPY.videoUnreadable, 'error'],
  UNAVAILABLE: [SHARE_COPY.videoUnavailable, 'info'],
  BUSY: [SHARE_COPY.videoBusy, 'info'],
  TIMEOUT: [SHARE_COPY.videoTimeout, 'error'],
  ENCODER: [SHARE_COPY.videoFailed, 'error'],
  FAILED: [SHARE_COPY.videoFailed, 'error'],
}

describe('videoErrorNotice', () => {
  it('cancelar no es un error: no hay aviso', () => {
    expect(videoErrorNotice('CANCELED')).toBeNull()
  })

  it('cada uno de los otros 8 códigos tiene su texto y su tono', () => {
    for (const [code, [text, tone]] of Object.entries(EXPECTED)) {
      expect(videoErrorNotice(code as VideoErrorCode), code).toEqual({ tone, text })
    }
  })

  it('recorre todos los códigos: ninguno queda sin tratar', () => {
    for (const code of VIDEO_ERROR_CODES) {
      if (code === 'CANCELED') continue
      const notice = videoErrorNotice(code)
      expect(notice, code).not.toBeNull()
      expect(notice?.text.length ?? 0, code).toBeGreaterThan(0)
    }
  })
})

describe('textos nuevos del video', () => {
  const sentences = [
    SHARE_COPY.videoBuilding,
    SHARE_COPY.videoBuildingHint,
    SHARE_COPY.videoPermission,
    SHARE_COPY.videoNoCamera,
    SHARE_COPY.videoUnreadable,
    SHARE_COPY.videoUnavailable,
    SHARE_COPY.videoBusy,
    SHARE_COPY.videoTimeout,
    SHARE_COPY.videoFailed,
    SHARE_COPY.videoLost,
    SHARE_COPY.videoShareFailed,
  ]
  const labels = [
    SHARE_COPY.addVideo,
    SHARE_COPY.changeVideo,
    SHARE_COPY.removeVideo,
    SHARE_COPY.videoRecord,
    SHARE_COPY.videoGallery,
    SHARE_COPY.videoHint,
    SHARE_COPY.videoCancel,
  ]

  it('sin «clase», «error» ni doble exclamación', () => {
    for (const text of [...sentences, ...labels]) {
      expect(text).not.toMatch(/\bclase|error|!!/i)
    }
  })

  it('los avisos terminan en punto o en «…»', () => {
    for (const text of sentences) expect(text).toMatch(/[.…]$/)
  })

  it('el tope de 30 segundos se dice', () => {
    expect(SHARE_COPY.videoHint).toContain('30')
  })
})
