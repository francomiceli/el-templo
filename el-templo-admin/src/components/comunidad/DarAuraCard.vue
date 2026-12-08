<!-- Card "Dar Aura" de la pestaña Aura de Comunidad (2026-12-08). Solo dueño y admin (lo decide
     RegalosTab). Elige uno o varios alumnos ACTIVOS, una cantidad y un motivo escrito a mano. El
     alumno ve que se la dio el gimnasio, nunca quién del staff la cargó. Emite `granted` al
     terminar para que el historial se refresque. -->
<template>
  <q-card flat bordered class="q-mb-md" data-test="dar-aura-card">
    <q-card-section>
      <div class="text-subtitle1">Dar Aura</div>
      <div class="text-body2 text-grey-8">
        Sumale Aura a uno o varios alumnos activos. Les llega como un regalo de {{ GYM_NAME }}, sin
        tu nombre.
      </div>

      <q-select
        v-model="selected"
        :options="options"
        option-value="id"
        option-label="label"
        label="Alumnos"
        hint="Buscá por nombre o DNI (al menos 2 letras) y sumá los que quieras"
        :loading="searching"
        :disable="submitting"
        multiple
        use-chips
        use-input
        outlined
        dense
        class="q-mt-md"
        input-debounce="300"
        data-test="dar-aura-members"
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
            <q-item-section class="text-grey">No se encontró ningún alumno activo</q-item-section>
          </q-item>
        </template>
      </q-select>

      <div class="row q-col-gutter-md q-mt-none">
        <div class="col-12 col-sm-4">
          <q-input
            v-model.number="amount"
            type="number"
            label="Cantidad de Aura"
            hint="Por alumno"
            outlined
            dense
            min="1"
            step="1"
            :disable="submitting"
            :rules="[amountRule]"
            lazy-rules
            data-test="dar-aura-amount"
          />
        </div>
        <div class="col-12 col-sm-8">
          <q-input
            v-model="reason"
            type="textarea"
            label="Motivo"
            outlined
            dense
            autogrow
            counter
            :maxlength="GRANT_LIMITS.maxReason"
            :disable="submitting"
            :rules="[reasonRule]"
            lazy-rules
            data-test="dar-aura-reason"
          />
        </div>
      </div>

      <div v-if="previewTitle" class="text-body2 text-grey-8 q-mt-sm" data-test="dar-aura-preview">
        Así lo ve el alumno: «{{ previewTitle }}» · Motivo: {{ previewReason }}
      </div>
    </q-card-section>

    <q-card-actions align="right">
      <q-btn
        unelevated
        no-caps
        color="primary"
        label="Dar Aura"
        :disable="!canSubmit"
        :loading="submitting"
        data-test="dar-aura-submit"
        @click="confirm"
      />
    </q-card-actions>
  </q-card>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useQuasar } from 'quasar';
import {
  GRANT_LIMITS,
  grantErrorMessage,
  grantInvalidMemberIds,
  useAuraGrantsApi,
} from 'src/composables/useAuraGrantsApi';
import { useMembersApi } from 'src/composables/useMembersApi';
import { createLogger } from 'src/utils/logger';

interface MemberOption {
  id: number;
  label: string;
}

/** Nombre con el que el alumno ve al gimnasio (el servidor usa el nombre del gimnasio). */
const GYM_NAME = 'El Templo';
const MIN_SEARCH_CHARS = 2;
const SEARCH_LIMIT = 20;

const emit = defineEmits<{ granted: [] }>();

const log = createLogger('DarAuraCard');
const $q = useQuasar();
const grantsApi = useAuraGrantsApi();
const membersApi = useMembersApi();

const selected = ref<MemberOption[]>([]);
const options = ref<MemberOption[]>([]);
const searching = ref(false);
const amount = ref<number | string | null>(null);
const reason = ref('');
const submitting = ref(false);

/** Mismo recorte que el servidor: sin espacios de más. */
const cleanReason = computed(() => reason.value.trim().replace(/\s+/g, ' '));

function isValidAmount(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= GRANT_LIMITS.minAmount &&
    value <= GRANT_LIMITS.maxAmount
  );
}

function amountRule(value: unknown): true | string {
  return (
    isValidAmount(value) ||
    `Tiene que ser un número entero entre ${GRANT_LIMITS.minAmount} y ${GRANT_LIMITS.maxAmount}.`
  );
}

function reasonRule(): true | string {
  const length = cleanReason.value.length;
  return (
    (length >= GRANT_LIMITS.minReason && length <= GRANT_LIMITS.maxReason) ||
    `El motivo tiene que tener entre ${GRANT_LIMITS.minReason} y ${GRANT_LIMITS.maxReason} letras.`
  );
}

const canSubmit = computed(
  () =>
    selected.value.length > 0 &&
    selected.value.length <= GRANT_LIMITS.maxMembers &&
    isValidAmount(amount.value) &&
    reasonRule() === true &&
    !submitting.value
);

const previewTitle = computed(() =>
  isValidAmount(amount.value) ? `${GYM_NAME} te dio ${amount.value} de Aura` : ''
);
const previewReason = computed(() => cleanReason.value || '…');

function onSearch(val: string, update: (fn: () => void) => void): void {
  if (!val || val.length < MIN_SEARCH_CHARS) {
    update(() => {
      options.value = [];
    });
    return;
  }
  searching.value = true;
  membersApi
    .searchMembers(val, SEARCH_LIMIT)
    .then((members) => {
      update(() => {
        // Solo activos: el servidor igual lo vuelve a validar.
        options.value = members
          .filter((m) => m.status === 'activo')
          .map((m) => ({
            id: m.id,
            label: `${m.firstName ?? ''} ${m.lastName ?? ''}${m.dni ? ` (${m.dni})` : ''}`.trim(),
          }));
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

function confirm(): void {
  if (!canSubmit.value || !isValidAmount(amount.value)) return;
  const total = amount.value;
  const count = selected.value.length;
  $q.dialog({
    title: 'Dar Aura',
    message: `Vas a dar ${total} de Aura a ${count} ${count === 1 ? 'alumno' : 'alumnos'}.`,
    cancel: { flat: true, label: 'Cancelar', noCaps: true },
    ok: { label: 'Dar Aura', color: 'primary', noCaps: true, unelevated: true },
    persistent: true,
  }).onOk(() => {
    void submit(total);
  });
}

async function submit(total: number): Promise<void> {
  submitting.value = true;
  try {
    const result = await grantsApi.createGrant({
      memberIds: selected.value.map((m) => m.id),
      amount: total,
      reason: cleanReason.value,
    });
    $q.notify({
      type: 'positive',
      message: `Listo: ${result.amount} de Aura a ${result.count} ${result.count === 1 ? 'alumno' : 'alumnos'}.`,
    });
    selected.value = [];
    options.value = [];
    amount.value = null;
    reason.value = '';
    emit('granted');
  } catch (err: unknown) {
    log.error('No se pudo dar el Aura', {
      error: err instanceof Error ? err.message : 'Error desconocido',
    });
    const invalidNames = grantInvalidMemberIds(err)
      .map((id) => selected.value.find((m) => m.id === id)?.label)
      .filter((label): label is string => label !== undefined);
    $q.notify({
      type: 'negative',
      message:
        invalidNames.length > 0
          ? `No se puede dar Aura a: ${invalidNames.join(', ')} (no están activos). Sacalos de la lista y probá de nuevo.`
          : grantErrorMessage(err, 'No pudimos dar el Aura. Probá de nuevo.'),
    });
  } finally {
    submitting.value = false;
  }
}
</script>
