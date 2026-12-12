import { describe, it, expect, beforeEach, vi } from 'vitest'
import type { SharePeriodResponse } from 'src/modules/share/period-api'

// Fase 227, plan 15 (D-09, D-11, T-227-37): la carga de la tarjeta «Tu resumen» de Ágora. Lo que
// fija: estados, error registrado sin cuadro de error, y que una respuesta vieja (de un pedido
// anterior o posterior a `cleanup()`) no pisa a la nueva.

const mocks = vi.hoisted(() => ({
  fetchSharePeriod: vi.fn(),
  logError: vi.fn(),
}))

vi.mock('src/modules/share/period-api', () => ({ fetchSharePeriod: mocks.fetchSharePeriod }))
vi.mock('src/utils/logger', () => ({
  createLogger: () => ({
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: mocks.logError,
  }),
}))

import { useSharePeriod } from '../useSharePeriod'

function body(sessions: number): SharePeriodResponse {
  return {
    eligible: true,
    today: '2026-12-14',
    auraPerShare: 2,
    week: {
      ref: 20261207,
      start: '2026-12-07',
      end: '2026-12-13',
      sessions,
      exercises: [],
      shared: false,
    },
    month: null,
  }
}

interface Deferred {
  promise: Promise<SharePeriodResponse>
  resolve: (value: SharePeriodResponse) => void
  reject: (reason: Error) => void
}

function deferred(): Deferred {
  let resolve!: (value: SharePeriodResponse) => void
  let reject!: (reason: Error) => void
  const promise = new Promise<SharePeriodResponse>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('useSharePeriod', () => {
  beforeEach(() => {
    mocks.fetchSharePeriod.mockReset()
    mocks.logError.mockReset()
  })

  it('arranca quieto y sin datos', () => {
    const period = useSharePeriod()
    expect(period.status.value).toBe('idle')
    expect(period.data.value).toBeNull()
  })

  it('load pasa por loading y queda ready con los datos', async () => {
    const pending = deferred()
    mocks.fetchSharePeriod.mockReturnValue(pending.promise)
    const period = useSharePeriod()
    const loading = period.load()
    expect(period.status.value).toBe('loading')
    pending.resolve(body(4))
    await loading
    expect(period.status.value).toBe('ready')
    expect(period.data.value).toEqual(body(4))
  })

  it('un no elegible también es ready: la pantalla decide no dibujar', async () => {
    mocks.fetchSharePeriod.mockResolvedValue({ eligible: false })
    const period = useSharePeriod()
    await period.load()
    expect(period.status.value).toBe('ready')
    expect(period.data.value).toEqual({ eligible: false })
  })

  it('un error del pedido deja status error, sin datos, y se registra', async () => {
    mocks.fetchSharePeriod.mockRejectedValue(new Error('Network Error'))
    const period = useSharePeriod()
    await period.load()
    expect(period.status.value).toBe('error')
    expect(period.data.value).toBeNull()
    expect(mocks.logError).toHaveBeenCalledTimes(1)
  })

  it('un error borra lo que había cargado antes', async () => {
    mocks.fetchSharePeriod.mockResolvedValueOnce(body(4))
    const period = useSharePeriod()
    await period.load()
    mocks.fetchSharePeriod.mockRejectedValueOnce(new Error('boom'))
    await period.load()
    expect(period.status.value).toBe('error')
    expect(period.data.value).toBeNull()
  })

  it('dos load seguidos donde el primero responde último: queda el segundo', async () => {
    const first = deferred()
    const second = deferred()
    mocks.fetchSharePeriod.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    const period = useSharePeriod()
    const a = period.load()
    const b = period.load()
    second.resolve(body(7))
    await b
    first.resolve(body(1))
    await a
    expect(period.data.value).toEqual(body(7))
    expect(period.status.value).toBe('ready')
  })

  it('el error de un pedido viejo no pisa la respuesta nueva ni se registra', async () => {
    const first = deferred()
    const second = deferred()
    mocks.fetchSharePeriod.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    const period = useSharePeriod()
    const a = period.load()
    const b = period.load()
    second.resolve(body(7))
    await b
    first.reject(new Error('tarde'))
    await a
    expect(period.status.value).toBe('ready')
    expect(period.data.value).toEqual(body(7))
    expect(mocks.logError).not.toHaveBeenCalled()
  })

  it('cleanup y después responde: status y data no cambian', async () => {
    const pending = deferred()
    mocks.fetchSharePeriod.mockReturnValue(pending.promise)
    const period = useSharePeriod()
    const loading = period.load()
    period.cleanup()
    const before = period.status.value
    pending.resolve(body(4))
    await loading
    expect(period.status.value).toBe(before)
    expect(period.data.value).toBeNull()
  })

  it('cleanup y después falla: no cambia nada ni se registra', async () => {
    const pending = deferred()
    mocks.fetchSharePeriod.mockReturnValue(pending.promise)
    const period = useSharePeriod()
    const loading = period.load()
    period.cleanup()
    const before = period.status.value
    pending.reject(new Error('tarde'))
    await loading
    expect(period.status.value).toBe(before)
    expect(mocks.logError).not.toHaveBeenCalled()
  })

  it('después de cleanup se puede volver a cargar (volver de compartir)', async () => {
    mocks.fetchSharePeriod.mockResolvedValue(body(4))
    const period = useSharePeriod()
    await period.load()
    period.cleanup()
    mocks.fetchSharePeriod.mockResolvedValue(body(5))
    await period.load()
    expect(period.status.value).toBe('ready')
    expect(period.data.value).toEqual(body(5))
  })
})
