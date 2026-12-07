<template>
  <q-page class="q-pa-md">
    <div class="row items-center q-mb-md">
      <div class="text-h5 col">Accionables del profe</div>
    </div>

    <q-banner dense rounded class="bg-grey-2 text-grey-9 q-mb-md" style="max-width: 640px">
      <template #avatar>
        <q-icon name="info" color="primary" />
      </template>
      Estos textos se ven en el detalle de cada clase, arriba de cada grupo de alumnos. Los cambios
      se ven la próxima vez que el profe abre la clase. Los alumnos sin indicaciones van al final,
      sin texto: de ese grupo solo se elige el título.
    </q-banner>

    <div v-if="loading" class="row items-center text-grey-7">
      <q-spinner size="18px" class="q-mr-sm" />
      Cargando…
    </div>

    <div v-else-if="loadError" class="q-mb-md" style="max-width: 640px">
      <div class="text-negative q-mb-sm">{{ loadError }}</div>
      <q-btn flat no-caps color="primary" label="Reintentar" @click="load" />
    </div>

    <div v-else class="column q-gutter-md">
      <AccionableTextEditor v-for="item in items" :key="item.key" :item="item" @saved="onSaved" />
      <AccionableRestTitleEditor v-if="restTitle" :item="restTitle" @saved="restTitle = $event" />
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { createLogger } from 'src/utils/logger';
import { extractError } from 'src/utils/extract-error';
import { useAccionablesApi } from 'src/composables/useAccionablesApi';
import type { AccionableRestTitleItem, AccionableTextItem } from 'src/types/accionables';
import AccionableTextEditor from 'src/components/settings/AccionableTextEditor.vue';
import AccionableRestTitleEditor from 'src/components/settings/AccionableRestTitleEditor.vue';

const log = createLogger('AccionablesTextosPage');
const api = useAccionablesApi();

const items = ref<AccionableTextItem[]>([]);
const restTitle = ref<AccionableRestTitleItem | null>(null);
const loading = ref(false);
const loadError = ref<string | null>(null);

async function load() {
  loading.value = true;
  loadError.value = null;
  try {
    const data = await api.listTexts();
    items.value = data.groups;
    restTitle.value = data.restTitle;
  } catch (err: unknown) {
    log.error('Error cargando los textos de los accionables', {
      error: err instanceof Error ? err.message : String(err),
    });
    loadError.value = extractError(err, 'No se pudieron cargar los textos');
  } finally {
    loading.value = false;
  }
}

function onSaved(saved: AccionableTextItem) {
  items.value = items.value.map((item) => (item.key === saved.key ? saved : item));
}

onMounted(() => {
  void load();
});
</script>
