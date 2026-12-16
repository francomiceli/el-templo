import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

/**
 * Fase 228, plan 16 (T-19): la tabla «antes / después» de cada puerta de entrada de `228-PUERTAS.md`.
 *
 * Cada puerta corre con el store REAL (`useAuthStore().login/register`, `useMagicLink().exchange`,
 * `setProfile`) y el adaptador del router replicado tal cual (`guardFromStores` llama a la misma
 * `resolveCaminoGuardFields` que `src/router/index.ts`), y se afirma a dónde termina el alumno
 * siguiendo las redirecciones como lo hace vue-router (`destino`). Tres respuestas tipo de la API:
 *
 *  - ENCENDIDA: app nueva + API nueva con Tu camino prendido, alumno sin la marca vieja.
 *  - APAGADA: app nueva + API nueva con `primer_mes.activo` apagado (`mode: 'viejo'`): igual que hoy.
 *  - API VIEJA: app nueva contra una API sin la clave `camino`: Mi Templo (REQ-06).
 *
 * Los tests de caracterización de HOY (`puertas-de-entrada*.test.ts`, `router-guard.test.ts`) no se
 * tocan: acá solo se agrega lo nuevo. «Mi Templo» = ruta `mi-templo` (la ruta `home` redirige a ella).
 */

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => false },
}))
vi.mock('@capacitor/preferences', () => ({
  Preferences: { get: vi.fn(), set: vi.fn(), remove: vi.fn() },
}))

// `api` compartido entre los DOS especificadores (`boot/axios` y `src/boot/axios`).
const { apiMocks } = vi.hoisted(() => ({
  apiMocks: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
}))
vi.mock('src/boot/axios', () => ({ api: apiMocks }))
vi.mock('boot/axios', () => ({ api: apiMocks }))

const { setTokensMock, clearTokensMock } = vi.hoisted(() => ({
  setTokensMock: vi.fn(async (_access: string, _refresh: string) => {}),
  clearTokensMock: vi.fn(async () => {}),
}))
vi.mock('src/composables/useTokenStorage', () => ({
  useTokenStorage: () => ({
    setTokens: setTokensMock,
    clearTokens: clearTokensMock,
    getAccessToken: vi.fn(async () => null),
    getRefreshToken: vi.fn(async () => null),
    hasLegacyOnly: vi.fn(async () => false),
    getToken: vi.fn(async () => null),
    removeToken: vi.fn(async () => {}),
  }),
}))

vi.mock('src/utils/logger', () => ({
  createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}))

import { resolveGuardRedirect, type GuardInput } from 'src/router/guards'
import { useAuthStore } from 'src/stores/useAuthStore'
import { useUserStore, type UserProfile } from 'src/stores/useUserStore'
import {
  useMagicLink,
  isMagicLinkOnboardingBypass,
  __resetMagicLinkBypass,
} from 'src/composables/useMagicLink'
import { resolveCaminoGuardFields } from 'src/modules/camino/entry'
import {
  hasSplashMark,
  writeSplashMark,
  type SplashMarkStorage,
} from 'src/modules/camino/splash-mark'
import { decideIntroAutoOpen, type IntroAutoOpenInput } from 'src/modules/guia/intro-auto-open'

// ---------------------------------------------------------------------------
// Andamiaje
// ---------------------------------------------------------------------------

const ENCENDIDA_NUEVO = { mode: 'nuevo', splashPending: true, on: true }
const APAGADA = { mode: 'viejo', splashPending: false, on: false }
/** Alumno con la marca vieja contra la API encendida: no ve splash (PUERTAS «Después de la fase»). */
const ENCENDIDA_CON_MARCA_VIEJA = { mode: 'viejo', splashPending: false, on: true }

type Caso = 'encendida' | 'apagada' | 'vieja'
const CAMINO: Record<Caso, Record<string, unknown> | undefined> = {
  encendida: ENCENDIDA_NUEVO,
  apagada: APAGADA,
  vieja: undefined,
}

/** Marca local del splash: un storage en memoria con la clave REAL (`camino.splashShown.<id>`). */
const marcas: SplashMarkStorage & { map: Map<string, string> } = {
  map: new Map<string, string>(),
  getItem(key: string) {
    return this.map.get(key) ?? null
  },
  setItem(key: string, value: string) {
    this.map.set(key, value)
  },
}
/** Si la ruta `camino-splash` está registrada (la registra 228-17; F10: sin ella, nunca se ofrece). */
const router = { splashExiste: true }

beforeEach(() => {
  setActivePinia(createPinia())
  apiMocks.get.mockReset()
  apiMocks.post.mockReset()
  setTokensMock.mockClear()
  clearTokensMock.mockClear()
  marcas.map.clear()
  router.splashExiste = true
  __resetMagicLinkBypass()
})

/** Lo que devuelve la API de login / canje / `/auth/me`, con o sin `camino`. */
function sessionUser(overrides: Record<string, unknown> = {}, camino?: Record<string, unknown>) {
  return {
    id: 4242,
    email: 'alumno@example.com',
    firstName: 'Ale',
    lastName: 'Nuevo',
    role: 'member',
    level: 'kairos',
    branchId: 1,
    branchName: 'Sede Centro',
    branchIsVirtual: false,
    branchCountry: 'AR',
    branchTimezone: 'America/Argentina/Buenos_Aires',
    gender: null,
    dateOfBirth: null,
    ...overrides,
    ...(camino ? { camino } : {}),
  }
}

/**
 * Arma lo que decide el guard EXACTAMENTE como el `beforeEach` de `src/router/index.ts`:
 * `resolveCaminoGuardFields` + `resolveGuardRedirect`.
 */
function guardFromStores(
  toName: string,
  fromName: string | undefined,
  overrides: Partial<GuardInput> = {},
): { name: string } | true {
  const authStore = useAuthStore()
  const userStore = useUserStore()
  const { caminoMode, caminoSplash } = resolveCaminoGuardFields({
    profile: userStore.profile,
    profileStale: userStore.profileStale,
    toName,
    fromName,
    localShown: authStore.user ? hasSplashMark(marcas, authStore.user.id) : false,
    splashRouteExists: router.splashExiste,
  })
  return resolveGuardRedirect({
    toName,
    toPath: toName === 'home' ? '/' : `/${toName}`,
    fromName,
    isAuthenticated: authStore.isAuthenticated,
    role: userStore.profile?.role,
    onboardingCompleted: userStore.onboardingCompleted,
    isFreemium: isMagicLinkOnboardingBypass(authStore.user?.id),
    hasActiveBarAttempt: false,
    caminoMode,
    caminoSplash,
    ...overrides,
  })
}

/**
 * A dónde termina el alumno: sigue las redirecciones como vue-router (la ruta `home` redirige a
 * `mi-templo`; los guards se vuelven a correr con el mismo `from`). Un bucle devuelve `'BUCLE'`.
 */
function destino(
  toName: string,
  fromName: string | undefined,
  overrides: Partial<GuardInput> = {},
): string {
  let name = toName === 'home' ? 'mi-templo' : toName
  for (let paso = 0; paso < 6; paso++) {
    const result = guardFromStores(name, fromName, overrides)
    if (result === true) return name
    name = result.name === 'home' ? 'mi-templo' : result.name
  }
  return 'BUCLE'
}

async function login(userOverrides: Record<string, unknown>, caso: Caso, camino = CAMINO[caso]) {
  apiMocks.post.mockResolvedValueOnce({
    data: {
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      user: sessionUser(userOverrides, camino),
    },
  })
  await useAuthStore().login('alumno@example.com', 'password123')
}

/** Registro propio: `/auth/register` NO trae marca ni camino; la app pide `/auth/me` después. */
async function registrar(caso: Caso, meOverrides: Record<string, unknown> = {}) {
  apiMocks.post.mockResolvedValueOnce({
    data: {
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      user: sessionUser(),
      promoApplied: false,
      partnerBenefit: null,
    },
  })
  apiMocks.get.mockResolvedValueOnce({
    data: sessionUser({ onboardingCompleted: false, ...meOverrides }, CAMINO[caso]),
  })
  await useAuthStore().register({
    email: 'alumno@example.com',
    password: 'password123',
    firstName: 'Ale',
    lastName: 'Nuevo',
    gender: 'male',
  })
}

async function canjear(
  caso: Caso,
  userOverrides: Record<string, unknown> = {},
  destination = 'reservas',
) {
  apiMocks.post.mockResolvedValueOnce({
    data: {
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      user: sessionUser({ onboardingCompleted: false, ...userOverrides }, CAMINO[caso]),
      destination,
    },
  })
  return useMagicLink().exchange('token-de-prueba')
}

/** Lo que deja `/auth/me` al reabrir la app (el perfil de verdad, con `camino` en la raíz). */
function perfilAlReabrir(caso: Caso, overrides: Record<string, unknown> = {}): void {
  useAuthStore().setAuth('access', { id: 4242, email: 'alumno@example.com', role: 'member' })
  useUserStore().setProfile(
    sessionUser(
      { onboardingCompleted: false, ...overrides },
      CAMINO[caso],
    ) as unknown as UserProfile,
  )
}

const SPLASH = 'camino-splash'
const MI_TEMPLO = 'mi-templo'
const CUESTIONARIO = 'onboarding'

// ---------------------------------------------------------------------------
// Las 13 puertas
// ---------------------------------------------------------------------------

describe('Puerta 1 · Registro propio', () => {
  it('app nueva encendida: registro → /auth/me una vez → "/" → splash', async () => {
    await registrar('encendida')
    expect(apiMocks.get).toHaveBeenCalledTimes(1)
    expect(apiMocks.get).toHaveBeenCalledWith('/auth/me')
    expect(destino('home', 'register')).toBe(SPLASH)
  })

  it('app nueva apagada: registro → "/" → cuestionario (como hoy)', async () => {
    await registrar('apagada')
    expect(apiMocks.get).toHaveBeenCalledTimes(1)
    expect(destino('home', 'register')).toBe(CUESTIONARIO)
  })

  it('API vieja sin campos nuevos: registro → "/" → Mi Templo (REQ-06)', async () => {
    await registrar('vieja')
    expect(apiMocks.get).toHaveBeenCalledTimes(1)
    expect(destino('home', 'register')).toBe(MI_TEMPLO)
  })

  it('F1: si el /auth/me del registro falla, el alumno entra a Mi Templo (nunca al cuestionario)', async () => {
    apiMocks.post.mockResolvedValueOnce({
      data: { accessToken: 'a', refreshToken: 'r', user: sessionUser(), promoApplied: false },
    })
    apiMocks.get.mockRejectedValueOnce(new Error('sin red'))
    await expect(
      useAuthStore().register({
        email: 'a@b.c',
        password: 'password123',
        firstName: 'A',
        lastName: 'B',
        gender: 'male',
      }),
    ).resolves.toBeDefined()
    expect(destino('home', 'register')).toBe(MI_TEMPLO)
  })
})

describe('Puerta 2 · Login con contraseña', () => {
  it('app nueva encendida: sin marca → push onboarding → guard → splash; con marca vieja → Mi Templo', async () => {
    await login({ onboardingCompleted: false }, 'encendida')
    // LoginPage.vue:213 empuja a `onboarding` a mano: el guard lo desvía (REQ-08).
    expect(destino('onboarding', 'login')).toBe(SPLASH)
    expect(destino('home', 'login')).toBe(SPLASH)

    useUserStore().clearProfile()
    await login({ onboardingCompleted: true }, 'encendida', ENCENDIDA_CON_MARCA_VIEJA)
    expect(destino('home', 'login')).toBe(MI_TEMPLO)
  })

  it('app nueva apagada: igual que hoy (sin marca → cuestionario; con marca → Mi Templo)', async () => {
    await login({ onboardingCompleted: false }, 'apagada')
    expect(destino('home', 'login')).toBe(CUESTIONARIO)
    expect(destino('onboarding', 'login')).toBe(CUESTIONARIO)

    useUserStore().clearProfile()
    await login({ onboardingCompleted: true }, 'apagada')
    expect(destino('home', 'login')).toBe(MI_TEMPLO)
  })

  it('API vieja sin campos nuevos: sin marca → push onboarding → Mi Templo; con marca → Mi Templo', async () => {
    await login({ onboardingCompleted: false }, 'vieja')
    expect(destino('onboarding', 'login')).toBe(MI_TEMPLO)
    expect(destino('home', 'login')).toBe(MI_TEMPLO)

    useUserStore().clearProfile()
    await login({ onboardingCompleted: true }, 'vieja')
    expect(destino('home', 'login')).toBe(MI_TEMPLO)
  })

  it('el camino del login se lee también si la API lo manda en la raíz de la respuesta', async () => {
    apiMocks.post.mockResolvedValueOnce({
      data: {
        accessToken: 'a',
        refreshToken: 'r',
        user: sessionUser({ onboardingCompleted: false }),
        camino: ENCENDIDA_NUEVO,
      },
    })
    await useAuthStore().login('alumno@example.com', 'password123')
    expect(useUserStore().profile?.camino).toEqual(ENCENDIDA_NUEVO)
    expect(destino('home', 'login')).toBe(SPLASH)
  })
})

describe('Puerta 2 · Login con un camino de forma rara', () => {
  it('F1: un camino roto en el login no entra al perfil y el alumno entra a Mi Templo', async () => {
    apiMocks.post.mockResolvedValueOnce({
      data: {
        accessToken: 'a',
        refreshToken: 'r',
        user: sessionUser({ onboardingCompleted: false, camino: { mode: 'x', on: 'si' } }),
      },
    })
    await useAuthStore().login('alumno@example.com', 'password123')
    expect(useUserStore().profile?.camino).toBeUndefined()
    expect(destino('home', 'login')).toBe(MI_TEMPLO)
    expect(destino('onboarding', 'login')).toBe(MI_TEMPLO)
  })
})

describe('Puerta 2b · Destino tras el login', () => {
  it.each<[string, Caso]>([
    ['app nueva encendida', 'encendida'],
    ['app nueva apagada', 'apagada'],
    ['API vieja', 'vieja'],
  ])('%s: invitación pendiente → activar-invitacion (exenta, sin cambio)', async (_name, caso) => {
    await login({ onboardingCompleted: false }, caso)
    expect(destino('activar-invitacion', 'login')).toBe('activar-invitacion')
  })
})

describe('Puerta 3 · Alta por recepción', () => {
  it.each<[string, Caso, string]>([
    ['app nueva encendida', 'encendida', SPLASH],
    ['app nueva apagada', 'apagada', CUESTIONARIO],
    ['API vieja sin campos nuevos', 'vieja', MI_TEMPLO],
  ])('%s: entra con la contraseña temporal → %s', async (_name, caso, esperado) => {
    await login({ onboardingCompleted: false, email: 'recepcion@example.com' }, caso)
    expect(destino('home', 'login')).toBe(esperado)
  })
})

describe('Puerta 3b · Alta mínima (PoS del profe) y lead de prueba', () => {
  // Nacen SIN email: su primera entrada es siempre por magic link (como la puerta 4).
  it.each<[string, Caso, string]>([
    ['app nueva encendida', 'encendida', SPLASH],
    ['app nueva apagada', 'apagada', CUESTIONARIO],
    ['API vieja sin campos nuevos', 'vieja', MI_TEMPLO],
  ])(
    '%s: canje sin email → destino sin splash; al reabrir → %s',
    async (_name, caso, alReabrir) => {
      const outcome = await canjear(caso, { email: null })
      expect(outcome).toEqual({ ok: true, destination: 'reservas' })
      expect(destino('reservas', 'magic-link')).toBe('reservas')

      __resetMagicLinkBypass()
      perfilAlReabrir(caso, { email: null })
      expect(destino('mi-templo', undefined)).toBe(alReabrir)
    },
  )
})

describe('Puerta 4 · Magic link', () => {
  it('app nueva encendida: el canje va al destino (nunca al splash); al reabrir, splash', async () => {
    const outcome = await canjear('encendida')
    expect(outcome).toEqual({ ok: true, destination: 'reservas' })
    expect(useUserStore().profile?.camino).toEqual(ENCENDIDA_NUEVO)
    expect(destino('reservas', 'magic-link')).toBe('reservas')
    // Aun yendo a Mi Templo desde el canje no hay splash: `magic-link` no es una entrada.
    expect(destino('mi-templo', 'magic-link')).toBe(MI_TEMPLO)

    __resetMagicLinkBypass()
    perfilAlReabrir('encendida')
    expect(destino('mi-templo', undefined)).toBe(SPLASH)
  })

  it('app nueva apagada: igual que hoy (destino por el bypass; al reabrir, cuestionario)', async () => {
    await canjear('apagada')
    expect(useUserStore().profile?.camino).toEqual(APAGADA)
    expect(destino('reservas', 'magic-link')).toBe('reservas')

    __resetMagicLinkBypass()
    perfilAlReabrir('apagada')
    expect(destino('mi-templo', undefined)).toBe(CUESTIONARIO)
  })

  it('API vieja sin campos nuevos: destino; al reabrir, Mi Templo', async () => {
    await canjear('vieja')
    expect(useUserStore().profile?.camino).toBeUndefined()
    expect(destino('reservas', 'magic-link')).toBe('reservas')

    __resetMagicLinkBypass()
    perfilAlReabrir('vieja')
    expect(destino('mi-templo', undefined)).toBe(MI_TEMPLO)
  })

  it('un camino con forma rara en el canje no entra al perfil (queda sin camino = Mi Templo)', async () => {
    apiMocks.post.mockResolvedValueOnce({
      data: {
        accessToken: 'a',
        refreshToken: 'r',
        user: sessionUser({ onboardingCompleted: false, camino: { mode: 'x' } }),
        destination: 'reservas',
      },
    })
    await useMagicLink().exchange('token')
    expect(useUserStore().profile?.camino).toBeUndefined()
    __resetMagicLinkBypass()
    expect(destino('mi-templo', undefined)).toBe(MI_TEMPLO)
  })
})

describe('Puerta 5 · Sesión de prueba (a) magic link y (b) autoservicio', () => {
  it.each<[string, Caso, string]>([
    ['app nueva encendida', 'encendida', SPLASH],
    ['app nueva apagada', 'apagada', CUESTIONARIO],
    ['API vieja sin campos nuevos', 'vieja', MI_TEMPLO],
  ])('%s: (a) como la 4, (b) como la 1 → %s', async (_name, caso, esperadoB) => {
    // (a) magic link a la reserva de prueba.
    await canjear(caso, {}, 'reservas-prueba')
    expect(destino('reservas', 'magic-link')).toBe('reservas')

    // (b) registro + reserve-trial: el alumno queda como la puerta 1.
    useAuthStore().clearAuth()
    useUserStore().clearProfile()
    __resetMagicLinkBypass()
    await registrar(caso)
    expect(destino('home', 'register')).toBe(esperadoB)
  })
})

describe('Puerta 6 · Wellhub', () => {
  it.each<[string, Caso, string]>([
    ['app nueva encendida', 'encendida', SPLASH],
    ['app nueva apagada', 'apagada', CUESTIONARIO],
    ['API vieja sin campos nuevos', 'vieja', MI_TEMPLO],
  ])('%s: login con el acceso habilitado → %s', async (_name, caso, esperado) => {
    await login({ onboardingCompleted: false, email: 'visitante@example.com' }, caso)
    expect(destino('home', 'login')).toBe(esperado)
  })
})

describe('Puerta 7 · Invitación de un amigo', () => {
  it.each<[string, Caso, string]>([
    ['app nueva encendida', 'encendida', SPLASH],
    ['app nueva apagada', 'apagada', CUESTIONARIO],
    ['API vieja sin campos nuevos', 'vieja', MI_TEMPLO],
  ])(
    '%s: activar-invitacion (exenta) → "/" desde activar-invitacion → %s',
    async (_name, caso, esperado) => {
      await registrar(caso)
      expect(destino('activar-invitacion', 'register')).toBe('activar-invitacion')
      expect(destino('home', 'activar-invitacion')).toBe(esperado)
    },
  )
})

describe('Puerta 8 · Reinstalar', () => {
  it.each<[string, Caso, string]>([
    ['app nueva encendida', 'encendida', SPLASH],
    ['app nueva apagada', 'apagada', CUESTIONARIO],
    ['API vieja sin campos nuevos', 'vieja', MI_TEMPLO],
  ])('%s: sin sesión → login; después del login → %s', async (_name, caso, esperado) => {
    expect(destino('mi-templo', undefined)).toBe('login')
    await login({ onboardingCompleted: false }, caso)
    expect(destino('home', 'login')).toBe(esperado)
  })
})

describe('Puerta 9 · Sesión vencida', () => {
  it.each<[string, Caso]>([
    ['app nueva encendida', 'encendida'],
    ['app nueva apagada', 'apagada'],
    ['API vieja sin campos nuevos', 'vieja'],
  ])(
    '%s: refresh rechazado → login; error de red → no desloguea y entra a Mi Templo',
    async (_name, caso) => {
      await login({ onboardingCompleted: true }, caso)

      // Error de red en el refresh: sigue logueado con el perfil que había, marcado como viejo.
      useUserStore().markProfileStale()
      expect(destino('mi-templo', undefined)).toBe(MI_TEMPLO)

      // Refresh rechazado: la sesión se limpia → login.
      useAuthStore().clearAuth()
      useUserStore().clearProfile()
      expect(destino('mi-templo', undefined)).toBe('login')
    },
  )
})

describe('Puerta 10 · Arranque con mala red', () => {
  it('app nueva encendida: sin perfil → Mi Templo (F2); al llegar el perfil, nunca cuestionario y el splash queda para la próxima', async () => {
    useAuthStore().setAuth('access', { id: 4242, email: 'alumno@example.com', role: 'member' })
    useUserStore().markProfileStale()
    expect(destino('mi-templo', undefined)).toBe(MI_TEMPLO)

    // Llega /auth/me en medio de la sesión (reintento del router): ya no es una entrada.
    apiMocks.get.mockResolvedValueOnce({
      data: sessionUser({ onboardingCompleted: false }, ENCENDIDA_NUEVO),
    })
    await useUserStore().refreshProfile()
    expect(useUserStore().profileStale).toBe(false)
    expect(destino('mi-templo', 'mi-templo')).toBe(MI_TEMPLO)
    expect(destino('reservas', 'mi-templo')).toBe('reservas')
  })

  it('app nueva apagada: sin perfil → Mi Templo; al llegar el perfil sin marca → cuestionario (como hoy)', async () => {
    useAuthStore().setAuth('access', { id: 4242, email: 'alumno@example.com', role: 'member' })
    useUserStore().markProfileStale()
    expect(destino('mi-templo', undefined)).toBe(MI_TEMPLO)

    apiMocks.get.mockResolvedValueOnce({
      data: sessionUser({ onboardingCompleted: false }, APAGADA),
    })
    await useUserStore().refreshProfile()
    expect(useUserStore().profileStale).toBe(false)
    expect(destino('reservas', 'mi-templo')).toBe(CUESTIONARIO)
  })

  it('API vieja sin campos nuevos: Mi Templo siempre, con o sin perfil', () => {
    useAuthStore().setAuth('access', { id: 4242, email: 'alumno@example.com', role: 'member' })
    expect(destino('mi-templo', undefined)).toBe(MI_TEMPLO)
    useUserStore().setProfile(sessionUser({ onboardingCompleted: false }) as unknown as UserProfile)
    expect(destino('mi-templo', 'mi-templo')).toBe(MI_TEMPLO)
    expect(destino('reservas', 'mi-templo')).toBe('reservas')
  })
})

describe('Puerta 11 · App vieja (1.9.10 a 1.10.2)', () => {
  // La app vieja no conoce `camino`: su guard es `resolveGuardRedirect` sin los campos nuevos y sigue
  // mandando al cuestionario a quien no tiene la marca. Las rutas de la API para la app vieja las fija C.
  it.each<[string, Caso]>([
    ['app nueva encendida (la API le habló a una app nueva)', 'encendida'],
    ['app nueva apagada', 'apagada'],
    ['API vieja', 'vieja'],
  ])(
    '%s: el guard SIN los campos nuevos manda al cuestionario como siempre',
    async (_name, caso) => {
      await login({ onboardingCompleted: false }, caso)
      const authStore = useAuthStore()
      const userStore = useUserStore()
      const guardViejo = resolveGuardRedirect({
        toName: 'home',
        toPath: '/',
        fromName: 'login',
        isAuthenticated: authStore.isAuthenticated,
        role: userStore.profile?.role,
        onboardingCompleted: userStore.onboardingCompleted,
        isFreemium: false,
        hasActiveBarAttempt: false,
      })
      expect(guardViejo).toEqual({ name: 'onboarding' })
    },
  )
})

describe('Puerta 11b · El cuestionario', () => {
  it('app nueva encendida: quien entró por el camino nuevo nunca llega al cuestionario (guard a)', async () => {
    await login({ onboardingCompleted: false }, 'encendida')
    expect(guardFromStores('onboarding', 'login')).toEqual({ name: 'home' })
    expect(destino('onboarding', 'login')).not.toBe(CUESTIONARIO)
  })

  it('app nueva apagada: el cuestionario sigue como hoy (la ruta exenta se abre)', async () => {
    await login({ onboardingCompleted: false }, 'apagada')
    expect(guardFromStores('onboarding', 'login')).toBe(true)
    expect(destino('onboarding', 'login')).toBe(CUESTIONARIO)
  })

  it('API vieja sin campos nuevos: nunca llega al cuestionario', async () => {
    await login({ onboardingCompleted: false }, 'vieja')
    expect(guardFromStores('onboarding', 'login')).toEqual({ name: 'home' })
    expect(destino('onboarding', 'login')).toBe(MI_TEMPLO)
  })
})

describe('Puerta 12 · Android reinicia la app a mitad del splash', () => {
  it('app nueva encendida: con la marca local, el reinicio va a Mi Templo y no repite el splash', async () => {
    await login({ onboardingCompleted: false }, 'encendida')
    expect(destino('mi-templo', undefined)).toBe(SPLASH)

    writeSplashMark(marcas, useAuthStore().user?.id as number)
    expect(destino('mi-templo', undefined)).toBe(MI_TEMPLO)
  })

  it('app nueva apagada: el reinicio no cambia nada', async () => {
    await login({ onboardingCompleted: true }, 'apagada')
    expect(destino('mi-templo', undefined)).toBe(MI_TEMPLO)
    writeSplashMark(marcas, useAuthStore().user?.id as number)
    expect(destino('mi-templo', undefined)).toBe(MI_TEMPLO)
  })

  it('API vieja sin campos nuevos: el reinicio no cambia nada', async () => {
    await login({ onboardingCompleted: true }, 'vieja')
    expect(destino('mi-templo', undefined)).toBe(MI_TEMPLO)
  })
})

describe('Puerta 13 · Notificación o link con la app cerrada', () => {
  it('app nueva encendida: sin sesión → login; con sesión → el destino, nunca el splash', async () => {
    expect(destino('reservas', undefined)).toBe('login')
    await login({ onboardingCompleted: false }, 'encendida')
    expect(destino('reservas', undefined)).toBe('reservas')
  })

  it('app nueva apagada: sin marca el destino pasa por el cuestionario, como hoy', async () => {
    expect(destino('reservas', undefined)).toBe('login')
    await login({ onboardingCompleted: false }, 'apagada')
    expect(destino('reservas', undefined)).toBe(CUESTIONARIO)
  })

  it('API vieja sin campos nuevos: con sesión → el destino', async () => {
    expect(destino('reservas', undefined)).toBe('login')
    await login({ onboardingCompleted: false }, 'vieja')
    expect(destino('reservas', undefined)).toBe('reservas')
  })
})

describe('Guía que se abre sola', () => {
  const ahora = new Date()
  const base: IntroAutoOpenInput = {
    profile: {
      role: 'member',
      onboardingCompleted: false,
      introStoriesSeenAt: null,
      memberSince: new Date(ahora.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    },
    gate: 'clear',
    alreadyChecked: false,
    routeName: 'mi-templo',
    now: ahora,
    comienzo: 'none',
  }

  it.each<[string, Caso]>([
    ['app nueva encendida', 'encendida'],
    ['app nueva apagada', 'apagada'],
    ['API vieja', 'vieja'],
  ])('%s: sin la marca vieja la Guía nunca se abre sola', async (_name, caso) => {
    await login({ onboardingCompleted: false }, caso)
    expect(useUserStore().onboardingCompleted).toBe(false)
    expect(decideIntroAutoOpen(base)).not.toBe('open')
  })
})

// ---------------------------------------------------------------------------
// Casos con nombre propio (T-12)
// ---------------------------------------------------------------------------

describe('F1 · el guard falla abierto', () => {
  it('F1: perfil null tras arranque optimista → Mi Templo', () => {
    useAuthStore().setAuth('access', { id: 4242, email: 'alumno@example.com', role: 'member' })
    expect(useUserStore().profile).toBeNull()
    expect(destino('mi-templo', undefined)).toBe(MI_TEMPLO)
    expect(destino('home', undefined)).toBe(MI_TEMPLO)
  })

  it('F1: perfil sin camino → Mi Templo', () => {
    perfilAlReabrir('vieja')
    expect(useUserStore().profile?.camino).toBeUndefined()
    expect(destino('mi-templo', undefined)).toBe(MI_TEMPLO)
  })

  it('F1: camino con forma rara en el perfil → Mi Templo (nunca cuestionario ni splash)', () => {
    useAuthStore().setAuth('access', { id: 4242, email: 'alumno@example.com', role: 'member' })
    useUserStore().setProfile({
      ...(sessionUser({ onboardingCompleted: false }) as unknown as UserProfile),
      camino: { mode: 'x' } as unknown as UserProfile['camino'],
    })
    expect(destino('mi-templo', undefined)).toBe(MI_TEMPLO)
  })
})

describe('F2 · /auth/me falló o llegó tarde', () => {
  it('F2: /auth/me falló (perfil stale) → ni splash ni cuestionario, aunque el perfil viejo traiga camino', () => {
    useAuthStore().setAuth('access', { id: 4242, email: 'alumno@example.com', role: 'member' })
    useUserStore().setProfile(
      sessionUser({ onboardingCompleted: false }, ENCENDIDA_NUEVO) as unknown as UserProfile,
    )
    useUserStore().markProfileStale()
    expect(destino('mi-templo', undefined)).toBe(MI_TEMPLO)

    // Con un perfil viejo que decía `viejo` y sin marca, el estado stale TAMPOCO manda al cuestionario.
    useUserStore().setProfile(
      sessionUser({ onboardingCompleted: false }, APAGADA) as unknown as UserProfile,
    )
    useUserStore().markProfileStale()
    expect(destino('mi-templo', undefined)).toBe(MI_TEMPLO)
  })

  it('F2: el perfil llega tarde, ya adentro de la sesión → el splash no salta; queda para la próxima', () => {
    perfilAlReabrir('encendida')
    expect(destino('mi-templo', 'reservas')).toBe(MI_TEMPLO)
    expect(destino('mi-templo', undefined)).toBe(SPLASH)
  })
})

describe('F10 · la pantalla del camino no existe o no carga', () => {
  it('F10: sin la ruta camino-splash → Mi Templo', async () => {
    router.splashExiste = false
    await login({ onboardingCompleted: false }, 'encendida')
    expect(destino('home', 'login')).toBe(MI_TEMPLO)
    expect(destino('onboarding', 'login')).toBe(MI_TEMPLO)
  })

  it('F10: un deep link con el splash pendiente va al destino, no al splash', () => {
    perfilAlReabrir('encendida')
    expect(destino('reservas', undefined)).toBe('reservas')
    expect(destino('volver', undefined)).toBe('volver')
    expect(destino('guia', undefined)).toBe('guia')
  })

  it('F10: splash una sola vez: con la marca local → Mi Templo', () => {
    perfilAlReabrir('encendida')
    expect(destino('mi-templo', undefined)).toBe(SPLASH)
    writeSplashMark(marcas, 4242)
    expect(destino('mi-templo', undefined)).toBe(MI_TEMPLO)
    expect(destino('home', 'login')).toBe(MI_TEMPLO)
  })

  it('la marca local es por alumno: otro alumno en el mismo teléfono sí ve el splash', () => {
    writeSplashMark(marcas, 9999)
    perfilAlReabrir('encendida')
    expect(destino('mi-templo', undefined)).toBe(SPLASH)
  })
})

describe('REQ-08 · quien entró por el camino nuevo nunca ve el cuestionario', () => {
  it('REQ-08: modo nuevo navegando a onboarding → home', () => {
    perfilAlReabrir('encendida')
    expect(guardFromStores('onboarding', 'login')).toEqual({ name: 'home' })
    expect(guardFromStores('onboarding', undefined)).toEqual({ name: 'home' })
  })

  it('REQ-08: apagado y ya entró (mode nuevo, on false) → Mi Templo sin splash', () => {
    useAuthStore().setAuth('access', { id: 4242, email: 'alumno@example.com', role: 'member' })
    useUserStore().setProfile(
      sessionUser(
        { onboardingCompleted: false },
        { mode: 'nuevo', splashPending: true, on: false },
      ) as unknown as UserProfile,
    )
    expect(destino('mi-templo', undefined)).toBe(MI_TEMPLO)
    expect(destino('home', 'login')).toBe(MI_TEMPLO)
    expect(destino('onboarding', 'login')).toBe(MI_TEMPLO)
  })

  it('REQ-08: encendido, mode nuevo y ya vio el splash (splashPending falso) → Mi Templo', () => {
    useAuthStore().setAuth('access', { id: 4242, email: 'alumno@example.com', role: 'member' })
    useUserStore().setProfile(
      sessionUser(
        { onboardingCompleted: false },
        { mode: 'nuevo', splashPending: false, on: true },
      ) as unknown as UserProfile,
    )
    expect(destino('mi-templo', undefined)).toBe(MI_TEMPLO)
  })
})

// ---------------------------------------------------------------------------
// Propiedad general: ninguna combinación deja afuera de Mi Templo ni entra en bucle
// ---------------------------------------------------------------------------

describe('Ninguna combinación de estado y navegación entra en bucle ni deja al alumno sin pantalla', () => {
  const destinos = [
    'home',
    'mi-templo',
    'onboarding',
    'reservas',
    'camino-splash',
    'activar-invitacion',
    'login',
    'register',
  ]
  const desdes = [undefined, 'login', 'register', 'onboarding', 'activar-invitacion', 'mi-templo']
  const casos: Array<Record<string, unknown> | undefined | 'rota'> = [
    ENCENDIDA_NUEVO,
    APAGADA,
    ENCENDIDA_CON_MARCA_VIEJA,
    { mode: 'nuevo', splashPending: false, on: true },
    { mode: 'nuevo', splashPending: true, on: false },
    undefined,
    'rota',
  ]

  it('con sesión de alumno: nunca BUCLE, y con modo nuevo o desconocido nunca el cuestionario', () => {
    const visto = new Set<string>()
    for (const camino of casos) {
      for (const stale of [false, true]) {
        for (const marca of [false, true]) {
          for (const existeSplash of [true, false]) {
            for (const localShown of [false, true]) {
              setActivePinia(createPinia())
              marcas.map.clear()
              router.splashExiste = existeSplash
              useAuthStore().setAuth('access', {
                id: 4242,
                email: 'alumno@example.com',
                role: 'member',
              })
              const perfil = sessionUser({ onboardingCompleted: marca }) as unknown as UserProfile
              useUserStore().setProfile(
                camino === 'rota'
                  ? { ...perfil, camino: { mode: 'x' } as unknown as UserProfile['camino'] }
                  : camino
                    ? { ...perfil, camino: camino as unknown as UserProfile['camino'] }
                    : perfil,
              )
              if (stale) useUserStore().markProfileStale()
              if (localShown) writeSplashMark(marcas, 4242)

              const modoViejo =
                !stale &&
                camino !== 'rota' &&
                camino !== undefined &&
                (camino as { mode?: string }).mode === 'viejo'

              for (const a of destinos) {
                for (const de of desdes) {
                  const final = destino(a, de)
                  const clave = `${a}|${de}|${JSON.stringify(camino)}|${stale}|${marca}`
                  expect(final, clave).not.toBe('BUCLE')
                  // Ir a mano a la pantalla del splash no lo bloquea el guard; la ruta existe o no en el router.
                  if ((!existeSplash || localShown) && a !== 'camino-splash') {
                    expect(final, clave).not.toBe(SPLASH)
                  }
                  // Con modo nuevo o desconocido, un alumno con sesión nunca termina en el cuestionario.
                  if (!modoViejo) expect(final, clave).not.toBe(CUESTIONARIO)
                  // Con sesión nunca queda en login ni registro.
                  expect(final, clave).not.toBe('login')
                  expect(final, clave).not.toBe('register')
                  visto.add(final)
                }
              }
            }
          }
        }
      }
    }
    // Sanidad del barrido: se llegó a las tres pantallas posibles.
    expect([...visto].sort()).toEqual(
      ['activar-invitacion', 'camino-splash', 'mi-templo', 'onboarding', 'reservas'].sort(),
    )
  })

  it('un alumno SIN sesión siempre termina en login, sea cual sea el camino', () => {
    for (const a of destinos.filter((n) => n !== 'login' && n !== 'register')) {
      for (const de of desdes) {
        expect(destino(a, de), `${a}|${de}`).toBe('login')
      }
    }
  })
})

// ---------------------------------------------------------------------------
// El guard puro con los campos nuevos (sin pasar por los stores)
// ---------------------------------------------------------------------------

describe('resolveGuardRedirect con caminoMode y caminoSplash', () => {
  const BASE: GuardInput = {
    toName: 'mi-templo',
    toPath: '/mi-templo',
    fromName: 'login',
    isAuthenticated: true,
    role: 'member',
    onboardingCompleted: false,
    isFreemium: false,
    hasActiveBarAttempt: false,
  }

  it('sin los campos nuevos el resultado es el de hoy (member sin marca → cuestionario)', () => {
    expect(resolveGuardRedirect(BASE)).toEqual({ name: 'onboarding' })
  })

  it.each([
    ['viejo', { name: 'onboarding' }],
    ['nuevo', true],
    ['desconocido', true],
  ] as const)('REQ-01: member sin marca con caminoMode %s', (caminoMode, esperado) => {
    expect(resolveGuardRedirect({ ...BASE, caminoMode })).toEqual(esperado)
  })

  it('REQ-08: la ruta onboarding con modo nuevo o desconocido → home; con viejo o sin campo → pasa', () => {
    const onboarding = { ...BASE, toName: 'onboarding', toPath: '/onboarding' }
    expect(resolveGuardRedirect({ ...onboarding, caminoMode: 'nuevo' })).toEqual({ name: 'home' })
    expect(resolveGuardRedirect({ ...onboarding, caminoMode: 'desconocido' })).toEqual({
      name: 'home',
    })
    expect(resolveGuardRedirect({ ...onboarding, caminoMode: 'viejo' })).toBe(true)
    expect(resolveGuardRedirect(onboarding)).toBe(true)
  })

  it('REQ-08: sin sesión la ruta onboarding sigue yendo a login (la regla nueva es solo con sesión)', () => {
    expect(
      resolveGuardRedirect({
        ...BASE,
        isAuthenticated: false,
        toName: 'onboarding',
        toPath: '/onboarding',
        caminoMode: 'nuevo',
      }),
    ).toEqual({ name: 'login' })
  })

  it('caminoSplash true hacia Mi Templo o home → splash; hacia cualquier otra ruta → sigue de largo', () => {
    const nuevo = { ...BASE, caminoMode: 'nuevo' as const, caminoSplash: true }
    expect(resolveGuardRedirect(nuevo)).toEqual({ name: 'camino-splash' })
    expect(resolveGuardRedirect({ ...nuevo, toName: 'home', toPath: '/' })).toEqual({
      name: 'camino-splash',
    })
    expect(resolveGuardRedirect({ ...nuevo, toName: 'reservas', toPath: '/reservas' })).toBe(true)
  })

  it('el splash no se redirige a sí mismo (sin bucle) y sin sesión nunca se ofrece', () => {
    const nuevo = { ...BASE, caminoMode: 'nuevo' as const, caminoSplash: true }
    expect(resolveGuardRedirect({ ...nuevo, toName: 'camino-splash', toPath: '/bienvenida' })).toBe(
      true,
    )
    expect(resolveGuardRedirect({ ...nuevo, isAuthenticated: false })).toEqual({ name: 'login' })
  })

  it('caminoSplash falso o ausente → no hay splash', () => {
    expect(resolveGuardRedirect({ ...BASE, caminoMode: 'nuevo', caminoSplash: false })).toBe(true)
    expect(resolveGuardRedirect({ ...BASE, caminoMode: 'nuevo' })).toBe(true)
  })

  it('el intento activo del Desafío va antes que el splash (orden de hoy)', () => {
    expect(
      resolveGuardRedirect({
        ...BASE,
        fromName: undefined,
        hasActiveBarAttempt: true,
        caminoMode: 'nuevo',
        caminoSplash: true,
      }),
    ).toEqual({ name: 'desafio-barra-timer' })
  })

  it('un rol que no es member nunca recibe el cuestionario, con o sin campos', () => {
    expect(resolveGuardRedirect({ ...BASE, role: 'coach', caminoMode: 'viejo' })).toBe(true)
    expect(resolveGuardRedirect({ ...BASE, role: 'coach' })).toBe(true)
  })
})
