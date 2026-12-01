import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

vi.mock('src/boot/axios', () => ({
  api: { get: vi.fn(), post: vi.fn() },
}))

import { api } from 'src/boot/axios'
import { usePlanSummaryStore } from '../usePlanSummaryStore'
import type { PlanSummary } from 'src/modules/plan/types'

const URL = '/members/subscription/me/plan-summary'

function summaryOf(hasUnseen = false): PlanSummary {
  return { current: null, next: null, history: [], hasUnseen }
}

/** Respuesta controlable a mano para observar el estado "en vuelo". */
function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('usePlanSummaryStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
  })

  it('carga buena: devuelve ok, guarda el resumen y lastLoadOk queda true', async () => {
    const summary = summaryOf()
    vi.mocked(api.get).mockResolvedValue({ data: summary })
    const store = usePlanSummaryStore()
    const result = await store.load()
    expect(result).toEqual({ status: 'ok', summary })
    expect(store.summary).toEqual(summary)
    expect(store.lastLoadOk).toBe(true)
    expect(store.loading).toBe(false)
  })

  it('pide la URL del resumen del plan', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: summaryOf() })
    await usePlanSummaryStore().load()
    expect(api.get).toHaveBeenCalledTimes(1)
    expect(vi.mocked(api.get).mock.calls[0]![0]).toBe(URL)
  })

  it('loading es true mientras el pedido está en vuelo', async () => {
    const d = deferred<{ data: PlanSummary }>()
    vi.mocked(api.get).mockReturnValue(d.promise)
    const store = usePlanSummaryStore()
    expect(store.loading).toBe(false)
    const pending = store.load()
    expect(store.loading).toBe(true)
    d.resolve({ data: summaryOf() })
    await pending
    expect(store.loading).toBe(false)
  })

  it('falla sin resumen anterior: error con el mensaje, summary null, lastLoadOk false', async () => {
    vi.mocked(api.get).mockRejectedValue(new Error('sin conexión'))
    const store = usePlanSummaryStore()
    const result = await store.load()
    expect(result).toEqual({ status: 'error', message: 'sin conexión' })
    expect(store.summary).toBeNull()
    expect(store.lastLoadOk).toBe(false)
    expect(store.loading).toBe(false)
  })

  it('DP-15: una falla con resumen anterior conserva ese resumen', async () => {
    const first = summaryOf(true)
    vi.mocked(api.get).mockResolvedValueOnce({ data: first })
    const store = usePlanSummaryStore()
    await store.load()
    vi.mocked(api.get).mockRejectedValueOnce(new Error('503'))
    const result = await store.load()
    expect(result.status).toBe('error')
    expect(store.summary).toEqual(first)
    expect(store.lastLoadOk).toBe(false)
  })

  it('un error que no es Error: el mensaje es ese texto', async () => {
    vi.mocked(api.get).mockRejectedValue('texto suelto')
    const result = await usePlanSummaryStore().load()
    expect(result).toEqual({ status: 'error', message: 'texto suelto' })
  })

  it('DP-13: dos load() seguidos hacen UNA sola llamada y resuelven igual', async () => {
    const d = deferred<{ data: PlanSummary }>()
    vi.mocked(api.get).mockReturnValue(d.promise)
    const store = usePlanSummaryStore()
    const a = store.load()
    const b = store.load()
    expect(api.get).toHaveBeenCalledTimes(1)
    d.resolve({ data: summaryOf() })
    const [ra, rb] = await Promise.all([a, b])
    expect(ra).toEqual(rb)
    expect(ra.status).toBe('ok')
    expect(api.get).toHaveBeenCalledTimes(1)
  })

  it('después de terminar, otro load() vuelve a pedir', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: summaryOf() })
    const store = usePlanSummaryStore()
    await store.load()
    await store.load()
    expect(api.get).toHaveBeenCalledTimes(2)
  })

  it('después de una falla, otro load() vuelve a pedir (no se queda con el pedido fallado)', async () => {
    vi.mocked(api.get).mockRejectedValueOnce(new Error('x'))
    vi.mocked(api.get).mockResolvedValueOnce({ data: summaryOf() })
    const store = usePlanSummaryStore()
    expect((await store.load()).status).toBe('error')
    expect((await store.load()).status).toBe('ok')
    expect(api.get).toHaveBeenCalledTimes(2)
  })

  it('T-220-01: reset() a mitad de pedido descarta la respuesta (stale) y no repuebla', async () => {
    const d = deferred<{ data: PlanSummary }>()
    vi.mocked(api.get).mockReturnValue(d.promise)
    const store = usePlanSummaryStore()
    const pending = store.load()
    store.reset()
    d.resolve({ data: summaryOf(true) })
    expect(await pending).toEqual({ status: 'stale' })
    expect(store.summary).toBeNull()
    expect(store.lastLoadOk).toBeNull()
    expect(store.loading).toBe(false)
  })

  it('T-220-01: una falla que llega después de reset() también es stale y no toca el estado', async () => {
    const d = deferred<{ data: PlanSummary }>()
    vi.mocked(api.get).mockReturnValue(d.promise)
    const store = usePlanSummaryStore()
    const pending = store.load()
    store.reset()
    d.reject(new Error('tarde'))
    expect(await pending).toEqual({ status: 'stale' })
    expect(store.lastLoadOk).toBeNull()
  })

  it('reset() y load() nuevo: pide de nuevo y gana el nuevo aunque el viejo responda después', async () => {
    const oldReq = deferred<{ data: PlanSummary }>()
    const newReq = deferred<{ data: PlanSummary }>()
    vi.mocked(api.get).mockReturnValueOnce(oldReq.promise).mockReturnValueOnce(newReq.promise)
    const store = usePlanSummaryStore()
    const oldLoad = store.load()
    store.reset()
    const newLoad = store.load()
    expect(api.get).toHaveBeenCalledTimes(2)
    expect(store.loading).toBe(true)

    const newSummary = summaryOf(false)
    newReq.resolve({ data: newSummary })
    expect((await newLoad).status).toBe('ok')
    expect(store.summary).toEqual(newSummary)

    oldReq.resolve({ data: summaryOf(true) })
    expect(await oldLoad).toEqual({ status: 'stale' })
    expect(store.summary).toEqual(newSummary)
    expect(store.loading).toBe(false)
  })

  it('el pedido viejo que termina no baja loading del pedido nuevo en vuelo', async () => {
    const oldReq = deferred<{ data: PlanSummary }>()
    const newReq = deferred<{ data: PlanSummary }>()
    vi.mocked(api.get).mockReturnValueOnce(oldReq.promise).mockReturnValueOnce(newReq.promise)
    const store = usePlanSummaryStore()
    const oldLoad = store.load()
    store.reset()
    const newLoad = store.load()
    oldReq.resolve({ data: summaryOf() })
    await oldLoad
    expect(store.loading).toBe(true)
    // y el nuevo sigue compartiéndose: no se hace un tercer pedido
    void store.load()
    expect(api.get).toHaveBeenCalledTimes(2)
    newReq.resolve({ data: summaryOf() })
    await newLoad
  })

  it('reset() limpia summary, loading y lastLoadOk', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: summaryOf(true) })
    const store = usePlanSummaryStore()
    await store.load()
    expect(store.summary).not.toBeNull()
    store.reset()
    expect(store.summary).toBeNull()
    expect(store.loading).toBe(false)
    expect(store.lastLoadOk).toBeNull()
  })

  it('cleanup() hace lo mismo que reset()', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: summaryOf(true) })
    const store = usePlanSummaryStore()
    await store.load()
    store.cleanup()
    expect(store.summary).toBeNull()
    expect(store.loading).toBe(false)
    expect(store.lastLoadOk).toBeNull()
  })

  it('D-13: ningún load() marca "visto" (api.post nunca se llama)', async () => {
    vi.mocked(api.get).mockResolvedValueOnce({ data: summaryOf(true) })
    vi.mocked(api.get).mockRejectedValueOnce(new Error('x'))
    const store = usePlanSummaryStore()
    await store.load()
    await store.load()
    expect(api.post).not.toHaveBeenCalled()
  })
})
