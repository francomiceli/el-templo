<!-- Fase 219 (plan 15, D-24): paso 1 del paso a paso de encuentros, "Qué".
     Nombre, de qué se trata y qué llevar. Recibe el form (solo lectura) y emite parches: nunca muta la
     prop (el contenedor aplica `Object.assign(form, patch)`). Textos: ENCUENTROS_ADMIN_COPY (D-25). -->
<template>
  <div class="enc-step">
    <q-input
      :model-value="form.title"
      :label="COPY.fields.title"
      :placeholder="COPY.fields.titlePlaceholder"
      :maxlength="TITLE_MAX"
      counter
      dense
      outlined
      autofocus
      @update:model-value="(v) => emit('patch', { title: String(v ?? '') })"
    />
    <q-input
      :model-value="form.description"
      :label="COPY.fields.description"
      :hint="COPY.fields.descriptionHelp"
      :maxlength="DESCRIPTION_MAX"
      type="textarea"
      :rows="3"
      counter
      dense
      outlined
      @update:model-value="(v) => emit('patch', { description: String(v ?? '') })"
    />
    <q-input
      :model-value="form.whatToBring"
      :label="COPY.fields.whatToBring"
      :placeholder="COPY.fields.whatToBringPlaceholder"
      :maxlength="WHAT_TO_BRING_MAX"
      counter
      dense
      outlined
      @update:model-value="(v) => emit('patch', { whatToBring: String(v ?? '') })"
    />
    <q-input
      :model-value="form.linkUrl"
      :label="COPY.fields.link"
      :placeholder="COPY.fields.linkPlaceholder"
      :hint="COPY.fields.linkHelp"
      :maxlength="LINK_URL_MAX"
      :error="!isValidLinkUrl(form.linkUrl)"
      :error-message="COPY.errors.linkUrl"
      type="url"
      dense
      outlined
      @update:model-value="(v) => emit('patch', { linkUrl: String(v ?? '') })"
    />
    <q-input
      :model-value="form.linkLabel"
      :label="COPY.fields.linkLabel"
      :placeholder="COPY.fields.linkLabelPlaceholder"
      :hint="COPY.fields.linkLabelHelp"
      :maxlength="LINK_LABEL_MAX"
      counter
      dense
      outlined
      @update:model-value="(v) => emit('patch', { linkLabel: String(v ?? '') })"
    />
  </div>
</template>

<script setup lang="ts">
import { ENCUENTROS_ADMIN_COPY as COPY } from 'src/constants/encuentros-copy';
import {
  LINK_LABEL_MAX,
  LINK_URL_MAX,
  isValidLinkUrl,
  type WizardForm,
} from 'src/utils/encuentro-wizard';

// Espejan los límites del servidor (VARCHAR 80 / 600 / 200 de `encuentros`).
const TITLE_MAX = 80;
const DESCRIPTION_MAX = 600;
const WHAT_TO_BRING_MAX = 200;

defineProps<{
  form: WizardForm;
  editing: boolean;
}>();

const emit = defineEmits<{
  patch: [patch: Partial<WizardForm>];
}>();
</script>

<style lang="scss" scoped>
.enc-step {
  display: flex;
  flex-direction: column;
  gap: 20px;
}
</style>
