<!-- Historial del Aura que da el gimnasio (2026-12-08), debajo de la card "Dar Aura". Solo dueño y
     admin (lo decide RegalosTab). Cada entrega muestra fecha, cantidad, motivo, quién la dio y sus
     alumnos (los anulados, tachados). "Anular" abre un diálogo con los alumnos que siguen vigentes:
     se puede deshacer toda la entrega o solo a algunos. -->
<template>
  <q-card flat bordered class="q-mb-md" data-test="aura-grants-history">
    <q-card-section>
      <div class="text-subtitle1">Aura que dio el gimnasio</div>
      <div class="text-body2 text-grey-8">
        Las últimas entregas. Si alguna fue un error, anulala y se descuenta.
      </div>
    </q-card-section>

    <q-card-section v-if="state === 'loading'">
      <q-skeleton type="text" />
      <q-skeleton type="text" />
    </q-card-section>

    <q-card-section v-else-if="state === 'error'" data-test="aura-grants-error">
      <div class="text-body2">
        No pudimos cargar las entregas.
        <q-btn flat dense no-caps color="primary" label="Reintentar" @click="load" />
      </div>
    </q-card-section>

    <q-card-section v-else-if="batches.length === 0" data-test="aura-grants-empty">
      <div class="text-body2 text-grey-8">Todavía no diste Aura desde acá.</div>
    </q-card-section>

    <q-list v-else separator>
      <q-item v-for="batch in batches" :key="batch.batchKey" :data-test="`grant-${batch.batchKey}`">
        <q-item-section>
          <q-item-label class="text-weight-medium">
            <span class="text-aura tabular">+{{ batch.amount }}</span>
            · {{ batch.reason }}
          </q-item-label>
          <q-item-label caption>
            {{ dateLabel(batch.createdAt) }}
            <template v-if="batch.grantedBy?.name"> · la cargó {{ batch.grantedBy.name }}</template>
          </q-item-label>
          <div class="q-mt-xs">
            <q-chip
              v-for="r in batch.recipients"
              :key="r.grantId"
              dense
              :color="r.status === 'anulado' ? 'grey-4' : 'grey-2'"
              text-color="grey-9"
              :class="{ 'grant-chip-voided': r.status === 'anulado' }"
            >
              {{ r.name || `Alumno ${r.userId}` }}
              <span v-if="r.status === 'anulado'" class="q-ml-xs">(anulado)</span>
            </q-chip>
          </div>
        </q-item-section>
        <q-item-section side top>
          <q-btn
            v-if="vigentes(batch).length > 0"
            flat
            dense
            no-caps
            color="negative"
            label="Anular"
            :data-test="`grant-anular-${batch.batchKey}`"
            @click="openVoid(batch)"
          />
        </q-item-section>
      </q-item>
    </q-list>

    <!-- Anular -->
    <q-dialog v-model="voidOpen" :persistent="voidBusy">
      <q-card style="min-width: 320px; max-width: 95vw">
        <q-card-section>
          <div class="text-h6">¿Anular esta Aura?</div>
          <div v-if="voidTarget" class="text-body2 text-grey-8 q-mt-xs">
            Elegí a quiénes. A cada uno se le descuentan {{ voidTarget.amount }} de Aura. No se les
            avisa.
          </div>
          <q-option-group
            v-model="voidSelected"
            :options="voidOptions"
            type="checkbox"
            class="q-mt-sm"
            data-test="grant-void-options"
          />
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat no-caps label="Cancelar" :disable="voidBusy" @click="voidOpen = false" />
          <q-btn
            unelevated
            no-caps
            color="negative"
            label="Anular"
            :disable="voidSelected.length === 0"
            :loading="voidBusy"
            data-test="grant-void-confirm"
            @click="confirmVoid"
          />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </q-card>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useQuasar } from 'quasar';
import {
  grantErrorCode,
  grantErrorMessage,
  useAuraGrantsApi,
  type GrantBatch,
} from 'src/composables/useAuraGrantsApi';
import { createLogger } from 'src/utils/logger';

type LoadState = 'loading' | 'ready' | 'error';

const log = createLogger('AuraGrantsHistory');
const $q = useQuasar();
const grantsApi = useAuraGrantsApi();

const state = ref<LoadState>('loading');
const batches = ref<GrantBatch[]>([]);

const voidOpen = ref(false);
const voidBusy = ref(false);
const voidTarget = ref<GrantBatch | null>(null);
const voidSelected = ref<number[]>([]);

const voidOptions = computed(() =>
  (voidTarget.value ? vigentes(voidTarget.value) : []).map((r) => ({
    label: r.name || `Alumno ${r.userId}`,
    value: r.userId,
  }))
);

function vigentes(batch: GrantBatch): GrantBatch['recipients'] {
  return batch.recipients.filter((r) => r.status === 'vigente');
}

function dateLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' });
}

async function load(): Promise<void> {
  state.value = 'loading';
  try {
    batches.value = await grantsApi.listGrants();
    state.value = 'ready';
  } catch (err: unknown) {
    log.error('No se pudo cargar el historial de Aura', {
      error: err instanceof Error ? err.message : 'Error desconocido',
    });
    state.value = 'error';
  }
}

function openVoid(batch: GrantBatch): void {
  voidTarget.value = batch;
  voidSelected.value = vigentes(batch).map((r) => r.userId);
  voidOpen.value = true;
}

async function confirmVoid(): Promise<void> {
  const target = voidTarget.value;
  if (!target || voidSelected.value.length === 0) return;
  // Todos los vigentes tildados = anular la entrega entera (sin lista).
  const all = voidSelected.value.length === vigentes(target).length;
  voidBusy.value = true;
  try {
    await grantsApi.voidGrant(target.batchKey, all ? undefined : voidSelected.value);
    $q.notify({ type: 'positive', message: 'Aura anulada.' });
    voidOpen.value = false;
    await load();
  } catch (err: unknown) {
    if (grantErrorCode(err) === 'AURA_GRANT_YA_ANULADA') {
      $q.notify({ type: 'info', message: 'Esa Aura ya estaba anulada.' });
      voidOpen.value = false;
      await load();
    } else {
      log.error('No se pudo anular el Aura', {
        error: err instanceof Error ? err.message : 'Error desconocido',
      });
      $q.notify({
        type: 'negative',
        message: grantErrorMessage(err, 'No pudimos anular el Aura. Probá de nuevo.'),
      });
    }
  } finally {
    voidBusy.value = false;
  }
}

onMounted(load);

defineExpose({ load });
</script>

<style scoped>
.grant-chip-voided {
  text-decoration: line-through;
}
</style>
