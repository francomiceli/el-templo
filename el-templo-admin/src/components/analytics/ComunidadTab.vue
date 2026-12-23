<template>
  <div data-test="comunidad-tab">
    <div class="row items-center q-gutter-sm q-mb-md">
      <q-select
        :model-value="selectedQuincena"
        :options="quincenaOptions"
        label="Quincena"
        dense
        outlined
        emit-value
        map-options
        style="min-width: 240px"
        :disable="quincenaOptions.length === 0"
        data-test="comunidad-quincena"
        @update:model-value="onQuincenaChange"
      />
      <q-space />
      <q-btn
        outline
        no-caps
        icon="download"
        label="Descargar números"
        :disable="status !== 'ready'"
        data-test="comunidad-descargar"
        @click="downloadNumbers"
      />
    </div>

    <div v-if="status === 'loading'" class="q-pa-md" data-test="comunidad-cargando">
      <q-skeleton type="rect" height="120px" class="q-mb-md" />
      <q-skeleton type="rect" height="300px" class="q-mb-md" />
      <q-skeleton type="rect" height="200px" />
    </div>

    <div
      v-else-if="status === 'needs-branch'"
      class="text-center q-pa-xl text-grey-8"
      data-test="comunidad-elegir-sede"
    >
      <q-icon name="storefront" size="md" class="q-mb-sm" />
      <div>{{ errorMessage }}</div>
    </div>

    <div
      v-else-if="status === 'error'"
      class="text-center q-pa-xl text-negative"
      data-test="comunidad-error"
    >
      <q-icon name="error_outline" size="md" class="q-mb-sm" />
      <div>No pudimos cargar los números de la comunidad. {{ errorMessage }}</div>
      <q-btn
        flat
        no-caps
        color="primary"
        icon="refresh"
        label="Probar de nuevo"
        class="q-mt-sm"
        @click="load"
      />
    </div>

    <template v-else-if="numbers && shownFilters">
      <ComunidadNucleo :numbers="numbers" @open-list="openList" />
      <ComunidadAUnPaso class="q-mt-xl" :numbers="numbers" @open-list="openList" />
      <ComunidadVuelta class="q-mt-xl" :numbers="numbers" />
      <ComunidadEmbudos class="q-mt-xl" :numbers="numbers" />
      <ComunidadCortes class="q-mt-xl" :numbers="numbers" @open-list="openList" />

      <ComunidadPersonasPanel
        v-model="panelOpen"
        :list-key="panelListKey"
        :filters="shownFilters"
      />
    </template>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue';
import axios from 'axios';
import { useCommunityAnalyticsApi } from 'src/composables/useCommunityAnalyticsApi';
import type { CommunityFilters, CommunityNumbers } from 'src/types/community-analytics';
import { downloadBlob } from 'src/utils/download-blob';
import { isExpectedClientError } from 'src/utils/extract-error';
import { createLogger } from 'src/utils/logger';
import ComunidadNucleo from 'src/components/analytics/comunidad/ComunidadNucleo.vue';
import ComunidadAUnPaso from 'src/components/analytics/comunidad/ComunidadAUnPaso.vue';
import ComunidadVuelta from 'src/components/analytics/comunidad/ComunidadVuelta.vue';
import ComunidadEmbudos from 'src/components/analytics/comunidad/ComunidadEmbudos.vue';
import ComunidadCortes from 'src/components/analytics/comunidad/ComunidadCortes.vue';
import ComunidadPersonasPanel from 'src/components/analytics/comunidad/ComunidadPersonasPanel.vue';

const log = createLogger('ComunidadTab');
const communityApi = useCommunityAnalyticsApi();

const props = withDefaults(
  defineProps<{
    branchId?: number;
    country?: 'AR' | 'ES';
    /**
     * Falso mientras la página recalcula las sedes del país elegido: la sede puede
     * cambiar una vez más, y recién ahí conviene pedir los números (un pedido, no dos).
     */
    scopeReady?: boolean;
  }>(),
  { branchId: undefined, country: undefined, scopeReady: true }
);

type Status = 'loading' | 'ready' | 'error' | 'needs-branch';

const BRANCH_REQUIRED = 'BRANCH_REQUIRED';
const GENERIC_ERROR = 'Probá de nuevo en un momento.';

const status = ref<Status>('loading');
const errorMessage = ref('');
/** La respuesta tal como llegó: es lo que se ve y lo que baja "Descargar números". */
const numbers = ref<CommunityNumbers | null>(null);
/** Los filtros exactos con los que se pidieron los números que se están viendo. */
const shownFilters = ref<CommunityFilters | null>(null);
const selectedQuincena = ref<string | undefined>(undefined);
const quincenaOptions = ref<{ label: string; value: string }[]>([]);

const panelOpen = ref(false);
const panelListKey = ref<string | null>(null);

/** Descarta las respuestas de pedidos viejos (cambio de sede, país o quincena). */
let loadSeq = 0;
/** Sede y país del último pedido: evita pedir de nuevo lo mismo. */
let requestedKey: string | null = null;

function scopeKey(): string {
  return `${props.branchId ?? 'todas'}|${props.country ?? 'sin-pais'}`;
}

function closePanel(): void {
  panelOpen.value = false;
  panelListKey.value = null;
}

function openList(listKey: string): void {
  panelListKey.value = listKey;
  panelOpen.value = true;
}

/** Un 400 que no es por la sede: la quincena elegida no existe en el alcance nuevo. */
function isInvalidQuincena(err: unknown): boolean {
  return (
    axios.isAxiosError(err) &&
    err.response?.status === 400 &&
    err.response.data?.code !== BRANCH_REQUIRED
  );
}

/** El mensaje de la API cuando falta elegir sede; `null` si el error es otro. */
function branchRequiredMessage(err: unknown): string | null {
  if (!axios.isAxiosError(err) || err.response?.data?.code !== BRANCH_REQUIRED) return null;
  const message = err.response.data.message;
  return typeof message === 'string' ? message : 'Elegí una sede para ver esta información';
}

/** Solo el mensaje que mandó la API; los de red o de tiempo vienen en inglés. */
function apiMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const message = err.response?.data?.message;
    if (typeof message === 'string') return message;
  }
  return GENERIC_ERROR;
}

async function load(): Promise<void> {
  const seq = ++loadSeq;
  // El pedido anterior ya no importa: se aborta y el contador descarta lo que llegue.
  communityApi.cleanup();
  closePanel();
  status.value = 'loading';
  requestedKey = scopeKey();

  const scope: CommunityFilters = { branchId: props.branchId, country: props.country };
  let filters: CommunityFilters = { ...scope, quincena: selectedQuincena.value };
  try {
    let result: CommunityNumbers;
    try {
      result = await communityApi.getNumbers(filters);
    } catch (err: unknown) {
      if (seq !== loadSeq) return;
      // La quincena que se venía mirando no existe en esta sede o país: la última.
      if (filters.quincena === undefined || !isInvalidQuincena(err)) throw err;
      filters = { ...scope };
      result = await communityApi.getNumbers(filters);
    }
    if (seq !== loadSeq) return;
    numbers.value = result;
    // La quincena que se ve es la que respondió la API; es la que se manda al panel.
    shownFilters.value = { ...filters, quincena: result.quincena.start };
    selectedQuincena.value = result.quincena.start;
    quincenaOptions.value = result.options.map((q) => ({ label: q.label, value: q.start }));
    status.value = 'ready';
  } catch (err: unknown) {
    // Un pedido cancelado (cambio de filtros o pantalla cerrada) no es un error.
    if (seq !== loadSeq || axios.isCancel(err)) return;
    numbers.value = null;
    shownFilters.value = null;
    const needsBranch = branchRequiredMessage(err);
    if (needsBranch !== null) {
      // Repetir el pedido daría lo mismo: se espera a que elijan una sede.
      errorMessage.value = needsBranch;
      status.value = 'needs-branch';
      return;
    }
    if (!isExpectedClientError(err)) {
      log.error('Error cargando los números de Comunidad', {
        error: err instanceof Error ? err.message : 'error desconocido',
      });
    }
    errorMessage.value = apiMessage(err);
    status.value = 'error';
  }
}

function onQuincenaChange(value: string): void {
  selectedQuincena.value = value;
  void load();
}

/** Baja la respuesta que se está viendo, sin volver a pedirla ni agregarle nada. */
function downloadNumbers(): void {
  const current = numbers.value;
  if (status.value !== 'ready' || current === null) return;
  const branchPart = current.scope.branchId !== null ? `sede-${current.scope.branchId}` : 'todas';
  const countryPart = current.scope.country ?? 'todos';
  const filename = `comunidad-${current.quincena.start}-${branchPart}-${countryPart}.json`;
  downloadBlob(
    new Blob([JSON.stringify(current, null, 2)], { type: 'application/json' }),
    filename
  );
}

watch(
  () => [props.branchId, props.country, props.scopeReady] as const,
  () => {
    if (!props.scopeReady) {
      // La página está recalculando las sedes: lo que se pidió para otro alcance ya
      // no vale. Se deja todo en espera y se pide una sola vez al terminar.
      if (requestedKey !== scopeKey()) {
        loadSeq++;
        communityApi.cleanup();
        closePanel();
        status.value = 'loading';
        requestedKey = null;
      }
      return;
    }
    if (requestedKey === scopeKey()) return;
    void load();
  },
  { immediate: true }
);

onBeforeUnmount(() => {
  loadSeq++;
  communityApi.cleanup();
});
</script>
