<template>
  <q-card flat bordered class="rest-title-editor" :style="{ borderLeftColor: style.color }">
    <q-card-section>
      <div class="row items-center q-mb-sm">
        <q-icon :name="style.icon" size="22px" :style="{ color: style.color }" class="q-mr-sm" />
        <div class="text-subtitle1 text-weight-medium">Alumnos sin indicaciones</div>
        <q-badge v-if="item.isCustom" outline color="primary" class="q-ml-sm" label="Editado" />
      </div>
      <div class="text-caption text-grey-7 q-mb-md">
        Van al final de la lista, en gris y sin texto. Acá se elige solo el título del grupo.
      </div>

      <q-input
        v-model="draft"
        label="Título"
        dense
        outlined
        :maxlength="maxLength"
        counter
        class="q-mb-md"
      />

      <div class="preview q-pa-sm q-mb-md" :style="{ backgroundColor: style.tint }">
        <div class="text-caption text-grey-8 q-mb-xs">Así lo ve el profe</div>
        <div class="row items-center text-body2 text-weight-medium" :style="{ color: style.color }">
          <q-icon :name="style.icon" size="18px" class="q-mr-xs" />
          {{ trimmed || item.defaultText }}
        </div>
      </div>

      <div v-if="error" class="text-negative text-caption q-mb-sm" role="alert">{{ error }}</div>

      <div class="row items-center justify-between">
        <q-btn
          flat
          no-caps
          color="primary"
          :label="`Volver a “${item.defaultText}”`"
          :disable="!item.isCustom || saving || resetting"
          :loading="resetting"
          @click="onReset"
        />
        <q-btn
          no-caps
          color="primary"
          label="Guardar"
          :loading="saving"
          :disable="saving || resetting || !dirty || error !== null"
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
import { REST_TITLE_MAX_LENGTH } from 'src/types/accionables';
import type { AccionableRestTitleItem } from 'src/types/accionables';
import { ACCIONABLE_GROUP_STYLE } from 'src/utils/accionables-view';

/**
 * Título del bloque de los alumnos sin grupo en la lista de la clase (2026-12-07: "El resto" →
 * "Sin novedades", editable por gimnasio). Mismo patrón que AccionableTextEditor: borrador local,
 * Guardar solo con cambios válidos y "Volver al original" borra el título propio.
 */
const props = defineProps<{ item: AccionableRestTitleItem }>();
const emit = defineEmits<{ (e: 'saved', item: AccionableRestTitleItem): void }>();

const log = createLogger('AccionableRestTitleEditor');
const $q = useQuasar();
const api = useAccionablesApi();

const maxLength = REST_TITLE_MAX_LENGTH;
const style = ACCIONABLE_GROUP_STYLE.resto;

const draft = ref(props.item.text);
const saving = ref(false);
const resetting = ref(false);

watch(
  () => props.item,
  (item) => {
    draft.value = item.text;
  }
);

/** Igual que la API: bordes recortados y los espacios de adentro juntos. */
const trimmed = computed(() => draft.value.replace(/\s+/g, ' ').trim());
const error = computed(() => {
  if (trimmed.value.length === 0) return 'El título es obligatorio';
  if (trimmed.value.length > maxLength) return `Máximo ${maxLength} caracteres`;
  return null;
});
const dirty = computed(() => trimmed.value !== props.item.text);

async function onSave() {
  if (error.value !== null || saving.value) return;
  saving.value = true;
  try {
    const saved = await api.saveRestTitle(trimmed.value);
    $q.notify({ type: 'positive', message: 'Título guardado' });
    emit('saved', saved);
  } catch (err: unknown) {
    log.error('Error guardando el título del grupo sin indicaciones', {
      error: err instanceof Error ? err.message : String(err),
    });
    $q.notify({
      type: 'negative',
      message: extractError(err, 'No se pudo guardar el título'),
      timeout: 5000,
    });
  } finally {
    saving.value = false;
  }
}

function onReset() {
  if (!props.item.isCustom) return;
  $q.dialog({
    title: 'Volver al título original',
    message: `El grupo se va a llamar “${props.item.defaultText}”.`,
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
    const original = await api.resetRestTitle();
    $q.notify({ type: 'positive', message: 'Se volvió al título original' });
    emit('saved', original);
  } catch (err: unknown) {
    log.error('Error volviendo al título original del grupo sin indicaciones', {
      error: err instanceof Error ? err.message : String(err),
    });
    $q.notify({
      type: 'negative',
      message: extractError(err, 'No se pudo volver al título original'),
      timeout: 5000,
    });
  } finally {
    resetting.value = false;
  }
}
</script>

<style scoped>
.rest-title-editor {
  max-width: 640px;
  border-left-width: 4px;
  border-left-style: solid;
}

.preview {
  border-radius: 4px;
}
</style>
