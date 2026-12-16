import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { api } from 'boot/axios'
import { useTokenStorage } from 'src/composables/useTokenStorage'
import { useUserStore } from './useUserStore'
import { extractError } from 'src/utils/extract-error'
import type { SignupAttribution } from 'src/utils/attribution'
import { pendingInvitation } from 'src/utils/pending-invitation'
import { readCaminoAuthInfo } from 'src/modules/camino/entry'

export interface AuthUser {
  id: number
  email: string
  role: 'member' | 'coach' | 'admin' | 'superadmin'
}

// Phase 179-04 (D-02/D-03): partner benefit resolved server-side from the
// unified `code` field. null when there was no code, the code didn't resolve
// to a partner, or the exclusivity-of-origin guard (D-12) degraded it in
// silence — the registration itself always succeeds regardless.
export interface PartnerBenefit {
  partnerName: string
  benefitType: 'discount_percent' | 'free_pass'
  benefitValue: number
}

export const useAuthStore = defineStore('auth', () => {
  // State
  const token = ref<string | null>(null)
  const user = ref<AuthUser | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)
  const initialized = ref(false)

  // Token storage composable (Phase 116: dual-key access + refresh).
  const { setTokens, clearTokens } = useTokenStorage()

  // Getters
  const isAuthenticated = computed(() => !!token.value && !!user.value)
  const isCoach = computed(
    () =>
      user.value?.role === 'coach' ||
      user.value?.role === 'admin' ||
      user.value?.role === 'superadmin',
  )
  const isAdmin = computed(() => user.value?.role === 'admin' || user.value?.role === 'superadmin')
  const isSuperadmin = computed(() => user.value?.role === 'superadmin')

  // Actions
  async function login(email: string, password: string) {
    loading.value = true
    error.value = null

    try {
      const response = await api.post('/auth/login', { email, password })
      const { accessToken, refreshToken, user: userData } = response.data

      // Phase 116: persist the new access+refresh pair (D-03 cleanup of the
      // legacy authToken happens inside setTokens). Without this the
      // refreshToken would never be stored and the interceptor would log the
      // user out on the first 401.
      await setTokens(accessToken, refreshToken)
      token.value = accessToken
      user.value = {
        id: userData.id,
        email: userData.email,
        role: userData.role,
      }

      const userStore = useUserStore()
      // Fase 228 (REQ-06): `camino` viene dentro de `user` (API nueva con la capacidad `camino=2`); se
      // acepta también en la raíz. Si falta o tiene una forma rara el perfil queda SIN él (se pisa con
      // `undefined`) = 'desconocido' = Mi Templo, nunca el cuestionario.
      const camino =
        readCaminoAuthInfo(userData?.camino) ?? readCaminoAuthInfo(response.data?.camino)
      userStore.setProfile({ ...userData, camino })
      // Phase 99: rehydrate any previously-persisted level selection for this
      // user BEFORE the caller navigates — ensures the first session fetch
      // carries the right ?level= param.
      await userStore.hydrateSelection()
    } catch (err: unknown) {
      error.value = extractError(err, 'Error de inicio de sesión')
      throw err
    } finally {
      loading.value = false
    }
  }

  async function register(data: {
    email: string
    password: string
    firstName: string
    lastName: string
    dni?: string
    phone?: string
    gender: string
    branchId?: number
    promoCode?: string
    ref?: string
    // Phase 179-15 (D-02/D-03): unified manual code field, sent alongside
    // promoCode/ref for back-compat. Server resolves code ?? ref ?? promoCode.
    code?: string
    // Fase 195-07 (D-18): origen del alta (utm, referrer, plataforma...). La API
    // lo guarda best-effort: nunca bloquea el registro.
    attribution?: SignupAttribution
  }): Promise<
    | {
        promoApplied?: boolean
        partnerBenefit: PartnerBenefit | null
        // Fase 194 (D-26b): código de socio confirmado por el servidor → "Activar invitación".
        invitationCode: string | null
      }
    | undefined
  > {
    loading.value = true
    error.value = null

    try {
      const response = await api.post('/auth/register', data)
      const {
        accessToken,
        refreshToken,
        user: userData,
        promoApplied,
        partnerBenefit,
        invitation,
      } = response.data

      // Phase 116: persist access+refresh (legacy authToken cleaned up inside setTokens).
      await setTokens(accessToken, refreshToken)
      token.value = accessToken
      user.value = {
        id: userData.id,
        email: userData.email,
        role: userData.role,
      }

      const userStore = useUserStore()
      userStore.setProfile(userData)
      // Phase 99: rehydrate any previously-persisted level selection for this
      // user BEFORE returning to the caller (and before any navigation).
      await userStore.hydrateSelection()
      // Fase 228 (PUERTAS «Lo que salió» 2): `/auth/register` no devuelve `onboardingCompleted` ni `camino`,
      // así que se pide el perfil con la capacidad (el interceptor suma `camino=2`). `refreshProfile` nunca
      // lanza y tiene tope de 8 s: si falla, el perfil queda sin `camino` = 'desconocido' = Mi Templo.
      await userStore.refreshProfile()

      const invitationCode: string | null =
        typeof invitation?.code === 'string' && invitation.code ? invitation.code : null
      return {
        promoApplied,
        partnerBenefit: (partnerBenefit as PartnerBenefit | null) ?? null,
        invitationCode,
      }
    } catch (err: unknown) {
      error.value = extractError(err, 'Error de registro')
      throw err
    } finally {
      loading.value = false
    }
  }

  async function logout() {
    await clearTokens()
    const userStore = useUserStore()
    // Phase 99: wipe the user-scoped level-selection storage BEFORE nulling
    // user/profile refs — clearSelection resolves userId defensively from
    // whichever ref is still populated, but removing the key while the
    // context is still intact is the safest order (Pitfall 3 in research).
    await userStore.clearSelection()
    // Fase 194 LO-10: el código de invitación pendiente es de quien lo recibió; si cierra sesión
    // no debe quedar disponible para la próxima persona que inicie sesión en el dispositivo.
    pendingInvitation.clear()
    token.value = null
    user.value = null
    userStore.clearProfile()
  }

  async function deleteAccount(password: string) {
    await api.post('/auth/me/delete-account', { password })
    await logout()
  }

  function setAuth(newToken: string, newUser: AuthUser) {
    token.value = newToken
    user.value = newUser
    error.value = null
  }

  function clearAuth() {
    token.value = null
    user.value = null
  }

  function setInitialized(value: boolean) {
    initialized.value = value
  }

  function setError(message: string) {
    error.value = message
  }

  function setLoading(state: boolean) {
    loading.value = state
  }

  return {
    // State
    token,
    user,
    loading,
    error,
    initialized,
    // Getters
    isAuthenticated,
    isCoach,
    isAdmin,
    isSuperadmin,
    // Actions
    login,
    register,
    logout,
    deleteAccount,
    setAuth,
    clearAuth,
    setInitialized,
    setError,
    setLoading,
  }
})
