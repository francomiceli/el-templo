<template>
  <section class="olimpo-gate" :aria-labelledby="titleId">
    <q-icon name="groups" size="40px" class="olimpo-gate__icon" aria-hidden="true" />
    <h3 :id="titleId" class="olimpo-gate__title">{{ view.title }}</h3>
    <p class="olimpo-gate__body">{{ view.body }}</p>
    <button v-if="view.action" type="button" class="olimpo-gate__cta" @click="onGo">
      {{ view.cta }}
    </button>
  </section>
</template>

<script setup lang="ts">
import { useId } from 'vue'
import type { OlimpoGateView } from 'src/utils/olimpo-view'

// Fase 221 plan 18 (D-17): el cartel de quien no puede ver el Olimpo. El motivo lo manda el servidor y llega ya
// convertido en textos y acción (`olimpoGateView`): acá no se deduce nada. Sin interruptor: el cambio se hace
// en Perfil.
const props = defineProps<{
  view: OlimpoGateView
}>()

const emit = defineEmits<{
  go: [action: 'perfil' | 'planes']
}>()

const titleId = useId()

function onGo(): void {
  if (props.view.action) emit('go', props.view.action)
}
</script>

<style scoped lang="scss">
@import 'src/css/premium-card';

.olimpo-gate {
  @include pd-surface-light;

  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 32px 24px;
  text-align: center;

  &__icon {
    color: $pd-terra-ink;
  }

  &__title {
    margin: 8px 0 0;
    color: $pd-ink;
    font-family: 'Geologica', sans-serif;
    font-weight: 700;
    font-size: 18px;
    line-height: 1.3;
  }

  &__body {
    max-width: 320px;
    margin: 8px 0 0;
    color: $pd-ink-2;
    font-family: 'Geologica', sans-serif;
    font-weight: 400;
    font-size: 15px;
    line-height: 1.5;
  }

  &__cta {
    @include pd-cta(48px);

    min-width: 160px;
    margin-top: 16px;
    padding: 0 24px;

    &:focus-visible {
      outline: 2px solid $pd-terra-ink;
      outline-offset: 2px;
    }
  }
}
</style>
