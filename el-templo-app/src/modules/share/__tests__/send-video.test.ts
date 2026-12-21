import { describe, expect, it, vi } from 'vitest'
import { sendVideo } from '../send-video'
import type { SendVideoDeps } from '../send-video'

vi.mock('src/utils/logger', () => ({
  createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}))

const URI = 'file:///cache/share-video/salida.mp4'
const deps = (over: Partial<SendVideoDeps> = {}): SendVideoDeps => ({
  isNative: () => true,
  share: vi.fn().mockResolvedValue({ activityType: 'com.whatsapp' }),
  ...over,
})

describe('sendVideo', () => {
  it('nativo bien: shared con el target y la ruta como archivo', async () => {
    const d = deps()
    expect(await sendVideo(URI, 'hola', d)).toEqual({
      kind: 'shared',
      target: 'com.whatsapp',
      withImage: true,
    })
    expect(d.share).toHaveBeenCalledWith({ text: 'hola', uri: URI })
  })

  it('sin target: shared con target null', async () => {
    const d = deps({ share: vi.fn().mockResolvedValue({}) })
    expect(await sendVideo(URI, 't', d)).toMatchObject({ kind: 'shared', target: null })
  })

  it('cancelado: canceled', async () => {
    const d = deps({ share: vi.fn().mockRejectedValue(new Error('Share canceled')) })
    expect(await sendVideo(URI, 't', d)).toEqual({ kind: 'canceled' })
  })

  it('error: failed, sin rechazar', async () => {
    const d = deps({ share: vi.fn().mockRejectedValue(new Error('boom')) })
    expect(await sendVideo(URI, 't', d)).toEqual({ kind: 'failed' })
  })

  it('web: failed y no abre nada', async () => {
    const d = deps({ isNative: () => false })
    expect(await sendVideo(URI, 't', d)).toEqual({ kind: 'failed' })
    expect(d.share).not.toHaveBeenCalled()
  })
})
