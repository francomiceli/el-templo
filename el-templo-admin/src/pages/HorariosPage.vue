<template>
  <q-page class="q-pa-md">
    <!-- ================================================================== -->
    <!-- Header -->
    <!-- ================================================================== -->
    <div class="row items-center q-mb-md">
      <div class="col">
        <div class="text-h5">Horarios</div>
        <div class="text-caption text-grey-7">Gestion de horarios y reservas</div>
      </div>
    </div>

    <!-- ================================================================== -->
    <!-- Controls Row: Branch + Week Navigation + Action Buttons -->
    <!-- ================================================================== -->
    <div class="row items-center q-gutter-sm q-mb-md">
      <div class="col-12 col-sm-3">
        <q-select
          v-model="selectedBranchId"
          :options="branchOptions"
          label="Sucursal"
          dense
          outlined
          emit-value
          map-options
          :loading="loadingBranches"
          @update:model-value="onBranchChange"
        />
      </div>

      <div class="col-auto row items-center q-gutter-sm">
        <q-btn icon="chevron_left" flat round @click="prevWeek" />
        <div class="text-subtitle1">{{ weekRangeLabel }}</div>
        <q-btn icon="chevron_right" flat round @click="nextWeek" />
        <q-btn icon="event" flat round dense>
          <q-popup-proxy
            v-model="showWeekDatePicker"
            cover
            transition-show="scale"
            transition-hide="scale"
          >
            <q-date
              :model-value="weekStartDate.replaceAll('-', '/')"
              @update:model-value="onWeekDatePicked"
              minimal
              first-day-of-week="1"
            />
          </q-popup-proxy>
        </q-btn>
      </div>

      <q-space />

      <div class="col-auto row q-gutter-xs">
        <q-btn
          outline
          icon="how_to_reg"
          label="Sesiones de Prueba"
          color="warning"
          @click="showTrialsDialog = true"
        />
        <q-btn
          outline
          icon="event_busy"
          label="Feriados"
          color="orange"
          @click="showHolidaysDialog = true"
        />
      </div>
    </div>

    <!-- ================================================================== -->
    <!-- Tabs: Horarios / Actividades (Phase 113) -->
    <!-- ================================================================== -->
    <q-tabs
      v-model="activeTab"
      dense
      align="left"
      class="text-primary q-mb-md"
      indicator-color="primary"
    >
      <q-tab name="horarios" label="Horarios" icon="schedule" />
      <q-tab name="actividades" label="Actividades" icon="sports_gymnastics" />
    </q-tabs>

    <q-tab-panels v-model="activeTab" animated keep-alive class="bg-transparent">
      <q-tab-panel name="horarios" class="q-pa-none">
        <!-- ================================================================== -->
        <!-- Slot Action Buttons (Crear / Eliminar) -->
        <!-- ================================================================== -->
        <div class="row items-center q-mb-md q-gutter-sm">
          <q-btn
            icon="add"
            label="Crear horario"
            color="primary"
            :disable="!selectedBranchId || deleteSelectionMode"
            @click="openBlankCreateDialog"
          />
          <q-btn
            :outline="!deleteSelectionMode"
            :color="deleteSelectionMode ? 'negative' : 'negative'"
            icon="delete"
            :label="deleteSelectionMode ? 'Cancelar selección' : 'Eliminar horario'"
            :disable="!selectedBranchId"
            @click="toggleDeleteSelectionMode"
          />
          <div v-if="deleteSelectionMode" class="text-caption text-negative q-ml-sm">
            Tocá el horario que querés eliminar definitivamente. Para cancelar una clase, salí de
            este modo y tocá la clase.
          </div>
        </div>

        <!-- ================================================================== -->
        <!-- Cartelera de aniversarios de permanencia -->
        <!-- ================================================================== -->
        <AnniversariesCard :branch-id="selectedBranchId" :timezone="branchTimezone" />

        <!-- ================================================================== -->
        <!-- Registros del día de los alumnos que asisten hoy -->
        <!-- ================================================================== -->
        <RegistrosDelDiaCard
          v-if="canViewCheckInRoster"
          :branch-id="selectedBranchId"
          :timezone="branchTimezone"
        />

        <!-- ================================================================== -->
        <!-- Weekly Calendar Grid -->
        <!-- ================================================================== -->
        <div v-if="loadingGrid" class="flex flex-center q-pa-xl">
          <q-spinner-dots size="40px" color="primary" />
        </div>

        <div v-else-if="!selectedBranchId" class="text-center q-pa-xl text-grey-5 text-italic">
          Selecciona una sucursal para ver los horarios
        </div>

        <div v-else-if="timeSlots.length === 0" class="text-center q-pa-xl text-grey-5 text-italic">
          No hay horarios configurados para esta sede.
        </div>

        <!-- Mobile layout: day picker + vertical slot list -->
        <div v-else-if="isMobile">
          <!-- Day picker -->
          <div class="day-picker row no-wrap q-mb-md q-gutter-xs">
            <q-btn
              v-for="day in weekDays"
              :key="day.dayOfWeek"
              dense
              flat
              no-caps
              class="day-picker-btn col"
              :class="{
                'day-picker-btn--active': day.dayOfWeek === selectedDay,
                'day-picker-btn--today': day.date === todayISO,
              }"
              @click="selectedDay = day.dayOfWeek"
            >
              <div class="column items-center">
                <div class="text-caption">{{ day.shortLabel }}</div>
                <div class="text-weight-bold text-body1">{{ day.dateLabel }}</div>
              </div>
            </q-btn>
          </div>

          <!-- Roster de profes para el día seleccionado (Surface 1, Phase 143).
               Owner assigns via the selects; the rest of the staff see it read-only. -->
          <div v-if="selectedBranchId" class="roster-mobile q-mb-md">
            <div class="text-subtitle2 text-weight-medium q-mb-sm">Profe a cargo</div>
            <template v-if="isOwner">
              <q-select
                :key="`rm-morning-${selectedDay}-${rosterVersion}`"
                v-model="rosterMobileMorning"
                :options="coachSelectOptions"
                label="Profe — Mañana"
                dense
                outlined
                clearable
                emit-value
                map-options
                :loading="loadingRoster"
                class="q-mb-sm"
                :placeholder="'Sin profe asignado'"
                @update:model-value="
                  (val: number | null) => requestAssignCoach(selectedDay, 'morning', val)
                "
              />
              <q-select
                :key="`rm-afternoon-${selectedDay}-${rosterVersion}`"
                v-model="rosterMobileAfternoon"
                :options="coachSelectOptions"
                label="Profe — Tarde"
                dense
                outlined
                clearable
                emit-value
                map-options
                :loading="loadingRoster"
                :placeholder="'Sin profe asignado'"
                @update:model-value="
                  (val: number | null) => requestAssignCoach(selectedDay, 'afternoon', val)
                "
              />
            </template>
            <template v-else>
              <div class="roster-readonly-row">
                <span class="text-weight-medium">Mañana:</span>
                <span>{{ rosterCoachName(selectedDay, 'morning') || 'Sin asignar' }}</span>
              </div>
              <div class="roster-readonly-row">
                <span class="text-weight-medium">Tarde:</span>
                <span>{{ rosterCoachName(selectedDay, 'afternoon') || 'Sin asignar' }}</span>
              </div>
            </template>
          </div>

          <!-- Vertical slot list for selected day -->
          <div v-if="selectedDayHoliday" class="text-center q-pa-lg text-grey-5 text-italic">
            FERIADO
          </div>
          <div
            v-else-if="selectedDaySlots.length === 0"
            class="text-center q-pa-lg text-grey-5 text-italic"
          >
            Sin horarios en este día
          </div>
          <q-list v-else bordered separator class="rounded-borders">
            <q-item
              v-for="slot in selectedDaySlots"
              :key="slot.id"
              clickable
              v-ripple
              :class="rowClass(slot)"
              @click="onMobileSlotClick(slot)"
            >
              <q-item-section side>
                <div class="text-weight-bold text-h6">{{ slot.startTime }}</div>
              </q-item-section>
              <q-item-section>
                <q-item-label class="text-weight-medium">{{ slot.activityName }}</q-item-label>
                <q-item-label v-if="slot.coachOverride && slot.coachFirstName" caption>
                  Profe: {{ slot.coachFirstName }}
                </q-item-label>
                <!-- Un horario eliminado solo llega en fechas anteriores con alumnos
                     (historial): se ve como clase normal, sin cartel. -->
                <q-item-label
                  v-if="!slot.isActive && !slot.deletedFrom"
                  caption
                  class="text-negative text-weight-medium"
                >
                  Cancelada
                </q-item-label>
                <q-item-label
                  v-else-if="slot.cancelledForDate"
                  caption
                  class="text-negative text-weight-medium"
                >
                  Cancelada esta fecha
                </q-item-label>
                <q-item-label v-else caption>
                  {{ slot.bookedCount }}/{{ slot.maxCapacity }} reservados
                  <span v-if="slot.trialCount > 0" class="text-warning text-weight-medium q-ml-xs">
                    · {{ slot.trialCount }} SP
                  </span>
                </q-item-label>
              </q-item-section>
              <q-item-section side>
                <q-icon name="chevron_right" color="grey-6" />
              </q-item-section>
            </q-item>
          </q-list>
        </div>

        <!-- Desktop/tablet layout: weekly grid -->
        <div
          v-else
          class="schedule-grid-container"
          :class="{ 'schedule-grid-container--delete-mode': deleteSelectionMode }"
        >
          <div class="schedule-grid" :style="gridTemplateStyle">
            <!-- Header: empty top-left corner -->
            <div class="grid-header grid-corner" />

            <!-- Header: day columns -->
            <div
              v-for="day in weekDays"
              :key="day.dayOfWeek"
              class="grid-header grid-day-header text-center"
            >
              <div class="text-weight-bold">{{ day.shortLabel }}</div>
              <div class="text-caption">{{ day.dateLabel }}</div>
            </div>

            <!-- Rows: turno banners (Mañana/Tarde, carrying the roster) woven
                 before each turno's time-slot rows. -->
            <template
              v-for="row in gridRows"
              :key="row.type === 'turno' ? `turno-${row.slot}` : `time-${row.time}`"
            >
              <!-- Turno banner row: label + per-day roster (owner: select / rest: read-only) -->
              <template v-if="row.type === 'turno'">
                <div class="grid-turno-label">{{ row.label }}</div>
                <div
                  v-for="day in weekDays"
                  :key="`turno-${row.slot}-${day.dayOfWeek}`"
                  class="grid-turno-cell"
                >
                  <q-select
                    v-if="isOwner"
                    :key="`rd-${row.slot}-${day.dayOfWeek}-${rosterVersion}`"
                    :model-value="rosterValue(day.dayOfWeek, row.slot!)"
                    :options="coachSelectOptions"
                    dense
                    outlined
                    clearable
                    emit-value
                    map-options
                    :loading="loadingRoster"
                    placeholder="Sin profe"
                    @update:model-value="
                      (val: number | null) => requestAssignCoach(day.dayOfWeek, row.slot!, val)
                    "
                  />
                  <div v-else class="roster-readonly-cell text-caption">
                    {{ rosterCoachName(day.dayOfWeek, row.slot!) || '—' }}
                  </div>
                </div>
              </template>

              <!-- Time-slot row -->
              <template v-else>
                <div class="grid-time-label text-caption text-grey-7">{{ row.time }}</div>
                <div
                  v-for="day in weekDays"
                  :key="`${row.time}-${day.dayOfWeek}`"
                  class="grid-cell"
                  :class="cellContainerClass(row.time!, day.dayOfWeek)"
                  @click="onEmptyCellClick(row.time!, day.dayOfWeek)"
                >
                  <!-- N clases simultáneas apiladas: cada chip es su propio slot,
                       con su color/ocupación y su click de detalle/borrado (D-02). -->
                  <template v-if="getCellSlots(row.time!, day.dayOfWeek).length > 0">
                    <div
                      v-for="slot in getCellSlots(row.time!, day.dayOfWeek)"
                      :key="slot.id"
                      class="cell-slot"
                      :class="slotChipClass(slot, day.date)"
                      @click.stop="onSlotClick(slot, day.date)"
                    >
                      <div class="cell-activity text-caption ellipsis">
                        {{ slot.activityName }}
                      </div>
                      <!-- Profe propio del horario (pisa al del turno): solo se
                           rotula cuando difiere del profe del turno. -->
                      <div
                        v-if="slot.coachOverride && slot.coachFirstName"
                        class="cell-coach ellipsis"
                      >
                        Profe: {{ slot.coachFirstName }}
                      </div>
                      <div v-if="isCellHoliday(day.date)" class="cell-holiday text-weight-bold">
                        FERIADO
                      </div>
                      <!-- Eliminado = historial con alumnos: ocupación normal, sin cartel. -->
                      <div
                        v-else-if="!slot.isActive && !slot.deletedFrom"
                        class="cell-inactive text-weight-bold"
                      >
                        CANCELADA
                      </div>
                      <div v-else-if="slot.cancelledForDate" class="cell-inactive text-weight-bold">
                        CANCELADA (FECHA)
                      </div>
                      <div v-else class="cell-occupancy text-weight-bold">
                        {{ slot.bookedCount }}/{{ slot.maxCapacity }}
                        <span
                          v-if="(slot.trialCount ?? 0) > 0"
                          class="text-warning cell-trial-count"
                        >
                          +{{ slot.trialCount }} SP
                        </span>
                      </div>
                    </div>
                  </template>
                  <!-- Celda vacía: affordance de "click para crear" (D-03). -->
                  <div v-else class="cell-empty-affordance">
                    <q-icon name="add" size="18px" />
                  </div>
                </div>
              </template>
            </template>
          </div>
        </div>
      </q-tab-panel>

      <q-tab-panel name="actividades" class="q-pa-none">
        <ActivitiesPanel :active="activeTab === 'actividades'" @cascade-error="onCascadeError" />
      </q-tab-panel>
    </q-tab-panels>

    <!-- ================================================================== -->
    <!-- Extracted Dialog Components -->
    <!-- ================================================================== -->
    <SlotDetailDialog
      v-model:show="showSlotDialog"
      :schedule-id="selectedSlotScheduleId"
      :date="selectedSlotDate"
      :branch-timezone="branchTimezone"
      :prev-slot="slotDialogNeighbors.prev"
      :next-slot="slotDialogNeighbors.next"
      @bookings-changed="loadWeeklyGrid"
      @navigate="onSlotDialogNavigate"
    />
    <CreateSlotDialog
      v-model:show="showCreateSlotDialog"
      :branches="branchesRaw"
      :default-branch-id="selectedBranchId"
      :initial="createSlotInitial"
      @created="loadWeeklyGrid"
    />
    <DeleteSlotDialog
      v-model:show="showDeleteSlotDialog"
      :slot-info="deleteSlotInfo"
      :branch-timezone="branchTimezone"
      @deleted="onSlotDeleted"
    />
    <HolidaysDialog v-model:show="showHolidaysDialog" @holidays-changed="loadWeeklyGrid" />
    <SesionesDePruebaDialog v-model:show="showTrialsDialog" :initial-date="trialsInitialDate" />

    <!-- Confirm a roster coach change. Roster edits are effective-dated, so this
         spells out that the change rules from the viewed week onward. -->
    <q-dialog v-model="confirmChangeOpen" @hide="onConfirmDialogHide">
      <q-card style="min-width: 320px; max-width: 420px">
        <q-card-section class="row items-center q-pb-none">
          <q-icon name="event_repeat" color="primary" size="sm" class="q-mr-sm" />
          <div class="text-h6">Confirmar cambio de profe</div>
        </q-card-section>
        <q-card-section v-if="pendingChange">
          <p class="q-mb-sm">
            <b>{{ pendingChange.coachName }}</b> quedará a cargo de los
            <b>{{ pendingChange.dayLabel }}</b> a la <b>{{ pendingChange.slotLabel }}</b
            >.
          </p>
          <p class="q-mb-none text-body2 text-grey-8">
            Rige desde la semana del <b>{{ weekRangeLabel }}</b> en adelante, hasta que lo vuelvas a
            cambiar.
          </p>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat label="Cancelar" color="grey-8" @click="cancelAssignChange" />
          <q-btn unelevated label="Confirmar" color="primary" @click="confirmAssignChange" />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </q-page>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useQuasar } from 'quasar';
import { createLogger } from 'src/utils/logger';
import { useSchedulingApi } from 'src/composables/useSchedulingApi';
import { useMembersApi } from 'src/composables/useMembersApi';
import {
  useRatingsApi,
  type CoachOption,
  type RosterWeekRow,
  type ClassSlot,
} from 'src/composables/useRatingsApi';
import type {
  WeeklySlotView,
  HolidayRecord,
  DayOfWeek,
  AffectedScheduleRef,
} from 'src/types/scheduling';
import { DAY_SHORT_LABELS } from 'src/types/scheduling';
import {
  buildWeekSlotSequence,
  slotNeighbors,
  type NavigableSlot,
} from 'src/utils/slot-navigation';
import type { BranchOption } from 'src/types/member';
import SlotDetailDialog from 'src/components/scheduling/SlotDetailDialog.vue';
import AnniversariesCard from 'src/components/scheduling/AnniversariesCard.vue';
import RegistrosDelDiaCard from 'src/components/scheduling/RegistrosDelDiaCard.vue';
// Phase 113: ActivitiesDialog.vue was refactored into an embedded panel.
// Filename kept for git history; import alias reflects the new shape.
import ActivitiesPanel from 'src/components/scheduling/ActivitiesDialog.vue';
import CreateSlotDialog from 'src/components/scheduling/CreateSlotDialog.vue';
import DeleteSlotDialog from 'src/components/scheduling/DeleteSlotDialog.vue';
import HolidaysDialog from 'src/components/scheduling/HolidaysDialog.vue';
import SesionesDePruebaDialog from 'src/components/scheduling/SesionesDePruebaDialog.vue';
import { todayInTz, dowInTz, getMondayInTz } from 'src/utils/tz';
import { formatDayMonth } from 'src/utils/renewal-status';
import { useAuthStore } from 'src/stores/useAuthStore';

const log = createLogger('HorariosPage');
const $q = useQuasar();
const membersApi = useMembersApi();
const schedulingApi = useSchedulingApi();
const ratingsApi = useRatingsApi();
const authStore = useAuthStore();

// Only the owner assigns coaches to slots (roster WRITE is owner-only); the rest
// of the staff see the roster read-only inside Horarios.
const isOwner = computed(() => authStore.user?.role === 'owner');

// Espeja el backend CHECKIN_ROSTER_ROLES: solo coach/coach_actividad/admin/owner
// ven los registros del día (coach_actividad: 2026-10-06, profe de yoga). Gestión y recepción no lo ven ni disparan la request
// (que igual les devolvería 403).
const canViewCheckInRoster = computed(() =>
  ['coach', 'coach_actividad', 'admin', 'owner'].includes(authStore.user?.role ?? '')
);

// ─── State ──────────────────────────────────────────────────────────────────

const selectedBranchId = ref<number | null>(null);
const branchOptions = ref<Array<{ label: string; value: number }>>([]);
const branchesRaw = ref<BranchOption[]>([]);
const loadingBranches = ref(false);
const activeTab = ref<'horarios' | 'actividades'>('horarios');
const showCreateSlotDialog = ref(false);
// Prefill del dialog de crear horario cuando se abre desde una celda vacía
// (D-03). undefined = sin prefill (botón global "Crear horario").
const createSlotInitial = ref<
  { branchId: number | null; dayOfWeek: DayOfWeek; startTime: string } | undefined
>(undefined);
// Default to AR until the weekly grid response returns the viewing branch's tz.
// Admin changes branch → grid reloads → branchTimezone refreshes.
const branchTimezone = ref<string>('America/Argentina/Buenos_Aires');
const weekStartDate = ref(getMondayInTz(branchTimezone.value));
const gridSlots = ref<WeeklySlotView[]>([]);
const gridHolidays = ref<HolidayRecord[]>([]);
const loadingGrid = ref(false);
const showSlotDialog = ref(false);
const selectedSlotScheduleId = ref<number | null>(null);
const selectedSlotDate = ref('');
const deleteSelectionMode = ref(false);
const showDeleteSlotDialog = ref(false);
const deleteSlotInfo = ref<{
  scheduleId: number;
  dayOfWeek: DayOfWeek;
  startTime: string;
  endTime: string;
  activityName: string;
  branchName: string;
} | null>(null);
const showHolidaysDialog = ref(false);
const showTrialsDialog = ref(false);
const showWeekDatePicker = ref(false);

// ─── Mobile detection + day picker state ────────────────────────────────────

const isMobile = computed(() => $q.screen.lt.sm);

/** Today's date as seen in the viewing branch's timezone. */
const todayISO = computed(() => todayInTz(branchTimezone.value));

/** Day-of-week index (1-6, Mon-Sat) selected in the mobile day picker. Defaults to today's dow if in range, else Monday. */
const selectedDay = ref<DayOfWeek>(getTodayDowOrMonday(branchTimezone.value));

function getTodayDowOrMonday(tz: string): DayOfWeek {
  const iso = dowInTz(tz); // 1=Mon ... 7=Sun
  // Sunday defaults to Monday (Mon–Sat week).
  return (iso === 7 ? 1 : iso) as DayOfWeek;
}

// ─── Computed ───────────────────────────────────────────────────────────────

/** Days of the week for the current weekStart */
const weekDays = computed(() => {
  const days: Array<{ dayOfWeek: DayOfWeek; shortLabel: string; dateLabel: string; date: string }> =
    [];
  // Anchor at UTC noon so setUTCDate increments cleanly across DST without
  // leaking the browser's local timezone into the grid's dates.
  const start = new Date(weekStartDate.value + 'T12:00:00Z');
  for (let i = 0; i < 6; i++) {
    const d = new Date(start);
    d.setUTCDate(start.getUTCDate() + i);
    const dow = (i + 1) as DayOfWeek;
    days.push({
      dayOfWeek: dow,
      shortLabel: DAY_SHORT_LABELS[dow],
      dateLabel: `${d.getUTCDate()}`,
      date: d.toISOString().slice(0, 10),
    });
  }
  return days;
});

/** Unique sorted time slots across all schedule entries */
const timeSlots = computed(() => {
  const times = new Set<string>();
  for (const slot of gridSlots.value) {
    times.add(slot.startTime);
  }
  return Array.from(times).sort();
});

/** Week range label e.g. "10 Mar - 15 Mar 2026" */
const weekRangeLabel = computed(() => {
  const start = new Date(weekStartDate.value + 'T12:00:00Z');
  const end = new Date(start);
  end.setUTCDate(start.getUTCDate() + 5);
  const fmt = (d: Date) =>
    d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return `${fmt(start)} - ${fmt(end)} ${end.getUTCFullYear()}`;
});

/**
 * Rows woven into the desktop grid: a "Mañana"/"Tarde" turno banner (carrying
 * the roster selector per day) inserted before the first morning/afternoon time
 * slot, followed by the time-slot rows of that turno. A turno banner only
 * appears when that turno has at least one slot. timeSlots is sorted ascending,
 * and the morning/afternoon split mirrors the roster slot derivation
 * (startTime < '12:00' → morning).
 */
interface GridRow {
  type: 'turno' | 'time';
  slot?: ClassSlot; // set when type === 'turno'
  label?: string; // set when type === 'turno'
  time?: string; // set when type === 'time'
}

const gridRows = computed<GridRow[]>(() => {
  const rows: GridRow[] = [];
  const morning = timeSlots.value.filter((t) => t < '12:00');
  const afternoon = timeSlots.value.filter((t) => t >= '12:00');
  if (morning.length > 0) {
    rows.push({ type: 'turno', slot: 'morning', label: 'Mañana' });
    for (const t of morning) rows.push({ type: 'time', time: t });
  }
  if (afternoon.length > 0) {
    rows.push({ type: 'turno', slot: 'afternoon', label: 'Tarde' });
    for (const t of afternoon) rows.push({ type: 'time', time: t });
  }
  return rows;
});

/** CSS grid template: 1 label column + 6 day columns. Turno banner rows are
 *  auto-height; time-slot rows share the remaining space (1fr). */
const gridTemplateStyle = computed(() => ({
  'grid-template-columns': '60px repeat(6, 1fr)',
  'grid-template-rows': `auto ${gridRows.value
    .map((r) => (r.type === 'turno' ? 'auto' : '1fr'))
    .join(' ')}`,
}));

// ─── Helpers ────────────────────────────────────────────────────────────────

// getMondayInTz + tz.ts helpers replaced the local-TZ getMonday/formatDateISO
// pair — weekStart is now a branch-TZ-aware "YYYY-MM-DD" built at UTC noon.

/** Build a lookup key from startTime + dayOfWeek */
function slotKey(startTime: string, dayOfWeek: number): string {
  return `${startTime}-${dayOfWeek}`;
}

/**
 * Build lookup map for quick cell rendering. D-02: una franja
 * (startTime, dayOfWeek) puede tener N clases simultáneas de actividades
 * distintas — se acumulan en un array en vez de pisarse con `map.set`.
 */
const slotMap = computed(() => {
  const map = new Map<string, WeeklySlotView[]>();
  for (const s of gridSlots.value) {
    const key = slotKey(s.startTime, s.dayOfWeek);
    const existing = map.get(key);
    if (existing) existing.push(s);
    else map.set(key, [s]);
  }
  return map;
});

/** Holiday dates set for quick lookup */
const holidayDates = computed(() => {
  const set = new Set<string>();
  for (const h of gridHolidays.value) {
    set.add(h.date);
  }
  return set;
});

/** Todas las clases de una celda (franja + día); array vacío = celda libre. */
function getCellSlots(time: string, dayOfWeek: DayOfWeek): WeeklySlotView[] {
  return slotMap.value.get(slotKey(time, dayOfWeek)) ?? [];
}

function isCellHoliday(date: string): boolean {
  return holidayDates.value.has(date);
}

/** Clase del contenedor de celda: vacía (affordance de crear) vs con clases. */
function cellContainerClass(time: string, dayOfWeek: DayOfWeek): string {
  return getCellSlots(time, dayOfWeek).length === 0 ? 'grid-cell--empty' : 'grid-cell--filled';
}

/** Color de un chip de clase apilado, por ocupación/estado (antes en cellClass). */
function slotChipClass(slot: WeeklySlotView, date: string): string {
  if (isCellHoliday(date)) return 'slot-chip--holiday';
  if ((!slot.isActive && !slot.deletedFrom) || slot.cancelledForDate) {
    return 'slot-chip--inactive';
  }
  const pct = slot.maxCapacity > 0 ? (slot.bookedCount / slot.maxCapacity) * 100 : 0;
  if (pct >= 100) return 'slot-chip--full';
  if (pct >= 70) return 'slot-chip--warning';
  return 'slot-chip--available';
}

// ─── Mobile helpers: selected-day slot list ────────────────────────────────

/** Full info for the currently-selected mobile day */
const selectedDayInfo = computed(() =>
  weekDays.value.find((d) => d.dayOfWeek === selectedDay.value)
);

const selectedDayHoliday = computed(() => {
  const info = selectedDayInfo.value;
  return info ? isCellHoliday(info.date) : false;
});

const selectedDaySlots = computed(() => {
  return gridSlots.value
    .filter((s) => s.dayOfWeek === selectedDay.value)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
});

/** Row color class mirrors cell coloring in the desktop grid */
function rowClass(slot: WeeklySlotView): string {
  const info = selectedDayInfo.value;
  if (info && isCellHoliday(info.date)) return 'slot-row--holiday';
  if ((!slot.isActive && !slot.deletedFrom) || slot.cancelledForDate) {
    return 'slot-row--inactive';
  }
  const pct = slot.maxCapacity > 0 ? (slot.bookedCount / slot.maxCapacity) * 100 : 0;
  if (pct >= 100) return 'slot-row--full';
  if (pct >= 70) return 'slot-row--warning';
  return 'slot-row--available';
}

function onMobileSlotClick(slot: WeeklySlotView) {
  const info = selectedDayInfo.value;
  if (!info) return;
  // Ya tenemos el slot concreto (del v-for con :key="slot.id"); se pasa directo
  // al entry point slot-aware, sin round-trip por (hora, día) que confundiría
  // dos clases simultáneas.
  onSlotClick(slot, info.date);
}

// ─── Roster de profes (Surface 1, Phase 143) ────────────────────────────────

/** Coaches assignable to the selected branch (role=coach + user_branches). */
const coaches = ref<CoachOption[]>([]);
/** Roster rows for the active (branch, week), keyed by `${dayOfWeek}-${slot}`. */
const rosterMap = ref<Map<string, RosterWeekRow>>(new Map());
const loadingRoster = ref(false);

// Roster edits are effective-dated: a change rules from the viewed week onward
// until the next change. Every coach change goes through a confirm dialog that
// spells that out. `rosterVersion` is bumped on confirm/cancel and mixed into
// each select's :key so the select re-mounts and snaps back to the persisted
// coach when the user cancels (the selects are otherwise uncontrolled locally).
const rosterVersion = ref(0);
const confirmChangeOpen = ref(false);
const DAY_FULL_LABELS: Record<number, string> = {
  1: 'lunes',
  2: 'martes',
  3: 'miércoles',
  4: 'jueves',
  5: 'viernes',
  6: 'sábados',
};
const pendingChange = ref<{
  dayOfWeek: number;
  slot: ClassSlot;
  coachId: number;
  coachName: string;
  dayLabel: string;
  slotLabel: string;
} | null>(null);

/** QSelect options: coach id → "firstName lastName". */
const coachSelectOptions = computed(() =>
  coaches.value.map((c) => ({ label: `${c.firstName} ${c.lastName}`, value: c.id }))
);

function rosterKey(dayOfWeek: number, slot: ClassSlot): string {
  return `${dayOfWeek}-${slot}`;
}

/** Current assigned coachId for a (día, turno), or null when unassigned. */
function rosterValue(dayOfWeek: number, slot: ClassSlot): number | null {
  return rosterMap.value.get(rosterKey(dayOfWeek, slot))?.coachId ?? null;
}

/** Assigned coach display name for a (día, turno) — used by the read-only
 *  (non-owner) roster view. Null when unassigned. */
function rosterCoachName(dayOfWeek: number, slot: ClassSlot): string | null {
  return rosterMap.value.get(rosterKey(dayOfWeek, slot))?.coachName ?? null;
}

// Mobile per-day select models (kept in sync with the roster map + selectedDay).
const rosterMobileMorning = computed({
  get: () => rosterValue(selectedDay.value, 'morning'),
  set: () => {
    // Persistence is driven by @update:model-value → onAssignCoach; the getter
    // re-derives from rosterMap, so no local mutation is needed here.
  },
});
const rosterMobileAfternoon = computed({
  get: () => rosterValue(selectedDay.value, 'afternoon'),
  set: () => {
    /* see rosterMobileMorning */
  },
});

async function loadRoster() {
  if (!selectedBranchId.value) {
    coaches.value = [];
    rosterMap.value = new Map();
    return;
  }
  loadingRoster.value = true;
  try {
    // Only the owner needs the assignable-coaches list (for the select). The
    // rest of the staff render the roster read-only from each row's coachName.
    const [branchCoaches, rosterRows] = await Promise.all([
      isOwner.value
        ? ratingsApi.getCoachesForBranch(selectedBranchId.value)
        : Promise.resolve([] as CoachOption[]),
      ratingsApi.getRosterWeek(selectedBranchId.value, weekStartDate.value),
    ]);
    coaches.value = branchCoaches;
    const map = new Map<string, RosterWeekRow>();
    for (const row of rosterRows) {
      map.set(rosterKey(row.dayOfWeek, row.slot), row);
    }
    rosterMap.value = map;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    log.error('Error loading roster', { error: message });
    $q.notify({ type: 'negative', message: 'Error cargando el roster de profes' });
  } finally {
    loadingRoster.value = false;
  }
}

/**
 * Entry point for a coach change from a select. Clearing re-syncs silently; a
 * no-op is ignored; a real change opens the confirm dialog explaining that it
 * takes effect from the viewed week onward. The write only happens on confirm.
 */
function requestAssignCoach(dayOfWeek: number, slot: ClassSlot, coachId: number | null) {
  if (!selectedBranchId.value) return;
  // Clearing the select (no coach) isn't a reassignment — let onAssignCoach
  // re-sync the select back to the persisted value (clearing is unsupported).
  if (coachId == null) {
    void onAssignCoach(dayOfWeek, slot, null);
    return;
  }
  // Selecting the coach that's already assigned: nothing to confirm.
  if (rosterValue(dayOfWeek, slot) === coachId) return;

  const coach = coaches.value.find((c) => c.id === coachId);
  pendingChange.value = {
    dayOfWeek,
    slot,
    coachId,
    coachName: coach ? `${coach.firstName} ${coach.lastName}` : 'este profe',
    dayLabel: DAY_FULL_LABELS[dayOfWeek] ?? '',
    slotLabel: slot === 'morning' ? 'mañana' : 'tarde',
  };
  confirmChangeOpen.value = true;
}

/** Confirm the pending coach change: persist it, then re-render the selects. */
async function confirmAssignChange() {
  const change = pendingChange.value;
  if (!change) return;
  // Clear the pending marker BEFORE closing so @hide (onConfirmDialogHide) knows
  // this was a confirm, not a dismissal, and does not revert the select.
  pendingChange.value = null;
  confirmChangeOpen.value = false;
  await onAssignCoach(change.dayOfWeek, change.slot, change.coachId);
  rosterVersion.value += 1;
}

/** Cancel button: just close — the revert happens in onConfirmDialogHide. */
function cancelAssignChange() {
  confirmChangeOpen.value = false;
}

/**
 * Fires whenever the dialog closes (Cancel, ESC, or backdrop click). If a change
 * is still pending, it was dismissed without confirming → re-mount the selects
 * so they snap back to the persisted coach.
 */
function onConfirmDialogHide() {
  if (pendingChange.value) {
    pendingChange.value = null;
    rosterVersion.value += 1;
  }
}

/**
 * Assign/replace (or clear) the coach for a (día, turno) and persist
 * immediately — no Save button (D-A1). On success, refresh the local map so
 * the select reflects the new attribution; on error, reload to discard the
 * optimistic selection and show a toast.
 */
async function onAssignCoach(dayOfWeek: number, slot: ClassSlot, coachId: number | null) {
  if (!selectedBranchId.value) return;

  // Clearing the select (no coach) is not a supported write on the roster API
  // (one coach per slot; clearing would need a DELETE). Re-sync and bail.
  if (coachId == null) {
    void loadRoster();
    return;
  }

  // Skip a redundant write when the value did not actually change.
  if (rosterValue(dayOfWeek, slot) === coachId) return;

  try {
    await ratingsApi.assignCoach({
      branchId: selectedBranchId.value,
      weekStartDate: weekStartDate.value,
      dayOfWeek,
      slot,
      coachId,
    });
    const coach = coaches.value.find((c) => c.id === coachId);
    const map = new Map(rosterMap.value);
    map.set(rosterKey(dayOfWeek, slot), {
      id: rosterMap.value.get(rosterKey(dayOfWeek, slot))?.id ?? 0,
      branchId: selectedBranchId.value,
      weekStartDate: weekStartDate.value,
      dayOfWeek,
      slot,
      coachId,
      coachName: coach ? `${coach.firstName} ${coach.lastName}` : '',
    });
    rosterMap.value = map;
    $q.notify({ type: 'positive', message: 'Profe asignado' });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    log.error('Error assigning coach', { error: message });
    $q.notify({ type: 'negative', message: 'No se pudo asignar el profe. Reintentá.' });
    void loadRoster();
  }
}

// ─── Data Loading ───────────────────────────────────────────────────────────

/**
 * Sucursal con la que abrir Horarios: la que el profe tiene asignada en el roster
 * EN ESTE MOMENTO (día + turno actual), con fallback a su sede "home" y, si nada
 * matchea las opciones visibles, a la primera de la lista (lo resuelve el caller).
 *
 * El turno se decide con la hora local del navegador (< 12:00 = mañana), que es
 * la hora física del profe. Si un profe tiene mañana en una sede y tarde en otra,
 * al entrar a la mañana ve la primera y a la tarde la segunda; se usa el otro
 * turno como respaldo si el actual no tiene celda. Cualquier error de red cae al
 * fallback: es sólo un default de conveniencia, nunca debe romper la carga.
 */
async function resolvePreferredBranchId(): Promise<number | null> {
  const inOptions = (id: number | null | undefined): number | null =>
    branchOptions.value.find((o) => o.value === id)?.value ?? null;

  let rosterBranchId: number | null = null;
  try {
    // El server resuelve "hoy" + tenant; acá sólo elegimos el turno por la hora
    // local del navegador (la hora física del profe).
    const slot: ClassSlot = new Date().getHours() < 12 ? 'morning' : 'afternoon';
    const roster = await ratingsApi.getCoachTodaySchedule();
    rosterBranchId =
      slot === 'morning'
        ? (roster.morning ?? roster.afternoon)
        : (roster.afternoon ?? roster.morning);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    log.warn('No se pudo resolver la sede del roster; se usa la sede home', { error: message });
  }

  return inOptions(rosterBranchId) ?? inOptions(authStore.user?.branchId);
}

async function loadBranches() {
  loadingBranches.value = true;
  try {
    const branches: BranchOption[] = await membersApi.getBranches();
    branchesRaw.value = branches;
    branchOptions.value = branches.map((b) => ({ label: b.name, value: b.id }));
    if (branchOptions.value.length > 0) {
      const preferred = await resolvePreferredBranchId();
      selectedBranchId.value = preferred ?? branchOptions.value[0].value;
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    log.error('Error loading branches', { error: message });
  } finally {
    loadingBranches.value = false;
  }
}

async function loadWeeklyGrid() {
  if (!selectedBranchId.value) return;
  loadingGrid.value = true;
  try {
    const result = await schedulingApi.getWeeklyGrid(selectedBranchId.value, weekStartDate.value);

    // Adopt the viewing branch's timezone. On branch switch, realign week
    // and selected day to the viewed branch's current week so admins don't
    // land on yesterday-in-AR when looking at BCN on a Sunday evening.
    const prevTz = branchTimezone.value;
    branchTimezone.value = result.branchTimezone;
    if (result.branchTimezone !== prevTz) {
      weekStartDate.value = getMondayInTz(result.branchTimezone);
      selectedDay.value = getTodayDowOrMonday(result.branchTimezone);
    }

    gridSlots.value = result.slots;
    gridHolidays.value = result.holidays;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    log.error('Error loading weekly grid', { error: message });
    $q.notify({ type: 'negative', message: 'Error cargando horarios' });
  } finally {
    loadingGrid.value = false;
  }
}

// ─── Week Navigation ────────────────────────────────────────────────────────

function prevWeek() {
  const d = new Date(weekStartDate.value + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() - 7);
  weekStartDate.value = d.toISOString().slice(0, 10);
}

function nextWeek() {
  const d = new Date(weekStartDate.value + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + 7);
  weekStartDate.value = d.toISOString().slice(0, 10);
}

function onWeekDatePicked(val: string | null) {
  showWeekDatePicker.value = false;
  if (!val) return;
  // q-date emits "YYYY/MM/DD"; snap to the Monday of that week so the grid
  // stays aligned to the Mon–Sat layout.
  const picked = new Date(val.replaceAll('/', '-') + 'T12:00:00Z');
  const dow = picked.getUTCDay(); // 0=Sun..6=Sat
  const diffToMon = dow === 0 ? -6 : 1 - dow;
  picked.setUTCDate(picked.getUTCDate() + diffToMon);
  weekStartDate.value = picked.toISOString().slice(0, 10);
}

function onBranchChange() {
  gridSlots.value = [];
  gridHolidays.value = [];
  loadWeeklyGrid();
  void loadRoster();
}

// ─── Cascade error handler (Phase 113 — Activities deactivation 409) ────────

function onCascadeError(payload: { message: string; affectedSchedules: AffectedScheduleRef[] }) {
  const list = payload.affectedSchedules
    .slice(0, 5)
    .map(
      (s) =>
        `${DAY_SHORT_LABELS[s.dayOfWeek as DayOfWeek]} ${s.startTime}-${s.endTime} (${s.branchName})`
    )
    .join(', ');
  const more =
    payload.affectedSchedules.length > 5 ? ` y ${payload.affectedSchedules.length - 5} más` : '';
  $q.notify({
    type: 'negative',
    message: `${payload.message} Afectados: ${list}${more}`,
    timeout: 8000,
    multiLine: true,
  });
}

// ─── Cell Click -> Open Slot Detail or Attendance Panel ──────────────────────

/**
 * Click sobre un slot puntual (chip apilado en desktop o item en mobile). Con N
 * clases simultáneas, el detalle/borrado opera sobre ESTE slot concreto sin
 * re-derivar por (hora, día) — así dos clases a la misma hora nunca se confunden.
 */
function onSlotClick(slot: WeeklySlotView, date: string) {
  // Delete-selection mode short-circuits the normal slot-detail flow.
  // Holiday cells are still selectable here because the deletion targets
  // the recurring schedule, not the individual day.
  if (deleteSelectionMode.value) {
    deleteSelectionMode.value = false;
    // Solo se ve en semanas anteriores a su eliminación: ya no hay nada que borrar.
    if (slot.deletedFrom) {
      $q.notify({
        type: 'info',
        message: `Este horario ya está eliminado desde el ${formatDayMonth(slot.deletedFrom)}.`,
      });
      return;
    }
    deleteSlotInfo.value = {
      scheduleId: slot.id,
      dayOfWeek: slot.dayOfWeek,
      startTime: slot.startTime,
      endTime: slot.endTime,
      activityName: slot.activityName,
      branchName: slot.branchName,
    };
    showDeleteSlotDialog.value = true;
    return;
  }

  if (isCellHoliday(date)) return;

  // Always open the slot detail dialog — the legacy right-drawer attendance
  // panel is superseded by the unified dialog + QR-based check-in.
  selectedSlotScheduleId.value = slot.id;
  selectedSlotDate.value = date;
  showSlotDialog.value = true;
}

/**
 * Flechas del modal del horario: anterior y siguiente de la misma semana y
 * sede, en el orden de la grilla (ver `slot-navigation.ts`).
 */
const slotDialogNeighbors = computed(() =>
  slotNeighbors(
    buildWeekSlotSequence(gridSlots.value, weekDays.value, holidayDates.value),
    selectedSlotScheduleId.value,
    selectedSlotDate.value
  )
);

function onSlotDialogNavigate(target: NavigableSlot) {
  selectedSlotScheduleId.value = target.scheduleId;
  selectedSlotDate.value = target.date;
}

/**
 * Click en el área de una celda VACÍA (D-03): abre "Crear horario" prefilleado
 * con sucursal seleccionada, día y hora de la celda. Las celdas con clases
 * delegan el click en cada chip (onSlotClick con @click.stop), así que este
 * handler solo hace algo cuando la celda no tiene slots.
 */
function onEmptyCellClick(time: string, dayOfWeek: DayOfWeek) {
  if (getCellSlots(time, dayOfWeek).length > 0) return;
  // En modo borrado no hay nada que eliminar en una celda vacía.
  if (deleteSelectionMode.value) return;
  if (!selectedBranchId.value) return;
  openCreateDialog(dayOfWeek, time);
}

/** Abre el dialog de crear horario prefilleado desde una celda (D-03). */
function openCreateDialog(dayOfWeek: DayOfWeek, startTime: string) {
  createSlotInitial.value = {
    branchId: selectedBranchId.value,
    dayOfWeek,
    startTime,
  };
  showCreateSlotDialog.value = true;
}

/** Botón global "Crear horario": abre el dialog sin prefill de día/hora. */
function openBlankCreateDialog() {
  createSlotInitial.value = undefined;
  showCreateSlotDialog.value = true;
}

function toggleDeleteSelectionMode() {
  deleteSelectionMode.value = !deleteSelectionMode.value;
}

function onSlotDeleted() {
  showDeleteSlotDialog.value = false;
  deleteSlotInfo.value = null;
  loadWeeklyGrid();
}

// ─── Watchers & Lifecycle ────────────────────────────────────────────────────

watch(weekStartDate, () => {
  if (selectedBranchId.value) {
    loadWeeklyGrid();
    void loadRoster();
  }
});

const route = useRoute();

// Forwarded to SesionesDePruebaDialog when arriving via deep-link so the
// modal opens at the trial's date (instead of today). Empty string = no
// override, dialog uses its own todayISO() default.
const trialsInitialDate = ref<string>('');

onMounted(() => {
  loadBranches();
  // Deep-link from AlumnoDetailPage's "Sesión de Prueba" card → open the
  // Sesiones de Prueba dialog directly so the admin can find the alumno's
  // booking without an extra click. trialDate (YYYY-MM-DD) tells the modal
  // which day to load — covers both future and past no-show trials.
  if (route.query.openTrials === '1') {
    const td = route.query.trialDate;
    trialsInitialDate.value = typeof td === 'string' ? td : '';
    showTrialsDialog.value = true;
  }
});

// Load grid after branches load if auto-selected
watch(selectedBranchId, (val) => {
  if (val) {
    loadWeeklyGrid();
    void loadRoster();
  }
});
</script>

<style scoped>
.schedule-grid-container {
  overflow-x: auto;
}

.schedule-grid-container--delete-mode .grid-cell {
  cursor: crosshair;
}

/* En modo borrado se resalta cada chip de clase (no la celda entera), para
   que con clases simultáneas se elija exactamente la que se toca. */
.schedule-grid-container--delete-mode .cell-slot {
  outline: 2px dashed var(--q-negative);
  outline-offset: -2px;
  cursor: pointer;
}

.schedule-grid-container--delete-mode .cell-slot:hover {
  background: #ffcdd2;
}

.schedule-grid {
  display: grid;
  gap: 2px;
  min-width: 600px;
}

.grid-header {
  padding: 8px 4px;
  background: var(--q-primary);
  color: white;
  font-size: 0.85rem;
}

.grid-corner {
  background: var(--q-primary);
  border-radius: 4px 0 0 0;
}

.grid-day-header {
  border-radius: 0;
}

.grid-day-header:last-child {
  border-radius: 0 4px 0 0;
}

.grid-time-label {
  padding: 8px 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #f5f5f5;
  font-weight: 500;
}

.grid-cell {
  padding: 2px;
  min-height: 60px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  border: 1px solid #e0e0e0;
  cursor: pointer;
  border-radius: 2px;
}

/* Celda vacía: affordance sutil de "click para crear" (D-03). */
.grid-cell--empty {
  background: #fafafa;
  align-items: center;
  justify-content: center;
  color: #bdbdbd;
}

.grid-cell--empty:hover {
  background: #eef7ee;
  color: var(--q-primary);
}

.cell-empty-affordance {
  opacity: 0;
  transition: opacity 0.15s;
}

.grid-cell--empty:hover .cell-empty-affordance {
  opacity: 1;
}

/* Celda con clases: pila de 1..N chips que llenan la altura de la celda (D-02). */
.grid-cell--filled {
  justify-content: stretch;
}

.cell-slot {
  flex: 1 1 auto;
  min-height: 52px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 4px 2px;
  border-radius: 2px;
  transition: filter 0.15s;
}

.cell-slot:hover {
  filter: brightness(0.95);
}

/* Color de chip por ocupación/estado — espeja la paleta de slot-row del mobile. */
.slot-chip--available {
  background: #e8f5e9;
}

.slot-chip--warning {
  background: #fff8e1;
}

.slot-chip--full {
  background: #ffebee;
}

.slot-chip--holiday {
  background: #eeeeee;
  color: #9e9e9e;
}

.slot-chip--inactive {
  background: repeating-linear-gradient(45deg, #fce4ec, #fce4ec 6px, #f8bbd0 6px, #f8bbd0 12px);
  color: #b71c1c;
}

.cell-inactive {
  font-size: 0.7rem;
  letter-spacing: 0.05em;
  margin-top: 2px;
}

.slot-row--inactive {
  background: #fce4ec;
}

.cell-activity {
  font-size: 0.7rem;
  color: #666;
  max-width: 100%;
  text-align: center;
}

.cell-coach {
  font-size: 0.65rem;
  color: #888;
  max-width: 100%;
  text-align: center;
}

.cell-occupancy {
  font-size: 1.1rem;
  margin-top: 2px;
}

.cell-trial-count {
  display: block;
  font-size: 0.65rem;
  font-weight: 600;
  line-height: 1;
  margin-top: 2px;
}

.cell-holiday {
  font-size: 0.75rem;
  letter-spacing: 0.05em;
}

.ellipsis {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Mobile: day picker */
.day-picker-btn {
  min-height: 56px;
  border-radius: 8px;
  background: #f5f5f5;
  padding: 4px 0;
}

.day-picker-btn--today {
  background: #e3f2fd;
}

.day-picker-btn--active {
  background: var(--q-primary);
  color: white;
}

.day-picker-btn--active.day-picker-btn--today {
  background: var(--q-primary);
  color: white;
}

/* Roster de profes (Surface 1) — desktop grid */
/* Turno banner row woven into the weekly grid (Mañana / Tarde). */
.grid-turno-label {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 6px 4px;
  background: var(--q-primary);
  color: white;
  font-weight: 600;
  font-size: 0.8rem;
  border-radius: 2px;
}

.grid-turno-cell {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 2px 4px;
  background: #eef2f6;
  border-radius: 2px;
}

.grid-turno-cell :deep(.q-field) {
  width: 100%;
}

/* Read-only roster (non-owner staff): assigned coach name, or "—"/"Sin asignar". */
.roster-readonly-cell {
  width: 100%;
  text-align: center;
  color: #555;
}

.roster-readonly-row {
  display: flex;
  gap: 6px;
  padding: 4px 0;
}

/* Mobile: slot row coloring — matches desktop cell palette */
.slot-row--available {
  background: #e8f5e9;
}

.slot-row--warning {
  background: #fff8e1;
}

.slot-row--full {
  background: #ffebee;
}

.slot-row--holiday {
  background: #eeeeee;
  color: #9e9e9e;
}
</style>
