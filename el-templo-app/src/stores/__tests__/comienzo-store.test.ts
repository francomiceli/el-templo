import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

const { warn, flags } = vi.hoisted(() => ({ warn: vi.fn(), flags: { anatomia: true } }))

vi.mock('src/utils/logger', () => ({
  createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn, error: vi.fn() }),
}))

vi.mock('src/boot/axios', () => ({
  api: { get: vi.fn(), post: vi.fn() },
}))

// El interruptor de anatomía se cambia por caso con `flags.anatomia`: el getter se lee en cada uso.
vi.mock('src/config/featureFlags', () => ({
  get ANATOMIA_ALUMNOS_ENABLED() {
    return flags.anatomia
  },
}))

import { api } from 'src/boot/axios'
import { useComienzoStore } from '../useComienzoStore'
import type { ComienzoState } from 'src/types/comienzo'

function comienzoState(over: Partial<ComienzoState> = {}): ComienzoState {
  return {
    eligible: true,
    readCount: 0,
    current: 1,
    currentReady: true,
    completed: false,
    closed: false,
    auraAmount: 20,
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

/** Carga el store con un estado dado, como lo haría el servidor. */
async function loadedStore(state: ComienzoState) {
  vi.mocked(api.get).mockResolvedValueOnce({ data: state })
  const store = useComienzoStore()
  await store.load()
  return store
}

describe('useComienzoStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(api.get).mockReset()
    vi.mocked(api.post).mockReset()
    warn.mockClear()
    flags.anatomia = true
  })

  describe('load', () => {
    it('guarda el estado de la respuesta y marca loaded y lastLoadOk', async () => {
      const state = comienzoState({ readCount: 2, current: 3 })
      vi.mocked(api.get).mockResolvedValueOnce({ data: state })
      const store = useComienzoStore()
      expect(store.state).toBeNull()
      expect(store.loaded).toBe(false)
      expect(store.lastLoadOk).toBeNull()

      await store.load()

      expect(api.get).toHaveBeenCalledWith('/members/comienzo/state')
      expect(store.state).toEqual(state)
      expect(store.loaded).toBe(true)
      expect(store.lastLoadOk).toBe(true)
      expect(store.loading).toBe(false)
    })

    it('la falla no lanza: state null, loaded TRUE y lastLoadOk FALSE (DP-8), con log.warn', async () => {
      vi.mocked(api.get).mockRejectedValueOnce(new Error('sin red'))
      const store = useComienzoStore()

      await expect(store.load()).resolves.toBeUndefined()

      expect(store.state).toBeNull()
      expect(store.loaded).toBe(true)
      expect(store.lastLoadOk).toBe(false)
      expect(store.loading).toBe(false)
      expect(warn).toHaveBeenCalledTimes(1)
    })

    it('una falla posterior a una carga buena deja el estado en null (la tarjeta no se dibuja)', async () => {
      const store = await loadedStore(comienzoState())
      vi.mocked(api.get).mockRejectedValueOnce(new Error('sin red'))

      await store.load()

      expect(store.state).toBeNull()
      expect(store.lastLoadOk).toBe(false)
    })

    it('dos load() seguidos sin esperar hacen UN solo api.get', async () => {
      const d = deferred<{ data: ComienzoState }>()
      vi.mocked(api.get).mockReturnValueOnce(d.promise)
      const store = useComienzoStore()

      const first = store.load()
      const second = store.load()
      d.resolve({ data: comienzoState() })
      await Promise.all([first, second])

      expect(api.get).toHaveBeenCalledTimes(1)
      expect(store.loaded).toBe(true)
    })

    it('terminado un load, el siguiente vuelve a pedir', async () => {
      const store = await loadedStore(comienzoState())
      vi.mocked(api.get).mockResolvedValueOnce({ data: comienzoState({ readCount: 1 }) })

      await store.load()

      expect(api.get).toHaveBeenCalledTimes(2)
      expect(store.state?.readCount).toBe(1)
    })

    it('reset() a mitad de un load: la respuesta tardía no repuebla el estado', async () => {
      const d = deferred<{ data: ComienzoState }>()
      vi.mocked(api.get).mockReturnValueOnce(d.promise)
      const store = useComienzoStore()

      const pending = store.load()
      store.reset()
      d.resolve({ data: comienzoState({ readCount: 4, current: 5 }) })
      await pending

      expect(store.state).toBeNull()
      expect(store.loaded).toBe(false)
      expect(store.lastLoadOk).toBeNull()
      expect(store.loading).toBe(false)
    })

    it('reset() a mitad de un load fallido: el error tardío tampoco marca la falla', async () => {
      const d = deferred<{ data: ComienzoState }>()
      vi.mocked(api.get).mockReturnValueOnce(d.promise)
      const store = useComienzoStore()

      const pending = store.load()
      store.reset()
      d.reject(new Error('sin red'))
      await pending

      expect(store.lastLoadOk).toBeNull()
      expect(store.loaded).toBe(false)
    })

    it('después de un reset, un load nuevo no queda pegado al pedido viejo', async () => {
      const old = deferred<{ data: ComienzoState }>()
      vi.mocked(api.get).mockReturnValueOnce(old.promise)
      const store = useComienzoStore()
      const stale = store.load()
      store.reset()

      vi.mocked(api.get).mockResolvedValueOnce({
        data: comienzoState({ readCount: 3, current: 4 }),
      })
      await store.load()
      old.resolve({ data: comienzoState({ readCount: 7, current: null, completed: true }) })
      await stale

      expect(api.get).toHaveBeenCalledTimes(2)
      expect(store.state?.readCount).toBe(3)
    })
  })

  describe('markReadIfCurrent', () => {
    it('postea la sección pendiente y abierta, guarda la respuesta y devuelve true', async () => {
      const store = await loadedStore(comienzoState({ current: 1, currentReady: true }))
      const after = comienzoState({ readCount: 1, current: 2, currentReady: false })
      vi.mocked(api.post).mockResolvedValueOnce({ data: after })

      const ok = await store.markReadIfCurrent(1)

      expect(ok).toBe(true)
      expect(api.post).toHaveBeenCalledTimes(1)
      expect(api.post).toHaveBeenCalledWith('/members/comienzo/sections/1/read', {
        skipMusculos: false,
      })
      expect(store.state).toEqual(after)
    })

    it('una sección distinta de la pendiente no postea (el servidor confirma que sigue así)', async () => {
      const state = comienzoState({ current: 1, currentReady: true })
      const store = await loadedStore(state)
      vi.mocked(api.get).mockResolvedValue({ data: state })

      expect(await store.markReadIfCurrent(2)).toBe(false)
      expect(await store.markReadIfCurrent(7)).toBe(false)

      expect(api.post).not.toHaveBeenCalled()
    })

    it('una sección ya leída no postea', async () => {
      const state = comienzoState({ readCount: 3, current: 4, currentReady: true })
      const store = await loadedStore(state)
      vi.mocked(api.get).mockResolvedValue({ data: state })

      expect(await store.markReadIfCurrent(2)).toBe(false)

      expect(api.post).not.toHaveBeenCalled()
    })

    it('la pendiente todavía no abierta no postea si el servidor sigue sin abrirla', async () => {
      const state = comienzoState({ readCount: 1, current: 2, currentReady: false })
      const store = await loadedStore(state)
      vi.mocked(api.get).mockResolvedValueOnce({ data: state })

      expect(await store.markReadIfCurrent(2)).toBe(false)

      expect(api.post).not.toHaveBeenCalled()
    })

    it('un alumno no elegible no postea', async () => {
      const state = comienzoState({
        eligible: false,
        current: null,
        currentReady: false,
        auraAmount: null,
      })
      const store = await loadedStore(state)
      vi.mocked(api.get).mockResolvedValueOnce({ data: state })

      expect(await store.markReadIfCurrent(1)).toBe(false)

      expect(api.post).not.toHaveBeenCalled()
    })

    it('quien terminó (current null) no postea', async () => {
      const state = comienzoState({
        readCount: 7,
        current: null,
        currentReady: false,
        completed: true,
      })
      const store = await loadedStore(state)
      vi.mocked(api.get).mockResolvedValueOnce({ data: state })

      expect(await store.markReadIfCurrent(7)).toBe(false)

      expect(api.post).not.toHaveBeenCalled()
    })

    it('estado viejo: la pendiente figura cerrada pero el servidor ya la abrió, vuelve a pedir y postea (WR-02)', async () => {
      const store = await loadedStore(
        comienzoState({ readCount: 1, current: 2, currentReady: false }),
      )
      vi.mocked(api.get).mockResolvedValueOnce({
        data: comienzoState({ readCount: 1, current: 2, currentReady: true }),
      })
      const after = comienzoState({ readCount: 2, current: 3, currentReady: false })
      vi.mocked(api.post).mockResolvedValueOnce({ data: after })

      const ok = await store.markReadIfCurrent(2)

      expect(ok).toBe(true)
      expect(api.get).toHaveBeenCalledTimes(2)
      expect(api.post).toHaveBeenCalledTimes(1)
      expect(api.post).toHaveBeenCalledWith('/members/comienzo/sections/2/read', {
        skipMusculos: false,
      })
      expect(store.state).toEqual(after)
    })

    it('estado abierto y pendiente en memoria: postea sin volver a pedir el estado', async () => {
      const store = await loadedStore(
        comienzoState({ readCount: 1, current: 2, currentReady: true }),
      )
      vi.mocked(api.post).mockResolvedValueOnce({
        data: comienzoState({ readCount: 2, current: 3, currentReady: false }),
      })

      await store.markReadIfCurrent(2)

      expect(api.get).toHaveBeenCalledTimes(1)
    })

    it('estado viejo: el servidor dice que la sección ya no es la pendiente, no postea (WR-02)', async () => {
      const store = await loadedStore(
        comienzoState({ readCount: 1, current: 2, currentReady: false }),
      )
      vi.mocked(api.get).mockResolvedValueOnce({
        data: comienzoState({ readCount: 2, current: 3, currentReady: true }),
      })

      expect(await store.markReadIfCurrent(2)).toBe(false)

      expect(api.post).not.toHaveBeenCalled()
      expect(store.state?.readCount).toBe(2)
    })

    it('sin estado cargado, hace load() primero y decide con lo cargado', async () => {
      vi.mocked(api.get).mockResolvedValueOnce({
        data: comienzoState({ readCount: 2, current: 3, currentReady: true }),
      })
      const after = comienzoState({ readCount: 3, current: 4, currentReady: false })
      vi.mocked(api.post).mockResolvedValueOnce({ data: after })
      const store = useComienzoStore()

      const ok = await store.markReadIfCurrent(3)

      expect(api.get).toHaveBeenCalledTimes(1)
      expect(ok).toBe(true)
      expect(api.post).toHaveBeenCalledWith('/members/comienzo/sections/3/read', {
        skipMusculos: false,
      })
      expect(store.state).toEqual(after)
    })

    it('sin estado y con la carga fallida, no postea', async () => {
      vi.mocked(api.get).mockRejectedValueOnce(new Error('sin red'))
      const store = useComienzoStore()

      expect(await store.markReadIfCurrent(1)).toBe(false)

      expect(api.post).not.toHaveBeenCalled()
    })

    it('al leer la V con la anatomía apagada pide saltear la VI (DP-6)', async () => {
      flags.anatomia = false
      const store = await loadedStore(
        comienzoState({ readCount: 4, current: 5, currentReady: true }),
      )
      vi.mocked(api.post).mockResolvedValueOnce({
        data: comienzoState({ readCount: 6, current: 7, currentReady: false }),
      })

      await store.markReadIfCurrent(5)

      expect(api.post).toHaveBeenCalledWith('/members/comienzo/sections/5/read', {
        skipMusculos: true,
      })
    })

    it('al leer la V con la anatomía prendida no pide saltear nada', async () => {
      const store = await loadedStore(
        comienzoState({ readCount: 4, current: 5, currentReady: true }),
      )
      vi.mocked(api.post).mockResolvedValueOnce({
        data: comienzoState({ readCount: 5, current: 6, currentReady: false }),
      })

      await store.markReadIfCurrent(5)

      expect(api.post).toHaveBeenCalledWith('/members/comienzo/sections/5/read', {
        skipMusculos: false,
      })
    })

    it('si el post falla: false, log.warn y el estado queda como estaba', async () => {
      const before = comienzoState({ current: 1, currentReady: true })
      const store = await loadedStore(before)
      vi.mocked(api.post).mockRejectedValueOnce(new Error('409'))

      const ok = await store.markReadIfCurrent(1)

      expect(ok).toBe(false)
      expect(warn).toHaveBeenCalledTimes(1)
      expect(store.state).toEqual(before)
    })

    it('reset() a mitad del post: la respuesta tardía no repuebla el estado', async () => {
      const store = await loadedStore(comienzoState({ current: 1, currentReady: true }))
      const d = deferred<{ data: ComienzoState }>()
      vi.mocked(api.post).mockReturnValueOnce(d.promise)

      const pending = store.markReadIfCurrent(1)
      store.reset()
      d.resolve({ data: comienzoState({ readCount: 1, current: 2, currentReady: false }) })
      const ok = await pending

      expect(ok).toBe(false)
      expect(store.state).toBeNull()
    })
  })

  describe('orden entre pedidos (WR-03)', () => {
    it('un load() que salió antes del POST de lectura y resuelve después no pisa el estado del POST', async () => {
      const store = await loadedStore(comienzoState({ current: 1, currentReady: true }))
      const slowGet = deferred<{ data: ComienzoState }>()
      vi.mocked(api.get).mockReturnValueOnce(slowGet.promise)
      const refresh = store.load()
      const after = comienzoState({ readCount: 1, current: 2, currentReady: false })
      vi.mocked(api.post).mockResolvedValueOnce({ data: after })

      await store.markReadIfCurrent(1)
      // El GET se leyó antes del commit del POST y llega último, con el estado viejo.
      slowGet.resolve({ data: comienzoState({ current: 1, currentReady: true }) })
      await refresh

      expect(store.state).toEqual(after)
      expect(store.loading).toBe(false)
    })

    it('un load() viejo que FALLA después del POST tampoco borra el estado', async () => {
      const store = await loadedStore(comienzoState({ current: 1, currentReady: true }))
      const slowGet = deferred<{ data: ComienzoState }>()
      vi.mocked(api.get).mockReturnValueOnce(slowGet.promise)
      const refresh = store.load()
      const after = comienzoState({ readCount: 1, current: 2, currentReady: false })
      vi.mocked(api.post).mockResolvedValueOnce({ data: after })

      await store.markReadIfCurrent(1)
      slowGet.reject(new Error('sin red'))
      await refresh

      expect(store.state).toEqual(after)
      expect(store.lastLoadOk).toBe(true)
    })

    it('un load() que sale después de la respuesta del POST sí se aplica', async () => {
      const store = await loadedStore(comienzoState({ current: 1, currentReady: true }))
      vi.mocked(api.post).mockResolvedValueOnce({
        data: comienzoState({ readCount: 1, current: 2, currentReady: false }),
      })
      await store.markReadIfCurrent(1)
      const newer = comienzoState({ readCount: 1, current: 2, currentReady: true })
      vi.mocked(api.get).mockResolvedValueOnce({ data: newer })

      await store.load()

      expect(store.state).toEqual(newer)
    })

    it('un load() en vuelo durante markClosed tampoco pisa el cierre', async () => {
      const done = comienzoState({
        readCount: 7,
        current: null,
        currentReady: false,
        completed: true,
      })
      const store = await loadedStore(done)
      const slowGet = deferred<{ data: ComienzoState }>()
      vi.mocked(api.get).mockReturnValueOnce(slowGet.promise)
      const refresh = store.load()
      const closed = { ...done, closed: true }
      vi.mocked(api.post).mockResolvedValueOnce({ data: closed })

      await store.markClosed()
      slowGet.resolve({ data: done })
      await refresh

      expect(store.state).toEqual(closed)
    })

    it('un POST fallido no invalida el load() en vuelo', async () => {
      const store = await loadedStore(comienzoState({ current: 1, currentReady: true }))
      const slowGet = deferred<{ data: ComienzoState }>()
      vi.mocked(api.get).mockReturnValueOnce(slowGet.promise)
      const refresh = store.load()
      vi.mocked(api.post).mockRejectedValueOnce(new Error('409'))
      await store.markReadIfCurrent(1)
      const fresh = comienzoState({ readCount: 1, current: 2, currentReady: false })

      slowGet.resolve({ data: fresh })
      await refresh

      expect(store.state).toEqual(fresh)
    })
  })

  describe('markClosed', () => {
    it('con las siete leídas y sin cierre, postea el cierre y guarda la respuesta', async () => {
      const store = await loadedStore(
        comienzoState({ readCount: 7, current: null, currentReady: false, completed: true }),
      )
      const after = comienzoState({
        readCount: 7,
        current: null,
        currentReady: false,
        completed: true,
        closed: true,
      })
      vi.mocked(api.post).mockResolvedValueOnce({ data: after })

      await store.markClosed()

      expect(api.post).toHaveBeenCalledTimes(1)
      expect(api.post).toHaveBeenCalledWith('/members/comienzo/close', {})
      expect(store.state).toEqual(after)
    })

    it('si ya está cerrado no postea', async () => {
      const store = await loadedStore(
        comienzoState({
          readCount: 7,
          current: null,
          currentReady: false,
          completed: true,
          closed: true,
        }),
      )

      await store.markClosed()

      expect(api.post).not.toHaveBeenCalled()
    })

    it('si no terminó no postea', async () => {
      const store = await loadedStore(comienzoState({ readCount: 6, current: 7 }))

      await store.markClosed()

      expect(api.post).not.toHaveBeenCalled()
    })

    it('si no es elegible no postea', async () => {
      const store = await loadedStore(
        comienzoState({
          eligible: false,
          completed: true,
          current: null,
          currentReady: false,
          auraAmount: null,
        }),
      )

      await store.markClosed()

      expect(api.post).not.toHaveBeenCalled()
    })

    it('sin estado cargado no postea', async () => {
      const store = useComienzoStore()

      await store.markClosed()

      expect(api.post).not.toHaveBeenCalled()
    })

    it('si el post falla: no lanza, log.warn y el estado queda como estaba', async () => {
      const before = comienzoState({
        readCount: 7,
        current: null,
        currentReady: false,
        completed: true,
      })
      const store = await loadedStore(before)
      vi.mocked(api.post).mockRejectedValueOnce(new Error('sin red'))

      await expect(store.markClosed()).resolves.toBeUndefined()

      expect(warn).toHaveBeenCalledTimes(1)
      expect(store.state).toEqual(before)
    })
  })

  describe('reset y cleanup', () => {
    it('reset() vacía todo', async () => {
      const store = await loadedStore(comienzoState())

      store.reset()

      expect(store.state).toBeNull()
      expect(store.loaded).toBe(false)
      expect(store.lastLoadOk).toBeNull()
      expect(store.loading).toBe(false)
    })

    it('cleanup() hace lo mismo que reset()', async () => {
      const store = await loadedStore(comienzoState())

      store.cleanup()

      expect(store.state).toBeNull()
      expect(store.loaded).toBe(false)
      expect(store.lastLoadOk).toBeNull()
    })
  })
})
