import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios'

const { warn } = vi.hoisted(() => ({ warn: vi.fn() }))
vi.mock('src/utils/logger', () => ({
  createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn, error: vi.fn() }),
}))

vi.mock('src/boot/axios', () => ({
  api: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
}))

import { api } from 'src/boot/axios'
import { errorCodeOf, errorStatusOf, useEncuentrosStore } from '../useEncuentrosStore'
import type { MemberEncuentro } from 'src/types/encuentros'

function encuentro(id: number, goingCount = 5): MemberEncuentro {
  return {
    id,
    groupId: 1,
    groupSize: 1,
    title: 'Fiesta',
    description: '',
    whatToBring: null,
    linkUrl: null,
    linkLabel: null,
    linkPremium: false,
    linkReplacesGoing: false,
    goingLabel: null,
    showGoingCount: true,
    cover: { kind: 'dibujo', key: null, url: null },
    date: '2026-12-19',
    startTime: '21:00',
    arrivalTime: null,
    timezone: 'America/Argentina/Buenos_Aires',
    place: { branchId: null, name: 'Salón', address: null, previousName: null },
    mode: 'asisto',
    scheduleId: null,
    auraAmount: 1,
    whoCanJoin: 'todos',
    capacity: null,
    goingCount,
    waitlistCount: 0,
    status: 'activo',
    started: false,
    change: null,
    viewer: {
      state: 'none',
      waitlistPosition: null,
      eligible: true,
      auraEarned: 0,
      visible: true,
      canSeeList: true,
      listReason: 'ok',
    },
    faces: [],
    listAvailable: true,
    otherDates: [],
  }
}

function axiosError(status: number, data: unknown): AxiosError {
  const config = {} as InternalAxiosRequestConfig
  const response = { status, data, statusText: '', headers: {}, config } as AxiosResponse
  return new AxiosError('fallo', 'ERR_BAD_REQUEST', config, undefined, response)
}

interface Deferred<T> {
  promise: Promise<T>
  resolve: (value: T) => void
}

function deferred<T>(): Deferred<T> {
  let resolve: (value: T) => void = () => undefined
  const promise = new Promise<T>((r) => {
    resolve = r
  })
  return { promise, resolve }
}

describe('useEncuentrosStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(api.get).mockReset()
    vi.mocked(api.post).mockReset()
    vi.mocked(api.delete).mockReset()
    warn.mockClear()
  })

  describe('load', () => {
    it('guarda el próximo encuentro y marca loaded', async () => {
      vi.mocked(api.get).mockResolvedValue({ data: { encuentro: encuentro(10) } })
      const store = useEncuentrosStore()

      await store.load()

      expect(api.get).toHaveBeenCalledWith('/members/encuentros/next')
      expect(store.next?.id).toBe(10)
      expect(store.loaded).toBe(true)
      expect(store.lastLoadOk).toBe(true)
      expect(store.loading).toBe(false)
    })

    it('sin encuentros próximos: next queda en null y la carga es exitosa', async () => {
      vi.mocked(api.get).mockResolvedValue({ data: { encuentro: null } })
      const store = useEncuentrosStore()

      await store.load()

      expect(store.next).toBeNull()
      expect(store.lastLoadOk).toBe(true)
    })

    it('si falla no lanza: next null, lastLoadOk false y se loguea', async () => {
      vi.mocked(api.get).mockRejectedValue(new Error('red caída'))
      const store = useEncuentrosStore()

      await expect(store.load()).resolves.toBeUndefined()

      expect(store.next).toBeNull()
      expect(store.lastLoadOk).toBe(false)
      expect(store.loaded).toBe(true)
      expect(warn).toHaveBeenCalledTimes(1)
    })

    it('descarta la respuesta vieja cuando hay un load() más nuevo', async () => {
      const first = deferred<{ data: { encuentro: MemberEncuentro } }>()
      vi.mocked(api.get)
        .mockReturnValueOnce(first.promise)
        .mockResolvedValueOnce({ data: { encuentro: encuentro(2) } })
      const store = useEncuentrosStore()

      const slow = store.load()
      await store.load()
      first.resolve({ data: { encuentro: encuentro(1) } })
      await slow

      expect(store.next?.id).toBe(2)
    })

    it('una respuesta que llega después del reset() no repuebla (T-219-38)', async () => {
      const pending = deferred<{ data: { encuentro: MemberEncuentro } }>()
      vi.mocked(api.get).mockReturnValueOnce(pending.promise)
      const store = useEncuentrosStore()

      const inFlight = store.load()
      store.reset()
      pending.resolve({ data: { encuentro: encuentro(1) } })
      await inFlight

      expect(store.next).toBeNull()
      expect(store.loaded).toBe(false)
      expect(store.lastLoadOk).toBeNull()
    })

    it('un error que llega después del reset() tampoco toca el estado', async () => {
      const pending = deferred<never>()
      vi.mocked(api.get).mockReturnValueOnce(pending.promise)
      const store = useEncuentrosStore()

      const inFlight = store.load()
      store.reset()
      pending.resolve(undefined as never)
      await inFlight

      expect(store.lastLoadOk).toBeNull()
    })
  })

  describe('loadDetail y getAttendees', () => {
    it('loadDetail pide /members/encuentros/:id y devuelve el cuerpo', async () => {
      vi.mocked(api.get).mockResolvedValue({ data: encuentro(7) })
      const store = useEncuentrosStore()

      const result = await store.loadDetail(7)

      expect(api.get).toHaveBeenCalledWith('/members/encuentros/7')
      expect(result.id).toBe(7)
    })

    it('loadDetail propaga el error para que la página decida el estado', async () => {
      const err = axiosError(404, { code: 'ENCUENTRO_NO_ENCONTRADO' })
      vi.mocked(api.get).mockRejectedValue(err)
      const store = useEncuentrosStore()

      await expect(store.loadDetail(7)).rejects.toBe(err)
    })

    it('getAttendees pide /members/encuentros/:id/attendees', async () => {
      vi.mocked(api.get).mockResolvedValue({ data: { total: 3 } })
      const store = useEncuentrosStore()

      const result = await store.getAttendees(7)

      expect(api.get).toHaveBeenCalledWith('/members/encuentros/7/attendees')
      expect(result.total).toBe(3)
    })
  })

  describe('attend y leave', () => {
    const attended = {
      state: 'asiste',
      waitlistPosition: null,
      auraAwarded: 1,
      goingCount: 6,
      waitlistCount: 0,
    }

    it('attend manda un body objeto vacío y refresca la tarjeta si es ese encuentro', async () => {
      vi.mocked(api.get)
        .mockResolvedValueOnce({ data: { encuentro: encuentro(10, 5) } })
        .mockResolvedValueOnce({ data: { encuentro: encuentro(10, 6) } })
      vi.mocked(api.post).mockResolvedValue({ data: attended })
      const store = useEncuentrosStore()
      await store.load()

      const result = await store.attend(10)

      expect(api.post).toHaveBeenCalledWith('/members/encuentros/10/attend', {})
      expect(result).toEqual(attended)
      expect(store.next?.goingCount).toBe(6)
    })

    it('attend con waitlist manda { waitlist: true }', async () => {
      vi.mocked(api.post).mockResolvedValue({ data: { ...attended, state: 'espera' } })
      const store = useEncuentrosStore()

      await store.attend(10, { waitlist: true })

      expect(api.post).toHaveBeenCalledWith('/members/encuentros/10/attend', { waitlist: true })
    })

    it('attend de otro encuentro no recarga la tarjeta', async () => {
      vi.mocked(api.get).mockResolvedValueOnce({ data: { encuentro: encuentro(10) } })
      vi.mocked(api.post).mockResolvedValue({ data: attended })
      const store = useEncuentrosStore()
      await store.load()

      await store.attend(99)

      expect(api.get).toHaveBeenCalledTimes(1)
    })

    it('attend propaga el error y no toca la tarjeta', async () => {
      vi.mocked(api.get).mockResolvedValueOnce({ data: { encuentro: encuentro(10) } })
      const err = axiosError(409, { code: 'ENCUENTRO_LLENO' })
      vi.mocked(api.post).mockRejectedValue(err)
      const store = useEncuentrosStore()
      await store.load()

      await expect(store.attend(10)).rejects.toBe(err)

      expect(store.next?.id).toBe(10)
      expect(api.get).toHaveBeenCalledTimes(1)
    })

    it('si el refresco posterior falla, la tarjeta se queda como estaba y la acción sale bien', async () => {
      vi.mocked(api.get)
        .mockResolvedValueOnce({ data: { encuentro: encuentro(10, 5) } })
        .mockRejectedValueOnce(new Error('red caída'))
      vi.mocked(api.post).mockResolvedValue({ data: attended })
      const store = useEncuentrosStore()
      await store.load()

      await expect(store.attend(10)).resolves.toEqual(attended)

      expect(store.next?.goingCount).toBe(5)
      expect(store.loading).toBe(false)
    })

    it('leave hace DELETE y refresca la tarjeta', async () => {
      vi.mocked(api.get)
        .mockResolvedValueOnce({ data: { encuentro: encuentro(10, 6) } })
        .mockResolvedValueOnce({ data: { encuentro: encuentro(10, 5) } })
      vi.mocked(api.delete).mockResolvedValue({
        data: { auraRemoved: 1, goingCount: 5, waitlistCount: 0 },
      })
      const store = useEncuentrosStore()
      await store.load()

      const result = await store.leave(10)

      expect(api.delete).toHaveBeenCalledWith('/members/encuentros/10/attend')
      expect(result.auraRemoved).toBe(1)
      expect(store.next?.goingCount).toBe(5)
    })
  })

  describe('reset y cleanup (T-219-37)', () => {
    it('reset() vuelve todo al estado inicial', async () => {
      vi.mocked(api.get).mockResolvedValue({ data: { encuentro: encuentro(10) } })
      const store = useEncuentrosStore()
      await store.load()

      store.reset()

      expect(store.next).toBeNull()
      expect(store.loaded).toBe(false)
      expect(store.lastLoadOk).toBeNull()
      expect(store.loading).toBe(false)
    })

    it('cleanup() es un alias de reset()', async () => {
      vi.mocked(api.get).mockResolvedValue({ data: { encuentro: encuentro(10) } })
      const store = useEncuentrosStore()
      await store.load()

      store.cleanup()

      expect(store.next).toBeNull()
      expect(store.loaded).toBe(false)
    })
  })
})

describe('errorCodeOf y errorStatusOf', () => {
  it('lee response.data.code de un error de axios', () => {
    expect(errorCodeOf(axiosError(409, { code: 'ENCUENTRO_LLENO' }))).toBe('ENCUENTRO_LLENO')
  })

  it('sin código, con cuerpo vacío o con un código que no es texto: null', () => {
    expect(errorCodeOf(axiosError(500, {}))).toBeNull()
    expect(errorCodeOf(axiosError(500, null))).toBeNull()
    expect(errorCodeOf(axiosError(500, 'caída'))).toBeNull()
    expect(errorCodeOf(axiosError(500, { code: 42 }))).toBeNull()
  })

  it('un error que no es de axios: null', () => {
    expect(errorCodeOf(new Error('x'))).toBeNull()
    expect(errorCodeOf('texto')).toBeNull()
    expect(errorCodeOf(undefined)).toBeNull()
  })

  it('errorStatusOf devuelve el status HTTP o null', () => {
    expect(errorStatusOf(axiosError(404, {}))).toBe(404)
    expect(errorStatusOf(new Error('x'))).toBeNull()
  })
})
