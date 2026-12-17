<!-- Botón de copiar el teléfono (pedido de gestión 2026-12-17: no usan el link a WhatsApp,
     copian y pegan el número). Lo usan Sin asistencia y Bajas del mes; avisa "Copiado"
     o el error. Copia el número tal como se muestra. -->
<template>
  <q-btn
    flat
    round
    dense
    size="sm"
    icon="content_copy"
    :disable="!phone"
    data-testid="copiar-telefono"
    @click="copy"
  >
    <q-tooltip>Copiar número</q-tooltip>
  </q-btn>
</template>

<script setup lang="ts">
import { useQuasar } from 'quasar';
import { createLogger } from 'src/utils/logger';

const props = defineProps<{
  phone: string | null;
}>();

const $q = useQuasar();
const log = createLogger('CopyPhoneButton');

async function copy() {
  if (!props.phone) return;
  try {
    await navigator.clipboard.writeText(props.phone);
  } catch (err: unknown) {
    log.error('Error copiando número', {
      error: err instanceof Error ? err.message : String(err),
    });
    $q.notify({ type: 'negative', message: 'No se pudo copiar' });
    return;
  }
  $q.notify({ type: 'positive', message: 'Copiado', timeout: 1200 });
}
</script>
