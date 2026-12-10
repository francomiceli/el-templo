<template>
  <div class="m26" role="dialog" aria-modal="true" :aria-label="YEAR_SCREEN_COPY.barTitle">
    <!-- Preparando el resumen (o saliendo, si el alumno no lo tiene). -->
    <div v-if="phase === 'loading' || phase === 'hidden'" class="m26__center" role="status">
      <q-spinner color="white" size="36px" />
    </div>

    <!-- Sin conexión o el servidor no respondió: se puede reintentar sin salir. -->
    <div v-else-if="phase === 'error'" class="m26__center" role="alert">
      <p class="m26__msg">{{ SHARE_COPY.contextError }}</p>
      <button class="m26__plain" type="button" data-testid="m26-reload" @click="reload">
        {{ SHARE_COPY.retry }}
      </button>
    </div>

    <template v-else>
      <!-- Presentación y cierre (D-25, D-27): pantallas completas con su barra de avance. -->
      <YearIntroScreen
        v-if="step.kind === 'presentation'"
        variant="presentation"
        :steps="steps.length"
        :current="stepIndex"
        :card-count="cards.length"
        @primary="next"
      />
      <YearIntroScreen
        v-else-if="step.kind === 'closing'"
        variant="closing"
        :steps="steps.length"
        :current="stepIndex"
        :card-count="cards.length"
        @primary="goToGeneral"
        @secondary="goToMiTemplo"
      />
      <button
        v-if="step.kind === 'presentation' || step.kind === 'closing'"
        class="m26__x m26__x--over"
        :class="{ 'm26__x--light': step.kind === 'closing' }"
        type="button"
        :aria-label="SHARE_COPY.close"
        data-testid="m26-close-intro"
        @click="leave"
      >
        <q-icon name="close" size="24px" />
      </button>

      <!-- Vista de tarjeta: la imagen tal como va a salir, con su Aura a la vista. -->
      <template v-if="(step.kind === 'card' || step.kind === 'welcome') && current">
        <header class="m26__bar">
          <button
            class="m26__x"
            type="button"
            :aria-label="SHARE_COPY.close"
            data-testid="m26-close"
            @click="leave"
          >
            <q-icon name="close" size="24px" />
          </button>
          <h1 class="m26__title">{{ YEAR_SCREEN_COPY.barTitle }}</h1>
          <span v-if="showAura" class="m26__total" data-testid="m26-total">
            <span class="m26__spark" aria-hidden="true">✦</span> {{ auraTotal }}
            <small>/ {{ auraMax }}</small>
          </span>
        </header>

        <div class="m26__stage">
          <button
            v-if="!isWelcome"
            class="m26__arrow"
            type="button"
            :aria-label="YEAR_SCREEN_COPY.nav.prev"
            data-testid="m26-prev"
            @click="prev"
          >
            <q-icon name="chevron_left" size="28px" />
          </button>

          <div class="m26__frame">
            <img
              v-if="current.url"
              class="m26__img"
              :src="current.url"
              :alt="SHARE_COPY.pieceAlt"
            />
            <div
              v-if="current.status === 'pending' || current.status === 'composing'"
              class="m26__spin"
              role="status"
              aria-live="polite"
            >
              <q-spinner color="white" size="34px" />
            </div>
            <!-- Nunca una tarjeta en blanco: si no se pudo armar, se dice y se reintenta. -->
            <div v-else-if="current.status === 'error'" class="m26__spin" role="alert">
              <p class="m26__msg">{{ SHARE_COPY.composeError }}</p>
              <button
                class="m26__plain"
                type="button"
                data-testid="m26-retry"
                @click="year.retry(currentIndex ?? 0)"
              >
                {{ SHARE_COPY.retry }}
              </button>
            </div>
          </div>

          <button
            v-if="!isWelcome"
            class="m26__arrow"
            type="button"
            :aria-label="YEAR_SCREEN_COPY.nav.next"
            data-testid="m26-next"
            @click="next"
          >
            <q-icon name="chevron_right" size="28px" />
          </button>
        </div>

        <div class="m26__tray">
          <!-- Una ficha por tarjeta: «+2» si falta compartirla, «✓» si ya suma. -->
          <div v-if="showAura" class="m26__fichas" role="group">
            <button
              v-for="(card, i) in cards"
              :key="card.spec.ref"
              class="m26__ficha"
              :class="{
                'm26__ficha--ok': isDone(i),
                'm26__ficha--cur': i === currentIndex,
              }"
              type="button"
              :aria-label="YEAR_SCREEN_COPY.screenTitle(card.spec.title, i + 1, cards.length)"
              :aria-current="i === currentIndex ? 'step' : undefined"
              data-testid="m26-ficha"
              @click="goTo(i + 1)"
            >
              <template v-if="isDone(i)">✓</template>
              <template v-else>+{{ YEAR_CARD_AURA }}</template>
            </button>
          </div>

          <p v-if="isWelcome" class="m26__name" data-testid="m26-welcome-notice">
            {{ YEAR_SCREEN_COPY.welcome.notice }}
          </p>
          <p v-else class="m26__name" data-testid="m26-name">{{ screenTitle }}</p>

          <button
            v-if="hasCode"
            class="m26__chip"
            type="button"
            role="switch"
            :aria-checked="withCode"
            :disabled="sharing"
            data-testid="m26-code-switch"
            @click="setWithCode(!withCode)"
          >
            {{ withCode ? SHARE_COPY.withCode : SHARE_COPY.withoutCode }}
            <span class="m26__sw" :class="{ 'm26__sw--on': withCode }" aria-hidden="true"></span>
          </button>

          <p
            v-if="notice"
            class="m26__small"
            :class="{ 'm26__small--err': notice.tone === 'error' }"
            :role="notice.tone === 'error' ? 'alert' : 'status'"
          >
            {{ notice.text }}
            <button
              v-if="notice.tone === 'error'"
              class="m26__inline"
              type="button"
              @click="onShare"
            >
              {{ SHARE_COPY.retry }}
            </button>
          </p>

          <div class="m26__go-wrap">
            <button
              class="m26__go"
              :class="{ 'm26__go--gold': justSharedHere }"
              type="button"
              :disabled="current.status !== 'ready' || sharing"
              :aria-busy="sharing"
              data-testid="m26-share"
              @click="onShare"
            >
              <q-spinner v-if="sharing" size="18px" />
              <q-icon v-else name="ios_share" size="20px" />
              {{ shareLabel }}
            </button>
            <AuraPickup
              v-if="showPickup"
              class="m26__pickup"
              :amount="pickupAmount"
              :got="justSharedHere"
            />
          </div>

          <p v-if="showAura" class="m26__foot" data-testid="m26-footer">{{ footer }}</p>
          <p v-else-if="isWelcome" class="m26__foot" data-testid="m26-welcome-footer">
            {{ YEAR_SCREEN_COPY.welcome.footer }}
          </p>
        </div>
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { createLogger } from 'src/utils/logger'
import { copyWithFallback } from 'src/utils/clipboard'
import { useUserStore } from 'src/stores/useUserStore'
import { SHARE_COPY } from 'src/modules/share/share-copy'
import { useYear2026 } from 'src/modules/share/useYear2026'
import { YEAR_SCREEN_COPY } from 'src/modules/share/year-copy'
import { YEAR_CARD_AURA } from 'src/modules/share/year-types'
import AuraPickup from 'src/modules/share/components/AuraPickup.vue'
import YearIntroScreen from 'src/modules/share/components/YearIntroScreen.vue'

// Fase 225 (plan 09, D-03, D-15, D-25): «Mi 2026 en El Templo». Una pantalla con el resumen del
// año del alumno: presentación, sus tarjetas de a una y el cierre (o solo la bienvenida si no
// llega al piso de sesiones). Cada tarjeta se comparte con el menú del teléfono (`runShare` de la
// 223, vía `useYear2026`) y suma Aura la primera vez, bien a la vista. Sin entrada directa a
// ninguna red social. Se pasa de tarjeta con las flechas (sin gesto de deslizar).

const log = createLogger('Mi2026Page')
const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

interface Notice {
  tone: 'info' | 'error'
  text: string
}

function startAtFromQuery(): number {
  const raw = Array.isArray(route.query.paso) ? route.query.paso[0] : route.query.paso
  const parsed = Number(raw)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 0
}

const year = useYear2026({
  startAt: startAtFromQuery(),
  firstName: () => userStore.profile?.firstName ?? null,
})
const {
  phase,
  cards,
  isWelcome,
  steps,
  stepIndex,
  step,
  current,
  currentIndex,
  screenTitle,
  withCode,
  hasCode,
  sharing,
  justShared,
  showAura,
  auraTotal,
  auraMax,
  footer,
  isDone,
  goTo,
  goToGeneral,
  next,
  prev,
  setWithCode,
} = year

const notice = ref<Notice | null>(null)
/** Pasó `onBeforeUnmount`: nada que llegue tarde escribe estado. */
let disposed = false

/** La tarjeta de esta pantalla se acaba de compartir y el servidor sumó el Aura. */
const justSharedHere = computed(() => {
  const idx = currentIndex.value
  return idx !== null && justShared.value === idx
})
const showPickup = computed(() => {
  const idx = currentIndex.value
  if (!showAura.value || idx === null) return false
  return justSharedHere.value || !isDone(idx)
})
const pickupAmount = computed(() => current.value?.context?.auraOffer ?? YEAR_CARD_AURA)
const shareLabel = computed(() => {
  if (isWelcome.value) return YEAR_SCREEN_COPY.welcome.button
  const idx = currentIndex.value
  if (justSharedHere.value) return YEAR_SCREEN_COPY.buttons.earned
  if (idx !== null && isDone(idx)) return YEAR_SCREEN_COPY.buttons.shareAgain
  return YEAR_SCREEN_COPY.buttons.share
})

// Cualquier cambio de paso borra el aviso de la tarjeta anterior.
watch(
  () => year.stepIndex.value,
  () => {
    notice.value = null
  },
)

// Quien no tiene resumen (menores, sesión vencida) no ve una pantalla vacía: se lo saca.
watch(phase, (value) => {
  if (value === 'hidden') leave()
})

// ── Salida ───────────────────────────────────────────────────────────────────

function leave(): void {
  // vue-router deja en `history.state.back` la ruta anterior: sin ella no hay a dónde volver.
  const state: unknown = window.history.state
  const hasHistory =
    typeof state === 'object' &&
    state !== null &&
    'back' in state &&
    typeof (state as { back: unknown }).back === 'string'
  if (hasHistory) router.back()
  else void router.replace('/mi-templo')
}

/** «Volver a Mi Templo» del cierre. */
function goToMiTemplo(): void {
  void router.replace('/mi-templo')
}

function reload(): void {
  void year.load()
}

// ── Compartir ────────────────────────────────────────────────────────────────

async function onShare(): Promise<void> {
  notice.value = null
  try {
    const result = await year.share()
    if (disposed || !result) return
    if (result.auraAwarded > 0) void userStore.refreshProfile()
    if (result.outcome.kind === 'downloaded') {
      // Último respaldo: el menú no se pudo abrir. El link no se pierde: queda copiado.
      const copied = await copyWithFallback(result.text)
      if (disposed) return
      notice.value = {
        tone: 'info',
        text: copied ? SHARE_COPY.downloaded : SHARE_COPY.downloadedNoLink,
      }
    } else if (result.outcome.kind === 'failed') {
      notice.value = { tone: 'error', text: SHARE_COPY.shareFailed }
    }
    // `canceled` y `shared`: no se muestra nada.
  } catch (err: unknown) {
    // `runShare` no lanza; esto es solo una red de seguridad para no dejar la pantalla colgada.
    log.error('Falló el flujo de compartir', { message: err instanceof Error ? err.message : '' })
    if (!disposed) notice.value = { tone: 'error', text: SHARE_COPY.shareFailed }
  }
}

// ── Ciclo de vida ────────────────────────────────────────────────────────────

onMounted(() => {
  void year.load()
})

onBeforeUnmount(() => {
  disposed = true
  year.cleanup()
})
</script>

<style scoped lang="scss">
$bg: #14100d;
$cream: #f2ede5;
$gold: #ecc977;
$gold-line: rgba(220, 180, 92, 0.55);
$ink-gold: #3a2a08;

.m26 {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  flex-direction: column;
  background: $bg;
  color: $cream;
  padding-top: env(safe-area-inset-top, 0px);
  padding-bottom: env(safe-area-inset-bottom, 0px);
  font-family: 'Geologica', sans-serif;

  &__center {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 0 24px;
    text-align: center;
  }

  &__msg {
    margin: 0;
    font-size: 14px;
    line-height: 1.4;
    color: rgba(242, 237, 229, 0.85);
  }

  &__plain {
    min-height: 44px;
    padding: 0 16px;
    border: 0;
    background: none;
    color: $cream;
    font-family: 'Montserrat', sans-serif;
    font-weight: 700;
    font-size: 14px;
    text-decoration: underline;
    cursor: pointer;
  }

  // ── barra superior: cerrar, título, total de Aura ──
  &__bar {
    position: relative;
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    height: 54px;
  }

  &__x {
    position: absolute;
    left: 4px;
    top: 5px;
    width: 44px;
    height: 44px;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 0;
    background: none;
    color: $cream;
    cursor: pointer;
  }

  // Cerrar sobre la presentación o el cierre (por encima de la pantalla completa).
  &__x--over {
    z-index: 5;
    top: calc(26px + env(safe-area-inset-top, 0px));
    left: 6px;
    color: #3d3732;
  }

  &__x--light {
    color: $cream;
  }

  &__title {
    margin: 0;
    font-family: 'Montserrat', sans-serif;
    font-weight: 700;
    font-size: 14px;
    line-height: 1;
    color: $cream;
  }

  &__total {
    position: absolute;
    right: 14px;
    top: 10px;
    min-width: 62px;
    padding: 5px 10px;
    border-radius: 14px;
    background: rgba(220, 180, 92, 0.16);
    border: 1px solid $gold-line;
    color: $gold;
    font-family: 'Montserrat', sans-serif;
    font-weight: 800;
    font-size: 12px;
    line-height: 1.1;
    text-align: center;
    white-space: nowrap;

    small {
      font-size: 10px;
      opacity: 0.7;
    }
  }

  &__spark {
    font-size: 0.85em;
  }

  // ── la tarjeta: ocupa lo que sobra; el tamaño sale solo de CSS (nada de medir el layout) ──
  &__stage {
    flex: 1;
    min-height: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    padding: 4px 6px 10px;
    // Contenedor de tamaño para que el marco calce 9:16 en las dos medidas sin medir el layout.
    container-type: size;
  }

  &__arrow {
    flex: none;
    width: 40px;
    height: 56px;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 0;
    background: none;
    color: rgba(242, 237, 229, 0.8);
    cursor: pointer;
  }

  &__frame {
    position: relative;
    height: 100%;
    max-width: calc(100% - 88px);
    aspect-ratio: 9 / 16;
    border-radius: 14px;
    overflow: hidden;
    background: rgba(242, 237, 229, 0.05);
    box-shadow:
      0 10px 30px rgba(0, 0, 0, 0.6),
      0 0 0 1px rgba(242, 237, 229, 0.16);

    // Con `height: 100%` y `max-width` a la vez, cuando el ancho limita el marco queda más alto
    // que 9:16 y la imagen deja franjas vacías. Donde hay unidades de contenedor, el marco toma
    // la menor de las dos medidas posibles (88px = las dos flechas y sus separaciones).
    @supports (width: 1cqw) {
      height: auto;
      width: min(calc(100cqw - 88px), calc(100cqh * 9 / 16));
    }
  }

  &__img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  &__spin {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    padding: 0 20px;
    text-align: center;
  }

  // ── bandeja inferior ──
  &__tray {
    flex: none;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    padding: 0 16px 14px;
  }

  &__fichas {
    display: flex;
    justify-content: center;
    gap: 12px;
  }

  // Ficha dorada «+2»: lo que falta sumar. La tildada («✓») es solo el aro.
  &__ficha {
    width: 34px;
    height: 34px;
    display: grid;
    place-items: center;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: radial-gradient(circle at 35% 28%, #f5dc93, #c79a3c 80%);
    color: $ink-gold;
    font-family: 'Montserrat', sans-serif;
    font-weight: 900;
    font-size: 11.5px;
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.5);
    cursor: pointer;

    &--ok {
      background: none;
      border: 1.5px solid $gold-line;
      color: #dcb45c;
      box-shadow: none;
      font-size: 14px;
    }

    &--cur {
      outline: 2px solid $cream;
      outline-offset: 3px;
    }
  }

  &__name {
    margin: 0;
    font-size: 11.5px;
    font-weight: 500;
    color: rgba(242, 237, 229, 0.75);
  }

  &__chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 34px;
    padding: 0 14px;
    border-radius: 17px;
    border: 1px solid rgba(242, 237, 229, 0.22);
    background: rgba(242, 237, 229, 0.1);
    color: $cream;
    font-family: 'Geologica', sans-serif;
    font-weight: 500;
    font-size: 12.5px;
    cursor: pointer;

    &:disabled {
      opacity: 0.5;
      cursor: default;
    }
  }

  &__sw {
    position: relative;
    width: 28px;
    height: 16px;
    border-radius: 8px;
    background: rgba(242, 237, 229, 0.28);

    &::after {
      content: '';
      position: absolute;
      top: 2px;
      left: 2px;
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: $cream;
    }

    &--on {
      background: $cream;

      &::after {
        left: 14px;
        background: #7e4529;
      }
    }
  }

  &__small {
    margin: 0;
    max-width: 360px;
    font-size: 12.5px;
    line-height: 1.4;
    text-align: center;
    color: rgba(242, 237, 229, 0.72);

    &--err {
      color: #f1b9a6;
    }
  }

  &__inline {
    border: 0;
    background: none;
    padding: 0 2px;
    color: $cream;
    font-weight: 700;
    font-size: 12.5px;
    text-decoration: underline;
    cursor: pointer;
  }

  &__go-wrap {
    position: relative;
    width: 100%;
    max-width: 480px;
  }

  &__go {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    width: 100%;
    height: 50px;
    border: 0;
    border-radius: 26px;
    background: $cream;
    color: #2c2318;
    font-family: 'Montserrat', sans-serif;
    font-weight: 800;
    font-size: 15px;
    cursor: pointer;

    &--gold {
      background: linear-gradient(180deg, #f3d98f, #cfa244);
      color: $ink-gold;
    }

    &:disabled {
      opacity: 0.55;
      cursor: default;
    }
  }

  &__pickup {
    position: absolute;
    top: -13px;
    right: 14px;
  }

  &__foot {
    margin: 0;
    max-width: 340px;
    text-align: center;
    font-size: 10.5px;
    line-height: 1.35;
    color: rgba(242, 237, 229, 0.72);
  }
}
</style>
