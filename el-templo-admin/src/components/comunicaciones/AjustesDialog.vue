<!-- Diálogo "Ajustes" de Comunicaciones (Fase 193, Plan B, pedido de Franco
     2026-09-03): el bloque de WhatsApp de ventas (`AjustesVentas.vue`) deja
     de vivir dentro de la pestaña Tarjetas y pasa a un botón con ícono de
     engranaje en la cabecera de la página.
     Fase 223 (D-16): debajo del WhatsApp de ventas, el bloque "Instagram de
     cada sede" (`AjustesInstagram.vue`), con la cuenta que nombra la imagen
     que comparten los alumnos.
     Fase 227 (D-15): debajo de Instagram, el bloque "Compartir: grupo de
     prueba" (`AjustesCompartir.vue`), con el interruptor para abrir compartir
     a todos y la lista de alumnos de prueba. -->
<template>
  <q-dialog v-model="localOpen">
    <q-card style="min-width: 480px; max-width: 640px; width: 100%">
      <q-card-section class="row items-center">
        <q-icon name="settings" size="24px" class="q-mr-sm" />
        <div class="text-h6">Ajustes</div>
        <q-space />
        <q-btn flat round dense icon="close" v-close-popup />
      </q-card-section>
      <q-separator />
      <q-card-section>
        <AjustesVentas />
      </q-card-section>
      <q-separator />
      <q-card-section>
        <AjustesInstagram />
      </q-card-section>
      <q-separator />
      <q-card-section>
        <AjustesCompartir />
      </q-card-section>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import AjustesVentas from 'src/components/comunicaciones/AjustesVentas.vue';
import AjustesInstagram from 'src/components/comunicaciones/AjustesInstagram.vue';
import AjustesCompartir from 'src/components/comunicaciones/AjustesCompartir.vue';

const props = defineProps<{ modelValue: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>();

const localOpen = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value),
});
</script>
