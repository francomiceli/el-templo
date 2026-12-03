<template>
  <!-- Sketch 051: la sede en un solo botón ("Mario Bravo ▾") que abre una hoja con la lista. Con una sola sede no
       existe. Los nombres (cada calle, "Todas las sedes") llegan de la API, en su orden. -->
  <div v-if="scopes.length > 1" class="olimpo-scopes">
    <button
      type="button"
      class="olimpo-scopes__button"
      aria-haspopup="dialog"
      :aria-expanded="open"
      :aria-label="scopeButtonAria(currentName)"
      @click="open = true"
    >
      <span class="olimpo-scopes__pill">
        <q-icon name="place" size="15px" class="olimpo-scopes__pin" aria-hidden="true" />
        <span class="olimpo-scopes__name">{{ currentName }}</span>
        <q-icon name="expand_more" size="18px" aria-hidden="true" />
      </span>
    </button>
    <OlimpoScopeSheet
      v-model="open"
      :scopes="scopes"
      :selected="selected"
      @select="(key) => emit('select', key)"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { scopeButtonAria } from 'src/constants/agora-copy'
import type { OlimpoScope } from 'src/types/agora'
import OlimpoScopeSheet from './OlimpoScopeSheet.vue'

// Fase 221 plan 17 (D-11, D-12) y sketch 051: el control de sedes. Dibuja lo que manda el servidor, en su orden, y
// no existe con una sola opción.
const props = defineProps<{
  scopes: OlimpoScope[]
  selected: string
}>()

const emit = defineEmits<{
  select: [key: string]
}>()

const open = ref(false)
const currentName = computed(
  () => props.scopes.find((s) => s.key === props.selected)?.name ?? props.scopes[0]?.name ?? '',
)
</script>

<style scoped lang="scss">
@import 'src/css/premium-card';

.olimpo-scopes {
  display: flex;
  min-width: 0;

  &__button {
    @include pd-hit-44;

    display: inline-flex;
    align-items: center;
    min-height: 44px;
    // El margen de -6 achica en 6 px la caja que mide el contenedor: con `max-width: 100%` el botón quedaba 6 px
    // más angosto que su texto y cortaba TODOS los nombres ("Mor…"). Se le devuelven esos 6 px: el nombre entra
    // entero y solo se corta si de verdad no hay lugar en la fila.
    max-width: calc(100% + 6px);
    margin: 0 -6px 0 0;
    padding: 0 6px 0 10px;
    border: 0;
    background: none;
    color: $pd-terra-text-strong;
    font-family: 'Geologica', sans-serif;
    font-weight: 600;
    font-size: 13px;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;

    &:focus-visible {
      outline: 2px solid $pd-terra-text-strong;
      outline-offset: 2px;
    }
  }

  // La pastilla de 32 de alto con borde claro sobre el terracota.
  &__pill {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    max-width: 100%;
    height: 32px;
    padding: 0 6px 0 12px;
    border: 1px solid rgba(246, 220, 192, 0.45);
    border-radius: 999px;
    background: rgba(60, 28, 12, 0.34);
  }

  &__pin {
    opacity: 0.85;
  }

  &__name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}
</style>
