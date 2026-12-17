<template>
  <q-table
    :rows="rows"
    :columns="columns"
    row-key="userId"
    :loading="loading"
    flat
    bordered
    :pagination="{ rowsPerPage: 0 }"
    hide-pagination
  >
    <!-- Franco, 2026-12-15: el nombre lleva a la ficha del alumno. -->
    <template #body-cell-memberName="props">
      <q-td :props="props">
        <router-link
          :to="`/alumnos/${props.row.userId}`"
          class="text-primary text-weight-medium"
          style="text-decoration: none"
          data-testid="sin-asistencia-nombre"
        >
          {{ props.row.memberName }}
        </router-link>
      </q-td>
    </template>
    <template #body-cell-planName="props">
      <q-td :props="props">
        {{ props.row.planName }}
        <div v-if="props.row.onePerWeek" class="text-caption text-grey-7">1 vez por semana</div>
      </q-td>
    </template>
    <template #body-cell-mensajes="props">
      <q-td :props="props">
        <MessageCounter
          :count="props.row.messageCount"
          :disabled="savingUserId === props.row.userId"
          @set="(n: number) => emit('set-messages', props.row, n)"
        />
      </q-td>
    </template>
    <!-- Gestión copia y pega el número (no usaba el link a WhatsApp), 2026-12-17. -->
    <template #body-cell-phone="props">
      <q-td :props="props">
        <div v-if="props.row.phone" class="row items-center no-wrap q-gutter-xs">
          <span>{{ props.row.phone }}</span>
          <CopyPhoneButton :phone="props.row.phone" />
        </div>
        <span v-else class="text-grey-5">—</span>
      </q-td>
    </template>
    <!-- Observación: lo que respondió el alumno. Se guarda como nota de su ficha (como en
         Renovaciones); el gesto vive en FollowupNoteCell. -->
    <template #body-cell-observacion="props">
      <q-td :props="props" style="min-width: 200px; max-width: 320px">
        <FollowupNoteCell
          :note="props.row.lastNote"
          :save="(content: string) => saveNote(props.row, content)"
        />
      </q-td>
    </template>
    <template #no-data>
      <div class="full-width text-center q-pa-lg text-grey-6">
        {{ emptyText }}
      </div>
    </template>
  </q-table>
</template>

<script setup lang="ts">
/**
 * Tabla de una lista del tab Sin asistencia de Reportes. El tab tiene dos (nuevos en su primer
 * mes arriba, el resto abajo) con las mismas filas: nombre a la ficha, plan, teléfono para
 * copiar, contador de mensajes y observación. Las columnas las arma la página (cada lista
 * tiene las suyas).
 */
import type { QTableColumn } from 'quasar';
import MessageCounter from 'src/components/seguimiento/MessageCounter.vue';
import FollowupNoteCell from 'src/components/seguimiento/FollowupNoteCell.vue';
import CopyPhoneButton from 'src/components/seguimiento/CopyPhoneButton.vue';
import type { InactiveReportRow } from 'src/types/report';

defineProps<{
  rows: InactiveReportRow[];
  columns: QTableColumn[];
  loading: boolean;
  /** Fila cuyo contador se está guardando (apaga su contador). */
  savingUserId: number | null;
  emptyText: string;
  /** Guarda la observación de la fila; true = guardada, false = falló (el borrador queda). */
  saveNote: (row: InactiveReportRow, content: string) => Promise<boolean>;
}>();

const emit = defineEmits<{
  /** Nuevo total de mensajes de la ausencia actual de la fila. */
  'set-messages': [row: InactiveReportRow, count: number];
}>();
</script>
