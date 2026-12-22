<!-- Fase 231 (plan 09, pregunta 3): "¿Qué función hace volver y cuál se abandona?".
     Una fila por función. Las que no se miden ocupan las tres columnas con su razón (P-03). -->
<template>
  <section class="com-vuelta" data-test="comunidad-vuelta">
    <h2 class="text-h6 text-weight-medium q-ma-none">
      ¿Qué función hace volver y cuál se abandona?
    </h2>
    <p class="com-bajada q-mt-xs">
      Entre los que vinieron a entrenar las semanas que se comparan, para no confundir dejar la
      función con dejar de venir.
    </p>

    <q-markup-table flat bordered class="com-tabla">
      <thead>
        <tr>
          <th class="text-left">Función</th>
          <th class="text-right">La usaron una semana y la<br />volvieron a usar la siguiente</th>
          <th class="text-right">Quincena anterior</th>
          <th class="text-right">La usaron en la quincena<br />anterior y en esta no</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in numbers.comeback.rows" :key="row.key" data-test="comunidad-vuelta-fila">
          <td class="text-left">{{ row.label }}</td>
          <template v-if="row.measured">
            <td class="text-right"><ComunidadRatio :ratio="row.current" /></td>
            <td class="text-right"><ComunidadRatio :ratio="row.previous" /></td>
            <td class="text-right"><ComunidadRatio :ratio="row.dropped" /></td>
          </template>
          <td v-else colspan="3" class="text-left">
            <ComunidadMarca :reason="row.reason" />
          </td>
        </tr>
      </tbody>
    </q-markup-table>
  </section>
</template>

<script setup lang="ts">
import type { CommunityNumbers } from 'src/types/community-analytics';
import ComunidadMarca from './ComunidadMarca.vue';
import ComunidadRatio from './ComunidadRatio.vue';

defineProps<{
  numbers: CommunityNumbers;
}>();
</script>

<style scoped lang="scss">
@import 'src/css/comunidad-analiticas';

@include com-tabla;
@include com-textos;
</style>
