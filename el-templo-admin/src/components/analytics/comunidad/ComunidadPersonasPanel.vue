<!-- Fase 231 (plan 09, L-01, REQ-17): panel lateral con las personas detrás de un número de
     Analíticas → Comunidad. La lista llega COMPLETA (sin paginar) de
     `GET /admin/analytics/community/people` con la `listKey` que mandó la API en el número
     tocado. Buscador por nombre sin tildes ni mayúsculas, enlace a la ficha de cada alumno.
     Un contador descarta las respuestas viejas si se cambia de lista, de sede o de quincena con
     un pedido en vuelo (T-231-30). Los nombres se muestran siempre interpolados (T-231-28). -->
<template>
  <q-dialog
    class="com-panel-dialog"
    :model-value="modelValue"
    position="right"
    full-height
    @update:model-value="onToggle"
  >
    <q-card class="com-panel column no-wrap" data-test="comunidad-personas-panel">
      <div class="com-panel__head">
        <div class="row no-wrap items-start q-col-gutter-md">
          <div class="col">
            <h2 class="com-panel__title" data-test="comunidad-personas-title">
              {{ heading }}
            </h2>
            <p v-if="data" class="com-panel__sub text-grey-7">{{ data.subtitle }}</p>
          </div>
          <div class="col-auto">
            <q-btn
              v-close-popup
              outline
              no-caps
              color="primary"
              label="Cerrar"
              data-test="comunidad-personas-cerrar"
            />
          </div>
        </div>
        <q-input
          v-model="search"
          dense
          outlined
          autofocus
          class="q-mt-sm"
          label="Buscar por nombre"
          data-test="comunidad-personas-buscar"
        />
      </div>

      <div class="com-panel__body col">
        <div v-if="loadState === 'loading'" class="q-pa-md" data-test="comunidad-personas-cargando">
          <q-skeleton type="text" />
          <q-skeleton type="text" />
          <q-skeleton type="text" />
        </div>

        <q-banner
          v-else-if="loadState === 'error'"
          rounded
          class="bg-negative text-white q-ma-md"
          data-test="comunidad-personas-error"
        >
          No pudimos cargar la lista. Probá de nuevo en un momento.
          <template #action>
            <q-btn flat no-caps label="Reintentar" @click="load" />
          </template>
        </q-banner>

        <p
          v-else-if="data && data.people.length === 0"
          class="q-pa-md text-grey-7"
          data-test="comunidad-personas-vacia"
        >
          No hay nadie en este grupo.
        </p>

        <p
          v-else-if="data && rows.length === 0"
          class="q-pa-md text-grey-7"
          data-test="comunidad-personas-sin-resultados"
        >
          Nadie con ese nombre.
        </p>

        <table v-else-if="data" class="com-panel__table">
          <thead>
            <tr>
              <th scope="col">Alumno</th>
              <th scope="col">Sede</th>
              <th scope="col" class="text-right">Vino</th>
              <th scope="col">Por qué está acá</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="person in rows" :key="person.userId" data-test="comunidad-personas-fila">
              <td>
                <router-link :to="`/alumnos/${person.userId}`" class="com-panel__link">
                  {{ person.name }}
                </router-link>
              </td>
              <td>{{ person.branchName }}</td>
              <td class="text-right">{{ formatCount(person.attendances) }}</td>
              <td>{{ person.reason }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useCommunityAnalyticsApi } from 'src/composables/useCommunityAnalyticsApi';
import type { CommunityFilters, PeopleList } from 'src/types/community-analytics';
import { formatCount, normalizeText } from 'src/utils/community-format';
import { createLogger } from 'src/utils/logger';

const log = createLogger('ComunidadPersonasPanel');
const communityApi = useCommunityAnalyticsApi();

const props = defineProps<{
  modelValue: boolean;
  /** Clave que mandó la API en el número tocado (`listKey`). */
  listKey: string | null;
  filters: CommunityFilters;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: boolean];
}>();

type LoadState = 'idle' | 'loading' | 'ready' | 'error';

const loadState = ref<LoadState>('idle');
const data = ref<PeopleList | null>(null);
const search = ref('');

const heading = computed(() =>
  data.value ? `${data.value.title}: ${formatCount(data.value.total)}` : 'Personas'
);

/** Toda la lista, filtrada por nombre. Nunca se recorta ni se pagina. */
const rows = computed(() => {
  if (!data.value) return [];
  const needle = normalizeText(search.value.trim());
  if (needle === '') return data.value.people;
  return data.value.people.filter((person) => normalizeText(person.name).includes(needle));
});

let loadSeq = 0;

async function load(): Promise<void> {
  const key = props.listKey;
  if (!key) return;
  const seq = ++loadSeq;
  loadState.value = 'loading';
  data.value = null;
  try {
    const result = await communityApi.getPeople(props.filters, key);
    if (seq !== loadSeq) return;
    data.value = result;
    loadState.value = 'ready';
  } catch (err: unknown) {
    if (seq !== loadSeq) return;
    // Solo el mensaje: la respuesta trae nombres de alumnos y no va al log (T-231-29).
    log.error('No se pudo cargar la lista de personas', {
      listKey: key,
      error: err instanceof Error ? err.message : 'error desconocido',
    });
    loadState.value = 'error';
  }
}

watch(
  () =>
    [
      props.modelValue,
      props.listKey,
      props.filters.branchId,
      props.filters.country,
      props.filters.quincena,
    ] as const,
  ([open]) => {
    if (open && props.listKey) {
      search.value = '';
      void load();
    } else {
      // Cierra: se descarta lo que venga en vuelo y la próxima apertura arranca limpia.
      loadSeq++;
      data.value = null;
      search.value = '';
      loadState.value = 'idle';
    }
  },
  { immediate: true }
);

onBeforeUnmount(() => {
  loadSeq++;
  communityApi.cleanup();
});

function onToggle(value: boolean): void {
  emit('update:modelValue', value);
}
</script>

<style scoped>
.com-panel {
  width: 680px;
  max-width: 100vw;
  height: 100vh;
  max-height: 100vh;
  border-radius: 0;
}

.com-panel__head {
  padding: 20px 24px 12px;
  border-bottom: 1px solid rgba(61, 55, 50, 0.2);
}

.com-panel__title {
  margin: 0;
  font-size: 18px;
  font-weight: 500;
  line-height: 1.3;
}

.com-panel__sub {
  margin: 4px 0 0;
}

.com-panel__body {
  overflow: auto;
}

.com-panel__table {
  width: 100%;
  border-collapse: collapse;
  font-variant-numeric: tabular-nums;
}

.com-panel__table th,
.com-panel__table td {
  padding: 9px 14px;
  text-align: left;
  border-top: 1px solid rgba(61, 55, 50, 0.15);
}

.com-panel__table th {
  position: sticky;
  top: 0;
  z-index: 1;
  font-size: 12px;
  font-weight: 500;
  color: #6b6459;
  background: #e9e2d6;
  border-top: 0;
}

.com-panel__table .text-right {
  text-align: right;
}

.com-panel__link {
  color: var(--q-primary);
  font-weight: 500;
}

.com-panel__link:focus-visible {
  outline: 2px solid var(--q-primary);
  outline-offset: 2px;
}
</style>

<!-- Sin `scoped`: el diálogo se dibuja fuera de este componente. Quasar le deja 24 px arriba y
     abajo, y el panel va de borde a borde. -->
<style>
.com-panel-dialog .q-dialog__inner {
  padding-top: 0;
  padding-bottom: 0;
}

.com-panel-dialog .q-dialog__inner > .com-panel {
  max-height: 100vh;
}
</style>
