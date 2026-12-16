import { describe, it, expect, beforeEach, vi } from 'vitest'

/**
 * Tests de CARACTERIZACIÓN: el deep link / magic link NATIVO (boot `src/boot/deep-links.ts`).
 *
 * Ya cubierto por otros tests, sin duplicar:
 *   - test/deep-links.test.ts: `resolveDeepLinkRoute` y `extractDeepLinkToken` (puras).
 *   - test/useMagicLink.test.ts: el canje (`exchange`): sesión nueva, mismo usuario, otro usuario,
 *     401, red/5xx, el token nunca se loguea, el bypass D-21 y el mapa de destinos.
 *   - test/router-guard.test.ts: `magic-link` e `invitacion` exentas del guard de auth.
 *
 * Lo que agrega este archivo es el boot en sí: qué hace el listener de `appUrlOpen` según haya o
 * no sesión y según el canje salga bien o mal. Sin jsdom ni Capacitor real: se captura el callback
 * que el boot registra y se lo llama con una URL.
 */

const env = vi.hoisted(() => ({
  native: true,
  authenticated: false,
  exchangeOutcome: { ok: false } as { ok: true; destination: string } | { ok: false },
}))
const spies = vi.hoisted(() => ({
  addListener: vi.fn(),
  exchange: vi.fn(),
  setPendingRoute: vi.fn(),
}))

vi.mock('quasar/wrappers', () => ({ boot: (fn: unknown) => fn }))
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => env.native, getPlatform: () => 'android' },
}))
vi.mock('@capacitor/app', () => ({ App: { addListener: spies.addListener } }))
vi.mock('src/utils/logger', () => ({
  createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}))
vi.mock('src/stores/useAuthStore', () => ({
  useAuthStore: () => ({ isAuthenticated: env.authenticated }),
}))
vi.mock('src/stores/useNotificationStore', () => ({
  useNotificationStore: () => ({ setPendingRoute: spies.setPendingRoute }),
}))
vi.mock('src/composables/useMagicLink', async (importOriginal) => {
  // `resolveMagicLinkRoute` es el REAL: es el mapa cerrado anti open-redirect lo que se quiere ver.
  const actual = await importOriginal<typeof import('src/composables/useMagicLink')>()
  return {
    resolveMagicLinkRoute: actual.resolveMagicLinkRoute,
    useMagicLink: () => ({ exchange: spies.exchange }),
  }
})

import bootDeepLinks from 'src/boot/deep-links'

type BootFn = (ctx: { router: unknown }) => Promise<void>
const run = bootDeepLinks as unknown as BootFn

const TRIAL_URL = 'https://app.eltemplo.org/r/trial'
const FALLBACK_ROUTE = '/reservas?trial=1'

function makeRouter(push: (to: string) => Promise<unknown> | void = () => Promise.resolve()) {
  const pushSpy = vi.fn(push)
  return { router: { push: pushSpy }, pushSpy }
}

/** Arranca el boot y devuelve el callback que registró para `appUrlOpen`. */
async function boot(router: unknown): Promise<(url: string) => Promise<void>> {
  await run({ router })
  const call = spies.addListener.mock.calls[0]
  expect(call?.[0]).toBe('appUrlOpen')
  const listener = call?.[1] as (event: { url: string }) => void
  return async (url: string) => {
    listener({ url })
    // El listener lanza `handleAppUrlOpen` sin esperar: dejar correr el canje y la navegación.
    for (let i = 0; i < 10; i++) await Promise.resolve()
  }
}

beforeEach(() => {
  env.native = true
  env.authenticated = false
  env.exchangeOutcome = { ok: false }
  spies.addListener.mockReset().mockResolvedValue({ remove: vi.fn() })
  spies.exchange.mockReset().mockImplementation(async () => env.exchangeOutcome)
  spies.setPendingRoute.mockReset()
})

describe('boot deep-links (nativo)', () => {
  it('en la web no registra ningún listener', async () => {
    env.native = false
    const { router } = makeRouter()
    await run({ router })
    expect(spies.addListener).not.toHaveBeenCalled()
  })

  describe('link de prueba/magic link con token (?t=)', () => {
    it('canje FALLIDO y sin sesión: guarda el destino (pendingRoute) y termina en /login', async () => {
      env.exchangeOutcome = { ok: false }
      env.authenticated = false
      const { router, pushSpy } = makeRouter()
      const open = await boot(router)

      await open(`${TRIAL_URL}?t=token-vencido`)

      expect(spies.exchange).toHaveBeenCalledWith('token-vencido')
      // Sin pista `?d=` el destino de degradación es la ruta fija de la sesión de prueba.
      expect(spies.setPendingRoute).toHaveBeenCalledWith(FALLBACK_ROUTE)
      expect(pushSpy).toHaveBeenCalledTimes(1)
      expect(pushSpy).toHaveBeenCalledWith('/login')
    })

    it('canje fallido y sin sesión con la pista ?d=: el destino pendiente sale del mapa cerrado', async () => {
      const { router, pushSpy } = makeRouter()
      const open = await boot(router)

      await open(`${TRIAL_URL}?t=viejo&d=volver`)
      expect(spies.setPendingRoute).toHaveBeenLastCalledWith('/volver')
      expect(pushSpy).toHaveBeenLastCalledWith('/login')

      await open(`${TRIAL_URL}?t=viejo&d=reservas`)
      expect(spies.setPendingRoute).toHaveBeenLastCalledWith('/reservas')
    })

    it('una pista ?d= manipulada NUNCA se usa como ruta (anti open-redirect): cae al fallback fijo', async () => {
      const { router } = makeRouter()
      const open = await boot(router)

      await open(`${TRIAL_URL}?t=viejo&d=https://malo.example/robar`)

      expect(spies.setPendingRoute).toHaveBeenCalledWith(FALLBACK_ROUTE)
    })

    it('canje OK (la sesión ya quedó guardada): navega directo al destino de la API, sin pasar por /login', async () => {
      env.exchangeOutcome = { ok: true, destination: 'volver' }
      env.authenticated = true
      const { router, pushSpy } = makeRouter()
      const open = await boot(router)

      await open(`${TRIAL_URL}?t=token-bueno`)

      expect(pushSpy).toHaveBeenCalledTimes(1)
      expect(pushSpy).toHaveBeenCalledWith('/volver')
      expect(spies.setPendingRoute).not.toHaveBeenCalled()
    })

    it('canje OK con un destino que la app no conoce: ruta fija de la sesión de prueba', async () => {
      env.exchangeOutcome = { ok: true, destination: 'https://malo.example' }
      env.authenticated = true
      const { router, pushSpy } = makeRouter()
      const open = await boot(router)

      await open(`${TRIAL_URL}?t=token-bueno`)

      expect(pushSpy).toHaveBeenCalledWith(FALLBACK_ROUTE)
    })

    it('canje fallido pero CON sesión previa: navega al destino sin pendingRoute', async () => {
      env.exchangeOutcome = { ok: false }
      env.authenticated = true
      const { router, pushSpy } = makeRouter()
      const open = await boot(router)

      await open(`${TRIAL_URL}?t=viejo`)

      expect(pushSpy).toHaveBeenCalledWith(FALLBACK_ROUTE)
      expect(spies.setPendingRoute).not.toHaveBeenCalled()
    })

    it('con sesión y el router tira síncrono: el destino queda como pendingRoute', async () => {
      env.authenticated = true
      const { router } = makeRouter(() => {
        throw new Error('router no listo')
      })
      const open = await boot(router)

      await open(`${TRIAL_URL}?t=viejo`)

      expect(spies.setPendingRoute).toHaveBeenCalledWith(FALLBACK_ROUTE)
    })
  })

  describe('link de prueba sin token', () => {
    it('sin sesión: NO canjea nada, guarda el destino y va a /login', async () => {
      const { router, pushSpy } = makeRouter()
      const open = await boot(router)

      await open(TRIAL_URL)

      expect(spies.exchange).not.toHaveBeenCalled()
      expect(spies.setPendingRoute).toHaveBeenCalledWith(FALLBACK_ROUTE)
      expect(pushSpy).toHaveBeenCalledWith('/login')
    })

    it('con sesión: navega directo a la sesión de prueba', async () => {
      env.authenticated = true
      const { router, pushSpy } = makeRouter()
      const open = await boot(router)

      await open(TRIAL_URL)

      expect(spies.exchange).not.toHaveBeenCalled()
      expect(pushSpy).toHaveBeenCalledWith(FALLBACK_ROUTE)
    })
  })

  describe('link de invitación (/invitacion/<código>)', () => {
    it('sin sesión: va directo a la landing de la invitación, sin canje ni desvío por /login', async () => {
      const { router, pushSpy } = makeRouter()
      const open = await boot(router)

      await open('https://app.eltemplo.org/invitacion/abc-123')

      expect(spies.exchange).not.toHaveBeenCalled()
      expect(spies.setPendingRoute).not.toHaveBeenCalled()
      expect(pushSpy).toHaveBeenCalledTimes(1)
      expect(pushSpy).toHaveBeenCalledWith('/invitacion/ABC-123')
    })

    it('solo viajan las claves de la pieza (utm_campaign / utm_content); el resto se descarta', async () => {
      const { router, pushSpy } = makeRouter()
      const open = await boot(router)

      await open('https://app.eltemplo.org/invitacion/abc?utm_campaign=semana&next=/admin&utm_content=pieza-1')

      expect(pushSpy).toHaveBeenCalledWith('/invitacion/ABC?utm_campaign=semana&utm_content=pieza-1')
    })

    it('con sesión: igual va a la landing (ella decide si ofrece activar)', async () => {
      env.authenticated = true
      const { router, pushSpy } = makeRouter()
      const open = await boot(router)

      await open('https://app.eltemplo.org/invitacion/abc')

      expect(pushSpy).toHaveBeenCalledWith('/invitacion/ABC')
    })

    it('si la navegación falla no rompe el listener', async () => {
      const { router } = makeRouter(() => Promise.reject(new Error('guard cancelado')))
      const open = await boot(router)

      await expect(open('https://app.eltemplo.org/invitacion/abc')).resolves.toBeUndefined()
    })
  })

  it('una URL que no es un deep link reconocido se ignora: ni canje ni navegación', async () => {
    const { router, pushSpy } = makeRouter()
    const open = await boot(router)

    await open('https://app.eltemplo.org/otra-cosa?t=algo')
    await open('no es una url')

    expect(spies.exchange).not.toHaveBeenCalled()
    expect(pushSpy).not.toHaveBeenCalled()
    expect(spies.setPendingRoute).not.toHaveBeenCalled()
  })
})
