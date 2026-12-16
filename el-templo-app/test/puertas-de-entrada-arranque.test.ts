import { describe, it, expect, beforeEach, vi } from 'vitest'
import { AxiosError } from 'axios'
import type { AxiosInstance } from 'axios'

/**
 * Tests de CARACTERIZACIÓN: la sesión vencida y el arranque en frío (lado app).
 *
 * Complementa (sin duplicar) a `src/boot/__tests__/auth.test.ts` y a
 * `src/boot/__tests__/axios-refresh-lock.test.ts`, que ya fijan:
 *   - sin token guardado no hace nada; refresh rechazado desloguea; refresh con red caída arranca
 *     optimista; /auth/me 401 desloguea; /auth/me con red caída arranca optimista; topes de espera
 *     (red colgada) con y sin desloguear; el 401 tardío no desloguea.
 *   - interceptor: refresh rechazado → limpia y manda a /login; refresh con error de red NO
 *     desloguea; sin refreshToken limpia y redirige; el lock de refresh; ERR_CANCELED.
 * Lo que agrega este archivo: /auth/me con 403 y con 5xx, token sin refresh guardado, token legacy,
 * claims indescifrables, y el interceptor ante errores que no son 401.
 */

// ---------------------------------------------------------------------------
// Arranque en frío (runAuthBoot): mismo andamiaje que src/boot/__tests__/auth.test.ts
// ---------------------------------------------------------------------------

const tokenState = {
  access: null as string | null,
  refresh: 'refresh-1' as string | null,
  legacyOnly: false,
}

const clearTokens = vi.fn(async () => {
  tokenState.access = null
  tokenState.refresh = null
})

vi.mock('src/composables/useTokenStorage', () => ({
  useTokenStorage: () => ({
    getAccessToken: vi.fn(async () => tokenState.access),
    getRefreshToken: vi.fn(async () => tokenState.refresh),
    setTokens: vi.fn(async () => {}),
    clearTokens,
    hasLegacyOnly: vi.fn(async () => tokenState.legacyOnly),
  }),
}))

vi.mock('src/utils/logger', () => ({
  createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}))

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => false },
}))

const authStoreMock = {
  token: null as string | null,
  user: null as unknown,
  clearAuth: vi.fn(() => {
    authStoreMock.token = null
    authStoreMock.user = null
  }),
  setAuth: vi.fn((token: string, user: unknown) => {
    authStoreMock.token = token
    authStoreMock.user = user
  }),
}
vi.mock('stores/useAuthStore', () => ({ useAuthStore: () => authStoreMock }))

const userStoreMock = {
  setProfile: vi.fn(),
  markProfileStale: vi.fn(),
  hydrateSelection: vi.fn(async () => {}),
  loadSubscription: vi.fn(async () => {}),
  ensureMemberState: vi.fn(async () => {}),
}
vi.mock('stores/useUserStore', () => ({ useUserStore: () => userStoreMock }))

const cardFlagsMock = { hydrate: vi.fn(async (_userId: number) => {}) }
vi.mock('stores/useCardHadContentStore', () => ({
  useCardHadContentStore: () => cardFlagsMock,
}))

const apiGet = vi.fn()
const runRefresh = vi.fn()
const onSessionRejected = vi.fn()
vi.mock('src/boot/axios', async () => {
  const actual = await vi.importActual<typeof import('src/boot/axios')>('src/boot/axios')
  return {
    // `createAuthErrorHandler` es el REAL (segunda mitad del archivo); lo que usa el boot, mockeado.
    createAuthErrorHandler: actual.createAuthErrorHandler,
    api: { get: (...args: unknown[]) => apiGet(...args) },
    runRefresh: (...args: unknown[]) => runRefresh(...args),
    isSessionRejectedStatus: (status: number | undefined) => status === 401 || status === 403,
    onSessionRejected: (...args: unknown[]) => onSessionRejected(...args),
  }
})

import { runAuthBoot } from 'src/boot/auth'
import { createAuthErrorHandler } from 'src/boot/axios'
import { NETWORK_ERROR_MESSAGE } from 'src/utils/network-error'

/** Fabrica un JWT sin firmar con el payload dado (alcanza para el decode del boot). */
function makeJwt(claims: Record<string, unknown>): string {
  const payload = Buffer.from(JSON.stringify(claims))
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
  return `header.${payload}.sig`
}

const VALID_CLAIMS = { userId: 7, email: 'socio@test.com', role: 'member' as const }
const nowSec = () => Math.floor(Date.now() / 1000)
const freshToken = () => makeJwt({ ...VALID_CLAIMS, exp: nowSec() + 3600 })
const expiredToken = () => makeJwt({ ...VALID_CLAIMS, exp: nowSec() - 3600 })

function responseError(status: number): AxiosError {
  const err = new AxiosError(`HTTP ${status}`)
  err.response = { status, data: {}, statusText: '', headers: {}, config: {} as never }
  return err
}

function timeoutError(): AxiosError {
  const err = new AxiosError('timeout of 10000ms exceeded')
  err.code = 'ECONNABORTED'
  return err // sin `.response`
}

beforeEach(() => {
  vi.clearAllMocks()
  tokenState.access = null
  tokenState.refresh = 'refresh-1'
  tokenState.legacyOnly = false
  authStoreMock.token = null
  authStoreMock.user = null
})

describe('Arranque en frío (runAuthBoot) — lo que faltaba fijar', () => {
  describe('token vigente → /auth/me', () => {
    beforeEach(() => {
      tokenState.access = freshToken()
    })

    it('/auth/me 403 → desloguea igual que un 401 (clear + sin sesión)', async () => {
      apiGet.mockRejectedValueOnce(responseError(403))

      await runAuthBoot()

      expect(clearTokens).toHaveBeenCalledTimes(1)
      expect(authStoreMock.clearAuth).toHaveBeenCalledTimes(1)
      expect(userStoreMock.setProfile).not.toHaveBeenCalled()
      expect(cardFlagsMock.hydrate).not.toHaveBeenCalled()
    })

    it.each([500, 502, 503, 504])(
      '/auth/me con un %i del servidor → NO desloguea: arranca optimista con el perfil stale',
      async (status) => {
        apiGet.mockRejectedValueOnce(responseError(status))

        await runAuthBoot()

        expect(clearTokens).not.toHaveBeenCalled()
        expect(authStoreMock.clearAuth).not.toHaveBeenCalled()
        // La sesión se arma con los claims del token; el perfil rico queda sin cargar.
        expect(authStoreMock.setAuth).toHaveBeenCalledWith(
          tokenState.access,
          expect.objectContaining({ id: 7, email: 'socio@test.com', role: 'member' }),
        )
        expect(userStoreMock.setProfile).not.toHaveBeenCalled()
        expect(userStoreMock.markProfileStale).toHaveBeenCalledTimes(1)
        expect(cardFlagsMock.hydrate).toHaveBeenCalledWith(7)
      },
    )

    it('/auth/me con timeout de axios (ECONNABORTED, sin response) → NO desloguea, arranca optimista', async () => {
      apiGet.mockRejectedValueOnce(timeoutError())

      await runAuthBoot()

      expect(clearTokens).not.toHaveBeenCalled()
      expect(authStoreMock.clearAuth).not.toHaveBeenCalled()
      expect(authStoreMock.setAuth).toHaveBeenCalledTimes(1)
      expect(userStoreMock.markProfileStale).toHaveBeenCalledTimes(1)
    })

    it('/auth/me con 4xx que no es 401/403 (ej. 429) → tampoco desloguea', async () => {
      apiGet.mockRejectedValueOnce(responseError(429))

      await runAuthBoot()

      expect(clearTokens).not.toHaveBeenCalled()
      expect(authStoreMock.clearAuth).not.toHaveBeenCalled()
      expect(userStoreMock.markProfileStale).toHaveBeenCalledTimes(1)
    })

    it('/auth/me OK entrega el perfil TAL CUAL lo manda la API, incluida onboardingCompleted false', async () => {
      const data = {
        id: 7,
        email: 'socio@test.com',
        role: 'member',
        onboardingCompleted: false,
      }
      apiGet.mockResolvedValueOnce({ data })

      await runAuthBoot()

      expect(userStoreMock.setProfile).toHaveBeenCalledWith(data)
      expect(authStoreMock.setAuth).toHaveBeenCalledWith(tokenState.access, {
        id: 7,
        email: 'socio@test.com',
        role: 'member',
      })
      expect(userStoreMock.markProfileStale).not.toHaveBeenCalled()
    })
  })

  describe('sin refresh token que usar', () => {
    it('token vencido SIN refresh token guardado → no intenta refrescar: va directo a /auth/me con ese token', async () => {
      tokenState.access = expiredToken()
      tokenState.refresh = null
      apiGet.mockResolvedValueOnce({ data: { id: 7, email: 'socio@test.com', role: 'member' } })

      await runAuthBoot()

      // HOY: sin refresh no hay silent refresh; si /auth/me contesta bien, la sesión sigue.
      expect(runRefresh).not.toHaveBeenCalled()
      expect(apiGet).toHaveBeenCalledWith('/auth/me')
      expect(userStoreMock.setProfile).toHaveBeenCalledTimes(1)
    })

    it('token vencido SIN refresh token y /auth/me rechaza (401) → desloguea', async () => {
      tokenState.access = expiredToken()
      tokenState.refresh = null
      apiGet.mockRejectedValueOnce(responseError(401))

      await runAuthBoot()

      expect(runRefresh).not.toHaveBeenCalled()
      expect(clearTokens).toHaveBeenCalledTimes(1)
      expect(authStoreMock.clearAuth).toHaveBeenCalledTimes(1)
    })

    it('token legacy (solo authToken): aunque parezca vencido NO refresca, va directo a /auth/me', async () => {
      tokenState.access = expiredToken()
      tokenState.legacyOnly = true
      apiGet.mockResolvedValueOnce({ data: { id: 7, email: 'socio@test.com', role: 'member' } })

      await runAuthBoot()

      expect(runRefresh).not.toHaveBeenCalled()
      expect(apiGet).toHaveBeenCalledWith('/auth/me')
    })
  })

  describe('refresh con red caída y token indescifrable', () => {
    it('claims que no se pueden leer → ni desloguea ni arma sesión (queda como estaba)', async () => {
      tokenState.access = 'esto-no-es-un-jwt'
      runRefresh.mockResolvedValueOnce({ kind: 'network' })

      await runAuthBoot()

      expect(clearTokens).not.toHaveBeenCalled()
      expect(authStoreMock.clearAuth).not.toHaveBeenCalled()
      expect(authStoreMock.setAuth).not.toHaveBeenCalled()
      expect(userStoreMock.markProfileStale).not.toHaveBeenCalled()
      expect(apiGet).not.toHaveBeenCalled()
    })

    it('claims sin un rol válido → tampoco arma sesión optimista', async () => {
      tokenState.access = makeJwt({
        userId: 7,
        email: 'socio@test.com',
        role: 'intruso',
        exp: nowSec() - 3600,
      })
      runRefresh.mockResolvedValueOnce({ kind: 'network' })

      await runAuthBoot()

      expect(authStoreMock.setAuth).not.toHaveBeenCalled()
      expect(clearTokens).not.toHaveBeenCalled()
    })
  })

  it('registra siempre qué limpiar cuando el servidor rechaza la sesión, hasta sin token (para quien se loguea después)', async () => {
    tokenState.access = null

    await runAuthBoot()

    expect(onSessionRejected).toHaveBeenCalledTimes(1)
    expect(apiGet).not.toHaveBeenCalled()
    expect(authStoreMock.setAuth).not.toHaveBeenCalled()
  })
})

// ---------------------------------------------------------------------------
// Interceptor de respuestas (createAuthErrorHandler): lo que NO es un 401 y el único reintento
// ---------------------------------------------------------------------------

describe('Interceptor de respuestas — errores que no disparan refresh', () => {
  const retryInstance = (async () => ({ data: { ok: true } })) as unknown as AxiosInstance

  function errorWith(status: number | undefined, url = '/protegida'): AxiosError {
    const err = new Error(`HTTP ${status}`) as AxiosError
    err.isAxiosError = true
    err.config = { url, headers: {} } as never
    if (status !== undefined) {
      err.response = {
        status,
        data: {},
        statusText: '',
        headers: {},
        config: err.config as never,
      }
    }
    return err
  }

  it.each([403, 404, 409, 500, 503])(
    'un %i en una request común se rechaza tal cual: sin refresh, sin redirigir, tokens intactos',
    async (status) => {
      tokenState.access = 'access-vivo'
      const onRedirect = vi.fn(async () => {})
      const handler = createAuthErrorHandler(retryInstance, onRedirect)

      const original = errorWith(status)
      await expect(handler(original)).rejects.toBe(original)

      expect(onRedirect).not.toHaveBeenCalled()
      expect(clearTokens).not.toHaveBeenCalled()
      expect(tokenState.access).toBe('access-vivo')
    },
  )

  it('un error sin response (sin internet) se rechaza como error de red, sin redirigir ni refrescar', async () => {
    const onRedirect = vi.fn(async () => {})
    const handler = createAuthErrorHandler(retryInstance, onRedirect)

    const original = errorWith(undefined)
    await expect(handler(original)).rejects.toBe(original)

    expect(original.message).toBe(NETWORK_ERROR_MESSAGE)
    expect(onRedirect).not.toHaveBeenCalled()
  })

  it('un 401 sobre una request que YA se reintentó tras un refresh: se rinde (clear + redirect), sin otro refresh', async () => {
    const onRedirect = vi.fn(async () => {})
    const handler = createAuthErrorHandler(retryInstance, onRedirect)

    const original = errorWith(401)
    ;(original.config as { __isRetry?: boolean }).__isRetry = true
    await expect(handler(original)).rejects.toBe(original)

    expect(onRedirect).toHaveBeenCalledTimes(1)
  })

  it('un 401 con token legacy (sin refresh) hace clear + redirect sin intentar refrescar', async () => {
    tokenState.legacyOnly = true
    const onRedirect = vi.fn(async () => {})
    const handler = createAuthErrorHandler(retryInstance, onRedirect)

    await expect(handler(errorWith(401))).rejects.toBeDefined()

    expect(onRedirect).toHaveBeenCalledTimes(1)
  })

  it('un 401 sin config (request ya destruida) se rechaza sin redirigir', async () => {
    const onRedirect = vi.fn(async () => {})
    const handler = createAuthErrorHandler(retryInstance, onRedirect)

    const original = errorWith(401)
    original.config = undefined
    await expect(handler(original)).rejects.toBe(original)

    expect(onRedirect).not.toHaveBeenCalled()
  })
})
