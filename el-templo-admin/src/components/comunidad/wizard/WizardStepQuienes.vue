<!-- Fase 219 (plan 16, D-10, DP-36), cambiada en la fase 221 (D-22, Propuesta 22): paso 5 del paso a paso,
     "Para quiénes". Ya no hay sedes convocadas: un encuentro es siempre para todas las sedes de su país.
     Queda "Quién puede anotarse" (por defecto solo alumnos activos; en edición, de solo lectura) y, solo
     con "En otro lugar" cuando quien crea ve sedes de más de un país, la pregunta "¿En qué país?". En edición
     el país se muestra y no se cambia. Recibe el form (solo lectura) y emite parches: nunca muta la prop.
     Textos: ENCUENTROS_ADMIN_COPY (D-25). -->
<template>
  <div class="enc-step">
    <p class="enc-body enc-help enc-help--step">{{ COPY.audience.help(countryName) }}</p>

    <div v-if="askCountry" class="enc-block">
      <span class="enc-body-strong">{{ COPY.audience.countryQuestion }}</span>
      <q-btn-toggle
        :model-value="form.country"
        :options="countryOptions"
        :disable="editing"
        unelevated
        no-caps
        toggle-color="primary"
        color="white"
        text-color="dark"
        class="enc-who"
        @update:model-value="onCountryChange"
      />
      <p v-if="editing" class="enc-caption enc-help">{{ COPY.wizard.readOnlyHelp }}</p>
    </div>

    <hr v-if="askCountry" class="enc-sep" />

    <div class="enc-block">
      <span class="enc-body-strong">{{ COPY.audience.whoCanJoin }}</span>
      <q-btn-toggle
        :model-value="form.whoCanJoin"
        :options="whoOptions"
        :disable="editing"
        unelevated
        no-caps
        toggle-color="primary"
        color="white"
        text-color="dark"
        class="enc-who"
        @update:model-value="(v) => emit('patch', { whoCanJoin: v })"
      />
      <p class="enc-caption enc-help">
        {{ form.whoCanJoin === 'activos' ? COPY.audience.activosHelp : COPY.audience.todosHelp }}
      </p>
      <p v-if="editing" class="enc-caption enc-help">{{ COPY.wizard.readOnlyHelp }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { ENCUENTROS_ADMIN_COPY as COPY } from 'src/constants/encuentros-copy';
import type { ReservableSchedule, WhoCanJoin } from 'src/types/encuentros';
import type { BranchOption } from 'src/types/member';
import {
  countryLabel,
  encuentroCountryOf,
  needsCountryQuestion,
  type EncuentroCountry,
  type WizardForm,
} from 'src/utils/encuentro-wizard';

const props = defineProps<{
  form: WizardForm;
  editing: boolean;
  branches: BranchOption[];
  /** Horarios de Reservas: un reservable toma el país de la sede de su horario. */
  schedules: ReservableSchedule[];
}>();

const emit = defineEmits<{
  patch: [patch: Partial<WizardForm>];
}>();

const whoOptions: Array<{ label: string; value: WhoCanJoin }> = [
  { label: COPY.audience.activos, value: 'activos' },
  { label: COPY.audience.todos, value: 'todos' },
];

const countryOptions: Array<{ label: string; value: EncuentroCountry }> = (
  ['AR', 'ES'] as const
).map((code) => ({ label: countryLabel(code), value: code }));

/** Solo con "En otro lugar" y si quien crea ve sedes de más de un país (Propuesta 22). */
const askCountry = computed(() => needsCountryQuestion(props.form, props.branches));

/** El país ya escrito ("Argentina"), o null mientras no se puede saber. */
const countryName = computed(() => {
  const code = encuentroCountryOf(props.form, {
    branches: props.branches,
    schedules: props.schedules,
  });
  return code === null ? null : countryLabel(code);
});

function onCountryChange(value: EncuentroCountry): void {
  emit('patch', { country: value });
}
</script>

<style lang="scss" scoped>
@import 'src/css/encuentros';

.enc-body {
  @include enc-body;
}
.enc-caption {
  @include enc-caption;
}
.enc-body-strong {
  @include enc-body-strong;
}

.enc-step {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.enc-block {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}

.enc-help {
  margin: 8px 0 0;
  color: $enc-ink-2;
}

.enc-block .enc-help {
  margin: 0;
}

.enc-step > .enc-help--step {
  margin: 0;
}

.enc-sep {
  width: 100%;
  margin: 0;
  border: 0;
  border-top: 1px solid $enc-line;
}

.enc-who {
  border: 1px solid $enc-line;
  border-radius: 8px;

  :deep(.q-btn) {
    min-height: 44px;
  }
}
</style>
