import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

vi.mock('src/utils/logger', () => ({
  createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}))

vi.mock('src/boot/axios', () => ({
  api: { get: vi.fn(), post: vi.fn() },
}))

// `useAuthStore` importa el cliente con el alias de Quasar `boot/axios`, que Vitest no resuelve.
vi.mock('boot/axios', () => ({
  api: { get: vi.fn(), post: vi.fn() },
}))

import { useUserStore, type UserProfile } from '../useUserStore'
import { AURA_AMOUNTS_UI } from 'src/constants/aura-amounts'

// Fase 220.1 (D-12, D-13): el getter `profilePhotoAura` junta la regla pura y los datos del perfil.

const PROFILE_BASE = {
  id: 7,
  email: 'socio@test.com',
  firstName: 'Socio',
  lastName: 'Test',
  role: 'member',
  level: 'alfa',
  branchId: 1,
  branchName: 'El Templo Sede',
  auraEarned: 12,
  photo: { url: null, status: 'none', pendingUrl: null, rejectionReason: null },
  profilePhotoAuraAvailable: true,
  communityAllowed: true,
}

function profileWith(overrides: Record<string, unknown> = {}): UserProfile {
  return { ...PROFILE_BASE, ...overrides } as unknown as UserProfile
}

describe('useUserStore · profilePhotoAura (fase 220.1)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('sin foto, con Aura y sin cobrar: el monto de la constante', () => {
    const store = useUserStore()
    store.setProfile(profileWith())

    expect(store.profilePhotoAura).toBe(AURA_AMOUNTS_UI.profilePhoto)
  })

  it('si ya cobró (profilePhotoAuraAvailable false): null', () => {
    const store = useUserStore()
    store.setProfile(profileWith({ profilePhotoAuraAvailable: false }))

    expect(store.profilePhotoAura).toBeNull()
  })

  it('con el módulo de Aura apagado (auraEarned null): null', () => {
    const store = useUserStore()
    store.setProfile(profileWith({ auraEarned: null }))

    expect(store.profilePhotoAura).toBeNull()
  })

  it('con una API vieja que no manda el dato: null', () => {
    const store = useUserStore()
    store.setProfile(profileWith({ profilePhotoAuraAvailable: undefined }))

    expect(store.profilePhotoAura).toBeNull()
  })

  it('un menor de 18 (communityAllowed false): null', () => {
    const store = useUserStore()
    store.setProfile(profileWith({ communityAllowed: false }))

    expect(store.profilePhotoAura).toBeNull()
  })

  it('con una foto en revisión: null', () => {
    const store = useUserStore()
    store.setProfile(
      profileWith({
        photo: {
          url: null,
          status: 'pendiente',
          pendingUrl: 'https://x/p.jpg',
          rejectionReason: null,
        },
      }),
    )

    expect(store.profilePhotoAura).toBeNull()
  })

  it('sin perfil: null', () => {
    const store = useUserStore()

    expect(store.profilePhotoAura).toBeNull()
  })
})
