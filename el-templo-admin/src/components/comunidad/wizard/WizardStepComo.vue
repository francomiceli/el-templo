<!-- Fase 219 (plan 15, D-01, D-06, D-07, D-16, D-27, D-28): paso 2 del paso a paso, "Cómo se anotan".
     "Asisto" (cupo opcional y Aura de 0 a 5) o Reservable (horario de Reservas, sin cupo ni Aura).
     Recibe el form (solo lectura) y emite parches: nunca muta la prop. Al elegir un horario parchea
     `scheduleId`, `scheduleDayOfWeek`, `startTime` y las fechas que siguen cayendo ese día (D-28).
     En edición todo queda de solo lectura (DP-36) salvo el cupo de "Asisto", que no baja de los
     anotados. Textos: ENCUENTROS_ADMIN_COPY (D-25). -->
<template>
  <div class="enc-step">
    <!-- Modo -->
    <div v-if="!editing" class="enc-tiles" role="group" :aria-label="COPY.wizard.steps[1]?.label">
      <button
        type="button"
        class="enc-tile"
        :class="{ 'enc-tile--on': form.mode === 'asisto' }"
        :aria-pressed="form.mode === 'asisto'"
        @click="pickMode('asisto')"
      >
        <q-icon
          :name="COPY.signup.asistoIcon"
          size="26px"
          class="enc-tile__icon"
          aria-hidden="true"
        />
        <span>
          <span class="enc-body-strong">{{ COPY.signup.asistoTitle }}</span>
          <span class="enc-caption enc-tile__help">{{ COPY.signup.asistoHelp }}</span>
        </span>
      </button>
      <button
        type="button"
        class="enc-tile"
        :class="{ 'enc-tile--on': form.mode === 'reservable' }"
        :aria-pressed="form.mode === 'reservable'"
        @click="pickMode('reservable')"
      >
        <q-icon
          :name="COPY.signup.reservableIcon"
          size="26px"
          class="enc-tile__icon"
          aria-hidden="true"
        />
        <span>
          <span class="enc-body-strong">{{ COPY.signup.reservableTitle }}</span>
          <span class="enc-caption enc-tile__help">{{ COPY.signup.reservableHelp }}</span>
        </span>
      </button>
    </div>
    <div v-else class="enc-tiles">
      <div class="enc-tile enc-tile--on enc-tile--static">
        <q-icon :name="modeIcon" size="26px" class="enc-tile__icon" aria-hidden="true" />
        <span>
          <span class="enc-body-strong">{{ modeTitle }}</span>
          <span class="enc-caption enc-tile__help">{{ COPY.wizard.readOnlyHelp }}</span>
        </span>
      </div>
    </div>

    <!-- Con "Asisto" -->
    <template v-if="form.mode === 'asisto'">
      <div class="enc-block">
        <q-toggle
          :model-value="form.hasCapacity"
          :label="COPY.signup.hasCapacity"
          color="primary"
          @update:model-value="(v) => emit('patch', { hasCapacity: v })"
        />
        <template v-if="!form.hasCapacity">
          <p class="enc-caption enc-help">
            {{ COPY.signup.noCapacityHelp }}
          </p>
          <q-toggle
            :model-value="form.showGoingCount"
            :label="COPY.signup.showGoingCount"
            color="primary"
            @update:model-value="(v) => emit('patch', { showGoingCount: v })"
          />
          <p class="enc-caption enc-help">{{ COPY.signup.showGoingCountHelp }}</p>
        </template>
        <template v-else>
          <q-input
            :model-value="form.capacity"
            :label="COPY.signup.capacity"
            type="number"
            :min="capacityMin"
            :max="MAX_CAPACITY"
            dense
            outlined
            class="enc-capacity"
            @update:model-value="onCapacityInput"
          />
          <p v-if="capacityTooLow" class="enc-caption enc-error">
            {{ COPY.capacityTooLow(goingCount) }}
          </p>
          <p class="enc-caption enc-help">{{ COPY.signup.capacityHelp }}</p>
        </template>
      </div>

      <hr class="enc-sep" />

      <!-- El texto del botón de anotarse (por fecha, también al editar). Con reserva el botón es "Reservar". -->
      <div class="enc-block">
        <q-input
          :model-value="form.goingLabel"
          :label="COPY.signup.goingLabel"
          :placeholder="COPY.signup.goingLabelPlaceholder"
          :hint="COPY.signup.goingLabelHelp"
          :maxlength="LINK_LABEL_MAX"
          counter
          dense
          outlined
          class="enc-wide"
          @update:model-value="(v) => emit('patch', { goingLabel: String(v ?? '') })"
        />
      </div>

      <hr class="enc-sep" />

      <div class="enc-block">
        <span class="enc-body-strong">{{ COPY.signup.auraTitle }}</span>
        <div class="enc-aura">
          <q-btn
            v-if="!editing"
            flat
            round
            icon="remove"
            class="enc-touch"
            :aria-label="COPY.signup.auraMinusAria"
            :disable="form.auraAmount <= AURA_MIN"
            @click="emit('patch', { auraAmount: clampAura(form.auraAmount - 1) })"
          />
          <span class="enc-heading enc-aura__value" aria-live="polite">
            ✦ {{ form.auraAmount }}
          </span>
          <q-btn
            v-if="!editing"
            flat
            round
            icon="add"
            class="enc-touch"
            :aria-label="COPY.signup.auraPlusAria"
            :disable="form.auraAmount >= AURA_MAX"
            @click="emit('patch', { auraAmount: clampAura(form.auraAmount + 1) })"
          />
        </div>
        <p class="enc-caption enc-help">
          {{ form.auraAmount > 0 ? COPY.signup.auraHelpOn : COPY.signup.auraHelpOff }}
        </p>
      </div>
    </template>

    <!-- Reservable -->
    <template v-else>
      <div class="enc-block">
        <q-select
          v-if="!editing"
          :model-value="form.scheduleId"
          :options="filteredOptions"
          :label="COPY.signup.schedule"
          class="enc-wide"
          option-value="value"
          option-label="label"
          emit-value
          map-options
          use-input
          input-debounce="0"
          dense
          outlined
          @filter="onFilter"
          @update:model-value="onSchedulePick"
        />
        <q-input
          v-else
          :model-value="currentScheduleLabel"
          :label="COPY.signup.schedule"
          class="enc-wide"
          readonly
          dense
          outlined
        />
        <p class="enc-caption enc-note">{{ COPY.signup.reservableNote }}</p>
        <p
          v-for="note in removedNotes"
          :key="note.iso"
          class="enc-caption"
          :class="note.sunday ? 'enc-note enc-note--danger' : 'enc-help'"
          role="status"
        >
          {{ note.text }}
        </p>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { ENCUENTROS_ADMIN_COPY as COPY } from 'src/constants/encuentros-copy';
import type { ReservableSchedule } from 'src/types/encuentros';
import {
  AURA_MAX,
  AURA_MIN,
  LINK_LABEL_MAX,
  MAX_CAPACITY,
  clampAura,
  displayTime,
  isoWeekday,
  longDateEs,
  reconcileDatesWithSchedule,
  scheduleWeekdayName,
  type WizardForm,
} from 'src/utils/encuentro-wizard';

interface ScheduleOption {
  value: number;
  label: string;
}

interface RemovedNote {
  iso: string;
  text: string;
  sunday: boolean;
}

const props = defineProps<{
  form: WizardForm;
  editing: boolean;
  schedules: ReservableSchedule[];
  /** Día de la semana (1 a 6) de la fecha con la que se abrió el paso a paso, o null. */
  initialWeekday: number | null;
  /** Anotados de la fecha que se edita: el cupo no puede bajar de ahí. */
  goingCount: number;
}>();

const emit = defineEmits<{
  patch: [patch: Partial<WizardForm>];
}>();

// ── Modo ──

const formMode = computed(() => props.form.mode);

const modeIcon = computed(() =>
  formMode.value === 'reservable' ? COPY.signup.reservableIcon : COPY.signup.asistoIcon
);
const modeTitle = computed(() =>
  formMode.value === 'reservable' ? COPY.signup.reservableTitle : COPY.signup.asistoTitle
);

function pickMode(mode: WizardForm['mode']): void {
  if (mode === formMode.value) return;
  removedNotes.value = [];
  // La hora de un reservable es la de su horario: al cambiar de modo se vuelve a pedir en el paso 3.
  emit('patch', { mode, scheduleId: null, scheduleDayOfWeek: null, startTime: '' });
}

// ── Cupo (Asisto) ──

/** En edición el cupo no baja de los anotados (DP-36); en el alta, de 1. */
const capacityMin = computed(() => (props.editing ? Math.max(1, props.goingCount) : 1));

const capacityTooLow = computed(
  () =>
    props.editing &&
    props.form.capacity !== null &&
    props.form.capacity >= 1 &&
    props.form.capacity < props.goingCount
);

function onCapacityInput(value: string | number | null): void {
  if (value === null || value === '') {
    emit('patch', { capacity: null });
    return;
  }
  const n = Number(value);
  emit('patch', { capacity: Number.isFinite(n) ? Math.trunc(n) : null });
}

// ── Horario de Reservas (reservable) ──

function scheduleLabel(s: ReservableSchedule): string {
  return `${s.activityName} · ${s.branchName} · ${scheduleWeekdayName(s.dayOfWeek)} ${displayTime(s.startTime)} · cupo ${s.capacity}`;
}

/** Lunes a sábado; primero los del día de la fecha con la que se abrió el paso a paso (si vino una). */
const sortedOptions = computed<ScheduleOption[]>(() => {
  const preferred = props.initialWeekday;
  return [...props.schedules]
    .sort((a, b) => {
      const pa = a.dayOfWeek === preferred ? 0 : 1;
      const pb = b.dayOfWeek === preferred ? 0 : 1;
      return (
        pa - pb ||
        a.dayOfWeek - b.dayOfWeek ||
        a.startTime.localeCompare(b.startTime) ||
        a.activityName.localeCompare(b.activityName)
      );
    })
    .map((s) => ({ value: s.id, label: scheduleLabel(s) }));
});

const filteredOptions = ref<ScheduleOption[]>([]);

function onFilter(value: string, update: (fn: () => void) => void): void {
  update(() => {
    const needle = value.trim().toLowerCase();
    filteredOptions.value = needle
      ? sortedOptions.value.filter((o) => o.label.toLowerCase().includes(needle))
      : sortedOptions.value;
  });
}

const currentScheduleLabel = computed(
  () => sortedOptions.value.find((o) => o.value === props.form.scheduleId)?.label ?? ''
);

const removedNotes = ref<RemovedNote[]>([]);

function onSchedulePick(id: number | null): void {
  const schedule = props.schedules.find((s) => s.id === id);
  if (!schedule) return;
  const { kept, removed } = reconcileDatesWithSchedule(props.form.dates, schedule.dayOfWeek);
  const weekday = scheduleWeekdayName(schedule.dayOfWeek);
  removedNotes.value = removed.map((iso) => {
    const sunday = isoWeekday(iso) === 0;
    return {
      iso,
      sunday,
      text: sunday ? COPY.signup.sundayNote : COPY.removedDateNote(longDateEs(iso), weekday),
    };
  });
  emit('patch', {
    scheduleId: schedule.id,
    scheduleDayOfWeek: schedule.dayOfWeek,
    startTime: schedule.startTime,
    arrivalTime: '',
    dates: kept,
  });
}
</script>

<style lang="scss" scoped>
@import 'src/css/encuentros';

.enc-caption {
  @include enc-caption;
}
.enc-heading {
  @include enc-heading;
}
.enc-body-strong {
  @include enc-body-strong;
  display: block;
}

.enc-step {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.enc-tiles {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.enc-tile {
  @include enc-tile;
  flex: 1 1 260px;
  width: auto;

  &--static {
    cursor: default;
  }

  &__icon {
    flex-shrink: 0;
    color: $enc-terracotta;
  }

  &__help {
    display: block;
    margin-top: 4px;
    color: $enc-ink-2;
  }
}

.enc-block {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}

.enc-capacity {
  width: 120px;
}

.enc-help {
  margin: 0;
  color: $enc-ink-2;
}

.enc-error {
  margin: 0;
  color: $enc-negative;
}

.enc-sep {
  width: 100%;
  margin: 0;
  border: 0;
  border-top: 1px solid $enc-line;
}

.enc-aura {
  display: flex;
  align-items: center;
  gap: 8px;

  &__value {
    min-width: 56px;
    text-align: center;
    color: $enc-gold;
  }
}

.enc-touch {
  @include enc-touch;
}

.enc-note {
  align-self: stretch;
  margin: 0;
  padding: 12px 16px;
  color: $enc-ink-2;
  background: $enc-note;
  border-radius: 8px;

  &--danger {
    color: $enc-danger-text;
    background: $enc-danger-bg;
  }
}

.enc-wide {
  align-self: stretch;
}
</style>
