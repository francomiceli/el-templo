<template>
  <!-- Gestión de la deuda al cobrar un plan con saldo pendiente: mismos datos
       que Deudas → "Por deuda" (modo de pago del saldo y promesa). El padre
       decide cuándo mostrarlo (cobro parcial + rol de caja) y qué viaja en el
       body (buildDebtManagementFields). -->
  <div>
    <div class="row q-col-gutter-md">
      <div class="col-12 col-sm-6">
        <q-select
          v-model="paymentMethod"
          :options="DEBT_PAYMENT_METHOD_OPTIONS"
          label="Modo de pago del saldo"
          dense
          outlined
          emit-value
          map-options
          clearable
        />
      </div>
      <div class="col-12 col-sm-6">
        <q-input
          :model-value="promisedDate ? formatDate(promisedDate) : ''"
          label="Promesa de pago"
          dense
          outlined
          readonly
        >
          <template #append>
            <q-icon
              v-if="promisedDate"
              name="close"
              class="cursor-pointer"
              aria-label="Borrar promesa"
              @click="promisedDate = null"
            />
            <q-icon name="event" class="cursor-pointer">
              <q-popup-proxy cover transition-show="scale" transition-hide="scale">
                <q-date v-model="promisedDate" mask="YYYY-MM-DD" minimal>
                  <div class="row items-center justify-end q-gutter-sm">
                    <q-btn
                      v-if="promisedDate"
                      v-close-popup
                      label="Borrar promesa"
                      color="negative"
                      flat
                      dense
                      @click="promisedDate = null"
                    />
                    <q-btn v-close-popup label="Cerrar" color="primary" flat dense />
                  </div>
                </q-date>
              </q-popup-proxy>
            </q-icon>
          </template>
        </q-input>
      </div>
    </div>
    <div class="text-caption text-grey-7 q-mt-xs">Opcional. Queda cargado en Deudas.</div>
  </div>
</template>

<script setup lang="ts">
import { formatDate } from 'src/utils/format-date';
import { DEBT_PAYMENT_METHOD_OPTIONS, type DebtPaymentMethod } from 'src/types/transaction';

const paymentMethod = defineModel<DebtPaymentMethod | null>('paymentMethod', { required: true });
const promisedDate = defineModel<string | null>('promisedDate', { required: true });
</script>
