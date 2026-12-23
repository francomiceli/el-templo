<!-- Fase 231 (plan 09, pregunta 4): "¿En qué paso se pierde la gente?". Regalar Aura y mirar la
     lista de la clase (se cuentan por asistencia), Compartir (por persona, D-22) y Encuentros
     (una tabla por encuentro). Cada paso se cuenta sobre el anterior; la fila marcada
     (`worst`) es donde se pierde más. Los pasos sin medir dicen "Sin medir" y su razón (P-03). -->
<template>
  <section class="com-embudos" data-test="comunidad-embudos">
    <h2 class="text-h6 text-weight-medium q-ma-none">¿En qué paso se pierde la gente?</h2>
    <p class="com-bajada q-mt-xs">
      Cada paso se cuenta sobre los que llegaron al anterior. La fila marcada es donde se pierden
      más.
    </p>

    <h3 class="text-subtitle1 text-weight-medium q-mb-xs q-mt-lg">Regalar Aura</h3>
    <p class="com-bajada">
      Se cuenta por asistencia, no por persona: cada clase es una oportunidad de regalar.
    </p>
    <q-markup-table flat bordered class="com-tabla" data-test="comunidad-embudo-aura">
      <thead>
        <tr>
          <th class="text-left">Paso</th>
          <th class="text-right">Todas</th>
          <th class="text-right">Se pierden</th>
          <th class="text-right">Por QR</th>
          <th class="text-right">Tomada a mano</th>
          <th class="text-right">Wellhub</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="step in numbers.giftFunnel.steps"
          :key="step.key"
          :class="{ 'com-peor': step.worst }"
          data-test="comunidad-embudo-aura-fila"
        >
          <td class="text-left">
            {{ step.label }}
            <span v-if="step.worst" class="com-solo-lector">(donde se pierden más)</span>
          </td>
          <template v-if="step.measured">
            <td class="text-right"><ComunidadPaso :value="step.all" /></td>
            <td class="text-right">{{ step.lost === null ? '' : formatCount(step.lost) }}</td>
            <td class="text-right"><ComunidadPaso :value="step.qr" /></td>
            <td class="text-right"><ComunidadPaso :value="step.manual" /></td>
            <td class="text-right"><ComunidadPaso :value="step.wellhub" /></td>
          </template>
          <td v-else colspan="5" class="text-left"><ComunidadMarca :reason="step.reason" /></td>
        </tr>
      </tbody>
    </q-markup-table>
    <p class="q-mt-sm q-mb-none" data-test="comunidad-aura-anterior">
      Quincena anterior: regalaron en <ComunidadRatio :ratio="numbers.giftFunnel.previousGave" /> de
      las asistencias que llegaron hasta la app.
    </p>

    <h3 class="text-subtitle1 text-weight-medium q-mb-xs q-mt-lg">Mirar la lista de la clase</h3>
    <q-markup-table flat bordered class="com-tabla" data-test="comunidad-embudo-lista">
      <thead>
        <tr>
          <th class="text-left">Paso</th>
          <th class="text-right">Esta quincena</th>
          <th class="text-right">Se pierden</th>
          <th class="text-right">Quincena anterior</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="step in numbers.listFunnel.steps"
          :key="step.key"
          :class="{ 'com-peor': step.worst }"
          data-test="comunidad-embudo-lista-fila"
        >
          <td class="text-left">
            {{ step.label }}
            <span v-if="step.worst" class="com-solo-lector">(donde se pierden más)</span>
          </td>
          <td class="text-right"><ComunidadPaso :value="step.current" /></td>
          <td class="text-right">{{ step.lost === null ? '' : formatCount(step.lost) }}</td>
          <td class="text-right"><ComunidadPaso :value="step.previous" /></td>
        </tr>
      </tbody>
    </q-markup-table>

    <div class="row q-col-gutter-lg q-mt-none">
      <div class="col-12 col-md-6" data-test="comunidad-embudo-compartir">
        <h3 class="text-subtitle1 text-weight-medium q-mb-xs q-mt-none">Compartir</h3>
        <p class="com-bajada">
          Desde el {{ dayMonthLabel(numbers.shareFunnel.since) }}, por tipo de pieza. Se cuentan
          personas.
        </p>
        <q-markup-table flat bordered class="com-tabla">
          <thead>
            <tr>
              <th class="text-left">Pieza</th>
              <th class="text-right">La vieron</th>
              <th class="text-right">La abrieron</th>
              <th class="text-right">La compartieron</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in numbers.shareFunnel.rows" :key="row.key">
              <td class="text-left">{{ row.label }}</td>
              <td v-for="step in row.steps" :key="step.key" class="text-right">
                <ComunidadPaso v-if="step.measured" :value="step.value" />
                <ComunidadMarca v-else :reason="step.reason" />
              </td>
            </tr>
          </tbody>
        </q-markup-table>
      </div>

      <div class="col-12 col-md-6" data-test="comunidad-embudo-encuentros">
        <template v-if="numbers.encuentros.rows.length > 0">
          <div
            v-for="(row, index) in numbers.encuentros.rows"
            :key="row.key"
            :class="{ 'q-mt-lg': index > 0 }"
            data-test="comunidad-encuentro"
          >
            <h3 class="text-subtitle1 text-weight-medium q-mb-xs q-mt-none">
              Encuentros: {{ row.title }} del {{ dayMonthLabel(row.date) }}
            </h3>
            <p v-if="row.notNotified !== null" class="com-bajada">
              {{ formatCount(row.notNotified) }} de los anotados no habían recibido el aviso.
            </p>
            <q-markup-table flat bordered class="com-tabla">
              <thead>
                <tr>
                  <th class="text-left">Paso</th>
                  <th class="text-right">Personas</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="step in row.steps" :key="step.key">
                  <td class="text-left">{{ step.label }}</td>
                  <td v-if="step.measured" class="text-right">
                    <ComunidadPaso :value="step.value" />
                  </td>
                  <td v-else class="text-left"><ComunidadMarca :reason="step.reason" /></td>
                </tr>
              </tbody>
            </q-markup-table>
          </div>
        </template>
        <template v-else>
          <h3 class="text-subtitle1 text-weight-medium q-mb-xs q-mt-none">Encuentros</h3>
          <p class="com-bajada" data-test="comunidad-sin-encuentros">
            No hubo encuentros en esta quincena.
          </p>
        </template>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { CommunityNumbers } from 'src/types/community-analytics';
import { formatCount } from 'src/utils/community-format';
import { dayMonthLabel } from 'src/utils/ymd';
import ComunidadMarca from './ComunidadMarca.vue';
import ComunidadPaso from './ComunidadPaso.vue';
import ComunidadRatio from './ComunidadRatio.vue';

defineProps<{
  numbers: CommunityNumbers;
}>();
</script>

<style scoped lang="scss">
@import 'src/css/comunidad-analiticas';

@include com-tabla;
@include com-textos;
@include com-solo-lector;
</style>
