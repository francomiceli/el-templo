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
    <template #body-cell-acciones="props">
      <q-td :props="props">
        <q-btn
          round
          flat
          dense
          icon="chat"
          color="positive"
          :disable="!props.row.phone"
          @click="emit('contact', props.row.phone)"
        >
          <q-tooltip>Contactar por WhatsApp</q-tooltip>
        </q-btn>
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
 * mes arriba, el resto abajo) con las mismas filas: nombre a la ficha, plan, contador de
 * mensajes y WhatsApp. Las columnas las arma la página (cada lista tiene las suyas).
 */
import type { QTableColumn } from 'quasar';
import MessageCounter from 'src/components/seguimiento/MessageCounter.vue';
import type { InactiveReportRow } from 'src/types/report';

defineProps<{
  rows: InactiveReportRow[];
  columns: QTableColumn[];
  loading: boolean;
  /** Fila cuyo contador se está guardando (apaga su contador). */
  savingUserId: number | null;
  emptyText: string;
}>();

const emit = defineEmits<{
  /** Nuevo total de mensajes de la ausencia actual de la fila. */
  'set-messages': [row: InactiveReportRow, count: number];
  contact: [phone: string | null];
}>();
</script>
