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
      <q-toggle
        :model-value="form.linkPremium"
        :label="COPY.fields.linkPremiumToggle"
        color="primary"
        @update:model-value="(v) => emit('patch', { linkPremium: v === true })"
      />
      <p class="enc-step__help">{{ COPY.fields.linkPremiumHelp }}</p>
      <q-toggle
        :model-value="effectiveLinkReplacesGoing(form)"
        :label="COPY.fields.linkReplacesToggle"
        :disable="replacesBlock !== null"
        color="primary"
        @update:model-value="(v) => emit('patch', { linkReplacesGoing: v === true })"
      />
      <p class="enc-step__help">{{ COPY.fields.linkReplacesHelp }}</p>
      <p v-if="replacesBlock !== null" class="enc-step__help enc-step__help--note">
        {{
          replacesBlock === 'reservable'
            ? COPY.fields.linkReplacesReservable
            : COPY.fields.linkReplacesNeedsLink
        }}
      </p>
      <div>
        <p class="enc-step__preview-label">{{ COPY.fields.linkPreviewLabel }}</p>
        <!-- Copia del botón de la app (EncuentroLinkButton), claro o destacado según el interruptor. Dibujo. -->
        <span
          class="enc-link-preview"
          :class="form.linkPremium ? 'enc-link-preview--premium' : 'enc-link-preview--light'"
          aria-hidden="true"
        >
          {{ linkButtonLabel(form) }}
          <q-icon name="open_in_new" size="16px" />
        </span>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ENCUENTROS_ADMIN_COPY as COPY } from 'src/constants/encuentros-copy';
import { computed, ref } from 'vue';
import {
  LINK_LABEL_MAX,
  LINK_URL_MAX,
  effectiveLinkReplacesGoing,
  hasLinkButton,
  isValidLinkUrl,
  linkButtonLabel,
  replacesGoingBlock,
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
  if (!on) {
    emit('patch', { linkUrl: '', linkLabel: '', linkPremium: false, linkReplacesGoing: false });
  }
}

// Reemplazar «Voy» solo se puede con enlace y texto cargados (y en un encuentro Asisto): si no, el
// interruptor se ve apagado y deshabilitado, con la nota de lo que falta. El valor del form no se pierde.
const replacesBlock = computed(() => replacesGoingBlock(props.form));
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

  // Lo que falta para poder usar una opción: se lee más que la ayuda de arriba, pegado a ella.
  &__help--note {
    margin-top: -14px;
    color: $enc-ink-2;
    font-weight: 600;
  }

  &__preview-label {
    margin: 0 0 8px;
    font-size: 12px;
    color: #6b6459;
  }
}

// El botón del enlace de la app, en sus dos aspectos (los mixins copian los valores de la app).
.enc-link-preview {
  &--light {
    @include enc-app-link-light;
  }

  &--premium {
    @include enc-app-link-dark;
  }
}
</style>
