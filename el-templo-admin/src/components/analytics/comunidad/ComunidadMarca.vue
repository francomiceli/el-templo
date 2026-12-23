<!-- Fase 231 (P-03, D-08, D-12): dos usos.
     - `mark`: la marca que calculó la API ("Se sostiene", "No se sostiene", "Son muy pocos").
       En verde solo si se sostiene.
     - `reason`: lo que no se mide. Dice "Sin medir" y la razón; nunca un 0 ni una celda vacía. -->
<template>
  <span v-if="reason !== undefined" class="com-marca" data-test="comunidad-sin-medir">
    <span class="text-warning text-weight-medium">Sin medir</span>.
    <small class="com-marca__razon">{{ reason }}</small>
  </span>
  <span
    v-else-if="mark"
    class="com-marca text-no-wrap"
    :class="mark.code === 'sustained' ? 'text-positive text-weight-medium' : 'text-grey-7'"
    data-test="comunidad-marca"
    >{{ mark.label }}</span
  >
</template>

<script setup lang="ts">
import type { Mark } from 'src/types/community-analytics';

defineProps<{
  /** Marca de la API. */
  mark?: Mark;
  /** Razón de un paso sin medir (la que mandó la API en `reason`). */
  reason?: string;
}>();
</script>

<style scoped>
.com-marca__razon {
  color: #6b6459;
  font-size: 12.5px;
}
</style>
