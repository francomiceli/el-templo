<!-- Fase 231 (P-04): un porcentaje siempre con su "X de N". Todo viene calculado de la API;
     acá solo se escribe. Sin casos (`pct` null): "sin casos". -->
<template>
  <span class="com-ratio"
    >{{ formatPct(ratio.pct) }}
    <small class="com-ratio__de"
      >{{ formatCount(ratio.numerator) }} de {{ formatCount(ratio.denominator) }}</small
    ></span
  >
</template>

<script setup lang="ts">
import type { Ratio } from 'src/types/community-analytics';
import { formatCount, formatPct } from 'src/utils/community-format';

defineProps<{
  ratio: Ratio;
}>();
</script>

<style scoped>
.com-ratio {
  white-space: nowrap;
}

.com-ratio__de {
  color: #6b6459;
  font-size: 12.5px;
}
</style>
