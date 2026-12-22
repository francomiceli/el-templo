import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useShareVideo } from '../useShareVideo'
import type { ShareVideoDeps } from '../useShareVideo'
import { SHARE_COPY } from '../share-copy'
import type { ComposedVideo, PickedVideo } from '../video-types'

vi.mock('src/utils/logger', () => ({
  createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}))

const PICKED: PickedVideo = {
  source: 'content://media/1',
  posterPath: 'file:///cache/share-video/cuadro.jpg',
  durationMs: 12000,
  width: 1080,
  height: 1920,
}
const COMPOSED: ComposedVideo = {
  uri: 'file:///cache/share-video/salida.mp4',
  durationMs: 12000,
  width: 1080,
  height: 1920,
  sizeBytes: 5000000,
}
const STICKER = new Blob(['png'], { type: 'image/png' })

interface Fake {
  deps: Partial<ShareVideoDeps>
  plugin: {
    pickVideo: ReturnType<typeof vi.fn>
    recordVideo: ReturnType<typeof vi.fn>
    compose: ReturnType<typeof vi.fn>
    cancel: ReturnType<typeof vi.fn>
    clearCache: ReturnType<typeof vi.fn>
    isAvailable: ReturnType<typeof vi.fn>
    addListener: ReturnType<typeof vi.fn>
  }
  remove: ReturnType<typeof vi.fn>
  emit: (percent: unknown) => void
  ensureCamera: ReturnType<typeof vi.fn>
  readPoster: ReturnType<typeof vi.fn>
  clearCache: ReturnType<typeof vi.fn>
}

function makeFake(supported = true): Fake {
  let listener: ((e: { percent: number }) => void) | null = null
  const remove = vi.fn().mockResolvedValue(undefined)
  const plugin = {
    pickVideo: vi.fn().mockResolvedValue(PICKED),
    recordVideo: vi.fn().mockResolvedValue(PICKED),
    compose: vi.fn().mockResolvedValue(COMPOSED),
    cancel: vi.fn().mockResolvedValue(undefined),
    clearCache: vi.fn().mockResolvedValue(undefined),
    isAvailable: vi.fn().mockResolvedValue({ available: true, canRecord: true }),
    addListener: vi.fn().mockImplementation((_n: string, fn: (e: { percent: number }) => void) => {
      listener = fn
      return Promise.resolve({ remove })
    }),
  }
  const ensureCamera = vi.fn().mockResolvedValue(true)
  const readPoster = vi.fn().mockResolvedValue('data:image/jpeg;base64,QQ==')
  const clearCache = vi.fn().mockResolvedValue(undefined)
  return {
    plugin,
    remove,
    ensureCamera,
    readPoster,
    clearCache,
    emit: (percent) => listener?.({ percent: percent as number }),
    deps: {
      supported: () => supported,
      plugin,
      ensureCamera,
      writeSticker: vi.fn().mockResolvedValue('file:///cache/share/sticker.png'),
      readPoster,
      clearCache,
    },
  }
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('useShareVideo: sin soporte', () => {
  it('no llama al plugin y devuelve false/null', async () => {
    const f = makeFake(false)
    const v = useShareVideo(f.deps)
    expect(v.supported).toBe(false)
    expect(await v.pickFromGallery()).toBe(false)
    expect(await v.record()).toBe(false)
    expect(await v.build(STICKER)).toBeNull()
    expect(f.plugin.pickVideo).not.toHaveBeenCalled()
    expect(f.plugin.recordVideo).not.toHaveBeenCalled()
    expect(f.plugin.compose).not.toHaveBeenCalled()
  })
})

describe('useShareVideo: elegir y grabar', () => {
  it('galería bien: queda video y cuadro', async () => {
    const f = makeFake()
    const v = useShareVideo(f.deps)
    expect(await v.pickFromGallery()).toBe(true)
    expect(v.video.value).toEqual(PICKED)
    expect(v.poster.value).toBe('data:image/jpeg;base64,QQ==')
    expect(v.picking.value).toBe(false)
  })

  it('respuesta con otra forma: UNREADABLE y sin video', async () => {
    const f = makeFake()
    f.plugin.pickVideo.mockResolvedValue({ source: 5 })
    const v = useShareVideo(f.deps)
    expect(await v.pickFromGallery()).toBe(false)
    expect(v.video.value).toBeNull()
    expect(v.notice.value?.tone).toBeDefined()
    expect(v.picking.value).toBe(false)
  })

  it('CANCELED: sin aviso ni cambios', async () => {
    const f = makeFake()
    f.plugin.pickVideo.mockRejectedValue({ code: 'CANCELED', message: 'x' })
    const v = useShareVideo(f.deps)
    expect(await v.pickFromGallery()).toBe(false)
    expect(v.notice.value).toBeNull()
    expect(v.video.value).toBeNull()
  })

  it('falla al leer el cuadro: aviso y sin video', async () => {
    const f = makeFake()
    f.readPoster.mockRejectedValue(new Error('x'))
    const v = useShareVideo(f.deps)
    expect(await v.pickFromGallery()).toBe(false)
    expect(v.video.value).toBeNull()
    expect(v.notice.value).not.toBeNull()
  })

  it('grabar con permiso negado: aviso y el plugin no se llama', async () => {
    const f = makeFake()
    f.ensureCamera.mockResolvedValue(false)
    const v = useShareVideo(f.deps)
    expect(await v.record()).toBe(false)
    expect(f.plugin.recordVideo).not.toHaveBeenCalled()
    expect(v.notice.value).not.toBeNull()
  })

  it('grabar bien pasa maxSeconds 30; NO_CAMERA deja aviso', async () => {
    const f = makeFake()
    const v = useShareVideo(f.deps)
    expect(await v.record()).toBe(true)
    expect(f.plugin.recordVideo).toHaveBeenCalledWith({ maxSeconds: 30 })
    f.plugin.recordVideo.mockRejectedValue({ code: 'NO_CAMERA' })
    expect(await v.record()).toBe(false)
    expect(v.notice.value).not.toBeNull()
  })

  it('elegir uno nuevo reemplaza al anterior; clear() lo saca y borra el aviso', async () => {
    const f = makeFake()
    const v = useShareVideo(f.deps)
    await v.pickFromGallery()
    f.plugin.pickVideo.mockResolvedValue({ ...PICKED, source: 'content://media/2' })
    await v.pickFromGallery()
    expect(v.video.value?.source).toBe('content://media/2')
    v.fail('FAILED')
    v.clear()
    expect(v.video.value).toBeNull()
    expect(v.poster.value).toBeNull()
    expect(v.notice.value).toBeNull()
  })

  it('adopt deja el video recuperado', async () => {
    const f = makeFake()
    const v = useShareVideo(f.deps)
    expect(await v.adopt(PICKED)).toBe(true)
    expect(v.video.value).toEqual(PICKED)
  })
})

describe('useShareVideo: build', () => {
  async function ready(f: Fake) {
    const v = useShareVideo(f.deps)
    await v.pickFromGallery()
    return v
  }

  it('bien: sube el porcentaje, devuelve el video y quita el listener', async () => {
    const f = makeFake()
    const v = await ready(f)
    f.plugin.compose.mockImplementation(async () => {
      f.emit(40)
      f.emit(250)
      return COMPOSED
    })
    expect(await v.build(STICKER)).toEqual(COMPOSED)
    expect(v.percent.value).toBe(100)
    expect(f.remove).toHaveBeenCalledTimes(1)
    expect(v.building.value).toBe(false)
    expect(f.plugin.compose).toHaveBeenCalledWith({
      source: PICKED.source,
      stickerPath: 'file:///cache/share/sticker.png',
      maxDurationMs: 30000,
      timeoutMs: 120000,
    })
  })

  it.each(['TIMEOUT', 'ENCODER', 'FAILED'])('%s: null y aviso', async (code) => {
    const f = makeFake()
    const v = await ready(f)
    f.plugin.compose.mockRejectedValue({ code, message: 'x' })
    expect(await v.build(STICKER)).toBeNull()
    expect(v.notice.value?.tone).toBe('error')
    expect(v.building.value).toBe(false)
    expect(f.remove).toHaveBeenCalledTimes(1)
  })

  it('CANCELED: null sin aviso', async () => {
    const f = makeFake()
    const v = await ready(f)
    f.plugin.compose.mockRejectedValue({ code: 'CANCELED' })
    expect(await v.build(STICKER)).toBeNull()
    expect(v.notice.value).toBeNull()
  })

  it('resultado con otra forma: FAILED', async () => {
    const f = makeFake()
    const v = await ready(f)
    f.plugin.compose.mockResolvedValue({ uri: '/sin/file' })
    expect(await v.build(STICKER)).toBeNull()
    expect(v.notice.value?.tone).toBe('error')
  })

  it('reloj propio: si compose nunca contesta, a los 130 s cancela y avisa', async () => {
    const f = makeFake()
    const v = await ready(f)
    f.plugin.compose.mockReturnValue(new Promise(() => undefined))
    const pending = v.build(STICKER)
    await vi.advanceTimersByTimeAsync(129000)
    expect(f.plugin.cancel).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1500)
    expect(await pending).toBeNull()
    expect(f.plugin.cancel).toHaveBeenCalledTimes(1)
    expect(v.notice.value?.tone).toBe('error')
    expect(v.building.value).toBe(false)
  })

  it('dos build a la vez: el segundo devuelve null', async () => {
    const f = makeFake()
    const v = await ready(f)
    let finish: (c: ComposedVideo) => void = () => undefined
    f.plugin.compose.mockReturnValue(new Promise<ComposedVideo>((r) => (finish = r)))
    const first = v.build(STICKER)
    expect(await v.build(STICKER)).toBeNull()
    await vi.advanceTimersByTimeAsync(0)
    finish(COMPOSED)
    expect(await first).toEqual(COMPOSED)
  })

  it('cancelBuild llama al plugin', async () => {
    const f = makeFake()
    const v = await ready(f)
    await v.cancelBuild()
    expect(f.plugin.cancel).toHaveBeenCalledTimes(1)
  })

  it('Cancelar mientras se escribe el sticker: no se arma nada y se suelta la espera', async () => {
    const f = makeFake()
    let written: (path: string) => void = () => undefined
    const writeSticker = vi
      .fn()
      .mockReturnValueOnce(new Promise<string>((r) => (written = r)))
      .mockResolvedValue('file:///cache/share/sticker.png')
    const v = useShareVideo({ ...f.deps, writeSticker })
    await v.pickFromGallery()
    const pending = v.build(STICKER)
    await vi.advanceTimersByTimeAsync(0)
    expect(v.building.value).toBe(true)
    await v.cancelBuild()
    written('file:///cache/share/sticker.png')
    expect(await pending).toBeNull()
    expect(f.plugin.compose).not.toHaveBeenCalled()
    expect(v.building.value).toBe(false)
    expect(v.notice.value).toBeNull()
    expect(f.remove).toHaveBeenCalledTimes(1)
    // Un armado nuevo después de cancelar sí corre.
    expect(await v.build(STICKER)).toEqual(COMPOSED)
    expect(f.plugin.compose).toHaveBeenCalledTimes(1)
  })

  it('cleanup en medio de un armado cancela, limpia la caché y la respuesta tardía no cambia nada', async () => {
    const f = makeFake()
    const v = await ready(f)
    let finish: (c: ComposedVideo) => void = () => undefined
    f.plugin.compose.mockReturnValue(new Promise<ComposedVideo>((r) => (finish = r)))
    const pending = v.build(STICKER)
    await vi.advanceTimersByTimeAsync(0)
    v.cleanup()
    await vi.advanceTimersByTimeAsync(0)
    expect(f.plugin.cancel).toHaveBeenCalledTimes(1)
    expect(f.clearCache).toHaveBeenCalledTimes(1)
    finish(COMPOSED)
    expect(await pending).toBeNull()
    expect(v.video.value).toBeNull()
    expect(v.notice.value).toBeNull()
    expect(v.building.value).toBe(false)
  })
})

describe('useShareVideo: nada rechaza', () => {
  it('con todas las dependencias tirando', async () => {
    const boom = (): never => {
      throw new Error('boom')
    }
    const f = makeFake()
    const v = useShareVideo({
      ...f.deps,
      ensureCamera: () => Promise.reject(new Error('boom')),
      writeSticker: () => Promise.reject(new Error('boom')),
      readPoster: () => Promise.reject(new Error('boom')),
      clearCache: () => Promise.reject(new Error('boom')),
      plugin: {
        isAvailable: boom,
        pickVideo: () => Promise.reject(new Error('boom')),
        recordVideo: boom,
        compose: boom,
        cancel: () => Promise.reject(new Error('boom')),
        clearCache: boom,
        addListener: boom,
      },
    })
    await expect(v.pickFromGallery()).resolves.toBe(false)
    await expect(v.record()).resolves.toBe(false)
    await expect(v.adopt(PICKED)).resolves.toBe(false)
    await expect(v.cancelBuild()).resolves.toBeUndefined()
    expect(() => v.cleanup()).not.toThrow()
    await vi.advanceTimersByTimeAsync(0)
  })

  it('build con sticker que no se puede escribir', async () => {
    const f = makeFake()
    const v = useShareVideo({ ...f.deps, writeSticker: () => Promise.reject(new Error('x')) })
    await v.adopt(PICKED)
    expect(await v.build(STICKER)).toBeNull()
    expect(v.building.value).toBe(false)
    expect(v.notice.value).not.toBeNull()
  })
})

describe('useShareVideo: huecos cerrados en el plan 12', () => {
  it('si el plugin corta la lectura del video, avisa y se puede seguir con otro', async () => {
    const f = makeFake()
    f.plugin.pickVideo.mockRejectedValueOnce({ code: 'UNREADABLE' })
    const v = useShareVideo(f.deps)
    expect(await v.pickFromGallery()).toBe(false)
    expect(v.picking.value).toBe(false)
    expect(v.notice.value?.text).toBe(SHARE_COPY.videoUnreadable)
    expect(await v.pickFromGallery()).toBe(true)
    expect(v.notice.value).toBeNull()
  })

  it('si falla escribir el sticker, el aviso es el genérico y no habla de permisos', async () => {
    const f = makeFake()
    const v = useShareVideo({
      ...f.deps,
      writeSticker: () => Promise.reject(new Error('EACCES: Permission denied')),
    })
    await v.pickFromGallery()
    expect(await v.build(STICKER)).toBeNull()
    expect(v.notice.value?.text).toBe(SHARE_COPY.videoFailed)
    expect(v.notice.value?.text).not.toBe(SHARE_COPY.videoPermission)
    expect(v.building.value).toBe(false)
    expect(f.plugin.compose).not.toHaveBeenCalled()
  })

  it('sin cámara, «Grabar» avisa sin pedir permiso ni abrir la cámara', async () => {
    const f = makeFake()
    f.plugin.isAvailable.mockResolvedValue({ available: true, canRecord: false })
    const v = useShareVideo(f.deps)
    expect(await v.record()).toBe(false)
    expect(v.notice.value?.text).toBe(SHARE_COPY.videoNoCamera)
    expect(f.ensureCamera).not.toHaveBeenCalled()
    expect(f.plugin.recordVideo).not.toHaveBeenCalled()
    expect(v.picking.value).toBe(false)
  })

  it('si no se puede saber si hay cámara, se sigue como antes', async () => {
    const f = makeFake()
    f.plugin.isAvailable.mockRejectedValue(new Error('boom'))
    const v = useShareVideo(f.deps)
    expect(await v.record()).toBe(true)
    expect(f.plugin.recordVideo).toHaveBeenCalledWith({ maxSeconds: 30 })
  })
})
