<template>
  <q-dialog :model-value="modelValue" @update:model-value="onDialogUpdate">
    <q-card style="min-width: 380px; max-width: 520px; width: 100%">
      <q-card-section>
        <div class="text-h6">Buscar código de invitación</div>
        <div class="text-caption text-grey-7">
          Pegá el código que llegó por Instagram. La consulta no gasta cupo.
        </div>
      </q-card-section>

      <q-card-section class="q-pt-none">
        <q-input
          v-model="code"
          label="Código"
          outlined
          dense
          autofocus
          maxlength="24"
          :disable="lookupApi.loading.value"
          @update:model-value="onCodeInput"
          @keyup.enter="onSearch"
        >
          <template #append>
            <q-btn
              label="Buscar"
              color="primary"
              unelevated
              dense
              no-caps
              class="q-px-md"
              :loading="lookupApi.loading.value"
              :disable="code.trim().length === 0"
              @click="onSearch"
            />
          </template>
        </q-input>

        <q-banner v-if="lookupApi.error.value" class="bg-negative text-white q-mt-md" rounded dense>
          {{ lookupApi.error.value }}
        </q-banner>

        <div v-if="view" class="q-mt-md">
          <div v-if="!view.found" class="text-body2 text-grey-8">{{ view.message }}</div>
          <template v-else>
            <div class="text-subtitle1 text-weight-medium">{{ view.title }}</div>
            <div class="text-body2 text-grey-7">{{ view.subtitle }}</div>
            <q-banner
              dense
              rounded
              class="q-mt-sm"
              :class="view.tone === 'ok' ? 'bg-positive text-white' : 'bg-warning text-white'"
            >
              {{ view.status }}
            </q-banner>
            <q-input
              v-if="copyFailed"
              :model-value="view.inviteUrl"
              label="Link de invitación"
              outlined
              dense
              readonly
              class="q-mt-md"
              @focus="selectAll"
            />
          </template>
        </div>
      </q-card-section>

      <q-card-actions align="right">
        <q-btn
          v-if="view && view.found"
          label="Copiar link"
          icon="content_copy"
          color="primary"
          unelevated
          no-caps
          @click="onCopy(view.inviteUrl)"
        />
        <q-btn
          v-if="view && view.found"
          label="Ver ficha"
          icon="person"
          color="primary"
          outline
          no-caps
          @click="onOpenProfile(view.inviterId)"
        />
        <q-btn label="Cerrar" flat no-caps @click="close" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useQuasar } from 'quasar';
import { createLogger } from 'src/utils/logger';
import { useInvitationCodeLookupApi } from 'src/composables/useInvitationCodeLookupApi';
import { invitationCodeLookupView } from 'src/utils/invitation-code-lookup-view';
import type { InvitationCodeLookup } from 'src/types/report';

const props = defineProps<{ modelValue: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>();

const log = createLogger('InvitationCodeLookupDialog');
const $q = useQuasar();
const router = useRouter();
const lookupApi = useInvitationCodeLookupApi();

const code = ref('');
const result = ref<InvitationCodeLookup | null>(null);
const copyFailed = ref(false);

const view = computed(() => (result.value ? invitationCodeLookupView(result.value) : null));

function reset(): void {
  code.value = '';
  result.value = null;
  copyFailed.value = false;
  lookupApi.cleanup();
}

// Al reabrir se limpia el resultado anterior.
watch(
  () => props.modelValue,
  (open) => {
    if (open) reset();
  }
);

function onCodeInput(value: string | number | null): void {
  code.value = String(value ?? '').toUpperCase();
}

async function onSearch(): Promise<void> {
  const value = code.value.trim();
  if (!value || lookupApi.loading.value) return;
  result.value = null;
  copyFailed.value = false;
  result.value = await lookupApi.lookupCode(value);
}

async function onCopy(url: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(url);
  } catch (err: unknown) {
    log.warn('No se pudo copiar el link de invitación', {
      error: err instanceof Error ? err.message : String(err),
    });
    copyFailed.value = true;
    $q.notify({ type: 'warning', message: 'No se pudo copiar: copiá el link a mano' });
    return;
  }
  copyFailed.value = false;
  $q.notify({ type: 'positive', message: 'Link copiado' });
}

function selectAll(event: Event): void {
  if (event.target instanceof HTMLInputElement) event.target.select();
}

function onOpenProfile(inviterId: number): void {
  close();
  void router.push('/alumnos/' + inviterId);
}

function onDialogUpdate(value: boolean): void {
  emit('update:modelValue', value);
}

function close(): void {
  emit('update:modelValue', false);
}

onUnmounted(() => lookupApi.cleanup());
</script>
