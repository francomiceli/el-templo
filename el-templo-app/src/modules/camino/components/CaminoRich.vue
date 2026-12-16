<template>
  <template v-for="(part, i) in parts" :key="i">
    <b v-if="part.kind === 'bold'">{{ part.value }}</b>
    <span v-else-if="part.kind === 'icon'" class="mi">{{ part.value }}</span>
    <template v-else>{{ part.value }}</template>
  </template>
</template>

<script setup lang="ts">
// Texto con marcas del contenido: `**negrita**` y `[icon:nombre]` (sin v-html).
import { computed } from 'vue'
import { caminoRichParts } from '../camino-content'

const props = defineProps<{ text: string }>()

const parts = computed(() => caminoRichParts(props.text))
</script>

<style lang="scss" scoped>
b {
  font-weight: 500;
  color: var(--cream, #f0e6d6);
}

.mi {
  font-family: 'Material Icons';
  font-weight: normal;
  font-style: normal;
  line-height: 1;
  display: inline-block;
  font-feature-settings: 'liga';
  font-size: 19px;
  color: var(--cream-2, #e3c9a8);
  // En el sketch el ícono es un ítem del flex del paso: 10px de separación menos 4px de margen negativo a cada lado.
  // Acá el texto va en línea: los espacios del texto (unos 4,5px) más este margen dan esos mismos 6px.
  margin: 0 1.5px;
  vertical-align: middle;
}
</style>
