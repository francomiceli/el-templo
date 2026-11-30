import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

vi.mock('src/utils/logger', () => ({
  createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}))

vi.mock('src/boot/axios', () => ({
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))

// `useAuthStore` importa el cliente con el alias de Quasar `boot/axios`, que Vitest no resuelve.
vi.mock('boot/axios', () => ({
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))

vi.mock('src/utils/app-version', () => ({
  getAppVersion: vi.fn(() => Promise.resolve('1.10.0')),
}))

import { api } from 'src/boot/axios'
import { useAuthStore } from '../useAuthStore'
import { useUserStore, type UserProfile } from '../useUserStore'
import { useCommunityConsentStore } from '../useCommunityConsentStore'

const BASE_PROFILE = {
  id: 7,
  email: 'socio@test.com',
  firstName: 'Socio',
  lastName: 'Test',
  role: 'member',
  level: 'alfa',
  branchId: 1,
  branchName: 'El Templo Sede',
}

const PENDING_PROFILE = {
  ...BASE_PROFILE,
  communityConsent: { required: true, answer: null },
} as unknown as UserProfile

const PARTIAL_PROFILE = BASE_PROFILE as unknown as UserProfile

function meCalls(): number {
  return vi.mocked(api.get).mock.calls.filter(([url]) => url === '/auth/me').length
}

function login(profile: UserProfile) {
  const auth = useAuthStore()
  auth.token = 'token'
  auth.user = { id: 7, email: 'socio@test.com', role: 'member' }
  useUserStore().setProfile(profile)
}

describe('useCommunityConsentStore (D-01, D-20, D-30, DP-25)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(api.get).mockReset()
    vi.mocked(api.post).mockReset()
    vi.mocked(api.get).mockResolvedValue({ data: PENDING_PROFILE })
  })

  it('sin perfil confirmado el gate es unknown; después de ensureChecked es pending', async () => {
    login(PENDING_PROFILE)
    const store = useCommunityConsentStore()

    expect(store.gate).toBe('unknown')
    await store.ensureChecked()

    expect(store.checked).toBe(true)
    expect(store.gate).toBe('pending')
    // El perfil ya traía communityConsent: no hace falta pedirlo de nuevo
    expect(meCalls()).toBe(0)
  })

  it('un perfil parcial del login se vuelve a pedir UNA vez antes de marcar checked', async () => {
    login(PARTIAL_PROFILE)
    const store = useCommunityConsentStore()

    await Promise.all([store.ensureChecked(), store.ensureChecked()])
    await store.ensureChecked()

    expect(meCalls()).toBe(1)
    expect(store.gate).toBe('pending')
  })

  it('si el perfil no se puede pedir, checked igual queda y el gate es clear (no encierra)', async () => {
    login(PARTIAL_PROFILE)
    vi.mocked(api.get).mockRejectedValue(new Error('red caída'))
    const store = useCommunityConsentStore()

    await store.ensureChecked()

    expect(store.checked).toBe(true)
    expect(store.gate).toBe('clear')
  })

  it('answer("acepto") bien: manda versión del texto y de la app, actualiza el perfil y queda handled', async () => {
    login(PENDING_PROFILE)
    vi.mocked(api.post).mockResolvedValue({
      data: {
        visible: true,
        noticeSeen: true,
        general: true,
        attendees: true,
        olimpo: true,
        olimpoAllowed: true,
        allowed: true,
        consent: { required: false, answer: 'acepto' },
      },
    })
    const store = useCommunityConsentStore()
    await store.ensureChecked()

    const result = await store.answer('acepto')

    expect(result).toBe('ok')
    expect(api.post).toHaveBeenCalledWith('/members/scheduling/attendees/consent', {
      answer: 'acepto',
      textVersion: 'v1',
      appVersion: '1.10.0',
    })
    const profile = useUserStore().profile
    expect(profile?.communityConsent).toEqual({ required: false, answer: 'acepto' })
    expect(profile?.communityAllowed).toBe(true)
    expect(profile?.communityGeneral).toBe(true)
    expect(store.failedAttempts).toBe(0)
    expect(store.saving).toBe(false)
    expect(store.gate).toBe('handled')
  })

  it('answer que falla sin respuesta: offline, suma una falla y el gate sigue pending', async () => {
    login(PENDING_PROFILE)
    vi.mocked(api.post).mockRejectedValue({ isAxiosError: true, message: 'Network Error' })
    const store = useCommunityConsentStore()
    await store.ensureChecked()

    const result = await store.answer('no_acepto')

    expect(result).toBe('offline')
    expect(store.failedAttempts).toBe(1)
    expect(store.saving).toBe(false)
    expect(store.gate).toBe('pending')
    expect(store.canSkip).toBe(false)
  })

  it('un error del servidor devuelve server y a la segunda falla aparece la salida (D-30)', async () => {
    login(PENDING_PROFILE)
    vi.mocked(api.post).mockRejectedValue({ isAxiosError: true, response: { status: 500 } })
    const store = useCommunityConsentStore()
    await store.ensureChecked()

    expect(await store.answer('acepto')).toBe('server')
    expect(store.canSkip).toBe(false)
    expect(await store.answer('acepto')).toBe('server')
    expect(store.failedAttempts).toBe(2)
    expect(store.canSkip).toBe(true)
  })

  it('un segundo answer mientras hay un guardado en curso devuelve busy sin llamar a la API', async () => {
    login(PENDING_PROFILE)
    let release: (value: unknown) => void = () => {}
    vi.mocked(api.post).mockReturnValue(
      new Promise((resolve) => {
        release = resolve
      }),
    )
    const store = useCommunityConsentStore()
    await store.ensureChecked()

    const first = store.answer('acepto')
    await Promise.resolve()
    await Promise.resolve()
    expect(store.saving).toBe(true)

    expect(await store.answer('no_acepto')).toBe('busy')
    expect(api.post).toHaveBeenCalledTimes(1)

    release({
      data: {
        visible: false,
        noticeSeen: true,
        general: true,
        attendees: true,
        olimpo: true,
        olimpoAllowed: true,
        allowed: true,
        consent: { required: false, answer: 'acepto' },
      },
    })
    expect(await first).toBe('ok')
  })

  it('skip(): gate handled sin llamar a la API', async () => {
    login(PENDING_PROFILE)
    const store = useCommunityConsentStore()
    await store.ensureChecked()

    store.skip()

    expect(store.gate).toBe('handled')
    expect(api.post).not.toHaveBeenCalled()
  })

  it('reset(): todo vuelve al estado inicial', async () => {
    login(PENDING_PROFILE)
    vi.mocked(api.post).mockRejectedValue({ isAxiosError: true })
    const store = useCommunityConsentStore()
    await store.ensureChecked()
    await store.answer('acepto')
    store.skip()

    store.reset()

    expect(store.checked).toBe(false)
    expect(store.handledThisOpening).toBe(false)
    expect(store.failedAttempts).toBe(0)
    expect(store.saving).toBe(false)
    expect(store.gate).toBe('unknown')
  })

  it('el staff y quien no tiene sesión nunca ven el pop-up', async () => {
    const store = useCommunityConsentStore()
    expect(store.gate).toBe('clear')

    const auth = useAuthStore()
    auth.token = 'token'
    auth.user = { id: 1, email: 'staff@test.com', role: 'admin' }
    useUserStore().setProfile({
      ...PENDING_PROFILE,
      role: 'admin',
    } as UserProfile)
    await store.ensureChecked()

    expect(store.gate).toBe('clear')
  })
})
