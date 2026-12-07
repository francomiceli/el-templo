<!-- Fase 219 (plan 12, D-12): barra de acciones de la página del encuentro. Presentacional: recibe el
     encuentro y el estado del botón (`encuentroCtaState`) y avisa con eventos. No se posiciona sola:
     la página la monta dentro de un `q-page-sticky`, que Quasar ubica encima de la barra de abajo de la
     app. Todo texto sale de `ENCUENTROS_COPY` (D-25). Sin azul; el dorado es solo del Aura. -->
<template>
  <div class="enc-bar" aria-live="polite">
    <div class="enc-bar__inner">
      <!-- "Quiero ir" y "En lista": el MISMO elemento (el botón ancho y su pastilla "Sumaste"), así no se desmonta al
           confirmar y la animación sigue donde estaba. Con un enlace cargado, ya anotado, en ese mismo lugar
           queda el botón del enlace (EncuentroAttend). Debajo, el enlace de baja (vas). -->
      <template v-if="state === 'asisto' || state === 'vas'">
        <EncuentroAttend
          wide
          :link="goingLink"
          :replaces-link="replacesLink"
          :label="goingWord"
          :ariaLabel="ctaAriaLabel"
          :aura="ctaAura"
          :earned="encuentro.viewer.auraEarned"
          :going="state === 'vas'"
          :busy="busy"
          @attend="emit('attend', false)"
        />
        <!-- UAT 2026-12-02 (H15): sin la nota "Sumás ✦ N de Aura al anotarte": la ficha del botón ya lo dice. -->
        <div v-if="state === 'vas' && canLeave" class="enc-bar__leave">
          <button type="button" class="enc-bar__link" :disabled="busy" @click="emit('leave')">
            {{ ENCUENTROS_COPY.leave }}
          </button>
        </div>
      </template>

      <!-- Lleno: lista de espera -->
      <template v-else-if="state === 'lleno'">
        <q-btn
          unelevated
          no-caps
          class="enc-bar__cta enc-bar__cta--secondary"
          :label="ENCUENTROS_COPY.waitlistPage"
          :loading="busy"
          @click="emit('attend', true)"
        />
        <p class="enc-bar__note">{{ ENCUENTROS_COPY.waitlistNote }}</p>
      </template>

      <!-- En lista de espera -->
      <div v-else-if="state === 'espera'" class="enc-bar__row">
        <span class="enc-bar__pill enc-bar__pill--wait">
          <q-icon name="hourglass_top" size="20px" aria-hidden="true" />
          {{ waitText }}
        </span>
        <button
          v-if="canLeave"
          type="button"
          class="enc-bar__link"
          :disabled="busy"
          @click="emit('leave')"
        >
          {{ ENCUENTROS_COPY.leaveWaitlist }}
        </button>
      </div>

      <!-- Reservable sin reserva: salta a Reservas -->
      <template v-else-if="state === 'reservar'">
        <q-btn
          unelevated
          no-caps
          class="enc-bar__cta"
          :label="ENCUENTROS_COPY.reserve"
          icon-right="arrow_forward"
          @click="emit('reserve')"
        />
        <p class="enc-bar__note">{{ ENCUENTROS_COPY.reserveNote }}</p>
      </template>

      <!-- Reservable con reserva -->
      <div v-else-if="state === 'reservado'" class="enc-bar__row">
        <!-- Con enlace: el botón del enlace ocupa el lugar de la pastilla. -->
        <EncuentroLinkButton
          v-if="goingLink"
          class="enc-bar__grow"
          wide
          :label="goingLink.label"
          :url="goingLink.url"
          :premium="goingLink.premium"
        />
        <span v-else class="enc-bar__pill enc-bar__pill--done">
          <q-icon name="check_circle" size="20px" aria-hidden="true" />
          {{ ENCUENTROS_COPY.reserved }}
        </span>
        <button type="button" class="enc-bar__link" @click="emit('reserve')">
          {{ ENCUENTROS_COPY.seeInReservas }}
        </button>
      </div>

      <!-- Sin botón: solo texto -->
      <p v-else class="enc-bar__text">{{ plainText }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import EncuentroAttend from 'src/components/EncuentroAttend.vue'
import EncuentroLinkButton from 'src/components/EncuentroLinkButton.vue'
import { ENCUENTROS_COPY, pageWaitLabel } from 'src/constants/encuentros-copy'
import {
  asistoAuraBackdrop,
  attendAriaLabel,
  attendButtonLabel,
  goingLinkButton,
  replacesGoingLinkButton,
  type EncuentroCtaState,
} from 'src/utils/encuentro-view'
import type { MemberEncuentro } from 'src/types/encuentros'

const props = defineProps<{
  encuentro: MemberEncuentro
  state: EncuentroCtaState
  /** Hay un pedido en curso: los botones quedan en `:loading` o apagados ("Quiero ir" no usa `:loading`). */
  busy: boolean
}>()

const emit = defineEmits<{
  attend: [waitlist: boolean]
  leave: []
  reserve: []
}>()

/** La baja se permite hasta la hora de inicio (D-17): después el servidor la rechazaría, así que no se ofrece. */
const canLeave = computed(() => !props.encuentro.started)

const waitText = computed(() => {
  const position = props.encuentro.viewer.waitlistPosition
  return position === null ? ENCUENTROS_COPY.chipWaiting : pageWaitLabel(position)
})

/** El botón del enlace externo: solo para quien ya está anotado, en el lugar del botón de anotarse. */
const goingLink = computed(() => goingLinkButton(props.encuentro, props.state))

/** El Aura de la ficha del botón (null: Aura 0, reservable o ya anotado). Es el mismo número de la nota de abajo. */
const ctaAura = computed(() => asistoAuraBackdrop(props.encuentro))

/** El botón del enlace en el lugar de "Quiero ir" (opción del admin; solo con el botón libre): abre el enlace y anota. */
const replacesLink = computed(() => replacesGoingLinkButton(props.encuentro, props.state))

/** Nombre accesible: "Quiero ir. Sumás 5 de Aura"; ya anotado, "En lista. Sumaste 5 de Aura"; con el enlace en el lugar de "Quiero ir", el texto del botón y que abre el enlace y anota. */
// La palabra del botón: la del admin o "Quiero ir".
const goingWord = computed(() => attendButtonLabel(props.encuentro))
const ctaAriaLabel = computed(() => attendAriaLabel(props.encuentro, props.state))

const plainText = computed(() => {
  if (props.state === 'cancelado') return ENCUENTROS_COPY.cancelledNote
  if (props.state === 'empezado') return ENCUENTROS_COPY.startedNote
  return ENCUENTROS_COPY.notAllowedNote
})
</script>

<style scoped lang="scss">
@import 'src/css/quasar.variables.scss';
@import 'src/css/brand';
@import 'src/css/premium-card';

$bar-bg: #fbf8f3;
$bar-line: #e5dbcd;
$wait-bg: #f3ede4;

.enc-bar {
  width: 100%;
  background: $bar-bg;
  border-top: 1px solid $bar-line;
  padding: 8px 16px 16px;

  &__inner {
    max-width: 630px;
    margin: 0 auto;
  }

  &__cta {
    @include pd-cta(48px);

    &--secondary {
      @include pd-cta-secondary-light;
    }
  }

  &__note {
    margin: 8px 0 0;
    text-align: center;
    font-size: 13px;
    line-height: 1.35;
    color: $pd-ink-2;
  }

  // Solo la chispa y el número van en dorado: Aura.
  // Ya anotado: el enlace de baja va centrado debajo de la pastilla ancha.
  &__leave {
    display: flex;
    justify-content: center;
    margin-top: 8px;
  }

  &__row {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  // El botón del enlace en la fila de "Reservado": ocupa el lugar de la pastilla.
  &__grow {
    flex: 1;
    min-width: 0;
  }

  &__pill {
    flex: 1;
    min-width: 0;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 48px;
    padding: 0 16px;
    border-radius: 10px;
    font-size: 15px;
    font-weight: 600;
    line-height: 1.3;

    &--done {
      background: $pd-sage-tint;
      color: $pd-sage;
    }

    // Lista de espera: arena, nunca dorado.
    &--wait {
      background: $wait-bg;
      color: $pd-ink-2;

      .q-icon {
        color: $pd-terra-ink;
      }
    }
  }

  &__link {
    flex-shrink: 0;
    min-height: 44px;
    padding: 0 8px;
    border: 0;
    background: transparent;
    font-family: 'Geologica', sans-serif;
    font-size: 14px;
    font-weight: 500;
    color: $pd-terra-ink;
    text-decoration: underline;
    cursor: pointer;

    &:focus-visible {
      outline: 2px solid $pd-terra-ink;
      outline-offset: 2px;
    }

    &:disabled {
      cursor: default;
    }
  }

  &__text {
    margin: 0;
    padding: 8px 0;
    text-align: center;
    font-size: 13px;
    line-height: 1.35;
    color: $pd-ink-2;
  }
}

@include pd-sheen-keyframes;
</style>
