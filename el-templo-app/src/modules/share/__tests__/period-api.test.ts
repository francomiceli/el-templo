import { describe, it, expect, beforeEach, vi } from 'vitest'

// Fase 227, plan 15 (T-227-36): el cliente de `GET /members/share/period`. Fija la ruta pedida,
// que devuelve tal cual la forma buena del servidor y que algo con otra forma cae a no elegible
// (y se registra) en vez de romper la tarjeta de Ágora.

const mocks = vi.hoisted(() => ({ logError: vi.fn(), logWarn: vi.fn() }))

vi.mock('src/boot/axios', () => ({ api: { get: vi.fn() } }))
vi.mock('src/utils/logger', () => ({
  createLogger: () => ({
    debug: vi.fn(),
    info: vi.fn(),
    warn: mocks.logWarn,
    error: mocks.logError,
  }),
}))

import { api } from 'src/boot/axios'
import { fetchSharePeriod } from '../period-api'

const WEEK = {
  ref: 20261207,
  start: '2026-12-07',
  end: '2026-12-13',
  sessions: 4,
  exercises: [{ family: 'pullUps', unit: 'reps', atLeast: 15 }],
  shared: false,
}
const MONTH = {
  ref: 202611,
  start: '2026-11-01',
  end: '2026-11-30',
  sessions: 12,
  exercises: [],
  shared: true,
}

function reply(data: unknown): void {
  vi.mocked(api.get).mockResolvedValue({ data })
}

describe('fetchSharePeriod: days', () => {
  beforeEach(() => {
    vi.mocked(api.get).mockReset()
    mocks.logError.mockReset()
  })

  const withDays = (days: unknown) => ({
    eligible: true,
    today: '2026-12-14',
    auraPerShare: null,
    week: { ...WEEK, days },
    month: MONTH,
  })

  it('devuelve tal cual el período con `days`, y también sin él (servidor anterior)', async () => {
    const body = withDays(['2026-12-07', '2026-12-09'])
    reply(body)
    expect(await fetchSharePeriod()).toEqual(body)
    reply({ ...body, week: WEEK })
    expect(await fetchSharePeriod()).toMatchObject({ eligible: true, week: WEEK })
    expect(mocks.logError).not.toHaveBeenCalled()
  })

  it('`days` vacío es válido', async () => {
    const body = withDays([])
    reply(body)
    expect(await fetchSharePeriod()).toEqual(body)
  })

  it.each([
    ['no es lista', '2026-12-07'],
    ['trae algo que no es texto', ['2026-12-07', 7]],
    ['es nulo', null],
  ])('`days` que %s cae a no elegible y se registra', async (_name, days) => {
    reply(withDays(days))
    expect(await fetchSharePeriod()).toEqual({ eligible: false })
    expect(mocks.logError).toHaveBeenCalledTimes(1)
  })
})

describe('fetchSharePeriod', () => {
  beforeEach(() => {
    vi.mocked(api.get).mockReset()
    mocks.logError.mockReset()
    mocks.logWarn.mockReset()
  })

  it('pide /members/share/period sin parámetros', async () => {
    reply({ eligible: false })
    await fetchSharePeriod()
    expect(api.get).toHaveBeenCalledTimes(1)
    expect(vi.mocked(api.get).mock.calls[0]).toEqual(['/members/share/period'])
  })

  it('devuelve tal cual la semana y el mes', async () => {
    const body = { eligible: true, today: '2026-12-14', auraPerShare: 2, week: WEEK, month: MONTH }
    reply(body)
    expect(await fetchSharePeriod()).toEqual(body)
  })

  it('devuelve tal cual una respuesta con un solo período y sin Aura', async () => {
    const body = {
      eligible: true,
      today: '2026-12-14',
      auraPerShare: null,
      week: null,
      month: MONTH,
    }
    reply(body)
    expect(await fetchSharePeriod()).toEqual(body)
  })

  it('devuelve tal cual el caso no elegible, sin registrar nada', async () => {
    reply({ eligible: false })
    expect(await fetchSharePeriod()).toEqual({ eligible: false })
    expect(mocks.logError).not.toHaveBeenCalled()
    expect(mocks.logWarn).not.toHaveBeenCalled()
  })

  it.each([
    ['sin eligible', { today: '2026-12-14', week: WEEK, month: null }],
    [
      'eligible que no es booleano',
      { eligible: 'yes', today: '2026-12-14', week: null, month: null },
    ],
    [
      'una semana sin ref numérico',
      {
        eligible: true,
        today: 'x',
        auraPerShare: 2,
        week: { ...WEEK, ref: '20261207' },
        month: null,
      },
    ],
    [
      'un mes sin sesiones',
      {
        eligible: true,
        today: 'x',
        auraPerShare: 2,
        week: null,
        month: { ...MONTH, sessions: undefined },
      },
    ],
    [
      'una semana sin shared booleano',
      { eligible: true, today: 'x', auraPerShare: 2, week: { ...WEEK, shared: 1 }, month: null },
    ],
    [
      'ejercicios que no son una lista',
      {
        eligible: true,
        today: 'x',
        auraPerShare: 2,
        week: { ...WEEK, exercises: 'no' },
        month: null,
      },
    ],
    ['sin week ni month', { eligible: true, today: 'x', auraPerShare: 2 }],
    [
      'un auraPerShare que no es número',
      { eligible: true, today: 'x', auraPerShare: 'dos', week: WEEK, month: null },
    ],
    ['un cuerpo que no es objeto', 'hola'],
    ['un cuerpo nulo', null],
  ])('%s cae a no elegible y se registra', async (_name, body) => {
    reply(body)
    expect(await fetchSharePeriod()).toEqual({ eligible: false })
    expect(mocks.logError).toHaveBeenCalledTimes(1)
  })

  it('no atrapa los errores del pedido: decide quien llama', async () => {
    vi.mocked(api.get).mockRejectedValue(new Error('Network Error'))
    await expect(fetchSharePeriod()).rejects.toThrow('Network Error')
  })
})
