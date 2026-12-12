<template>
  <div class="splash-footer" data-testid="splash-footer">
    <div class="splash-footer__go-wrap">
      <button
        class="splash-footer__go"
        :class="{ 'splash-footer__go--shared': shared }"
        type="button"
        data-testid="splash-footer-share"
        @click="emit('share')"
      >
        {{ SHARE_COPY.splashCta }}
      </button>
      <AuraPickup
        v-if="aura !== null && aura > 0"
        class="splash-footer__pickup"
        :amount="aura"
        :got="shared"
      />
    </div>
    <button
      class="splash-footer__no"
      type="button"
      data-testid="splash-footer-dismiss"
      @click="emit('dismiss')"
    >
      {{ SHARE_COPY.splashDismiss }}
    </button>
  </div>
</template>

<script setup lang="ts">
import AuraPickup from './AuraPickup.vue'
import { SHARE_COPY } from '../share-copy'

// Fase 227 (plan 12, D-05, D-08, UI-SPEC A): el pie que comparten todos los avisos de la tanda. Es el
// mismo en cada uno para que el botón no se mueva al deslizar. Presentacional: el monto y el estado
// de compartido llegan por props y las respuestas salen por eventos. Los tamaños son solo CSS.
defineProps<{ aura: number | null; shared: boolean }>()
const emit = defineEmits<{ share: []; dismiss: [] }>()
</script>

<style scoped lang="scss">
$cream: #fbf3e6;
$terracotta: #7e4529;

.splash-footer {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
  padding: 0 24px calc(16px + env(safe-area-inset-bottom, 0px));

  &__go-wrap {
    position: relative;
    width: 100%;
    max-width: 480px;
    margin: 0 auto;
  }

  &__go {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 50px;
    border: 0;
    border-radius: 12px;
    background: $cream;
    color: $terracotta;
    font-family: 'Montserrat', sans-serif;
    font-weight: 700;
    font-size: 16px;
    cursor: pointer;

    // Ya compartido: versión de contorno, misma etiqueta (se puede compartir de nuevo, sin Aura).
    &--shared {
      border: 1.5px solid $cream;
      background: transparent;
      color: $cream;
    }

    &:focus-visible {
      outline: 2px solid $cream;
      outline-offset: 2px;
    }
  }

  // La ficha de Aura queda arriba a la derecha del botón.
  &__pickup {
    position: absolute;
    top: -13px;
    right: 14px;
  }

  &__no {
    margin-top: 8px;
    min-height: 40px;
    padding: 0 16px;
    border: 0;
    background: none;
    color: #cbbfae;
    font-family: 'Geologica', sans-serif;
    font-weight: 600;
    font-size: 14px;
    cursor: pointer;

    &:focus-visible {
      outline: 2px solid $cream;
      outline-offset: 2px;
    }
  }
}
</style>
