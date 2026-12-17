<!-- Bajas del mes: la lista con contexto de ficha para buscar patrones (a quién llamar y por
     qué se fue). Vive en Analíticas → Miembros y, desde 2026-12-17, también como pestaña de
     Reportes: gestión no entra a Analíticas y la necesita (la API la abre con
     CHURNED_MEMBERS_ROLES). Sigue los filtros de sede/país de la página que la usa. -->
<template>
  <q-card flat bordered :class="cardClass">
    <q-card-section>
      <div class="row items-center q-col-gutter-sm q-mb-sm">
        <div class="col">
          <div class="text-subtitle2">Bajas del mes</div>
          <div class="text-caption text-grey-6">
            Socios que se quedaron sin membresía en el mes (venció o se canceló) y no tuvieron otra
            en ninguna sede dentro de los 15 días siguientes. Cambiar de sede o de plan no es baja,
            y una carga anulada no cuenta. Los que todavía están en esos 15 días no aparecen (pueden
            volver).
          </div>
          <div v-if="churnedReturnedCount > 0" class="text-caption text-grey-7 q-mt-xs">
            {{ churnedReturnedCount }} de {{ churnedMembers.length }} volvieron después: cuentan
            como baja de este mes y como alta del mes en que volvieron.
          </div>
        </div>
        <div class="col-auto">
          <q-select
            v-model="churnedMonth"
            :options="monthOptions"
            emit-value
            map-options
            dense
            outlined
            label="Mes"
            style="min-width: 150px"
          />
        </div>
        <div class="col-auto">
          <q-btn
            outline
            color="primary"
            icon="download"
            label="Exportar"
            :loading="exportingChurned"
            :disable="churnedMembers.length === 0"
            @click="onExportChurned"
          />
        </div>
      </div>

      <div v-if="loadingChurned" class="flex flex-center q-pa-md">
        <q-spinner-dots size="30px" color="primary" />
      </div>
      <q-table
        v-else-if="churnedMembers.length > 0"
        :rows="churnedMembers"
        :columns="churnedColumns"
        row-key="userId"
        flat
        dense
        :pagination="{ rowsPerPage: 15 }"
      >
        <template #body-cell-nombre="slotProps">
          <q-td :props="slotProps">
            <a class="text-primary cursor-pointer" @click="goToMember(slotProps.row.userId)">
              {{ [slotProps.row.firstName, slotProps.row.lastName].filter(Boolean).join(' ') }}
            </a>
          </q-td>
        </template>
        <template #body-cell-telefono="slotProps">
          <q-td :props="slotProps">
            <div v-if="slotProps.row.phone" class="row items-center no-wrap q-gutter-xs">
              <span>{{ slotProps.row.phone }}</span>
              <CopyPhoneButton :phone="slotProps.row.phone" />
            </div>
            <span v-else class="text-grey-5">—</span>
          </q-td>
        </template>
        <template #body-cell-baja="slotProps">
          <q-td :props="slotProps">
            {{ formatDate(slotProps.row.lastEndDate) }}
            <q-chip
              v-if="slotProps.row.endedByCancellation"
              dense
              size="sm"
              color="grey-3"
              text-color="grey-9"
              label="Cancelada"
            />
          </q-td>
        </template>
        <template #body-cell-volvio="slotProps">
          <q-td :props="slotProps">
            <span v-if="slotProps.row.returnedOn" class="text-positive">
              {{ formatDate(slotProps.row.returnedOn) }}
            </span>
            <span v-else class="text-grey-5">—</span>
          </q-td>
        </template>
        <template #body-cell-motivo="slotProps">
          <q-td :props="slotProps" style="white-space: normal; max-width: 260px">
            <span v-if="slotProps.row.followupReason || slotProps.row.followupNote">
              {{ slotProps.row.followupReason ?? '' }}
              <span v-if="slotProps.row.followupNote" class="text-grey-7">
                {{ slotProps.row.followupReason ? '· ' : '' }}{{ slotProps.row.followupNote }}
              </span>
            </span>
            <span v-else class="text-grey-5">Sin seguimiento</span>
            <div
              v-if="slotProps.row.followupReturnDate && !slotProps.row.returnedOn"
              class="text-caption text-warning"
            >
              Avisó que vuelve ~{{ formatDate(slotProps.row.followupReturnDate) }}
            </div>
          </q-td>
        </template>
        <template #body-cell-precio="slotProps">
          <q-td :props="slotProps">
            {{ formatChurnedPrice(slotProps.row) }}
          </q-td>
        </template>
      </q-table>
      <div v-else class="text-center q-pa-md text-grey-5 text-italic">
        Sin bajas maduras en el mes seleccionado
      </div>
    </q-card-section>
  </q-card>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useQuasar } from 'quasar';
import { createLogger } from 'src/utils/logger';
import { extractError } from 'src/utils/extract-error';
import { formatDate } from 'src/utils/format-date';
import { downloadBlob } from 'src/utils/download-blob';
import { lastMonthOptions, monthRange, monthStart } from 'src/utils/month-buckets';
import { useAnalyticsApi } from 'src/composables/useAnalyticsApi';
import CopyPhoneButton from 'src/components/seguimiento/CopyPhoneButton.vue';
import type { ChurnedMemberRow } from 'src/types/analytics';

const props = withDefaults(
  defineProps<{
    branchId?: number | undefined;
    country?: 'AR' | 'ES' | undefined;
    /** Clases de la tarjeta (en Analíticas lleva margen abajo; en Reportes no). */
    cardClass?: string;
  }>(),
  { branchId: undefined, country: undefined, cardClass: '' }
);

const router = useRouter();
const $q = useQuasar();
const log = createLogger('BajasDelMesCard');
const analyticsApi = useAnalyticsApi();

const loadingChurned = ref(false);
const exportingChurned = ref(false);
const churnedMembers = ref<ChurnedMemberRow[]>([]);
// Default: el último mes COMPLETO — el corriente suele estar casi todo en
// gracia (ventana de renovación) y mostraría una lista vacía engañosa.
const churnedMonth = ref(monthStart(1).slice(0, 7));

const monthOptions = lastMonthOptions(12);

async function loadChurnedMembers() {
  loadingChurned.value = true;
  try {
    const range = monthRange(churnedMonth.value);
    const result = await analyticsApi.getChurnedMembers({
      branchId: props.branchId,
      country: props.country,
      ...range,
    });
    churnedMembers.value = result.members;
  } catch (err: unknown) {
    log.error('Error loading churned members', { error: extractError(err, 'bajas') });
    churnedMembers.value = [];
  } finally {
    loadingChurned.value = false;
  }
}

async function onExportChurned() {
  exportingChurned.value = true;
  try {
    const range = monthRange(churnedMonth.value);
    const blob = await analyticsApi.exportChurnedMembers({
      branchId: props.branchId,
      country: props.country,
      ...range,
    });
    downloadBlob(blob, `bajas-${churnedMonth.value}.xlsx`);
  } catch (err: unknown) {
    const message = extractError(err, 'Error exportando bajas');
    log.error('Error exporting churned members', { error: message });
    $q.notify({ type: 'negative', message });
  } finally {
    exportingChurned.value = false;
  }
}

const churnedColumns = [
  { name: 'nombre', label: 'Nombre', field: 'firstName', align: 'left' as const, sortable: true },
  { name: 'telefono', label: 'Teléfono', field: 'phone', align: 'left' as const },
  { name: 'sede', label: 'Sede', field: 'branchName', align: 'left' as const, sortable: true },
  { name: 'plan', label: 'Plan', field: 'planName', align: 'left' as const, sortable: true },
  { name: 'precio', label: 'Precio', field: 'pricePaid', align: 'right' as const, sortable: true },
  {
    name: 'antiguedad',
    label: 'Antigüedad (meses)',
    field: 'tenureMonths',
    align: 'right' as const,
    sortable: true,
  },
  {
    name: 'membresias',
    label: 'Membresías',
    field: 'membershipsPaid',
    align: 'right' as const,
    sortable: true,
  },
  {
    name: 'baja',
    label: 'Fecha de baja',
    field: 'lastEndDate',
    align: 'left' as const,
    sortable: true,
  },
  {
    name: 'volvio',
    label: 'Volvió el',
    field: 'returnedOn',
    align: 'left' as const,
    sortable: true,
  },
  {
    name: 'motivo',
    label: 'Motivo (Renovaciones)',
    field: 'followupReason',
    align: 'left' as const,
    sortable: true,
  },
];

const churnedReturnedCount = computed(
  () => churnedMembers.value.filter((m) => m.returnedOn !== null).length
);

function formatChurnedPrice(row: ChurnedMemberRow): string {
  return `$${row.pricePaid.toLocaleString('es-AR')} ${row.currency}`;
}

function goToMember(userId: number) {
  void router.push(`/alumnos/${userId}`);
}

onMounted(() => {
  void loadChurnedMembers();
});

watch(
  () => [props.branchId, props.country, churnedMonth.value],
  () => {
    void loadChurnedMembers();
  }
);
</script>
