<template>
  <div class="olimpo-period" role="group" :aria-label="view.groupAria">
    <button
      type="button"
      class="olimpo-period__arrow"
      :aria-label="view.prevAria"
      :disabled="view.prev === null"
      @click="onPrev"
    >
      <q-icon name="chevron_left" size="24px" />
    </button>
    <div class="olimpo-period__center" aria-live="polite">
      <span class="olimpo-period__title">{{ view.title }}</span>
      <span class="olimpo-period__dates">{{ view.dates }}</span>
    </div>
    <button
      type="button"
      class="olimpo-period__arrow"
      :aria-label="view.nextAria"
      :disabled="view.next === null"
      @click="onNext"
    >
      <q-icon name="chevron_right" size="24px" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { periodBarView } from 'src/utils/olimpo-view'
import type { OlimpoPeriod, OlimpoPeriodKey, OlimpoPeriodKind } from 'src/types/agora'

// Fase 221 plan 17 (D-16, D-29): selector de período del Olimpo. Presentacional: el tipo de período (`kind`)
// lo manda la tabla elegida; los textos y las fechas salen de `periodBarView` y las fechas las manda el servidor.
// Con `periods` vacío (todavía no llegaron) se dibuja igual, con las fechas en blanco.
const props = defineProps<{
  kind: OlimpoPeriodKind
  periods: OlimpoPeriod[] | null
  selected: OlimpoPeriodKey
}>()

const emit = defineEmits<{
  select: [key: OlimpoPeriodKey]
}>()

const view = computed(() => periodBarView(props.kind, props.periods, props.selected))

function onPrev(): void {
  if (view.value.prev !== null) emit('select', view.value.prev)
}

function onNext(): void {
  if (view.value.next !== null) emit('select', view.value.next)
}
</script>

<style scoped lang="scss">
@import 'src/css/premium-card';

.olimpo-period {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 44px;
  margin: 0 -8px;

  &__arrow {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 0;
    background: none;
    color: $pd-kicker-ink;
    cursor: pointer;

    &:disabled {
      color: $pd-light-edge;
      cursor: default;
    }

    &:focus-visible {
      outline: 2px solid $pd-terra-ink;
      outline-offset: -4px;
      border-radius: 12px;
    }
  }

  &__center {
    display: flex;
    flex-direction: column;
    align-items: center;
    min-width: 0;
    text-align: center;
  }

  &__title {
    color: $pd-ink;
    font-family: 'Geologica', sans-serif;
    font-weight: 700;
    font-size: 15px;
    line-height: 1.3;
  }

  &__dates {
    color: $pd-ink-2;
    font-family: 'Geologica', sans-serif;
    font-weight: 400;
    font-size: 13px;
    line-height: 1.3;
  }
}
</style>
