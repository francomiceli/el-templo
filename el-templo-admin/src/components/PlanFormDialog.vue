<template>
  <q-dialog :model-value="modelValue" @update:model-value="$emit('update:modelValue', $event)">
    <q-card style="width: 600px; max-width: 95vw">
      <q-card-section>
        <div class="text-h6">{{ isEditMode ? 'Editar Plan' : 'Nuevo Plan' }}</div>
      </q-card-section>

      <q-separator />

      <q-form ref="formRef" @submit.prevent="onSubmit">
        <q-card-section style="max-height: 70vh; overflow-y: auto">
          <!-- Fase 194 HI-02: el plan Invitación es del sistema. El servidor rechaza
               (400) cambiar categoría, prueba, multi-sucursal, precios y accesos. -->
          <q-banner
            v-if="isInvitationPlanEdit"
            dense
            rounded
            class="bg-grey-2 text-grey-9 q-mb-md"
            data-test="invitation-plan-banner"
          >
            <template #avatar>
              <q-icon name="info" color="primary" />
            </template>
            Este es el plan de Invitación del sistema: la categoría, el carácter de prueba, los
            precios y la sucursal no se pueden cambiar, y no se puede desactivar. La cantidad de
            accesos se configura en Configuración &gt; Invitaciones.
          </q-banner>

          <!-- General -->
          <div class="text-subtitle2 text-weight-bold q-mb-sm">General</div>

          <div class="q-gutter-sm">
            <q-input
              v-model="form.name"
              label="Nombre *"
              dense
              outlined
              :rules="[requiredRule('Nombre')]"
            />

            <q-input
              v-model="form.description"
              label="Descripcion"
              type="textarea"
              :rows="2"
              dense
              outlined
            />

            <q-select
              v-model="form.planCategory"
              :options="PLAN_CATEGORY_OPTIONS"
              label="Categoria *"
              dense
              outlined
              emit-value
              map-options
              :disable="isInvitationPlanEdit"
              :rules="[(val) => !!val || 'Categoria es requerida']"
            />

            <!-- Country selector (editable on create, readonly on edit per D-16/T-98-14) -->
            <div class="row q-col-gutter-sm">
              <div class="col-12 col-sm-6">
                <q-select
                  v-model="form.country"
                  :options="COUNTRY_OPTIONS"
                  label="Pais *"
                  dense
                  outlined
                  emit-value
                  map-options
                  :readonly="isEditMode"
                  :rules="[(val) => !!val || 'Pais es requerido']"
                />
              </div>
              <div class="col-12 col-sm-6">
                <q-input
                  :model-value="form.country === 'ES' ? 'EUR' : 'ARS'"
                  label="Moneda"
                  dense
                  outlined
                  readonly
                  hint="Derivada del pais"
                />
              </div>
            </div>
          </div>

          <!-- Precios -->
          <div class="text-subtitle2 text-weight-bold q-mt-lg q-mb-sm">Precios</div>

          <div class="row q-col-gutter-sm">
            <div class="col-12 col-sm-4">
              <q-input
                v-model.number="form.priceRegular"
                label="Regular *"
                type="number"
                dense
                outlined
                prefix="$"
                :disable="isInvitationPlanEdit"
                :rules="[requiredNumberRule('Precio regular')]"
              />
            </div>
            <div v-if="zeroPriceEnabled" class="col-12 col-sm-4">
              <q-input
                v-model.number="form.priceZero"
                :label="`${ZERO_PRICE_LABEL_SHORT} *`"
                type="number"
                dense
                outlined
                prefix="$"
                :disable="isInvitationPlanEdit"
                :rules="[requiredNumberRule(ZERO_PRICE_LABEL)]"
              />
            </div>
            <div v-if="cardSurchargeEnabled" class="col-12 col-sm-4">
              <q-input
                v-model.number="form.priceCreditCard"
                label="Tarjeta"
                type="number"
                dense
                outlined
                prefix="$"
                :disable="isInvitationPlanEdit"
              />
            </div>
          </div>

          <!-- Weekly price display for online plans -->
          <div v-if="isOnlineCategory && weeklyPrice" class="text-caption text-grey-7 q-mt-xs">
            Precio semanal: {{ formatPrice(weeklyPrice, derivedCurrency) }}/sem
          </div>

          <!-- Duracion y Clases -->
          <div class="text-subtitle2 text-weight-bold q-mt-lg q-mb-sm">Duracion y Clases</div>

          <div class="row q-col-gutter-sm">
            <div class="col-12 col-sm-6">
              <q-input
                v-model.number="form.durationDays"
                label="Duracion *"
                type="number"
                dense
                outlined
                suffix="dias"
                :disable="isInvitationPlanEdit"
                :rules="[requiredNumberRule('Duracion')]"
              />
            </div>
            <div v-if="hasWeeklyClasses" class="col-12 col-sm-6">
              <q-input
                v-model.number="form.classesPerWeek"
                label="Clases por semana"
                type="number"
                dense
                outlined
                :disable="isPresencialFlexible && monthlyClassBudgetValue !== null"
                :hint="classesPerWeekHint"
              />
            </div>
          </div>

          <!-- Pase especial (fix 2026-09-22): antes el form trataba `especial` como
               online y escondía clases/semana. El cupo del pase es un TOTAL:
               semanas × clases/semana, o un tope explícito si no hay clases/semana. -->
          <div v-if="isEspecial" class="row q-col-gutter-sm q-mt-sm">
            <div class="col-12 col-sm-6">
              <q-input
                v-model.number="form.monthlyClassBudget"
                label="Tope total de clases del pase"
                type="number"
                dense
                outlined
                :disable="classesPerWeekValue !== null"
                :hint="
                  classesPerWeekValue !== null
                    ? 'Se calcula desde clases por semana'
                    : 'Dejar vacio = sin tope'
                "
              />
            </div>
            <div class="col-12 col-sm-6">
              <q-toggle
                v-model="form.requiresPresencial"
                label="Solo para socios con plan presencial vigente"
              />
            </div>
            <!-- Línea del pase (2026-09-29): el pase solo habilita actividades
                 especiales de su misma línea (Aura, Yoga...). -->
            <div class="col-12 col-sm-6">
              <q-input
                v-model="form.specialLine"
                label="Línea del pase"
                dense
                outlined
                clearable
                maxlength="50"
                hint="Vacío = Actividades con Aura. El pase solo habilita actividades de esta línea."
              />
            </div>
          </div>

          <!-- Tier and Booking Mode (presencial only) -->
          <div v-if="form.planCategory === 'presencial'" class="row q-col-gutter-sm q-mt-sm">
            <div class="col-12 col-sm-6">
              <q-select
                v-model="form.planTier"
                :options="tierOptions"
                label="Tier *"
                dense
                outlined
                emit-value
                map-options
                :rules="[requiredRule('Tier')]"
              />
            </div>
            <div class="col-12 col-sm-6">
              <q-select
                v-model="form.bookingMode"
                :options="bookingModeOptions"
                label="Modo de Reserva *"
                dense
                outlined
                emit-value
                map-options
                :rules="[requiredRule('Modo de reserva')]"
              />
            </div>
            <!-- Pack de clases (2026-12-01): presencial flexible con tope TOTAL
                 del período y sin límite semanal (ej. 20 clases en 90 días).
                 Excluyente con clases por semana: el API rechaza ambos juntos. -->
            <div v-if="isPresencialFlexible" class="col-12 col-sm-6">
              <q-input
                v-model.number="form.monthlyClassBudget"
                label="Tope total de clases"
                type="number"
                dense
                outlined
                min="1"
                :disable="classesPerWeekValue !== null"
                :hint="
                  classesPerWeekValue !== null
                    ? 'Vaciá clases por semana para usar un tope total'
                    : 'Clases para toda la vigencia, sin límite semanal. Vacío = sin tope'
                "
              />
            </div>
          </div>

          <!-- Programa Vinculado -->
          <!-- Para presencial es opcional (default Foundation — Cuerpo Completo, -->
          <!-- editable). Para planes online es obligatorio (o usar el bundle). -->
          <!-- El pase especial no otorga programa: la sección no aplica. -->
          <div v-if="!isEspecial" class="q-mt-lg">
            <div class="text-subtitle2 text-weight-bold q-mb-sm">Programa Vinculado</div>
            <q-select
              v-model="form.linkedProgramId"
              :options="programOptions"
              label="Programa Vinculado"
              dense
              outlined
              emit-value
              map-options
              clearable
              :rules="[
                (val) =>
                  !isOnlineCategory ||
                  form.grantsAllPrograms ||
                  !!val ||
                  'Programa es requerido para planes online',
              ]"
              :loading="loadingPrograms"
              :disable="form.grantsAllPrograms"
            />
            <div
              v-if="programOptions.length === 0 && !loadingPrograms"
              class="text-caption text-grey-7 q-mt-xs"
            >
              No hay programas. Crea uno en la pagina de Programas.
            </div>

            <div class="q-mt-md">
              <q-toggle v-model="form.grantsAllPrograms" label="Da acceso a TODOS los programas" />
              <div class="text-caption text-grey-7 q-ml-md" style="margin-top: -4px">
                Inscribe automaticamente al miembro en todos los programas activos durante la
                vigencia del plan
              </div>
            </div>

            <!-- Multi-select de programas (PLAN-03, D-08): visible solo cuando el -->
            <!-- plan NO da acceso a todos Y la superficie de rutinas está ON. -->
            <div v-if="trainingRoutinesEnabled && !form.grantsAllPrograms" class="q-mt-md">
              <q-select
                v-model="form.programIds"
                :options="multiProgramOptions"
                label="Programas incluidos"
                dense
                outlined
                multiple
                use-chips
                emit-value
                map-options
                :loading="loadingPrograms"
                hint="Da acceso solo a los programas seleccionados (además del vinculado)"
              />
            </div>
          </div>

          <!-- Opciones -->
          <div class="text-subtitle2 text-weight-bold q-mt-lg q-mb-xs">Opciones</div>

          <div>
            <q-toggle
              v-model="form.multiBranch"
              label="Multi-sucursal"
              :disable="isInvitationPlanEdit"
            />
            <q-toggle
              v-model="form.isTrial"
              label="Plan de prueba"
              :disable="isInvitationPlanEdit"
            />
            <q-toggle v-model="form.isGroup" label="Plan grupal" />
          </div>

          <!-- Fase 194 D-10b/D-23: flag por plan del descuento por invitación. En
               alta se precarga en ON para las categorías que hoy lo admiten. -->
          <div class="q-mt-sm">
            <q-toggle
              v-model="form.allowsInvitationDiscount"
              label="Admite descuento por invitación"
              :disable="invitationDiscountBlocked"
            />
            <q-tooltip v-if="invitationDiscountBlocked" anchor="top middle" self="bottom middle">
              Los planes especiales, paquetes y de prueba no admiten descuento por invitación
            </q-tooltip>
            <div class="text-caption text-grey-7 q-ml-md" style="margin-top: -4px">
              {{ invitationDiscountHint }}
            </div>
          </div>

          <q-input
            v-if="form.isGroup"
            v-model.number="form.groupMaxMembers"
            label="Maximo miembros del grupo"
            type="number"
            dense
            outlined
            class="q-mt-sm"
          />
        </q-card-section>

        <q-separator />

        <q-card-actions align="right" class="q-pa-md">
          <q-btn flat label="Cancelar" color="grey" @click="$emit('update:modelValue', false)" />
          <q-btn
            type="submit"
            :label="isEditMode ? 'Guardar' : 'Crear'"
            color="primary"
            :loading="submitting"
            :disable="submitting"
          />
        </q-card-actions>
      </q-form>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import type { QForm } from 'quasar';
import { useQuasar } from 'quasar';
import { createLogger } from 'src/utils/logger';
import { extractError, isExpectedClientError } from 'src/utils/extract-error';
import { useSubscriptionsApi } from 'src/composables/useSubscriptionsApi';
import { useProgramsApi } from 'src/composables/useProgramsApi';
import { usePricingSettingsApi } from 'src/composables/usePricingSettingsApi';
import { formatPrice, type Currency } from 'src/utils/format-price';
import {
  PLAN_TIER_LABELS,
  BOOKING_MODE_LABELS,
  PLAN_CATEGORY_OPTIONS,
  planTotalClasses,
  planCategoryAllowsInvitationDiscount,
  isInvitationPlan,
  type PlanListItem,
  type PlanTier,
  type BookingMode,
  type PlanCategory,
} from 'src/types/subscription';
import type { Program } from 'src/types/program';
import {
  TEMPLO_TRAINING_ROUTINES,
  ZERO_PRICE_LABEL,
  ZERO_PRICE_LABEL_SHORT,
} from 'src/config/templo-config';

const log = createLogger('PlanFormDialog');
const $q = useQuasar();

// D-08: la superficie de rutinas gatea el multi-select de programas — un
// white-label sin rutinas no ve el selector (per-instalación, 156-04).
const trainingRoutinesEnabled = TEMPLO_TRAINING_ROUTINES;

// =========================================================================
// Country / Currency options (D-06, D-08)
// =========================================================================

const COUNTRY_OPTIONS = [
  { label: 'Argentina', value: 'AR' as const },
  { label: 'España', value: 'ES' as const },
];

// =========================================================================
// Props & Emits
// =========================================================================

const props = defineProps<{
  modelValue: boolean;
  plan?: PlanListItem | null;
  presetCategory?: PlanCategory;
  presetCountry?: 'AR' | 'ES';
}>();

const emit = defineEmits<{
  'update:modelValue': [value: boolean];
  saved: [];
}>();

// =========================================================================
// State
// =========================================================================

const subscriptionsApi = useSubscriptionsApi();
const programsApi = useProgramsApi();
const pricingApi = usePricingSettingsApi();
const formRef = ref<InstanceType<typeof QForm> | null>(null);

// ALUM-03 / D-05: regla de recargo por tarjeta. Con la regla OFF se esconde el
// campo de precio "Tarjeta" (el valor persistido en form.priceCreditCard NO se
// toca — D-04: las columnas se conservan). Se carga al abrir el dialog.
const cardSurchargeEnabled = ref(false);

async function loadCardSurchargeRule() {
  try {
    cardSurchargeEnabled.value = await pricingApi.getCardSurchargeEnabled();
  } catch (err: unknown) {
    // Conservador: OFF ante error → esconder el campo que no pudimos confirmar.
    cardSurchargeEnabled.value = false;
    log.error('Error cargando la regla de recargo por tarjeta', {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

// D-05: regla de Precio Zero. Con la regla OFF se esconde el campo `priceZero`
// (el valor persistido NO se toca — D-04: las columnas se conservan). Con el
// campo oculto, onSubmit defaultea priceZero para satisfacer el POST del API.
const zeroPriceEnabled = ref(false);

async function loadZeroPriceRule() {
  try {
    zeroPriceEnabled.value = await pricingApi.getZeroPriceEnabled();
  } catch (err: unknown) {
    // Conservador: OFF ante error → esconder el campo que no pudimos confirmar.
    zeroPriceEnabled.value = false;
    log.error('Error cargando la regla de Precio Zero', {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
const submitting = ref(false);
const programs = ref<Program[]>([]);
const loadingPrograms = ref(false);

const isEditMode = computed(() => !!props.plan);

// Fase 194 HI-02: el plan Invitación (paquete + prueba) es inmutable salvo nombre y
// descripción; sus accesos se editan en Configuración > Invitaciones.
const isInvitationPlanEdit = computed(
  () => isEditMode.value && !!props.plan && isInvitationPlan(props.plan)
);

// Form data
const form = ref({
  name: '',
  description: '',
  planCategory: 'presencial' as PlanCategory,
  planTier: 'flex' as PlanTier,
  bookingMode: 'flexible' as BookingMode,
  priceRegular: null as number | null,
  priceZero: null as number | null,
  priceCreditCard: null as number | null,
  durationDays: null as number | null,
  classesPerWeek: null as number | null,
  monthlyClassBudget: null as number | null,
  requiresPresencial: false,
  specialLine: null as string | null,
  linkedProgramId: null as number | null,
  grantsAllPrograms: false,
  programIds: [] as number[],
  multiBranch: false,
  isTrial: false,
  allowsInvitationDiscount: false,
  isGroup: false,
  groupMaxMembers: null as number | null,
  country: 'AR' as 'AR' | 'ES',
});

// Currency is derived from country (ARS for AR, EUR for ES) — D-08
const derivedCurrency = computed<Currency>(() => (form.value.country === 'ES' ? 'EUR' : 'ARS'));

// =========================================================================
// Computed
// =========================================================================

const weeklyPrice = computed(() =>
  form.value.priceRegular ? Math.round(form.value.priceRegular / 4.33) : null
);

// Fix 2026-09-22: el form era binario presencial / "todo lo demás" y el pase
// `especial` caía en la rama online (sin clases/semana, programa obligatorio).
// Espejo de planSection(): presencial | especial | online.
const isEspecial = computed(() => form.value.planCategory === 'especial');
/** Pack de clases (2026-12-01): solo presencial flexible admite tope total. */
const isPresencialFlexible = computed(
  () => form.value.planCategory === 'presencial' && form.value.bookingMode === 'flexible'
);
/** Espejo de `planCategoryAcceptsClassCap` del API + el piso "solo flexible". */
const acceptsClassCap = computed(() => isEspecial.value || isPresencialFlexible.value);
const isOnlineCategory = computed(
  () => form.value.planCategory !== 'presencial' && form.value.planCategory !== 'especial'
);
/** Presencial y especial cargan clases por semana; online nunca. */
const hasWeeklyClasses = computed(() => !isOnlineCategory.value);

/** Un q-input numérico vaciado puede emitir '' en vez de null: normalizar. */
function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
const classesPerWeekValue = computed(() => numberOrNull(form.value.classesPerWeek));
const monthlyClassBudgetValue = computed(() => numberOrNull(form.value.monthlyClassBudget));

const passTotalClasses = computed(() =>
  planTotalClasses({
    durationDays: numberOrNull(form.value.durationDays),
    classesPerWeek: classesPerWeekValue.value,
  })
);

const classesPerWeekHint = computed(() => {
  if (!isEspecial.value) {
    return monthlyClassBudgetValue.value !== null
      ? 'Sin límite semanal: manda el tope total'
      : 'Dejar vacio = ilimitado';
  }
  return passTotalClasses.value !== null
    ? `Total del pase: ${passTotalClasses.value} clases`
    : 'Dejar vacio y usar el tope total';
});

// Fase 194 D-10b/D-23: especial, paquete e is_trial nunca admiten descuento por
// invitación (el servidor responde 400 si se intenta): toggle deshabilitado y en OFF.
const invitationDiscountBlocked = computed(
  () => !planCategoryAllowsInvitationDiscount(form.value.planCategory, form.value.isTrial)
);

const invitationDiscountHint = computed(() =>
  isEditMode.value
    ? 'Si está apagado, este plan no genera ni recibe descuento por invitación'
    : 'Activado por defecto: hoy los planes de esta categoría admiten descuento por invitación. Apagalo para planes largos o de clase única.'
);

const programOptions = computed(() =>
  programs.value
    .filter((p) => p.isActive)
    .map((p) => ({
      label: `${p.name} (${p.durationWeeks} sem)`,
      value: p.id,
    }))
);

// Multi-select de programas (PLAN-03, D-08): mismas opciones que el vinculado
// pero excluye Foundation — la exclusión anti-piratería del bundle (fase 104)
// se replica acá para coherencia con el filtro server-side (156-03).
const multiProgramOptions = computed(() =>
  programs.value
    .filter((p) => p.isActive && p.name !== FOUNDATION_PROGRAM_NAME)
    .map((p) => ({
      label: `${p.name} (${p.durationWeeks} sem)`,
      value: p.id,
    }))
);

// =========================================================================
// Options
// =========================================================================

const tierOptions = (Object.keys(PLAN_TIER_LABELS) as PlanTier[]).map((key) => ({
  label: PLAN_TIER_LABELS[key],
  value: key,
}));

const bookingModeOptions = (Object.keys(BOOKING_MODE_LABELS) as BookingMode[]).map((key) => ({
  label: BOOKING_MODE_LABELS[key],
  value: key,
}));

// =========================================================================
// Validation rules
// =========================================================================

function requiredRule(fieldName: string) {
  return (val: string | null | undefined) => (val && val.length > 0) || `${fieldName} es requerido`;
}

function requiredNumberRule(fieldName: string) {
  return (val: number | null | undefined) =>
    (val !== null && val !== undefined && val >= 0) || `${fieldName} es requerido`;
}

// =========================================================================
// Programs loading
// =========================================================================

async function loadPrograms() {
  loadingPrograms.value = true;
  try {
    programs.value = await programsApi.getPrograms();
    // Programs cargados — aplicar default Foundation si corresponde
    // (create-mode presencial sin selección previa, o edit-mode de un plan
    // presencial legacy con linked_program_id NULL).
    prefillFoundationProgram();
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    log.error('Error loading programs', { error: message });
  } finally {
    loadingPrograms.value = false;
  }
}

// =========================================================================
// Category change watcher
// =========================================================================

watch(
  () => form.value.planCategory,
  (newCategory) => {
    if (newCategory === 'presencial') {
      // Switching to presencial: por convención todos los planes presenciales
      // dan acceso a Foundation — Cuerpo Completo (migración 0072). Si el
      // admin no eligió otro programa, prefijar ese default. No tocamos
      // grantsAllPrograms ni un linkedProgramId que el admin ya haya elegido.
      prefillFoundationProgram();
    } else {
      // Online y especial: sin tier ni modo de reserva propios
      form.value.planTier = 'other';
      form.value.bookingMode = 'flexible';
      // Solo online pierde clases/semana — el pase especial las conserva
      if (newCategory !== 'especial') form.value.classesPerWeek = null;
    }
    if (newCategory === 'especial') {
      // Hotfix 2026-11-23: el pase especial no otorga programas y su sección
      // queda oculta. Sin esto el Foundation precargado en presencial viajaba
      // igual y asignar el pase reiniciaba la inscripción del socio.
      form.value.linkedProgramId = null;
      form.value.grantsAllPrograms = false;
      form.value.programIds = [];
    }
    if (newCategory !== 'especial' && newCategory !== 'presencial') {
      form.value.monthlyClassBudget = null;
    }
    if (newCategory !== 'especial') {
      form.value.requiresPresencial = false;
      form.value.specialLine = null;
    }
  }
);

// Pack de clases (2026-12-01): un presencial fijo no admite tope total (el API
// responde 400), así que pasar a fijo lo vacía.
watch(
  () => form.value.bookingMode,
  (mode) => {
    if (mode === 'fixed' && form.value.planCategory === 'presencial') {
      form.value.monthlyClassBudget = null;
    }
  }
);

// Fase 194 D-10b/D-23: al pasar a una categoría/prueba excluida el flag baja a OFF;
// en ALTA, al volver a una categoría que lo admite se precarga en ON (el servidor
// crea en false si el campo no viene, por eso el formulario lo manda explícito).
// En edición nunca se re-prende solo: gestión decide.
watch(invitationDiscountBlocked, (blocked) => {
  if (blocked) form.value.allowsInvitationDiscount = false;
  else if (!isEditMode.value) form.value.allowsInvitationDiscount = true;
});

const FOUNDATION_PROGRAM_NAME = 'Foundation — Cuerpo Completo';

function prefillFoundationProgram() {
  if (
    form.value.planCategory !== 'presencial' ||
    form.value.grantsAllPrograms ||
    form.value.linkedProgramId !== null ||
    programs.value.length === 0
  ) {
    return;
  }
  const foundation = programs.value.find((p) => p.isActive && p.name === FOUNDATION_PROGRAM_NAME);
  if (foundation) {
    form.value.linkedProgramId = foundation.id;
  }
}

// Bundle plans don't bind to a single program — clear the linked id when
// the toggle flips ON so we never POST both fields populated.
// WR-04 (156): solo limpiar en planes NO presenciales. En presencial el toggle
// se coacciona a false en el payload (su valor es el acceso físico), así que
// prenderlo NO debe destruir la lista persistida localmente — apagarlo la
// recupera intacta. Sin este guard, el watcher vaciaba form.value.programIds y
// el save borraba la lista del server.
watch(
  () => form.value.grantsAllPrograms,
  (next) => {
    if (next && form.value.planCategory !== 'presencial') {
      form.value.linkedProgramId = null;
      // La lista se ignora con all=true (D-06) — limpiarla al prender 'todos'.
      form.value.programIds = [];
    }
  }
);

// =========================================================================
// Form Lifecycle
// =========================================================================

watch(
  () => props.modelValue,
  (open) => {
    if (!open) return;

    // Load programs for the linked program dropdown
    loadPrograms();
    // ALUM-03 / D-05: leer las reglas para decidir si mostrar Tarjeta / Zero.
    void loadCardSurchargeRule();
    void loadZeroPriceRule();

    if (props.plan) {
      form.value = {
        name: props.plan.name,
        description: props.plan.description ?? '',
        planCategory: props.plan.planCategory,
        planTier: props.plan.planTier,
        bookingMode: props.plan.bookingMode,
        priceRegular: props.plan.priceRegular,
        priceZero: props.plan.priceZero,
        priceCreditCard: props.plan.priceCreditCard,
        durationDays: props.plan.durationDays,
        classesPerWeek: props.plan.classesPerWeek,
        monthlyClassBudget: props.plan.monthlyClassBudget ?? null,
        requiresPresencial: props.plan.requiresPresencial ?? false,
        specialLine: props.plan.specialLine ?? null,
        linkedProgramId: props.plan.linkedProgramId,
        grantsAllPrograms: props.plan.grantsAllPrograms ?? false,
        programIds: props.plan.programIds ?? [],
        multiBranch: props.plan.multiBranch,
        isTrial: props.plan.isTrial,
        allowsInvitationDiscount:
          props.plan.allowsInvitationDiscount &&
          planCategoryAllowsInvitationDiscount(props.plan.planCategory, props.plan.isTrial),
        isGroup: props.plan.isGroup,
        groupMaxMembers: props.plan.groupMaxMembers,
        // Fall back to AR if the plan pre-dates the country column (legacy row).
        country: props.plan.country ?? 'AR',
      };
    } else {
      form.value = {
        name: '',
        description: '',
        planCategory: props.presetCategory ?? 'presencial',
        planTier: 'flex',
        bookingMode: 'flexible',
        priceRegular: null,
        priceZero: null,
        priceCreditCard: null,
        durationDays: null,
        classesPerWeek: null,
        monthlyClassBudget: null,
        requiresPresencial: false,
        specialLine: null,
        linkedProgramId: null,
        grantsAllPrograms: false,
        programIds: [],
        multiBranch: false,
        isTrial: false,
        // Fase 194 D-10b: default ON para las categorías que hoy admiten descuento.
        allowsInvitationDiscount: planCategoryAllowsInvitationDiscount(
          props.presetCategory ?? 'presencial',
          false
        ),
        isGroup: false,
        groupMaxMembers: null,
        // Inherit owner's currently-selected country from PlanesPage; else AR.
        country: props.presetCountry ?? 'AR',
      };
    }
  }
);

// =========================================================================
// Submit
// =========================================================================

async function onSubmit() {
  const valid = await formRef.value?.validate();
  if (!valid) return;

  submitting.value = true;
  try {
    // WR-04 (156): 'da acceso a TODOS' solo tiene sentido en planes NO
    // presenciales; coaccionar la categoría en un único lugar mantiene toggle
    // y lista coherentes (presencial nunca envía la lista como []).
    const effectiveGrantsAll = isOnlineCategory.value && form.value.grantsAllPrograms;
    const payload = {
      name: form.value.name,
      description: form.value.description || undefined,
      planCategory: form.value.planCategory,
      planTier:
        form.value.planCategory === 'presencial' ? form.value.planTier : ('other' as PlanTier),
      bookingMode:
        form.value.planCategory === 'presencial'
          ? form.value.bookingMode
          : ('flexible' as BookingMode),
      priceRegular: form.value.priceRegular!,
      // D-05: con la regla Zero OFF el campo está oculto y no se valida — el POST
      // del API igual exige priceZero, así que defaulteamos al valor persistido
      // (edit) o al precio regular (create) para no romper el schema.
      priceZero: zeroPriceEnabled.value
        ? form.value.priceZero!
        : (form.value.priceZero ?? form.value.priceRegular ?? 0),
      priceCreditCard: form.value.priceCreditCard ?? undefined,
      durationDays: form.value.durationDays!,
      // Presencial y especial: en edición se manda null para poder VACIAR el
      // campo (antes `?? undefined` no persistía el borrado). Online: nunca.
      classesPerWeek: hasWeeklyClasses.value
        ? (classesPerWeekValue.value ?? (isEditMode.value ? null : undefined))
        : undefined,
      // Pase especial y pack presencial flexible (el API rechaza el tope en
      // otras categorías). El tope explícito solo vale sin clases/semana — con
      // ellas el total deriva. En edición, null VACÍA un tope previo (p.ej. al
      // pasar un pack a fijo u online).
      monthlyClassBudget:
        acceptsClassCap.value && classesPerWeekValue.value === null
          ? (monthlyClassBudgetValue.value ?? (isEditMode.value ? null : undefined))
          : isEditMode.value
            ? null
            : undefined,
      requiresPresencial: isEspecial.value ? form.value.requiresPresencial : undefined,
      // Solo el pase especial (el server responde 400 en otra categoría). Vacío
      // = null (línea Aura); en edición el null también vacía una línea previa.
      specialLine: isEspecial.value ? form.value.specialLine?.trim() || null : undefined,
      // Especial: siempre null (no otorga programas). Resto: en edición el null
      // VACÍA el campo (antes `?? undefined` no persistía el borrado).
      linkedProgramId: isEspecial.value
        ? null
        : form.value.grantsAllPrograms
          ? undefined
          : (form.value.linkedProgramId ?? (isEditMode.value ? null : undefined)),
      // WR-04 (156): 'todos los programas' solo aplica a planes NO presenciales.
      grantsAllPrograms: effectiveGrantsAll,
      // PLAN-03 (D-08): la lista viaja solo si NO da acceso a todos; con all=true
      // el server la ignora y enviamos [] para reconciliar (delete+insert). Para
      // presencial effectiveGrantsAll siempre es false → se envía la lista actual
      // sin cambios, nunca [] (WR-04: no borrar la lista persistida).
      programIds: effectiveGrantsAll ? [] : form.value.programIds,
      multiBranch: form.value.multiBranch,
      isTrial: form.value.isTrial,
      // Fase 194 D-10b: nunca true en categorías/pruebas excluidas (piso del servidor).
      allowsInvitationDiscount:
        !invitationDiscountBlocked.value && form.value.allowsInvitationDiscount,
      isGroup: form.value.isGroup,
      groupMaxMembers: form.value.isGroup ? (form.value.groupMaxMembers ?? undefined) : undefined,
    };

    if (isEditMode.value && props.plan) {
      // Edit: country is immutable (T-98-14) — do NOT send it.
      await subscriptionsApi.updatePlan(props.plan.id, payload);
    } else {
      // Create: attach the owner-selected country; server derives currency.
      // Los null son solo para VACIAR en edición — en alta se omiten.
      await subscriptionsApi.createPlan({
        ...payload,
        classesPerWeek: payload.classesPerWeek ?? undefined,
        monthlyClassBudget: payload.monthlyClassBudget ?? undefined,
        linkedProgramId: payload.linkedProgramId ?? undefined,
        country: form.value.country,
      });
    }

    emit('saved');
    emit('update:modelValue', false);
  } catch (err: unknown) {
    // WR-03 (156): notificar el error del server en vez de tragarlo. Esta fase
    // agregó rechazos 400 nuevos (programIds inválidos/no otorgables, invariante
    // online) que ahora son probables en uso normal; el dialog quedaba abierto
    // sin señal. Mismo patrón que AssignPlanDialog.
    const message = extractError(err, 'Error guardando el plan');
    if (isExpectedClientError(err)) log.warn('Plan save rejected', { error: message });
    else log.error('Error saving plan', { error: message });
    $q.notify({ type: 'negative', message, timeout: 5000 });
  } finally {
    submitting.value = false;
  }
}
</script>
