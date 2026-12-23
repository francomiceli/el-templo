<!-- Fase 231 (plan 09, pregunta 5): "¿Cambia según sede, antigüedad, plan o teléfono?".
     Una sola tabla con un separador por dimensión. La comparación "Dan, contra el resto" y la
     marca son las de la API (acá "se sostiene" pide 8 puntos, P-10); donde no hay comparación
     (Son muy pocos) la celda queda vacía. El total de cada fila abre su lista con `open-list`. -->
<template>
  <section class="com-cortes" data-test="comunidad-cortes">
    <h2 class="text-h6 text-weight-medium q-ma-none">
      ¿Cambia según sede, antigüedad, plan o teléfono?
    </h2>
    <p class="com-bajada q-mt-xs">
      Solo alumnos con app. La comparación es contra el resto de los alumnos, entre gente que viene
      parecido y lleva un tiempo parecido. Acá "se sostiene" pide 8 puntos o más, para el mismo
      lado, en las dos quincenas.
    </p>

    <q-markup-table flat bordered class="com-tabla">
      <thead>
        <tr>
          <th></th>
          <th class="text-right">Con app</th>
          <th class="text-right">Dan</th>
          <th class="text-right">Miran</th>
          <th class="text-right">Sin comunidad</th>
          <th class="text-right">Dan, contra<br />el resto</th>
          <th class="text-right">Quincena<br />anterior</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        <template v-for="dimension in numbers.cuts.dimensions" :key="dimension.key">
          <tr class="com-sep" :data-test="`comunidad-corte-${dimension.key}`">
            <th colspan="8" class="text-left">{{ dimension.label }}</th>
          </tr>
          <tr v-if="dimension.note !== null">
            <td colspan="8" class="text-left">
              <small data-test="comunidad-corte-nota">{{ dimension.note }}</small>
            </td>
          </tr>
          <tr
            v-for="row in dimension.rows"
            :key="row.key"
            :class="{ 'com-apagada': row.mark.code !== 'sustained' }"
            data-test="comunidad-corte-fila"
          >
            <td class="text-left">{{ row.label }}</td>
            <td class="text-right">
              <ComunidadNumeroLista
                :count="row.current.total"
                :name="`${dimension.label}, ${row.label}`"
                @open="emit('open-list', row.listKey)"
              />
            </td>
            <td class="text-right"><ComunidadRatio :ratio="row.current.gives" /></td>
            <td class="text-right"><ComunidadRatio :ratio="row.current.watches" /></td>
            <td class="text-right"><ComunidadRatio :ratio="row.current.appOnly" /></td>
            <td class="text-right">{{ versus(row.current.comparison) }}</td>
            <td class="text-right">{{ versus(row.previous.comparison) }}</td>
            <td class="text-left"><ComunidadMarca :mark="row.mark" /></td>
          </tr>
        </template>
      </tbody>
    </q-markup-table>
  </section>
</template>

<script setup lang="ts">
import type { CommunityNumbers, Comparison } from 'src/types/community-analytics';
import { formatPct } from 'src/utils/community-format';
import ComunidadMarca from './ComunidadMarca.vue';
import ComunidadNumeroLista from './ComunidadNumeroLista.vue';
import ComunidadRatio from './ComunidadRatio.vue';

defineProps<{
  numbers: CommunityNumbers;
}>();

const emit = defineEmits<{
  'open-list': [listKey: string];
}>();

/** "12 % contra 18 %" con los dos porcentajes de la API; sin comparación, la celda va vacía. */
function versus(comparison: Comparison | null): string {
  if (comparison === null) return '';
  return `${formatPct(comparison.group.pct)} contra ${formatPct(comparison.rest.pct)}`;
}
</script>

<style scoped lang="scss">
@import 'src/css/comunidad-analiticas';

@include com-tabla;
@include com-textos;
</style>
