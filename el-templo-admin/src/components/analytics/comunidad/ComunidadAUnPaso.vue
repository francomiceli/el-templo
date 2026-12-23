<!-- Fase 231 (plan 09, pregunta 2): "¿Quiénes están a un paso?" y quién cambió de grupo.
     Textos y orden de 231-MAQUETA-sin-datos.html. Las filas que eligieron quedar afuera
     (`aside`) van aparte, bajo su propio separador. Los números abren su lista con
     `open-list`; un cero de la tabla de movimiento no tiene enlace. -->
<template>
  <section class="com-unpaso" data-test="comunidad-a-un-paso">
    <h2 class="text-h6 text-weight-medium q-ma-none">¿Quiénes están a un paso?</h2>
    <p class="com-bajada q-mt-xs">
      Gente que ya viene seguido y a la que le falta poco para participar.
    </p>

    <q-markup-table flat bordered class="com-tabla">
      <thead>
        <tr>
          <th></th>
          <th class="text-right">Personas</th>
          <th class="text-right">Quincena anterior</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in main" :key="row.key" data-test="comunidad-cerca-fila">
          <td class="text-left">
            {{ row.label }}<br />
            <small>{{ row.definition }}</small>
          </td>
          <td class="text-right">
            <ComunidadNumeroLista
              :count="row.current"
              :name="row.label"
              @open="emit('open-list', row.listKey)"
            />
          </td>
          <td class="text-right">{{ formatCount(row.previous) }}</td>
        </tr>
        <template v-if="aside.length > 0">
          <tr class="com-sep">
            <th colspan="3" class="text-left">Aparte: eligieron quedar afuera</th>
          </tr>
          <tr v-for="row in aside" :key="row.key" data-test="comunidad-cerca-fila">
            <td class="text-left">
              {{ row.label }}<br />
              <small>{{ row.definition }}</small>
            </td>
            <td class="text-right">
              <ComunidadNumeroLista
                :count="row.current"
                :name="row.label"
                @open="emit('open-list', row.listKey)"
              />
            </td>
            <td class="text-right">{{ formatCount(row.previous) }}</td>
          </tr>
        </template>
      </tbody>
    </q-markup-table>

    <h3 class="text-subtitle1 text-weight-medium q-mb-xs q-mt-lg">Quién cambió de grupo</h3>
    <p class="com-bajada" data-test="comunidad-movimiento-frase">
      <b
        >{{ formatCount(numbers.movement.moved.numerator) }} de
        {{ formatCount(numbers.movement.moved.denominator) }}</b
      >
      ({{ formatPct(numbers.movement.moved.pct) }}) de los que vinieron en las dos quincenas
      cambiaron de grupo. Cada fila muestra dónde estaban antes, y cada columna dónde están ahora.
    </p>

    <q-markup-table flat bordered class="com-tabla">
      <thead>
        <tr>
          <th class="text-left">Antes</th>
          <th v-for="col in columns" :key="col.key" class="text-right">
            Ahora: {{ col.label.toLowerCase() }}
          </th>
          <th class="text-right">Total</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="row in numbers.movement.rows"
          :key="row.key"
          data-test="comunidad-movimiento-fila"
        >
          <td class="text-left">{{ row.label }}</td>
          <td
            v-for="cell in row.cells"
            :key="cell.key"
            class="text-right"
            :class="{ 'com-igual': cell.key === row.key }"
          >
            <ComunidadNumeroLista
              v-if="cell.count > 0"
              :count="cell.count"
              :name="
                cell.key === row.key
                  ? `${row.label}: siguen igual`
                  : `De ${row.label} a ${cell.label}`
              "
              @open="emit('open-list', cell.listKey)"
            />
            <template v-else>0</template>
          </td>
          <td class="text-right">{{ formatCount(row.total) }}</td>
        </tr>
      </tbody>
    </q-markup-table>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { CommunityNumbers } from 'src/types/community-analytics';
import { formatCount, formatPct } from 'src/utils/community-format';
import ComunidadNumeroLista from './ComunidadNumeroLista.vue';

const props = defineProps<{
  numbers: CommunityNumbers;
}>();

const emit = defineEmits<{
  'open-list': [listKey: string];
}>();

const main = computed(() => props.numbers.near.rows.filter((row) => !row.aside));
const aside = computed(() => props.numbers.near.rows.filter((row) => row.aside));

/** Las columnas son los mismos cuatro grupos de la primera fila, en el mismo orden. */
const columns = computed(() => props.numbers.movement.rows[0]?.cells ?? []);
</script>

<style scoped lang="scss">
@import 'src/css/comunidad-analiticas';

@include com-tabla;
@include com-textos;
</style>
