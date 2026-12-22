import { describe, it, expect, vi } from 'vitest'
import type { RestoredVideo } from '../share-resume'

// El punto de retorno y el pasamanos del video (fase 229, plan 10): las fuentes nuevas se aceptan, lo
// viejo o raro se rechaza, el resultado que Android devuelve se traduce sin confundirse con el de la
// foto y el pasamanos del video sirve en los dos órdenes.

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }))
vi.mock('@capacitor/preferences', () => ({ Preferences: {} }))
vi.mock('src/utils/logger', () => ({
  createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}))

const NOW = 1_700_000_000_000

const PIECE = {
  key: { kind: 'week', ref: 20261207 },
  content: {
    kicker: 'Tu semana',
    hero: { value: '4', unit: 'sesiones' },
    exercises: [],
    messageLead: 'Mi semana',
  },
  compact: false,
}

const PICKED = {
  source: 'content://media/picker/0/video/1',
  posterPath: 'file:///cache/share-video/cuadro.jpg',
  durationMs: 12000,
  width: 1080,
  height: 1920,
}

function saved(source: string, at: number = NOW): string {
  return JSON.stringify({ v: 1, at, source, piece: PIECE })
}

async function fresh(): Promise<typeof import('../share-resume')> {
  vi.resetModules()
  return import('../share-resume')
}

describe('parseResumePoint con fuentes de video', () => {
  it.each(['video-camera', 'video-gallery', 'video-export'])('acepta la fuente %s', async (src) => {
    const m = await fresh()
    expect(m.parseResumePoint(saved(src), NOW)?.source).toBe(src)
  })

  it('las fuentes de la foto siguen valiendo', async () => {
    const m = await fresh()
    expect(m.parseResumePoint(saved('camera'), NOW)?.source).toBe('camera')
    expect(m.parseResumePoint(saved('photos'), NOW)?.source).toBe('photos')
  })

  it('rechaza una fuente desconocida', async () => {
    const m = await fresh()
    expect(m.parseResumePoint(saved('video-otra'), NOW)).toBeNull()
  })

  it('rechaza lo vencido (10 minutos) y lo guardado en el futuro', async () => {
    const m = await fresh()
    expect(
      m.parseResumePoint(saved('video-camera', NOW - m.SHARE_RESUME_TTL_MS - 1), NOW),
    ).toBeNull()
    expect(
      m.parseResumePoint(saved('video-camera', NOW + m.SHARE_RESUME_TTL_MS + 1), NOW),
    ).toBeNull()
    expect(
      m.parseResumePoint(saved('video-camera', NOW - m.SHARE_RESUME_TTL_MS), NOW),
    ).not.toBeNull()
  })

  it('lo roto no tira: devuelve null', async () => {
    const m = await fresh()
    expect(m.parseResumePoint('{no es json', NOW)).toBeNull()
    expect(m.parseResumePoint(null, NOW)).toBeNull()
  })

  it('isVideoSource distingue video de foto', async () => {
    const m = await fresh()
    expect(m.isVideoSource('video-camera')).toBe(true)
    expect(m.isVideoSource('video-gallery')).toBe(true)
    expect(m.isVideoSource('video-export')).toBe(true)
    expect(m.isVideoSource('camera')).toBe(false)
    expect(m.isVideoSource('photos')).toBe(false)
  })
})

describe('restoredVideoOf', () => {
  it('un evento de otro plugin o de otro método no es del video', async () => {
    const m = await fresh()
    expect(
      m.restoredVideoOf({ pluginId: 'Camera', methodName: 'getPhoto', success: true }),
    ).toBeNull()
    expect(
      m.restoredVideoOf({ pluginId: 'TemploVideo', methodName: 'compose', success: true }),
    ).toBeNull()
    expect(m.restoredVideoOf({ methodName: 'pickVideo', success: true, data: PICKED })).toBeNull()
  })

  it('null, texto y número no tiran', async () => {
    const m = await fresh()
    expect(m.restoredVideoOf(null)).toBeNull()
    expect(m.restoredVideoOf('texto')).toBeNull()
    expect(m.restoredVideoOf(7)).toBeNull()
    expect(m.restoredVideoOf([])).toBeNull()
  })

  it.each(['pickVideo', 'recordVideo'])('éxito con forma buena (%s) da el video', async (name) => {
    const m = await fresh()
    expect(
      m.restoredVideoOf({ pluginId: 'TemploVideo', methodName: name, success: true, data: PICKED }),
    ).toEqual({ kind: 'video', picked: PICKED })
  })

  it('éxito con forma mala se pierde', async () => {
    const m = await fresh()
    const base = { pluginId: 'TemploVideo', methodName: 'pickVideo', success: true }
    expect(m.restoredVideoOf({ ...base, data: { ...PICKED, durationMs: 0 } })).toEqual({
      kind: 'lost',
    })
    expect(m.restoredVideoOf({ ...base, data: { ...PICKED, posterPath: '/sin/file' } })).toEqual({
      kind: 'lost',
    })
    expect(m.restoredVideoOf({ ...base })).toEqual({ kind: 'lost' })
  })

  it('error con código CANCELED es cancelado', async () => {
    const m = await fresh()
    expect(
      m.restoredVideoOf({
        pluginId: 'TemploVideo',
        methodName: 'recordVideo',
        success: false,
        error: { code: 'CANCELED' },
      }),
    ).toEqual({ kind: 'canceled' })
  })

  it('error con mensaje de cancelación es cancelado', async () => {
    const m = await fresh()
    expect(
      m.restoredVideoOf({
        pluginId: 'TemploVideo',
        methodName: 'pickVideo',
        success: false,
        error: { message: 'User canceled' },
      }),
    ).toEqual({ kind: 'canceled' })
  })

  it('cualquier otro error se pierde', async () => {
    const m = await fresh()
    const base = { pluginId: 'TemploVideo', methodName: 'pickVideo', success: false }
    expect(m.restoredVideoOf({ ...base, error: { code: 'UNREADABLE' } })).toEqual({ kind: 'lost' })
    expect(m.restoredVideoOf({ ...base })).toEqual({ kind: 'lost' })
  })

  it('el pasamanos de la foto no se confunde con el del video', async () => {
    const m = await fresh()
    const videoEvent = {
      pluginId: 'TemploVideo',
      methodName: 'pickVideo',
      success: true,
      data: PICKED,
    }
    expect(m.restoredPhotoOf(videoEvent)).toBeNull()
  })
})

describe('pasamanos del video', () => {
  const VIDEO: RestoredVideo = { kind: 'video', picked: PICKED }

  it('ofrecer antes de pedir: la pantalla lo recibe al pedirlo', async () => {
    const m = await fresh()
    const listener = vi.fn()
    m.offerRestoredVideo(VIDEO)
    m.claimRestoredVideo(listener)
    expect(listener).toHaveBeenCalledExactlyOnceWith(VIDEO)
  })

  it('pedir antes de ofrecer: lo recibe cuando llega', async () => {
    const m = await fresh()
    const listener = vi.fn()
    m.claimRestoredVideo(listener)
    expect(listener).not.toHaveBeenCalled()
    m.offerRestoredVideo(VIDEO)
    expect(listener).toHaveBeenCalledExactlyOnceWith(VIDEO)
  })

  it('un segundo pedido no recibe nada', async () => {
    const m = await fresh()
    const first = vi.fn()
    const second = vi.fn()
    m.offerRestoredVideo(VIDEO)
    m.claimRestoredVideo(first)
    m.claimRestoredVideo(second)
    expect(first).toHaveBeenCalledTimes(1)
    expect(second).not.toHaveBeenCalled()
  })

  it('lo ofrecido después de soltar se descarta', async () => {
    const m = await fresh()
    const listener = vi.fn()
    const stop = m.claimRestoredVideo(listener)
    stop()
    m.offerRestoredVideo(VIDEO)
    expect(listener).not.toHaveBeenCalled()
    const late = vi.fn()
    m.claimRestoredVideo(late)
    expect(late).not.toHaveBeenCalled()
  })

  it('los pasamanos de foto y de video son independientes', async () => {
    const m = await fresh()
    const photo = vi.fn()
    const video = vi.fn()
    m.claimRestoredPhoto(photo)
    m.claimRestoredVideo(video)
    m.offerRestoredVideo({ kind: 'lost' })
    expect(photo).not.toHaveBeenCalled()
    expect(video).toHaveBeenCalledExactlyOnceWith({ kind: 'lost' })
    m.offerRestoredPhoto({ kind: 'lost' })
    expect(photo).toHaveBeenCalledExactlyOnceWith({ kind: 'lost' })
  })
})
