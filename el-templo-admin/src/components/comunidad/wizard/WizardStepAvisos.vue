<!-- Fase 219 (plan 16, D-21, D-27): paso 7 del paso a paso, "Avisos y publicar".
     Un interruptor ("Avisar al publicar", prendido por defecto), una tarjeta por aviso con texto editable
     (al publicar, último llamado, recordatorio, cambio, cancelación y "conseguiste lugar": cuándo sale, a
     quién, qué dice y "Cambiar texto"), la lista de avisos automáticos que no se editan (hoy solo los de un
     reservable) y la vista previa de la tarjeta en Mi Templo. En edición no hay interruptor ni tarjeta de
     publicación (ya salió): van el texto de que se avisa a los anotados si cambia la fecha, la hora o el lugar
     y las demás tarjetas. El botón de publicar /
     guardar vive en el pie del contenedor. Recibe el form (solo lectura) y emite parches: nunca muta la prop.
     Los textos automáticos están replicados de la API en `utils/encuentro-notice-copy.ts`.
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

    <template v-if="cards.length > 0">
      <hr class="enc-sep" />

      <div class="enc-block enc-block--wide">
        <span class="enc-body-strong">{{ COPY.avisos.sectionTitle }}</span>
        <p class="enc-caption enc-help">{{ COPY.avisos.sectionHelp }}</p>

        <article
          v-for="card in cards"
          :key="card.key"
          class="enc-aviso"
          :data-test="`aviso-${card.key}`"
        >
          <header class="enc-aviso__head">
            <h3 class="enc-aviso__title">{{ card.label }}</h3>
            <span
              class="enc-caption enc-aviso__tag"
              :class="{ 'enc-aviso__tag--own': card.custom }"
            >
              {{ card.custom ? COPY.avisos.isCustom : COPY.avisos.isAuto }}
            </span>
          </header>

          <dl class="enc-aviso__facts enc-caption">
            <div class="enc-aviso__fact">
              <dt>{{ COPY.avisos.whenLabel }}</dt>
              <dd data-test="aviso-when">{{ card.when }}</dd>
            </div>
            <div class="enc-aviso__fact">
              <dt>{{ COPY.avisos.audienceLabel }}</dt>
              <dd>{{ card.audience }}</dd>
            </div>
          </dl>

          <div
            class="enc-push"
            role="img"
            :aria-label="`${card.previewTitle}. ${card.previewBody}`"
          >
            <span class="enc-push__icon" aria-hidden="true">
              <q-icon name="notifications" size="18px" />
            </span>
            <span class="enc-push__text">
              <span class="enc-caption enc-push__app">{{ COPY.avisos.appName }}</span>
              <strong class="enc-push__title" data-test="aviso-preview-title">
                {{ card.previewTitle }}
              </strong>
              <span class="enc-push__body" data-test="aviso-preview-body">
                {{ card.previewBody }}
              </span>
            </span>
          </div>
          <p class="enc-caption enc-aviso__dest">{{ card.destination }}</p>

          <div v-if="card.custom" class="enc-aviso__edit" data-test="aviso-edit">
            <q-input
              :model-value="form[card.titleField] ?? ''"
              :label="COPY.avisos.titleField"
              :error="titleOver(card)"
              :error-message="COPY.errors.pushTitle(card.label, PUSH_TITLE_MAX)"
              bottom-slots
              dense
              outlined
              @update:model-value="(v) => setText(card.titleField, v)"
            >
              <template #counter>
                <span :class="{ 'enc-over': titleOver(card) }">
                  {{ COPY.avisos.counter(titleLength(card), PUSH_TITLE_MAX) }}
                </span>
              </template>
            </q-input>
            <q-input
              :model-value="form[card.bodyField] ?? ''"
              :label="COPY.avisos.bodyField"
              :error="bodyOver(card)"
              :error-message="COPY.errors.pushBody(card.label, PUSH_BODY_MAX)"
              type="textarea"
              :rows="3"
              bottom-slots
              dense
              outlined
              @update:model-value="(v) => setText(card.bodyField, v)"
            >
              <template #counter>
                <span :class="{ 'enc-over': bodyOver(card) }">
                  {{ COPY.avisos.counter(bodyLength(card), PUSH_BODY_MAX) }}
                </span>
              </template>
            </q-input>
            <q-btn
              flat
              no-caps
              color="primary"
              class="enc-touch"
              :label="COPY.avisos.useAuto"
              data-test="aviso-use-auto"
              @click="useAuto(card)"
            />
          </div>
          <q-btn
            v-else
            outline
            no-caps
            color="primary"
            icon="edit"
            class="enc-touch"
            :label="COPY.avisos.changeText"
            data-test="aviso-change"
            @click="changeText(card)"
          />

          <p v-if="card.autoNote && !card.custom" class="enc-caption enc-aviso__note">
            {{ card.autoNote }}
          </p>
          <p v-for="note in card.notes" :key="note" class="enc-caption enc-aviso__note">
            {{ note }}
          </p>
        </article>
      </div>
    </template>

    <template v-if="fixedNotices.length > 0">
      <hr class="enc-sep" />

      <div class="enc-block">
        <span class="enc-body-strong">{{ COPY.avisos.fixedTitle }}</span>
        <ul class="enc-notices">
          <li v-for="notice in fixedNotices" :key="notice.key" class="enc-caption enc-notice">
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
    </template>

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
import { avisoCards, type AvisoCard } from 'src/utils/encuentro-notice-copy';
import {
  PUSH_BODY_MAX,
  PUSH_TITLE_MAX,
  autoNotices,
  pushLength,
  type AutoNotice,
  type PreviewInputs,
  type PushTextField,
  type WizardForm,
} from 'src/utils/encuentro-wizard';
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
  /**
   * Lugar y hora de inicio como los leerá el alumno (en un reservable salen del horario elegido) y, al
   * editar, el formulario como se abrió (para decir qué cambió en el aviso de cambio).
   */
  noticeContext: { placeLabel: string; startTime: string; initial?: WizardForm | null };
}>();

const emit = defineEmits<{
  patch: [patch: Partial<WizardForm>];
}>();

const cards = computed(() =>
  avisoCards(props.form, {
    editing: props.editing,
    countryName: props.countryName,
    placeLabel: props.noticeContext.placeLabel,
    startTime: props.noticeContext.startTime,
    initial: props.noticeContext.initial ?? null,
  })
);

/**
 * Los avisos que no se editan: los que no tienen tarjeta arriba. En un "Asisto" todos tienen la suya
 * (publicación, último llamado, recordatorio, cambio, cancelación y "conseguiste lugar"), así que solo queda
 * la lista de un reservable: el cambio de fecha, hora o lugar y lo que maneja Reservas.
 */
const fixedNotices = computed<AutoNotice[]>(() =>
  props.form.mode === 'reservable'
    ? autoNotices(props.form, props.countryName).filter(
        (notice) =>
          notice.key === 'change' || notice.key === 'reminder' || notice.key === 'lastCall'
      )
    : []
);

function titleLength(card: AvisoCard): number {
  return pushLength(props.form[card.titleField] ?? '');
}
function bodyLength(card: AvisoCard): number {
  return pushLength(props.form[card.bodyField] ?? '');
}
function titleOver(card: AvisoCard): boolean {
  return titleLength(card) > PUSH_TITLE_MAX;
}
function bodyOver(card: AvisoCard): boolean {
  return bodyLength(card) > PUSH_BODY_MAX;
}

/** Abre los dos campos precargados con el texto que hoy saldría (aunque pase del máximo: el error avisa). */
function changeText(card: AvisoCard): void {
  const patch: Partial<Record<PushTextField, string | null>> = {};
  patch[card.titleField] = card.autoTitle;
  patch[card.bodyField] = card.autoBody;
  emit('patch', patch);
}

/** Vuelve al texto automático: los dos campos en null. */
function useAuto(card: AvisoCard): void {
  const patch: Partial<Record<PushTextField, string | null>> = {};
  patch[card.titleField] = null;
  patch[card.bodyField] = null;
  emit('patch', patch);
}

function setText(field: PushTextField, value: string | number | null): void {
  const patch: Partial<Record<PushTextField, string | null>> = {};
  patch[field] = String(value ?? '');
  emit('patch', patch);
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

.enc-block--wide {
  align-items: stretch;
  width: 100%;
}

.enc-touch {
  @include enc-touch;
}

.enc-over {
  color: $enc-negative;
  font-weight: 700;
}

// Tarjeta de un aviso
.enc-aviso {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
  padding: 16px;
  background: $enc-soft;
  border: 1px solid $enc-line;
  border-radius: 12px;

  &__head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
  }

  &__title {
    @include enc-heading;
    margin: 0;
    color: $enc-ink;
  }

  &__tag {
    color: $enc-muted;

    &--own {
      color: $enc-terracotta;
      font-weight: 700;
    }
  }

  &__facts {
    display: flex;
    flex-direction: column;
    gap: 4px;
    width: 100%;
    margin: 0;
    color: $enc-ink-2;
  }

  &__fact {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 8px;

    dt {
      font-weight: 700;
      color: $enc-ink;
    }

    dd {
      margin: 0;
    }
  }

  &__dest,
  &__note {
    margin: 0;
    color: $enc-muted;
  }

  &__edit {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
    width: 100%;
    max-width: 560px;
  }
}

// Vista previa estilo notificación del celular
.enc-push {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  box-sizing: border-box;
  width: 100%;
  max-width: 420px;
  padding: 12px;
  background: #fff;
  border: 1px solid $enc-line;
  border-radius: 14px;
  box-shadow: 0 2px 8px rgba($enc-ink, 0.08);

  &__icon {
    display: inline-flex;
    flex: 0 0 32px;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    color: #fff;
    background: $enc-terracotta;
    border-radius: 8px;
  }

  &__text {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  &__app {
    color: $enc-muted;
  }

  &__title {
    @include enc-body-strong;
    color: $enc-ink;
  }

  &__body {
    @include enc-caption;
    color: $enc-ink-2;
  }
}
</style>
