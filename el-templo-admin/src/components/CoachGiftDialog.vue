<template>
  <q-dialog :model-value="modelValue" @update:model-value="onToggle">
    <q-card style="min-width: 320px; max-width: 400px">
      <q-card-section>
        <div class="text-h6">Dar Aura a {{ memberName }}</div>
        <div class="text-body2 text-grey-8 q-mt-xs">
          Suma {{ amount }} de Aura. Le llega un aviso con tu nombre y el motivo.
        </div>
      </q-card-section>

      <q-card-section class="q-pt-none">
        <q-option-group
          v-model="reason"
          type="radio"
          :options="reasonOptions"
          aria-label="Motivo"
        />
      </q-card-section>

      <q-card-actions align="right">
        <q-btn flat label="Cancelar" :disable="giving" @click="close" />
        <q-btn
          unelevated
          color="primary"
          label="Dar Aura"
          :disable="reason === null"
          :loading="giving"
          @click="onGive"
        />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import { useQuasar } from 'quasar';
import { createLogger } from 'src/utils/logger';
import { GIFT_REASONS, type GiftReasonCode } from 'src/config/gift-reasons';
import { giftErrorCode, useAuraGiftsApi } from 'src/composables/useAuraGiftsApi';
import {
  COACH_GIFT_WARNING_OK_LABEL,
  COACH_GIFT_WARNING_TITLE,
  coachGiftNeedsWarning,
  coachGiftWarningMessage,
} from 'src/utils/coach-gift-view';

const log = createLogger('CoachGiftDialog');
const $q = useQuasar();
const giftsApi = useAuraGiftsApi();

const props = defineProps<{
  modelValue: boolean;
  /** Nombre y apellido, para el título. */
  memberName: string;
  /** Nombre de pila, para los avisos. */
  firstName: string;
  attendanceId: number;
  /** `coachGiftAmount` del panel: lo que suma el regalo. */
  amount: number;
  /** Regalos vigentes que el profe ya dio en esta sesión (el servidor los cuenta). */
  giftsInSession: number;
  /** Umbral del gimnasio para el aviso; `null` = sin aviso. */
  warnAfter: number | null;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: boolean];
  given: [payload: { amount: number; reason: GiftReasonCode; giftsInSession: number | null }];
  'already-given': [];
  stale: [];
}>();

const reasonOptions = GIFT_REASONS.map((r) => ({ label: r.label, value: r.code }));

const reason = ref<GiftReasonCode | null>(null);
const giving = ref(false);
// Mientras el pop-up de "Regalar igual" está abierto, un segundo toque no abre otro.
const confirming = ref(false);

// Cada vez que se abre, el motivo arranca sin elegir (nunca hay uno por defecto).
watch(
  () => props.modelValue,
  (open) => {
    if (open) reason.value = null;
  }
);

function close() {
  emit('update:modelValue', false);
}

// Mientras el regalo va no se cierra con Escape ni con un clic afuera.
function onToggle(value: boolean) {
  if (!value && giving.value) return;
  emit('update:modelValue', value);
}

/** Pop-up "Muchos regalos en esta sesión" (D-12). Nunca bloquea: el profe puede regalar igual (D-11). */
function confirmGiveAnyway(): Promise<boolean> {
  return new Promise((resolve) => {
    $q.dialog({
      title: COACH_GIFT_WARNING_TITLE,
      message: coachGiftWarningMessage(props.giftsInSession),
      cancel: { flat: true, label: 'Cancelar' },
      ok: { unelevated: true, color: 'primary', label: COACH_GIFT_WARNING_OK_LABEL },
      persistent: true,
    })
      .onOk(() => resolve(true))
      .onCancel(() => resolve(false))
      .onDismiss(() => resolve(false));
  });
}

async function onGive() {
  const chosen = reason.value;
  if (chosen === null || giving.value || confirming.value) return;

  if (coachGiftNeedsWarning(props.giftsInSession, props.warnAfter)) {
    confirming.value = true;
    const go = await confirmGiveAnyway().finally(() => {
      confirming.value = false;
    });
    // Cancelar no llama al servidor: el diálogo queda abierto con el motivo elegido.
    if (!go) return;
  }

  giving.value = true;
  try {
    const result = await giftsApi.giveAsCoach(props.attendanceId, chosen);
    close();
    emit('given', {
      amount: result.amount,
      reason: chosen,
      giftsInSession: result.giftsInSession ?? null,
    });
    $q.notify({
      type: 'positive',
      message: `Le diste ${result.amount} de Aura a ${props.firstName}.`,
    });
  } catch (err: unknown) {
    const code = giftErrorCode(err);
    if (code === 'REGALO_YA_DADO') {
      close();
      emit('already-given');
      $q.notify({ type: 'info', message: `Ya le diste Aura hoy a ${props.firstName}.` });
    } else if (code === 'REGALO_VENCIDO' || code === 'REGALO_NO_DISPONIBLE') {
      close();
      emit('stale');
      $q.notify({
        type: 'warning',
        message: `${props.firstName} ya no puede recibir Aura de esta clase.`,
      });
    } else {
      const message = err instanceof Error ? err.message : 'Error desconocido';
      log.error('Error dando Aura como profe', { error: message, code });
      $q.notify({ type: 'negative', message: 'No pudimos dar el Aura. Probá de nuevo.' });
    }
  } finally {
    giving.value = false;
  }
}
</script>
