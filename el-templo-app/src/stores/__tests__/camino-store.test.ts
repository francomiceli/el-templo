import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

const { warn } = vi.hoisted(() => ({ warn: vi.fn() }))

vi.mock('src/utils/logger', () => ({
  createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn, error: vi.fn() }),
}))

vi.mock('src/boot/axios', () => ({
  api: { get: vi.fn(), post: vi.fn() },
}))

import { api } from 'src/boot/axios'
import {
  CAMINO_EVENTS_TIMEOUT_MS,
  CAMINO_REQUEST_TIMEOUT_MS,
  fetchCaminoState,
  postCaminoComplete,
  postCaminoEvents,
  postCaminoSkip,
  postCaminoSplashShown,
} from 'src/modules/camino/camino-api'
import { TimeoutError } from 'src/utils/with-timeout'
import { useCaminoStore } from '../useCaminoStore'
import type { CaminoState } from 'src/types/camino'

function caminoState(over: Partial<CaminoState> = {}): CaminoState {
  return {
    eligible: true,
    mode: 'nuevo',
    on: true,
    card: 'pingpong',
    steps: [
      { step: 1, status: 'disponible' },
      { step: 2, status: 'bloqueado' },
      { step: 3, status: 'bloqueado' },
      { step: 4, status: 'bloqueado' },
      { step: 5, status: 'bloqueado' },
      { step: 6, status: 'bloqueado' },
      { step: 7, status: 'bloqueado' },
    ],
    completedCount: 0,
    completed: false,
    goal: null,
    aura: { firstStep: 1, complete: 5 },
    auraAwarded: 0,
    ...over,
  }
}

interface Deferred<T> {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (reason: Error) => void
}

function deferred<T>(): Deferred<T> {
  let resolve: (value: T) => void = () => undefined
  let reject: (reason: Error) => void = () => undefined
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

/** Error con la forma que deja axios ante una respuesta con código de error. */
function httpError(status: number): Error {
  return Object.assign(new Error(`Request failed with status code ${status}`), {
    response: { status },
  })
}

/** Las causas de falla de red que tiene que aguantar cada acción. */
const FAILURES: ReadonlyArray<{ causa: string; make: () => Error }> = [
  { causa: 'red caída', make: () => new Error('Network Error') },
  { causa: '500', make: () => httpError(500) },
  { causa: '401', make: () => httpError(401) },
  { causa: '409', make: () => httpError(409) },
  { causa: '429', make: () => httpError(429) },
  { causa: 'tope de 8 s', make: () => new TimeoutError(8000) },
]

/** Respuestas que llegan bien (2xx) pero con una forma que la app no entiende. */
const BAD_SHAPES: ReadonlyArray<{ causa: string; data: unknown }> = [
  { causa: 'null', data: null },
  { causa: 'HTML de un proxy', data: '<html><body>Bad gateway</body></html>' },
  { causa: 'objeto vacío', data: {} },
  { causa: 'steps que no es lista', data: { ...caminoState(), steps: 'x' } },
  { causa: 'modo desconocido', data: { ...caminoState(), mode: 'otro' } },
]

async function loadedStore(state: CaminoState) {
  vi.mocked(api.get).mockResolvedValueOnce({ data: state })
  const store = useCaminoStore()
  await store.load()
  return store
}

beforeEach(() => {
  setActivePinia(createPinia())
  vi.mocked(api.get).mockReset()
  vi.mocked(api.post).mockReset()
  warn.mockClear()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('camino-api', () => {
  it('fetchCaminoState pide GET /members/camino/state y devuelve el cuerpo', async () => {
    const state = caminoState()
    vi.mocked(api.get).mockResolvedValueOnce({ data: state })
    await expect(fetchCaminoState()).resolves.toEqual(state)
    expect(api.get).toHaveBeenCalledWith('/members/camino/state')
  })

  it('fetchCaminoState con api.get colgado rechaza con TimeoutError a los 8000 ms', async () => {
    vi.useFakeTimers()
    vi.mocked(api.get).mockReturnValue(new Promise(() => undefined))
    const result = fetchCaminoState()
    const assertion = expect(result).rejects.toBeInstanceOf(TimeoutError)
    await vi.advanceTimersByTimeAsync(CAMINO_REQUEST_TIMEOUT_MS - 1)
    // Todavía no venció: la promesa sigue pendiente.
    let settled = false
    void result.then(
      () => (settled = true),
      () => (settled = true),
    )
    await vi.advanceTimersByTimeAsync(0)
    expect(settled).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    await assertion
    expect(CAMINO_REQUEST_TIMEOUT_MS).toBe(8000)
  })

  it('postCaminoEvents con api.post colgado rechaza a los 5000 ms', async () => {
    vi.useFakeTimers()
    vi.mocked(api.post).mockReturnValue(new Promise(() => undefined))
    const result = postCaminoEvents([{ event: 'shown', step: 1, screen: 1 }])
    const assertion = expect(result).rejects.toBeInstanceOf(TimeoutError)
    await vi.advanceTimersByTimeAsync(CAMINO_EVENTS_TIMEOUT_MS)
    await assertion
    expect(CAMINO_EVENTS_TIMEOUT_MS).toBe(5000)
  })

  it('postCaminoComplete(3, { painPoint }) llama POST /steps/3/complete con ese cuerpo exacto', async () => {
    vi.mocked(api.post).mockResolvedValueOnce({ data: caminoState() })
    await postCaminoComplete(3, { painPoint: 'tiempo' })
    expect(api.post).toHaveBeenCalledWith('/members/camino/steps/3/complete', {
      painPoint: 'tiempo',
    })
  })

  it('postCaminoComplete(1, { goal }) manda solo el objetivo, sin identidad (T-228-15-01)', async () => {
    vi.mocked(api.post).mockResolvedValueOnce({ data: caminoState() })
    await postCaminoComplete(1, { goal: 'fuerza' })
    const [, body] = vi.mocked(api.post).mock.calls[0] ?? []
    expect(body).toEqual({ goal: 'fuerza' })
    expect(Object.keys(body as object)).not.toContain('userId')
    expect(Object.keys(body as object)).not.toContain('tenantId')
  })

  it('postCaminoSkip llama POST /steps/2/skip con cuerpo vacío', async () => {
    vi.mocked(api.post).mockResolvedValueOnce({ data: caminoState() })
    await postCaminoSkip(2)
    expect(api.post).toHaveBeenCalledWith('/members/camino/steps/2/skip', {})
  })

  it('postCaminoSplashShown llama POST /splash/shown con cuerpo vacío', async () => {
    vi.mocked(api.post).mockResolvedValueOnce({ data: caminoState() })
    await postCaminoSplashShown()
    expect(api.post).toHaveBeenCalledWith('/members/camino/splash/shown', {})
  })

  it('postCaminoEvents manda { events } a POST /events', async () => {
    vi.mocked(api.post).mockResolvedValueOnce({ data: undefined })
    const events = [{ event: 'answered' as const, step: 2, screen: 3, choice: 'a', correct: true }]
    await postCaminoEvents(events)
    expect(api.post).toHaveBeenCalledWith('/members/camino/events', { events })
  })

  it('las llamadas propagan el error (quien llama decide)', async () => {
    vi.mocked(api.get).mockRejectedValueOnce(httpError(500))
    await expect(fetchCaminoState()).rejects.toThrow('500')
    vi.mocked(api.post).mockRejectedValueOnce(httpError(409))
    await expect(postCaminoSkip(4)).rejects.toThrow('409')
  })
})

describe('useCaminoStore', () => {
  it('arranca sin estado: state null, loaded false, lastLoadOk null', () => {
    const store = useCaminoStore()
    expect(store.state).toBeNull()
    expect(store.loaded).toBe(false)
    expect(store.lastLoadOk).toBeNull()
    expect(store.loading).toBe(false)
  })

  it('load OK: state = respuesta, loaded true y lastLoadOk true', async () => {
    const state = caminoState({ completedCount: 2 })
    const store = await loadedStore(state)
    expect(store.state).toEqual(state)
    expect(store.loaded).toBe(true)
    expect(store.lastLoadOk).toBe(true)
    expect(store.loading).toBe(false)
  })

  it('load: dos llamadas seguidas hacen un solo GET', async () => {
    const gate = deferred<{ data: CaminoState }>()
    vi.mocked(api.get).mockReturnValueOnce(gate.promise)
    const store = useCaminoStore()
    const a = store.load()
    const b = store.load()
    expect(store.loading).toBe(true)
    gate.resolve({ data: caminoState() })
    await Promise.all([a, b])
    expect(api.get).toHaveBeenCalledTimes(1)
    expect(store.loading).toBe(false)
  })

  it.each(FAILURES)('F8: load falla por $causa → sin estado, nunca lanza', async ({ make }) => {
    vi.mocked(api.get).mockRejectedValueOnce(make())
    const store = useCaminoStore()
    await expect(store.load()).resolves.toBeUndefined()
    expect(store.state).toBeNull()
    expect(store.loaded).toBe(true)
    expect(store.lastLoadOk).toBe(false)
    expect(warn).toHaveBeenCalledTimes(1)
  })

  it('F8: load que se cuelga se corta a los 8 s con el estado «desconocido»', async () => {
    vi.useFakeTimers()
    vi.mocked(api.get).mockReturnValueOnce(new Promise(() => undefined))
    const store = useCaminoStore()
    const pending = store.load()
    await vi.advanceTimersByTimeAsync(CAMINO_REQUEST_TIMEOUT_MS)
    await expect(pending).resolves.toBeUndefined()
    expect(store.state).toBeNull()
    expect(store.loaded).toBe(true)
    expect(store.lastLoadOk).toBe(false)
  })

  it.each(BAD_SHAPES)(
    'F8: load con respuesta de forma inesperada ($causa) → sin estado, nunca lanza',
    async ({ data }) => {
      vi.mocked(api.get).mockResolvedValueOnce({ data })
      const store = useCaminoStore()
      await expect(store.load()).resolves.toBeUndefined()
      expect(store.state).toBeNull()
      expect(store.loaded).toBe(true)
      expect(store.lastLoadOk).toBe(false)
      expect(warn).toHaveBeenCalledTimes(1)
    },
  )

  it('F8: tras una falla, un load posterior que anda deja el estado', async () => {
    vi.mocked(api.get).mockRejectedValueOnce(new Error('Network Error'))
    const store = useCaminoStore()
    await store.load()
    expect(store.lastLoadOk).toBe(false)
    vi.mocked(api.get).mockResolvedValueOnce({ data: caminoState() })
    await store.load()
    expect(store.lastLoadOk).toBe(true)
    expect(store.state).not.toBeNull()
  })

  it('completeStep OK: resuelve true, state = respuesta y manda el cuerpo', async () => {
    const store = await loadedStore(caminoState())
    const after = caminoState({ completedCount: 1, auraAwarded: 1 })
    vi.mocked(api.post).mockResolvedValueOnce({ data: after })
    await expect(store.completeStep(1, { goal: 'fuerza' })).resolves.toBe(true)
    expect(store.state).toEqual(after)
    expect(api.post).toHaveBeenCalledWith('/members/camino/steps/1/complete', { goal: 'fuerza' })
  })

  it('completeStep sin cuerpo manda {}', async () => {
    const store = useCaminoStore()
    vi.mocked(api.post).mockResolvedValueOnce({ data: caminoState() })
    await expect(store.completeStep(4)).resolves.toBe(true)
    expect(api.post).toHaveBeenCalledWith('/members/camino/steps/4/complete', {})
  })

  it('completeStep no consulta el estado antes (el servidor decide)', async () => {
    const store = useCaminoStore()
    vi.mocked(api.post).mockResolvedValueOnce({ data: caminoState() })
    await store.completeStep(5)
    expect(api.get).not.toHaveBeenCalled()
  })

  it.each(FAILURES)(
    'F6: completeStep falla por $causa → false, estado igual, nunca lanza',
    async ({ make }) => {
      const before = caminoState({ completedCount: 1 })
      const store = await loadedStore(before)
      vi.mocked(api.post).mockRejectedValueOnce(make())
      await expect(store.completeStep(2, {})).resolves.toBe(false)
      expect(store.state).toEqual(before)
      expect(warn).toHaveBeenCalledTimes(1)
    },
  )

  it.each(FAILURES)(
    'F6: skipStep falla por $causa → false, estado igual, nunca lanza',
    async ({ make }) => {
      const before = caminoState({ completedCount: 1 })
      const store = await loadedStore(before)
      vi.mocked(api.post).mockRejectedValueOnce(make())
      await expect(store.skipStep(2)).resolves.toBe(false)
      expect(store.state).toEqual(before)
      expect(warn).toHaveBeenCalledTimes(1)
    },
  )

  it('F6: una escritura que se cuelga se corta a los 8 s y resuelve false', async () => {
    vi.useFakeTimers()
    vi.mocked(api.post).mockReturnValueOnce(new Promise(() => undefined))
    const store = useCaminoStore()
    const pending = store.completeStep(1, {})
    await vi.advanceTimersByTimeAsync(CAMINO_REQUEST_TIMEOUT_MS)
    await expect(pending).resolves.toBe(false)
    expect(store.state).toBeNull()
  })

  it.each(BAD_SHAPES)(
    'F6: completeStep con respuesta de forma inesperada ($causa) → false, estado igual',
    async ({ data }) => {
      const before = caminoState({ completedCount: 3 })
      const store = await loadedStore(before)
      vi.mocked(api.post).mockResolvedValueOnce({ data })
      await expect(store.completeStep(4, {})).resolves.toBe(false)
      expect(store.state).toEqual(before)
    },
  )

  // Fase 228, plan 30: la moneda del cierre sale de lo que acreditó ESE pedido, no de `state`.
  it.each([0, 1, 6])('completeStepAwarded OK: resuelve con el Aura acreditada (%i)', async (n) => {
    const store = await loadedStore(caminoState())
    vi.mocked(api.post).mockResolvedValueOnce({
      data: caminoState({ completedCount: 1, auraAwarded: n }),
    })
    await expect(store.completeStepAwarded(2, { goal: 'fuerza' })).resolves.toBe(n)
    expect(api.post).toHaveBeenCalledWith('/members/camino/steps/2/complete', { goal: 'fuerza' })
    expect(store.state?.completedCount).toBe(1)
  })

  it('completeStepAwarded sin cuerpo manda {}', async () => {
    const store = useCaminoStore()
    vi.mocked(api.post).mockResolvedValueOnce({ data: caminoState({ auraAwarded: 1 }) })
    await expect(store.completeStepAwarded(4)).resolves.toBe(1)
    expect(api.post).toHaveBeenCalledWith('/members/camino/steps/4/complete', {})
  })

  it.each(FAILURES)(
    'completeStepAwarded falla por $causa → null, estado igual, nunca lanza',
    async ({ make }) => {
      const before = caminoState({ completedCount: 1 })
      const store = await loadedStore(before)
      vi.mocked(api.post).mockRejectedValueOnce(make())
      await expect(store.completeStepAwarded(2, {})).resolves.toBeNull()
      expect(store.state).toEqual(before)
      expect(warn).toHaveBeenCalledTimes(1)
    },
  )

  it.each(BAD_SHAPES)(
    'completeStepAwarded con respuesta de forma inesperada ($causa) → null',
    async ({ data }) => {
      const store = await loadedStore(caminoState())
      vi.mocked(api.post).mockResolvedValueOnce({ data })
      await expect(store.completeStepAwarded(4, {})).resolves.toBeNull()
    },
  )

  it.each([
    ['sin el campo', undefined],
    ['negativo', -1],
    ['no entero', 1.5],
    ['texto', '1'],
    ['nulo', null],
  ])(
    'completeStepAwarded con auraAwarded %s → null (el cierre queda sin moneda)',
    async (_n, bad) => {
      const store = useCaminoStore()
      vi.mocked(api.post).mockResolvedValueOnce({ data: { ...caminoState(), auraAwarded: bad } })
      await expect(store.completeStepAwarded(3, {})).resolves.toBeNull()
    },
  )

  it('completeStepAwarded: una escritura que se cuelga se corta a los 8 s y resuelve null', async () => {
    vi.useFakeTimers()
    vi.mocked(api.post).mockReturnValueOnce(new Promise(() => undefined))
    const store = useCaminoStore()
    const pending = store.completeStepAwarded(1, {})
    await vi.advanceTimersByTimeAsync(CAMINO_REQUEST_TIMEOUT_MS)
    await expect(pending).resolves.toBeNull()
  })

  it('completeStepAwarded toma el monto de SU respuesta aunque otra escritura la pise después', async () => {
    const store = await loadedStore(caminoState())
    vi.mocked(api.post).mockResolvedValueOnce({ data: caminoState({ auraAwarded: 6 }) })
    const awarded = await store.completeStepAwarded(7, {})
    // El aviso del splash llega después y deja `auraAwarded` en 0 en el estado compartido.
    vi.mocked(api.post).mockResolvedValueOnce({ data: caminoState({ auraAwarded: 0 }) })
    await store.markSplashShown()
    expect(store.state?.auraAwarded).toBe(0)
    expect(awarded).toBe(6)
  })

  it('reset() durante completeStepAwarded en vuelo: resuelve null y no repuebla', async () => {
    const gate = deferred<{ data: CaminoState }>()
    vi.mocked(api.post).mockReturnValueOnce(gate.promise)
    const store = useCaminoStore()
    const pending = store.completeStepAwarded(1, {})
    store.reset()
    gate.resolve({ data: caminoState({ auraAwarded: 1 }) })
    await expect(pending).resolves.toBeNull()
    expect(store.state).toBeNull()
  })

  it('skipStep OK: resuelve true y state = respuesta', async () => {
    const store = await loadedStore(caminoState())
    const after = caminoState({ completedCount: 1 })
    vi.mocked(api.post).mockResolvedValueOnce({ data: after })
    await expect(store.skipStep(1)).resolves.toBe(true)
    expect(store.state).toEqual(after)
    expect(api.post).toHaveBeenCalledWith('/members/camino/steps/1/skip', {})
  })

  it('completeStep: un load() que salió antes de la escritura y llega después NO la pisa', async () => {
    const getGate = deferred<{ data: CaminoState }>()
    vi.mocked(api.get).mockReturnValueOnce(getGate.promise)
    const store = useCaminoStore()
    const loading = store.load()
    const after = caminoState({ completedCount: 1 })
    vi.mocked(api.post).mockResolvedValueOnce({ data: after })
    await expect(store.completeStep(1, {})).resolves.toBe(true)
    // El GET viejo (anterior a la escritura) llega tarde con el estado de antes.
    getGate.resolve({ data: caminoState({ completedCount: 0 }) })
    await loading
    expect(store.state).toEqual(after)
  })

  it('skipStep: un load() fallido que llega después de la escritura tampoco la pisa', async () => {
    const getGate = deferred<{ data: CaminoState }>()
    vi.mocked(api.get).mockReturnValueOnce(getGate.promise)
    const store = useCaminoStore()
    const loading = store.load()
    const after = caminoState({ completedCount: 1 })
    vi.mocked(api.post).mockResolvedValueOnce({ data: after })
    await store.skipStep(1)
    getGate.reject(new Error('Network Error'))
    await loading
    expect(store.state).toEqual(after)
    expect(store.lastLoadOk).toBe(true)
  })

  it('markSplashShown OK: aplica el estado y llama POST /splash/shown', async () => {
    const after = caminoState({ on: true })
    vi.mocked(api.post).mockResolvedValueOnce({ data: after })
    const store = useCaminoStore()
    await expect(store.markSplashShown()).resolves.toBeUndefined()
    expect(api.post).toHaveBeenCalledWith('/members/camino/splash/shown', {})
    expect(store.state).toEqual(after)
  })

  it.each(FAILURES)(
    'F5: markSplashShown falla por $causa → resuelve sin lanzar, log.warn, estado sin cambios',
    async ({ make }) => {
      const before = caminoState()
      const store = await loadedStore(before)
      vi.mocked(api.post).mockRejectedValueOnce(make())
      await expect(store.markSplashShown()).resolves.toBeUndefined()
      expect(store.state).toEqual(before)
      expect(warn).toHaveBeenCalledTimes(1)
    },
  )

  it('F5: markSplashShown con respuesta de forma inesperada resuelve y no cambia el estado', async () => {
    const before = caminoState()
    const store = await loadedStore(before)
    vi.mocked(api.post).mockResolvedValueOnce({ data: '<html></html>' })
    await expect(store.markSplashShown()).resolves.toBeUndefined()
    expect(store.state).toEqual(before)
  })

  it('reset() durante un load en vuelo: la respuesta tardía se descarta', async () => {
    const gate = deferred<{ data: CaminoState }>()
    vi.mocked(api.get).mockReturnValueOnce(gate.promise)
    const store = useCaminoStore()
    const pending = store.load()
    store.reset()
    gate.resolve({ data: caminoState({ completedCount: 6 }) })
    await pending
    expect(store.state).toBeNull()
    expect(store.loaded).toBe(false)
    expect(store.lastLoadOk).toBeNull()
  })

  it('reset() durante un load que falla: el error tardío tampoco deja huella', async () => {
    const gate = deferred<{ data: CaminoState }>()
    vi.mocked(api.get).mockReturnValueOnce(gate.promise)
    const store = useCaminoStore()
    const pending = store.load()
    store.reset()
    gate.reject(new Error('Network Error'))
    await pending
    expect(store.loaded).toBe(false)
    expect(store.lastLoadOk).toBeNull()
    expect(warn).not.toHaveBeenCalled()
  })

  it('reset() durante una escritura en vuelo: no repuebla y resuelve false', async () => {
    const gate = deferred<{ data: CaminoState }>()
    vi.mocked(api.post).mockReturnValueOnce(gate.promise)
    const store = useCaminoStore()
    const pending = store.completeStep(1, {})
    store.reset()
    gate.resolve({ data: caminoState({ completedCount: 1 }) })
    await expect(pending).resolves.toBe(false)
    expect(store.state).toBeNull()
  })

  it('reset() deja el store como nuevo y permite un load nuevo; cleanup() es lo mismo', async () => {
    const store = await loadedStore(caminoState())
    store.cleanup()
    expect(store.state).toBeNull()
    expect(store.loaded).toBe(false)
    expect(store.lastLoadOk).toBeNull()
    vi.mocked(api.get).mockResolvedValueOnce({ data: caminoState({ completedCount: 2 }) })
    await store.load()
    expect(store.state?.completedCount).toBe(2)
  })

  it('el log.warn de una falla no lleva el cuerpo enviado', async () => {
    const store = useCaminoStore()
    vi.mocked(api.post).mockRejectedValueOnce(httpError(500))
    await store.completeStep(1, { goal: 'fuerza' })
    expect(JSON.stringify(warn.mock.calls)).not.toContain('fuerza')
  })
})
