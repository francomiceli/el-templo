<!-- Fase 219 (plan 16, D-10, D-11, DP-36): paso 5 del paso a paso, "Para quiénes".
     Sedes convocadas (sin "Todas las sedes": D-11) y "Quién puede anotarse" (por defecto solo alumnos
     activos). En edición las sedes solo se pueden sumar (se descarta la quita de una ya convocada) y
     "Quién puede anotarse" queda de solo lectura. Recibe el form (solo lectura) y emite parches: nunca
     muta la prop. Textos: ENCUENTROS_ADMIN_COPY (D-25). -->
<template>
  <div class="enc-step">
    <div>
      <NovedadSedesSelector
        :model-value="form.scopeBranchIds"
        :branches="branches"
        :allow-global="false"
        @update:model-value="onScopeChange"
      />
      <p v-if="removalBlocked" class="enc-caption enc-help" role="status">
        {{ COPY.audience.scopeOnlyAdd }}
      </p>
    </div>

    <hr class="enc-sep" />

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
import { ref } from 'vue';
import NovedadSedesSelector from 'src/components/comunicaciones/NovedadSedesSelector.vue';
import { ENCUENTROS_ADMIN_COPY as COPY } from 'src/constants/encuentros-copy';
import type { WhoCanJoin } from 'src/types/encuentros';
import type { BranchOption } from 'src/types/member';
import type { WizardForm } from 'src/utils/encuentro-wizard';

const props = defineProps<{
  form: WizardForm;
  editing: boolean;
  branches: BranchOption[];
  /** En edición, las sedes que la fecha ya convoca (no se pueden quitar). */
  initialScope: number[];
}>();

const emit = defineEmits<{
  patch: [patch: Partial<WizardForm>];
}>();

const whoOptions: Array<{ label: string; value: WhoCanJoin }> = [
  { label: COPY.audience.activos, value: 'activos' },
  { label: COPY.audience.todos, value: 'todos' },
];

/** Se intentó quitar una sede ya convocada (solo en edición). */
const removalBlocked = ref(false);

function sameIds(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}

function onScopeChange(value: number[]): void {
  if (!props.editing) {
    emit('patch', { scopeBranchIds: value });
    return;
  }
  // Solo se suma: lo que ya estaba convocado se conserva aunque el selector lo destilde.
  const missing = props.initialScope.filter((id) => !value.includes(id));
  removalBlocked.value = missing.length > 0;
  const next = [...new Set([...value, ...props.initialScope])];
  if (!sameIds(next, props.form.scopeBranchIds)) emit('patch', { scopeBranchIds: next });
}
</script>

<style lang="scss" scoped>
@import 'src/css/encuentros';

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
