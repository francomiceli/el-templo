<!-- Fase 231 (L-01): un número que abre la lista de personas. Siempre un `button`, con foco
     visible y un nombre que dice qué lista abre. El componente que lo usa emite `open-list`
     con la `listKey` que mandó la API. -->
<template>
  <button
    type="button"
    class="com-numero"
    :aria-label="`${name}: ${formatCount(count)}. Ver la lista de personas`"
    data-test="comunidad-abrir-lista"
    @click="emit('open')"
  >
    {{ formatCount(count) }}
  </button>
</template>

<script setup lang="ts">
import { formatCount } from 'src/utils/community-format';

defineProps<{
  count: number;
  /** Qué cuenta el número, para el nombre accesible: "Dan", "Aceptaron el cartel...". */
  name: string;
}>();

const emit = defineEmits<{
  open: [];
}>();
</script>

<style scoped>
.com-numero {
  padding: 0 1px;
  font: inherit;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  color: var(--q-primary);
  cursor: pointer;
  background: none;
  border: 0;
  border-bottom: 1px solid var(--q-primary);
}

.com-numero:hover {
  background: rgba(150, 89, 58, 0.1);
}

.com-numero:focus-visible {
  outline: 2px solid var(--q-primary);
  outline-offset: 2px;
}
</style>
