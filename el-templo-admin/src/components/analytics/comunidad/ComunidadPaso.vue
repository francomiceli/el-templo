<!-- Fase 231 (P-04, REQ-08): el valor de un paso de un embudo. El primer paso (la base de la
     cuenta) es solo la cantidad; los demás, "X % a de b" sobre el paso anterior. Si el paso
     anterior no tiene a nadie, dice "nadie llega" en lugar de un porcentaje. -->
<template>
  <template v-if="value.ratio === null">{{ formatCount(value.count) }}</template>
  <small v-else-if="value.ratio.denominator === 0" class="com-paso__nadie">nadie llega</small>
  <ComunidadRatio v-else :ratio="value.ratio" />
</template>

<script setup lang="ts">
import type { StepValue } from 'src/types/community-analytics';
import { formatCount } from 'src/utils/community-format';
import ComunidadRatio from './ComunidadRatio.vue';

defineProps<{
  value: StepValue;
}>();
</script>

<style scoped>
.com-paso__nadie {
  color: #6b6459;
  font-size: 12.5px;
}
</style>
