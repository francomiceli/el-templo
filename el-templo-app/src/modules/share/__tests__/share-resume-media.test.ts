import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RestoredMedia } from '../share-resume'

// El punto de retorno y el pasamanos de la galería única (fase 232, plan 03): la fuente `media`, qué
// fuentes conservan la caché, la traducción de lo que Android devuelve al reabrir la app (sin
// confundirse con la foto ni con el video) y el pasamanos en los dos órdenes.

const prefs = vi.hoisted(() => ({ set: vi.fn(), get: vi.fn(), remove: vi.fn() }))

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }))
vi.mock('@capacitor/preferences', () => ({ Preferences: prefs }))
vi.mock('src/utils/logger', () => ({
  createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}))

const NOW = 1_700_000_000_000

const PIECE = {
  key: { kind: 'week' as const, ref: 20261207 },
  content: {
    kicker: 'Tu semana',
    hero: { value: '4', unit: 'sesiones' },
    exercises: [],
    messageLead: 'Mi semana',
  },
  compact: false,
}

const HAZANA = {
  key: { kind: 'achievement' as const, ref: 1100 },
  content: {
    kicker: 'Tu hazaña',
    hero: { value: '100', unit: 'sesiones' },
    exercises: [],
    messageLead: 'Mi hazaña',
  },
  compact: false,
}

const PHOTO = { photoPath: 'file:///cache/share-video/foto.jpg', width: 1280, height: 1920 }
const VIDEO = {
  source: 'content://media/picker/0/video/1',
  posterPath: 'file:///cache/share-video/cuadro.jpg',
  durationMs: 12000,
  width: 1080,
  height: 1920,
}

async function fresh(): Promise<typeof import('../share-resume')> {
  vi.resetModules()
  return import('../share-resume')
}

const result = (methodName: string, extra: object) => ({
  pluginId: 'TemploVideo',
  methodName,
  ...extra,
})

beforeEach(() => {
  prefs.set.mockReset().mockResolvedValue(undefined)
})

describe('parseResumePoint con la galería única', () => {
  it.each(['media', 'camera', 'photos', 'video-camera', 'video-gallery', 'video-export'])(
    'acepta la fuente %s',
    async (source) => {
      const m = await fresh()
      const raw = JSON.stringify({ v: 1, at: NOW, source, piece: PIECE })
      expect(m.parseResumePoint(raw, NOW)?.source).toBe(source)
    },
  )

  it('acepta una pieza de hazaña', async () => {
    const m = await fresh()
    const raw = JSON.stringify({ v: 1, at: NOW, source: 'media', piece: HAZANA })
    expect(m.parseResumePoint(raw, NOW)).toEqual({ source: 'media', piece: HAZANA })
  })

  it('en el teléfono queda solo la pieza y la fuente', async () => {
    const m = await fresh()
    await m.saveResumePoint(HAZANA, 'media', NOW)
    const stored = prefs.set.mock.calls[0]?.[0] as { value: string }
    expect(JSON.parse(stored.value)).toEqual({ v: 1, at: NOW, source: 'media', piece: HAZANA })
  })
})

describe('keepsCache', () => {
  it.each(['media', 'video-camera', 'video-gallery'] as const)(
    '%s conserva la caché: hay algo por leer',
    async (source) => {
      const m = await fresh()
      expect(m.keepsCache(source)).toBe(true)
    },
  )

  it.each(['camera', 'photos', 'video-export'] as const)('%s no la conserva', async (source) => {
    const m = await fresh()
    expect(m.keepsCache(source)).toBe(false)
  })

  it('media no es una fuente de video: va por su propia rama', async () => {
    const m = await fresh()
    expect(m.isVideoSource('media')).toBe(false)
  })
})

describe('restoredMediaOf', () => {
  it('una foto llega como ruta, no como datos', async () => {
    const m = await fresh()
    expect(m.restoredMediaOf(result('pickMedia', { success: true, data: PHOTO }))).toEqual({
      kind: 'photo-file',
      path: PHOTO.photoPath,
    })
  })

  it('un video llega como video', async () => {
    const m = await fresh()
    expect(m.restoredMediaOf(result('pickMedia', { success: true, data: VIDEO }))).toEqual({
      kind: 'video',
      picked: VIDEO,
    })
  })

  it.each([
    undefined,
    {},
    { ...PHOTO, photoPath: 'content://media/1' },
    { ...VIDEO, durationMs: 0 },
  ])('una respuesta con otra forma es lost (%o)', async (data) => {
    const m = await fresh()
    expect(m.restoredMediaOf(result('pickMedia', { success: true, data }))).toEqual({
      kind: 'lost',
    })
  })

  it.each([{ code: 'CANCELED' }, { message: 'User cancelled' }])(
    'cancelado no es perdido (%o)',
    async (error) => {
      const m = await fresh()
      expect(m.restoredMediaOf(result('pickMedia', { success: false, error }))).toEqual({
        kind: 'canceled',
      })
    },
  )

  it.each([{ code: 'UNREADABLE', message: 'Cannot read' }, undefined])(
    'otro fallo es lost (%o)',
    async (error) => {
      const m = await fresh()
      expect(m.restoredMediaOf(result('pickMedia', { success: false, error }))).toEqual({
        kind: 'lost',
      })
    },
  )

  it('otro método u otro plugin da null', async () => {
    const m = await fresh()
    for (const methodName of ['pickVideo', 'recordVideo', 'saveImage', 'compose']) {
      expect(m.restoredMediaOf(result(methodName, { success: true, data: PHOTO }))).toBeNull()
    }
    expect(
      m.restoredMediaOf({ pluginId: 'Camera', methodName: 'pickMedia', success: true }),
    ).toBeNull()
    expect(m.restoredMediaOf(null)).toBeNull()
    expect(m.restoredMediaOf('pickMedia')).toBeNull()
  })

  it('restoredVideoOf y restoredPhotoOf siguen ignorando pickMedia', async () => {
    const m = await fresh()
    const event = result('pickMedia', { success: true, data: VIDEO })
    expect(m.restoredVideoOf(event)).toBeNull()
    expect(m.restoredPhotoOf(event)).toBeNull()
  })
})

describe('pasamanos de la galería única', () => {
  const LOST: RestoredMedia = { kind: 'lost' }

  it('si llegó antes, se entrega al pedirlo, una sola vez', async () => {
    const m = await fresh()
    const listener = vi.fn()
    m.offerRestoredMedia(LOST)
    m.claimRestoredMedia(listener)
    expect(listener).toHaveBeenCalledExactlyOnceWith(LOST)
  })

  it('si se pide antes, se entrega cuando llega', async () => {
    const m = await fresh()
    const listener = vi.fn()
    m.claimRestoredMedia(listener)
    expect(listener).not.toHaveBeenCalled()
    m.offerRestoredMedia(LOST)
    expect(listener).toHaveBeenCalledExactlyOnceWith(LOST)
  })

  it('después de salir de la pantalla lo que llega se descarta', async () => {
    const m = await fresh()
    const first = vi.fn()
    const second = vi.fn()
    m.claimRestoredMedia(first)()
    m.offerRestoredMedia(LOST)
    m.claimRestoredMedia(second)
    expect(first).not.toHaveBeenCalled()
    expect(second).not.toHaveBeenCalled()
  })

  it('no se cruza con el de la foto ni con el del video', async () => {
    const m = await fresh()
    const photo = vi.fn()
    const video = vi.fn()
    m.claimRestoredPhoto(photo)
    m.claimRestoredVideo(video)
    m.offerRestoredMedia(LOST)
    expect(photo).not.toHaveBeenCalled()
    expect(video).not.toHaveBeenCalled()
  })
})
