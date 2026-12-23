import { describe, expect, it } from 'vitest'
import {
  PHOTOS_STICKER_PATH,
  VIDEO_COMPOSE_GRACE_MS,
  VIDEO_COMPOSE_TIMEOUT_MS,
  VIDEO_ERROR_CODES,
  VIDEO_MAX_MS,
  VIDEO_MAX_SECONDS,
  VIDEO_PIECE_KINDS,
  VIDEO_STICKER_PATH,
  allowsVideo,
  clampPercent,
  isComposedVideo,
  isPickedPhoto,
  isPickedVideo,
  mediaFeaturesOf,
  videoErrorCodeOf,
} from '../video-types'

const PICKED = {
  source: 'content://media/picker/0/1',
  posterPath: 'file:///cache/share-video/cuadro.jpg',
  durationMs: 12000,
  width: 1080,
  height: 1920,
}

const PHOTO = {
  photoPath: 'file:///cache/share-video/foto.jpg',
  width: 1280,
  height: 1920,
}

const COMPOSED = {
  uri: 'file:///cache/share-video/salida.mp4',
  durationMs: 12000,
  width: 1080,
  height: 1920,
  sizeBytes: 5_000_000,
}

describe('números del contrato', () => {
  it('son los fijados por la fase', () => {
    expect(VIDEO_MAX_MS).toBe(30000)
    expect(VIDEO_MAX_SECONDS).toBe(30)
    expect(VIDEO_COMPOSE_TIMEOUT_MS).toBe(120000)
    expect(VIDEO_COMPOSE_GRACE_MS).toBe(10000)
    expect(VIDEO_STICKER_PATH).toBe('share/sticker.png')
    expect([...VIDEO_PIECE_KINDS]).toEqual(['invite', 'week', 'month', 'achievement'])
    expect(VIDEO_ERROR_CODES).toHaveLength(9)
  })

  it('el sticker que va a las fotos no pisa el del video (fase 232)', () => {
    expect(PHOTOS_STICKER_PATH).toBe('share/sticker-fotos.png')
    expect(PHOTOS_STICKER_PATH).not.toBe(VIDEO_STICKER_PATH)
  })
})

describe('isPickedVideo', () => {
  it('acepta la forma exacta', () => {
    expect(isPickedVideo(PICKED)).toBe(true)
  })

  it('rechaza lo que no es un objeto', () => {
    expect(isPickedVideo(null)).toBe(false)
    expect(isPickedVideo(undefined)).toBe(false)
    expect(isPickedVideo([PICKED])).toBe(false)
    expect(isPickedVideo('x')).toBe(false)
  })

  it('rechaza si falta un campo', () => {
    for (const key of Object.keys(PICKED)) {
      const copy: Record<string, unknown> = { ...PICKED }
      delete copy[key]
      expect(isPickedVideo(copy), key).toBe(false)
    }
  })

  it('rechaza duración 0 o NaN, tamaños no positivos y source vacío', () => {
    expect(isPickedVideo({ ...PICKED, durationMs: 0 })).toBe(false)
    expect(isPickedVideo({ ...PICKED, durationMs: Number.NaN })).toBe(false)
    expect(isPickedVideo({ ...PICKED, width: 0 })).toBe(false)
    expect(isPickedVideo({ ...PICKED, height: -1 })).toBe(false)
    expect(isPickedVideo({ ...PICKED, source: '' })).toBe(false)
  })

  it('rechaza un posterPath que no es file://', () => {
    expect(isPickedVideo({ ...PICKED, posterPath: '/data/user/0/cache/cuadro.jpg' })).toBe(false)
    expect(isPickedVideo({ ...PICKED, posterPath: '' })).toBe(false)
  })
})

describe('isPickedPhoto', () => {
  it('acepta file:// con medidas positivas', () => {
    expect(isPickedPhoto(PHOTO)).toBe(true)
  })

  it('rechaza content://, una ruta suelta y medidas en 0', () => {
    expect(isPickedPhoto({ ...PHOTO, photoPath: 'content://media/picker/0/1' })).toBe(false)
    expect(isPickedPhoto({ ...PHOTO, photoPath: '/data/user/0/cache/foto.jpg' })).toBe(false)
    expect(isPickedPhoto({ ...PHOTO, width: 0 })).toBe(false)
    expect(isPickedPhoto({ ...PHOTO, height: 0 })).toBe(false)
  })

  it('rechaza un video y lo que no es un objeto', () => {
    expect(isPickedPhoto(PICKED)).toBe(false)
    expect(isPickedPhoto(null)).toBe(false)
    expect(isPickedPhoto(undefined)).toBe(false)
    expect(isPickedPhoto([PHOTO])).toBe(false)
  })

  it('una foto no pasa por video', () => {
    expect(isPickedVideo(PHOTO)).toBe(false)
  })
})

describe('mediaFeaturesOf', () => {
  const NONE = { pickMedia: false, saveImage: false }

  it('la respuesta de la app 1.12.0 (sin las claves nuevas) da todo false', () => {
    expect(mediaFeaturesOf({ available: true, canRecord: true })).toEqual(NONE)
  })

  it('lo que no es un objeto da todo false', () => {
    expect(mediaFeaturesOf(undefined)).toEqual(NONE)
    expect(mediaFeaturesOf(null)).toEqual(NONE)
    expect(mediaFeaturesOf('true')).toEqual(NONE)
    expect(mediaFeaturesOf([{ canPickMedia: true }])).toEqual(NONE)
  })

  it('solo el booleano true prende cada función', () => {
    expect(mediaFeaturesOf({ canPickMedia: 'true', canSaveImage: 1 })).toEqual(NONE)
    expect(mediaFeaturesOf({ canPickMedia: true })).toEqual({ pickMedia: true, saveImage: false })
    expect(mediaFeaturesOf({ canSaveImage: true })).toEqual({ pickMedia: false, saveImage: true })
    expect(mediaFeaturesOf({ canPickMedia: true, canSaveImage: true })).toEqual({
      pickMedia: true,
      saveImage: true,
    })
  })
})

describe('isComposedVideo', () => {
  it('acepta la forma exacta', () => {
    expect(isComposedVideo(COMPOSED)).toBe(true)
  })

  it('rechaza un uri que no es file:// y un sizeBytes 0', () => {
    expect(isComposedVideo({ ...COMPOSED, uri: '/data/salida.mp4' })).toBe(false)
    expect(isComposedVideo({ ...COMPOSED, sizeBytes: 0 })).toBe(false)
  })

  it('rechaza lo que no es objeto, campos faltantes y números inválidos', () => {
    expect(isComposedVideo(null)).toBe(false)
    expect(isComposedVideo([])).toBe(false)
    expect(isComposedVideo({ ...COMPOSED, durationMs: Number.NaN })).toBe(false)
    expect(isComposedVideo({ ...COMPOSED, width: Number.POSITIVE_INFINITY })).toBe(false)
    const copy: Record<string, unknown> = { ...COMPOSED }
    delete copy.height
    expect(isComposedVideo(copy)).toBe(false)
  })
})

describe('allowsVideo', () => {
  it('invitación, semana, mes y hazaña', () => {
    expect(allowsVideo('invite')).toBe(true)
    expect(allowsVideo('week')).toBe(true)
    expect(allowsVideo('month')).toBe(true)
    expect(allowsVideo('year')).toBe(false)
    expect(allowsVideo('achievement')).toBe(true)
  })
})

describe('clampPercent', () => {
  it('lo que no es número o es negativo da 0', () => {
    expect(clampPercent(-5)).toBe(0)
    expect(clampPercent(Number.NaN)).toBe(0)
    expect(clampPercent('x')).toBe(0)
    expect(clampPercent(undefined)).toBe(0)
  })

  it('topa en 100 y redondea', () => {
    expect(clampPercent(140)).toBe(100)
    expect(clampPercent(42.4)).toBe(42)
    expect(clampPercent(42.6)).toBe(43)
  })
})

describe('videoErrorCodeOf', () => {
  it('lee el código conocido', () => {
    expect(videoErrorCodeOf({ code: 'TIMEOUT' })).toBe('TIMEOUT')
    for (const code of VIDEO_ERROR_CODES) expect(videoErrorCodeOf({ code })).toBe(code)
  })

  it('por mensaje: cancelar y permiso', () => {
    expect(videoErrorCodeOf(new Error('User cancelled'))).toBe('CANCELED')
    expect(videoErrorCodeOf(new Error('Permission denied'))).toBe('PERMISSION')
    expect(videoErrorCodeOf({ code: 'RARO', message: 'user canceled it' })).toBe('CANCELED')
  })

  it('un código inventado, un texto suelto y undefined caen en FAILED', () => {
    expect(videoErrorCodeOf({ code: 'INVENTADO' })).toBe('FAILED')
    expect(videoErrorCodeOf('algo pasó')).toBe('FAILED')
    expect(videoErrorCodeOf(undefined)).toBe('FAILED')
    expect(videoErrorCodeOf(null)).toBe('FAILED')
    expect(videoErrorCodeOf(new Error('boom'))).toBe('FAILED')
  })
})
