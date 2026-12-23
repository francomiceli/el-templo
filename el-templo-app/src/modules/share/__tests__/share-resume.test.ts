import { describe, it, expect, beforeEach, vi } from 'vitest'

// Volver a Compartir cuando el teléfono cerró la app con la cámara abierta. Lo que fija: en el
// teléfono queda solo qué pieza estaba abierta (nunca la foto), vale unos minutos y se usa una sola
// vez. El resultado que Android devuelve al reabrir la app se traduce bien (foto, cancelado,
// perdido) y lo de otros plugins se ignora. El pasamanos de la foto sirve llegue antes o después
// de la pantalla.

const platform = vi.hoisted(() => ({ native: true }))
const prefs = vi.hoisted(() => ({
  data: new Map<string, string>(),
  failGet: false,
  failSet: false,
  failRemove: false,
}))

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => platform.native },
}))
vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    get: vi.fn(({ key }: { key: string }) => {
      if (prefs.failGet) return Promise.reject(new Error('get roto'))
      return Promise.resolve({ value: prefs.data.get(key) ?? null })
    }),
    set: vi.fn(({ key, value }: { key: string; value: string }) => {
      if (prefs.failSet) return Promise.reject(new Error('set roto'))
      prefs.data.set(key, value)
      return Promise.resolve()
    }),
    remove: vi.fn(({ key }: { key: string }) => {
      if (prefs.failRemove) return Promise.reject(new Error('remove roto'))
      prefs.data.delete(key)
      return Promise.resolve()
    }),
  },
}))
vi.mock('src/utils/logger', () => ({
  createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}))

import {
  SHARE_RESUME_KEY,
  SHARE_RESUME_TTL_MS,
  clearResumePoint,
  parseResumePoint,
  restoredPhotoOf,
  saveResumePoint,
  takeResumePoint,
  type RestoredPhoto,
} from '../share-resume'
import type { PendingPiece } from '../piece-spec'

const NOW = 1_800_000_000_000

const PIECE: PendingPiece = {
  key: { kind: 'week', ref: 20261207 },
  content: {
    kicker: 'Tu semana',
    hero: { value: '4', unit: 'sesiones' },
    exercises: [{ family: 'pullUps', unit: 'reps', atLeast: 40 }],
    messageLead: 'Mi semana en El Templo',
  },
  compact: false,
}

function stored(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({ v: 1, at: NOW, source: 'camera', piece: PIECE, ...overrides })
}

beforeEach(() => {
  platform.native = true
  prefs.data.clear()
  prefs.failGet = false
  prefs.failSet = false
  prefs.failRemove = false
})

describe('parseResumePoint', () => {
  it('devuelve la pieza y el origen de lo guardado hace un momento', () => {
    expect(parseResumePoint(stored(), NOW + 30_000)).toEqual({ source: 'camera', piece: PIECE })
    expect(parseResumePoint(stored({ source: 'photos' }), NOW)?.source).toBe('photos')
  })

  it('sin nada guardado, o con algo que no es JSON, no hay a dónde volver', () => {
    expect(parseResumePoint(null, NOW)).toBeNull()
    expect(parseResumePoint('', NOW)).toBeNull()
    expect(parseResumePoint('{roto', NOW)).toBeNull()
    expect(parseResumePoint('"texto"', NOW)).toBeNull()
    expect(parseResumePoint('[]', NOW)).toBeNull()
  })

  it('lo de otra versión del formato no se usa', () => {
    expect(parseResumePoint(stored({ v: 2 }), NOW)).toBeNull()
    expect(parseResumePoint(stored({ v: undefined }), NOW)).toBeNull()
  })

  it('vale justo hasta el tope y ni un milisegundo más', () => {
    expect(parseResumePoint(stored(), NOW + SHARE_RESUME_TTL_MS)).not.toBeNull()
    expect(parseResumePoint(stored(), NOW + SHARE_RESUME_TTL_MS + 1)).toBeNull()
  })

  it('lo guardado "en el futuro" (cambió el reloj) no se usa', () => {
    expect(parseResumePoint(stored(), NOW - SHARE_RESUME_TTL_MS - 1)).toBeNull()
  })

  it('sin hora válida no se usa', () => {
    expect(parseResumePoint(stored({ at: 'ayer' }), NOW)).toBeNull()
    expect(parseResumePoint(stored({ at: null }), NOW)).toBeNull()
  })

  it('un origen desconocido no se usa', () => {
    expect(parseResumePoint(stored({ source: 'prompt' }), NOW)).toBeNull()
  })

  it('una pieza con `days` se conserva, y sin `days` también', () => {
    const withDays = {
      ...PIECE,
      content: { ...PIECE.content, days: ['2026-12-07', '2026-12-09'] },
    }
    expect(parseResumePoint(stored({ piece: withDays }), NOW)).toEqual({
      source: 'camera',
      piece: withDays,
    })
    expect(parseResumePoint(stored(), NOW)?.piece.content.days).toBeUndefined()
  })

  it.each([
    ['sin pieza', undefined],
    ['`days` que no es lista', { ...PIECE, content: { ...PIECE.content, days: '2026-12-07' } }],
    ['`days` con algo que no es texto', { ...PIECE, content: { ...PIECE.content, days: [7] } }],
    ['tipo de pieza desconocido', { ...PIECE, key: { kind: 'story', ref: 1 } }],
    ['ref no entero', { ...PIECE, key: { kind: 'week', ref: 1.5 } }],
    ['ref como texto', { ...PIECE, key: { kind: 'week', ref: '20261207' } }],
    ['sin compact', { key: PIECE.key, content: PIECE.content }],
    ['sin número grande', { ...PIECE, content: { ...PIECE.content, hero: null } }],
    ['kicker que no es texto', { ...PIECE, content: { ...PIECE.content, kicker: 7 } }],
    ['ejercicios que no son lista', { ...PIECE, content: { ...PIECE.content, exercises: {} } }],
    [
      'línea de ejercicio con unidad desconocida',
      {
        ...PIECE,
        content: {
          ...PIECE.content,
          exercises: [{ family: 'pullUps', unit: 'km', atLeast: 1 }],
        },
      },
    ],
    ['sin texto del mensaje', { ...PIECE, content: { ...PIECE.content, messageLead: undefined } }],
  ])('una pieza mal formada no se usa: %s', (_name, piece) => {
    expect(parseResumePoint(stored({ piece }), NOW)).toBeNull()
  })
})

describe('lo que queda en el teléfono', () => {
  it('guarda la pieza, el origen y la hora, y nada más (ninguna foto)', async () => {
    await saveResumePoint(PIECE, 'camera', NOW)
    const raw = prefs.data.get(SHARE_RESUME_KEY)
    expect(raw).toBeDefined()
    const parsed = JSON.parse(raw ?? '') as Record<string, unknown>
    expect(Object.keys(parsed).sort()).toEqual(['at', 'piece', 'source', 'v'])
    expect(Object.keys(parsed.piece as object).sort()).toEqual(['compact', 'content', 'key'])
    expect(raw).not.toMatch(/base64|data:image/)
  })

  it('no arrastra campos de más que traiga el objeto de la pieza', async () => {
    const withExtra = { ...PIECE, photo: 'data:image/jpeg;base64,QUJD' } as PendingPiece
    await saveResumePoint(withExtra, 'camera', NOW)
    expect(prefs.data.get(SHARE_RESUME_KEY)).not.toMatch(/QUJD/)
  })

  it('lo guardado se recupera una sola vez: leerlo lo borra', async () => {
    await saveResumePoint(PIECE, 'photos', NOW)
    expect(await takeResumePoint(NOW + 5_000)).toEqual({ source: 'photos', piece: PIECE })
    expect(prefs.data.has(SHARE_RESUME_KEY)).toBe(false)
    expect(await takeResumePoint(NOW + 6_000)).toBeNull()
  })

  it('lo vencido no se usa, y también se borra', async () => {
    await saveResumePoint(PIECE, 'camera', NOW)
    expect(await takeResumePoint(NOW + SHARE_RESUME_TTL_MS + 1)).toBeNull()
    expect(prefs.data.has(SHARE_RESUME_KEY)).toBe(false)
  })

  it('clearResumePoint borra lo anotado', async () => {
    await saveResumePoint(PIECE, 'camera', NOW)
    await clearResumePoint()
    expect(prefs.data.has(SHARE_RESUME_KEY)).toBe(false)
    expect(await takeResumePoint(NOW)).toBeNull()
  })

  it('en la web no guarda, no lee y no borra nada', async () => {
    platform.native = false
    await saveResumePoint(PIECE, 'camera', NOW)
    expect(prefs.data.size).toBe(0)
    prefs.data.set(SHARE_RESUME_KEY, stored())
    expect(await takeResumePoint(NOW)).toBeNull()
    await clearResumePoint()
    expect(prefs.data.has(SHARE_RESUME_KEY)).toBe(true)
  })

  it('si el almacenamiento falla, ninguna de las tres rechaza', async () => {
    prefs.failSet = true
    await expect(saveResumePoint(PIECE, 'camera', NOW)).resolves.toBeUndefined()
    prefs.failGet = true
    await expect(takeResumePoint(NOW)).resolves.toBeNull()
    prefs.failRemove = true
    await expect(clearResumePoint()).resolves.toBeUndefined()
  })
})

describe('restoredPhotoOf (evento appRestoredResult)', () => {
  const base = { pluginId: 'Camera', methodName: 'getPhoto' }

  it('la foto que devuelve la cámara queda como data URL JPEG', () => {
    expect(
      restoredPhotoOf({ ...base, success: true, data: { base64String: 'QUJD', format: 'jpeg' } }),
    ).toEqual({ kind: 'photo', dataUrl: 'data:image/jpeg;base64,QUJD' })
  })

  it('cancelar la cámara no es un error', () => {
    expect(
      restoredPhotoOf({ ...base, success: false, error: { message: 'User cancelled photos app' } }),
    ).toEqual({ kind: 'canceled' })
  })

  it('un fallo del plugin, o un éxito sin imagen, es una foto perdida', () => {
    const lost: RestoredPhoto = { kind: 'lost' }
    expect(
      restoredPhotoOf({ ...base, success: false, error: { message: 'Unable to process image' } }),
    ).toEqual(lost)
    expect(restoredPhotoOf({ ...base, success: false })).toEqual(lost)
    expect(restoredPhotoOf({ ...base, success: true, data: {} })).toEqual(lost)
    expect(restoredPhotoOf({ ...base, success: true, data: { base64String: '' } })).toEqual(lost)
    expect(restoredPhotoOf({ ...base, success: true })).toEqual(lost)
  })

  it('lo de otro plugin, otro método o algo que no es un evento se ignora', () => {
    expect(restoredPhotoOf({ pluginId: 'Share', methodName: 'share', success: true })).toBeNull()
    expect(
      restoredPhotoOf({ pluginId: 'Camera', methodName: 'pickImages', success: true }),
    ).toBeNull()
    expect(restoredPhotoOf(null)).toBeNull()
    expect(restoredPhotoOf('Camera')).toBeNull()
    expect(restoredPhotoOf(undefined)).toBeNull()
  })
})

describe('pasamanos de la foto recuperada', () => {
  const PHOTO: RestoredPhoto = { kind: 'photo', dataUrl: 'data:image/jpeg;base64,QUJD' }

  // El pasamanos guarda estado de módulo (vale por apertura de la app): cada caso arranca limpio.
  async function fresh(): Promise<typeof import('../share-resume')> {
    vi.resetModules()
    return import('../share-resume')
  }

  it('si la foto llegó antes que la pantalla, la pantalla la recibe al pedirla', async () => {
    const m = await fresh()
    const listener = vi.fn()
    m.offerRestoredPhoto(PHOTO)
    m.claimRestoredPhoto(listener)
    expect(listener).toHaveBeenCalledExactlyOnceWith(PHOTO)
  })

  it('si la pantalla llegó antes, recibe la foto cuando llega', async () => {
    const m = await fresh()
    const listener = vi.fn()
    m.claimRestoredPhoto(listener)
    expect(listener).not.toHaveBeenCalled()
    m.offerRestoredPhoto(PHOTO)
    expect(listener).toHaveBeenCalledExactlyOnceWith(PHOTO)
  })

  it('la foto se entrega una sola vez', async () => {
    const m = await fresh()
    const listener = vi.fn()
    m.claimRestoredPhoto(listener)
    m.offerRestoredPhoto(PHOTO)
    m.offerRestoredPhoto(PHOTO)
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('al salir de la pantalla, lo que llegue después se descarta', async () => {
    const m = await fresh()
    const first = vi.fn()
    const stop = m.claimRestoredPhoto(first)
    stop()
    m.offerRestoredPhoto(PHOTO)
    expect(first).not.toHaveBeenCalled()
    // Una pantalla de Compartir abierta más tarde (otra pieza) tampoco la recibe.
    const second = vi.fn()
    m.claimRestoredPhoto(second)
    expect(second).not.toHaveBeenCalled()
  })

  it('una foto que nadie usó no queda para la pantalla siguiente', async () => {
    const m = await fresh()
    m.offerRestoredPhoto({ kind: 'lost' })
    const first = vi.fn()
    m.claimRestoredPhoto(first)()
    m.offerRestoredPhoto(PHOTO)
    const second = vi.fn()
    m.claimRestoredPhoto(second)
    expect(first).toHaveBeenCalledExactlyOnceWith({ kind: 'lost' })
    expect(second).not.toHaveBeenCalled()
  })
})
