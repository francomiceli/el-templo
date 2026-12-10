<!-- Landing del link de invitación `/invitacion/:code` (Fase 194, D-06; reescrita en la Fase 224). Pública
     (auth-agnóstica en el guard). La fase 224 reemplaza T-194-86 (página genérica que no consultaba nada) por un
     dato público mínimo: nombre de pila de quien invita, sede y cantidad de sesiones, con tope por IP en la API y
     código no adivinable. La pieza que trajo al visitante se guarda en el pendiente y se cuenta al abrir, pero
     NO se muestra (D-03). Si la API falla, la página igual deja crear la cuenta o ingresar con el código. -->
<template>
  <q-layout>
    <q-page-container>
      <q-page class="invitacion-page" :style-fn="() => ({ minHeight: '100vh' })">
        <div class="invitacion-container">
          <img src="/logo.webp" alt="El Templo" class="logo-img" />

          <p class="brand-welcome">Bienvenido al Templo</p>

          <PremiumGlassCard class="invitacion-card">
            <TemploLoader v-if="state.status === 'loading'" />
            <template v-else>
              <p class="invitacion-headline" data-test="landing-copy">{{ view.headline }}</p>
              <p v-if="view.detail" class="invitacion-detail" data-test="landing-detail">
                {{ view.detail }}
              </p>
              <p class="invitacion-note">{{ view.note }}</p>

              <template v-if="view.showButtons">
                <q-btn
                  class="full-width pd-cta"
                  unelevated
                  no-caps
                  label="Crear cuenta"
                  :to="registerTo"
                />
                <q-btn
                  class="full-width q-mt-sm"
                  flat
                  no-caps
                  color="white"
                  label="Ya tengo cuenta"
                  :to="loginTo"
                />
              </template>
            </template>
          </PremiumGlassCard>
        </div>
      </q-page>
    </q-page-container>
  </q-layout>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter, type RouteLocationRaw } from 'vue-router'
import { Capacitor } from '@capacitor/core'
import { useAuthStore } from 'stores/useAuthStore'
import { normalizeInvitationCode, pendingInvitation } from 'src/utils/pending-invitation'
import { pieceFromQuery } from 'src/utils/invitation-piece'
import { invitationOpenMark } from 'src/utils/invitation-open-mark'
import { fetchPublicInvitation, postInvitationOpen } from 'src/utils/invitation-public-api'
import { invitationLandingView, type LandingState } from 'src/utils/invitation-landing'
import { createLogger } from 'src/utils/logger'
import PremiumGlassCard from 'src/components/PremiumGlassCard.vue'
import TemploLoader from 'src/components/TemploLoader.vue'

const log = createLogger('InvitacionLandingPage')
const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const state = ref<LandingState>({ status: 'loading' })
const view = computed(() =>
  invitationLandingView(state.value, { native: Capacitor.isNativePlatform() }),
)

// null si el código del link no tiene formato de código: nada se consulta ni se guarda.
const code = computed(() => normalizeInvitationCode(route.params.code))

// Los botones llevan el código solo cuando la página lo guarda (`keepCode`): con un código inexistente
// van a registro/login a secas.
const registerTo = computed<RouteLocationRaw>(() =>
  code.value && view.value.keepCode
    ? { path: '/register', query: { code: code.value, invitacion: '1' } }
    : { path: '/register' },
)
const loginTo = computed<RouteLocationRaw>(() =>
  code.value && view.value.keepCode
    ? { path: '/login', query: { invitacion: code.value } }
    : { path: '/login' },
)

onMounted(async () => {
  const current = code.value
  const piece = pieceFromQuery(route.query.utm_campaign, route.query.utm_content)
  if (!current) {
    state.value = { status: 'invalid' }
    return
  }

  try {
    state.value = await fetchPublicInvitation(current)
  } catch (err: unknown) {
    log.warn('No se pudo consultar la invitación', {
      err: err instanceof Error ? err.message : String(err),
    })
    state.value = { status: 'error' }
  }

  // Contar la apertura nunca frena la página.
  if (
    (state.value.status === 'ok' || state.value.status === 'unavailable') &&
    invitationOpenMark.shouldCount(current, piece)
  ) {
    void postInvitationOpen(current, piece)
      .then(() => invitationOpenMark.mark(current, piece))
      .catch((err: unknown) => {
        log.warn('No se pudo contar la apertura', {
          err: err instanceof Error ? err.message : String(err),
        })
      })
  }

  if (!view.value.keepCode) return
  pendingInvitation.save(current, piece)
  // Con sesión iniciada no hay nada que decidir acá: directo a "Activar invitación".
  if (authStore.isAuthenticated) {
    void router.replace({ name: 'activar-invitacion' })
  }
})
</script>

<style lang="scss" scoped>
@import 'src/css/brand';
@import 'src/css/premium-card';
$terracotta: $brand-terracotta;
$cream: #f2ede5;
$charcoal: #2e2a26;
$charcoal-mid: #3d3732;

.invitacion-page {
  background-color: $charcoal !important;
  display: flex;
  align-items: center;
  justify-content: center;
  padding-top: env(safe-area-inset-top, 0px);
  padding-bottom: env(safe-area-inset-bottom, 0px);
}

.invitacion-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
  max-width: 380px;
  padding: 0 20px;
}

.logo-img {
  width: 120px;
  height: auto;
  display: block;
  margin-bottom: 12px;
}

.brand-welcome {
  @include pd-screen-title;
  margin-bottom: 24px;
}

.invitacion-headline {
  font-family: 'Montserrat', sans-serif;
  font-size: 1.05rem;
  font-weight: 600;
  line-height: 1.4;
  color: $cream;
  margin: 0 0 12px;
  text-align: center;
}

.invitacion-detail {
  font-size: 0.95rem;
  font-weight: 600;
  line-height: 1.4;
  color: $terracotta;
  margin: 0 0 12px;
  text-align: center;
}

.invitacion-note {
  font-size: 0.85rem;
  line-height: 1.5;
  color: $pd-cream-3;
  margin: 0 0 24px;
  text-align: center;
}
</style>
