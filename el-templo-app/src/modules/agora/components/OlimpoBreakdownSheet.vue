<template>
  <!-- Desglose del Aura de una fila del Olimpo (2026-12-08): la hoja clara que sale de abajo al tocar a alguien.
       Presentacional: dibuja los renglones que manda el servidor, en su orden (no suma, no ordena, no agrupa). De un
       regalo entre personas solo llega "Aura recibida" o "Aura dada": nunca quién ni por qué. Se cierra como la hoja
       de sedes: arrastrando hacia abajo, tocando afuera, con el botón atrás de Android y al cambiar de ruta.
       Sin medir el DOM: el alto lo decide el contenido (ver la nota de WebKit sobre componentes que miden layout). -->
  <q-dialog :model-value="modelValue" position="bottom" @update:model-value="onUpdateModelValue">
    <q-card class="olimpo-breakdown" :style="swipe.cardStyle.value">
      <div class="olimpo-breakdown__grab" aria-hidden="true" v-on="swipe.handlers" />
      <div class="olimpo-breakdown__head" v-on="swipe.handlers">
        <MemberAvatar
          v-if="target"
          :size="40"
          :url="target.photoUrl"
          :first-name="target.firstName"
          :last-initial="target.lastInitial"
        />
        <div class="olimpo-breakdown__who">
          <h3 class="olimpo-breakdown__title">{{ target?.title }}</h3>
          <p v-if="subtitle" class="olimpo-breakdown__sub">{{ subtitle }}</p>
        </div>
      </div>

      <div
        v-if="status === 'loading'"
        class="olimpo-breakdown__body"
        role="status"
        aria-busy="true"
      >
        <span class="olimpo-breakdown__sr">{{ AGORA_COPY.breakdownLoading }}</span>
        <span v-for="n in 3" :key="n" class="olimpo-breakdown__ghost" aria-hidden="true" />
      </div>

      <div
        v-else-if="status === 'error'"
        class="olimpo-breakdown__body olimpo-breakdown__body--state"
        role="alert"
      >
        <p class="olimpo-breakdown__state-text">{{ AGORA_COPY.breakdownError }}</p>
        <button type="button" class="olimpo-breakdown__retry" @click="emit('retry')">
          {{ ENCUENTROS_COPY.retry }}
        </button>
      </div>

      <div
        v-else-if="status === 'gone'"
        class="olimpo-breakdown__body olimpo-breakdown__body--state"
        role="alert"
      >
        <p class="olimpo-breakdown__state-text">{{ AGORA_COPY.breakdownGone }}</p>
      </div>

      <div v-else-if="view" class="olimpo-breakdown__body">
        <ul role="list" class="olimpo-breakdown__list">
          <li
            v-for="line in view.lines"
            :key="line.key"
            class="olimpo-breakdown__line"
            :aria-label="line.aria"
          >
            <span
              class="olimpo-breakdown__amount"
              :class="{ 'olimpo-breakdown__amount--neg': line.negative }"
              aria-hidden="true"
              >{{ line.amountText }}<i class="olimpo-breakdown__spark">✦</i></span
            >
            <span class="olimpo-breakdown__label" aria-hidden="true">{{ line.label }}</span>
          </li>
        </ul>
        <p class="olimpo-breakdown__total">
          <span>{{ AGORA_COPY.breakdownTotal }}</span>
          <strong
            >{{ view.totalText }}<i class="olimpo-breakdown__spark" aria-hidden="true">✦</i></strong
          >
        </p>
      </div>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { onBeforeUnmount, watch } from 'vue'
import { useRoute } from 'vue-router'
import MemberAvatar from 'src/components/MemberAvatar.vue'
import { AGORA_COPY } from 'src/constants/agora-copy'
import { ENCUENTROS_COPY } from 'src/constants/encuentros-copy'
import { useBackButtonClose } from 'src/composables/useBackButtonClose'
import { useSheetSwipeDismiss } from 'src/composables/useSheetSwipeDismiss'
import type { OlimpoBreakdownTarget, OlimpoBreakdownView } from 'src/utils/olimpo-view'

/** `gone` = esa persona ya no figura en la tabla: se dice y no se ofrece reintentar. */
export type OlimpoBreakdownStatus = 'loading' | 'ok' | 'error' | 'gone'

const props = defineProps<{
  modelValue: boolean
  /** De quién es. Se conserva mientras la hoja se cierra, así el encabezado no parpadea. */
  target: OlimpoBreakdownTarget | null
  /** El nombre de la tabla que se está mirando ("Sumada · semana"): dice de qué período es la suma. */
  subtitle: string
  status: OlimpoBreakdownStatus
  view: OlimpoBreakdownView | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  retry: []
}>()

const route = useRoute()
const backClose = useBackButtonClose(close)
const swipe = useSheetSwipeDismiss({
  isOpen: () => props.modelValue,
  canDismiss: () => true,
  onDismiss: close,
})

function close(): void {
  emit('update:modelValue', false)
}

function onUpdateModelValue(value: boolean): void {
  emit('update:modelValue', value)
}

watch(
  () => props.modelValue,
  (open) => {
    if (open) void backClose.attach()
    else backClose.cleanup()
  },
  { immediate: true },
)

watch(
  () => route.fullPath,
  () => {
    if (props.modelValue) close()
  },
)

onBeforeUnmount(() => {
  swipe.cleanup()
  backClose.cleanup()
})
</script>

<style scoped lang="scss">
@import 'src/css/premium-card';

.olimpo-breakdown {
  @include pd-sheet-light;

  margin: 0 auto;
  padding: 0 16px 18px;
  font-family: 'Geologica', sans-serif;

  &__grab {
    @include pd-sheet-grabber;
    @include pd-sheet-drag-handle;
  }

  &__head {
    @include pd-sheet-drag-head;

    display: flex;
    flex: none;
    align-items: center;
    gap: 12px;
    margin: 8px 0 10px;
  }

  &__who {
    flex: 1;
    min-width: 0;
  }

  &__title {
    margin: 0;
    overflow: hidden;
    color: $pd-ink;
    font-family: 'Montserrat', sans-serif;
    font-weight: 700;
    font-size: 18px;
    line-height: 1.25;
    letter-spacing: -0.01em;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__sub {
    margin: 1px 0 0;
    color: $pd-ink-2;
    font-weight: 400;
    font-size: 13px;
    line-height: 1.35;
  }

  &__body {
    overflow-y: auto;
    border-top: 1px solid $pd-light-line;

    &--state {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 10px;
      padding: 22px 8px 6px;
      text-align: center;
    }
  }

  &__list {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  &__line {
    display: flex;
    align-items: baseline;
    gap: 12px;
    min-height: 46px;
    padding: 12px 4px;
    border-bottom: 1px solid $pd-light-line-soft;
    font-variant-numeric: tabular-nums;
  }

  // El número con su signo, alineado a la derecha de una columna fija: los renglones quedan encolumnados.
  &__amount {
    flex: none;
    min-width: 64px;
    color: $pd-gold-ink;
    font-weight: 700;
    font-size: 15px;
    text-align: right;
    white-space: nowrap;

    &--neg {
      color: $pd-ink-2;
    }
  }

  &__spark {
    margin-left: 0.18em;
    font-style: normal;
    font-size: 0.78em;
  }

  &__label {
    flex: 1;
    min-width: 0;
    color: $pd-ink;
    font-weight: 400;
    font-size: 15px;
    line-height: 1.35;
    overflow-wrap: anywhere;
  }

  &__total {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    margin: 0;
    padding: 14px 4px 2px;
    color: $pd-ink;
    font-weight: 600;
    font-size: 15px;
    font-variant-numeric: tabular-nums;

    strong {
      color: $pd-gold-ink;
      font-weight: 700;
      font-size: 17px;
    }
  }

  &__state-text {
    margin: 0;
    color: $pd-ink-2;
    font-weight: 400;
    font-size: 15px;
    line-height: 1.45;
  }

  &__retry {
    min-height: 44px;
    padding: 0 24px;
    border: 0;
    border-radius: 10px;
    background: $pd-btn-b;
    color: #fff;
    font-family: 'Geologica', sans-serif;
    font-weight: 600;
    font-size: 15px;
    letter-spacing: 0.3px;
    cursor: pointer;

    &:focus-visible {
      outline: 2px solid $pd-terra-ink;
      outline-offset: 2px;
    }
  }

  // Esqueleto de la carga (sin animación, como el del panel).
  &__ghost {
    display: block;
    height: 18px;
    margin: 14px 4px;
    border-radius: 9px;
    background: $pd-light-line-soft;

    &:nth-child(odd) {
      width: 62%;
    }
  }

  // Solo para el lector de pantalla: el mismo bloque de reglas que `.novelty-dot__sr`.
  &__sr {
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
}
</style>
