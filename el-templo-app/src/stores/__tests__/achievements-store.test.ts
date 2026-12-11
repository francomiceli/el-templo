import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

// Fase 226, plan 10: el store que comparten la barra, «Mis hazañas» y el aviso. Mismo patrón que
// el del resumen del plan: pedido en vuelo compartido, `generation` contra respuestas tardías y
// `reset()` al cerrar sesión (T-226-24).

vi.mock('src/boot/axios', () => ({
  api: { get: vi.fn(), post: vi.fn() },
}))

import { api } from 'src/boot/axios'
import { useAchievementsStore } from '../useAchievementsStore'
import type { AchievementsData, AchievementsResponse } from 'src/modules/share/achievement-types'

const URL = '/members/share/achievements'

function dataOf(sessions = 7): AchievementsData {
  return {
    eligible: true,
    canShare: true,
    podiumsEnabled: true,
    auraPerShare: 2,
    today: '2026-12-10',
    medals: {
      tenure: {
        step: null,
        nextStep: 3,
        missing: 2,
        shareRef: null,
        shared: false,
        isNew: false,
        months: 1,
      },
      sessions: {
        step: null,
        nextStep: 25,
        missing: 25 - sessions,
        shareRef: null,
        shared: false,
        isNew: false,
        count: sessions,
      },
      specials: {
        step: null,
        nextStep: 1,
        missing: 1,
        shareRef: null,
        shared: false,
        isNew: false,
        count: 0,
      },
      podium: { count: 0, recent: [] },
    },
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

type Reply = { data: AchievementsResponse }

describe('useAchievementsStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
  })

  it('carga buena: devuelve ok, guarda las hazañas y lastLoadOk queda true', async () => {
    const data = dataOf()
    vi.mocked(api.get).mockResolvedValue({ data })
    const store = useAchievementsStore()
    expect(store.data).toBeNull()
    expect(store.lastLoadOk).toBeNull()
    expect(await store.load()).toBe('ok')
    expect(store.data).toEqual(data)
    expect(store.lastLoadOk).toBe(true)
    expect(store.loading).toBe(false)
  })

  it('pide la ruta de las hazañas', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: dataOf() })
    await useAchievementsStore().load()
    expect(api.get).toHaveBeenCalledTimes(1)
    expect(vi.mocked(api.get).mock.calls[0]![0]).toBe(URL)
  })

  it('loading es true mientras el pedido está en vuelo', async () => {
    const d = deferred<Reply>()
    vi.mocked(api.get).mockReturnValue(d.promise)
    const store = useAchievementsStore()
    const pending = store.load()
    expect(store.loading).toBe(true)
    d.resolve({ data: dataOf() })
    await pending
    expect(store.loading).toBe(false)
  })

  it('dos load() seguidos comparten un solo pedido', async () => {
    const d = deferred<Reply>()
    vi.mocked(api.get).mockReturnValue(d.promise)
    const store = useAchievementsStore()
    const a = store.load()
    const b = store.load()
    expect(api.get).toHaveBeenCalledTimes(1)
    d.resolve({ data: dataOf() })
    expect(await Promise.all([a, b])).toEqual(['ok', 'ok'])
    expect(api.get).toHaveBeenCalledTimes(1)
  })

  it('terminado un pedido, el siguiente load() vuelve a pedir', async () => {
    vi.mocked(api.get).mockResolvedValueOnce({ data: dataOf(7) })
    vi.mocked(api.get).mockResolvedValueOnce({ data: dataOf(8) })
    const store = useAchievementsStore()
    await store.load()
    await store.load()
    expect(api.get).toHaveBeenCalledTimes(2)
    expect(store.data?.medals.sessions.count).toBe(8)
  })

  it('un alumno no elegible: ineligible y data en null', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { eligible: false } })
    const store = useAchievementsStore()
    expect(await store.load()).toBe('ineligible')
    expect(store.data).toBeNull()
    expect(store.lastLoadOk).toBe(true)
  })

  it('pasar a no elegible borra lo que había cargado', async () => {
    vi.mocked(api.get).mockResolvedValueOnce({ data: dataOf() })
    vi.mocked(api.get).mockResolvedValueOnce({ data: { eligible: false } })
    const store = useAchievementsStore()
    await store.load()
    expect(store.data).not.toBeNull()
    expect(await store.load()).toBe('ineligible')
    expect(store.data).toBeNull()
  })

  it('una falla sin dato previo: error, data null y lastLoadOk false', async () => {
    vi.mocked(api.get).mockRejectedValue(new Error('sin conexión'))
    const store = useAchievementsStore()
    expect(await store.load()).toBe('error')
    expect(store.data).toBeNull()
    expect(store.lastLoadOk).toBe(false)
    expect(store.loading).toBe(false)
  })

  it('una falla con dato previo conserva ese dato', async () => {
    const first = dataOf(7)
    vi.mocked(api.get).mockResolvedValueOnce({ data: first })
    vi.mocked(api.get).mockRejectedValueOnce(new Error('503'))
    const store = useAchievementsStore()
    await store.load()
    expect(await store.load()).toBe('error')
    expect(store.data).toEqual(first)
    expect(store.lastLoadOk).toBe(false)
  })

  it('después de una falla, otro load() vuelve a pedir', async () => {
    vi.mocked(api.get).mockRejectedValueOnce(new Error('x'))
    vi.mocked(api.get).mockResolvedValueOnce({ data: dataOf() })
    const store = useAchievementsStore()
    expect(await store.load()).toBe('error')
    expect(await store.load()).toBe('ok')
    expect(api.get).toHaveBeenCalledTimes(2)
  })

  it('T-226-24: reset() a mitad de pedido descarta la respuesta (stale) y no puebla', async () => {
    const d = deferred<Reply>()
    vi.mocked(api.get).mockReturnValue(d.promise)
    const store = useAchievementsStore()
    const pending = store.load()
    store.reset()
    d.resolve({ data: dataOf() })
    expect(await pending).toBe('stale')
    expect(store.data).toBeNull()
    expect(store.lastLoadOk).toBeNull()
    expect(store.loading).toBe(false)
  })

  it('T-226-24: una falla que llega después de reset() también es stale', async () => {
    const d = deferred<Reply>()
    vi.mocked(api.get).mockReturnValue(d.promise)
    const store = useAchievementsStore()
    const pending = store.load()
    store.reset()
    d.reject(new Error('tarde'))
    expect(await pending).toBe('stale')
    expect(store.lastLoadOk).toBeNull()
  })

  it('T-226-24: un no elegible que llega después de reset() no toca el estado', async () => {
    const d = deferred<Reply>()
    vi.mocked(api.get).mockReturnValue(d.promise)
    const store = useAchievementsStore()
    const pending = store.load()
    store.reset()
    d.resolve({ data: { eligible: false } })
    expect(await pending).toBe('stale')
    expect(store.lastLoadOk).toBeNull()
  })

  it('reset() y load() nuevo: gana el nuevo aunque el viejo responda después', async () => {
    const oldReq = deferred<Reply>()
    const newReq = deferred<Reply>()
    vi.mocked(api.get).mockReturnValueOnce(oldReq.promise).mockReturnValueOnce(newReq.promise)
    const store = useAchievementsStore()
    const oldLoad = store.load()
    store.reset()
    const newLoad = store.load()
    expect(api.get).toHaveBeenCalledTimes(2)
    expect(store.loading).toBe(true)

    const mine = dataOf(9)
    newReq.resolve({ data: mine })
    expect(await newLoad).toBe('ok')
    expect(store.data).toEqual(mine)

    oldReq.resolve({ data: dataOf(1) })
    expect(await oldLoad).toBe('stale')
    expect(store.data).toEqual(mine)
    expect(store.loading).toBe(false)
  })

  it('el pedido viejo que termina no baja loading del pedido nuevo en vuelo', async () => {
    const oldReq = deferred<Reply>()
    const newReq = deferred<Reply>()
    vi.mocked(api.get).mockReturnValueOnce(oldReq.promise).mockReturnValueOnce(newReq.promise)
    const store = useAchievementsStore()
    const oldLoad = store.load()
    store.reset()
    const newLoad = store.load()
    oldReq.resolve({ data: dataOf() })
    await oldLoad
    expect(store.loading).toBe(true)
    void store.load()
    expect(api.get).toHaveBeenCalledTimes(2)
    newReq.resolve({ data: dataOf() })
    await newLoad
  })

  it('reset() limpia data, loading y lastLoadOk', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: dataOf() })
    const store = useAchievementsStore()
    await store.load()
    store.reset()
    expect(store.data).toBeNull()
    expect(store.loading).toBe(false)
    expect(store.lastLoadOk).toBeNull()
  })

  it('cleanup() hace lo mismo que reset()', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: dataOf() })
    const store = useAchievementsStore()
    await store.load()
    store.cleanup()
    expect(store.data).toBeNull()
    expect(store.lastLoadOk).toBeNull()
  })

  it('ningún load() escribe en el servidor', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: dataOf() })
    await useAchievementsStore().load()
    expect(api.post).not.toHaveBeenCalled()
  })
})
