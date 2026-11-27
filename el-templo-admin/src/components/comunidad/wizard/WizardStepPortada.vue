<!-- Fase 219 (plan 16, D-23): paso 6 del paso a paso, "Portada".
     Un dibujo de la casa (Luces por defecto: el paso nunca queda vacío) o una foto subida a R2 con URL
     prefirmada (hasta 5 MB, png/jpeg/webp). A la derecha (o debajo en ventanas angostas) la vista previa
     de la portada de la página y de la tarjeta de Mi Templo.
     Recibe el form (solo lectura) y emite parches: nunca muta la prop. Sin HTML crudo: los dibujos y la
     foto van en `<img src>` (T-219-56). Textos: ENCUENTROS_ADMIN_COPY (D-25). -->
<template>
  <div class="enc-cover">
    <div class="enc-step">
      <div class="enc-tiles" role="group" :aria-label="COPY.wizard.steps[5]?.label">
        <button
          type="button"
          class="enc-tile"
          :class="{ 'enc-tile--on': form.coverKind === 'dibujo' }"
          :aria-pressed="form.coverKind === 'dibujo'"
          @click="pickDrawing"
        >
          <q-icon
            :name="COPY.cover.drawingIcon"
            size="26px"
            class="enc-tile__icon"
            aria-hidden="true"
          />
          <span class="enc-body-strong">{{ COPY.cover.drawingTitle }}</span>
        </button>
        <button
          type="button"
          class="enc-tile"
          :class="{ 'enc-tile--on': form.coverKind === 'foto' }"
          :aria-pressed="form.coverKind === 'foto'"
          @click="emit('patch', { coverKind: 'foto' })"
        >
          <q-icon
            :name="COPY.cover.photoIcon"
            size="26px"
            class="enc-tile__icon"
            aria-hidden="true"
          />
          <span class="enc-body-strong">{{ COPY.cover.photoTitle }}</span>
        </button>
      </div>

      <!-- Dibujos -->
      <div
        v-if="form.coverKind === 'dibujo'"
        class="enc-drawings"
        role="group"
        :aria-label="COPY.cover.drawingTitle"
      >
        <button
          v-for="drawing in drawings"
          :key="drawing.key"
          type="button"
          class="enc-drawing"
          :class="{ 'enc-drawing--on': drawing.key === currentKey }"
          :aria-pressed="drawing.key === currentKey"
          @click="emit('patch', { coverKey: drawing.key, coverUrl: null })"
        >
          <img class="enc-drawing__img" :src="drawing.src" alt="" />
          <span class="enc-caption enc-drawing__label">{{ drawing.label }}</span>
        </button>
      </div>

      <!-- Foto -->
      <div v-else class="enc-photo">
        <img v-if="form.coverUrl" class="enc-photo__img" :src="form.coverUrl" alt="" />
        <div class="enc-photo__actions">
          <q-btn
            outline
            no-caps
            color="primary"
            icon="upload"
            class="enc-touch"
            :label="form.coverUrl ? COPY.cover.change : COPY.cover.upload"
            :loading="uploading"
            @click="fileInputRef?.click()"
          />
          <q-btn
            v-if="form.coverUrl"
            flat
            no-caps
            color="negative"
            class="enc-touch"
            :label="COPY.cover.remove"
            :disable="uploading"
            @click="removePhoto"
          />
          <input
            ref="fileInputRef"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            style="display: none"
            @change="onFileSelected"
          />
        </div>
      </div>

      <p class="enc-caption enc-help">{{ COPY.cover.help }}</p>
    </div>

    <!-- Vista previa -->
    <div class="enc-previews">
      <div>
        <p class="enc-caption-strong enc-preview-label">{{ COPY.cover.pageLabel }}</p>
        <EncuentroCardPreview v-bind="preview" variant="cover" />
      </div>
      <div>
        <p class="enc-caption-strong enc-preview-label">{{ COPY.cover.cardLabel }}</p>
        <EncuentroCardPreview v-bind="preview" variant="card" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import axios from 'axios';
import { useQuasar } from 'quasar';
import { ENCUENTROS_ADMIN_COPY as COPY } from 'src/constants/encuentros-copy';
import { useEncuentrosApi } from 'src/composables/useEncuentrosApi';
import { useImageUpload } from 'src/composables/useImageUpload';
import { createLogger } from 'src/utils/logger';
import type { PreviewInputs, WizardForm } from 'src/utils/encuentro-wizard';
import EncuentroCardPreview from '../EncuentroCardPreview.vue';
import {
  DEFAULT_COVER_KEY,
  ENCUENTRO_COVER_KEYS,
  ENCUENTRO_COVERS,
  type EncuentroCoverKey,
} from '../encuentro-covers';

const log = createLogger('WizardStepPortada');
const $q = useQuasar();
const { coverUploadEndpoint } = useEncuentrosApi();
const { uploading, uploadImage } = useImageUpload();

const props = defineProps<{
  form: WizardForm;
  editing: boolean;
  /** Lo que la vista previa necesita del form (lo arma el contenedor con `previewInputs`). */
  preview: PreviewInputs;
}>();

const emit = defineEmits<{
  patch: [patch: Partial<WizardForm>];
}>();

/** Tipos y tope de la foto (T-219-55): el servidor firma la subida, el cliente corta lo evidente. */
const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024;

const fileInputRef = ref<HTMLInputElement | null>(null);

// ── Dibujos ──

const drawings = ENCUENTRO_COVER_KEYS.map((key) => ({
  key,
  label: ENCUENTRO_COVERS[key].label,
  src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(ENCUENTRO_COVERS[key].svg)}`,
}));

function isCoverKey(key: string | null): key is EncuentroCoverKey {
  return key !== null && (ENCUENTRO_COVER_KEYS as readonly string[]).includes(key);
}

/** El dibujo elegido; sin uno válido (por ejemplo al volver de una foto) cuenta "Luces". */
const currentKey = computed<EncuentroCoverKey>(() =>
  isCoverKey(props.form.coverKey) ? props.form.coverKey : DEFAULT_COVER_KEY
);

/** Se conserva la foto ya subida por si se vuelve a elegir "Una foto". */
function pickDrawing(): void {
  emit('patch', { coverKind: 'dibujo', coverKey: currentKey.value });
}

// ── Foto ──

function removePhoto(): void {
  emit('patch', { coverKind: 'dibujo', coverKey: DEFAULT_COVER_KEY, coverUrl: null });
}

function uploadErrorMessage(err: unknown): string {
  // Sin R2 configurado el API responde 503: el resto del paso a paso sigue funcionando.
  return axios.isAxiosError(err) && err.response?.status === 503
    ? COPY.cover.uploadUnavailable
    : COPY.cover.uploadError;
}

async function onFileSelected(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  // `accept` solo orienta al selector: el tipo y el tope se vuelven a revisar acá (T-219-55).
  if (!ACCEPTED_TYPES.includes(file.type)) {
    $q.notify({ type: 'negative', message: COPY.cover.badType });
    return;
  }
  if (file.size > MAX_BYTES) {
    $q.notify({ type: 'negative', message: COPY.cover.tooBig });
    return;
  }
  try {
    const url = await uploadImage(file, coverUploadEndpoint);
    emit('patch', { coverKind: 'foto', coverUrl: url, coverKey: null });
  } catch (err: unknown) {
    log.error('No se pudo subir la portada', {
      error: err instanceof Error ? err.message : String(err),
    });
    $q.notify({ type: 'negative', message: uploadErrorMessage(err) });
  }
}
</script>

<style lang="scss" scoped>
@import 'src/css/encuentros';

.enc-caption {
  @include enc-caption;
}
.enc-caption-strong {
  @include enc-caption-strong;
}
.enc-body-strong {
  @include enc-body-strong;
  display: block;
}

.enc-cover {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 32px;
}

.enc-step {
  display: flex;
  flex: 1 1 360px;
  flex-direction: column;
  gap: 20px;
  min-width: 0;
}

.enc-tiles {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.enc-tile {
  @include enc-tile;
  flex: 1 1 200px;
  width: auto;
  align-items: center;

  &__icon {
    flex-shrink: 0;
    color: $enc-terracotta;
  }
}

.enc-drawings {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.enc-drawing {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 0;
  text-align: left;
  cursor: pointer;
  color: $enc-ink;
  background: transparent;
  border: 0;

  &__img {
    display: block;
    width: 160px;
    height: 88px;
    object-fit: cover;
    border: 1.5px solid $enc-line;
    border-radius: 8px;
  }

  &__label {
    color: $enc-ink-2;
  }

  &:focus-visible {
    outline: 2px solid $enc-terracotta;
    outline-offset: 2px;
  }

  &--on &__img {
    border-color: $enc-terracotta;
    box-shadow: 0 0 0 1.5px $enc-terracotta;
  }
}

.enc-photo {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px;

  &__img {
    width: 160px;
    height: 88px;
    object-fit: cover;
    border: 1.5px solid $enc-line;
    border-radius: 8px;
  }

  &__actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
}

.enc-help {
  margin: 0;
  color: $enc-ink-2;
}

.enc-touch {
  @include enc-touch;
}

.enc-previews {
  display: flex;
  flex: 0 0 358px;
  flex-direction: column;
  gap: 20px;
  max-width: 100%;
}

.enc-preview-label {
  margin: 0 0 6px;
  color: $enc-ink-2;
}
</style>
