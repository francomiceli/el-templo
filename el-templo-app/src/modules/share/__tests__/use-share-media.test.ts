import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useShareMedia } from '../useShareMedia'
import type { ShareMediaDeps } from '../useShareMedia'

// Fase 232, plan 03: la galería única (D-09) y el guardado del sticker (D-05), con un plugin falso.

vi.mock('src/utils/logger', () => ({
  createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}))

const PHOTO = { photoPath: 'file:///cache/share-video/foto.jpg', width: 1280, height: 1920 }
const VIDEO = {
  source: 'content://media/picker/0/video/1',
  posterPath: 'file:///cache/share-video/cuadro.jpg',
  durationMs: 9000,
  width: 1080,
  height: 1920,
}
const NEW_APP = { available: true, canRecord: true, canPickMedia: true, canSaveImage: true }
const OLD_APP = { available: true, canRecord: true }
const DATA_URL = 'data:image/jpeg;base64,QUJD'
const BLOB = new Blob(['png'], { type: 'image/png' })

interface Deferred<T> {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (reason: unknown) => void
}

function deferred<T>(): Deferred<T> {
  let resolve: (value: T) => void = () => undefined
  let reject: (reason: unknown) => void = () => undefined
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

async function settle(): Promise<void> {
  for (let i = 0; i < 10; i++) await Promise.resolve()
}

const env = {
  native: true,
  isAvailable: vi.fn(),
  pickMedia: vi.fn(),
  saveImage: vi.fn(),
  readPhoto: vi.fn(),
  writeSticker: vi.fn(),
  adoptPhoto: vi.fn(),
  adoptVideo: vi.fn(),
  fail: vi.fn(),
}

function make(overrides: Partial<ShareMediaDeps> = {}) {
  // `fail` ya no es parte del destino: va de más para probar que la galería no le avisa nada al video.
  const video = { adopt: env.adoptVideo, fail: env.fail }
  return useShareMedia(
    { photo: { adopt: env.adoptPhoto }, video },
    {
      supported: () => env.native,
      plugin: {
        isAvailable: env.isAvailable,
        pickMedia: env.pickMedia,
        saveImage: env.saveImage,
      },
      readPhoto: env.readPhoto,
      writeSticker: env.writeSticker,
      ...overrides,
    },
  )
}

function expectNothingTouched(): void {
  expect(env.adoptPhoto).not.toHaveBeenCalled()
  expect(env.adoptVideo).not.toHaveBeenCalled()
}

beforeEach(() => {
  env.native = true
  env.isAvailable.mockReset().mockResolvedValue(NEW_APP)
  env.pickMedia.mockReset().mockResolvedValue(PHOTO)
  env.saveImage.mockReset().mockResolvedValue({ saved: true })
  env.readPhoto.mockReset().mockResolvedValue(DATA_URL)
  env.writeSticker.mockReset().mockResolvedValue('file:///cache/share/sticker-fotos.png')
  env.adoptPhoto.mockReset()
  env.adoptVideo.mockReset().mockResolvedValue(true)
  env.fail.mockReset()
})

describe('useShareMedia: qué puede este teléfono', () => {
  const NONE = { pickMedia: false, saveImage: false }

  it('arranca en false y con la app nueva queda todo prendido', async () => {
    const media = make()
    expect(media.features.value).toEqual(NONE)
    await media.ready
    expect(media.features.value).toEqual({ pickMedia: true, saveImage: true })
  })

  it('en web no le pregunta nada al plugin', async () => {
    env.native = false
    const media = make()
    await media.ready
    expect(media.features.value).toEqual(NONE)
    expect(env.isAvailable).not.toHaveBeenCalled()
  })

  it('si isAvailable rechaza, todo en false y ready resuelve', async () => {
    env.isAvailable.mockRejectedValue(new Error('not implemented'))
    const media = make()
    await expect(media.ready).resolves.toBeUndefined()
    expect(media.features.value).toEqual(NONE)
  })

  it('si saber la plataforma tira, todo en false y ready resuelve', async () => {
    const media = make({
      supported: () => {
        throw new Error('sin core')
      },
    })
    await expect(media.ready).resolves.toBeUndefined()
    expect(media.features.value).toEqual(NONE)
  })

  it('la app 1.12.0 contesta sin las claves nuevas: todo en false', async () => {
    env.isAvailable.mockResolvedValue(OLD_APP)
    const media = make()
    await media.ready
    expect(media.features.value).toEqual(NONE)
  })

  it('lo que llega después de cleanup no prende nada', async () => {
    const answer = deferred<unknown>()
    env.isAvailable.mockReturnValue(answer.promise)
    const media = make()
    media.cleanup()
    answer.resolve(NEW_APP)
    await media.ready
    expect(media.features.value).toEqual(NONE)
  })
})

describe('useShareMedia: pick', () => {
  it('espera a saber qué puede el teléfono antes de decidir', async () => {
    const answer = deferred<unknown>()
    env.isAvailable.mockReturnValue(answer.promise)
    const media = make()
    const result = media.pick()
    await settle()
    expect(env.pickMedia).not.toHaveBeenCalled()
    expect(media.picking.value).toBe(true)
    answer.resolve(NEW_APP)
    await expect(result).resolves.toBe('photo')
  })

  it('en una app vieja da unsupported sin llamar al plugin ni avisar', async () => {
    env.isAvailable.mockResolvedValue(OLD_APP)
    const media = make()
    await expect(media.pick()).resolves.toBe('unsupported')
    expect(env.pickMedia).not.toHaveBeenCalled()
    expect(media.picking.value).toBe(false)
    expectNothingTouched()
  })

  it('una foto se lee del archivo y se adopta como data URL', async () => {
    const media = make()
    await expect(media.pick()).resolves.toBe('photo')
    expect(env.readPhoto).toHaveBeenCalledExactlyOnceWith(PHOTO.photoPath)
    expect(env.adoptPhoto).toHaveBeenCalledExactlyOnceWith({ kind: 'photo', dataUrl: DATA_URL })
    expect(env.adoptVideo).not.toHaveBeenCalled()
    expect(env.fail).not.toHaveBeenCalled()
    expect(media.picking.value).toBe(false)
  })

  it('una foto que no se puede leer no toca la que había: queda failed', async () => {
    env.readPhoto.mockRejectedValue(new Error('no está'))
    const media = make()
    await expect(media.pick()).resolves.toBe('none')
    expectNothingTouched()
    expect(env.fail).not.toHaveBeenCalled()
    expect(media.failed.value).toBe(true)
    expect(media.picking.value).toBe(false)
  })

  it('un video aceptado da video', async () => {
    env.pickMedia.mockResolvedValue(VIDEO)
    const media = make()
    await expect(media.pick()).resolves.toBe('video')
    expect(env.adoptVideo).toHaveBeenCalledExactlyOnceWith(VIDEO)
    expect(env.adoptPhoto).not.toHaveBeenCalled()
    expect(env.readPhoto).not.toHaveBeenCalled()
  })

  it('un video que no se aceptó da none, sin un segundo aviso', async () => {
    env.pickMedia.mockResolvedValue(VIDEO)
    env.adoptVideo.mockResolvedValue(false)
    const media = make()
    await expect(media.pick()).resolves.toBe('none')
    expect(env.fail).not.toHaveBeenCalled()
    // El aviso propio del video (el de `adopt`) es el único: no se suma el genérico.
    expect(media.failed.value).toBe(false)
  })

  it.each([{ code: 'CANCELED' }, new Error('User cancelled photos app')])(
    'cancelar no avisa ni toca nada (%o)',
    async (rejection) => {
      env.pickMedia.mockRejectedValue(rejection)
      const media = make()
      await expect(media.pick()).resolves.toBe('none')
      expectNothingTouched()
      expect(media.failed.value).toBe(false)
      expect(media.picking.value).toBe(false)
    },
  )

  it.each(['UNREADABLE', 'UNAVAILABLE', 'BUSY', 'PERMISSION', 'CUALQUIERA'])(
    'un rechazo %s queda en failed, sin avisos de video',
    async (code) => {
      env.pickMedia.mockRejectedValue({ code })
      const media = make()
      await expect(media.pick()).resolves.toBe('none')
      expect(media.failed.value).toBe(true)
      expect(env.fail).not.toHaveBeenCalled()
      expectNothingTouched()
      expect(media.picking.value).toBe(false)
    },
  )

  it.each([
    undefined,
    {},
    'file:///cache/foto.jpg',
    { ...PHOTO, photoPath: 'content://media/1' },
    { ...VIDEO, durationMs: 0 },
  ])('una respuesta con otra forma queda en failed (%o)', async (raw) => {
    env.pickMedia.mockResolvedValue(raw)
    const media = make()
    await expect(media.pick()).resolves.toBe('none')
    expect(media.failed.value).toBe(true)
    expect(env.fail).not.toHaveBeenCalled()
    expect(env.readPhoto).not.toHaveBeenCalled()
    expect(env.adoptPhoto).not.toHaveBeenCalled()
    expect(env.adoptVideo).not.toHaveBeenCalled()
  })

  it('con un video ya puesto, una foto que falla no lo toca ni le avisa', async () => {
    env.pickMedia.mockResolvedValueOnce(VIDEO).mockResolvedValueOnce(PHOTO)
    env.readPhoto.mockRejectedValue(new Error('no está'))
    const media = make()
    await expect(media.pick()).resolves.toBe('video')
    await expect(media.pick()).resolves.toBe('none')
    expect(env.adoptVideo).toHaveBeenCalledExactlyOnceWith(VIDEO)
    expect(env.adoptPhoto).not.toHaveBeenCalled()
    expect(env.fail).not.toHaveBeenCalled()
    expect(media.failed.value).toBe(true)
  })

  it('volver a elegir apaga failed, también si se cancela', async () => {
    env.pickMedia.mockRejectedValueOnce({ code: 'FAILED' })
    const media = make()
    await media.pick()
    expect(media.failed.value).toBe(true)
    env.pickMedia.mockRejectedValueOnce({ code: 'CANCELED' })
    await media.pick()
    expect(media.failed.value).toBe(false)
  })

  it('cleanup apaga failed', async () => {
    env.pickMedia.mockRejectedValue({ code: 'FAILED' })
    const media = make()
    await media.pick()
    media.cleanup()
    expect(media.failed.value).toBe(false)
  })

  it('dos toques seguidos abren una sola galería', async () => {
    const chosen = deferred<unknown>()
    env.pickMedia.mockReturnValue(chosen.promise)
    const media = make()
    const first = media.pick()
    const second = media.pick()
    await expect(second).resolves.toBe('none')
    await settle()
    expect(env.pickMedia).toHaveBeenCalledTimes(1)
    expect(media.picking.value).toBe(true)
    chosen.resolve(PHOTO)
    await expect(first).resolves.toBe('photo')
    expect(media.picking.value).toBe(false)
  })

  it('después de la primera elección se puede volver a elegir', async () => {
    const media = make()
    await media.pick()
    await media.pick()
    expect(env.pickMedia).toHaveBeenCalledTimes(2)
  })

  it('lo elegido que llega después de cleanup no toca nada', async () => {
    const chosen = deferred<unknown>()
    env.pickMedia.mockReturnValue(chosen.promise)
    const media = make()
    const result = media.pick()
    await settle()
    media.cleanup()
    chosen.resolve(PHOTO)
    await expect(result).resolves.toBe('none')
    expect(env.readPhoto).not.toHaveBeenCalled()
    expectNothingTouched()
    expect(media.picking.value).toBe(false)
  })

  it('un rechazo que llega después de cleanup no avisa', async () => {
    const chosen = deferred<unknown>()
    env.pickMedia.mockReturnValue(chosen.promise)
    const media = make()
    const result = media.pick()
    await settle()
    media.cleanup()
    chosen.reject({ code: 'FAILED' })
    await expect(result).resolves.toBe('none')
    expectNothingTouched()
    expect(media.failed.value).toBe(false)
  })

  it('una lectura de foto que termina después de cleanup no la adopta', async () => {
    const read = deferred<string>()
    env.readPhoto.mockReturnValue(read.promise)
    const media = make()
    const result = media.pick()
    await settle()
    media.cleanup()
    read.resolve(DATA_URL)
    await expect(result).resolves.toBe('none')
    expectNothingTouched()
  })

  it('cleanup mientras se averigua qué puede el teléfono no abre la galería', async () => {
    const answer = deferred<unknown>()
    env.isAvailable.mockReturnValue(answer.promise)
    const media = make()
    const result = media.pick()
    media.cleanup()
    answer.resolve(NEW_APP)
    await expect(result).resolves.toBe('none')
    expect(env.pickMedia).not.toHaveBeenCalled()
  })
})

describe('useShareMedia: lo que vuelve tras el reinicio', () => {
  const PATH = 'file:///cache/share-video/foto.jpg'

  it('una foto se lee del archivo y se adopta', async () => {
    const media = make()
    await media.adoptRestored({ kind: 'photo-file', path: PATH })
    expect(env.readPhoto).toHaveBeenCalledExactlyOnceWith(PATH)
    expect(env.adoptPhoto).toHaveBeenCalledExactlyOnceWith({ kind: 'photo', dataUrl: DATA_URL })
    expect(media.lost.value).toBe(false)
    expect(media.picking.value).toBe(false)
  })

  it('no depende de saber qué puede el teléfono', async () => {
    env.isAvailable.mockReturnValue(new Promise(() => undefined))
    const media = make()
    await media.adoptRestored({ kind: 'photo-file', path: PATH })
    expect(env.adoptPhoto).toHaveBeenCalledTimes(1)
  })

  it('mientras lee la foto no deja abrir otra galería, que la pisaría', async () => {
    const read = deferred<string>()
    env.readPhoto.mockReturnValue(read.promise)
    const media = make()
    const restored = media.adoptRestored({ kind: 'photo-file', path: PATH })
    await expect(media.pick()).resolves.toBe('none')
    expect(env.pickMedia).not.toHaveBeenCalled()
    read.resolve(DATA_URL)
    await restored
    expect(media.picking.value).toBe(false)
  })

  it('si no se puede leer queda lost, sin tocar la foto ni el video', async () => {
    env.readPhoto.mockRejectedValue(new Error('borrada'))
    const media = make()
    await expect(media.adoptRestored({ kind: 'photo-file', path: PATH })).resolves.toBeUndefined()
    expect(media.lost.value).toBe(true)
    expectNothingTouched()
    expect(media.picking.value).toBe(false)
  })

  it('un video se adopta', async () => {
    const media = make()
    await media.adoptRestored({ kind: 'video', picked: VIDEO })
    expect(env.adoptVideo).toHaveBeenCalledExactlyOnceWith(VIDEO)
    expect(env.adoptPhoto).not.toHaveBeenCalled()
    expect(media.lost.value).toBe(false)
  })

  it('cancelado no hace nada', async () => {
    const media = make()
    await media.adoptRestored({ kind: 'canceled' })
    expect(media.lost.value).toBe(false)
    expectNothingTouched()
    expect(env.readPhoto).not.toHaveBeenCalled()
  })

  it('perdido queda en lost, y volver a elegir lo apaga', async () => {
    const media = make()
    await media.adoptRestored({ kind: 'lost' })
    expect(media.lost.value).toBe(true)
    expectNothingTouched()
    await media.pick()
    expect(media.lost.value).toBe(false)
  })

  it('lo recuperado que llega con otra elección en curso no la pisa', async () => {
    const chosen = deferred<unknown>()
    env.pickMedia.mockReturnValue(chosen.promise)
    const media = make()
    const result = media.pick()
    await settle()
    await media.adoptRestored({ kind: 'photo-file', path: PATH })
    await media.adoptRestored({ kind: 'video', picked: VIDEO })
    expect(env.readPhoto).not.toHaveBeenCalled()
    expectNothingTouched()
    expect(media.picking.value).toBe(true)
    chosen.resolve(PHOTO)
    await expect(result).resolves.toBe('photo')
  })

  it('una lectura que termina después de cleanup no escribe nada', async () => {
    const read = deferred<string>()
    env.readPhoto.mockReturnValue(read.promise)
    const media = make()
    const restored = media.adoptRestored({ kind: 'photo-file', path: PATH })
    media.cleanup()
    read.reject(new Error('borrada'))
    await restored
    expect(media.lost.value).toBe(false)
    expectNothingTouched()
  })
})

describe('useShareMedia: guardar el sticker', () => {
  const PATH = 'file:///cache/share/sticker-fotos.png'

  it('escribe el PNG y lo guarda con su nombre', async () => {
    const media = make()
    await expect(media.saveSticker(BLOB)).resolves.toBe('saved')
    expect(env.writeSticker).toHaveBeenCalledExactlyOnceWith(BLOB)
    expect(env.saveImage).toHaveBeenCalledExactlyOnceWith({
      path: PATH,
      name: 'el-templo-sticker',
    })
    expect(media.saving.value).toBe(false)
    expectNothingTouched()
  })

  it('sin permiso da permission', async () => {
    env.saveImage.mockRejectedValue({ code: 'PERMISSION' })
    const media = make()
    await expect(media.saveSticker(BLOB)).resolves.toBe('permission')
    expect(media.saving.value).toBe(false)
  })

  it.each(['FAILED', 'UNREADABLE', 'UNAVAILABLE', 'CANCELED'])(
    'un rechazo %s da failed',
    async (code) => {
      env.saveImage.mockRejectedValue({ code })
      const media = make()
      await expect(media.saveSticker(BLOB)).resolves.toBe('failed')
    },
  )

  it.each([{ saved: false }, {}, undefined, { saved: 'true' }])(
    'una respuesta sin saved true da failed (%o)',
    async (answer) => {
      env.saveImage.mockResolvedValue(answer)
      const media = make()
      await expect(media.saveSticker(BLOB)).resolves.toBe('failed')
    },
  )

  it('si no se puede escribir da failed, aunque el error hable de permisos', async () => {
    env.writeSticker.mockRejectedValue(new Error('Permission denied'))
    const media = make()
    await expect(media.saveSticker(BLOB)).resolves.toBe('failed')
    expect(env.saveImage).not.toHaveBeenCalled()
    expect(media.saving.value).toBe(false)
  })

  it('en una app vieja da failed sin escribir ni llamar', async () => {
    env.isAvailable.mockResolvedValue(OLD_APP)
    const media = make()
    await expect(media.saveSticker(BLOB)).resolves.toBe('failed')
    expect(env.writeSticker).not.toHaveBeenCalled()
    expect(env.saveImage).not.toHaveBeenCalled()
    expect(media.saving.value).toBe(false)
  })

  it('dos toques seguidos guardan una sola vez y los dos ven el mismo resultado', async () => {
    const saved = deferred<unknown>()
    env.saveImage.mockReturnValue(saved.promise)
    const media = make()
    const first = media.saveSticker(BLOB)
    expect(media.saving.value).toBe(true)
    const second = media.saveSticker(BLOB)
    await settle()
    saved.resolve({ saved: true })
    await expect(first).resolves.toBe('saved')
    await expect(second).resolves.toBe('saved')
    expect(env.writeSticker).toHaveBeenCalledTimes(1)
    expect(env.saveImage).toHaveBeenCalledTimes(1)
  })

  it('después de guardar se puede guardar otro', async () => {
    const media = make()
    await media.saveSticker(BLOB)
    await media.saveSticker(BLOB)
    expect(env.saveImage).toHaveBeenCalledTimes(2)
  })

  it('cleanup mientras se escribe no llama al guardado ni toca el estado', async () => {
    const written = deferred<string>()
    env.writeSticker.mockReturnValue(written.promise)
    const media = make()
    const result = media.saveSticker(BLOB)
    await settle()
    media.cleanup()
    expect(media.saving.value).toBe(false)
    written.resolve(PATH)
    await expect(result).resolves.toBe('failed')
    expect(env.saveImage).not.toHaveBeenCalled()
  })
})

describe('useShareMedia.ts (fuente)', () => {
  const SOURCE = readFileSync(
    fileURLToPath(new URL('../useShareMedia.ts', import.meta.url)),
    'utf8',
  )

  it('no toca la red, ni registra un compartido, ni importa el sistema de archivos', () => {
    expect(SOURCE).not.toMatch(/boot\/axios|\bapi\.|axios|\bfetch\(|XMLHttpRequest|sendBeacon/)
    expect(SOURCE).not.toMatch(/share-api|postShareEvent|runShare|applyShareResult/)
    expect(SOURCE).not.toContain('@capacitor/filesystem')
  })

  it('expone cleanup, sin onUnmounted ni console', () => {
    expect(SOURCE).toContain('cleanup')
    expect(SOURCE).not.toContain('onUnmounted')
    expect(SOURCE).not.toMatch(/console\./)
  })
})
