import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios'

// Fase 228 (plan 16, A17, R-01, T-228-16-03): el interceptor REAL de `boot/axios.ts` (axios de verdad,
// con un adaptador que captura lo que saldría a la red). Fija las tres reglas de la capacidad `camino=2`:
// solo viaja en las tres URL del plan, leer la versión de la app tiene tope de 1,5 s, y nada de eso
// frena ni rompe un pedido.

const { warn, appVersion } = vi.hoisted(() => ({
  warn: vi.fn(),
  appVersion: { read: vi.fn<() => Promise<string>>() },
}))

vi.mock('quasar/wrappers', () => ({ boot: (fn: unknown) => fn }))
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => false, getPlatform: () => 'android' },
}))
vi.mock('src/utils/logger', () => ({
  createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn, error: vi.fn() }),
}))
vi.mock('src/composables/useTokenStorage', () => ({
  useTokenStorage: () => ({
    getAccessToken: vi.fn(async () => 'token-de-mentira'),
    getRefreshToken: vi.fn(async () => null),
    hasLegacyOnly: vi.fn(async () => false),
    setTokens: vi.fn(),
    clearTokens: vi.fn(),
  }),
}))
vi.mock('src/utils/app-version', () => ({ getAppVersion: () => appVersion.read() }))

import { api } from 'src/boot/axios'
import { CAMINO_CAPABILITY_INFO_TIMEOUT_MS } from '../capability'

interface Sent {
  url: string | undefined
  params: Record<string, unknown> | undefined
  body: unknown
}

/** Adaptador que responde 200 y deja anotado lo que se mandó. */
function capture(sent: Sent[]): AxiosAdapter {
  return async (config: InternalAxiosRequestConfig) => {
    sent.push({
      url: config.url,
      params: config.params as Record<string, unknown> | undefined,
      body: typeof config.data === 'string' ? (JSON.parse(config.data) as unknown) : config.data,
    })
    return { data: {}, status: 200, statusText: 'OK', headers: {}, config }
  }
}

beforeEach(() => {
  warn.mockReset()
  appVersion.read.mockReset()
  appVersion.read.mockResolvedValue('1.10.2')
})

afterEach(() => {
  vi.useRealTimers()
})

describe('interceptor de pedidos: la capacidad camino=2 (T-03)', () => {
  it('GET /auth/me sale con camino=2, appVersion y platform', async () => {
    const sent: Sent[] = []
    await api.get('/auth/me', { adapter: capture(sent) })
    expect(sent[0].params).toEqual({ camino: '2', appVersion: '1.10.2', platform: 'android' })
  })

  it('POST /auth/login sale con camino=2 en el cuerpo y conserva email y password', async () => {
    const sent: Sent[] = []
    await api.post('/auth/login', { email: 'a@b.c', password: 'x' }, { adapter: capture(sent) })
    expect(sent[0].body).toEqual({ email: 'a@b.c', password: 'x', camino: '2' })
  })

  it('POST /campaigns/exchange sale con camino=2 en el cuerpo y conserva el token', async () => {
    const sent: Sent[] = []
    await api.post('/campaigns/exchange', { token: 't' }, { adapter: capture(sent) })
    expect(sent[0].body).toEqual({ token: 't', camino: '2' })
  })

  it.each([
    ['GET /auth/me/address', 'get', '/auth/me/address'],
    ['GET /members/camino/state', 'get', '/members/camino/state'],
    ['GET /schedule', 'get', '/schedule'],
  ])('%s no se toca: sin params nuevos y sin leer la versión', async (_name, _method, url) => {
    const sent: Sent[] = []
    await api.get(url, { adapter: capture(sent) })
    expect(sent[0].params).toBeUndefined()
    expect(appVersion.read).not.toHaveBeenCalled()
  })

  it.each([
    ['POST /auth/register', '/auth/register'],
    ['POST /auth/refresh', '/auth/refresh'],
    ['POST /onboarding/complete', '/onboarding/complete'],
  ])('%s no se toca: el cuerpo sale igual', async (_name, url) => {
    const sent: Sent[] = []
    await api.post(url, { a: 1 }, { adapter: capture(sent) })
    expect(sent[0].body).toEqual({ a: 1 })
    expect(appVersion.read).not.toHaveBeenCalled()
  })

  it('el token sigue yendo en el pedido de la capacidad', async () => {
    let authorization: unknown
    await api.get('/auth/me', {
      adapter: async (config) => {
        authorization = config.headers.Authorization
        return { data: {}, status: 200, statusText: 'OK', headers: {}, config }
      },
    })
    expect(authorization).toBe('Bearer token-de-mentira')
  })
})

describe('interceptor de pedidos: nunca frena ni rompe la entrada (A17, R-01)', () => {
  it('A17: la versión nunca llega → a los 1500 ms el pedido sale con solo camino=2', async () => {
    vi.useFakeTimers()
    appVersion.read.mockReturnValue(new Promise<string>(() => {}))
    const sent: Sent[] = []
    const request = api.get('/auth/me', { adapter: capture(sent) })

    await vi.advanceTimersByTimeAsync(CAMINO_CAPABILITY_INFO_TIMEOUT_MS - 1)
    expect(sent).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(1)
    await request

    expect(sent).toHaveLength(1)
    expect(sent[0].params).toEqual({ camino: '2' })
  })

  it('A17: el login también sale a los 1500 ms con la versión colgada, con camino=2', async () => {
    vi.useFakeTimers()
    appVersion.read.mockReturnValue(new Promise<string>(() => {}))
    const sent: Sent[] = []
    const request = api.post(
      '/auth/login',
      { email: 'a', password: 'b' },
      { adapter: capture(sent) },
    )
    await vi.advanceTimersByTimeAsync(CAMINO_CAPABILITY_INFO_TIMEOUT_MS)
    await request
    expect(sent[0].body).toEqual({ email: 'a', password: 'b', camino: '2' })
  })

  it('la versión que rechaza no rompe el pedido: sale con solo camino=2', async () => {
    appVersion.read.mockRejectedValue(new Error('sin plugin'))
    const sent: Sent[] = []
    await expect(api.get('/auth/me', { adapter: capture(sent) })).resolves.toBeDefined()
    expect(sent[0].params).toEqual({ camino: '2' })
  })

  it('un pedido que no es de la capacidad no espera nada, aunque la versión esté colgada', async () => {
    vi.useFakeTimers()
    appVersion.read.mockReturnValue(new Promise<string>(() => {}))
    const sent: Sent[] = []
    const request = api.get('/schedule', { adapter: capture(sent) })
    await vi.advanceTimersByTimeAsync(0)
    await request
    expect(sent).toHaveLength(1)
  })
})
