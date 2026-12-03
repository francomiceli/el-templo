<!-- Sketch 048: la fila de arriba de las dos pantallas de detalle de Ágora (el Olimpo y los encuentros): el botón
     "‹ Ágora" que vuelve a la portada. El botón Ágora de la barra de abajo queda marcado porque las dos pantallas
     cuelgan de `/agora`. Vuelve atrás si veníamos de la portada y, si se llegó de afuera (el aviso del lunes),
     reemplaza la pantalla por la portada: no queda una vuelta de más en el historial.
     Sketch 051: `tone="terra"` es el texto blanco sobre el terracota del detalle del Olimpo, y el lugar `end` (a la
     derecha) aloja el botón de sede. Los encuentros lo siguen usando en claro y sin nada a la derecha. -->
<template>
  <div class="agora-detail-header" :class="{ 'agora-detail-header--terra': tone === 'terra' }">
    <button type="button" class="agora-detail-header__back" @click="goBack">
      <q-icon name="chevron_left" size="22px" aria-hidden="true" />{{ AGORA_TAB_LABEL }}
    </button>
    <slot name="end" />
  </div>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'
import { AGORA_TAB_LABEL } from 'src/constants/oraculo-copy'
import { AGORA_PATH, AGORA_ROUTE_NAME } from 'src/utils/nav-tabs'

withDefaults(defineProps<{ tone?: 'light' | 'terra' }>(), { tone: 'light' })

const router = useRouter()

function goBack(): void {
  // vue-router deja en `history.state.back` la ruta anterior.
  const state: unknown = window.history.state
  const previous =
    typeof state === 'object' && state !== null && 'back' in state
      ? (state as { back: unknown }).back
      : null
  if (previous === AGORA_PATH) router.back()
  else void router.replace({ name: AGORA_ROUTE_NAME })
}
</script>

<style scoped lang="scss">
@import 'src/css/quasar.variables.scss';
@import 'src/css/premium-card';

.agora-detail-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 16px;

  &__back {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    min-height: 44px;
    margin: -6px 0 2px -6px;
    padding: 0 10px 0 2px;
    border: 0;
    background: none;
    color: $pd-kicker-ink;
    font-family: 'Geologica', sans-serif;
    font-weight: 600;
    font-size: 14px;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;

    &:focus-visible {
      outline: 2px solid $pd-terra-ink;
      outline-offset: 2px;
    }
  }

  // Sobre el terracota el texto es blanco y el aro de foco también (el de siempre no se ve).
  &--terra &__back {
    color: $pd-terra-text-strong;

    &:focus-visible {
      outline-color: $pd-terra-text-strong;
    }
  }

  // 360: el mismo margen de 14 px que el resto de la pantalla del Olimpo.
  &--terra {
    @media (max-width: 389px) {
      padding: 0 14px;
    }
  }
}
</style>
