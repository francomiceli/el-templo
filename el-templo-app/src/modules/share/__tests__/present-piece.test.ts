import { describe, it, expect, vi, afterEach } from 'vitest'
import { AxiosError } from 'axios'
import {
  PRESENTED_RETRY_DELAYS_MS,
  isRejectedByServer,
  sendPresented,
  withTimeout,
} from '../present-piece'
import type { PieceKey } from '../types'

// Fase 223, plan 14 (D-09): el evento `presented` se manda al mostrar el aviso y se reintenta si
// falla. Sin red real: el envío y la espera son falsos.

vi.mock('src/boot/axios', () => ({ api: { get: vi.fn(), post: vi.fn() } }))

const KEY: PieceKey = { kind: 'week', ref: 20260101 }

/** Un error de axios con la respuesta del servidor (o sin ella, como un corte de red). */
function axiosError(status?: number): AxiosError {
  const response =
    status === undefined
      ? undefined
      : ({ status, data: {}, statusText: '', headers: {}, config: {} } as AxiosError['response'])
  return new AxiosError(
    'fallo',
    status === undefined ? 'ERR_NETWORK' : 'ERR_BAD_REQUEST',
    undefined,
    null,
    response,
  )
}

afterEach(() => {
  vi.useRealTimers()
})

describe('sendPresented', () => {
  it('con el primer intento bueno manda una sola vez y no espera', async () => {
    const post = vi.fn(() => Promise.resolve({ auraAwarded: 0 }))
    const wait = vi.fn(() => Promise.resolve())
    await expect(sendPresented(KEY, { post, wait })).resolves.toBe(true)
    expect(post).toHaveBeenCalledTimes(1)
    expect(post).toHaveBeenCalledWith(KEY)
    expect(wait).not.toHaveBeenCalled()
  })

  it('si falla una vez reintenta tras la primera espera y termina bien', async () => {
    const post = vi
      .fn<(key: PieceKey) => Promise<unknown>>()
      .mockRejectedValueOnce(new Error('sin red'))
      .mockResolvedValueOnce({ auraAwarded: 0 })
    const wait = vi.fn(() => Promise.resolve())
    await expect(sendPresented(KEY, { post, wait })).resolves.toBe(true)
    expect(post).toHaveBeenCalledTimes(2)
    expect(wait).toHaveBeenCalledTimes(1)
    expect(wait).toHaveBeenCalledWith(PRESENTED_RETRY_DELAYS_MS[0])
  })

  it('si falla siempre hace 3 intentos en total, con las dos esperas, y devuelve false sin lanzar', async () => {
    const post = vi.fn(() => Promise.reject(new Error('sin red')))
    const wait = vi.fn(() => Promise.resolve())
    await expect(sendPresented(KEY, { post, wait })).resolves.toBe(false)
    expect(post).toHaveBeenCalledTimes(3)
    expect(wait.mock.calls.map((c: unknown[]) => c[0])).toEqual([...PRESENTED_RETRY_DELAYS_MS])
  })

  it('si el alumno ya se fue (cancelado) no reintenta', async () => {
    const post = vi.fn(() => Promise.reject(new Error('sin red')))
    const wait = vi.fn(() => Promise.resolve())
    await expect(sendPresented(KEY, { post, wait, isCancelled: () => true })).resolves.toBe(false)
    expect(post).toHaveBeenCalledTimes(1)
  })

  it('un rechazo que no es Error tampoco lanza', async () => {
    const post = vi.fn(() => Promise.reject('texto'))
    const wait = vi.fn(() => Promise.resolve())
    await expect(sendPresented(KEY, { post, wait })).resolves.toBe(false)
  })
})

describe('isRejectedByServer (fase 227: un 4xx de presented no se reintenta)', () => {
  it.each([400, 403, 404, 422])('un %i es un rechazo del servidor', (status) => {
    expect(isRejectedByServer(axiosError(status))).toBe(true)
  })

  it('el 429 no es un rechazo: es el tope por minuto y se reintenta', () => {
    expect(isRejectedByServer(axiosError(429))).toBe(false)
  })

  it('un 500, un corte de red y un error común tampoco', () => {
    expect(isRejectedByServer(axiosError(500))).toBe(false)
    expect(isRejectedByServer(axiosError())).toBe(false)
    expect(isRejectedByServer(new Error('sin red'))).toBe(false)
    expect(isRejectedByServer('texto')).toBe(false)
  })
})

describe('sendPresented ante un rechazo del servidor', () => {
  it.each([400, 403, 404])(
    'con un %i hace un solo intento, no espera y devuelve false',
    async (status) => {
      const post = vi.fn(() => Promise.reject(axiosError(status)))
      const wait = vi.fn(() => Promise.resolve())
      await expect(sendPresented(KEY, { post, wait })).resolves.toBe(false)
      expect(post).toHaveBeenCalledTimes(1)
      expect(wait).not.toHaveBeenCalled()
    },
  )

  it('con un 429 reintenta hasta 3 intentos', async () => {
    const post = vi.fn(() => Promise.reject(axiosError(429)))
    const wait = vi.fn(() => Promise.resolve())
    await expect(sendPresented(KEY, { post, wait })).resolves.toBe(false)
    expect(post).toHaveBeenCalledTimes(3)
  })

  it('con un error de red (sin respuesta) reintenta como siempre', async () => {
    const post = vi
      .fn<(key: PieceKey) => Promise<unknown>>()
      .mockRejectedValueOnce(axiosError())
      .mockResolvedValueOnce({ auraAwarded: 0 })
    const wait = vi.fn(() => Promise.resolve())
    await expect(sendPresented(KEY, { post, wait })).resolves.toBe(true)
    expect(post).toHaveBeenCalledTimes(2)
  })
})

describe('withTimeout', () => {
  it('devuelve el valor si llega a tiempo', async () => {
    vi.useFakeTimers()
    await expect(withTimeout(Promise.resolve(7), 1000)).resolves.toBe(7)
  })

  it('rechaza con "timeout" si tarda más, y un resultado tardío no cambia nada', async () => {
    vi.useFakeTimers()
    let late!: (v: number) => void
    const slow = new Promise<number>((resolve) => {
      late = resolve
    })
    const p = withTimeout(slow, 1000)
    const assertion = expect(p).rejects.toThrow('timeout')
    await vi.advanceTimersByTimeAsync(1001)
    await assertion
    late(5)
  })

  it('propaga el error de la promesa original', async () => {
    await expect(withTimeout(Promise.reject(new Error('boom')), 1000)).rejects.toThrow('boom')
  })
})
