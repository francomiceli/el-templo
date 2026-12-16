import { describe, it, expect, vi } from 'vitest'
import type { InternalAxiosRequestConfig } from 'axios'

// Fase 228 (plan 16, R-01): si la capacidad `camino=2` falla por CUALQUIER motivo (acá, `applyCaminoCapability`
// lanza), el interceptor de `boot/axios.ts` no rompe el pedido: sale como hoy, sin `camino`. La entrada del
// alumno nunca depende de la capacidad.

const { warn } = vi.hoisted(() => ({ warn: vi.fn() }))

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
vi.mock('src/utils/app-version', () => ({ getAppVersion: vi.fn(async () => '1.10.2') }))
vi.mock('src/modules/camino/capability', async (importOriginal) => {
  const actual = await importOriginal<typeof import('src/modules/camino/capability')>()
  return {
    ...actual,
    applyCaminoCapability: () => {
      throw new Error('falla inesperada de la capacidad')
    },
  }
})

import { api } from 'src/boot/axios'

describe('interceptor de pedidos: una falla de la capacidad no rompe la entrada (R-01)', () => {
  it('GET /auth/me sale igual, sin camino, y la falla se anota', async () => {
    let enviado: InternalAxiosRequestConfig | undefined
    const response = await api.get('/auth/me', {
      adapter: async (config) => {
        enviado = config
        return { data: { ok: true }, status: 200, statusText: 'OK', headers: {}, config }
      },
    })
    expect(response.data).toEqual({ ok: true })
    expect(enviado?.params).toBeUndefined()
    expect(warn).toHaveBeenCalledTimes(1)
  })

  it('POST /auth/login sale igual, con el cuerpo de siempre', async () => {
    let cuerpo: unknown
    await api.post(
      '/auth/login',
      { email: 'a@b.c', password: 'x' },
      {
        adapter: async (config) => {
          cuerpo = JSON.parse(config.data as string)
          return { data: {}, status: 200, statusText: 'OK', headers: {}, config }
        },
      },
    )
    expect(cuerpo).toEqual({ email: 'a@b.c', password: 'x' })
  })
})
