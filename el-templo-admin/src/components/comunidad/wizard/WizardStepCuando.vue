<!-- Fase 219 (plan 15, D-05, D-28, D-29, DP-46): paso 3 del paso a paso, "Cuándo".
     Fechas elegidas a mano en un `q-date` dentro de un `q-popup-proxy`: en el alta `multiple` (de 1 a 6
     fechas sueltas); al editar UNA fecha, sin `multiple` (la nueva reemplaza a la vieja). Sin repetición
     automática. Las fechas posibles las decide `isDateSelectable` (domingo sí en "Asisto"; en un
     reservable, solo el día del horario). Recibe el form (solo lectura) y emite parches: nunca muta la
     prop. `q-date` habla "YYYY/MM/DD" y el form, ISO ("YYYY-MM-DD"). Textos: ENCUENTROS_ADMIN_COPY. -->
<template>
  <div class="enc-step">
    <!-- Fechas -->
    <div>
      <q-field
        :label="COPY.dates.field"
        stack-label
        outlined
        dense
        class="enc-dates-field"
        @click="onFieldClick"
      >
        <template #control>
          <div class="enc-dates-control">
            <q-chip
              v-for="iso in sortedDates"
              :key="iso"
              :removable="!editing"
              :remove-aria-label="COPY.removeDateAria(longDateEs(iso))"
              color="primary"
              text-color="white"
              @remove="removeDate(iso)"
            >
              {{ shortDateEs(iso) }}
            </q-chip>
            <q-popup-proxy
              v-model="pickerOpen"
              no-parent-event
              cover
              transition-show="scale"
              transition-hide="scale"
            >
              <q-date
                :model-value="qdateModel"
                :multiple="!editing"
                :no-unset="editing"
                :options="dateOptions"
                minimal
                first-day-of-week="1"
                color="primary"
                @update:model-value="onDatesPicked"
              />
            </q-popup-proxy>
          </div>
        </template>
        <template #append>
          <q-btn
            flat
            round
            icon="event"
            class="enc-touch"
            :aria-label="COPY.dates.pickAria"
            @click.stop="pickerOpen = true"
          />
        </template>
      </q-field>
      <p v-if="helpText" class="enc-caption enc-help">{{ helpText }}</p>
    </div>

    <!-- Horas -->
    <div class="enc-times">
      <q-input
        :model-value="form.startTime"
        :label="COPY.dates.startsAt"
        type="time"
        stack-label
        dense
        outlined
        :readonly="reservable"
        class="enc-time enc-time--start"
        @update:model-value="(v) => emit('patch', { startTime: String(v ?? '') })"
      />
      <q-input
        v-if="!reservable"
        :model-value="form.arrivalTime"
        :label="COPY.dates.arrivalAt"
        type="time"
        stack-label
        dense
        outlined
        :error="arrivalError"
        class="enc-time enc-time--arrival"
        @update:model-value="(v) => emit('patch', { arrivalTime: String(v ?? '') })"
      >
        <template #error>{{ COPY.errors.arrivalBeforeStart }}</template>
      </q-input>
    </div>
    <p v-if="reservable" class="enc-caption enc-help">{{ COPY.dates.reservableTimeHelp }}</p>
    <p v-else-if="!editing && form.dates.length >= 2" class="enc-caption enc-help">
      {{ COPY.dates.sameTimeHelp }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { ENCUENTROS_ADMIN_COPY as COPY } from 'src/constants/encuentros-copy';
import {
  MAX_DATES,
  datesHelpText,
  isDateSelectable,
  isoToQdate,
  longDateEs,
  qdateToIso,
  shortDateEs,
  stepErrors,
  type WizardForm,
} from 'src/utils/encuentro-wizard';

const props = defineProps<{
  form: WizardForm;
  editing: boolean;
  /** Hoy, YYYY-MM-DD (día local de la sede). */
  today: string;
  /** Día del horario elegido (1 a 6) en un reservable; null si no hay. */
  scheduleDayOfWeek: number | null;
}>();

const emit = defineEmits<{
  patch: [patch: Partial<WizardForm>];
}>();

const pickerOpen = ref(false);

/** Tocar el campo abre el selector, salvo la "x" de una fecha (esa solo la quita). */
function onFieldClick(event: MouseEvent): void {
  const target = event.target;
  if (target instanceof Element && target.closest('.q-chip__icon--remove')) return;
  pickerOpen.value = true;
}

const formMode = computed(() => props.form.mode);
const reservable = computed(() => formMode.value === 'reservable');
const sortedDates = computed(() => [...new Set(props.form.dates)].sort());

/** Alta: lista (`multiple`). Edición: una sola fecha o null. */
const qdateModel = computed<string[] | string | null>(() => {
  const list = sortedDates.value.map(isoToQdate);
  return props.editing ? (list[0] ?? null) : list;
});

function dateOptions(qdate: string): boolean {
  return isDateSelectable(qdate, {
    today: props.today,
    mode: props.form.mode,
    scheduleDayOfWeek: props.scheduleDayOfWeek,
    selected: props.form.dates,
    single: props.editing,
  });
}

function onDatesPicked(value: string | string[] | null): void {
  if (props.editing) {
    // Una sola fecha que reemplaza a la otra (DP-46). `no-unset` evita el null, pero se cubre igual.
    if (typeof value !== 'string') return;
    emit('patch', { dates: [qdateToIso(value)] });
    pickerOpen.value = false;
    return;
  }
  const list = Array.isArray(value) ? value : value ? [value] : [];
  const iso = [...new Set(list.map(qdateToIso))].sort().slice(0, MAX_DATES);
  emit('patch', { dates: iso });
}

function removeDate(iso: string): void {
  if (props.editing) return;
  emit('patch', { dates: sortedDates.value.filter((d) => d !== iso) });
}

const helpText = computed(() => datesHelpText(props.form.dates));

// La regla (llegada antes del inicio) vive en `stepErrors`, que es la fuente de verdad del paso.
const arrivalError = computed(() =>
  stepErrors(props.form, 3).includes(COPY.errors.arrivalBeforeStart)
);
</script>

<style lang="scss" scoped>
@import 'src/css/encuentros';

.enc-caption {
  @include enc-caption;
}

.enc-step {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.enc-dates-field {
  cursor: pointer;
}

.enc-dates-control {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  min-height: 40px;
}

.enc-help {
  margin: 4px 0 0;
  color: $enc-ink-2;
}

.enc-times {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
}

.enc-time {
  &--start {
    width: 120px;
  }

  &--arrival {
    width: 160px;
  }
}

.enc-touch {
  @include enc-touch;
}
</style>
