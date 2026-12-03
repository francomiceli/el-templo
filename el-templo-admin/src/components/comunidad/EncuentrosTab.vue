<!-- Fase 219 (plan 18, D-05, D-19, D-24, D-28, D-29, pantalla 4): pestaña Encuentros de Gerencia → Comunidad.
     Sketch 040 C. Dos vistas dentro de la misma pestaña: el calendario del mes (lunes a domingo, domingo
     incluido) con el panel lateral (EncuentroPanel, plan 17) y el paso a paso (EncuentroWizard, planes 15 y
     16), que reemplaza al calendario mientras se arma o se edita (no es un diálogo).
     Tocar un día vacío de hoy en adelante abre el paso a paso con esa fecha tildada (solo `canWrite`, D-19);
     "Nuevo encuentro" lo abre sin fecha. Tocar una barra elige el encuentro en el panel (también las de días
     pasados). "Editar esta fecha" abre el paso a paso en modo edición con esa sola fecha (D-29).
     El contador de cada barra lo manda el servidor: en un reservable sale de las reservas del horario (DP-45).
     La UI solo oculta: el servidor responde 403 a admin_sede en toda escritura y filtra la lista por sus sedes.
     Borradores (hotfix de textos de avisos): arriba del calendario, si hay, la sección "Borradores" (solo
     `canWrite`: la API los reserva a owner y admin). Tocar uno abre el paso a paso con lo guardado, en el paso
     1; el ícono de borrar pide confirmación.
     Textos: ENCUENTROS_ADMIN_COPY. -->
<template>
  <div class="enc-tab q-pt-md" data-test="encuentros-tab">
    <!-- Paso a paso -->
    <EncuentroWizard
      v-if="view === 'wizard'"
      :mode="wizardMode"
      :initial-date="wizardInitialDate"
      :detail="wizardDetail"
      :going-count="wizardGoingCount"
      :branches="branches"
      :today="today"
      :initial-form="wizardInitialForm"
      :draft-id="wizardDraftId"
      :can-save-draft="canWrite"
      @exit="backToCalendar"
      @published="onPublished"
      @saved="onSaved"
    />

    <!-- Calendario -->
    <template v-else>
      <div class="enc-tab__top">
        <div class="enc-tab__intro">
          <h2 class="enc-heading enc-tab__title">{{ COPY.title }}</h2>
          <p class="enc-caption enc-tab__help">{{ COPY.calendarHelp }}</p>
        </div>
        <q-btn
          v-if="canWrite"
          unelevated
          no-caps
          color="primary"
          icon="add"
          class="enc-touch"
          :label="COPY.newButton"
          data-test="encuentros-new"
          @click="openCreate(null)"
        />
      </div>

      <section
        v-if="canWrite && drafts.length > 0"
        class="enc-drafts"
        :aria-label="COPY.drafts.title"
        data-test="encuentros-drafts"
      >
        <h3 class="enc-heading enc-drafts__title">{{ COPY.drafts.title }}</h3>
        <p class="enc-caption enc-drafts__help">{{ COPY.drafts.help }}</p>
        <ul class="enc-drafts__list">
          <li v-for="draft in drafts" :key="draft.id" class="enc-drafts__item">
            <button
              type="button"
              class="enc-drafts__open"
              :disabled="openingDraftId !== null"
              data-test="encuentros-draft-open"
              @click="openDraft(draft)"
            >
              <span class="enc-body-strong enc-drafts__name">
                {{ draft.title || COPY.drafts.noName }}
              </span>
              <span class="enc-caption enc-drafts__meta">
                {{ COPY.drafts.savedLine(draftDate(draft.updatedAt), draft.updatedByName) }}
              </span>
            </button>
            <q-btn
              flat
              round
              icon="delete_outline"
              class="enc-touch"
              :aria-label="COPY.drafts.deleteAria(draft.title || COPY.drafts.noName)"
              data-test="encuentros-draft-delete"
              @click="confirmDeleteDraft(draft)"
            />
          </li>
        </ul>
      </section>

      <q-banner
        v-if="status === 'error'"
        rounded
        class="bg-negative text-white q-mb-md"
        data-test="encuentros-error"
      >
        {{ COPY.loadError }}
        <template #action>
          <q-btn flat no-caps color="white" :label="COPY.retry" @click="load()" />
        </template>
      </q-banner>

      <div class="enc-tab__layout">
        <section class="enc-cal">
          <header class="enc-cal__nav">
            <h3 class="enc-heading enc-cal__month" data-test="encuentros-month">
              {{ monthTitle }}
            </h3>
            <div class="enc-cal__arrows">
              <q-btn
                flat
                round
                icon="chevron_left"
                class="enc-touch"
                :aria-label="COPY.prevMonth"
                data-test="encuentros-prev"
                @click="shiftMonth(-1)"
              />
              <q-btn
                flat
                round
                icon="chevron_right"
                class="enc-touch"
                :aria-label="COPY.nextMonth"
                data-test="encuentros-next"
                @click="shiftMonth(1)"
              />
            </div>
          </header>

          <q-skeleton
            v-if="status === 'loading'"
            height="520px"
            square
            data-test="encuentros-loading"
          />

          <div v-else class="enc-cal__grid" role="grid" :aria-label="COPY.calendarAria">
            <div
              v-for="(name, i) in COPY.weekdaysShort"
              :key="`h-${i}`"
              class="enc-caption-strong enc-cal__weekday"
              role="columnheader"
            >
              {{ name }}
            </div>

            <template v-for="week in grid" :key="week[0]?.iso">
              <div
                v-for="cell in week"
                :key="cell.iso"
                class="enc-cal__cell"
                :class="{
                  'enc-cal__cell--other': !cell.inMonth,
                  'enc-cal__cell--today': cell.isToday,
                }"
                role="gridcell"
                data-test="encuentros-cell"
              >
                <!-- Día vacío, de hoy en adelante: abre el paso a paso con esa fecha -->
                <button
                  v-if="canCreateOn(cell)"
                  type="button"
                  class="enc-cal__create"
                  :aria-label="COPY.createOnDayAria(longDateEs(cell.iso))"
                  data-test="encuentros-day"
                  @click="openCreate(cell.iso)"
                />
                <span class="enc-cal__day" :class="{ 'enc-cal__day--today': cell.isToday }">
                  {{ cell.day }}
                  <template v-if="cell.isToday">{{ COPY.todaySuffix }}</template>
                </span>
                <div class="enc-cal__bars">
                  <button
                    v-for="e in itemsByDate.get(cell.iso) ?? []"
                    :key="e.id"
                    type="button"
                    class="enc-cal__bar"
                    :class="{
                      'enc-cal__bar--cancelled': e.status === 'cancelado',
                      'enc-cal__bar--selected': selected?.id === e.id,
                    }"
                    :style="barStyle(e)"
                    :aria-label="COPY.barAria(barLabel(e), barCounter(e), e.status === 'cancelado')"
                    :aria-pressed="selected?.id === e.id"
                    data-test="encuentros-bar"
                    @click="selected = e"
                  >
                    <span class="enc-cal__bar-text">{{ barLabel(e) }}</span>
                    <small class="enc-cal__bar-count">{{ barCounter(e) }}</small>
                  </button>
                </div>
              </div>
            </template>
          </div>

          <ul class="enc-cal__legend enc-caption" data-test="encuentros-legend">
            <li>
              <span class="enc-cal__swatch" :style="{ background: BAR_COLORS.unica }" />
              {{ COPY.legend.single }}
            </li>
            <li>
              <span class="enc-cal__swatch" :style="{ background: BAR_COLORS.grupo }" />
              {{ COPY.legend.group }}
            </li>
            <li>
              <span class="enc-cal__swatch" :style="{ background: BAR_COLORS.reservable }" />
              {{ COPY.legend.reservable }}
            </li>
            <li>
              <span
                class="enc-cal__swatch enc-cal__swatch--cancelled"
                :style="{ background: BAR_COLORS.cancelada.bg }"
              />
              {{ COPY.legend.cancelled }}
            </li>
          </ul>
        </section>

        <EncuentroPanel
          :selected="selected"
          :upcoming-items="upcomingItems"
          :can-write="canWrite"
          :today="today"
          @select="selected = $event"
          @edit="openEdit"
          @changed="load()"
        />
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import axios from 'axios';
import { useAuthStore } from 'src/stores/useAuthStore';
import { useEncuentrosApi } from 'src/composables/useEncuentrosApi';
import { useMembersApi } from 'src/composables/useMembersApi';
import { COMUNIDAD_ENCUENTROS_WRITE_ROLES } from 'src/config/templo-config';
import { ENCUENTROS_ADMIN_COPY as COPY } from 'src/constants/encuentros-copy';
import {
  BAR_COLORS,
  barCounter,
  barKind,
  barLabel,
  monthGrid,
  monthLabel,
  monthRange,
  upcoming,
  type CalendarCell,
} from 'src/utils/encuentro-calendar';
import {
  formFromDraft,
  longDateEs,
  shortDateEs,
  type WizardForm,
} from 'src/utils/encuentro-wizard';
import { todayInTz } from 'src/utils/tz';
import { createLogger } from 'src/utils/logger';
import { useQuasar } from 'quasar';
import type { BranchOption } from 'src/types/member';
import type {
  AdminEncuentroDetail,
  AdminEncuentroSummary,
  EncuentroDraftListItem,
} from 'src/types/encuentros';
import EncuentroPanel from 'src/components/comunidad/EncuentroPanel.vue';
import EncuentroWizard from 'src/components/comunidad/EncuentroWizard.vue';

const log = createLogger('EncuentrosTab');
const FALLBACK_TIMEZONE = 'America/Argentina/Buenos_Aires';

const $q = useQuasar();
const authStore = useAuthStore();
const encuentrosApi = useEncuentrosApi();
const membersApi = useMembersApi();

// Solo owner y admin crean y editan (D-19); admin_sede mira. El servidor responde 403 igual.
const canWrite = computed(() => {
  const role = authStore.user?.role;
  return role !== undefined && COMUNIDAD_ENCUENTROS_WRITE_ROLES.includes(role);
});

// ── Estado ──

const branches = ref<BranchOption[]>([]);
const view = ref<'calendar' | 'wizard'>('calendar');
const wizardMode = ref<'create' | 'edit'>('create');
const wizardInitialDate = ref<string | null>(null);
const wizardDetail = ref<AdminEncuentroDetail | null>(null);
const wizardGoingCount = ref(0);
/** Borrador abierto: su formulario ya armado y su id (null si es un alta en blanco). */
const wizardInitialForm = ref<WizardForm | null>(null);
const wizardDraftId = ref<number | null>(null);
const drafts = ref<EncuentroDraftListItem[]>([]);
/** Id del borrador que se está abriendo (para no abrir dos a la vez). */
const openingDraftId = ref<number | null>(null);

// "Hoy" es el día local de la sede (la primera con zona horaria; Buenos Aires si no hay ninguna).
const timezone = computed(
  () => branches.value.find((b) => !b.isVirtual && b.timezone)?.timezone ?? FALLBACK_TIMEZONE
);
const today = ref(todayInTz(FALLBACK_TIMEZONE));

const initial = today.value.split('-').map(Number);
const year = ref(initial[0] ?? new Date().getFullYear());
const month = ref(initial[1] ?? new Date().getMonth() + 1);

const items = ref<AdminEncuentroSummary[]>([]);
const status = ref<'loading' | 'ready' | 'error'>('loading');
const selected = ref<AdminEncuentroSummary | null>(null);
let loadSeq = 0;

// ── Datos derivados ──

const grid = computed(() => monthGrid(year.value, month.value, today.value));
const monthTitle = computed(() => monthLabel(year.value, month.value));

const itemsByDate = computed(() => {
  const map = new Map<string, AdminEncuentroSummary[]>();
  for (const e of items.value) {
    const list = map.get(e.date);
    if (list) list.push(e);
    else map.set(e.date, [e]);
  }
  for (const list of map.values()) {
    list.sort((a, b) => a.startTime.localeCompare(b.startTime));
  }
  return map;
});

const upcomingItems = computed(() => upcoming(items.value, today.value, 30, 5));

/** Solo un día vacío del mes, de hoy en adelante, y solo quien puede escribir. */
function canCreateOn(cell: CalendarCell): boolean {
  return (
    canWrite.value &&
    cell.inMonth &&
    !cell.isPast &&
    (itemsByDate.value.get(cell.iso) ?? []).length === 0
  );
}

function barStyle(e: AdminEncuentroSummary): Record<string, string> {
  const kind = barKind(e);
  if (kind === 'cancelada') {
    return { background: BAR_COLORS.cancelada.bg, color: BAR_COLORS.cancelada.text };
  }
  return { background: BAR_COLORS[kind] };
}

// ── Carga ──

/**
 * Pide el mes que se ve. Descarta respuestas viejas (`loadSeq`). El encuentro elegido se reemplaza por el
 * del mismo id de la lista nueva (o por `selectId`, si viene) y queda en null si ya no está, para que el
 * panel no muestre un contador viejo.
 */
async function load(selectId?: number): Promise<void> {
  const seq = ++loadSeq;
  const keepId = selectId ?? selected.value?.id ?? null;
  status.value = 'loading';
  try {
    const { from, to } = monthRange(year.value, month.value);
    const list = await encuentrosApi.list(from, to);
    if (seq !== loadSeq) return;
    items.value = list;
    selected.value = keepId === null ? null : (list.find((e) => e.id === keepId) ?? null);
    status.value = 'ready';
  } catch (err: unknown) {
    if (seq !== loadSeq) return;
    log.warn('No se pudo cargar el mes de encuentros', {
      error: err instanceof Error ? err.message : String(err),
    });
    status.value = 'error';
  }
}

function shiftMonth(delta: number): void {
  const index = year.value * 12 + (month.value - 1) + delta;
  year.value = Math.floor(index / 12);
  month.value = (index % 12) + 1;
  void load();
}

/** Salta al mes de una fecha YYYY-MM-DD. */
function jumpToMonthOf(iso: string): void {
  const [y, m] = iso.split('-').map(Number);
  if (y && m) {
    year.value = y;
    month.value = m;
  }
}

// ── Paso a paso ──

function openCreate(date: string | null): void {
  wizardMode.value = 'create';
  wizardInitialDate.value = date;
  wizardDetail.value = null;
  wizardGoingCount.value = 0;
  wizardInitialForm.value = null;
  wizardDraftId.value = null;
  view.value = 'wizard';
}

function openEdit(detail: AdminEncuentroDetail): void {
  wizardMode.value = 'edit';
  wizardInitialDate.value = null;
  wizardDetail.value = detail;
  wizardGoingCount.value = detail.goingCount;
  wizardInitialForm.value = null;
  wizardDraftId.value = null;
  view.value = 'wizard';
}

function backToCalendar(): void {
  view.value = 'calendar';
  void loadDrafts();
}

function onPublished(result: { firstDate: string; count: number }): void {
  jumpToMonthOf(result.firstDate);
  view.value = 'calendar';
  void load();
  void loadDrafts();
}

function onSaved(detail: AdminEncuentroDetail): void {
  jumpToMonthOf(detail.date);
  view.value = 'calendar';
  void load(detail.id);
}

// ── Borradores ──

/** Los borradores solo los ven y manejan owner y admin: para admin_sede ni se piden (la API daría 403). */
async function loadDrafts(): Promise<void> {
  if (!canWrite.value) return;
  try {
    drafts.value = await encuentrosApi.listDrafts();
  } catch (err: unknown) {
    log.warn('No se pudieron cargar los borradores', {
      error: err instanceof Error ? err.message : String(err),
    });
    $q.notify({ type: 'negative', message: COPY.drafts.loadError });
  }
}

/** "3 dic" en la zona de la sede. */
function draftDate(iso: string): string {
  return shortDateEs(todayInTz(timezone.value, new Date(iso)));
}

async function openDraft(draft: EncuentroDraftListItem): Promise<void> {
  if (openingDraftId.value !== null) return;
  openingDraftId.value = draft.id;
  try {
    const detail = await encuentrosApi.getDraft(draft.id);
    wizardMode.value = 'create';
    wizardInitialDate.value = null;
    wizardDetail.value = null;
    wizardGoingCount.value = 0;
    wizardInitialForm.value = formFromDraft(detail.form, today.value);
    wizardDraftId.value = detail.id;
    view.value = 'wizard';
  } catch (err: unknown) {
    const gone = axios.isAxiosError(err) && err.response?.status === 404;
    log.warn('No se pudo abrir el borrador', {
      id: draft.id,
      error: err instanceof Error ? err.message : String(err),
    });
    $q.notify({ type: 'negative', message: gone ? COPY.drafts.gone : COPY.drafts.openError });
    if (gone) void loadDrafts();
  } finally {
    openingDraftId.value = null;
  }
}

function confirmDeleteDraft(draft: EncuentroDraftListItem): void {
  $q.dialog({
    title: COPY.drafts.deleteTitle,
    message: COPY.drafts.deleteMessage,
    persistent: true,
    ok: { label: COPY.drafts.deleteOk, flat: true, color: 'negative', noCaps: true },
    cancel: { label: COPY.drafts.deleteBack, flat: true, noCaps: true },
  }).onOk(() => {
    void deleteDraft(draft);
  });
}

async function deleteDraft(draft: EncuentroDraftListItem): Promise<void> {
  try {
    await encuentrosApi.deleteDraft(draft.id);
    drafts.value = drafts.value.filter((d) => d.id !== draft.id);
    $q.notify({ type: 'positive', message: COPY.drafts.deleted });
  } catch (err: unknown) {
    // Un 404 es que ya no estaba: la lista se refresca igual.
    log.warn('No se pudo borrar el borrador', {
      id: draft.id,
      error: err instanceof Error ? err.message : String(err),
    });
    if (axios.isAxiosError(err) && err.response?.status === 404) {
      drafts.value = drafts.value.filter((d) => d.id !== draft.id);
    } else {
      $q.notify({ type: 'negative', message: COPY.drafts.deleteError });
    }
  }
}

onMounted(async () => {
  // Las sedes dan la zona horaria de "hoy"; si falla, queda Buenos Aires y el paso a paso avisará.
  try {
    branches.value = await membersApi.getBranches();
    const tz = timezone.value;
    today.value = todayInTz(tz);
    const [y, m] = today.value.split('-').map(Number);
    if (y && m && (y !== year.value || m !== month.value)) {
      year.value = y;
      month.value = m;
    }
  } catch (err: unknown) {
    log.warn('No se pudieron cargar las sedes', {
      error: err instanceof Error ? err.message : String(err),
    });
  }
  await Promise.all([load(), loadDrafts()]);
});
</script>

<style lang="scss" scoped>
@import 'src/css/encuentros';

.enc-caption {
  @include enc-caption;
}

.enc-caption-strong {
  @include enc-caption-strong;
}

.enc-body-strong {
  @include enc-body-strong;
}

.enc-heading {
  @include enc-heading;
  margin: 0;
}

.enc-touch {
  @include enc-touch;
}

.enc-tab__top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}

.enc-tab__intro {
  min-width: 0;
}

.enc-tab__title {
  color: $enc-ink;
}

.enc-tab__help {
  margin: 4px 0 0;
  color: $enc-muted;
}

.enc-drafts {
  margin-bottom: 16px;
  padding: 12px 16px;
  background: $enc-soft;
  border: 1px solid $enc-line;
  border-radius: 12px;

  &__title {
    color: $enc-ink;
  }

  &__help {
    margin: 4px 0 8px;
    color: $enc-muted;
  }

  &__list {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  &__item {
    display: flex;
    align-items: center;
    gap: 8px;
    background: #fff;
    border: 1px solid $enc-line;
    border-radius: 8px;
  }

  &__open {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    min-height: 44px;
    padding: 6px 12px;
    text-align: left;
    cursor: pointer;
    color: $enc-ink;
    background: transparent;
    border: 0;
    border-radius: 8px;

    &:hover:not(:disabled) {
      background: rgba($enc-terracotta, 0.06);
    }

    &:focus-visible {
      outline: 2px solid $enc-terracotta;
      outline-offset: -2px;
    }
  }

  &__name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__meta {
    color: $enc-muted;
  }
}

.enc-tab__layout {
  display: flex;
  align-items: flex-start;
  gap: 16px;
}

@media (max-width: 1023px) {
  .enc-tab__layout {
    flex-direction: column;
  }

  .enc-tab__layout > :deep(.enc-panel) {
    align-self: stretch;
  }
}

.enc-cal {
  flex: 1;
  min-width: 0;
  width: 100%;
}

.enc-cal__nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.enc-cal__month {
  color: $enc-ink;
}

.enc-cal__arrows {
  display: flex;
  gap: 4px;
}

.enc-cal__grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  border-top: 1px solid #efe8dc;
  border-left: 1px solid #efe8dc;
}

.enc-cal__weekday {
  padding: 8px 4px;
  color: $enc-ink-2;
  text-align: center;
  border-right: 1px solid #efe8dc;
  border-bottom: 1px solid #efe8dc;
}

.enc-cal__cell {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-height: 96px;
  padding: 4px;
  background: #fff;
  border-right: 1px solid #efe8dc;
  border-bottom: 1px solid #efe8dc;
}

.enc-cal__cell--other {
  background: #f7f3ec;
}

// Botón transparente que cubre el día vacío: las barras (z-index mayor) quedan por encima.
.enc-cal__create {
  position: absolute;
  inset: 0;
  z-index: 0;
  min-width: 44px;
  min-height: 44px;
  padding: 0;
  cursor: pointer;
  background: transparent;
  border: 0;

  &:hover {
    background: rgba($enc-terracotta, 0.06);
  }

  &:focus-visible {
    outline: 2px solid $enc-terracotta;
    outline-offset: -2px;
  }
}

.enc-cal__day {
  position: relative;
  z-index: 1;
  pointer-events: none;
  font-family: $enc-font-strong;
  font-size: 13px;
  font-weight: 700;
  color: $enc-ink-2;
}

.enc-cal__day--today {
  color: $enc-terracotta;
}

.enc-cal__bars {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.enc-cal__bar {
  @include enc-caption;
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  min-height: 24px;
  padding: 2px 6px;
  overflow: hidden;
  color: #fff;
  text-align: left;
  cursor: pointer;
  border: 0;
  border-radius: 4px;

  &:focus-visible {
    outline: 2px solid $enc-ink;
    outline-offset: 1px;
  }
}

.enc-cal__bar--selected {
  box-shadow: 0 0 0 2px $enc-ink;
}

.enc-cal__bar--cancelled .enc-cal__bar-text {
  text-decoration: line-through;
}

.enc-cal__bar-text {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.enc-cal__bar-count {
  flex: none;
  font-size: 13px;
  color: #f2ede5;
}

.enc-cal__bar--cancelled .enc-cal__bar-count {
  color: $enc-ink-2;
}

.enc-cal__legend {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  padding: 0;
  margin: 12px 0 0;
  color: $enc-ink-2;
  list-style: none;

  li {
    display: flex;
    align-items: center;
    gap: 6px;
  }
}

.enc-cal__swatch {
  width: 14px;
  height: 14px;
  border-radius: 3px;
}

.enc-cal__swatch--cancelled {
  border: 1px solid $enc-line;
}
</style>
