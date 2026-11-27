<!-- Fase 219 (plan 16, D-03): paso 4 del paso a paso, "Dónde".
     Una sede o un lugar escrito (con dirección opcional). Un lugar escrito no crea una sede. En un
     reservable el lugar es la sede del horario: las dos opciones quedan deshabilitadas. Recibe el form
     (solo lectura) y emite parches: nunca muta la prop. Textos: ENCUENTROS_ADMIN_COPY (D-25). -->
<template>
  <div class="enc-step">
    <div class="enc-tiles" :class="{ 'enc-tiles--locked': reservable }" role="group">
      <button
        type="button"
        class="enc-tile"
        :class="{ 'enc-tile--on': !reservable && form.placeKind === 'sede' }"
        :aria-pressed="!reservable && form.placeKind === 'sede'"
        :disabled="reservable"
        @click="emit('patch', { placeKind: 'sede' })"
      >
        <q-icon :name="COPY.place.sedeIcon" size="26px" class="enc-tile__icon" aria-hidden="true" />
        <span class="enc-body-strong">{{ COPY.place.sedeTitle }}</span>
      </button>
      <button
        type="button"
        class="enc-tile"
        :class="{ 'enc-tile--on': !reservable && form.placeKind === 'otro' }"
        :aria-pressed="!reservable && form.placeKind === 'otro'"
        :disabled="reservable"
        @click="emit('patch', { placeKind: 'otro' })"
      >
        <q-icon
          :name="COPY.place.otherIcon"
          size="26px"
          class="enc-tile__icon"
          aria-hidden="true"
        />
        <span>
          <span class="enc-body-strong">{{ COPY.place.otherTitle }}</span>
          <span class="enc-caption enc-tile__help">{{ COPY.place.otherHelp }}</span>
        </span>
      </button>
    </div>

    <p v-if="reservable" class="enc-caption enc-help">{{ COPY.place.reservableLocked }}</p>

    <!-- Con sede -->
    <q-select
      v-else-if="form.placeKind === 'sede'"
      :model-value="form.placeBranchId"
      :options="branchOptions"
      :label="COPY.place.branch"
      class="enc-wide"
      option-value="value"
      option-label="label"
      emit-value
      map-options
      dense
      outlined
      @update:model-value="(v) => emit('patch', { placeBranchId: v === null ? null : Number(v) })"
    />

    <!-- Con otro lugar -->
    <div v-else class="enc-block">
      <q-input
        :model-value="form.placeName"
        :label="COPY.place.name"
        :placeholder="COPY.place.namePlaceholder"
        :maxlength="PLACE_NAME_MAX"
        counter
        dense
        outlined
        @update:model-value="(v) => emit('patch', { placeName: String(v ?? '') })"
      />
      <q-input
        :model-value="form.placeAddress"
        :label="COPY.place.address"
        :placeholder="COPY.place.addressPlaceholder"
        :maxlength="PLACE_ADDRESS_MAX"
        counter
        dense
        outlined
        @update:model-value="(v) => emit('patch', { placeAddress: String(v ?? '') })"
      />
      <p class="enc-caption enc-help">{{ COPY.place.writtenNotSede }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { ENCUENTROS_ADMIN_COPY as COPY } from 'src/constants/encuentros-copy';
import type { BranchOption } from 'src/types/member';
import type { WizardForm } from 'src/utils/encuentro-wizard';

// Espejan los límites del servidor (VARCHAR 80 / 120 de `encuentros`).
const PLACE_NAME_MAX = 80;
const PLACE_ADDRESS_MAX = 120;

const props = defineProps<{
  form: WizardForm;
  editing: boolean;
  branches: BranchOption[];
}>();

const emit = defineEmits<{
  patch: [patch: Partial<WizardForm>];
}>();

const reservable = computed(() => props.form.mode === 'reservable');

/** Una sede virtual no es un lugar donde juntarse (salvo que sea la que ya estaba elegida). */
const branchOptions = computed(() =>
  props.branches
    .filter((b) => b.isVirtual !== true || b.id === props.form.placeBranchId)
    .map((b) => ({ value: b.id, label: b.name }))
);
</script>

<style lang="scss" scoped>
@import 'src/css/encuentros';

.enc-caption {
  @include enc-caption;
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

  // Reservable: el lugar es el del horario, así que las dos opciones se ven apagadas.
  &--locked {
    opacity: 0.45;
  }
}

.enc-tile {
  @include enc-tile;
  flex: 1 1 260px;
  width: auto;

  &:disabled {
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
  gap: 16px;
}

.enc-help {
  margin: 0;
  color: $enc-ink-2;
}

.enc-wide {
  align-self: stretch;
}
</style>
