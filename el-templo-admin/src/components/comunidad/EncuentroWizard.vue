<!-- Fase 219 (plan 15, D-24): paso a paso para crear (y editar una fecha de) un encuentro. Sketch 040 B.
     No es un diálogo: reemplaza al calendario dentro de la pestaña (UI-SPEC decisión 4). Riel de 7 pasos,
     frase que se va armando, pregunta + ayuda, contenido del paso y pie con Salir / Atrás / Siguiente.

     Este plan dibuja los pasos 1 a 3 (Qué, Cómo se anotan, Cuándo). El plan 16 suma los pasos 4 a 7, el
     botón de publicar / guardar y los eventos `published` y `saved`.

     Fase 221 (D-22): ya no hay sedes convocadas. El país del encuentro sale del lugar (o de la pregunta
     "¿En qué país?" del paso 5) y se limpia si el lugar pasa a una sede o a un reservable.

     Contrato con los pasos (también para el plan 16): cada paso recibe `form` (solo lectura) y `editing`,
     y emite `patch`; NUNCA muta la prop (regla `vue/no-mutating-props`). Acá se aplica el parche con
     `Object.assign(form, patch)` y se marca `dirty`.

     Borradores (hotfix de textos de avisos): en el alta, "Guardar borrador" en el pie guarda el formulario en
     el servidor (primera vez POST, después PUT al mismo id) sin pedir ningún dato. Un borrador abierto llega por
     `initialForm` + `draftId` y arranca en el paso 1; al publicar desde él el alta manda `draftId` y el
     servidor lo borra en la misma transacción.

     "Siguiente" no bloquea: si el paso tiene errores, queda marcado con "!" y deja avanzar. Los errores del
     paso se recalculan en vivo, así que el "!" se apaga solo cuando se completa. Textos: D-25. -->
<template>
  <div class="enc-wizard">
    <!-- Riel -->
    <nav class="enc-rail" :aria-label="COPY.wizard.kicker">
      <button
        v-for="(info, i) in WIZARD_STEPS"
        :key="info.number"
        type="button"
        class="enc-rail__step"
        :class="{ 'enc-rail__step--current': step === i }"
        :disabled="!visited.has(i)"
        :aria-current="step === i ? 'step' : undefined"
        @click="goToStep(i)"
      >
        <span
          class="enc-rail__dot"
          :class="`enc-rail__dot--${dotState(i)}`"
          role="img"
          :aria-label="dotAria(i, info.number)"
        >
          <template v-if="dotState(i) === 'done'">✓</template>
          <template v-else-if="dotState(i) === 'error'">!</template>
          <template v-else>{{ info.number }}</template>
        </span>
        <span class="enc-rail__text">
          <span class="enc-rail__name" :class="{ 'enc-rail__name--current': step === i }">
            {{ info.label }}
          </span>
          <span v-if="stepSummary(i)" class="enc-caption enc-rail__sum">{{ stepSummary(i) }}</span>
        </span>
      </button>
    </nav>

    <div class="enc-main">
      <!-- Frase -->
      <div class="enc-phrase">
        <p class="enc-phrase__label">
          {{ mode === 'edit' ? COPY.wizard.editKicker : COPY.wizard.kicker }}
        </p>
        <p class="enc-phrase__text">
          <template v-for="(part, i) in phraseParts" :key="i">
            <button
              v-if="part.step !== null"
              type="button"
              class="enc-phrase__part"
              :class="{ 'enc-phrase__part--missing': part.missing }"
              @click="goToStep((part.step ?? 1) - 1)"
            >
              {{ part.text }}
            </button>
            <template v-else>{{ part.text }}</template>
          </template>
        </p>
      </div>

      <!-- Pregunta y contenido -->
      <div class="enc-content">
        <h2 class="enc-display enc-question">{{ currentInfo.question }}</h2>
        <p v-if="stepHelp" class="enc-body enc-help">{{ stepHelp }}</p>

        <div class="enc-step-area">
          <WizardStepQue v-if="step === 0" :form="form" :editing="isEdit" @patch="applyPatch" />
          <WizardStepComo
            v-else-if="step === 1"
            :form="form"
            :editing="isEdit"
            :schedules="schedules"
            :initial-weekday="initialWeekday"
            :going-count="goingCount"
            @patch="applyPatch"
          />
          <WizardStepCuando
            v-else-if="step === 2"
            :form="form"
            :editing="isEdit"
            :today="today"
            :schedule-day-of-week="form.scheduleDayOfWeek"
            @patch="applyPatch"
          />
          <WizardStepDonde
            v-else-if="step === 3"
            :form="form"
            :editing="isEdit"
            :branches="branches"
            @patch="applyPatch"
          />
          <WizardStepQuienes
            v-else-if="step === 4"
            :form="form"
            :editing="isEdit"
            :branches="branches"
            :schedules="schedules"
            @patch="applyPatch"
          />
          <WizardStepPortada
            v-else-if="step === 5"
            :form="form"
            :editing="isEdit"
            :preview="preview"
            @patch="applyPatch"
          />
          <WizardStepAvisos
            v-else-if="step === 6"
            :form="form"
            :editing="isEdit"
            :going-count="goingCount"
            :preview="preview"
            :country-name="countryName"
            :notice-context="noticeContext"
            @patch="applyPatch"
          />

          <div v-if="isLastStep && missing.length > 0" class="enc-missing" role="status">
            <p class="enc-caption-strong enc-missing__title">{{ COPY.publish.missingTitle }}</p>
            <ul class="enc-caption enc-missing__list">
              <li v-for="message in missing" :key="message">{{ message }}</li>
            </ul>
          </div>

          <ul v-if="visibleErrors.length > 0" class="enc-caption enc-errors">
            <li v-for="message in visibleErrors" :key="message">{{ message }}</li>
          </ul>
        </div>
      </div>

      <!-- Pie -->
      <div class="enc-foot">
        <q-btn flat no-caps class="enc-touch" :label="COPY.nav.exit" @click="onExit" />
        <q-btn
          v-if="showSaveDraft"
          flat
          no-caps
          color="primary"
          icon="save"
          class="enc-touch"
          :label="COPY.nav.saveDraft"
          :loading="savingDraft"
          :disable="submitting || savingDraft"
          data-test="encuentro-save-draft"
          @click="onSaveDraft"
        />
        <q-space />
        <q-btn
          v-if="step > 0"
          flat
          no-caps
          class="enc-touch"
          :label="COPY.nav.back"
          @click="goToStep(step - 1)"
        />
        <q-btn
          v-if="step < WIZARD_STEPS.length - 1"
          color="primary"
          unelevated
          no-caps
          class="enc-touch"
          :label="COPY.nav.next"
          @click="onNext"
        />
        <q-btn
          v-else
          color="primary"
          unelevated
          no-caps
          class="enc-touch"
          :label="isEdit ? COPY.publish.saveButton : COPY.publish.publishButton"
          :loading="submitting"
          :disable="missing.length > 0 || submitting"
          @click="onSubmit"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useQuasar } from 'quasar';
import { ENCUENTROS_ADMIN_COPY as COPY } from 'src/constants/encuentros-copy';
import { useEncuentrosApi } from 'src/composables/useEncuentrosApi';
import type { AdminEncuentroDetail, ReservableSchedule } from 'src/types/encuentros';
import type { BranchOption } from 'src/types/member';
import axios from 'axios';
import { createLogger } from 'src/utils/logger';
import {
  WIZARD_STEPS,
  countryLabel,
  emptyWizardForm,
  effectiveStartTime,
  encuentroCountryOf,
  formFromDetail,
  isoWeekday,
  missingForPublish,
  placeLabelOf,
  previewInputs,
  scheduleDayOfQdateDay,
  scheduleWeekdayName,
  shortDateEs,
  stepErrors,
  summaryPhrase,
  toCreateBody,
  toDraftForm,
  toUpdateBody,
  weekdayPlural,
  withCountryReset,
  type WizardContext,
  type WizardForm,
} from 'src/utils/encuentro-wizard';
import { withoutAutoTexts } from 'src/utils/encuentro-notice-copy';
import WizardStepAvisos from './wizard/WizardStepAvisos.vue';
import WizardStepComo from './wizard/WizardStepComo.vue';
import WizardStepCuando from './wizard/WizardStepCuando.vue';
import WizardStepDonde from './wizard/WizardStepDonde.vue';
import WizardStepPortada from './wizard/WizardStepPortada.vue';
import WizardStepQue from './wizard/WizardStepQue.vue';
import WizardStepQuienes from './wizard/WizardStepQuienes.vue';

const log = createLogger('EncuentroWizard');
const $q = useQuasar();
const { listSchedules, create, update, createDraft, updateDraft } = useEncuentrosApi();

const props = withDefaults(
  defineProps<{
    mode: 'create' | 'edit';
    /** Fecha (YYYY-MM-DD) que viene tildada si se abrió desde un día del calendario. */
    initialDate?: string | null;
    /** El encuentro que se edita (solo en `edit`). */
    detail?: AdminEncuentroDetail | null;
    /** Anotados de la fecha que se edita: el cupo no puede bajar de ahí. */
    goingCount?: number;
    branches: BranchOption[];
    /** Hoy, YYYY-MM-DD, el día local de la sede. */
    today: string;
    /** Borrador abierto (solo en el alta): el formulario ya armado con `formFromDraft`. */
    initialForm?: WizardForm | null;
    /** Id del borrador abierto; los siguientes "Guardar borrador" lo pisan y publicar lo borra. */
    draftId?: number | null;
    /** Quien puede crear encuentros (owner y admin) ve "Guardar borrador"; admin_sede no. */
    canSaveDraft?: boolean;
  }>(),
  {
    initialDate: null,
    detail: null,
    goingCount: 0,
    initialForm: null,
    draftId: null,
    canSaveDraft: false,
  }
);

const emit = defineEmits<{
  exit: [];
  /** Se publicó el alta: el calendario salta al mes de la primera fecha. */
  published: [result: { firstDate: string; count: number }];
  /** Se guardó la edición de una fecha: trae el detalle ya actualizado. */
  saved: [detail: AdminEncuentroDetail];
}>();

const isEdit = computed(() => props.mode === 'edit' && props.detail !== null);

// ── Estado ──

const form = reactive<WizardForm>(
  props.mode === 'edit' && props.detail
    ? formFromDetail(props.detail)
    : props.initialForm
      ? { ...props.initialForm, dates: [...props.initialForm.dates] }
      : emptyWizardForm(props.initialDate ?? undefined)
);
const step = ref(0);
/** Un borrador abierto ya tiene datos cargados: se puede saltar a cualquier paso, pero arranca en el 1. */
const fromDraft = props.mode === 'create' && props.initialForm !== null;
/** Pasos a los que se puede saltar. En edición (y con un borrador), todos (UI-SPEC "Editar esta fecha"). */
const visited = ref(
  new Set<number>(isEdit.value || fromDraft ? WIZARD_STEPS.map((_, i) => i) : [0])
);
/** Pasos que ya se dejaron atrás: desde ahí muestran su estado (hecho o con "!"). */
const left = ref(new Set<number>(isEdit.value ? WIZARD_STEPS.map((_, i) => i) : []));
const dirty = ref(false);
const submitting = ref(false);
const savingDraft = ref(false);
/** Borrador en el que se está trabajando: viene con `draftId` o nace con el primer "Guardar borrador". */
const currentDraftId = ref<number | null>(props.draftId);
/** "Guardar borrador" solo existe en el alta y solo para quien puede crear encuentros. */
const showSaveDraft = computed(() => props.canSaveDraft && !isEdit.value);
const schedules = ref<ReservableSchedule[]>([]);

const ctx = computed<WizardContext>(() => ({
  editing: isEdit.value,
  goingCount: props.goingCount,
  branches: props.branches,
  schedules: schedules.value,
}));

/** País del encuentro ya escrito ("Argentina"), o null mientras no se puede saber (fase 221, D-22). */
const countryName = computed(() => {
  const code = encuentroCountryOf(form, ctx.value);
  return code === null ? null : countryLabel(code);
});

/**
 * Lugar y hora como los leerá el alumno en los avisos (en un reservable salen del horario elegido) y, al
 * editar, el formulario como se abrió: el aviso de cambio dice qué cambió respecto de él.
 */
const noticeContext = computed(() => ({
  placeLabel: placeLabelOf(form, ctx.value),
  startTime: effectiveStartTime(form, ctx.value),
  initial: isEdit.value && props.detail ? formFromDetail(props.detail) : null,
}));

/** Lo que las vistas previas (pasos 6 y 7) necesitan del formulario. */
const preview = computed(() => previewInputs(form, ctx.value));

/** Día del horario elegido (1 a 6): lo pone el paso 2 al elegir, o `formFromDetail` en edición. */
const scheduleDayOfWeek = computed(() => form.scheduleDayOfWeek);

/** Día de la semana (1 a 6) de la fecha con la que se abrió el paso a paso; null si no vino o es domingo. */
const initialWeekday = computed(() => {
  if (!props.initialDate) return null;
  const wd = isoWeekday(props.initialDate);
  return wd === null ? null : scheduleDayOfQdateDay(wd);
});

function applyPatch(patch: Partial<WizardForm>): void {
  // Al pasar de "En otro lugar" a una sede (o a un reservable) el país elegido se limpia: así nunca viaja
  // un país que contradiga al lugar (T-221-52).
  Object.assign(form, withCountryReset(form, patch));
  dirty.value = true;
}

// Los horarios de Reservas se cargan en el alta y al editar un reservable (para mostrar el horario y
// nombrar la sede en la frase).
onMounted(async () => {
  if (!(props.mode === 'create' || props.detail?.mode === 'reservable')) return;
  try {
    schedules.value = await listSchedules();
  } catch (err: unknown) {
    log.error('No se pudieron cargar los horarios', {
      error: err instanceof Error ? err.message : String(err),
    });
    $q.notify({ type: 'negative', message: COPY.signup.schedulesLoadError });
  }
});

// ── Navegación ──

function goToStep(target: number): void {
  if (target < 0 || target >= WIZARD_STEPS.length) return;
  left.value.add(step.value);
  visited.value.add(target);
  step.value = target;
}

/** No bloquea: si faltan datos el paso queda marcado con "!" (se ve porque pasa a `left`). */
function onNext(): void {
  goToStep(step.value + 1);
}

function onExit(): void {
  if (!dirty.value) {
    emit('exit');
    return;
  }
  $q.dialog({
    title: COPY.confirm.leaveTitle,
    message: COPY.confirm.leaveMessage,
    persistent: true,
    ok: { label: COPY.confirm.leaveOk, flat: true, color: 'primary', noCaps: true },
    cancel: { label: COPY.confirm.leaveBack, flat: true, noCaps: true },
  }).onOk(() => emit('exit'));
}

// ── Publicar y guardar ──

const isLastStep = computed(() => step.value === WIZARD_STEPS.length - 1);

/** Lo que falta para publicar (pasos 1 a 6): mientras haya algo, el botón final queda apagado. */
const missing = computed(() => missingForPublish(form, ctx.value));

/** El mensaje en español del servidor (`response.data.message`), si vino. */
function serverMessage(err: unknown): string | null {
  if (!axios.isAxiosError(err)) return null;
  const message: unknown = err.response?.data?.message;
  return typeof message === 'string' && message.trim() ? message : null;
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

async function publish(): Promise<void> {
  const body = toCreateBody(withoutAutoTexts(form, noticeContext.value), ctx.value);
  if (currentDraftId.value !== null) body.draftId = currentDraftId.value;
  const result = await create(body);
  $q.notify({ type: 'positive', message: COPY.publishedMessage(result.encuentroIds.length) });
  dirty.value = false;
  emit('published', {
    firstDate: body.dates[0] ?? '',
    count: result.encuentroIds.length,
  });
}

async function saveChanges(detail: AdminEncuentroDetail): Promise<void> {
  // Solo lo que cambió respecto de lo que se abrió; sin cambios no se llama al servidor (daría 400).
  const body = toUpdateBody(formFromDetail(detail), withoutAutoTexts(form, noticeContext.value));
  if (Object.keys(body).length === 0) {
    emit('exit');
    return;
  }
  const updated = await update(detail.id, body);
  $q.notify({ type: 'positive', message: COPY.saved });
  dirty.value = false;
  emit('saved', updated);
}

async function onSubmit(): Promise<void> {
  if (submitting.value || missing.value.length > 0) return;
  const detail = isEdit.value ? props.detail : null;
  submitting.value = true;
  try {
    if (detail) await saveChanges(detail);
    else await publish();
  } catch (err: unknown) {
    // El paso a paso queda abierto con todo cargado. `useEncuentrosApi` ya registró el error.
    log.warn('No se pudo enviar el encuentro', { error: errorText(err) });
    const detailText = serverMessage(err);
    $q.notify({
      type: 'negative',
      message: detail
        ? detailText
          ? COPY.saveErrorDetail(detailText)
          : COPY.saveError
        : COPY.publishError(detailText ?? 'probá de nuevo'),
    });
  } finally {
    submitting.value = false;
  }
}

// ── Borrador ──

/** Guarda el formulario como está, sin pedir ningún dato. Primera vez POST, después PUT al mismo borrador. */
async function onSaveDraft(): Promise<void> {
  if (savingDraft.value || submitting.value) return;
  savingDraft.value = true;
  try {
    const saved = toDraftForm(form);
    const id = currentDraftId.value;
    if (id === null) {
      currentDraftId.value = await createDraft(saved);
    } else {
      try {
        await updateDraft(id, saved);
      } catch (err: unknown) {
        // Otro admin lo borró (o ya se publicó): se guarda como borrador nuevo para no perder lo cargado.
        if (!(axios.isAxiosError(err) && err.response?.status === 404)) throw err;
        currentDraftId.value = await createDraft(saved);
      }
    }
    dirty.value = false;
    $q.notify({ type: 'positive', message: COPY.drafts.saved });
  } catch (err: unknown) {
    log.warn('No se pudo guardar el borrador', { error: errorText(err) });
    $q.notify({ type: 'negative', message: COPY.drafts.saveError });
  } finally {
    savingDraft.value = false;
  }
}

// ── Riel ──

const currentInfo = computed(() => WIZARD_STEPS[step.value] ?? WIZARD_STEPS[0]!);

type DotState = 'current' | 'done' | 'error' | 'todo';

function dotState(i: number): DotState {
  if (step.value === i) return 'current';
  if (!left.value.has(i)) return 'todo';
  return stepErrors(form, i + 1, ctx.value).length > 0 ? 'error' : 'done';
}

function dotAria(i: number, number: number): string {
  const state = dotState(i);
  if (state === 'done') return COPY.wizard.stepDoneAria;
  if (state === 'error') return COPY.wizard.stepWarnAria;
  return String(number);
}

/** Resumen corto de cada paso (Caption debajo del nombre). */
function stepSummary(i: number): string {
  switch (i) {
    case 0:
      return form.title.trim();
    case 1:
      if (form.mode === 'reservable') return COPY.signup.reservableTitle;
      return form.hasCapacity && form.capacity
        ? COPY.capacityLine(form.capacity)
        : COPY.summary.noCapacity;
    case 2: {
      const dates = [...new Set(form.dates)].sort();
      const first = dates[0];
      if (first === undefined) return '';
      return dates.length === 1 ? shortDateEs(first) : COPY.datesCountLabel(dates.length);
    }
    case 3: {
      if (form.mode === 'reservable') return '';
      if (form.placeKind === 'otro') return form.placeName.trim();
      return props.branches.find((b) => b.id === form.placeBranchId)?.name ?? '';
    }
    case 4:
      return countryName.value ?? '';
    case 5:
      return form.coverKind === 'foto' ? COPY.cover.photoTitle : COPY.cover.drawingTitle;
    default:
      return '';
  }
}

// ── Frase, ayuda y errores del paso ──

const phraseParts = computed(() => summaryPhrase(form, ctx.value));

/** Ayuda bajo la pregunta; en el paso "Cuándo" de un reservable, solo el día del horario (D-28). */
const stepHelp = computed(() => {
  if (step.value === 2 && form.mode === 'reservable' && scheduleDayOfWeek.value !== null) {
    return COPY.onlyWeekdayHelp(weekdayPlural(scheduleWeekdayName(scheduleDayOfWeek.value)));
  }
  return currentInfo.value.help;
});

/**
 * Los errores del paso actual, solo si ya se pasó por él. La hora de llegada la muestra el propio campo. En
 * el último paso la lista "Falta para publicar" ya los trae (incluidos los de los textos de los avisos).
 */
const visibleErrors = computed(() =>
  left.value.has(step.value) && !isLastStep.value
    ? stepErrors(form, step.value + 1, ctx.value).filter(
        (message) => message !== COPY.errors.arrivalBeforeStart
      )
    : []
);
</script>

<style lang="scss" scoped>
// El peso 700 de Montserrat (paquete ya instalado; import local, sin CDN).
@import '@fontsource/montserrat/700.css';
@import 'src/css/encuentros';

.enc-caption {
  @include enc-caption;
}
.enc-body {
  @include enc-body;
}
.enc-caption-strong {
  @include enc-caption-strong;
}
.enc-display {
  @include enc-display;
}

.enc-wizard {
  display: flex;
  min-height: 610px;
  overflow: hidden;
  background: #fff;
  border: 1px solid $enc-line;
  border-radius: 12px;

  @media (max-width: 900px) {
    flex-direction: column;
  }
}

// ── Riel ──
.enc-rail {
  display: flex;
  flex: 0 0 212px;
  flex-direction: column;
  width: 212px;
  background: $enc-soft;
  border-right: 1px solid $enc-line;

  @media (max-width: 900px) {
    flex: none;
    width: auto;
    border-right: 0;
    border-bottom: 1px solid $enc-line;
  }

  &__step {
    @include enc-body;
    display: flex;
    align-items: flex-start;
    gap: 10px;
    min-height: 48px;
    padding: 10px 12px 10px 15px;
    text-align: left;
    cursor: pointer;
    color: $enc-ink;
    background: transparent;
    border: 0;
    border-left: 3px solid transparent;

    &:disabled {
      cursor: default;
      opacity: 0.6;
    }

    &:focus-visible {
      outline: 2px solid $enc-terracotta;
      outline-offset: -2px;
    }

    &--current {
      background: rgba($enc-terracotta, 0.1);
      border-left-color: $enc-terracotta;
    }
  }

  &__dot {
    @include enc-caption-strong;
    display: inline-flex;
    flex: 0 0 26px;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    color: $enc-ink;
    background: #fff;
    border: 1px solid $enc-line;
    border-radius: 50%;

    &--current {
      color: #fff;
      background: $enc-terracotta;
      border-color: $enc-terracotta;
    }

    &--done {
      color: #fff;
      background: $enc-positive;
      border-color: $enc-positive;
    }

    &--error {
      color: #fff;
      background: $enc-negative;
      border-color: $enc-negative;
    }
  }

  &__text {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  &__name {
    @include enc-body;

    &--current {
      @include enc-body-strong;
    }
  }

  &__sum {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: $enc-muted;
  }
}

.enc-main {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

// ── Frase ──
.enc-phrase {
  padding: 16px 24px;
  background: $enc-ink;

  &__label {
    @include enc-caption-strong;
    margin: 0 0 4px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #c9bba6;
  }

  &__text {
    margin: 0;
    font-family: $enc-font-text;
    font-size: 18px;
    font-weight: 400;
    line-height: 1.5;
    color: #f0e6d6;
  }

  // Cada parte lleva a su paso. El área tocable llega a 44 de alto sin mover la frase.
  &__part {
    position: relative;
    padding: 0;
    font: inherit;
    font-family: $enc-font-strong;
    font-weight: 700;
    cursor: pointer;
    color: #f0d2b4;
    background: transparent;
    border: 0;
    border-bottom: 1px dotted currentcolor;

    &::after {
      position: absolute;
      inset: -10px -2px;
      content: '';
    }

    &:focus-visible {
      outline: 2px solid #f0d2b4;
      outline-offset: 2px;
    }

    &--missing {
      color: #ff9b94;
    }
  }
}

// ── Contenido ──
.enc-content {
  flex: 1;
  padding: 24px;
}

.enc-question {
  margin: 0;
  color: $enc-ink;
}

.enc-help {
  margin: 4px 0 0;
  color: $enc-ink-2;
}

.enc-step-area {
  max-width: 760px;
  margin-top: 20px;
}

.enc-errors {
  margin: 16px 0 0;
  padding: 0;
  list-style: none;
  color: $enc-negative;
}

// ── Lo que falta para publicar ──
.enc-missing {
  margin-top: 16px;

  &__title {
    @include enc-caption-strong;
    margin: 0 0 4px;
    color: $enc-negative;
  }

  &__list {
    margin: 0;
    padding: 0;
    list-style: none;
    color: $enc-negative;
  }
}

// ── Pie ──
.enc-foot {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 24px;
  border-top: 1px solid $enc-line;
}

.enc-touch {
  @include enc-touch;
}
</style>
