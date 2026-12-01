<!-- Fase 219 (plan 16, D-21, D-27): paso 7 del paso a paso, "Avisos y publicar".
     Un solo interruptor ("Avisar al publicar", prendido por defecto), la lista de avisos que salen solos y
     la vista previa de la tarjeta en Mi Templo. En edición no hay interruptor: va el texto de que se avisa
     a los anotados si cambia la fecha, la hora o el lugar. El botón de publicar / guardar vive en el pie
     del contenedor. Recibe el form (solo lectura) y emite parches: nunca muta la prop.
     Textos: ENCUENTROS_ADMIN_COPY (D-25). -->
<template>
  <div class="enc-step">
    <div class="enc-block">
      <template v-if="!editing">
        <q-toggle
          :model-value="form.notifyOnPublish"
          :label="COPY.publish.notifyOnPublish"
          color="primary"
          @update:model-value="(v) => emit('patch', { notifyOnPublish: v })"
        />
        <p class="enc-caption enc-help">{{ COPY.publish.notifyOnPublishHelp(countryName) }}</p>
      </template>
      <p v-else class="enc-caption enc-help">{{ COPY.editNoticeHelp(goingCount) }}</p>
    </div>

    <hr class="enc-sep" />

    <div class="enc-block">
      <span class="enc-body-strong">{{ COPY.publish.autoTitle }}</span>
      <ul class="enc-notices">
        <li v-for="notice in notices" :key="notice.key" class="enc-caption enc-notice">
          <q-icon
            :name="notice.on ? 'check_circle' : 'remove_circle_outline'"
            size="16px"
            :class="notice.on ? 'enc-notice__on' : 'enc-notice__off'"
            aria-hidden="true"
          />
          <span>{{ notice.text }}</span>
        </li>
      </ul>
    </div>

    <hr class="enc-sep" />

    <div class="enc-block">
      <span class="enc-body-strong">{{ COPY.publish.previewTitle }}</span>
      <EncuentroCardPreview v-bind="preview" variant="card" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { ENCUENTROS_ADMIN_COPY as COPY } from 'src/constants/encuentros-copy';
import { autoNotices, type PreviewInputs, type WizardForm } from 'src/utils/encuentro-wizard';
import EncuentroCardPreview from '../EncuentroCardPreview.vue';

const props = defineProps<{
  form: WizardForm;
  editing: boolean;
  /** Anotados de la fecha que se edita (para el texto de avisos en edición). */
  goingCount: number;
  /** Lo que la vista previa necesita del form (lo arma el contenedor con `previewInputs`). */
  preview: PreviewInputs;
  /** País del encuentro ya escrito ("Argentina"), o null mientras no se sabe (fase 221, D-22). */
  countryName: string | null;
}>();

const emit = defineEmits<{
  patch: [patch: Partial<WizardForm>];
}>();

const notices = computed(() => autoNotices(props.form, props.countryName));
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
  margin: 0;
  color: $enc-ink-2;
}

.enc-sep {
  width: 100%;
  margin: 0;
  border: 0;
  border-top: 1px solid $enc-line;
}

.enc-notices {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.enc-notice {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  color: $enc-ink-2;

  &__on {
    flex-shrink: 0;
    margin-top: 2px;
    color: $enc-positive;
  }

  &__off {
    flex-shrink: 0;
    margin-top: 2px;
    color: #a89f92;
  }
}
</style>
