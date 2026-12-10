<template>
  <!-- Fase 224 (D-12): quien ya tiene cuenta y no tiene membresía escribe el código que leyó en una imagen
       (por ejemplo, en una historia) y pasa a Activar, que vuelve a normalizarlo y le pregunta al servidor si
       puede ser invitado (D-14). -->
  <q-dialog v-model="open">
    <PremiumDialogCard tone="light">
      <h3 class="pd-title">Tengo un código de invitación</h3>
      <q-input
        v-model="raw"
        class="pd-input"
        label="Código de invitación"
        hint="Lo ves en la imagen que te compartieron, por ejemplo FRAN-7K2Q"
        outlined
        autocapitalize="characters"
        autocomplete="off"
        :maxlength="30"
        :error="state.error !== null"
        :error-message="state.error ?? undefined"
        data-test="invitation-code-input"
        @keyup.enter="onContinue"
      />
      <div class="pd-acts">
        <q-btn
          unelevated
          no-caps
          class="pd-cta"
          label="Seguir"
          :disable="state.code === null"
          data-test="invitation-code-continue"
          @click="onContinue"
        />
        <q-btn flat no-caps dense class="pd-skip" label="Cancelar" @click="open = false" />
      </div>
    </PremiumDialogCard>
  </q-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import PremiumDialogCard from 'src/components/PremiumDialogCard.vue'
import { activationRouteFor, codeEntryState } from 'src/utils/invitation-code-entry'

const props = defineProps<{ modelValue: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()

const router = useRouter()
const raw = ref('')

const open = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value),
})

const state = computed(() => codeEntryState(raw.value))

// Cada vez que se abre, el campo arranca limpio.
watch(
  () => props.modelValue,
  (isOpen) => {
    if (isOpen) raw.value = ''
  },
)

function onContinue(): void {
  const code = state.value.code
  if (code === null) return
  open.value = false
  void router.push(activationRouteFor(code))
}
</script>
