<template>
  <!-- Fase 219.1 (D-01): el pop-up NO se cierra con el fondo, Esc, el botón atrás ni un cambio de
       pantalla. Solo se va cuando el servidor confirmó la respuesta, si la sesión termina o con la
       salida de D-30 (tras dos fallas). Nada preseleccionado: el foco inicial va al título. -->
  <q-dialog
    v-model="show"
    persistent
    no-route-dismiss
    :no-shake="reducedMotion"
    aria-labelledby="consent-title"
    aria-describedby="consent-p1 consent-p2"
  >
    <PremiumDialogCard :kicker="COMMUNITY_CONSENT_KICKER">
      <template #decor>
        <img class="consent-mark" src="/logo.webp" alt="" aria-hidden="true" />
      </template>

      <h2 id="consent-title" class="pd-title" tabindex="-1" data-autofocus>
        {{ COMMUNITY_CONSENT_TITLE }}
      </h2>
      <p id="consent-p1" class="pd-text">
        <template v-for="(span, i) in COMMUNITY_CONSENT_PARAGRAPH_1" :key="i">
          <strong v-if="span.strong" class="consent-strong">{{ span.text }}</strong>
          <template v-else>{{ span.text }}</template>
        </template>
      </p>
      <p id="consent-p2" class="pd-text">{{ COMMUNITY_CONSENT_PARAGRAPH_2 }}</p>
      <button
        type="button"
        class="consent-link"
        :aria-label="COMMUNITY_CONSENT_POLICY_ARIA"
        @click="onOpenPolicy"
      >
        <span>{{ COMMUNITY_CONSENT_POLICY_LABEL }}</span>
        <q-icon name="open_in_new" size="16px" aria-hidden="true" />
      </button>

      <template #actions>
        <p v-if="errorText" class="pd-help consent-error" role="alert">
          <q-icon name="error_outline" size="16px" aria-hidden="true" />
          <span>{{ errorText }}</span>
        </p>
        <div class="consent-actions">
          <button
            v-for="btn in CONSENT_BUTTONS"
            :key="btn.answer"
            type="button"
            class="consent-btn"
            :aria-busy="pendingAnswer === btn.answer"
            :aria-disabled="store.saving"
            @click="onAnswer(btn.answer)"
          >
            <q-spinner v-if="pendingAnswer === btn.answer" size="20px" aria-hidden="true" />
            <span :class="{ 'consent-sr': pendingAnswer === btn.answer }">{{ btn.label }}</span>
          </button>
        </div>
        <div v-if="store.canSkip" class="consent-skip-row">
          <button type="button" class="consent-skip" @click="onSkip">
            {{ COMMUNITY_CONSENT_SKIP }}
          </button>
        </div>
      </template>
    </PremiumDialogCard>
  </q-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useQuasar } from 'quasar'
import { useAuthStore } from 'stores/useAuthStore'
import { useCommunityConsentStore } from 'src/stores/useCommunityConsentStore'
import PremiumDialogCard from 'src/components/PremiumDialogCard.vue'
import {
  COMMUNITY_CONSENT_CONFIRMED,
  COMMUNITY_CONSENT_KICKER,
  COMMUNITY_CONSENT_PARAGRAPH_1,
  COMMUNITY_CONSENT_PARAGRAPH_2,
  COMMUNITY_CONSENT_POLICY_ARIA,
  COMMUNITY_CONSENT_POLICY_LABEL,
  COMMUNITY_CONSENT_SKIP,
  COMMUNITY_CONSENT_TITLE,
  PRIVACY_POLICY_URL,
} from 'src/constants/community-consent-copy'
import {
  CONSENT_BUTTONS,
  consentErrorText,
  shouldOpenConsent,
  type ConsentFailure,
} from 'src/utils/community-consent-view'
import { openExternal } from 'src/utils/open-external'
import { createLogger } from 'src/utils/logger'
import type { ConsentAnswer } from 'src/types/community'

const log = createLogger('CommunityConsentDialog')
const $q = useQuasar()
const route = useRoute()
const authStore = useAuthStore()
const store = useCommunityConsentStore()

const show = ref(false)
const errorKind = ref<ConsentFailure | null>(null)
const pendingAnswer = ref<ConsentAnswer | null>(null)

const errorText = computed(() => (errorKind.value ? consentErrorText(errorKind.value) : ''))

// Con movimiento reducido, el diálogo no se sacude al tocar el fondo.
const reducedMotion =
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

// Propuesto 2: en onboarding, check-in y sesiones en curso espera; sale apenas pasa a otra pantalla.
watch(
  () => shouldOpenConsent(store.gate, typeof route.name === 'string' ? route.name : null),
  (open) => {
    if (open) show.value = true
  },
  { immediate: true },
)

// Si la sesión termina (por ejemplo, un 401) el pop-up se va.
watch(
  () => authStore.isAuthenticated,
  (isAuth) => {
    if (isAuth) return
    show.value = false
    errorKind.value = null
    pendingAnswer.value = null
  },
)

function blurActive(): void {
  // Para que el botón tocado no quede marcado (los dos tienen que verse igual).
  const active = document.activeElement
  if (active instanceof HTMLElement) active.blur()
}

async function onAnswer(answer: ConsentAnswer): Promise<void> {
  if (store.saving) return
  errorKind.value = null
  pendingAnswer.value = answer
  try {
    const result = await store.answer(answer)
    if (result === 'ok') {
      show.value = false
      // "Selección confirmada" recién cuando el servidor confirmó, igual para las dos respuestas.
      $q.notify({ type: 'positive', message: COMMUNITY_CONSENT_CONFIRMED })
    } else if (result === 'server' || result === 'offline') {
      errorKind.value = result
    }
  } catch (err: unknown) {
    log.error('La respuesta del pop-up de comunidad falló de forma inesperada', {
      message: err instanceof Error ? err.message : String(err),
    })
    errorKind.value = 'server'
  } finally {
    pendingAnswer.value = null
    blurActive()
  }
}

/** D-30: sin API, sin historial, sin "Selección confirmada". El pop-up vuelve en la próxima apertura. */
function onSkip(): void {
  store.skip()
  show.value = false
}

function onOpenPolicy(): void {
  openExternal(PRIVACY_POLICY_URL)
}
</script>

<style lang="scss" scoped>
@import 'src/css/premium-card';
@import 'src/css/brand';

// Marca de agua del logo (la de TodayCard). Decorativa: detrás del texto, sin toques.
.consent-mark {
  position: absolute;
  z-index: 1;
  right: -128px;
  top: -64px;
  width: 260px;
  height: 260px;
  object-fit: contain;
  opacity: 0.09;
  filter: sepia(0.6) saturate(1.6) brightness(1.4);
  pointer-events: none;
}

// Geologica no se carga en 700: las negritas llevan 600 explícito (peso más alto real de la familia).
.consent-strong {
  font-weight: 600;
}

.consent-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 44px;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: $pd-cream-2;
  font-family: 'Geologica', sans-serif;
  font-weight: 400;
  font-size: 13px;
  line-height: 1.4;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid $pd-cream-2;
    outline-offset: 2px;
  }
}

// Doble clase: le gana al `:slotted(.pd-help)` de PremiumDialogCard sin depender del orden del CSS.
.pd-help.consent-error {
  display: flex;
  align-items: flex-start;
  gap: 4px;
  margin: 0 0 8px;
  color: $pd-neg-on-dark;

  .q-icon {
    flex-shrink: 0;
    margin-top: 1px;
  }
}

.consent-actions {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(8em, 1fr));
  gap: 8px;
}

// UN SOLO estilo para "Acepto" y "No acepto" (D-08, EDPB 03/2022): sin modificadores, sin terracota, sin
// dorado, sin íconos. Un test lee este archivo y falla si alguien diferencia los botones.
.consent-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  min-height: 56px;
  margin: 0;
  padding: 8px 12px;
  border: 0;
  border-radius: 12px;
  background: $brand-cream;
  box-shadow: none;
  color: $pd-ink;
  font-family: 'Montserrat', sans-serif;
  font-weight: 700;
  font-size: 15px;
  line-height: 1.2;
  white-space: normal;
  cursor: pointer;

  &:hover {
    background: #fff;
  }

  &:active {
    transform: scale(0.97);
  }

  &:focus-visible {
    outline: 2px solid $pd-cream-2;
    outline-offset: 2px;
  }

  // Guardando: los dos atenuados por igual y sin más toques (no se usa `disabled`: el foco no se sale).
  &[aria-disabled='true'] {
    opacity: 0.55;
  }
}

// El texto del botón tocado queda solo para el lector de pantalla mientras gira la ruedita.
.consent-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.consent-skip-row {
  display: flex;
  justify-content: center;
  margin-top: 8px;
}

.consent-skip {
  min-height: 44px;
  margin: 0;
  padding: 0 12px;
  border: 0;
  background: transparent;
  color: $pd-cream-3;
  font-family: 'Geologica', sans-serif;
  font-weight: 400;
  font-size: 13px;
  line-height: 1.4;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid $pd-cream-2;
    outline-offset: 2px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .consent-btn:active {
    transform: none;
  }
}
</style>
