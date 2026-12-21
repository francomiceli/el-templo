<template>
  <q-page class="q-pa-md">
    <div class="text-h5 q-mb-md">Generar Sesiones</div>

    <!-- Tabs for General / Goal Plans -->
    <q-tabs
      v-model="activeTab"
      dense
      class="text-grey"
      active-color="primary"
      indicator-color="primary"
      align="left"
    >
      <q-tab name="general" label="General" />
      <q-tab name="goalPlans" label="Por Objetivos" />
    </q-tabs>

    <q-separator class="q-mb-md" />

    <q-tab-panels v-model="activeTab" animated>
      <!-- ============================================================ -->
      <!-- GENERAL TAB (existing functionality, unchanged) -->
      <!-- ============================================================ -->
      <q-tab-panel name="general" class="q-pa-none">
        <!-- Generation controls -->
        <q-card flat bordered class="q-mb-md" style="max-width: 480px">
          <q-card-section>
            <div class="row items-center q-gutter-md q-mb-md">
              <q-select
                v-model="selectedWeek"
                :options="weekOptions"
                label="Semana"
                outlined
                dense
                emit-value
                map-options
                style="min-width: 280px"
                @update:model-value="loadWeekSummary"
              />
            </div>

            <template v-if="weekSummary && isFutureWeek">
              <q-separator class="q-mb-md" />

              <div class="text-caption text-grey-7 q-mb-sm">Alcance de generacion</div>
              <q-option-group v-model="generationScope" :options="scopeOptions" class="q-mb-md" />

              <!-- Day selector (visible for 'day' and 'day_level' scopes) -->
              <div v-if="generationScope !== 'week'" class="q-mb-md">
                <div class="text-caption text-grey-7 q-mb-sm">Dia:</div>
                <q-btn-toggle
                  v-model="selectedDay"
                  toggle-color="primary"
                  :options="dayOptions"
                  spread
                />
              </div>

              <!-- Level selector (visible only for 'day_level' scope) -->
              <div v-if="generationScope === 'day_level'" class="q-mb-md">
                <div class="text-caption text-grey-7 q-mb-sm">Nivel:</div>
                <q-btn-toggle
                  v-model="selectedLevel"
                  toggle-color="primary"
                  :options="levelOptions"
                />
              </div>

              <!-- Day mode override (per-run only, does NOT persist to day_modes — D160-01) -->
              <div v-if="generationScope !== 'day_level'" class="q-mb-md">
                <div class="text-caption text-grey-7 q-mb-sm">
                  Modo por dia — se recuerda tu ultima eleccion por dia hasta que la cambies. Elegi
                  Regular / ROM / Combos / Tecnica; se aplica al generar.
                </div>
                <div v-if="generationScope === 'week'">
                  <div
                    v-for="day in dayOptions"
                    :key="day.value"
                    class="row items-center q-gutter-sm q-mb-xs"
                  >
                    <div class="col-3 text-caption">{{ day.label }}</div>
                    <q-select
                      v-model="generateDayModes[day.value]"
                      :options="OVERRIDE_MODE_OPTIONS"
                      dense
                      outlined
                      emit-value
                      map-options
                      options-dense
                      class="col"
                      style="max-width: 160px"
                    />
                  </div>
                </div>
                <div v-else>
                  <q-select
                    v-model="generateDayModes[selectedDay]"
                    :options="OVERRIDE_MODE_OPTIONS"
                    dense
                    outlined
                    emit-value
                    map-options
                    options-dense
                    style="max-width: 200px"
                  />
                </div>
              </div>

              <!-- Generate button -->
              <div class="row q-gutter-md">
                <q-btn
                  color="primary"
                  icon="auto_awesome"
                  :label="generateButtonLabel"
                  :loading="generateApi.loading.value || checkingImpact"
                  :disable="!canGenerate"
                  @click="handleGenerate"
                />
              </div>
            </template>
          </q-card-section>
        </q-card>

        <!-- Week summary -->
        <q-card v-if="weekSummary" flat bordered>
          <q-card-section>
            <div class="text-subtitle1 q-mb-md">
              Sesiones generadas — {{ formatWeekLabel(selectedWeek) }}
            </div>

            <q-table
              :rows="summaryRows"
              :columns="summaryColumns"
              row-key="day"
              flat
              bordered
              hide-pagination
              :pagination="{ rowsPerPage: 0 }"
            >
              <template #body-cell-modo="props">
                <q-td :props="props">
                  <!-- Read-only: el modo REAL de lo generado. Para cambiarlo se
                       elige el modo en "Modo por dia" y se regenera el día (con
                       "Regenerar"). -->
                  <q-badge
                    :color="sessionModeColor(props.row.sessionMode)"
                    :label="sessionModeLabel(props.row.sessionMode)"
                  />
                </q-td>
              </template>
              <template #body-cell-kairos="props">
                <q-td :props="props">
                  <StatusIndicator :status="props.row.kairos" :locked="!isFutureWeek" />
                </q-td>
              </template>
              <template #body-cell-alfa="props">
                <q-td :props="props">
                  <StatusIndicator :status="props.row.alfa" :locked="!isFutureWeek" />
                </q-td>
              </template>
              <template #body-cell-delta="props">
                <q-td :props="props">
                  <StatusIndicator :status="props.row.delta" :locked="!isFutureWeek" />
                </q-td>
              </template>
              <template #body-cell-sigma="props">
                <q-td :props="props">
                  <StatusIndicator :status="props.row.sigma" :locked="!isFutureWeek" />
                </q-td>
              </template>
              <template #body-cell-omega="props">
                <q-td :props="props">
                  <StatusIndicator :status="props.row.omega" :locked="!isFutureWeek" />
                </q-td>
              </template>
              <template #body-cell-spartan="props">
                <q-td :props="props">
                  <StatusIndicator :status="props.row.spartan" :locked="!isFutureWeek" />
                </q-td>
              </template>
            </q-table>
          </q-card-section>

          <!-- Regenerate options -->
          <q-card-section v-if="isFutureWeek && hasExistingSessionsInScope" class="bg-grey-2">
            <q-checkbox
              v-model="regenerate"
              label="Regenerar sesiones existentes (se eliminan y se pierden los cambios hechos a mano)"
            />
          </q-card-section>
        </q-card>

        <!-- Generate result -->
        <q-banner v-if="lastResult" :class="lastResultBannerClass" class="q-mt-md">
          <template #avatar>
            <q-icon :name="lastResultIcon" />
          </template>
          Generadas: {{ lastResult.generated }} sesiones.
          <span v-if="lastResult.skipped > 0">
            Omitidas: {{ lastResult.skipped }} (ya existian).
          </span>
          <span v-if="lastResult.failed"> Fallaron: {{ lastResult.failed }}. </span>
          <template #action><span /></template>
        </q-banner>

        <!-- Warnings detail -->
        <q-banner
          v-if="lastResult && lastResult.warnings && lastResult.warnings.length > 0"
          class="bg-warning text-white q-mt-sm"
        >
          <template #avatar>
            <q-icon name="warning" />
          </template>
          <div class="text-weight-bold q-mb-xs">Sesiones con errores:</div>
          <div v-for="(w, i) in lastResult.warnings" :key="i" class="text-caption">
            {{ w }}
          </div>
        </q-banner>
      </q-tab-panel>

      <!-- ============================================================ -->
      <!-- GOAL PLANS TAB (goal plan session generation) -->
      <!-- ============================================================ -->
      <q-tab-panel name="goalPlans" class="q-pa-none">
        <!-- Week selector -->
        <q-card flat bordered class="q-mb-md">
          <q-card-section>
            <div class="row items-center q-gutter-md">
              <q-select
                v-model="goalPlanWeek"
                :options="weekOptions"
                label="Semana"
                outlined
                dense
                emit-value
                map-options
                style="min-width: 280px"
              />
            </div>
          </q-card-section>
        </q-card>

        <!-- Goal plan type selection -->
        <q-card v-if="isGoalPlanFutureWeek" flat bordered class="q-mb-md">
          <q-card-section>
            <div class="row items-center justify-between q-mb-sm">
              <div class="text-subtitle1">Tipos de Plan por Objetivos</div>
              <div class="q-gutter-x-sm">
                <q-btn
                  flat
                  dense
                  size="sm"
                  label="Todos"
                  color="primary"
                  :disable="selectedGoalPlanTypes.length === ALL_GOAL_PLAN_TYPES.length"
                  @click="selectedGoalPlanTypes = [...ALL_GOAL_PLAN_TYPES]"
                />
                <q-btn
                  flat
                  dense
                  size="sm"
                  label="Ninguno"
                  color="grey"
                  :disable="selectedGoalPlanTypes.length === 0"
                  @click="selectedGoalPlanTypes = []"
                />
              </div>
            </div>

            <div class="text-caption text-grey q-mb-md">
              {{ selectedGoalPlanTypes.length }} de {{ ALL_GOAL_PLAN_TYPES.length }} seleccionados
            </div>

            <!-- Grouped by tier -->
            <div v-for="tier in goalPlanTiers" :key="tier.key" class="q-mb-md">
              <div class="text-caption text-weight-bold q-mb-xs" :class="`text-${tier.color}`">
                {{ tier.label }}
              </div>
              <div class="row q-gutter-sm">
                <q-chip
                  v-for="jt in tier.types"
                  :key="jt.type"
                  :selected="selectedGoalPlanTypes.includes(jt.type)"
                  clickable
                  :color="selectedGoalPlanTypes.includes(jt.type) ? tier.color : 'grey-3'"
                  :text-color="selectedGoalPlanTypes.includes(jt.type) ? 'white' : 'grey-8'"
                  icon="check"
                  @click="toggleGoalPlanType(jt.type)"
                >
                  {{ jt.label }}
                </q-chip>
              </div>
            </div>

            <q-separator class="q-my-md" />

            <!-- Regenerate option -->
            <q-checkbox
              v-model="goalPlanRegenerate"
              label="Regenerar sesiones existentes"
              class="q-mb-md"
            />

            <!-- Generate all selected button -->
            <div class="row q-gutter-md">
              <q-btn
                color="primary"
                icon="auto_awesome"
                :label="`Generar ${selectedGoalPlanTypes.length} Tipo${selectedGoalPlanTypes.length !== 1 ? 's' : ''}`"
                :loading="goalPlanGenerating"
                :disable="selectedGoalPlanTypes.length === 0"
                @click="handleGoalPlanGenerateAll"
              />
            </div>
          </q-card-section>
        </q-card>

        <!-- Per-type generation rows -->
        <q-card v-if="isGoalPlanFutureWeek" flat bordered class="q-mb-md">
          <q-card-section>
            <div class="text-subtitle1 q-mb-md">Generacion por Tipo</div>

            <q-list separator>
              <q-item v-for="jt in allGoalPlanTypesList" :key="jt.type">
                <q-item-section>
                  <q-item-label>
                    {{ jt.label }}
                    <q-badge
                      :color="GOAL_PLAN_TIER_COLORS[jt.tier]"
                      :label="GOAL_PLAN_TIER_LABELS[jt.tier]"
                      class="q-ml-sm"
                    />
                  </q-item-label>
                </q-item-section>
                <q-item-section side>
                  <div class="row items-center q-gutter-sm">
                    <span
                      v-if="goalPlanResults[jt.type]"
                      class="text-caption"
                      :class="
                        goalPlanResults[jt.type]!.generated > 0 ? 'text-positive' : 'text-grey'
                      "
                    >
                      {{ goalPlanResults[jt.type]!.generated }} generadas
                      <template v-if="goalPlanResults[jt.type]!.skipped > 0">
                        , {{ goalPlanResults[jt.type]!.skipped }} omitidas
                      </template>
                    </span>
                    <q-btn
                      dense
                      flat
                      color="primary"
                      icon="play_arrow"
                      label="Generar"
                      :loading="goalPlanTypeLoading === jt.type"
                      @click="handleGoalPlanGenerateSingle(jt.type)"
                    />
                  </div>
                </q-item-section>
              </q-item>
            </q-list>
          </q-card-section>
        </q-card>

        <!-- No future week selected -->
        <q-banner v-if="!isGoalPlanFutureWeek" class="bg-warning text-white q-mt-md">
          <template #avatar>
            <q-icon name="info" />
          </template>
          Selecciona una semana futura para generar sesiones por objetivos.
        </q-banner>
      </q-tab-panel>
    </q-tab-panels>
  </q-page>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, defineComponent, h } from 'vue';
import { useQuasar, QIcon } from 'quasar';
import { createLogger } from 'src/utils/logger';
import { formatWeekLabel } from 'src/utils/weekDates';
import { api } from 'src/boot/axios';
import {
  useGenerateApi,
  type WeekSummary,
  type GenerateResult,
  type GenerateScope,
} from 'src/composables/useGenerateApi';
import {
  buildRegenerateConfirm,
  isTypedConfirmationValid,
  REGENERATE_CONFIRM_WORD,
  type RegenerateImpact,
} from 'src/utils/regenerateConfirm';
import { useGoalPlanAdminApi } from 'src/composables/useGoalPlanAdminApi';
import {
  ALL_GOAL_PLAN_TYPES,
  GOAL_PLAN_TIER_MAP,
  GOAL_PLAN_TYPE_LABELS,
  GOAL_PLAN_TIER_LABELS,
  GOAL_PLAN_TIER_COLORS,
  type GoalPlanType,
  type GoalPlanTier,
  type GoalPlanGenerateResult,
} from 'src/types/goal-plan';

const log = createLogger('GeneratePage');
const $q = useQuasar();
const generateApi = useGenerateApi();
const goalPlanApi = useGoalPlanAdminApi();

// Day modes (ROM configuration)
interface DayModeEntry {
  dayOfWeek: number;
  sessionMode: string;
}
const dayModes = ref<DayModeEntry[]>([]);
const DAY_OF_WEEK_MAP: Record<string, number> = {
  lunes: 1,
  martes: 2,
  miercoles: 3,
  jueves: 4,
  viernes: 5,
  sabado: 6,
};
function getDayMode(day: string): string {
  const dow = DAY_OF_WEEK_MAP[day];
  return dayModes.value.find((dm) => dm.dayOfWeek === dow)?.sessionMode || 'regular';
}

async function loadDayModes() {
  try {
    const { data } = await api.get<DayModeEntry[]>('/admin/sessions/day-modes');
    dayModes.value = data;
  } catch {
    log.error('Failed to load day modes', {});
  }
}

// ============================================================
// Shared state
// ============================================================
const activeTab = ref('general');

// Week selector options: all future weeks until end of cycle (week 52)
const weekOptions = computed(() => {
  const options = [];
  for (let w = 1; w <= 52; w++) {
    options.push({ label: formatWeekLabel(w), value: w });
  }
  return options;
});
const currentWeek = ref(1);

// ============================================================
// General tab state (existing)
// ============================================================
const selectedWeek = ref(2);
const weekSummary = ref<WeekSummary | null>(null);
const regenerate = ref(false);
const lastResult = ref<GenerateResult | null>(null);

// Hierarchical generation scope
const generationScope = ref<'week' | 'day' | 'day_level'>('week');
const selectedDay = ref<string>('lunes');
const selectedLevel = ref<string>('alfa_delta');

const scopeOptions = [
  { label: 'Semana Completa', value: 'week' },
  { label: 'Un Dia', value: 'day' },
  { label: 'Dia + Nivel', value: 'day_level' },
];

const dayOptions = [
  { label: 'Lun', value: 'lunes' },
  { label: 'Mar', value: 'martes' },
  { label: 'Mie', value: 'miercoles' },
  { label: 'Jue', value: 'jueves' },
  { label: 'Vie', value: 'viernes' },
  { label: 'Sab', value: 'sabado' },
];

const levelOptions = [
  { label: 'Alfa/Delta', value: 'alfa_delta' },
  { label: 'Sigma', value: 'sigma' },
  { label: 'Omega', value: 'omega' },
];

const DAY_FULL_LABELS: Record<string, string> = {
  lunes: 'Lunes',
  martes: 'Martes',
  miercoles: 'Miércoles',
  jueves: 'Jueves',
  viernes: 'Viernes',
  sabado: 'Sábado',
};

// Single per-day mode selector for /generate. Carries all four modes and
// REMEMBERS the coach's last choice per weekday in localStorage ("hasta que se
// cambie"). It is deliberately NOT persisted to the server day_modes table:
// that table has one row per weekday with no week dimension, so writing
// combos/tecnica there would clamp every past/future week to a fixed regimen
// (D-02 — the real regimen alternates week to week). Remembering client-side
// gives the sticky UX without reopening that product bug; day_modes stays the
// ROM-interpretation source, seeded Saturday=rom (mig 0080).
const OVERRIDE_MODE_OPTIONS = [
  { label: 'Regular', value: 'regular' },
  { label: 'ROM', value: 'rom' },
  { label: 'Combos', value: 'combos' },
  { label: 'Tecnica', value: 'tecnica' },
];

// Starting point the first time (nothing remembered yet): the coach's usual
// regimen — Mié Técnica, Jue Combos, Sáb ROM, resto Regular.
const DAY_MODE_DEFAULTS: Record<string, string> = {
  lunes: 'regular',
  martes: 'regular',
  miercoles: 'tecnica',
  jueves: 'combos',
  viernes: 'regular',
  sabado: 'rom',
};
const DAY_MODES_STORAGE_KEY = 'generate:dayModes';
const VALID_DAY_MODES = new Set(['regular', 'rom', 'combos', 'tecnica']);

function loadRememberedDayModes(): Record<string, string> {
  const modes = { ...DAY_MODE_DEFAULTS };
  try {
    const raw = localStorage.getItem(DAY_MODES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      for (const day of Object.keys(modes)) {
        const val = parsed[day];
        if (typeof val === 'string' && VALID_DAY_MODES.has(val)) {
          modes[day] = val;
        }
      }
    }
  } catch {
    log.error('Failed to read remembered day modes', {});
  }
  return modes;
}

const generateDayModes = ref<Record<string, string>>(loadRememberedDayModes());

// Persist every change so the selection sticks across reloads (per browser).
watch(
  generateDayModes,
  (modes) => {
    try {
      localStorage.setItem(DAY_MODES_STORAGE_KEY, JSON.stringify(modes));
    } catch {
      log.error('Failed to persist day modes', {});
    }
  },
  { deep: true }
);

// Visible label + chip color for a session mode, shared by the read-only badge
// in "Sesiones generadas" and the override selector.
const SESSION_MODE_LABELS: Record<string, string> = {
  regular: 'Regular',
  rom: 'ROM',
  combos: 'Combos',
  tecnica: 'Tecnica',
};
const SESSION_MODE_COLORS: Record<string, string> = {
  regular: 'blue-grey',
  rom: 'teal',
  combos: 'deep-orange',
  tecnica: 'purple',
};
function sessionModeLabel(mode: string | null): string {
  return mode ? (SESSION_MODE_LABELS[mode] ?? mode) : '—';
}
function sessionModeColor(mode: string | null): string {
  return mode ? (SESSION_MODE_COLORS[mode] ?? 'grey') : 'grey-4';
}

const summaryColumns = [
  { name: 'day', label: 'Dia', field: 'dayLabel', align: 'left' as const },
  { name: 'modo', label: 'Tipo de Sesion', field: 'modo', align: 'left' as const },
  { name: 'kairos', label: 'Kairos', field: 'kairos', align: 'center' as const },
  { name: 'alfa', label: 'Alfa', field: 'alfa', align: 'center' as const },
  { name: 'delta', label: 'Delta', field: 'delta', align: 'center' as const },
  { name: 'sigma', label: 'Sigma', field: 'sigma', align: 'center' as const },
  { name: 'omega', label: 'Omega', field: 'omega', align: 'center' as const },
  { name: 'spartan', label: 'Spartan', field: 'spartan', align: 'center' as const },
];

const summaryRows = computed(() => {
  if (!weekSummary.value) return [];
  const dayLabels: Record<string, string> = {
    lunes: 'Lunes',
    martes: 'Martes',
    miercoles: 'Miercoles',
    jueves: 'Jueves',
    viernes: 'Viernes',
    sabado: 'Sabado',
  };

  return weekSummary.value.days.map((d) => {
    // Real generated mode (from the persisted sessions). Fall back to the
    // day_modes config only when nothing was generated yet, so the ROM columns
    // still read as N/A for the Saturday-ROM default before any generation.
    const modo = d.sessionMode ?? getDayMode(d.day);
    const alfaDeltaStatus = d.levels.find((l) => l.levelGroup === 'alfa_delta')?.status || null;
    return {
      day: d.day,
      dayLabel: dayLabels[d.day] || d.day,
      // Badge value: the REAL generated mode (null -> "—" for ungenerated days).
      sessionMode: d.sessionMode,
      modo,
      // kairos vive en el grupo alfa_delta (se genera junto con alfa/delta), así
      // que comparte su status — mismo criterio que alfa y delta.
      kairos: alfaDeltaStatus,
      alfa: alfaDeltaStatus,
      delta: alfaDeltaStatus,
      sigma:
        modo === 'rom' ? 'rom_na' : d.levels.find((l) => l.levelGroup === 'sigma')?.status || null,
      omega:
        modo === 'rom' ? 'rom_na' : d.levels.find((l) => l.levelGroup === 'omega')?.status || null,
      spartan:
        modo === 'rom' ? 'rom_na' : d.levels.find((l) => l.levelGroup === 'omega')?.status || null,
    };
  });
});

const lastResultBannerClass = computed(() => {
  if (!lastResult.value) return '';
  if (lastResult.value.failed && lastResult.value.generated === 0) return 'bg-negative text-white';
  if (lastResult.value.failed) return 'bg-warning text-white';
  return 'bg-positive text-white';
});

const lastResultIcon = computed(() => {
  if (!lastResult.value) return 'check_circle';
  if (lastResult.value.failed && lastResult.value.generated === 0) return 'error';
  if (lastResult.value.failed) return 'warning';
  return 'check_circle';
});

const hasExistingSessionsInScope = computed(() => {
  if (!weekSummary.value) return false;

  if (generationScope.value === 'week') {
    return weekSummary.value.days.some((d) => d.levels.some((l) => l.hasSession));
  } else if (generationScope.value === 'day') {
    const dayData = weekSummary.value.days.find((d) => d.day === selectedDay.value);
    return dayData?.levels.some((l) => l.hasSession) || false;
  } else {
    // day_level
    const dayData = weekSummary.value.days.find((d) => d.day === selectedDay.value);
    const levelData = dayData?.levels.find((l) => l.levelGroup === selectedLevel.value);
    return levelData?.hasSession || false;
  }
});

// Días en el alcance donde generar ROM va a sobrescribir un día de otro modo.
// ROM sólo produce alfa/delta (BASICO/AVANZADO), así que los demás niveles del
// día (kairos/sigma/omega/spartan) del modo anterior se ELIMINAN al regenerar.
// Se usa para avisarlo explícitamente antes de confirmar la regeneración.
const romOverwriteDays = computed<string[]>(() => {
  if (!weekSummary.value) return [];
  const daysInScope =
    generationScope.value === 'week'
      ? weekSummary.value.days.map((d) => d.day)
      : [selectedDay.value];
  const result: string[] = [];
  for (const day of daysInScope) {
    const targetMode = generateDayModes.value[day] ?? getDayMode(day);
    if (targetMode !== 'rom') continue;
    const dayData = weekSummary.value.days.find((d) => d.day === day);
    if (!dayData) continue;
    const hasSessions = dayData.levels.some((l) => l.hasSession);
    if (hasSessions && dayData.sessionMode && dayData.sessionMode !== 'rom') {
      result.push(day);
    }
  }
  return result;
});

const isFutureWeek = computed(() => selectedWeek.value >= currentWeek.value);

const isPastDay = computed(() => {
  if (selectedWeek.value > currentWeek.value) return false;
  if (selectedWeek.value < currentWeek.value) return true;
  // Current week: check if selected day is in the past
  if (generationScope.value === 'week') return false; // whole week always allowed for current week
  const dayOrder = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
  const todayIdx = new Date().getDay(); // 0=Sun, 1=Mon..6=Sat
  const todayDayIdx = todayIdx === 0 ? 6 : todayIdx - 1; // map to 0=Mon..5=Sat
  const selectedDayIdx = dayOrder.indexOf(selectedDay.value);
  return selectedDayIdx < todayDayIdx;
});

const canGenerate = computed(() => isFutureWeek.value && !isPastDay.value);

const generateButtonLabel = computed(() => {
  if (generationScope.value === 'week') {
    return 'Generar Semana Completa';
  } else if (generationScope.value === 'day') {
    const dayLabel =
      dayOptions.find((d) => d.value === selectedDay.value)?.label || selectedDay.value;
    return `Generar ${dayLabel}`;
  } else {
    const dayLabel =
      dayOptions.find((d) => d.value === selectedDay.value)?.label || selectedDay.value;
    const levelLabel =
      levelOptions.find((l) => l.value === selectedLevel.value)?.label || selectedLevel.value;
    return `Generar ${dayLabel} - ${levelLabel}`;
  }
});

async function loadWeekSummary() {
  if (!selectedWeek.value || selectedWeek.value < 1) {
    weekSummary.value = null;
    return;
  }
  try {
    weekSummary.value = await generateApi.getWeekSummary(selectedWeek.value);
  } catch {
    $q.notify({ type: 'negative', message: 'Error cargando estado de semana' });
  }
}

// Alcance en palabras para el cartel de regenerar: qué se va a borrar.
const regenerateScopeLabel = computed(() => {
  const weekLabel = formatWeekLabel(selectedWeek.value);
  if (generationScope.value === 'week') {
    return `la semana completa del ${weekLabel}`;
  }
  const dayLabel = DAY_FULL_LABELS[selectedDay.value] ?? selectedDay.value;
  if (generationScope.value === 'day') {
    return `el ${dayLabel} (todos los niveles) de la semana del ${weekLabel}`;
  }
  const levelLabel =
    levelOptions.find((l) => l.value === selectedLevel.value)?.label || selectedLevel.value;
  return `el ${dayLabel} · ${levelLabel} de la semana del ${weekLabel}`;
});

// true mientras se consulta qué se borraría (evita un segundo clic en Generar).
const checkingImpact = ref(false);

async function handleGenerate() {
  if (checkingImpact.value) return;

  if (selectedWeek.value < currentWeek.value) {
    $q.notify({
      type: 'warning',
      message: 'No se pueden generar semanas pasadas',
    });
    return;
  }

  if (hasExistingSessionsInScope.value && regenerate.value) {
    // Aviso específico cuando ROM sobrescribe un día de otro modo: además del
    // borrado normal, se pierden los niveles que ROM no regenera.
    const romDays = romOverwriteDays.value;
    const romWarn =
      romDays.length > 0
        ? `ATENCIÓN: vas a generar ROM sobre ${romDays
            .map((d) => DAY_FULL_LABELS[d] ?? d)
            .join(
              ', '
            )}. Como ROM sólo tiene BASICO y AVANZADO, TODOS los demás niveles del día (Kairos, Sigma, Omega, Spartan) del modo anterior se ELIMINARÁN y el día quedará solo con esos dos tiers.`
        : '';

    // El cartel dice EXACTAMENTE qué se borra con este alcance (incidente
    // 2026-12-21: se regeneró la semana entera creyendo que era un día). El
    // impacto se consulta con el mismo alcance que después se manda a generar.
    // Si la consulta falla, el cartel lo dice y pide igual el freno extra.
    const scope = buildGenerateScope();
    let impact: RegenerateImpact | null = null;
    checkingImpact.value = true;
    try {
      impact = await generateApi.getRegenerateImpact(scope);
    } catch (err: unknown) {
      log.warn('No se pudo consultar el impacto de regenerar', {
        error: err instanceof Error ? err.message : String(err),
      });
    } finally {
      checkingImpact.value = false;
    }

    // Nada para borrar (el resumen de la semana estaba viejo): generar directo.
    if (impact && impact.sessions === 0) {
      void doGenerate(scope);
      return;
    }

    const confirm = buildRegenerateConfirm({
      scopeLabel: regenerateScopeLabel.value,
      impact,
      dayLabels: DAY_FULL_LABELS,
      extraWarning: romWarn,
    });

    // Freno extra solo cuando se pierde trabajo hecho (sesiones aprobadas o
    // cambios a mano): hay que escribir la palabra para destrabar el botón.
    $q.dialog({
      title: confirm.title,
      message: confirm.message,
      cancel: { label: 'Cancelar', flat: true },
      persistent: true,
      ...(confirm.requiresTypedConfirmation
        ? {
            prompt: {
              model: '',
              type: 'text' as const,
              label: `Escribí ${REGENERATE_CONFIRM_WORD} para confirmar`,
              isValid: (value: string) => isTypedConfirmationValid(value),
            },
          }
        : {}),
      ok: {
        label: 'Eliminar y regenerar',
        color: 'negative',
      },
    }).onOk(() => {
      void doGenerate(scope);
    });
    return;
  }

  if (hasExistingSessionsInScope.value && !regenerate.value) {
    $q.dialog({
      title: 'Sesiones existentes',
      message: 'Ya existen sesiones para esta seleccion. Activar regeneracion para reemplazarlas?',
      cancel: true,
    }).onOk(() => {
      regenerate.value = true;
      // Show the deletion confirmation
      void handleGenerate();
    });
    return;
  }

  void doGenerate(buildGenerateScope());
}

/**
 * Alcance de la generación según lo elegido en pantalla. Es UNA sola función a
 * propósito: el cartel de confirmación consulta el impacto con este alcance y
 * la generación se dispara con el mismo objeto, así no pueden diferir.
 */
function buildGenerateScope(): GenerateScope {
  const scope: GenerateScope = { week: selectedWeek.value };

  // Apply hierarchical scope
  if (generationScope.value === 'day') {
    scope.days = [selectedDay.value];
  } else if (generationScope.value === 'day_level') {
    scope.days = [selectedDay.value];
    scope.levelGroups = [selectedLevel.value];
  }

  // Day mode override (per-run only, never persisted to day_modes — D-02).
  // Send the selected mode for EVERY day in scope so the selector is
  // authoritative: an explicit 'regular' must override the day_modes default
  // too (e.g. a Saturday the coach wants NOT to be ROM), which a
  // "skip regular" filter would silently drop back to the rom default.
  const daysInScope = scope.days ?? ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
  const dayModesPayload = Object.fromEntries(
    Object.entries(generateDayModes.value).filter(([day]) => daysInScope.includes(day))
  );
  if (Object.keys(dayModesPayload).length > 0) {
    scope.dayModes = dayModesPayload;
  }

  return scope;
}

async function doGenerate(scope: GenerateScope) {
  try {
    lastResult.value = await generateApi.generateWeek({
      ...scope,
      regenerate: regenerate.value,
    });
    const hasWarnings = lastResult.value.warnings && lastResult.value.warnings.length > 0;
    const hasFailed = lastResult.value.failed && lastResult.value.failed > 0;
    $q.notify({
      type: hasFailed ? 'warning' : hasWarnings ? 'warning' : 'positive',
      message: hasFailed
        ? `Generadas ${lastResult.value.generated} sesiones. ${lastResult.value.failed} fallaron.`
        : hasWarnings
          ? `Generadas ${lastResult.value.generated} sesiones con advertencias.`
          : `Generadas ${lastResult.value.generated} sesiones`,
    });
    loadWeekSummary();
  } catch {
    $q.notify({ type: 'negative', message: 'Error generando sesiones' });
  }
}

// StatusIndicator inline component
const StatusIndicator = defineComponent({
  props: {
    status: {
      type: String,
      default: null,
    },
    locked: {
      type: Boolean,
      default: false,
    },
  },
  setup(props) {
    return () => {
      if (props.status === 'rom_na') {
        return h('span', { class: 'text-grey-4 text-caption' }, '—');
      }

      if (props.locked) {
        return h(QIcon, {
          name: props.status ? 'lock' : 'remove',
          color: props.status ? 'grey-6' : 'grey-5',
          size: 'sm',
        });
      }

      if (props.status === 'approved') {
        return h('span', { class: 'text-positive text-caption text-weight-medium' }, 'Aprobada');
      }
      if (props.status === 'pending_review') {
        return h('span', { class: 'text-warning text-caption text-weight-medium' }, 'Pendiente');
      }
      return h('span', { class: 'text-grey-5 text-caption' }, '—');
    };
  },
});

// ============================================================
// Goal Plans tab state
// ============================================================
const goalPlanWeek = ref(2);
const selectedGoalPlanTypes = ref<GoalPlanType[]>([]);
const goalPlanRegenerate = ref(false);
const goalPlanGenerating = ref(false);
const goalPlanTypeLoading = ref<GoalPlanType | null>(null);
const goalPlanResults = ref<Record<string, GoalPlanGenerateResult>>({});

const isGoalPlanFutureWeek = computed(() => goalPlanWeek.value > currentWeek.value);

interface GoalPlanTierGroup {
  key: GoalPlanTier;
  label: string;
  color: string;
  types: Array<{ type: GoalPlanType; label: string }>;
}

const goalPlanTiers = computed<GoalPlanTierGroup[]>(() => {
  const tiers: GoalPlanTier[] = ['principiante', 'intermedio', 'avanzado'];
  return tiers.map((tier) => ({
    key: tier,
    label: GOAL_PLAN_TIER_LABELS[tier],
    color: GOAL_PLAN_TIER_COLORS[tier],
    types: ALL_GOAL_PLAN_TYPES.filter((jt) => GOAL_PLAN_TIER_MAP[jt] === tier).map((jt) => ({
      type: jt,
      label: GOAL_PLAN_TYPE_LABELS[jt],
    })),
  }));
});

const allGoalPlanTypesList = computed(() =>
  ALL_GOAL_PLAN_TYPES.map((jt) => ({
    type: jt,
    label: GOAL_PLAN_TYPE_LABELS[jt],
    tier: GOAL_PLAN_TIER_MAP[jt],
  }))
);

function toggleGoalPlanType(jt: GoalPlanType) {
  const idx = selectedGoalPlanTypes.value.indexOf(jt);
  if (idx >= 0) {
    selectedGoalPlanTypes.value.splice(idx, 1);
  } else {
    selectedGoalPlanTypes.value.push(jt);
  }
}

async function handleGoalPlanGenerateAll() {
  if (selectedGoalPlanTypes.value.length === 0) return;

  goalPlanGenerating.value = true;
  goalPlanResults.value = {};

  let totalGenerated = 0;
  let totalSkipped = 0;

  try {
    for (const jt of selectedGoalPlanTypes.value) {
      try {
        const result = await goalPlanApi.generateGoalPlanSessions(goalPlanWeek.value, jt, {
          regenerate: goalPlanRegenerate.value,
        });
        goalPlanResults.value[jt] = result;
        totalGenerated += result.generated;
        totalSkipped += result.skipped;
      } catch (err: unknown) {
        log.error('Error generating goal plan type', {
          goalPlanType: jt,
          error: err instanceof Error ? err.message : String(err),
        });
        goalPlanResults.value[jt] = { generated: 0, skipped: 0 };
      }
    }

    $q.notify({
      type: 'positive',
      message: `Generadas ${totalGenerated} sesiones por objetivos. ${totalSkipped > 0 ? `${totalSkipped} omitidas.` : ''}`,
    });
  } finally {
    goalPlanGenerating.value = false;
  }
}

async function handleGoalPlanGenerateSingle(jt: GoalPlanType) {
  goalPlanTypeLoading.value = jt;
  try {
    const result = await goalPlanApi.generateGoalPlanSessions(goalPlanWeek.value, jt, {
      regenerate: goalPlanRegenerate.value,
    });
    goalPlanResults.value[jt] = result;
    $q.notify({
      type: 'positive',
      message: `${GOAL_PLAN_TYPE_LABELS[jt]}: ${result.generated} generadas${result.skipped > 0 ? `, ${result.skipped} omitidas` : ''}`,
    });
  } catch {
    $q.notify({ type: 'negative', message: `Error generando ${GOAL_PLAN_TYPE_LABELS[jt]}` });
  } finally {
    goalPlanTypeLoading.value = null;
  }
}

// ============================================================
// Init
// ============================================================
onMounted(async () => {
  try {
    currentWeek.value = await generateApi.getCurrentWeek();
  } catch {
    $q.notify({ type: 'negative', message: 'Error cargando semana actual' });
  }
  selectedWeek.value = currentWeek.value + 1;
  goalPlanWeek.value = currentWeek.value + 1;
  loadDayModes();
  loadWeekSummary();
});
</script>
