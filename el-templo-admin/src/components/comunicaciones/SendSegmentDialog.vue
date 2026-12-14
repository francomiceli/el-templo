<!-- "Enviar ahora a un segmento" (Fase 193, Plan B, pedido de Franco
     2026-09-03): antes era una sub-pestaña de PushTab.vue, ahora es un
     diálogo que abre un botón secundario en la cabecera de la categoría
     push — mismo formulario, sin pérdida de funcionalidad. -->
<template>
  <q-dialog v-model="localOpen" persistent>
    <q-card style="min-width: 480px; max-width: 640px; width: 100%">
      <q-card-section>
        <div class="text-h6">Enviar ahora a un segmento</div>
        <div class="text-caption text-grey-7">
          Envío puntual (no queda guardado como plantilla). Elegí a quién llega y con qué texto.
        </div>
      </q-card-section>

      <q-card-section class="q-gutter-md" style="max-height: 65vh; overflow-y: auto">
        <q-input v-model="form.title" label="Título" dense outlined maxlength="200" counter />
        <q-input
          v-model="form.body"
          label="Mensaje"
          type="textarea"
          autogrow
          dense
          outlined
        />

        <q-expansion-item dense label="Variante femenina (opcional)" header-class="text-caption">
          <q-input
            v-model="form.titleFemale"
            label="Título (femenino)"
            class="q-mt-sm"
            dense
            outlined
            maxlength="200"
            counter
          />
          <q-input
            v-model="form.bodyFemale"
            label="Mensaje (femenino)"
            type="textarea"
            autogrow
            class="q-mt-sm"
            dense
            outlined
          />
        </q-expansion-item>

        <!-- 2026-12-13: la notificación lleva a una sección de la app o a un encuentro puntual. -->
        <div>
          <div class="text-subtitle2 q-mb-sm">¿A dónde lleva al tocarla?</div>
          <q-btn-toggle
            v-model="form.targetMode"
            :options="[...SEND_TARGET_OPTIONS]"
            no-caps
            unelevated
            spread
            toggle-color="primary"
            color="grey-3"
            text-color="grey-9"
            class="q-mb-md"
          />
          <DestinoSelector v-if="form.targetMode === 'section'" v-model="form.destination" />
          <template v-else>
            <q-select
              v-model="form.encuentroId"
              :options="encuentroOptions"
              :loading="loadingEncuentros"
              :disable="loadingEncuentros || encuentroOptions.length === 0"
              label="Encuentro"
              dense
              outlined
              emit-value
              map-options
              :hint="encuentroHint"
            />
            <q-btn
              v-if="encuentrosFailed"
              flat
              dense
              no-caps
              color="primary"
              label="Volver a cargar los encuentros"
              class="q-mt-sm"
              @click="loadEncuentros"
            />
          </template>
        </div>

        <div>
          <div class="text-subtitle2 q-mb-sm">Segmentos destino</div>
          <div class="row q-gutter-sm">
            <q-checkbox
              v-for="seg in MEMBER_SEGMENT_OPTIONS"
              :key="seg.value"
              v-model="form.segmentIds"
              :val="seg.value"
              :label="seg.label"
            />
          </div>
        </div>
      </q-card-section>

      <q-card-actions align="right">
        <q-btn flat label="Cancelar" v-close-popup :disable="sending" />
        <q-btn
          color="primary"
          label="Enviar notificación"
          icon="send"
          unelevated
          :loading="sending"
          :disable="!canSend"
          @click="handleSend"
        />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { useQuasar } from 'quasar';
import { createLogger } from 'src/utils/logger';
import { extractError } from 'src/utils/extract-error';
import DestinoSelector from 'src/components/comunicaciones/DestinoSelector.vue';
import { useCommunicationsApi } from 'src/composables/useCommunicationsApi';
import { useEncuentrosApi } from 'src/composables/useEncuentrosApi';
import { MEMBER_SEGMENT_OPTIONS } from 'src/config/rule-triggers';
import type { Destination } from 'src/config/destinations';
import {
  SEND_TARGET_OPTIONS,
  buildSendSegmentPayload,
  canSendSegment,
  encuentrosRange,
  localDateString,
  upcomingEncuentroOptions,
} from 'src/utils/send-segment';
import type { SendSegmentForm } from 'src/utils/send-segment';

const log = createLogger('SendSegmentDialog');
const $q = useQuasar();
const commsApi = useCommunicationsApi();
const encuentrosApi = useEncuentrosApi();

const props = defineProps<{ modelValue: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>();

const localOpen = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value),
});

function emptyDestination(): Destination {
  return { type: 'app_section', section: 'mi_templo', whatsappText: null };
}

function emptyForm(): SendSegmentForm {
  return {
    title: '',
    body: '',
    titleFemale: '',
    bodyFemale: '',
    targetMode: 'section',
    destination: emptyDestination(),
    encuentroId: null,
    segmentIds: [],
  };
}

const form = reactive<SendSegmentForm>(emptyForm());
const sending = ref(false);

// Encuentros próximos para la opción "Un encuentro". Se piden la primera vez que se elige esa opción
// y cada vez que se vuelve a abrir el diálogo con ella elegida (pudo haberse creado o cancelado uno).
const encuentroOptions = ref<Array<{ label: string; value: number }>>([]);
const loadingEncuentros = ref(false);
const encuentrosFailed = ref(false);

const encuentroHint = computed(() => {
  if (loadingEncuentros.value) return 'Cargando los encuentros…';
  if (encuentrosFailed.value) return 'No se pudieron cargar los encuentros';
  if (encuentroOptions.value.length === 0) return 'No hay encuentros próximos para elegir';
  return 'Al tocar la notificación se abre la página de ese encuentro';
});

async function loadEncuentros(): Promise<void> {
  loadingEncuentros.value = true;
  encuentrosFailed.value = false;
  try {
    const today = new Date();
    const { from, to } = encuentrosRange(today);
    const encuentros = await encuentrosApi.list(from, to);
    encuentroOptions.value = upcomingEncuentroOptions(encuentros, localDateString(today));
    // El elegido pudo cancelarse o pasar: si ya no está en la lista, se suelta.
    if (!encuentroOptions.value.some((option) => option.value === form.encuentroId)) {
      form.encuentroId = null;
    }
  } catch (err: unknown) {
    encuentrosFailed.value = true;
    encuentroOptions.value = [];
    form.encuentroId = null;
    log.error('Error cargando los encuentros para el envío', {
      error: extractError(err, 'No se pudieron cargar los encuentros'),
    });
  } finally {
    loadingEncuentros.value = false;
  }
}

watch(
  () => [localOpen.value, form.targetMode] as const,
  ([open, mode]) => {
    if (open && mode === 'encuentro') void loadEncuentros();
  },
);

const canSend = computed(() => canSendSegment(form));

async function handleSend() {
  sending.value = true;
  try {
    const data = await commsApi.sendSegment(buildSendSegmentPayload(form));
    $q.notify({ type: 'positive', message: `${data.queued} notificaciones enviadas` });

    Object.assign(form, emptyForm());
    localOpen.value = false;
  } catch (err: unknown) {
    const message = extractError(err, 'Error enviando notificación');
    log.error('Error sending segment notification', { error: message });
    $q.notify({ type: 'negative', message });
  } finally {
    sending.value = false;
  }
}
</script>
