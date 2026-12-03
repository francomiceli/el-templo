<template>
  <div ref="rootRef" class="olimpo-axes">
    <div
      class="olimpo-axes__group olimpo-axes__group--what"
      role="radiogroup"
      :aria-label="AGORA_COPY.axesWhatAria"
    >
      <button
        v-for="measure in axes.measures"
        :id="`olimpo-axes-what-${measure.key}`"
        :key="measure.key"
        type="button"
        role="radio"
        class="olimpo-axes__option"
        :class="{ 'olimpo-axes__option--on': measure.key === selectedMeasure }"
        :aria-checked="measure.key === selectedMeasure"
        :tabindex="measure.key === selectedMeasure ? 0 : -1"
        @click="emit('select-measure', measure.key)"
        @keydown="onKeydown($event, 'what', measure.key)"
      >
        {{ measure.name }}
      </button>
    </div>
    <div class="olimpo-axes__group" role="radiogroup" :aria-label="AGORA_COPY.axesWhenAria">
      <button
        v-for="item in axes.kinds"
        :id="`olimpo-axes-when-${item.kind}`"
        :key="item.kind"
        type="button"
        role="radio"
        class="olimpo-axes__option"
        :class="{ 'olimpo-axes__option--on': item.kind === selectedKind }"
        :aria-checked="item.kind === selectedKind"
        :tabindex="item.kind === selectedKind ? 0 : -1"
        @click="emit('select-kind', item.kind)"
        @keydown="onKeydown($event, 'when', item.kind)"
      >
        {{ item.name }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { AGORA_COPY } from 'src/constants/agora-copy'
import { rovingIndex } from 'src/utils/olimpo-view'
import type { OlimpoAxes } from 'src/utils/olimpo-view'
import type { OlimpoMeasure, OlimpoPeriodKind } from 'src/types/agora'

// Sketch 051 (dirección D): los dos selectores chicos, qué × cuándo. Presentacional: las opciones y su orden llegan
// de `olimpoAxes` (que las lee de la lista de tablas del servidor) y ningún nombre de tabla está escrito acá. Son
// dos grupos de radio con un solo punto de tabulación cada uno y flechas, Inicio y Fin.
const props = defineProps<{
  axes: OlimpoAxes
  selectedMeasure: OlimpoMeasure
  selectedKind: OlimpoPeriodKind
}>()

const emit = defineEmits<{
  'select-measure': [key: OlimpoMeasure]
  'select-kind': [kind: OlimpoPeriodKind]
}>()

const rootRef = ref<HTMLElement | null>(null)

function onKeydown(event: KeyboardEvent, group: 'what' | 'when', current: string): void {
  if (group === 'what') {
    const index = props.axes.measures.findIndex((m) => m.key === current)
    const target = rovingIndex(index, props.axes.measures.length, event.key)
    const next = target === null ? undefined : props.axes.measures[target]
    if (!next) return
    event.preventDefault()
    emit('select-measure', next.key)
    void nextTick(() => focusOption(`olimpo-axes-what-${next.key}`))
    return
  }
  const index = props.axes.kinds.findIndex((k) => k.kind === current)
  const target = rovingIndex(index, props.axes.kinds.length, event.key)
  const next = target === null ? undefined : props.axes.kinds[target]
  if (!next) return
  event.preventDefault()
  emit('select-kind', next.kind)
  void nextTick(() => focusOption(`olimpo-axes-when-${next.kind}`))
}

function focusOption(id: string): void {
  rootRef.value?.querySelector<HTMLElement>(`[id="${id}"]`)?.focus()
}
</script>

<style scoped lang="scss">
@import 'src/css/premium-card';

.olimpo-axes {
  display: flex;
  gap: 8px;
  margin-top: 2px;

  // Pista oscura sobre el terracota; el borde va como sombra interior para que la pista mida 44 de alto.
  &__group {
    display: flex;
    flex: 1;
    min-width: 0;
    padding: 3px;
    border-radius: 11px;
    background: rgba(60, 28, 12, 0.38);
    box-shadow: inset 0 0 0 1px rgba(246, 220, 192, 0.22);

    // "Sumada / Recibida" tiene la palabra más larga: un poco más de lugar.
    &--what {
      flex: 1.25;
    }
  }

  &__option {
    flex: 1;
    min-width: 0;
    height: 38px;
    padding: 0 4px;
    border: 0;
    border-radius: 8px;
    background: none;
    color: $pd-terra-text;
    font-family: 'Geologica', sans-serif;
    font-weight: 600;
    font-size: 13px;
    white-space: nowrap;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;

    &:focus-visible {
      outline: 2px solid $pd-terra-text-strong;
      outline-offset: 1px;
    }

    &--on {
      background: $pd-terra-btn-bg;
      color: $pd-btn-b;
      box-shadow: 0 2px 8px rgba(40, 18, 6, 0.3);
    }
  }
}
</style>
