<!-- Sketch 048: la lista de encuentros (`/agora/encuentros`), a un toque de la portada: todos los próximos, uno
     debajo del otro, y los que ya pasaron. Con la lista que ya cargó la portada no vuelve a pedirla (hacerlo le
     quitaría los "Nuevo"); si se entró directo a esta dirección la pide. Esta página tiene la única instancia de las
     acciones de un encuentro (anotarse, ir a Reservas, abrir) y refresca solo la tarjeta tocada. El título de la
     pantalla existe solo para el lector de pantalla. -->
<template>
  <q-page class="agora-detail">
    <h1 class="agora-detail__sr">{{ AGORA_TAB_LABEL }}</h1>
    <AgoraDetailHeader />

    <AgoraEncuentrosRail
      vertical
      :now="todayBookingStore.now"
      :busy-id="busyId"
      @attend="onAttend"
      @reserve="onReserve"
      @open="onOpen"
      @retry="onRetry"
    />

    <div v-if="store.past.length > 0" class="agora-detail__past">
      <AgoraPastEncuentros :items="store.past" />
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import { AGORA_TAB_LABEL } from 'src/constants/oraculo-copy'
import { useAgoraStore } from 'src/stores/useAgoraStore'
import { useTodayBookingStore } from 'src/stores/useTodayBookingStore'
import AgoraDetailHeader from '../components/AgoraDetailHeader.vue'
import AgoraEncuentrosRail from '../components/AgoraEncuentrosRail.vue'
import AgoraPastEncuentros from '../components/AgoraPastEncuentros.vue'
import { useAgoraEncuentroActions } from '../composables/useAgoraEncuentroActions'
import { useAgoraSeen } from '../composables/useAgoraSeen'

const store = useAgoraStore()
const todayBookingStore = useTodayBookingStore()
const { busyId, onAttend, onReserve, onOpen, cleanup } = useAgoraEncuentroActions()
// Solo marca "visto" si la portada no lo hizo (se entró directo a esta dirección y quedan encuentros sin ver).
const seen = useAgoraSeen({ requireUnseen: true })

function onRetry(): void {
  seen.loadList()
}

onMounted(() => {
  seen.loadList(true)
  void store.loadPast()
})

onBeforeUnmount(() => {
  cleanup()
})
</script>

<style scoped lang="scss">
.agora-detail {
  background-color: transparent; // se ve el fondo del layout
  padding: 16px 0 24px;
}

// Solo para el lector de pantalla: el mismo bloque de reglas que `.novelty-dot__sr`.
.agora-detail__sr {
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
.agora-detail__past {
  padding: 24px 16px 0;
}
</style>
