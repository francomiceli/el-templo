<template>
  <q-card flat bordered class="accionable-editor" :style="{ borderLeftColor: style.color }">
    <q-card-section>
      <div class="row items-center q-mb-sm">
        <q-icon :name="style.icon" size="22px" :style="{ color: style.color }" class="q-mr-sm" />
        <div class="text-subtitle1 text-weight-medium">{{ item.title }}</div>
        <q-badge v-if="item.isCustom" outline color="primary" class="q-ml-sm" label="Editado" />
      </div>

      <q-input
        v-model="draft.context"
        label="Línea de contexto"
        dense
        outlined
        :maxlength="limits.context"
        counter
        class="q-mb-md"
      />

      <div v-for="(bullet, index) in draft.bullets" :key="index" class="q-mb-md">
        <div class="text-caption text-grey-7 q-mb-xs">Viñeta {{ index + 1 }}</div>
        <q-input
          v-model="bullet.lead"
          label="Comienzo"
          hint="Va en negrita"
          dense
          outlined
          :maxlength="limits.lead"
          counter
          class="q-mb-sm"
        />
        <q-input
          v-model="bullet.body"
          label="Resto"
          type="textarea"
          autogrow
          dense
          outlined
          :maxlength="limits.body"
          counter
        />
      </div>

      <div class="preview q-pa-sm q-mb-md" :style="{ backgroundColor: style.tint }">
        <div class="text-caption text-grey-8 q-mb-xs">Así lo ve el profe</div>
        <div class="text-body2">{{ draft.context }}</div>
        <ul class="q-my-xs q-pl-md text-body2">
          <li v-for="(bullet, index) in draft.bullets" :key="index">
            <strong>{{ bullet.lead }}</strong
            >, {{ bullet.body }}
          </li>
        </ul>
      </div>

      <div v-if="errors.length > 0" class="text-negative text-caption q-mb-sm" role="alert">
        <div v-for="error in errors" :key="error">{{ error }}</div>
      </div>

      <div class="row items-center justify-between">
        <q-btn
          flat
          no-caps
          color="primary"
          label="Volver al texto original"
          :disable="!item.isCustom || saving || resetting"
          :loading="resetting"
          @click="onReset"
        />
        <q-btn
          no-caps
          color="primary"
          label="Guardar"
          :loading="saving"
          :disable="saving || resetting || !dirty || errors.length > 0"
          @click="onSave"
        />
      </div>
    </q-card-section>
  </q-card>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useQuasar } from 'quasar';
import { createLogger } from 'src/utils/logger';
import { extractError } from 'src/utils/extract-error';
import { useAccionablesApi } from 'src/composables/useAccionablesApi';
import { ACCIONABLE_TEXT_LIMITS } from 'src/types/accionables';
import type { AccionableText, AccionableTextItem } from 'src/types/accionables';
import { ACCIONABLE_GROUP_STYLE } from 'src/utils/accionables-view';
import { cloneText, textErrors, textsEqual } from 'src/utils/accionables-texts-form';

const props = defineProps<{ item: AccionableTextItem }>();
const emit = defineEmits<{ (e: 'saved', item: AccionableTextItem): void }>();

const log = createLogger('AccionableTextEditor');
const $q = useQuasar();
const api = useAccionablesApi();

const limits = ACCIONABLE_TEXT_LIMITS;
const style = computed(() => ACCIONABLE_GROUP_STYLE[props.item.key]);

const draft = ref<AccionableText>(cloneText(props.item.text));
const saving = ref(false);
const resetting = ref(false);

// Cuando la API devuelve el ítem guardado (o el original), el borrador arranca de nuevo.
watch(
  () => props.item,
  (item) => {
    draft.value = cloneText(item.text);
  }
);

const errors = computed(() => textErrors(draft.value));
const dirty = computed(() => !textsEqual(draft.value, props.item.text));

async function onSave() {
  if (errors.value.length > 0 || saving.value) return;
  saving.value = true;
  try {
    const trimmed: AccionableText = {
      context: draft.value.context.trim(),
      bullets: draft.value.bullets.map((b) => ({ lead: b.lead.trim(), body: b.body.trim() })),
    };
    const saved = await api.saveText(props.item.key, trimmed);
    $q.notify({ type: 'positive', message: 'Texto guardado' });
    emit('saved', saved);
  } catch (err: unknown) {
    log.error('Error guardando el texto del grupo', {
      group: props.item.key,
      error: err instanceof Error ? err.message : String(err),
    });
    $q.notify({
      type: 'negative',
      message: extractError(err, 'No se pudo guardar el texto'),
      timeout: 5000,
    });
  } finally {
    saving.value = false;
  }
}

function onReset() {
  if (!props.item.isCustom) return;
  $q.dialog({
    title: 'Volver al texto original',
    message: 'Se va a usar el texto original de este grupo.',
    cancel: { label: 'Cancelar', flat: true, noCaps: true },
    ok: { label: 'Volver al original', color: 'primary', noCaps: true },
    persistent: true,
  }).onOk(() => {
    void doReset();
  });
}

async function doReset() {
  resetting.value = true;
  try {
    const original = await api.resetText(props.item.key);
    $q.notify({ type: 'positive', message: 'Se volvió al texto original' });
    emit('saved', original);
  } catch (err: unknown) {
    log.error('Error volviendo al texto original del grupo', {
      group: props.item.key,
      error: err instanceof Error ? err.message : String(err),
    });
    $q.notify({
      type: 'negative',
      message: extractError(err, 'No se pudo volver al texto original'),
      timeout: 5000,
    });
  } finally {
    resetting.value = false;
  }
}
</script>

<style scoped>
.accionable-editor {
  max-width: 640px;
  border-left-width: 4px;
  border-left-style: solid;
}

.preview {
  border-radius: 4px;
}
</style>
