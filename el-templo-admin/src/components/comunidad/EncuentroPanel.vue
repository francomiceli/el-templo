<!-- Fase 219 (plan 17, D-19, D-24, D-28, D-29, pantalla 4): panel lateral (368) de la pestaña Encuentros.
     Sketch 040 C. Sin nada elegido: cabecera, texto de ayuda y los próximos encuentros (lista corta que se
     elige con un toque). Con un encuentro elegido: cabecera oscura, contador (lo que manda el servidor: en
     un reservable son las reservas de ese día, DP-45) y acciones en columna.
     Permisos: "Ver anotados" lo tiene todo el que ve la pestaña; "Editar esta fecha", "Sumar fechas" y
     "Cancelar esta fecha" solo con `canWrite` (D-19; el servidor responde 403 igual). Una fecha cancelada
     solo se puede mirar: la cancelación no se revierte (UI-SPEC decisión 6).
     "Editar" y "Sumar fechas" piden el detalle (`get`) para tener `groupDates` y `scheduleDayOfWeek`.
     La pestaña (plan 18) escucha `select`, `edit` y `changed`. Textos: ENCUENTROS_ADMIN_COPY. -->
<template>
  <aside class="enc-panel" data-test="encuentro-panel">
    <!-- Nada elegido -->
    <template v-if="!selected">
      <header class="enc-panel__head">
        <q-icon name="celebration" size="20px" />
        <h3 class="enc-heading enc-panel__title">{{ COPY.panel.emptyHeader }}</h3>
      </header>
      <div class="enc-panel__body">
        <p class="enc-body enc-panel__muted" data-test="encuentro-panel-empty">
          {{ COPY.panel.empty }}
        </p>
        <template v-if="upcomingItems.length > 0">
          <div class="enc-caption-strong enc-panel__upcoming-title">
            {{ COPY.panel.upcomingTitle }}
          </div>
          <ul class="enc-panel__upcoming">
            <li v-for="item in upcomingItems" :key="item.id">
              <button
                type="button"
                class="enc-panel__upcoming-item"
                data-test="encuentro-panel-upcoming"
                @click="emit('select', item)"
              >
                <span class="enc-body-strong enc-panel__upcoming-name">{{ item.title }}</span>
                <span class="enc-caption enc-panel__muted">
                  {{ shortDateEs(item.date) }} · {{ barCounter(item) }}
                </span>
              </button>
            </li>
          </ul>
        </template>
      </div>
    </template>

    <!-- Encuentro elegido -->
    <template v-else>
      <header class="enc-panel__head" data-test="encuentro-panel-head">
        <q-icon name="event" size="20px" />
        <div class="enc-panel__head-text">
          <h3 class="enc-heading enc-panel__title">{{ selected.title }}</h3>
          <div class="enc-caption enc-panel__date">
            {{ shortDateEs(selected.date) }}
            <q-badge
              v-if="cancelled"
              color="negative"
              :label="COPY.panel.cancelledTag"
              class="enc-panel__tag"
              data-test="encuentro-panel-cancelled"
            />
          </div>
        </div>
      </header>

      <div class="enc-panel__body">
        <div class="enc-display enc-panel__counter" data-test="encuentro-panel-counter">
          {{ counterText }}
        </div>
        <div class="enc-caption enc-panel__muted">
          {{ COPY.panel.goingCounterLabel }}
          <template v-if="selected.waitlistCount > 0">
            · {{ COPY.waitlistCaption(selected.waitlistCount) }}
          </template>
        </div>
        <p class="enc-caption enc-panel__muted enc-panel__own">{{ COPY.panel.ownAttendees }}</p>

        <div class="enc-panel__actions">
          <q-btn
            flat
            no-caps
            align="left"
            icon="groups"
            class="enc-touch"
            :label="COPY.actions.viewAttendees"
            data-test="encuentro-panel-attendees"
            @click="attendeesOpen = true"
          />

          <template v-if="canWrite && !cancelled">
            <q-btn
              flat
              no-caps
              align="left"
              icon="edit"
              class="enc-touch"
              :label="COPY.actions.editDate"
              :loading="busy === 'edit'"
              :disable="busy !== null"
              data-test="encuentro-panel-edit"
              @click="onEdit"
            >
              <template #loading><q-spinner size="18px" /></template>
            </q-btn>

            <q-btn
              v-if="selected.groupSize < MAX_DATES"
              flat
              no-caps
              align="left"
              icon="add"
              class="enc-touch"
              :label="COPY.actions.addDates"
              :loading="busy === 'load-dates'"
              :disable="busy !== null"
              data-test="encuentro-panel-add"
              @click="onOpenAddDates"
            >
              <template #loading><q-spinner size="18px" /></template>
              <q-popup-proxy
                v-model="addOpen"
                no-parent-event
                transition-show="scale"
                transition-hide="scale"
              >
                <div class="enc-panel__picker">
                  <q-date
                    v-model="pendingDates"
                    multiple
                    minimal
                    first-day-of-week="1"
                    color="primary"
                    :options="addDateOptions"
                  />
                  <div class="enc-panel__picker-foot">
                    <q-btn
                      unelevated
                      no-caps
                      color="primary"
                      class="enc-touch"
                      :label="COPY.addDatesLabel(pendingDates.length)"
                      :disable="pendingDates.length === 0 || busy === 'add'"
                      :loading="busy === 'add'"
                      data-test="encuentro-panel-add-confirm"
                      @click="onConfirmAddDates"
                    />
                  </div>
                </div>
              </q-popup-proxy>
            </q-btn>

            <q-btn
              flat
              no-caps
              align="left"
              icon="event_busy"
              color="negative"
              class="enc-touch"
              :label="COPY.actions.cancelDate"
              :disable="busy !== null"
              data-test="encuentro-panel-cancel"
              @click="onCancel"
            />
          </template>
        </div>

        <p
          v-if="canWrite && !cancelled && selected.mode === 'asisto'"
          class="enc-caption enc-panel__muted"
          data-test="encuentro-panel-cancel-notice"
        >
          {{ COPY.panel.cancelNotice }}
        </p>
        <p
          v-if="!canWrite"
          class="enc-caption enc-panel__muted"
          data-test="encuentro-panel-readonly"
        >
          {{ COPY.panel.readOnly }}
        </p>
      </div>
    </template>

    <EncuentroAnotadosDialog v-model="attendeesOpen" :encuentro="selected" />
  </aside>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import axios from 'axios';
import { useQuasar } from 'quasar';
import { ENCUENTROS_ADMIN_COPY as COPY } from 'src/constants/encuentros-copy';
import { useEncuentrosApi } from 'src/composables/useEncuentrosApi';
import type { AdminEncuentroDetail, AdminEncuentroSummary } from 'src/types/encuentros';
import { createLogger } from 'src/utils/logger';
import { barCounter } from 'src/utils/encuentro-calendar';
import {
  MAX_DATES,
  isDateSelectable,
  longDateEs,
  qdateToIso,
  shortDateEs,
} from 'src/utils/encuentro-wizard';
import EncuentroAnotadosDialog from 'src/components/comunidad/EncuentroAnotadosDialog.vue';

const log = createLogger('EncuentroPanel');
const $q = useQuasar();
const { get, cancel, addDates } = useEncuentrosApi();

const props = defineProps<{
  selected: AdminEncuentroSummary | null;
  /** Los próximos encuentros (activos, hasta 5) para cuando no hay nada elegido. */
  upcomingItems: AdminEncuentroSummary[];
  /** Dueño o admin: puede editar, sumar fechas y cancelar (D-19). */
  canWrite: boolean;
  /** Hoy, YYYY-MM-DD (día local de la sede). */
  today: string;
}>();

const emit = defineEmits<{
  select: [e: AdminEncuentroSummary];
  edit: [detail: AdminEncuentroDetail];
  /** Después de cancelar o sumar fechas: la pestaña recarga el mes. */
  changed: [];
}>();

type Busy = 'edit' | 'load-dates' | 'add' | 'cancel' | null;

const busy = ref<Busy>(null);
const attendeesOpen = ref(false);
const addOpen = ref(false);
/** "YYYY/MM/DD" (formato de `q-date`): las fechas nuevas que se van tildando. */
const pendingDates = ref<string[]>([]);
/** Detalle del encuentro elegido, pedido al abrir "Sumar fechas". */
const detail = ref<AdminEncuentroDetail | null>(null);

const cancelled = computed(() => props.selected?.status === 'cancelado');

/** "14/20" con cupo, "132" sin cupo (el servidor ya cuenta las reservas en un reservable). */
const counterText = computed(() => {
  const e = props.selected;
  if (!e) return '';
  return e.capacity === null ? String(e.goingCount) : `${e.goingCount}/${e.capacity}`;
});

// Otro encuentro elegido: se cierra lo que quedó abierto del anterior.
watch(
  () => props.selected?.id,
  () => {
    addOpen.value = false;
    attendeesOpen.value = false;
    pendingDates.value = [];
    detail.value = null;
  }
);

/** El mensaje en español del servidor (`response.data.message`), si vino. */
function serverMessage(err: unknown): string | null {
  if (!axios.isAxiosError(err)) return null;
  const message: unknown = err.response?.data?.message;
  return typeof message === 'string' && message.trim() ? message : null;
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function notifyFailure(fallback: string, err: unknown): void {
  $q.notify({ type: 'negative', message: serverMessage(err) ?? fallback });
}

// ── Editar esta fecha ──

async function onEdit(): Promise<void> {
  const e = props.selected;
  if (!e || busy.value !== null) return;
  busy.value = 'edit';
  try {
    emit('edit', await get(e.id));
  } catch (err: unknown) {
    log.error('No se pudo abrir el encuentro para editar', { id: e.id, error: errorText(err) });
    notifyFailure(COPY.saveError, err);
  } finally {
    busy.value = null;
  }
}

// ── Sumar fechas ──

/** Fechas activas del grupo (ISO): cuentan para el tope de 6. */
const activeGroupDates = computed(() =>
  (detail.value?.groupDates ?? []).filter((d) => d.status === 'activo').map((d) => d.date)
);
/** Todas las fechas ya cargadas, también las canceladas: no se vuelven a ofrecer. */
const loadedDates = computed(() => (detail.value?.groupDates ?? []).map((d) => d.date));

function addDateOptions(qdate: string): boolean {
  const e = props.selected;
  if (!e) return false;
  if (loadedDates.value.includes(qdateToIso(qdate))) return false;
  return isDateSelectable(qdate, {
    today: props.today,
    mode: e.mode,
    scheduleDayOfWeek: detail.value?.scheduleDayOfWeek ?? null,
    selected: [...activeGroupDates.value, ...pendingDates.value.map(qdateToIso)],
  });
}

async function onOpenAddDates(): Promise<void> {
  const e = props.selected;
  if (!e || busy.value !== null) return;
  busy.value = 'load-dates';
  try {
    detail.value = await get(e.id);
    pendingDates.value = [];
    addOpen.value = true;
  } catch (err: unknown) {
    log.error('No se pudo cargar el grupo del encuentro', { id: e.id, error: errorText(err) });
    notifyFailure(COPY.saveError, err);
  } finally {
    busy.value = null;
  }
}

async function onConfirmAddDates(): Promise<void> {
  const e = props.selected;
  if (!e || busy.value !== null || pendingDates.value.length === 0) return;
  const dates = [...new Set(pendingDates.value.map(qdateToIso))].sort();
  busy.value = 'add';
  try {
    await addDates(e.id, dates);
    addOpen.value = false;
    pendingDates.value = [];
    $q.notify({ type: 'positive', message: COPY.datesAdded });
    emit('changed');
  } catch (err: unknown) {
    log.error('No se pudieron sumar las fechas', { id: e.id, error: errorText(err) });
    notifyFailure(COPY.saveError, err);
  } finally {
    busy.value = null;
  }
}

// ── Cancelar esta fecha ──

function onCancel(): void {
  const e = props.selected;
  if (!e || busy.value !== null) return;
  const hasGroup = e.groupSize > 1;
  $q.dialog({
    title: COPY.cancelConfirmTitle(longDateEs(e.date)),
    message:
      e.mode === 'reservable'
        ? COPY.cancelConfirmMessageReservable(hasGroup)
        : COPY.cancelConfirmMessage(e.goingCount, hasGroup),
    persistent: true,
    cancel: { label: COPY.confirm.cancelBack, flat: true, noCaps: true },
    ok: { label: COPY.confirm.cancelOk, color: 'negative', unelevated: true, noCaps: true },
  }).onOk(() => {
    void doCancel(e);
  });
}

async function doCancel(e: AdminEncuentroSummary): Promise<void> {
  if (busy.value !== null) return;
  busy.value = 'cancel';
  try {
    await cancel(e.id);
    $q.notify({ type: 'positive', message: COPY.cancelled });
    emit('changed');
  } catch (err: unknown) {
    log.error('No se pudo cancelar el encuentro', { id: e.id, error: errorText(err) });
    notifyFailure(COPY.cancelError, err);
  } finally {
    busy.value = null;
  }
}
</script>

<style lang="scss" scoped>
@import 'src/css/encuentros';

.enc-caption {
  @include enc-caption;
}

.enc-caption-strong {
  @include enc-caption-strong;
}

.enc-body {
  @include enc-body;
}

.enc-body-strong {
  @include enc-body-strong;
}

.enc-heading {
  @include enc-heading;
  margin: 0;
}

.enc-display {
  @include enc-display;
}

.enc-touch {
  @include enc-touch;
}

.enc-panel {
  width: 368px;
  flex: none;
  align-self: flex-start;
  overflow: hidden;
  background: #fff;
  border: 1px solid $enc-line;
  border-radius: 12px;
}

@media (max-width: 1023px) {
  .enc-panel {
    width: 100%;
  }
}

.enc-panel__head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px;
  color: #fff;
  background: $enc-ink;
}

.enc-panel__head-text {
  min-width: 0;
}

.enc-panel__title {
  color: #fff;
  overflow-wrap: anywhere;
}

.enc-panel__date {
  color: #c9bba6;
}

.enc-panel__tag {
  margin-left: 8px;
}

.enc-panel__body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
}

.enc-panel__muted {
  margin: 0;
  color: $enc-muted;
}

.enc-panel__counter {
  color: $enc-ink;
}

.enc-panel__own {
  margin-top: 4px;
}

.enc-panel__actions {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 8px;
}

.enc-panel__upcoming-title {
  margin-top: 8px;
  color: $enc-ink;
}

.enc-panel__upcoming {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 0;
  margin: 0;
  list-style: none;
}

.enc-panel__upcoming-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: 100%;
  min-height: 44px;
  padding: 8px 12px;
  text-align: left;
  cursor: pointer;
  background: $enc-soft;
  border: 1px solid $enc-line;
  border-radius: 8px;

  &:focus-visible {
    outline: 2px solid $enc-terracotta;
    outline-offset: 2px;
  }
}

.enc-panel__upcoming-name {
  color: $enc-ink;
}

.enc-panel__picker {
  padding-bottom: 8px;
}

.enc-panel__picker-foot {
  display: flex;
  justify-content: flex-end;
  padding: 0 16px;
}
</style>
