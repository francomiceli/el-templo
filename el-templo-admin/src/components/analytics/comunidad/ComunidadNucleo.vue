<!-- Fase 231 (plan 09, pregunta 1): "¿Quiénes son el núcleo y qué hacen que el resto no?".
     Cuatro tarjetas (una por grupo) que abren su lista, y la tabla de rasgos entre los que
     dan y los que miran. Textos y orden de 231-MAQUETA-sin-datos.html. Nada se calcula acá:
     porcentajes, diferencias, ajustes y marcas son los de la API. Emite `open-list`. -->
<template>
  <section class="com-nucleo" data-test="comunidad-nucleo">
    <h2 class="text-h6 text-weight-medium q-ma-none">
      ¿Quiénes son el núcleo y qué hacen que el resto no?
    </h2>
    <p class="com-bajada q-mt-xs">
      <b>{{ formatCount(numbers.groups.attended.current) }} alumnos vinieron</b> al menos una vez{{
        place
      }}
      en la quincena. Cada uno está en un solo grupo. Tocá un grupo para ver los nombres.
    </p>

    <div class="com-nucleo__grupos">
      <button
        v-for="item in numbers.groups.items"
        :key="item.key"
        type="button"
        class="com-nucleo__grupo"
        :aria-label="`${item.label}${place}: ${formatCount(item.current.numerator)}. Ver la lista de personas`"
        :data-test="`comunidad-grupo-${item.key}`"
        @click="emit('open-list', item.listKey)"
      >
        <span class="com-nucleo__num">{{ formatCount(item.current.numerator) }}</span>
        <span class="com-nucleo__nombre">{{ item.label }}</span>
        <small>{{ item.definition }}</small>
        <small class="com-nucleo__ant">
          {{ formatPct(item.current.pct) }} de {{ formatCount(item.current.denominator) }}. Quincena
          anterior: {{ formatPct(item.previous.pct) }},
          {{ formatCount(item.previous.numerator) }} de
          {{ formatCount(item.previous.denominator) }}
        </small>
      </button>
    </div>

    <h3 class="text-subtitle1 text-weight-medium q-mb-xs q-mt-lg">
      Qué tienen los que dan y no los que miran
    </h3>
    <p class="com-bajada">
      Comparados entre alumnos que vienen parecido y llevan un tiempo parecido en El Templo. "Se
      sostiene" quiere decir 10 puntos o más de diferencia, para el mismo lado, en las dos
      quincenas. Con menos de 30 personas en un grupo no se compara.
    </p>

    <q-markup-table v-if="numbers.traits.rows.length > 0" flat bordered class="com-tabla">
      <thead>
        <tr>
          <th></th>
          <th class="text-right">Dan<br />sobre {{ formatCount(numbers.traits.gives.current) }}</th>
          <th class="text-right">
            Miran<br />sobre {{ formatCount(numbers.traits.watches.current) }}
          </th>
          <th class="text-right">
            Quincena anterior<br />dan {{ formatCount(numbers.traits.gives.previous) }}, miran
            {{ formatCount(numbers.traits.watches.previous) }}
          </th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="row in numbers.traits.rows"
          :key="row.key"
          :class="{ 'com-apagada': row.mark.code !== 'sustained' }"
          data-test="comunidad-rasgo"
        >
          <td class="text-left">
            {{ row.label }}
            <template v-if="row.current.excluded > 0">
              <br />
              <small data-test="comunidad-rasgo-afuera"
                >{{ formatCount(row.current.excluded) }} de los que dan quedan afuera: no hay con
                quién compararlos</small
              >
            </template>
          </td>
          <td class="text-right">{{ formatPct(row.current.group.pct) }}</td>
          <td class="text-right">{{ formatPct(row.current.rest.pct) }}</td>
          <td class="text-right">
            {{ formatPct(row.previous.group.pct) }} contra {{ formatPct(row.previous.rest.pct) }}
          </td>
          <td class="text-left"><ComunidadMarca :mark="row.mark" /></td>
        </tr>
      </tbody>
    </q-markup-table>
    <p v-else class="com-bajada" data-test="comunidad-rasgos-vacio">
      No hay gente suficiente para comparar.
    </p>

    <p class="text-caption text-grey-7 q-mt-sm q-mb-none" data-test="comunidad-estado-actual">
      {{ numbers.currentStateNote }}
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { CommunityNumbers } from 'src/types/community-analytics';
import { formatCount, formatPct } from 'src/utils/community-format';
import ComunidadMarca from './ComunidadMarca.vue';

const props = defineProps<{
  numbers: CommunityNumbers;
}>();

const emit = defineEmits<{
  'open-list': [listKey: string];
}>();

/** " en Calle Ejemplo 123" cuando hay una sede elegida; vacío con "Todas". */
const place = computed(() =>
  props.numbers.scope.branchName ? ` en ${props.numbers.scope.branchName}` : ''
);
</script>

<style scoped lang="scss">
@import 'src/css/comunidad-analiticas';

@include com-tabla;
@include com-textos;

.com-nucleo__grupos {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  overflow: hidden;
  border: 1px solid rgba($com-ink, 0.2);
  border-radius: 4px;
}

.com-nucleo__grupo {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 16px;
  font: inherit;
  color: inherit;
  text-align: left;
  cursor: pointer;
  background: none;
  border: 0;
  border-left: 1px solid rgba($com-ink, 0.2);
}

.com-nucleo__grupo:first-child {
  border-left: 0;
}

.com-nucleo__grupo:hover {
  background: rgba($com-primary, 0.08);
}

.com-nucleo__grupo:focus-visible {
  outline: 2px solid $com-primary;
  outline-offset: -2px;
}

.com-nucleo__num {
  font-size: 32px;
  font-weight: 500;
  line-height: 1.15;
  color: $com-primary;
}

.com-nucleo__nombre {
  font-size: 15px;
  font-weight: 500;
}

.com-nucleo__grupo small {
  font-size: 13px;
  color: $com-muted;
}

.com-nucleo__ant {
  margin-top: auto;
  padding-top: 8px;
}

@media (max-width: 860px) {
  .com-nucleo__grupos {
    grid-template-columns: 1fr 1fr;
  }

  .com-nucleo__grupo:nth-child(3) {
    border-left: 0;
  }

  .com-nucleo__grupo:nth-child(n + 3) {
    border-top: 1px solid rgba($com-ink, 0.2);
  }
}
</style>
