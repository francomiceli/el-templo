import { describe, it, expect, beforeEach, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// El arranque que vuelve a Compartir cuando el teléfono cerró la app con la cámara abierta. Lo que
// fija: solo actúa si hay una pieza anotada y sigue la sesión, la foto solo se espera con la cámara
// de Android (en el resto se avisa que se perdió), los resultados de otros plugins se ignoran y la
// navegación espera a que el router esté listo.

const env = vi.hoisted(() => ({
  native: true,
  platform: 'android',
  authenticated: true,
  point: null as unknown,
  addListenerFails: false,
}))
const spies = vi.hoisted(() => ({
  addListener: vi.fn(),
  offer: vi.fn(),
  offerVideo: vi.fn(),
  offerMedia: vi.fn(),
  clearVideoCache: vi.fn(),
  resume: vi.fn(),
}))

vi.mock('quasar/wrappers', () => ({ boot: (fn: unknown) => fn }))
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => env.native, getPlatform: () => env.platform },
}))
vi.mock('@capacitor/app', () => ({ App: { addListener: spies.addListener } }))
vi.mock('src/utils/logger', () => ({
  createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}))
vi.mock('src/stores/useAuthStore', () => ({
  useAuthStore: () => ({ isAuthenticated: env.authenticated }),
}))
vi.mock('src/stores/useSharePieceStore', () => ({
  useSharePieceStore: () => ({ resume: spies.resume }),
}))
vi.mock('src/modules/share/share-resume', async (original) => {
  const actual = await original<typeof import('src/modules/share/share-resume')>()
  return {
    restoredPhotoOf: actual.restoredPhotoOf,
    restoredVideoOf: actual.restoredVideoOf,
    isVideoSource: actual.isVideoSource,
    keepsCache: actual.keepsCache,
    restoredMediaOf: actual.restoredMediaOf,
    offerRestoredMedia: spies.offerMedia,
    offerRestoredVideo: spies.offerVideo,
    takeResumePoint: () => Promise.resolve(env.point),
    offerRestoredPhoto: spies.offer,
  }
})

vi.mock('src/modules/share/video-cache', () => ({ clearVideoCache: spies.clearVideoCache }))

import bootShareResume from '../share-resume'

type BootFn = (ctx: { router: unknown }) => Promise<void>
const run = bootShareResume as unknown as BootFn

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

function makeRouter(push: () => Promise<unknown> = () => Promise.resolve(undefined)) {
  let ready: () => void = () => undefined
  const isReady = vi.fn(
    () =>
      new Promise<void>((resolve) => {
        ready = resolve
      }),
  )
  const pushSpy = vi.fn(push)
  return { router: { isReady, push: pushSpy }, pushSpy, becomeReady: () => ready() }
}

/** Deja correr las promesas encadenadas (isReady → push → catch). */
async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) await Promise.resolve()
}

/** El callback que el boot registró para `appRestoredResult`. */
function restoredListener(): (event: unknown) => void {
  const call = spies.addListener.mock.calls[0]
  expect(call?.[0]).toBe('appRestoredResult')
  return call?.[1] as (event: unknown) => void
}

beforeEach(() => {
  env.native = true
  env.platform = 'android'
  env.authenticated = true
  env.point = { source: 'camera', piece: PIECE }
  env.addListenerFails = false
  spies.addListener.mockReset().mockImplementation(() => {
    if (env.addListenerFails) return Promise.reject(new Error('sin plugin'))
    return Promise.resolve({ remove: vi.fn() })
  })
  spies.offer.mockReset()
  spies.offerVideo.mockReset()
  spies.offerMedia.mockReset()
  spies.clearVideoCache.mockReset().mockResolvedValue(undefined)
  spies.resume.mockReset()
})

describe('boot share-resume con video', () => {
  const PICKED = {
    source: 'content://media/picker/0/video/1',
    posterPath: 'file:///cache/share-video/cuadro.jpg',
    durationMs: 9000,
    width: 1080,
    height: 1920,
  }

  it('sin punto de retorno limpia la caché del video, sin frenar el arranque', async () => {
    env.point = null
    spies.clearVideoCache.mockReturnValue(new Promise(() => undefined))
    const { router } = makeRouter()
    await run({ router })
    expect(spies.clearVideoCache).toHaveBeenCalledTimes(1)
  })

  it('con un punto de foto también limpia la caché del video', async () => {
    const { router } = makeRouter()
    await run({ router })
    expect(spies.clearVideoCache).toHaveBeenCalledTimes(1)
  })

  it('si falla la limpieza el arranque sigue y vuelve a Compartir', async () => {
    spies.clearVideoCache.mockRejectedValue(new Error('disco roto'))
    const { router, pushSpy, becomeReady } = makeRouter()
    await run({ router })
    becomeReady()
    await settle()
    expect(pushSpy).toHaveBeenCalledExactlyOnceWith({ name: 'compartir' })
  })

  it('si la limpieza tira en seco el arranque tampoco se cae', async () => {
    spies.clearVideoCache.mockImplementation(() => {
      throw new Error('sin plugin')
    })
    const { router } = makeRouter()
    await expect(run({ router })).resolves.toBeUndefined()
  })

  it('si leer el punto tira, el arranque no se cae', async () => {
    env.point = { source: 'video-camera', piece: null }
    const { router } = makeRouter()
    await expect(run({ router })).resolves.toBeUndefined()
  })

  it.each(['video-camera', 'video-gallery'])(
    '%s en Android: NO limpia la caché, escucha el video y vuelve a Compartir',
    async (source) => {
      env.point = { source, piece: PIECE }
      const { router, pushSpy, becomeReady } = makeRouter()
      await run({ router })
      expect(spies.clearVideoCache).not.toHaveBeenCalled()
      expect(spies.resume).toHaveBeenCalledExactlyOnceWith(PIECE)
      restoredListener()({
        pluginId: 'TemploVideo',
        methodName: 'pickVideo',
        success: true,
        data: PICKED,
      })
      expect(spies.offerVideo).toHaveBeenCalledExactlyOnceWith({ kind: 'video', picked: PICKED })
      expect(spies.offer).not.toHaveBeenCalled()
      becomeReady()
      await settle()
      expect(pushSpy).toHaveBeenCalledExactlyOnceWith({ name: 'compartir' })
    },
  )

  it('el resultado de otro plugin no se toma por el video', async () => {
    env.point = { source: 'video-camera', piece: PIECE }
    const { router } = makeRouter()
    await run({ router })
    restoredListener()({ pluginId: 'Camera', methodName: 'getPhoto', success: true, data: {} })
    expect(spies.offerVideo).not.toHaveBeenCalled()
  })

  it('si no se puede escuchar, vuelve a Compartir con el video perdido', async () => {
    env.point = { source: 'video-gallery', piece: PIECE }
    env.addListenerFails = true
    const { router, pushSpy, becomeReady } = makeRouter()
    await run({ router })
    expect(spies.offerVideo).toHaveBeenCalledExactlyOnceWith({ kind: 'lost' })
    becomeReady()
    await settle()
    expect(pushSpy).toHaveBeenCalledTimes(1)
  })

  it('iPhone: el video no vuelve, se avisa en el acto y no se escucha nada', async () => {
    env.platform = 'ios'
    env.point = { source: 'video-camera', piece: PIECE }
    const { router } = makeRouter()
    await run({ router })
    expect(spies.addListener).not.toHaveBeenCalled()
    expect(spies.offerVideo).toHaveBeenCalledExactlyOnceWith({ kind: 'lost' })
    expect(spies.clearVideoCache).not.toHaveBeenCalled()
  })

  it('armado cortado: limpia la caché, repone la pieza, avisa y vuelve a Compartir', async () => {
    env.point = { source: 'video-export', piece: PIECE }
    const { router, pushSpy, becomeReady } = makeRouter()
    await run({ router })
    expect(spies.clearVideoCache).toHaveBeenCalledTimes(1)
    expect(spies.resume).toHaveBeenCalledExactlyOnceWith(PIECE)
    expect(spies.offerVideo).toHaveBeenCalledExactlyOnceWith({ kind: 'export-failed' })
    expect(spies.addListener).not.toHaveBeenCalled()
    becomeReady()
    await settle()
    expect(pushSpy).toHaveBeenCalledExactlyOnceWith({ name: 'compartir' })
  })

  it('sin sesión no vuelve a Compartir, pero igual limpia lo del armado cortado', async () => {
    env.authenticated = false
    env.point = { source: 'video-export', piece: PIECE }
    const { router, pushSpy } = makeRouter()
    await run({ router })
    expect(spies.clearVideoCache).toHaveBeenCalledTimes(1)
    expect(spies.resume).not.toHaveBeenCalled()
    expect(pushSpy).not.toHaveBeenCalled()
  })
})

describe('boot share-resume con la galería única', () => {
  const PHOTO = { photoPath: 'file:///cache/share-video/foto.jpg', width: 1280, height: 1920 }

  beforeEach(() => {
    env.point = { source: 'media', piece: PIECE }
  })

  it('en Android NO limpia la caché, ofrece lo que venga y vuelve a Compartir', async () => {
    const { router, pushSpy, becomeReady } = makeRouter()
    await run({ router })
    expect(spies.clearVideoCache).not.toHaveBeenCalled()
    expect(spies.resume).toHaveBeenCalledExactlyOnceWith(PIECE)
    expect(spies.offerMedia).not.toHaveBeenCalled()
    restoredListener()({
      pluginId: 'TemploVideo',
      methodName: 'pickMedia',
      success: true,
      data: PHOTO,
    })
    expect(spies.offerMedia).toHaveBeenCalledExactlyOnceWith({
      kind: 'photo-file',
      path: PHOTO.photoPath,
    })
    expect(spies.offer).not.toHaveBeenCalled()
    expect(spies.offerVideo).not.toHaveBeenCalled()
    becomeReady()
    await settle()
    expect(pushSpy).toHaveBeenCalledExactlyOnceWith({ name: 'compartir' })
  })

  it('el resultado de otro método no se toma por lo elegido', async () => {
    const { router } = makeRouter()
    await run({ router })
    restoredListener()({ pluginId: 'Camera', methodName: 'getPhoto', success: true, data: {} })
    restoredListener()({
      pluginId: 'TemploVideo',
      methodName: 'pickVideo',
      success: true,
      data: {},
    })
    expect(spies.offerMedia).not.toHaveBeenCalled()
  })

  it('si no se puede escuchar, vuelve a Compartir con lo elegido perdido', async () => {
    env.addListenerFails = true
    const { router, pushSpy, becomeReady } = makeRouter()
    await run({ router })
    expect(spies.offerMedia).toHaveBeenCalledExactlyOnceWith({ kind: 'lost' })
    becomeReady()
    await settle()
    expect(pushSpy).toHaveBeenCalledTimes(1)
  })

  it('iPhone: no vuelve, se avisa en el acto y no se escucha nada', async () => {
    env.platform = 'ios'
    const { router, pushSpy, becomeReady } = makeRouter()
    await run({ router })
    expect(spies.addListener).not.toHaveBeenCalled()
    expect(spies.offerMedia).toHaveBeenCalledExactlyOnceWith({ kind: 'lost' })
    expect(spies.clearVideoCache).not.toHaveBeenCalled()
    becomeReady()
    await settle()
    expect(pushSpy).toHaveBeenCalledExactlyOnceWith({ name: 'compartir' })
  })

  it('sin sesión no ofrece nada ni navega', async () => {
    env.authenticated = false
    const { router, pushSpy, becomeReady } = makeRouter()
    await run({ router })
    becomeReady()
    await settle()
    expect(spies.resume).not.toHaveBeenCalled()
    expect(spies.addListener).not.toHaveBeenCalled()
    expect(spies.offerMedia).not.toHaveBeenCalled()
    expect(pushSpy).not.toHaveBeenCalled()
  })
})

describe('boot share-resume', () => {
  it('en la web no hace nada', async () => {
    env.native = false
    const { router, pushSpy } = makeRouter()
    await run({ router })
    expect(spies.resume).not.toHaveBeenCalled()
    expect(spies.addListener).not.toHaveBeenCalled()
    expect(router.isReady).not.toHaveBeenCalled()
    expect(pushSpy).not.toHaveBeenCalled()
  })

  it('sin pieza anotada el arranque sigue como siempre', async () => {
    env.point = null
    const { router, pushSpy } = makeRouter()
    await run({ router })
    expect(spies.resume).not.toHaveBeenCalled()
    expect(spies.addListener).not.toHaveBeenCalled()
    expect(spies.offer).not.toHaveBeenCalled()
    expect(pushSpy).not.toHaveBeenCalled()
  })

  it('sin sesión no vuelve a Compartir aunque haya una pieza anotada', async () => {
    env.authenticated = false
    const { router, pushSpy, becomeReady } = makeRouter()
    await run({ router })
    becomeReady()
    await settle()
    expect(spies.resume).not.toHaveBeenCalled()
    expect(spies.addListener).not.toHaveBeenCalled()
    expect(pushSpy).not.toHaveBeenCalled()
  })

  it('cámara de Android: repone la pieza, escucha la foto y navega cuando el router está listo', async () => {
    const { router, pushSpy, becomeReady } = makeRouter()
    await run({ router })
    expect(spies.resume).toHaveBeenCalledExactlyOnceWith(PIECE)
    expect(spies.addListener).toHaveBeenCalledTimes(1)
    // Todavía no se sabe nada de la foto, y no se navega antes de que el router esté listo.
    expect(spies.offer).not.toHaveBeenCalled()
    expect(pushSpy).not.toHaveBeenCalled()
    becomeReady()
    await settle()
    expect(pushSpy).toHaveBeenCalledExactlyOnceWith({ name: 'compartir' })
  })

  it('la foto que devuelve Android pasa a la pantalla de Compartir', async () => {
    const { router } = makeRouter()
    await run({ router })
    restoredListener()({
      pluginId: 'Camera',
      methodName: 'getPhoto',
      success: true,
      data: { base64String: 'QUJD' },
    })
    expect(spies.offer).toHaveBeenCalledExactlyOnceWith({
      kind: 'photo',
      dataUrl: 'data:image/jpeg;base64,QUJD',
    })
  })

  it('cancelar la cámara llega como cancelado, no como foto perdida', async () => {
    const { router } = makeRouter()
    await run({ router })
    restoredListener()({
      pluginId: 'Camera',
      methodName: 'getPhoto',
      success: false,
      error: { message: 'User cancelled photos app' },
    })
    expect(spies.offer).toHaveBeenCalledExactlyOnceWith({ kind: 'canceled' })
  })

  it('el resultado de otro plugin se ignora', async () => {
    const { router } = makeRouter()
    await run({ router })
    restoredListener()({ pluginId: 'Share', methodName: 'share', success: true, data: {} })
    expect(spies.offer).not.toHaveBeenCalled()
  })

  it('galería de Android: el teléfono no devuelve la foto, se avisa en el acto y no se escucha nada', async () => {
    env.point = { source: 'photos', piece: PIECE }
    const { router, pushSpy, becomeReady } = makeRouter()
    await run({ router })
    expect(spies.resume).toHaveBeenCalledExactlyOnceWith(PIECE)
    expect(spies.addListener).not.toHaveBeenCalled()
    expect(spies.offer).toHaveBeenCalledExactlyOnceWith({ kind: 'lost' })
    becomeReady()
    await settle()
    expect(pushSpy).toHaveBeenCalledExactlyOnceWith({ name: 'compartir' })
  })

  it('iPhone: tampoco devuelve la foto, ni siquiera con la cámara', async () => {
    env.platform = 'ios'
    const { router } = makeRouter()
    await run({ router })
    expect(spies.resume).toHaveBeenCalledExactlyOnceWith(PIECE)
    expect(spies.addListener).not.toHaveBeenCalled()
    expect(spies.offer).toHaveBeenCalledExactlyOnceWith({ kind: 'lost' })
  })

  it('si no se puede escuchar el evento, vuelve a Compartir igual y avisa que la foto se perdió', async () => {
    env.addListenerFails = true
    const { router, pushSpy, becomeReady } = makeRouter()
    await expect(run({ router })).resolves.toBeUndefined()
    expect(spies.offer).toHaveBeenCalledExactlyOnceWith({ kind: 'lost' })
    becomeReady()
    await settle()
    expect(pushSpy).toHaveBeenCalledTimes(1)
  })

  it('si la navegación falla, el arranque no se rompe', async () => {
    const { router, becomeReady } = makeRouter(() => Promise.reject(new Error('sin ruta')))
    await expect(run({ router })).resolves.toBeUndefined()
    becomeReady()
    await expect(settle()).resolves.toBeUndefined()
  })
})

describe('registro del boot', () => {
  const CONFIG = readFileSync(
    fileURLToPath(new URL('../../../quasar.config.js', import.meta.url)),
    'utf8',
  )
  const boots = /boot:\s*\[([\s\S]*?)\]/.exec(CONFIG)?.[1] ?? ''
  const order = [...boots.matchAll(/'([\w-]+)'/g)].map((m) => m[1])

  it('está en la lista de boots, una sola vez', () => {
    expect(order.filter((name) => name === 'share-resume')).toHaveLength(1)
  })

  it('va después de sentry y de auth: necesita saber si hay sesión', () => {
    expect(order.indexOf('share-resume')).toBeGreaterThan(order.indexOf('auth'))
    expect(order.indexOf('share-resume')).toBeGreaterThan(order.indexOf('sentry'))
  })
})
