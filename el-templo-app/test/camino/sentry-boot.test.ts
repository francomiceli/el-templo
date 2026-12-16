import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { ref, nextTick } from 'vue'

// Fase 228 (228-21): el boot de Sentry con el contexto del camino. Lo que fija: sin DSN no se toca nada,
// con DSN las etiquetas siguen al perfil y a la tarjeta, y que la versión falle, tarde o Sentry se rompa
// nunca frena el arranque (T-228-21-02).

const h = vi.hoisted(() => ({
  init: vi.fn(),
  setUser: vi.fn(),
  setTag: vi.fn(),
  getAppVersion: vi.fn(),
}))

vi.mock('quasar/wrappers', () => ({ boot: (fn: unknown) => fn }))
vi.mock('@sentry/vue', () => ({
  init: h.init,
  setUser: h.setUser,
  setTag: h.setTag,
  browserTracingIntegration: () => ({}),
}))
vi.mock('src/utils/app-version', () => ({ getAppVersion: h.getAppVersion }))

// Refs nuevas en cada test: los `watch` del boot de un test anterior no se detienen (el boot real vive
// toda la sesión) y no deben reaccionar a los cambios del test siguiente.
type Profile = { id: number; camino?: unknown } | null
let profile = ref<Profile>(null)
let card = ref<string | undefined>(undefined)
vi.mock('src/stores/useUserStore', () => ({
  useUserStore: () => {
    const mine = profile
    return {
      get profile() {
        return mine.value
      },
    }
  },
}))
vi.mock('src/stores/useCaminoStore', () => ({
  useCaminoStore: () => {
    const mine = card
    return {
      state: {
        get card() {
          return mine.value
        },
      },
    }
  },
}))

import bootFn from 'src/boot/sentry'

type BootArgs = { app: unknown; router: unknown }
const run = bootFn as unknown as (a: BootArgs) => void
const args: BootArgs = { app: {}, router: {} }

function tagsSet(): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of h.setTag.mock.calls as Array<[string, string]>) out[k] = v
  return out
}

beforeEach(() => {
  vi.clearAllMocks()
  profile = ref<Profile>(null)
  card = ref<string | undefined>(undefined)
  h.getAppVersion.mockResolvedValue('1.11.0')
})
afterEach(() => {
  vi.unstubAllEnvs()
})

describe('boot/sentry con el contexto del camino', () => {
  it('sin DSN: no inicia Sentry, no pide la versión y no pone nada', () => {
    vi.stubEnv('VITE_SENTRY_DSN', '')
    run(args)
    expect(h.init).not.toHaveBeenCalled()
    expect(h.getAppVersion).not.toHaveBeenCalled()
    expect(h.setUser).not.toHaveBeenCalled()
    expect(h.setTag).not.toHaveBeenCalled()
  })

  it('con DSN y sesión del camino nuevo: usuario solo con id y las etiquetas', async () => {
    vi.stubEnv('VITE_SENTRY_DSN', 'https://x@example.invalid/1')
    profile.value = { id: 42, camino: { mode: 'nuevo', splashPending: false, on: true } }
    run(args)
    await vi.waitFor(() => expect(tagsSet().app_version).toBe('1.11.0'))
    expect(h.setUser).toHaveBeenLastCalledWith({ id: '42' })
    expect(tagsSet()).toEqual({ app_version: '1.11.0', camino: 'nuevo', primer_mes: 'si' })
  })

  it('el perfil que cambia (logout) deja a Sentry sin usuario y con camino=viejo', async () => {
    vi.stubEnv('VITE_SENTRY_DSN', 'https://x@example.invalid/1')
    profile.value = { id: 42, camino: { mode: 'nuevo', splashPending: false, on: true } }
    run(args)
    await vi.waitFor(() => expect(tagsSet().app_version).toBe('1.11.0'))
    profile.value = null
    await nextTick()
    expect(h.setUser).toHaveBeenLastCalledWith(null)
    expect(tagsSet()).toMatchObject({ camino: 'viejo', primer_mes: 'no' })
  })

  it('la tarjeta que pasa a pingpong marca primer_mes=si', async () => {
    vi.stubEnv('VITE_SENTRY_DSN', 'https://x@example.invalid/1')
    profile.value = { id: 5 }
    run(args)
    await vi.waitFor(() => expect(tagsSet().app_version).toBe('1.11.0'))
    expect(tagsSet().primer_mes).toBe('no')
    card.value = 'pingpong'
    await nextTick()
    expect(tagsSet()).toMatchObject({ camino: 'viejo', primer_mes: 'si' })
  })

  it('getAppVersion rechaza: el arranque sigue, sin app_version y con las otras etiquetas', async () => {
    vi.stubEnv('VITE_SENTRY_DSN', 'https://x@example.invalid/1')
    h.getAppVersion.mockRejectedValue(new Error('sin plugin'))
    profile.value = { id: 1 }
    expect(() => run(args)).not.toThrow()
    await Promise.resolve()
    await Promise.resolve()
    expect(h.init).toHaveBeenCalledTimes(1)
    expect(tagsSet()).toEqual({ camino: 'viejo', primer_mes: 'no' })
  })

  it('getAppVersion tarda: el boot vuelve ya, con las etiquetas que se conocen; la versión se suma después', async () => {
    vi.stubEnv('VITE_SENTRY_DSN', 'https://x@example.invalid/1')
    let resolve: (v: string) => void = () => {}
    h.getAppVersion.mockReturnValue(new Promise<string>((r) => (resolve = r)))
    profile.value = { id: 1 }
    run(args)
    expect(h.init).toHaveBeenCalledTimes(1)
    expect(tagsSet()).toEqual({ camino: 'viejo', primer_mes: 'no' })
    resolve('1.11.0')
    await vi.waitFor(() => expect(tagsSet().app_version).toBe('1.11.0'))
  })

  it('Sentry.setUser lanza: el boot no lanza ni ahora ni al cambiar el perfil', async () => {
    vi.stubEnv('VITE_SENTRY_DSN', 'https://x@example.invalid/1')
    h.setUser.mockImplementation(() => {
      throw new Error('sentry roto')
    })
    expect(() => run(args)).not.toThrow()
    profile.value = { id: 3 }
    await expect(nextTick()).resolves.toBeUndefined()
  })
})
