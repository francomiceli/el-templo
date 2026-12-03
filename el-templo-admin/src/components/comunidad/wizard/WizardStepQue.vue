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
    <q-toggle
      :model-value="linkOn"
      :label="COPY.fields.linkToggle"
      color="primary"
      @update:model-value="onLinkToggle"
    />
    <p class="enc-step__help">{{ COPY.fields.linkToggleHelp }}</p>
    <template v-if="linkOn">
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
      <div>
        <p class="enc-step__preview-label">{{ COPY.fields.linkPreviewLabel }}</p>
        <!-- Copia del botón de la app (EncuentroPage .enc-link-btn: pd-cta + pd-cta-secondary-light). Dibujo. -->
        <span class="enc-link-preview" aria-hidden="true">
          {{ linkButtonLabel(form) }}
          <q-icon name="open_in_new" size="18px" />
        </span>
      </div>
      <div>
        <p class="enc-step__preview-label">{{ COPY.fields.linkCardPreviewLabel }}</p>
        <!-- Copia del botón oscuro de la tarjeta de la app (EncuentroCard .enc-card__link-btn). Dibujo. -->
        <span class="enc-link-card-preview" aria-hidden="true">
          {{ linkButtonLabel(form) }}
          <q-icon name="open_in_new" size="26px" />
        </span>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ENCUENTROS_ADMIN_COPY as COPY } from 'src/constants/encuentros-copy';
import { ref } from 'vue';
import {
  LINK_LABEL_MAX,
  LINK_URL_MAX,
  hasLinkButton,
  isValidLinkUrl,
  linkButtonLabel,
  type WizardForm,
} from 'src/utils/encuentro-wizard';

// Espejan los límites del servidor (VARCHAR 80 / 600 / 200 de `encuentros`).
const TITLE_MAX = 80;
const DESCRIPTION_MAX = 600;
const WHAT_TO_BRING_MAX = 200;

const props = defineProps<{
  form: WizardForm;
  editing: boolean;
}>();

const emit = defineEmits<{
  patch: [patch: Partial<WizardForm>];
}>();

// UAT 2026-12-02 (H12): el botón con enlace es opcional y explícito. Apagarlo borra lo cargado.
const linkOn = ref(hasLinkButton(props.form));
function onLinkToggle(on: boolean): void {
  linkOn.value = on;
  if (!on) emit('patch', { linkUrl: '', linkLabel: '' });
}
</script>

<style lang="scss" scoped>
@import 'src/css/encuentros';

.enc-step {
  display: flex;
  flex-direction: column;
  gap: 20px;

  &__help {
    margin: -14px 0 0;
    font-size: 12px;
    color: #6b6459;
  }

  &__preview-label {
    margin: 0 0 8px;
    font-size: 12px;
    color: #6b6459;
  }
}

// Botón secundario claro de la app (pd-cta-secondary-light), con los valores copiados: el admin no
// comparte las variables de la app.
.enc-link-preview {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  max-width: 358px;
  min-height: 48px;
  padding: 0 20px;
  border: 1.5px solid #96593a;
  border-radius: 10px;
  background: #fff;
  color: #96593a;
  font-family: 'Geologica', sans-serif;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: 0.3px;
}

// Botón oscuro de la tarjeta (ancho de la tarjeta de la app menos sus 16 de aire a cada lado).
.enc-link-card-preview {
  @include enc-app-link-dark;
  max-width: 326px;
}
</style>
