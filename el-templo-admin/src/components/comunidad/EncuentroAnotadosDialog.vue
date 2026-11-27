<!-- Fase 219 (plan 17, D-24, DP-38, pantalla 6): anotados y lista de espera de UNA fecha de un encuentro.
     "Asisto": la lista sale de `GET /admin/encuentros/:id/attendees` (gerencia ve a todos, los ocultos
     para sus compañeros van marcados con el ícono del ojo tachado). Reservable: no tiene lista propia, salen las
     reservas de su horario en esa fecha (`slotDetail`): reservado, QR escaneado y confirmado van como
     anotados; lista de espera, como espera; cancelado y "no asistió" no cuentan. Un contador descarta las
     respuestas viejas si se abre otra fecha con una en vuelo. Textos: ENCUENTROS_ADMIN_COPY. -->
<template>
  <q-dialog :model-value="modelValue" @update:model-value="onToggle">
    <q-card class="enc-attendees" data-test="encuentro-anotados">
      <q-card-section class="enc-attendees__head">
        <div class="enc-heading" data-test="encuentro-anotados-title">{{ title }}</div>
        <p class="enc-caption enc-attendees__help">{{ COPY.attendees.help }}</p>
      </q-card-section>

      <q-card-section class="enc-attendees__body">
        <template v-if="loadState === 'loading'">
          <q-skeleton type="text" />
          <q-skeleton type="text" />
          <q-skeleton type="text" />
        </template>

        <q-banner
          v-else-if="loadState === 'error'"
          rounded
          class="bg-negative text-white"
          data-test="encuentro-anotados-error"
        >
          {{ COPY.attendees.loadError }}
          <template #action>
            <q-btn flat no-caps class="enc-touch" :label="COPY.retry" @click="load" />
          </template>
        </q-banner>

        <p
          v-else-if="going.length === 0 && waitlist.length === 0"
          class="enc-body enc-attendees__empty"
          data-test="encuentro-anotados-empty"
        >
          {{ COPY.attendees.empty }}
        </p>

        <template v-else>
          <div v-if="going.length > 0">
            <div class="enc-body-strong enc-attendees__table-title">
              {{ COPY.countedTitle(COPY.attendees.goingTitle, going.length) }}
            </div>
            <q-markup-table flat dense>
              <thead>
                <tr>
                  <th class="text-left">{{ COPY.attendees.colName }}</th>
                  <th class="text-left">{{ COPY.attendees.colBranch }}</th>
                  <th class="text-left">{{ COPY.attendees.colSigned }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in going" :key="row.key" data-test="encuentro-anotados-row">
                  <td class="text-left">
                    {{ row.name }}
                    <q-icon
                      v-if="row.hidden"
                      name="visibility_off"
                      size="16px"
                      class="enc-attendees__hidden"
                      :aria-label="COPY.attendees.hiddenTooltip"
                    >
                      <q-tooltip>{{ COPY.attendees.hiddenTooltip }}</q-tooltip>
                    </q-icon>
                  </td>
                  <td class="text-left">{{ row.branch }}</td>
                  <td class="text-left">{{ row.signed }}</td>
                </tr>
              </tbody>
            </q-markup-table>
          </div>

          <div v-if="waitlist.length > 0" class="enc-attendees__waitlist">
            <div class="enc-body-strong enc-attendees__table-title">
              {{ COPY.countedTitle(COPY.attendees.waitlistTitle, waitlist.length) }}
            </div>
            <q-markup-table flat dense>
              <thead>
                <tr>
                  <th class="text-left">{{ COPY.attendees.colName }}</th>
                  <th class="text-left">{{ COPY.attendees.colBranch }}</th>
                  <th class="text-left">{{ COPY.attendees.colPosition }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in waitlist" :key="row.key" data-test="encuentro-espera-row">
                  <td class="text-left">{{ row.name }}</td>
                  <td class="text-left">{{ row.branch }}</td>
                  <td class="text-left">{{ COPY.positionLabel(row.position) }}</td>
                </tr>
              </tbody>
            </q-markup-table>
          </div>
        </template>
      </q-card-section>

      <q-card-actions align="right">
        <q-btn
          v-close-popup
          flat
          no-caps
          class="enc-touch"
          :label="COPY.attendees.close"
          data-test="encuentro-anotados-close"
        />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { ENCUENTROS_ADMIN_COPY as COPY } from 'src/constants/encuentros-copy';
import { useEncuentrosApi } from 'src/composables/useEncuentrosApi';
import type { AdminEncuentroAttendees, AdminEncuentroSummary } from 'src/types/encuentros';
import type { SlotDetailView } from 'src/types/scheduling';
import { createLogger } from 'src/utils/logger';
import { shortDateEs } from 'src/utils/encuentro-wizard';

const log = createLogger('EncuentroAnotadosDialog');
const api = useEncuentrosApi();

const props = defineProps<{
  modelValue: boolean;
  encuentro: AdminEncuentroSummary | null;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: boolean];
}>();

type LoadState = 'idle' | 'loading' | 'ready' | 'error';

interface GoingRow {
  key: string;
  name: string;
  branch: string;
  signed: string;
  hidden: boolean;
}

interface WaitRow {
  key: string;
  name: string;
  branch: string;
  position: number;
}

const loadState = ref<LoadState>('idle');
const going = ref<GoingRow[]>([]);
const waitlist = ref<WaitRow[]>([]);

const title = computed(() =>
  props.encuentro
    ? COPY.attendeesDialogTitle(props.encuentro.title, shortDateEs(props.encuentro.date))
    : COPY.attendees.goingTitle
);

/** Fecha corta del momento en que se anotó (día local del navegador); vacío si no es una fecha. */
function signedLabel(signedAt: string): string {
  const d = new Date(signedAt);
  if (Number.isNaN(d.getTime())) return '';
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return shortDateEs(`${d.getFullYear()}-${mm}-${dd}`);
}

function fromAttendees(data: AdminEncuentroAttendees): void {
  going.value = data.going.map((a) => ({
    key: `g-${a.userId}`,
    name: `${a.firstName} ${a.lastName}`.trim(),
    branch: a.branchName,
    signed: signedLabel(a.signedAt),
    hidden: a.hidden,
  }));
  waitlist.value = data.waitlist.map((a) => ({
    key: `w-${a.userId}`,
    name: `${a.firstName} ${a.lastName}`.trim(),
    branch: a.branchName,
    position: a.position,
  }));
}

/** Reservable (DP-38): las reservas del horario en esa fecha. Cancelado y "no asistió" no cuentan. */
function fromSlotDetail(detail: SlotDetailView): void {
  const branchOf = (memberBranchName: string | null): string =>
    memberBranchName ?? detail.schedule.branchName;
  going.value = detail.bookings
    .filter((b) => ['reservado', 'qr_escaneado', 'confirmado'].includes(b.status))
    .sort((a, b) => a.bookedAt.localeCompare(b.bookedAt))
    .map((b) => ({
      key: `g-${b.id}`,
      name: b.memberName,
      branch: branchOf(b.memberBranchName),
      signed: signedLabel(b.bookedAt),
      hidden: false,
    }));
  waitlist.value = detail.bookings
    .filter((b) => b.status === 'lista_espera')
    .sort((a, b) => (a.waitlistPosition ?? 0) - (b.waitlistPosition ?? 0))
    .map((b, i) => ({
      key: `w-${b.id}`,
      name: b.memberName,
      branch: branchOf(b.memberBranchName),
      position: b.waitlistPosition ?? i + 1,
    }));
}

let loadSeq = 0;

async function load(): Promise<void> {
  const e = props.encuentro;
  if (!e) return;
  const seq = ++loadSeq;
  loadState.value = 'loading';
  try {
    if (e.mode === 'reservable') {
      if (e.scheduleId === null) {
        // Horario borrado: no hay reservas que mostrar.
        going.value = [];
        waitlist.value = [];
      } else {
        const detail = await api.slotDetail(e.scheduleId, e.date);
        if (seq !== loadSeq) return;
        fromSlotDetail(detail);
      }
    } else {
      const data = await api.attendees(e.id);
      if (seq !== loadSeq) return;
      fromAttendees(data);
    }
    loadState.value = 'ready';
  } catch (err: unknown) {
    if (seq !== loadSeq) return;
    log.error('No se pudieron cargar los anotados', {
      id: e.id,
      error: err instanceof Error ? err.message : String(err),
    });
    loadState.value = 'error';
  }
}

watch(
  () => [props.modelValue, props.encuentro?.id] as const,
  ([open]) => {
    if (open) {
      void load();
    } else {
      // Cierra: se descarta lo que venga en vuelo y la próxima apertura arranca limpia.
      loadSeq++;
      going.value = [];
      waitlist.value = [];
      loadState.value = 'idle';
    }
  },
  { immediate: true }
);

function onToggle(value: boolean): void {
  emit('update:modelValue', value);
}
</script>

<style lang="scss" scoped>
@import 'src/css/encuentros';

.enc-caption {
  @include enc-caption;
}

.enc-body {
  @include enc-body;
}

.enc-body-strong {
  @include enc-body-strong;
}

.enc-heading {
  @include enc-heading;
  color: $enc-ink;
}

.enc-touch {
  @include enc-touch;
}

.enc-attendees {
  width: 560px;
  max-width: 94vw;
}

.enc-attendees__help {
  margin: 4px 0 0;
  color: $enc-muted;
}

.enc-attendees__body {
  max-height: 60vh;
  overflow-y: auto;
}

.enc-attendees__empty {
  margin: 0;
  color: $enc-muted;
}

.enc-attendees__table-title {
  margin-bottom: 4px;
  color: $enc-ink;
}

.enc-attendees__waitlist {
  margin-top: 16px;
}

.enc-attendees__hidden {
  margin-left: 4px;
  color: #8a8472;
  vertical-align: text-bottom;
}
</style>
