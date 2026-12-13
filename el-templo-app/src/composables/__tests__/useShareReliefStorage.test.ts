import { describe, it, expect, beforeEach, vi } from 'vitest'

// Mismo armado que useTipsSeenStorage.test.ts, con la plataforma como variable para probar las dos
// ramas (Preferences en nativo, localStorage en web).
const platform = vi.hoisted(() => ({ native: false }))
const warn = vi.hoisted(() => vi.fn())

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => platform.native },
}))
vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    get: vi.fn(),
    set: vi.fn(),
    remove: vi.fn(),
  },
}))
vi.mock('src/utils/logger', () => ({
  createLogger: () => ({
    debug: vi.fn(),
    info: vi.fn(),
    warn,
    error: vi.fn(),
  }),
}))

import { Preferences } from '@capacitor/preferences'
import { SHARE_RELIEF_KEY, useShareReliefStorage } from '../useShareReliefStorage'

type FakeLocalStorage = {
  getItem: (k: string) => string | null
  setItem: (k: string, v: string) => void
  removeItem: (k: string) => void
}

function installLocalStorage(overrides: Partial<FakeLocalStorage> = {}) {
  const store = new Map<string, string>()
  const ls: FakeLocalStorage = {
    getItem: (k) => (store.has(k) ? (store.get(k) as string) : null),
    setItem: (k, v) => {
      store.set(k, v)
    },
    removeItem: (k) => {
      store.delete(k)
    },
    ...overrides,
  }
  ;(globalThis as unknown as { localStorage: FakeLocalStorage }).localStorage = ls
  return store
}

describe('useShareReliefStorage: en la web (localStorage)', () => {
  let store: Map<string, string>

  beforeEach(() => {
    platform.native = false
    warn.mockClear()
    store = installLocalStorage()
  })

  it('la clave es por teléfono: no lleva id de alumno', () => {
    expect(SHARE_RELIEF_KEY).toBe('eltemplo.shareRelief')
  })

  it('sin nada guardado abre en «anillas»', async () => {
    const { load } = useShareReliefStorage()
    expect(await load()).toBe('anillas')
    expect(warn).not.toHaveBeenCalled()
  })

  it.each(['anillas', 'barra', 'templo'] as const)(
    'guarda «%s» tal cual y lo vuelve a leer',
    async (id) => {
      const { load, save } = useShareReliefStorage()
      await save(id)
      expect(store.get(SHARE_RELIEF_KEY)).toBe(id)
      expect(await load()).toBe(id)
    },
  )

  it('la última elección pisa a la anterior', async () => {
    const { load, save } = useShareReliefStorage()
    await save('barra')
    await save('templo')
    expect(await load()).toBe('templo')
  })

  it.each(['sunion', '', 'BARRA', ' barra', 'barra\n'])(
    'un valor guardado inválido (%j) cae a «anillas»',
    async (basura) => {
      store.set(SHARE_RELIEF_KEY, basura)
      const { load } = useShareReliefStorage()
      expect(await load()).toBe('anillas')
    },
  )

  it('si leer lanza, abre en «anillas», avisa con el mensaje del error y no rechaza', async () => {
    installLocalStorage({
      getItem: () => {
        throw new Error('bloqueado')
      },
    })
    const { load } = useShareReliefStorage()
    await expect(load()).resolves.toBe('anillas')
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0]?.[1]).toEqual({ err: 'bloqueado' })
  })

  it('si guardar lanza, resuelve igual y avisa con el mensaje del error', async () => {
    installLocalStorage({
      setItem: () => {
        throw new Error('cuota')
      },
    })
    const { save } = useShareReliefStorage()
    await expect(save('barra')).resolves.toBeUndefined()
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0]?.[1]).toEqual({ err: 'cuota' })
  })

  it('un error que no es Error se avisa como texto', async () => {
    installLocalStorage({
      getItem: () => {
        throw 'roto'
      },
    })
    const { load } = useShareReliefStorage()
    await expect(load()).resolves.toBe('anillas')
    expect(warn.mock.calls[0]?.[1]).toEqual({ err: 'roto' })
  })
})

describe('useShareReliefStorage: en el teléfono (Preferences)', () => {
  const get = vi.mocked(Preferences.get)
  const set = vi.mocked(Preferences.set)
  let store: Map<string, string>

  beforeEach(() => {
    platform.native = true
    warn.mockClear()
    get.mockReset()
    set.mockReset()
    store = installLocalStorage()
  })

  it('load lee la clave con Preferences y no toca localStorage', async () => {
    get.mockResolvedValue({ value: 'templo' })
    const { load } = useShareReliefStorage()
    expect(await load()).toBe('templo')
    expect(get).toHaveBeenCalledWith({ key: SHARE_RELIEF_KEY })
    expect(store.size).toBe(0)
  })

  it('save escribe con Preferences y no toca localStorage', async () => {
    set.mockResolvedValue(undefined)
    const { save } = useShareReliefStorage()
    await save('templo')
    expect(set).toHaveBeenCalledWith({ key: SHARE_RELIEF_KEY, value: 'templo' })
    expect(store.size).toBe(0)
  })

  it('sin valor guardado (null) abre en «anillas»', async () => {
    get.mockResolvedValue({ value: null })
    const { load } = useShareReliefStorage()
    expect(await load()).toBe('anillas')
  })

  it('un valor inválido guardado cae a «anillas»', async () => {
    get.mockResolvedValue({ value: 'sunion' })
    const { load } = useShareReliefStorage()
    expect(await load()).toBe('anillas')
  })

  it('si Preferences.get rechaza, abre en «anillas» y avisa', async () => {
    get.mockRejectedValue(new Error('sin acceso'))
    const { load } = useShareReliefStorage()
    await expect(load()).resolves.toBe('anillas')
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0]?.[1]).toEqual({ err: 'sin acceso' })
  })

  it('si Preferences.set rechaza, save resuelve y avisa', async () => {
    set.mockRejectedValue(new Error('disco lleno'))
    const { save } = useShareReliefStorage()
    await expect(save('barra')).resolves.toBeUndefined()
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0]?.[1]).toEqual({ err: 'disco lleno' })
  })
})
