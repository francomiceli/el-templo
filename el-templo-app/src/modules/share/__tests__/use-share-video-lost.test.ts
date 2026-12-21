import { describe, it, expect, vi } from 'vitest'
import { useShareVideo } from '../useShareVideo'
import { SHARE_COPY } from '../share-copy'

// Tras el reinicio de la app, si el video no volvió, el alumno ve el aviso de elegirlo de nuevo.

vi.mock('src/utils/logger', () => ({
  createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}))

describe('useShareVideo.lost', () => {
  it('deja el aviso de elegir el video de nuevo, sin video elegido', () => {
    const state = useShareVideo({ supported: () => true })
    state.lost()
    expect(state.notice.value).toEqual({ tone: 'info', text: SHARE_COPY.videoLost })
    expect(state.video.value).toBeNull()
  })

  it('el aviso se puede repetir y no rompe nada', () => {
    const state = useShareVideo({ supported: () => false })
    state.lost()
    state.lost()
    expect(state.notice.value?.text).toBe(SHARE_COPY.videoLost)
  })
})
