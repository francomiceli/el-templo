<!-- Fase 221 (D-28, COM-07): Ágora. Orden fijo de las tres secciones: Encuentros, Olimpo y Encuentros que ya
     pasaron; no se reordena según la situación del alumno. El título de la pantalla existe solo para el lector
     de pantalla (los visibles son los de cada sección). Esta página tiene la única instancia de las acciones
     de un encuentro (anotarse, ir a Reservas, abrir) y refresca solo la tarjeta tocada. -->
<template>
  <q-page class="agora-page">
    <h1 class="agora-page__sr">{{ AGORA_TAB_LABEL }}</h1>

    <AgoraEncuentrosRail
      :now="todayBookingStore.now"
      :busy-id="actions.busyId.value"
      @attend="onAttend"
      @reserve="onReserve"
      @open="onOpen"
      @retry="onRetry"
    />

    <OlimpoPanel ref="olimpoPanel" />

    <div v-if="store.past.length > 0" class="agora-page__past">
      <AgoraPastEncuentros :items="store.past" />
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { AGORA_TAB_LABEL } from 'src/constants/oraculo-copy'
import { useEncuentroActions } from 'src/composables/useEncuentroActions'
import { useAgoraStore } from 'src/stores/useAgoraStore'
import { useCommunityConsentStore } from 'src/stores/useCommunityConsentStore'
import { shouldMarkAgoraSeen } from 'src/utils/agora-view'
import { useTodayBookingStore } from 'src/stores/useTodayBookingStore'
import type { MemberEncuentro } from 'src/types/encuentros'
import AgoraEncuentrosRail from '../components/AgoraEncuentrosRail.vue'
import AgoraPastEncuentros from '../components/AgoraPastEncuentros.vue'
import OlimpoPanel from '../components/OlimpoPanel.vue'

const store = useAgoraStore()
const actions = useEncuentroActions()
const todayBookingStore = useTodayBookingStore()
const consentStore = useCommunityConsentStore()
// El plan 20 usa esta referencia para llevar el foco al título del Olimpo.
const olimpoPanel = ref<InstanceType<typeof OlimpoPanel> | null>(null)

// UI-SPEC Pantalla 5 y DP-23: el punto del botón se apaga una vez por entrada, con la lista bien cargada y sin un
// pop-up de consentimiento encima. Si la carga falla no se marca nada. `markSeen` no toca `upcoming`: los "Nuevo"
// de las tarjetas siguen a la vista mientras el alumno está acá.
// `listFresh`: el store conserva la lista de la visita anterior (`upcomingStatus` ya vale 'ok' al montar); sin esta
// marca el "visto" saldría antes de que el servidor responda esta carga y le quitaría los "Nuevo" (el servidor
// los calcula con la hora del último "visto").
const marked = ref(false)
const listFresh = ref(false)

onMounted(() => {
  void store.loadUpcoming().then((result) => {
    if (result === 'ok') listFresh.value = true
  })
  void store.loadPast()
})

watch(
  [() => store.upcomingStatus, () => consentStore.gate, listFresh],
  ([upcomingStatus, gate, fresh]) => {
    if (
      shouldMarkAgoraSeen({
        upcomingStatus: fresh ? upcomingStatus : 'loading',
        gate,
        marked: marked.value,
      })
    ) {
      marked.value = true
      void store.markSeen()
    }
  },
  { immediate: true },
)

/**
 * "Asisto" o "Lista de espera" desde una tarjeta. Si el servidor respondió (anotado o cupo lleno justo antes)
 * se vuelve a pedir ESA tarjeta y cambia en su lugar: la fila no se recarga, no se reordena ni vuelve al
 * principio (DP-24). Con un error no cambió nada y no hay nada que refrescar.
 */
async function onAttend(e: MemberEncuentro, waitlist: boolean): Promise<void> {
  const outcome = await actions.attend(e, waitlist)
  if (outcome === 'ok' || outcome === 'lleno') await store.refreshEncuentro(e.id)
}

function onReserve(e: MemberEncuentro): void {
  actions.goToReservas(e)
}

function onOpen(id: number): void {
  actions.openEncuentro(id)
}

function onRetry(): void {
  void store.loadUpcoming()
}

onBeforeUnmount(() => {
  actions.cleanup()
})
</script>

<style scoped lang="scss">
.agora-page {
  background-color: transparent; // se ve el fondo del layout
  padding: 16px 0 24px;
}

// Solo para el lector de pantalla: el mismo bloque de reglas que `.novelty-dot__sr`.
.agora-page__sr {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

// Encuentros que ya pasaron: 24 px debajo de lo de arriba y el margen lateral de la pantalla.
.agora-page__past {
  padding: 24px 16px 0;
}
</style>
