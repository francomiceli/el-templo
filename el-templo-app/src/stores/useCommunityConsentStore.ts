import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { useAuthStore } from 'src/stores/useAuthStore'
import { useUserStore } from 'src/stores/useUserStore'
import { useCommunityApi } from 'src/composables/useCommunityApi'
import { COMMUNITY_CONSENT_TEXT_VERSION } from 'src/constants/community-consent-copy'
import { getAppVersion } from 'src/utils/app-version'
import { CONSENT_FIRST_OPENING, countConsentOpening } from 'src/utils/consent-openings'
import {
  canSkipConsent,
  consentFailureOf,
  consentGate,
  type ConsentFailure,
} from 'src/utils/community-consent-view'
import { createLogger } from 'src/utils/logger'
import type { ConsentAnswer } from 'src/types/community'

const log = createLogger('useCommunityConsentStore')

/**
 * Fase 219.1: estado de UNA apertura de la app respecto del pop-up de consentimiento.
 *
 * - D-01 / D-20: el pop-up sale mientras `gate` sea 'pending'. Después de responder o de usar la
 *   salida, `gate` queda 'handled' hasta cerrar la app o la sesión (`reset()`).
 * - D-30: tras dos fallas seguidas se ofrece `skip()` (garantía 3: sin llamar a la API).
 * - DP-25 / DP-26: el login guarda un perfil parcial (sin `communityConsent`): `ensureChecked()`
 *   vuelve a pedirlo una vez antes de decidir. Sin perfil fresco el `gate` es 'clear' (nunca se
 *   encierra a nadie sin conexión).
 * - Propuesto 1 "un pop-up por apertura": mientras `gate` no sea 'clear', los demás pop-ups esperan.
 */
export const useCommunityConsentStore = defineStore('communityConsent', () => {
  const authStore = useAuthStore()
  const userStore = useUserStore()

  const checked = ref(false)
  // Entrada número N del alumno en este teléfono. Hasta contarla vale la que ya pregunta.
  const opening = ref(CONSENT_FIRST_OPENING)
  const handledThisOpening = ref(false)
  const failedAttempts = ref(0)
  const saving = ref(false)

  // Se invalida en `reset()`: una verificación de la sesión anterior no marca `checked`.
  let generation = 0
  let checking: Promise<void> | null = null

  const gate = computed(() =>
    consentGate({
      isAuthenticated: authStore.isAuthenticated,
      checked: checked.value,
      profilePresent: userStore.profile !== null,
      profileStale: userStore.profileStale,
      role: userStore.profile?.role ?? null,
      required: userStore.profile?.communityConsent?.required,
      handledThisOpening: handledThisOpening.value,
      opening: opening.value,
    }),
  )

  const canSkip = computed(() =>
    canSkipConsent({ failedAttempts: failedAttempts.value, saving: saving.value }),
  )

  async function runCheck(startedIn: number): Promise<void> {
    const profile = userStore.profile
    if (profile === null || profile.communityConsent === undefined) {
      await userStore.refreshProfile()
    }
    if (startedIn !== generation) return
    // Una vez por apertura con sesión: es lo que retrasa el pop-up a la segunda entrada.
    opening.value = countConsentOpening(userStore.profile?.id)
    checked.value = true
  }

  /** Confirma que el perfil es fresco y trae `communityConsent`. Una sola vez por apertura. */
  async function ensureChecked(): Promise<void> {
    if (checked.value) return
    if (!checking) {
      const startedIn = generation
      checking = runCheck(startedIn).finally(() => {
        checking = null
      })
    }
    await checking
  }

  /** Guarda la respuesta. `'busy'` si ya hay un guardado en curso (no llama a la API). */
  async function answer(value: ConsentAnswer): Promise<'ok' | 'busy' | ConsentFailure> {
    if (saving.value) return 'busy'
    saving.value = true
    try {
      const appVersion = await getAppVersion()
      const view = await useCommunityApi().answerConsent({
        answer: value,
        textVersion: COMMUNITY_CONSENT_TEXT_VERSION,
        appVersion,
      })
      userStore.setCommunitySwitches(view)
      handledThisOpening.value = true
      return 'ok'
    } catch (err: unknown) {
      failedAttempts.value += 1
      log.error('No se pudo guardar la respuesta del pop-up de comunidad', {
        message: err instanceof Error ? err.message : String(err),
        failedAttempts: failedAttempts.value,
      })
      return consentFailureOf(err)
    } finally {
      saving.value = false
    }
  }

  /** D-30: "Responder la próxima vez". No llama a la API ni guarda nada. */
  function skip(): void {
    handledThisOpening.value = true
    log.info('El alumno responde la próxima vez', { failedAttempts: failedAttempts.value })
  }

  function reset(): void {
    generation += 1
    checking = null
    checked.value = false
    opening.value = CONSENT_FIRST_OPENING
    handledThisOpening.value = false
    failedAttempts.value = 0
    saving.value = false
  }

  return {
    checked,
    handledThisOpening,
    failedAttempts,
    saving,
    gate,
    canSkip,
    ensureChecked,
    answer,
    skip,
    reset,
  }
})
