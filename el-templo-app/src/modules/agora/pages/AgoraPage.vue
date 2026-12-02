<!-- Fase 221 (D-28, COM-07): Ágora. Orden fijo de las tres secciones: Encuentros, Olimpo y Encuentros que ya
     pasaron; no se reordena según la situación del alumno. El título de la pantalla existe solo para el lector
     de pantalla (los visibles son los de cada sección). Esta página tiene la única instancia de las acciones
     de un encuentro (anotarse, ir a Reservas, abrir) y refresca solo la tarjeta tocada. -->
<template>
  <q-page class="agora-page">
    <h1 class="agora-page__sr">{{ AGORA_TAB_LABEL }}</h1>

    <AgoraEncuentrosRail
      :now="todayBookingStore.now"
      :busy-id="busyId"
      @attend="onAttend"
      @reserve="onReserve"
      @open="onOpen"
      @retry="onRetry"
    />

    <OlimpoPanel ref="olimpoPanel" :initial="olimpoInitial" />

    <div v-if="store.past.length > 0" class="agora-page__past">
      <AgoraPastEncuentros :items="store.past" />
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { AGORA_TAB_LABEL } from 'src/constants/oraculo-copy'
import { useEncuentroActions } from 'src/composables/useEncuentroActions'
import { useAgoraStore } from 'src/stores/useAgoraStore'
import { useCommunityConsentStore } from 'src/stores/useCommunityConsentStore'
import { parseAgoraDeepLink } from 'src/utils/agora-deep-link'
import { shouldMarkAgoraSeen } from 'src/utils/agora-view'
import { olimpoComboKey } from 'src/utils/olimpo-view'
import { AGORA_ROUTE_NAME } from 'src/utils/nav-tabs'
import { prefersReducedMotion } from 'src/utils/reduced-motion'
import { useTodayBookingStore } from 'src/stores/useTodayBookingStore'
import type { MemberEncuentro } from 'src/types/encuentros'
import AgoraEncuentrosRail from '../components/AgoraEncuentrosRail.vue'
import AgoraPastEncuentros from '../components/AgoraPastEncuentros.vue'
import OlimpoPanel from '../components/OlimpoPanel.vue'

const store = useAgoraStore()
const actions = useEncuentroActions()
// Sketch 047: el pedido ya respondió pero la tarjeta todavía no se refrescó. La tarjeta se ve "ocupada"
// hasta entonces: si no, el botón creería que el pedido falló (terminó sin "vas") y devolvería la ficha.
const refreshingId = ref<number | null>(null)
const busyId = computed(() => actions.busyId.value ?? refreshingId.value)
const todayBookingStore = useTodayBookingStore()
const consentStore = useCommunityConsentStore()
const route = useRoute()
const router = useRouter()
// Referencia para llevar el foco al título del Olimpo (aviso del lunes, plan 20).
const olimpoPanel = ref<InstanceType<typeof OlimpoPanel> | null>(null)

// Fase 221 plan 20 (D-20, Propuesta 14, D-29, DP-29): al llegar por el aviso del lunes, el Olimpo se abre en la tabla
// semanal, la semana pasada y todas las sedes, que es donde vale el puesto que el aviso anuncia. La dirección se
// valida acá (`parseAgoraDeepLink`: cualquier cosa rara da `null`); el servidor valida igual la sede y el acceso, y si
// el alumno ya no puede ver el Olimpo, el panel dibuja su cartel.
const deepLink = parseAgoraDeepLink(route.query)
const olimpoInitial = deepLink
  ? { table: deepLink.table, period: deepLink.period, scope: deepLink.scope }
  : null

/** El título del Olimpo existe siempre (también arriba del cartel): es el destino del salto. */
const OLIMPO_TITLE_ID = 'agora-olimpo'
let stopSettledWatch: (() => void) | null = null

/** El panel ya recibió su respuesta (lista, error o cartel) y no hay una lista pedida a medias. */
function isOlimpoSettled(): boolean {
  if (store.olimpoMeta === null) return store.olimpoStatus === 'error'
  const selected = store.selection
  if (selected === null) return true
  return store.boards[olimpoComboKey(selected)]?.status !== 'loading'
}

function olimpoSettled(): Promise<void> {
  stopSettledWatch?.()
  return new Promise((resolve) => {
    if (isOlimpoSettled()) {
      resolve()
      return
    }
    stopSettledWatch = watch(isOlimpoSettled, (done) => {
      if (!done) return
      stopSettledWatch?.()
      stopSettledWatch = null
      resolve()
    })
  })
}

/**
 * Baja hasta el título "Olimpo" y le pasa el foco, cuando la combinación que pidió el aviso terminó de cargar.
 * Sin medir nada (`scrollIntoView` no escribe estado, T-221-80); con "reducir movimiento" salta sin animar.
 */
async function applyDeepLinkLanding(): Promise<void> {
  await olimpoSettled()
  await nextTick()
  document
    .getElementById(OLIMPO_TITLE_ID)
    ?.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
  olimpoPanel.value?.focusTitle()
}

// El aviso tocado estando ya en Ágora: la página no se monta de nuevo, así que se mira la query. El alumno pudo
// dejar elegida otra tabla (incluida la mensual): el puesto del aviso vale en la semanal, se vuelve a pedir.
watch(
  () => route.query,
  (query) => {
    const link = parseAgoraDeepLink(query)
    if (!link) return
    void store.loadOlimpo({ table: link.table, period: link.period, scope: link.scope })
    void applyDeepLinkLanding()
    void router.replace({ name: AGORA_ROUTE_NAME, query: {} })
  },
)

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
  // El panel (hijo) ya montó y pidió el Olimpo con `initial`: acá solo se baja hasta él y se limpia la dirección.
  if (deepLink) void applyDeepLinkLanding()
  if (Object.keys(route.query).length > 0)
    void router.replace({ name: AGORA_ROUTE_NAME, query: {} })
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
  refreshingId.value = e.id
  try {
    const outcome = await actions.attend(e, waitlist)
    if (outcome === 'ok' || outcome === 'lleno') await store.refreshEncuentro(e.id)
  } finally {
    if (refreshingId.value === e.id) refreshingId.value = null
  }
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
  stopSettledWatch?.()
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
