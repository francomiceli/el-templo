import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { AxiosError } from 'axios'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/**
 * Tests de CARACTERIZACIÓN de las puertas de entrada del alumno a la app (lado app).
 *
 * Fijan cómo funciona HOY cada puerta, ANTES de que la fase 228 cambie el primer login. La marca es
 * `onboardingCompleted` del perfil (la API la deriva de `member_profiles.onboarding_completed_at`).
 * Lo que ya está cubierto por otros tests NO se duplica: la tabla de abajo dice dónde vive cada caso
 * y este archivo agrega solo lo que faltaba. Los comentarios `HOY:` marcan comportamientos que
 * sorprenden y se fijan tal cual.
 *
 * Qué cubre este archivo (A a F) y qué cubren otros:
 *
 * | Caso                                                         | Dónde está                                                          |
 * | ------------------------------------------------------------ | ------------------------------------------------------------------- |
 * | guard: sin sesión → login                                    | test/router-guard.test.ts "no autenticado + ruta protegida ⇒ login" |
 * | guard: con sesión en ruta pública → home                     | test/router-guard.test.ts "autenticado + login ⇒ home" / forgot-password |
 * | guard: member sin marca → onboarding                         | test/router-guard.test.ts "autenticado + member + onboarding incompleto ⇒ onboarding" |
 * | guard: bypass freemium del magic link                        | test/router-guard.test.ts "... + freemium (D-21) ⇒ true"            |
 * | guard: bypass NO vale para un socio común                    | test/router-guard.test.ts "el bypass de D-21 NO se extiende ..."    |
 * | guard: rol que no es member sin marca → pasa                 | test/router-guard.test.ts "rol distinto de member sin onboarding ⇒ true" |
 * | guard: ya en /onboarding no hay loop                         | test/router-guard.test.ts "ya en la propia ruta onboarding ⇒ true"  |
 * | guard: magic-link / invitacion exentas de auth               | test/router-guard.test.ts bloques "magic-link" e "invitaciones"     |
 * | guard: activar-invitacion exenta del cuestionario            | test/router-guard.test.ts "... activar-invitacion ⇒ true"          |
 * | guard: Desafío de la Barra (solo navegación inicial)         | test/router-guard.test.ts bloque "crash-recovery desafio-barra-timer" |
 * | arranque en frío: sin token / refresh rechazado / red / 401  | src/boot/__tests__/auth.test.ts                                     |
 * | interceptor 401: refresh rechazado → /login, red no desloguea| src/boot/__tests__/axios-refresh-lock.test.ts                       |
 * | intro-auto-open con onboardingCompleted false → skip         | src/modules/guia/__tests__/intro-auto-open.test.ts "onboarding sin completar" |
 * | Android reinicia la app (pieza, fuente, TTL 10 min, sin sesión) | src/modules/share/__tests__/share-resume.test.ts y src/boot/__tests__/share-resume.test.ts |
 * | deep link: resolución y token                                | test/deep-links.test.ts                                             |
 * | magic link: canje, bypass D-21, 401, red                     | test/useMagicLink.test.ts                                           |
 *
 * Lo NUEVO está acá (A a F), en test/puertas-de-entrada-arranque.test.ts (arranque en frío e
 * interceptor) y en test/puertas-de-entrada-deep-link.test.ts (deep link nativo).
 */

// --- Mocks instalados ANTES de importar el módulo bajo prueba (mismo andamiaje que
// --- test/useMagicLink.test.ts y test/user-store-especial-pass.test.ts) ----------------------

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => false },
}))
vi.mock('@capacitor/preferences', () => ({
  Preferences: { get: vi.fn(), set: vi.fn(), remove: vi.fn() },
}))

// `api` compartido entre los DOS especificadores: `useAuthStore` importa `boot/axios` (sin el
// prefijo `src`) y el resto `src/boot/axios`; solo `src` está aliaseado en vitest.config.ts.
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

// Quasar: solo `Notify` (lo usa `useOnboardingApi`); el resto se conserva.
const { notifyCreate } = vi.hoisted(() => ({ notifyCreate: vi.fn() }))
vi.mock('quasar', async (importOriginal) => {
  const actual = await importOriginal<typeof import('quasar')>()
  return { ...actual, Notify: { create: notifyCreate } }
})

import { resolveGuardRedirect, type GuardInput } from 'src/router/guards'
import { useAuthStore } from 'src/stores/useAuthStore'
import { useUserStore, type UserProfile } from 'src/stores/useUserStore'
import {
  useMagicLink,
  isMagicLinkOnboardingBypass,
  __resetMagicLinkBypass,
} from 'src/composables/useMagicLink'
import { useOnboardingApi } from 'src/modules/onboarding/composables/useOnboardingApi'
import { decideIntroAutoOpen, type IntroAutoOpenInput } from 'src/modules/guia/intro-auto-open'
import type { OnboardingAnswersV2 } from 'src/modules/onboarding/types'

function readSource(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
}

function stripCodeComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
}

beforeEach(() => {
  setActivePinia(createPinia())
  apiMocks.get.mockReset()
  apiMocks.post.mockReset()
  setTokensMock.mockClear()
  clearTokensMock.mockClear()
  notifyCreate.mockReset()
  __resetMagicLinkBypass()
})

// ===========================================================================
// A. El guard con el estado REAL que deja cada puerta
// ===========================================================================

/**
 * Arma el `GuardInput` EXACTAMENTE como lo hace el adaptador de `src/router/index.ts`
 * (`beforeEach`): rol y marca salen del store de usuario, `isFreemium` del bypass del magic link.
 */
function guardInputFromStores(
  toName: string,
  overrides: Partial<GuardInput> = {},
): GuardInput {
  const authStore = useAuthStore()
  const userStore = useUserStore()
  return {
    toName,
    toPath: toName === 'home' ? '/' : `/${toName}`,
    fromName: 'login',
    isAuthenticated: authStore.isAuthenticated,
    role: userStore.profile?.role,
    onboardingCompleted: userStore.onboardingCompleted,
    isFreemium: isMagicLinkOnboardingBypass(authStore.user?.id),
    hasActiveBarAttempt: false,
    ...overrides,
  }
}

/** Lo que devuelve la API de login/registro/canje: nunca trae `segment`, `barChallenge*`, etc. */
function sessionUser(overrides: Record<string, unknown> = {}) {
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
  }
}

describe('A. El guard con el estado que deja cada puerta', () => {
  it('registro propio: la respuesta NO trae onboardingCompleted → el perfil lo lee como false → home manda al cuestionario', async () => {
    // HOY: POST /auth/register no devuelve `onboardingCompleted` (el login y el canje sí).
    apiMocks.post.mockResolvedValueOnce({
      data: {
        accessToken: 'access-1',
        refreshToken: 'refresh-1',
        user: sessionUser(),
        promoApplied: false,
        partnerBenefit: null,
      },
    })

    const auth = useAuthStore()
    const result = await auth.register({
      email: 'alumno@example.com',
      password: 'password123',
      firstName: 'Ale',
      lastName: 'Nuevo',
      gender: 'male',
    })

    expect(result).toEqual({ promoApplied: false, partnerBenefit: null, invitationCode: null })
    const user = useUserStore()
    expect(user.profile?.role).toBe('member')
    expect(user.profile?.onboardingCompleted).toBeUndefined()
    expect(user.onboardingCompleted).toBe(false)
    expect(resolveGuardRedirect(guardInputFromStores('home'))).toEqual({ name: 'onboarding' })
  })

  it('login con la marca en false → home manda al cuestionario; con la marca en true → pasa', async () => {
    apiMocks.post.mockResolvedValueOnce({
      data: {
        accessToken: 'a',
        refreshToken: 'r',
        user: sessionUser({ onboardingCompleted: false }),
      },
    })
    await useAuthStore().login('alumno@example.com', 'password123')
    expect(resolveGuardRedirect(guardInputFromStores('home'))).toEqual({ name: 'onboarding' })

    useUserStore().clearProfile()
    apiMocks.post.mockResolvedValueOnce({
      data: {
        accessToken: 'a',
        refreshToken: 'r',
        user: sessionUser({ onboardingCompleted: true }),
      },
    })
    await useAuthStore().login('alumno@example.com', 'password123')
    expect(resolveGuardRedirect(guardInputFromStores('home'))).toBe(true)
  })

  it('login de staff sin marca (coach): el cuestionario es solo de members → pasa', async () => {
    apiMocks.post.mockResolvedValueOnce({
      data: {
        accessToken: 'a',
        refreshToken: 'r',
        user: sessionUser({ role: 'coach', onboardingCompleted: false }),
      },
    })
    await useAuthStore().login('coach@example.com', 'password123')
    expect(resolveGuardRedirect(guardInputFromStores('home'))).toBe(true)
  })

  it('alta por el admin / sesión de prueba / Wellhub: entran por el login normal con onboardingCompleted false → cuestionario', async () => {
    // Las tres puertas terminan en POST /auth/login con la marca en false (ver el lado API en
    // el-templo-api/test/entrada/puertas-de-entrada.test.ts).
    apiMocks.post.mockResolvedValueOnce({
      data: {
        accessToken: 'a',
        refreshToken: 'r',
        user: sessionUser({ onboardingCompleted: false }),
      },
    })
    await useAuthStore().login('visitante@example.com', 'eltemplo2026')
    expect(resolveGuardRedirect(guardInputFromStores('home'))).toEqual({ name: 'onboarding' })
    expect(resolveGuardRedirect(guardInputFromStores('reservas'))).toEqual({ name: 'onboarding' })
  })

  it('magic link: el canje deja la marca en false pero el bypass freemium deja pasar a ESE usuario', async () => {
    apiMocks.post.mockResolvedValueOnce({
      data: {
        accessToken: 'a',
        refreshToken: 'r',
        user: sessionUser({ onboardingCompleted: false }),
        destination: 'reservas-prueba',
      },
    })
    const outcome = await useMagicLink().exchange('token-de-prueba')

    expect(outcome).toEqual({ ok: true, destination: 'reservas-prueba' })
    expect(useUserStore().onboardingCompleted).toBe(false)
    expect(guardInputFromStores('reservas').isFreemium).toBe(true)
    expect(resolveGuardRedirect(guardInputFromStores('reservas'))).toBe(true)

    // HOY: el bypass es de SESIÓN y ata al userId: otro alumno que entre después no lo hereda.
    useAuthStore().setAuth('otro', { id: 9999, email: 'otro@example.com', role: 'member' })
    useUserStore().setProfile({
      ...(useUserStore().profile as UserProfile),
      id: 9999,
      onboardingCompleted: false,
    })
    expect(resolveGuardRedirect(guardInputFromStores('reservas'))).toEqual({ name: 'onboarding' })
  })

  it('arranque optimista (perfil null, rol undefined): NO manda al cuestionario', () => {
    // El boot optimista (red caída) deja sesión con claims del token pero SIN perfil.
    useAuthStore().setAuth('access', { id: 4242, email: 'alumno@example.com', role: 'member' })
    const user = useUserStore()
    expect(user.profile).toBeNull()
    expect(user.onboardingCompleted).toBe(false)

    const input = guardInputFromStores('home')
    expect(input.isAuthenticated).toBe(true)
    expect(input.role).toBeUndefined()
    expect(resolveGuardRedirect(input)).toBe(true)
  })

  it('una vez cargado el perfil real tras el arranque optimista, un member sin marca SÍ va al cuestionario', () => {
    useAuthStore().setAuth('access', { id: 4242, email: 'alumno@example.com', role: 'member' })
    useUserStore().setProfile({
      ...(sessionUser({ onboardingCompleted: false }) as unknown as UserProfile),
    })
    expect(resolveGuardRedirect(guardInputFromStores('home'))).toEqual({ name: 'onboarding' })
  })

  // Casos puros que no estaban en test/router-guard.test.ts.
  const BASE: GuardInput = {
    toName: 'home',
    toPath: '/',
    fromName: undefined,
    isAuthenticated: true,
    role: 'member',
    onboardingCompleted: true,
    isFreemium: false,
    hasActiveBarAttempt: false,
  }

  it.each<{ caso: string; input: Partial<GuardInput>; esperado: ReturnType<typeof resolveGuardRedirect> }>([
    { caso: 'member con la marca va a home', input: {}, esperado: true },
    {
      caso: 'member con la marca puede volver a abrir /onboarding (no lo expulsa)',
      input: { toName: 'onboarding', toPath: '/onboarding' },
      esperado: true,
    },
    {
      caso: 'rol undefined (perfil sin cargar) sin marca → pasa',
      input: { role: undefined, onboardingCompleted: false },
      esperado: true,
    },
    {
      caso: 'member sin marca + intento activo del Desafío en navegación inicial → el cuestionario va PRIMERO',
      input: { onboardingCompleted: false, hasActiveBarAttempt: true },
      esperado: { name: 'onboarding' },
    },
    {
      caso: 'sin sesión + intento activo del Desafío → login (no el timer)',
      input: { isAuthenticated: false, role: undefined, hasActiveBarAttempt: true },
      esperado: { name: 'login' },
    },
    {
      caso: 'member sin marca en activar-invitacion → pasa (exenta)',
      input: { toName: 'activar-invitacion', toPath: '/activar-invitacion', onboardingCompleted: false },
      esperado: true,
    },
    {
      caso: 'member sin marca en cualquier otra ruta → onboarding',
      input: { toName: 'reservas', toPath: '/reservas', onboardingCompleted: false },
      esperado: { name: 'onboarding' },
    },
    {
      caso: 'con sesión en register → home',
      input: { toName: 'register', toPath: '/register' },
      esperado: { name: 'home' },
    },
    {
      caso: 'el Desafío solo intercepta la navegación inicial hacia home',
      input: { hasActiveBarAttempt: true },
      esperado: { name: 'desafio-barra-timer' },
    },
  ])('$caso', ({ input, esperado }) => {
    expect(resolveGuardRedirect({ ...BASE, ...input })).toEqual(esperado)
  })
})

// ===========================================================================
// B. useUserStore: la marca ausente se lee como false; markOnboardingComplete es local
// ===========================================================================

describe('B. useUserStore y la marca', () => {
  function profileWithout(flag: boolean | undefined): UserProfile {
    const base = sessionUser() as unknown as UserProfile
    if (flag === undefined) return base
    return { ...base, onboardingCompleted: flag }
  }

  it('sin perfil: onboardingCompleted es false', () => {
    expect(useUserStore().onboardingCompleted).toBe(false)
  })

  it('perfil sin la clave onboardingCompleted (API vieja / registro): se lee como false', () => {
    const user = useUserStore()
    user.setProfile(profileWithout(undefined))
    expect(user.onboardingCompleted).toBe(false)
  })

  it('perfil con true / con false: se respeta', () => {
    const user = useUserStore()
    user.setProfile(profileWithout(true))
    expect(user.onboardingCompleted).toBe(true)
    user.setProfile(profileWithout(false))
    expect(user.onboardingCompleted).toBe(false)
  })

  it('markOnboardingComplete() solo cambia el perfil en memoria: no llama a la API', () => {
    const user = useUserStore()
    user.setProfile(profileWithout(false))

    user.markOnboardingComplete()

    expect(user.onboardingCompleted).toBe(true)
    expect(apiMocks.post).not.toHaveBeenCalled()
    expect(apiMocks.get).not.toHaveBeenCalled()
  })

  it('markOnboardingComplete() sin perfil no hace nada (no inventa uno)', () => {
    const user = useUserStore()
    user.markOnboardingComplete()
    expect(user.profile).toBeNull()
    expect(user.onboardingCompleted).toBe(false)
  })

  it('HOY: como la marca es local, un GET /auth/me posterior con false la pisa (la verdad es la API)', () => {
    const user = useUserStore()
    user.setProfile(profileWithout(false))
    user.markOnboardingComplete()
    expect(user.onboardingCompleted).toBe(true)

    user.setProfile(profileWithout(false))
    expect(user.onboardingCompleted).toBe(false)
  })
})

// ===========================================================================
// C. Destino tras el login y el registro (test de "source": no hay jsdom)
// ===========================================================================

describe('C. Destino tras el login (LoginPage.vue) y el registro (RegisterPage.vue)', () => {
  const LOGIN = stripCodeComments(readSource('../src/pages/LoginPage.vue'))
  const REGISTER = stripCodeComments(readSource('../src/pages/RegisterPage.vue'))

  /** El cuerpo de `async function onSubmit()` hasta la llave de cierre en columna 0. */
  function onSubmitBody(source: string): string {
    const start = source.indexOf('async function onSubmit')
    expect(start, 'define async function onSubmit').toBeGreaterThan(-1)
    const end = source.indexOf('\n}', start)
    expect(end).toBeGreaterThan(start)
    return source.slice(start, end + 2)
  }

  it('LoginPage: las ramas van en este orden: invitación pendiente → onboarding → home', () => {
    const body = onSubmitBody(LOGIN)
    const invitacion = body.indexOf("router.push({ name: 'activar-invitacion' })")
    const onboarding = body.indexOf("router.push({ name: 'onboarding' })")
    const home = body.indexOf("router.push('/')")

    expect(invitacion).toBeGreaterThan(-1)
    expect(onboarding).toBeGreaterThan(invitacion)
    expect(home).toBeGreaterThan(onboarding)
    // Es un if / else if / else encadenado: una sola salida por login.
    expect(body).toMatch(/if \(userStore\.profile\?\.role === 'member' && pendingInvitation\.read\(\)\)/)
    expect(body).toMatch(/\} else if \(needsOnboarding\) \{/)
  })

  it("LoginPage: needsOnboarding = rol member Y marca en false; la invitación solo cuenta para members", () => {
    const body = onSubmitBody(LOGIN)
    expect(body).toContain(
      "const needsOnboarding = userStore.profile?.role === 'member' && !userStore.onboardingCompleted",
    )
    expect(body).toContain("userStore.profile?.role === 'member' && pendingInvitation.read()")
  })

  it('LoginPage: tras un login OK recuerda el email y NO consume ningún destino pendiente (pendingRoute)', () => {
    const body = onSubmitBody(LOGIN)
    expect(body).toContain('setLastLoginEmail(email.value)')
    // HOY: el destino pendiente (push / deep link sin sesión) se consume en Mi Templo, no acá.
    expect(LOGIN).not.toContain('consumePendingRoute')
    expect(LOGIN).not.toContain('pendingRoute')
  })

  it('LoginPage: un error de login no navega a ningún lado (solo avisa)', () => {
    const body = onSubmitBody(LOGIN)
    const catchPart = body.slice(body.indexOf('} catch'))
    expect(catchPart).not.toContain('router.push')
    expect(catchPart).toContain("type: 'negative'")
  })

  it('RegisterPage: con invitación confirmada por el servidor → activar-invitacion; si no → "/" (el guard decide el cuestionario)', () => {
    const body = onSubmitBody(REGISTER)
    const invitacion = body.indexOf("router.push({ name: 'activar-invitacion' })")
    const home = body.indexOf("router.push('/')")
    expect(invitacion).toBeGreaterThan(-1)
    expect(home).toBeGreaterThan(invitacion)
    // HOY: el registro NO empuja al cuestionario a mano; lo hace el guard al llegar a "/".
    expect(body).not.toContain("name: 'onboarding'")
  })
})

// ===========================================================================
// D. El cuestionario: useOnboardingApi y OnboardingPage.vue
// ===========================================================================

describe('D. El cuestionario (src/modules/onboarding)', () => {
  const ANSWERS: OnboardingAnswersV2 = {
    ageRange: '25_34',
    trainingBackground: 'nunca',
    level: null,
    goal: 'habito',
    painPoint: 'tiempo',
    trainingFrequency: '3',
  }

  it('submitOnboardingV2 arma el cuerpo con las 5 respuestas y SIN level cuando no eligió el_templo', async () => {
    apiMocks.post.mockResolvedValueOnce({ data: { profile: {}, auraAwarded: 5 } })
    const { submitOnboardingV2 } = useOnboardingApi()

    const result = await submitOnboardingV2(ANSWERS)

    expect(result).toEqual({ profile: {}, auraAwarded: 5 })
    expect(apiMocks.post).toHaveBeenCalledTimes(1)
    expect(apiMocks.post).toHaveBeenCalledWith('/onboarding/complete', {
      ageRange: '25_34',
      trainingBackground: 'nunca',
      goal: 'habito',
      painPoint: 'tiempo',
      trainingFrequency: '3',
    })
    const body = apiMocks.post.mock.calls[0]?.[1] as Record<string, unknown>
    expect('level' in body).toBe(false)
  })

  it('submitOnboardingV2 suma level solo cuando viene cargado', async () => {
    apiMocks.post.mockResolvedValueOnce({ data: { profile: {}, auraAwarded: 0 } })
    const { submitOnboardingV2 } = useOnboardingApi()

    await submitOnboardingV2({ ...ANSWERS, trainingBackground: 'el_templo', level: 'alfa' })

    expect(apiMocks.post).toHaveBeenCalledWith(
      '/onboarding/complete',
      expect.objectContaining({ trainingBackground: 'el_templo', level: 'alfa' }),
    )
  })

  it('submitOnboardingV2 devuelve null cuando el POST falla (el alumno queda en la pregunta 5) y avisa', async () => {
    const err = new AxiosError('Network Error')
    err.code = 'ERR_NETWORK'
    apiMocks.post.mockRejectedValueOnce(err)
    const { submitOnboardingV2, submitting, submitError } = useOnboardingApi()

    const result = await submitOnboardingV2(ANSWERS)

    expect(result).toBeNull()
    expect(submitting.value).toBe(false)
    expect(submitError.value).toBe('Network Error')
    expect(notifyCreate).toHaveBeenCalledTimes(1)
    expect(notifyCreate).toHaveBeenCalledWith(expect.objectContaining({ type: 'negative' }))
  })

  it('submitOnboardingV2 con un 500 del servidor usa el mensaje del servidor y también devuelve null', async () => {
    const err = new AxiosError('boom')
    err.response = {
      status: 500,
      data: { message: 'Error interno' },
      statusText: '',
      headers: {},
      config: {} as never,
    }
    apiMocks.post.mockRejectedValueOnce(err)
    const { submitOnboardingV2, submitError } = useOnboardingApi()

    expect(await submitOnboardingV2(ANSWERS)).toBeNull()
    expect(submitError.value).toBe('Error interno')
  })

  it('recordAnalytics es silencioso: si falla no rechaza ni avisa', async () => {
    apiMocks.post.mockRejectedValueOnce(new Error('sin red'))
    const { recordAnalytics } = useOnboardingApi()

    await expect(recordAnalytics({ eventType: 'quiz_started' })).resolves.toBeUndefined()
    expect(apiMocks.post).toHaveBeenCalledWith('/onboarding/analytics', { eventType: 'quiz_started' })
    expect(notifyCreate).not.toHaveBeenCalled()
  })

  describe('OnboardingPage.vue (source)', () => {
    const PAGE = stripCodeComments(readSource('../src/modules/onboarding/pages/OnboardingPage.vue'))
    const COMPONENTS = [
      'OnboardingAge',
      'OnboardingBackground',
      'OnboardingOpen',
      'OnboardingProgressDots',
      'OnboardingQuestion',
      'OnboardingRecommendation',
      'OnboardingReflect',
      'OnboardingResult',
    ].map((name) => ({
      name,
      source: stripCodeComments(readSource(`../src/modules/onboarding/components/${name}.vue`)),
    }))

    it('HOY no hay forma de salir del cuestionario: ni cerrar sesión ni saltearlo', () => {
      const everything = [PAGE, ...COMPONENTS.map((c) => c.source)].join('\n')
      // Sanidad: se leyó de verdad el código (un archivo vacío haría pasar los "no existe").
      expect(PAGE).toContain('onAgeSkip')
      for (const c of COMPONENTS) expect(c.source.length, c.name).toBeGreaterThan(200)
      // Ningún cierre de sesión ni acceso al store de auth.
      expect(everything).not.toMatch(/logout|cerrar sesi|useAuthStore/i)
      // Ningún botón de saltear/omitir/cerrar el cuestionario entero.
      expect(everything).not.toMatch(/saltear|salir|cerrar|más tarde|mas tarde|después|despues/i)
    })

    it('la ÚNICA navegación del cuestionario es replace a home al terminar (onEnter)', () => {
      expect(PAGE.match(/router\.(push|replace)\(/g)).toHaveLength(1)
      expect(PAGE).toContain("router.replace({ name: 'home' })")
      for (const c of COMPONENTS) {
        expect(c.source, c.name).not.toMatch(/router\.|useRouter|\$router/)
      }
    })

    it('el único "omitir" es el de la pregunta de edad (OnboardingAge), no el del cuestionario', () => {
      const conOmitir = COMPONENTS.filter((c) => /omitir/i.test(c.source)).map((c) => c.name)
      expect(conOmitir).toEqual(['OnboardingAge'])
      expect(PAGE).toContain('@skip="onAgeSkip"')
      expect(PAGE.match(/@skip=/g)).toHaveLength(1)
    })

    it('el botón de volver solo retrocede entre preguntas (no sale del cuestionario)', () => {
      expect(PAGE).toContain('aria-label="Volver a la pregunta anterior"')
      expect(PAGE).toContain('@click="onBackButtonClick"')
    })

    it('onSubmit: si submitOnboardingV2 devuelve null, retorna ANTES de pasar a la pantalla de resultado', () => {
      const start = PAGE.indexOf('async function onSubmit')
      const end = PAGE.indexOf('\n}', start)
      const body = PAGE.slice(start, end + 2)
      const guardNull = body.indexOf('if (!result) return')
      const avanzar = body.indexOf('step.value = 6')
      expect(guardNull).toBeGreaterThan(-1)
      expect(avanzar).toBeGreaterThan(guardNull)
    })

    it('onEnter marca la marca solo en memoria y después sale a home', () => {
      const start = PAGE.indexOf('async function onEnter')
      const end = PAGE.indexOf('\n}', start)
      const body = PAGE.slice(start, end + 2)
      expect(body.indexOf('userStore.markOnboardingComplete()')).toBeGreaterThan(-1)
      expect(body.indexOf("router.replace({ name: 'home' })")).toBeGreaterThan(
        body.indexOf('userStore.markOnboardingComplete()'),
      )
      expect(body).not.toContain('api.')
    })

    it('la ruta /onboarding exige sesión', () => {
      const routes = readSource('../src/modules/onboarding/routes.ts')
      expect(routes).toContain("path: '/onboarding'")
      expect(routes).toContain("name: 'onboarding'")
      expect(routes).toContain('requiresAuth: true')
    })
  })
})

// ===========================================================================
// E. Lo que salta solo: la apertura automática de "Empezá acá" (intro-auto-open)
// ===========================================================================

describe('E. intro-auto-open con onboardingCompleted false', () => {
  const ahora = new Date()
  const haceDias = (d: number) => new Date(ahora.getTime() - d * 24 * 60 * 60 * 1000).toISOString()

  const base: IntroAutoOpenInput = {
    profile: {
      role: 'member',
      onboardingCompleted: false,
      introStoriesSeenAt: null,
      memberSince: haceDias(2),
    },
    gate: 'clear',
    alreadyChecked: false,
    routeName: 'mi-templo',
    now: ahora,
    comienzo: 'none',
  }

  it.each(['unknown', 'none', 'card'] as const)(
    'sin marca nunca abre la guía solo (comienzo: %s) aunque sea nuevo y no haya visto las historias',
    (comienzo) => {
      expect(decideIntroAutoOpen({ ...base, comienzo })).not.toBe('open')
    },
  )

  it('con marca, con las mismas condiciones, SÍ abre: la marca es lo único que cambia', () => {
    const conMarca: IntroAutoOpenInput = {
      ...base,
      profile: { ...(base.profile as NonNullable<IntroAutoOpenInput['profile']>), onboardingCompleted: true },
    }
    expect(decideIntroAutoOpen(conMarca)).toBe('open')
    expect(decideIntroAutoOpen(base)).toBe('skip')
  })
})

// ===========================================================================
// F. Magic link y bypass: la bandera es de sesión (complementa test/useMagicLink.test.ts)
// ===========================================================================

describe('F. Bypass del cuestionario por magic link', () => {
  it('antes de cualquier canje, nadie tiene el bypass', () => {
    expect(isMagicLinkOnboardingBypass(4242)).toBe(false)
    expect(isMagicLinkOnboardingBypass(undefined)).toBe(false)
  })
})
