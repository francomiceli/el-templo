<template>
  <div class="olimpo-gate-wrap">
    <!-- El podio vacío de fondo, solo como dibujo: ningún nombre ni puesto, escondido para el lector de pantalla. -->
    <div class="olimpo-gate-wrap__deco" aria-hidden="true">
      <OlimpoPodium :podium="emptyPodium" ghost />
    </div>
    <section class="olimpo-gate" :aria-labelledby="titleId">
      <h3 :id="titleId" class="olimpo-gate__title">{{ view.title }}</h3>
      <p class="olimpo-gate__body">{{ view.body }}</p>
      <button v-if="view.action" type="button" class="olimpo-gate__cta" @click="onGo">
        {{ view.cta }}
      </button>
    </section>
  </div>
</template>

<script setup lang="ts">
import { useId } from 'vue'
import { olimpoPodium } from 'src/utils/olimpo-view'
import type { OlimpoGateView } from 'src/utils/olimpo-view'
import OlimpoPodium from './OlimpoPodium.vue'

// Fase 221 plan 18 (D-17): el cartel de quien no puede ver el Olimpo. El motivo lo manda el servidor y llega ya
// convertido en textos y acción (`olimpoGateView`): acá no se deduce nada. Sin interruptor: el cambio se hace
// en Perfil. Sketch 051: sobre el terracota, con el podio vacío de fondo.
const props = defineProps<{
  view: OlimpoGateView
}>()

const emit = defineEmits<{
  go: [action: 'perfil' | 'planes']
}>()

const titleId = useId()
// Sketch 051: el podio vacío (tres lugares sin nadie) que va de fondo del cartel.
const emptyPodium = olimpoPodium({ rows: [], cut: null, me: null })

function onGo(): void {
  if (props.view.action) emit('go', props.view.action)
}
</script>

<style scoped lang="scss">
@import 'src/css/premium-card';

.olimpo-gate-wrap {
  &__deco {
    margin: 18px 0 0;
  }
}

// El cartel: el mismo fondo oscuro translúcido de la pieza quieta, con el texto claro del terracota.
.olimpo-gate {
  margin: 16px 0 0;
  padding: 20px 18px 18px;
  border: 1px solid rgba(246, 220, 192, 0.26);
  border-radius: 16px;
  background: rgba(40, 18, 7, 0.5);
  text-align: left;

  &__title {
    margin: 0;
    color: $pd-terra-text-strong;
    font-family: 'Montserrat', sans-serif;
    font-weight: 700;
    font-size: 20px;
    line-height: 1.2;
    letter-spacing: -0.01em;
  }

  &__body {
    margin: 8px 0 0;
    color: $pd-terra-text;
    font-family: 'Geologica', sans-serif;
    font-weight: 400;
    font-size: 14.5px;
    line-height: 1.45;
  }

  // El botón de la tarjeta de la portada (`agora-cover__cta`): crema sobre terracota.
  &__cta {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 46px;
    margin: 14px 0 0;
    padding: 0 20px;
    border: 0;
    border-radius: 10px;
    background: $pd-terra-btn-bg;
    color: $pd-btn-b;
    font-family: 'Geologica', sans-serif;
    font-weight: 600;
    font-size: 15px;
    letter-spacing: 0.3px;
    box-shadow: 0 4px 14px rgba(60, 28, 12, 0.3);
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;

    &:focus-visible {
      outline: 2px solid $pd-terra-text-strong;
      outline-offset: 2px;
    }
  }
}
</style>
