<!-- Fase 232: lo que falló o se está armando en Compartir, en una tarjeta oscura sobre la pieza (sin
     diálogos: quedarían detrás de esa pantalla) y sin correr nada de lugar. Muestra el texto y las
     salidas que la página le pida; no hace nada por su cuenta. -->
<template>
  <div
    class="notice"
    :role="building ? 'status' : 'alert'"
    :data-testid="building ? 'share-video-building' : 'share-card'"
  >
    <p class="notice__msg">{{ text }}</p>
    <div class="notice__actions">
      <button
        v-if="building"
        class="notice__btn"
        type="button"
        data-testid="share-video-cancel"
        @click="emit('cancel')"
      >
        {{ SHARE_COPY.videoCancel }}
      </button>
      <button
        v-if="canRetry"
        class="notice__btn notice__btn--fill"
        type="button"
        data-testid="share-retry"
        @click="emit('retry')"
      >
        {{ SHARE_COPY.retry }}
      </button>
      <button
        v-if="canChooseOther"
        class="notice__btn"
        type="button"
        data-testid="share-choose-other"
        @click="emit('other')"
      >
        {{ SHARE_COPY.chooseOther }}
      </button>
      <!-- Sin imagen no se pierde la invitación: el texto con el link sale igual. -->
      <button
        v-if="shareLink"
        class="notice__btn"
        type="button"
        :disabled="linkBusy"
        data-testid="share-link-only"
        @click="emit('link')"
      >
        {{ SHARE_COPY.shareLinkOnly }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { SHARE_COPY } from '../share-copy'

defineProps<{
  text: string
  /** Se está armando el video: «Cancelar» y aviso de estado, no de error. */
  building?: boolean
  canRetry?: boolean
  canChooseOther?: boolean
  /** Ofrece «Compartir solo el link». */
  shareLink?: boolean
  linkBusy?: boolean
}>()

const emit = defineEmits<{
  (e: 'cancel' | 'retry' | 'other' | 'link'): void
}>()
</script>

<style scoped lang="scss">
$night: #14100d;
$cream: #fbf3e6;
$terracotta: #7e4529;

.notice {
  position: absolute;
  left: 50%;
  top: 42%;
  z-index: 6;
  transform: translate(-50%, -50%);
  width: min(300px, 86%);
  padding: 18px 16px 12px;
  border-radius: 18px;
  background: $night;
  box-shadow:
    0 12px 40px rgba(0, 0, 0, 0.75),
    0 0 0 1px rgba(255, 255, 255, 0.18);
  color: #fff;
  text-align: center;

  &__msg {
    margin: 0 0 12px;
    font-size: 15px;
    line-height: 1.4;
  }

  &__actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px;
  }

  &__btn {
    min-height: 48px;
    padding: 0 18px;
    border: 1px solid rgba(255, 255, 255, 0.5);
    border-radius: 24px;
    background: none;
    color: #fff;
    font-family: 'Geologica', sans-serif;
    font-weight: 600;
    font-size: 14px;
    cursor: pointer;

    &--fill {
      border-color: $cream;
      background: $cream;
      color: $terracotta;
    }

    &:disabled {
      opacity: 0.5;
      cursor: default;
    }

    &:focus-visible {
      outline: 3px solid #fff;
      outline-offset: 2px;
    }
  }
}
</style>
