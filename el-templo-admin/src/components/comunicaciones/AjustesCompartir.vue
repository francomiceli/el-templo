<!-- Bloque "Compartir: grupo de prueba" de los Ajustes de Comunicaciones
     (Fase 227, plan 18, D-14 a D-17, UI-SPEC D).
     Mientras compartir esté en prueba, solo los alumnos de la lista lo ven; el
     interruptor «Abrir compartir a todos los alumnos» lo abre a todos y es su
     propio guardado (con confirmación en los dos sentidos). La invitación a un
     amigo funciona para todos siempre (D-14). Es a medida de compartir: no hay
     pantalla genérica de funciones en prueba (D-17).

     Todos los textos viven en `utils/share-test-group.ts`. El servidor decide
     quién puede guardar (dueño y admin; 403 al resto) y rechaza con 400 los ids
     que no son alumnos del gimnasio: su mensaje se muestra tal cual.

     El buscador es el de «Alumnos» de DarAuraCard.vue, pero SIN filtrar por
     estado «activo»: un alumno de prueba puede no tener membresía activa. -->
<template>
  <q-card flat bordered data-test="ajustes-compartir">
    <q-card-section>
      <div class="text-subtitle1 text-weight-medium q-mb-sm">{{ copy.title }}</div>

      <q-banner dense rounded class="bg-grey-2 text-grey-9 q-mb-md">
        <template #avatar>
          <q-icon name="info" color="primary" />
        </template>
        {{ copy.banner }}
      </q-banner>

      <div v-if="loading" class="row items-center text-grey-7">
        <q-spinner size="18px" class="q-mr-sm" />
        {{ copy.loading }}
      </div>

      <div v-else-if="loadError" class="column items-start q-gutter-sm">
        <div class="text-negative">{{ loadError }}</div>
        <q-btn flat dense color="primary" icon="refresh" :label="copy.retry" @click="loadAccess" />
      </div>

      <div v-else>
        <q-toggle
          :model-value="isOpen"
          :label="copy.toggleLabel"
          color="primary"
          :disable="toggling"
          data-test="ajustes-compartir-toggle"
          @update:model-value="onToggle"
        />
        <div class="text-caption text-grey-8 q-mb-md" data-test="ajustes-compartir-legend">
          {{ isOpen ? copy.legendOn : copy.legendOff }}
        </div>

        <q-select
          v-model="selected"
          :options="options"
          option-value="id"
          option-label="label"
          :label="copy.listLabel"
          :hint="copy.listHint"
          :loading="searching"
          :disable="savingGroup"
          multiple
          use-chips
          use-input
          outlined
          dense
          input-debounce="300"
          data-test="ajustes-compartir-members"
          @filter="onSearch"
        >
          <template #selected-item="scope">
            <q-chip
              removable
              dense
              color="primary"
              text-color="white"
              :tabindex="scope.tabindex"
              @remove="scope.removeAtIndex(scope.index)"
            >
              {{ scope.opt.label }}
            </q-chip>
          </template>
          <template #no-option>
            <q-item>
              <q-item-section class="text-grey">{{ copy.listNoResults }}</q-item-section>
            </q-item>
          </template>
        </q-select>

        <div v-if="selected.length === 0" class="text-grey-7 q-mt-sm">{{ copy.listEmpty }}</div>

        <div class="row justify-end q-mt-md">
          <q-btn
            color="primary"
            unelevated
            no-caps
            :label="copy.saveGroup"
            :loading="savingGroup"
            :disable="!canSaveGroup"
            data-test="ajustes-compartir-save"
            @click="saveGroup"
          />
        </div>
      </div>
    </q-card-section>
  </q-card>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useQuasar } from 'quasar';
import { createLogger } from 'src/utils/logger';
import { extractError } from 'src/utils/extract-error';
import { useMembersApi } from 'src/composables/useMembersApi';
import { useShareSettingsApi } from 'src/composables/useShareSettingsApi';
import type { ShareAccessView } from 'src/composables/useShareSettingsApi';
import {
  SHARE_TEST_GROUP_COPY,
  SHARE_TEST_GROUP_MIN_SEARCH,
  fitsTestGroupLimit,
  memberLabel,
  sameIds,
} from 'src/utils/share-test-group';
import type { TestGroupOption } from 'src/utils/share-test-group';

const SEARCH_LIMIT = 20;

const copy = SHARE_TEST_GROUP_COPY;
const log = createLogger('AjustesCompartir');
const $q = useQuasar();
const shareApi = useShareSettingsApi();
const membersApi = useMembersApi();

const loading = ref(true);
const loadError = ref<string | null>(null);
/** Lo último que guardó el servidor. */
const isOpen = ref(false);
const savedIds = ref<number[]>([]);
/** Lo que se está armando en el selector (no se guarda hasta «Guardar grupo»). */
const selected = ref<TestGroupOption[]>([]);
const options = ref<TestGroupOption[]>([]);
const searching = ref(false);
const toggling = ref(false);
const savingGroup = ref(false);

const selectedIds = computed(() => selected.value.map((m) => m.id));
const canSaveGroup = computed(
  () =>
    !savingGroup.value &&
    !sameIds(selectedIds.value, savedIds.value) &&
    fitsTestGroupLimit(selectedIds.value)
);

function applyView(view: ShareAccessView): void {
  isOpen.value = view.open;
  savedIds.value = view.members.map((m) => m.id);
  selected.value = view.members.map((m) => ({ id: m.id, label: memberLabel(m) }));
}

async function loadAccess(): Promise<void> {
  loading.value = true;
  loadError.value = null;
  try {
    applyView(await shareApi.getShareAccess());
  } catch (err: unknown) {
    const message = extractError(err, copy.loadError);
    log.error('Error loading share access', { error: message });
    loadError.value = message;
    $q.notify({ type: 'negative', message });
  } finally {
    loading.value = false;
  }
}

function onSearch(val: string, update: (fn: () => void) => void): void {
  if (!val || val.trim().length < SHARE_TEST_GROUP_MIN_SEARCH) {
    update(() => {
      options.value = [];
    });
    return;
  }
  searching.value = true;
  membersApi
    .searchMembers(val.trim(), SEARCH_LIMIT)
    .then((members) => {
      update(() => {
        // Sin filtrar por estado: un alumno de prueba puede no tener membresía activa.
        options.value = members.map((m) => ({ id: m.id, label: memberLabel(m) }));
      });
    })
    .catch((err: unknown) => {
      log.error('Error buscando alumnos', {
        error: err instanceof Error ? err.message : 'Error desconocido',
      });
      update(() => {
        options.value = [];
      });
    })
    .finally(() => {
      searching.value = false;
    });
}

function onToggle(next: boolean): void {
  if (toggling.value) return;
  const dialogCopy = next ? copy.confirmOpen : copy.confirmClose;
  // El interruptor sigue en su posición hasta que el servidor confirma.
  $q.dialog({
    title: dialogCopy.title,
    message: dialogCopy.message,
    cancel: { flat: true, label: dialogCopy.cancel, noCaps: true },
    ok: { label: dialogCopy.ok, color: 'primary', noCaps: true, unelevated: true },
    persistent: true,
  }).onOk(() => {
    void saveOpen(next);
  });
}

async function saveOpen(next: boolean): Promise<void> {
  toggling.value = true;
  try {
    const view = await shareApi.updateShareAccess({ open: next });
    // Solo el interruptor: lo que se esté armando en el selector no se pierde.
    isOpen.value = view.open;
    $q.notify({
      type: 'positive',
      message: view.open ? copy.openedNotice : copy.closedNotice,
    });
  } catch (err: unknown) {
    const message = extractError(err, copy.saveError);
    log.error('Error saving share open flag', { open: next, error: message });
    $q.notify({ type: 'negative', message });
  } finally {
    toggling.value = false;
  }
}

async function saveGroup(): Promise<void> {
  if (!canSaveGroup.value) return;
  savingGroup.value = true;
  try {
    const view = await shareApi.updateShareAccess({ userIds: selectedIds.value });
    applyView(view);
    $q.notify({ type: 'positive', message: copy.groupSaved });
  } catch (err: unknown) {
    const message = extractError(err, copy.saveError);
    log.error('Error saving share test group', { error: message });
    $q.notify({ type: 'negative', message });
  } finally {
    savingGroup.value = false;
  }
}

onMounted(() => {
  void loadAccess();
});
onUnmounted(() => {
  shareApi.cleanup();
});
</script>
