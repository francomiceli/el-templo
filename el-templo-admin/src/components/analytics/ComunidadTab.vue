<template>
  <div v-if="props.loading" class="q-pa-md">
    <q-skeleton type="rect" height="120px" class="q-mb-md" />
    <q-skeleton type="rect" height="300px" class="q-mb-md" />
    <q-skeleton type="rect" height="200px" />
  </div>
  <div v-else-if="props.error" class="text-center q-pa-xl text-negative">
    <q-icon name="error_outline" size="md" class="q-mb-sm" />
    <div>No pudimos cargar los números de la comunidad. Probá de nuevo en un momento.</div>
  </div>
  <div v-else-if="!props.data" class="text-center q-pa-xl text-grey-5 text-italic">
    No hay datos para el periodo seleccionado
  </div>
  <template v-else>
    <!-- 1. Quiénes participan -->
    <div class="text-subtitle1 text-weight-medium q-mb-xs">Quiénes participan</div>
    <div class="text-caption text-grey-7 q-mb-sm">
      Sobre los alumnos con membresía vigente de la sede o el país elegido. No depende del rango de
      fechas.
    </div>
    <div class="row q-col-gutter-md q-mb-lg">
      <div v-for="card in participationCards" :key="card.label" class="col-6 col-md-3">
        <q-card flat bordered class="full-height">
          <q-card-section>
            <div class="text-h5 text-weight-bold">{{ card.value }}</div>
            <div class="text-body2">{{ card.label }}</div>
            <div v-if="card.hint" class="text-caption text-grey-7">{{ card.hint }}</div>
          </q-card-section>
        </q-card>
      </div>
    </div>

    <!-- 2. Aura que circula -->
    <div class="text-subtitle1 text-weight-medium q-mb-xs">Aura que circula</div>
    <div class="text-caption text-grey-7 q-mb-sm">
      Regalos entre alumnos y de profes (sin contar los anulados) y Aura que da El Templo, por
      semana.
    </div>
    <q-card flat bordered class="q-mb-md">
      <q-card-section>
        <div v-if="!hasAuraMovement" class="text-center q-pa-md text-grey-5 text-italic">
          No hubo regalos ni entregas de Aura en este periodo
        </div>
        <div v-else style="height: 300px; position: relative">
          <Bar :data="auraChartData" :options="auraChartOptions" />
        </div>
      </q-card-section>
    </q-card>
    <div class="row q-col-gutter-md q-mb-lg">
      <div v-for="card in auraCards" :key="card.label" class="col-6 col-md-3">
        <q-card flat bordered class="full-height">
          <q-card-section>
            <div class="text-h5 text-weight-bold">{{ card.value }}</div>
            <div class="text-body2">{{ card.label }}</div>
          </q-card-section>
        </q-card>
      </div>
    </div>

    <!-- 3. Encuentros -->
    <div class="text-subtitle1 text-weight-medium q-mb-xs">Encuentros</div>
    <div class="text-caption text-grey-7 q-mb-sm">
      Anotados "en lista", en espera y bajas de cada encuentro del periodo. Todavía no se guarda
      quién fue de verdad ni cuántos tocaron el enlace.
    </div>
    <q-card flat bordered class="q-mb-lg">
      <q-card-section>
        <q-table
          v-if="props.data.encuentros.length > 0"
          :rows="props.data.encuentros"
          :columns="encuentroColumns"
          row-key="date"
          flat
          dense
          :rows-per-page-options="[10, 25, 50]"
          :pagination="{ rowsPerPage: 10 }"
        >
          <template #body-cell-title="slotProps">
            <q-td :props="slotProps">
              {{ slotProps.row.title }}
              <q-badge v-if="slotProps.row.cancelled" color="grey-6" class="q-ml-xs">
                Cancelado
              </q-badge>
            </q-td>
          </template>
        </q-table>
        <div v-else class="text-center q-pa-md text-grey-5 text-italic">
          No hubo encuentros en este periodo
        </div>
      </q-card-section>
    </q-card>

    <!-- 4. Uso de Ágora -->
    <div class="text-subtitle1 text-weight-medium q-mb-xs">Uso de Ágora</div>
    <div class="row q-col-gutter-md q-mb-xs">
      <div v-for="card in agoraCards" :key="card.label" class="col-12 col-md-4">
        <q-card flat bordered class="full-height">
          <q-card-section>
            <div class="text-h5 text-weight-bold">{{ card.value }}</div>
            <div class="text-body2">{{ card.label }}</div>
          </q-card-section>
        </q-card>
      </div>
    </div>
    <div class="text-caption text-grey-7 q-mb-md">
      De Ágora se guarda solo la última entrada de cada alumno: se puede saber cuántos entraron hace
      poco, pero no cuántas veces abrió cada uno.
    </div>
  </template>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';
import type { ChartOptions } from 'chart.js';
import { Bar } from 'vue-chartjs';
import type { QTableColumn } from 'quasar';
import { COLORS } from 'src/utils/chart-colors';
import type { CommunityAnalytics, CommunityEncuentroRow } from 'src/types/analytics';

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

const props = defineProps<{
  data: CommunityAnalytics | null;
  loading: boolean;
  error?: boolean;
}>();

interface NumberCard {
  label: string;
  value: number;
  hint?: string;
}

const participationCards = computed<NumberCard[]>(() => {
  const p = props.data?.participation;
  if (!p) return [];
  return [
    { label: 'Alumnos activos', value: p.activeMembers },
    { label: 'Aparecen en la comunidad', value: p.appearing },
    { label: 'Eligieron ocultarse', value: p.hidden, hint: 'Mayores de 18 que no aparecen' },
    { label: 'Menores de 18', value: p.minors, hint: 'No aparecen ni se les pregunta' },
    {
      label: 'Sin responder el cartel',
      value: p.consentPending,
      hint: 'Todavía no dijeron si quieren aparecer',
    },
    { label: 'Con foto de perfil', value: p.photosApproved, hint: 'Foto aprobada' },
    { label: 'Fotos por revisar', value: p.photosPending },
  ];
});

const auraCards = computed<NumberCard[]>(() => {
  const t = props.data?.aura.totals;
  if (!t) return [];
  return [
    { label: 'Regalos entre alumnos', value: t.studentGifts },
    { label: 'Regalos de profes', value: t.coachGifts },
    { label: 'Entregas de El Templo', value: t.grants },
    { label: 'Aura que dio El Templo', value: t.grantsAura },
    { label: 'Alumnos que regalaron', value: t.givers },
    { label: 'Personas que recibieron un regalo', value: t.receivers },
  ];
});

const agoraCards = computed<NumberCard[]>(() => {
  const a = props.data?.agora;
  if (!a) return [];
  return [
    { label: 'Entraron a Ágora en los últimos 7 días', value: a.visitedLast7Days },
    { label: 'Entraron a Ágora en los últimos 30 días', value: a.visitedLast30Days },
    { label: 'Abrieron la lista de quién va a su clase', value: a.listOpeners },
  ];
});

const hasAuraMovement = computed(() => {
  const t = props.data?.aura.totals;
  return !!t && t.studentGifts + t.coachGifts + t.grants > 0;
});

/** "2026-12-07" -> "07/12" (lunes de la semana). */
function shortWeek(weekStart: string): string {
  const [, month, day] = weekStart.split('-');
  return `${day}/${month}`;
}

const auraChartData = computed(() => {
  const weeks = props.data?.aura.weeks ?? [];
  return {
    labels: weeks.map((w) => `Semana del ${shortWeek(w.weekStart)}`),
    datasets: [
      {
        label: 'Regalos entre alumnos',
        data: weeks.map((w) => w.studentGifts),
        backgroundColor: COLORS.primary,
      },
      {
        label: 'Regalos de profes',
        data: weeks.map((w) => w.coachGifts),
        backgroundColor: COLORS.secondary,
      },
      {
        label: 'Entregas de El Templo',
        data: weeks.map((w) => w.grants),
        backgroundColor: COLORS.warning,
      },
    ],
  };
});

const auraChartOptions: ChartOptions<'bar'> = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: { legend: { position: 'bottom' } },
  scales: {
    x: { stacked: true },
    y: { stacked: true, beginAtZero: true, ticks: { precision: 0 } },
  },
};

function formatDate(iso: string): string {
  const [year, month, day] = iso.split('-');
  return `${day}/${month}/${year}`;
}

const encuentroColumns: QTableColumn<CommunityEncuentroRow>[] = [
  { name: 'title', label: 'Encuentro', field: 'title', align: 'left', sortable: true },
  {
    name: 'date',
    label: 'Fecha',
    field: 'date',
    align: 'left',
    sortable: true,
    format: (val: string) => formatDate(val),
  },
  { name: 'going', label: 'En lista', field: 'going', align: 'right', sortable: true },
  { name: 'waiting', label: 'En espera', field: 'waiting', align: 'right', sortable: true },
  { name: 'left', label: 'Bajas', field: 'left', align: 'right', sortable: true },
  {
    name: 'capacity',
    label: 'Cupo',
    field: 'capacity',
    align: 'right',
    format: (val: number | null) => (val === null ? 'Sin cupo' : String(val)),
  },
];
</script>
