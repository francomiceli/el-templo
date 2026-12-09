<!-- Bloque "Instagram de cada sede" de los Ajustes de Comunicaciones
     (Fase 223, plan 05, D-16).
     La cuenta que los alumnos etiquetan cuando comparten y a la que los
     invitados le escriben con su código. Las sedes y sus cuentas salen de la
     API (`/api/admin/share/instagram`): acá no hay nombres ni cantidades
     escritos. Solo el dueño o un admin pueden guardar (el servidor responde
     403 al resto y el motivo se muestra en la fila).

     Mismo patrón que AjustesVentas.vue (card + banner + notify), pero con
     estado de guardado POR FILA: una sede que falla no frena a las demás y
     no se pierde lo tipeado. -->
<template>
  <q-card flat bordered>
    <q-card-section>
      <div class="text-subtitle1 text-weight-medium q-mb-sm">Instagram de cada sede</div>

      <q-banner dense rounded class="bg-grey-2 text-grey-9 q-mb-md">
        <template #avatar>
          <q-icon name="info" color="primary" />
        </template>
        Es la cuenta que los alumnos etiquetan cuando comparten y a la que los invitados le escriben
        con su código. Se escribe sin la arroba. Si una sede no tiene cuenta, la imagen no la
        nombra.
      </q-banner>

      <div v-if="loading" class="row items-center text-grey-7">
        <q-spinner size="18px" class="q-mr-sm" />
        Cargando…
      </div>

      <div v-else-if="loadError" class="column items-start q-gutter-sm">
        <div class="text-negative">{{ loadError }}</div>
        <q-btn flat dense color="primary" icon="refresh" label="Reintentar" @click="loadBranches" />
      </div>

      <div v-else-if="rows.length === 0" class="text-grey-7">No hay sedes activas.</div>

      <div v-else class="column q-gutter-md">
        <div v-for="row in rows" :key="row.branchId" class="row items-start q-col-gutter-sm">
          <div class="col-12 col-sm-4">
            <div class="text-weight-medium">{{ row.name }}</div>
            <div v-if="row.address && row.address !== row.name" class="text-caption text-grey-7">
              {{ row.address }}
            </div>
          </div>
          <div class="col-12 col-sm-8 row items-start no-wrap">
            <q-input
              v-model="row.value"
              label="Cuenta de Instagram"
              prefix="@"
              dense
              outlined
              class="col"
              maxlength="31"
              autocomplete="off"
              :disable="row.saving"
              :error="fieldError(row) !== null"
              :error-message="fieldError(row) ?? undefined"
              :hint="row.isVirtual ? VIRTUAL_HINT : undefined"
              @update:model-value="row.saveError = null"
              @keyup.enter="handleSave(row)"
            />
            <q-btn
              class="q-ml-sm"
              color="primary"
              label="Guardar"
              unelevated
              :loading="row.saving"
              :disable="!canSave(row)"
              @click="handleSave(row)"
            />
          </div>
        </div>
      </div>
    </q-card-section>
  </q-card>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { useQuasar } from 'quasar';
import { createLogger } from 'src/utils/logger';
import { extractError } from 'src/utils/extract-error';
import { cleanInstagramHandle, instagramHandleError } from 'src/utils/instagram-handle';
import { useShareSettingsApi } from 'src/composables/useShareSettingsApi';
import type { BranchInstagram } from 'src/composables/useShareSettingsApi';

interface BranchRow extends BranchInstagram {
  /** Lo que se está tipeando (sin limpiar). */
  value: string;
  saving: boolean;
  /** Motivo del último guardado fallido (lo muestra el campo). */
  saveError: string | null;
}

const VIRTUAL_HINT = 'Sede virtual: la imagen no nombra esta cuenta';

const log = createLogger('AjustesInstagram');
const $q = useQuasar();
const shareApi = useShareSettingsApi();

const rows = ref<BranchRow[]>([]);
const loading = ref(true);
const loadError = ref<string | null>(null);

function toRow(branch: BranchInstagram): BranchRow {
  return { ...branch, value: branch.instagramHandle ?? '', saving: false, saveError: null };
}

function fieldError(row: BranchRow): string | null {
  return instagramHandleError(row.value) ?? row.saveError;
}

function canSave(row: BranchRow): boolean {
  if (row.saving || instagramHandleError(row.value) !== null) return false;
  return cleanInstagramHandle(row.value) !== (row.instagramHandle ?? '');
}

async function loadBranches() {
  loading.value = true;
  loadError.value = null;
  try {
    rows.value = (await shareApi.getBranchInstagram()).map(toRow);
  } catch (err: unknown) {
    const message = extractError(err, 'No se pudieron cargar las cuentas de Instagram');
    log.error('Error loading branch instagram handles', { error: message });
    loadError.value = message;
    $q.notify({ type: 'negative', message });
  } finally {
    loading.value = false;
  }
}

async function handleSave(row: BranchRow) {
  if (!canSave(row)) return;
  row.saving = true;
  row.saveError = null;
  try {
    const saved = await shareApi.updateBranchInstagram(
      row.branchId,
      cleanInstagramHandle(row.value) || null
    );
    row.name = saved.name;
    row.address = saved.address;
    row.isVirtual = saved.isVirtual;
    row.instagramHandle = saved.instagramHandle;
    row.value = saved.instagramHandle ?? '';
    $q.notify({ type: 'positive', message: 'Cuenta de Instagram guardada' });
  } catch (err: unknown) {
    const message = extractError(err, 'No se pudo guardar la cuenta de Instagram');
    log.error('Error saving branch instagram handle', { branchId: row.branchId, error: message });
    row.saveError = message;
    $q.notify({ type: 'negative', message });
  } finally {
    row.saving = false;
  }
}

onMounted(() => {
  void loadBranches();
});
onUnmounted(() => {
  shareApi.cleanup();
});
</script>
