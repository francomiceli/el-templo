<!-- Sketch 048: el detalle del Olimpo (`/agora/olimpo`), a un toque de la portada. Aloja `OlimpoPanel` tal cual:
     la lista de 10, las tres tablas, las sedes, los períodos y la "i". Al llegar desde la portada abre en la tabla
     del mes, la sede del alumno y el período actual (lo que ya guardó el store: no hace otro pedido). Fase 221
     D-20: el aviso del lunes abre acá directo, en la tabla de la semana, la semana pasada y todas las sedes. El
     título de la pantalla existe solo para el lector de pantalla. -->
<template>
  <q-page class="agora-detail">
    <h1 class="agora-detail__sr">{{ AGORA_TAB_LABEL }}</h1>
    <AgoraDetailHeader />
    <OlimpoPanel ref="olimpoPanel" :initial="initial" />
  </q-page>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { AGORA_TAB_LABEL } from 'src/constants/oraculo-copy'
import { useAgoraStore } from 'src/stores/useAgoraStore'
import { parseAgoraDeepLink } from 'src/utils/agora-deep-link'
import { COVER_REQUEST } from 'src/utils/agora-cover'
import { AGORA_OLIMPO_ROUTE_NAME } from 'src/utils/nav-tabs'
import { olimpoComboKey } from 'src/utils/olimpo-view'
import AgoraDetailHeader from '../components/AgoraDetailHeader.vue'
import OlimpoPanel from '../components/OlimpoPanel.vue'

const store = useAgoraStore()
const route = useRoute()
const router = useRouter()
const olimpoPanel = ref<InstanceType<typeof OlimpoPanel> | null>(null)

// Fase 221 plan 20 (D-20, Propuesta 14, D-29, DP-29): al llegar por el aviso del lunes, el Olimpo se abre en la
// tabla semanal, la semana pasada y todas las sedes, que es donde vale el puesto que el aviso anuncia. La dirección
// se valida acá (`parseAgoraDeepLink`: cualquier cosa rara da `null`); el servidor valida igual la sede y el acceso,
// y si el alumno ya no puede ver el Olimpo, el panel dibuja su cartel.
const deepLink = parseAgoraDeepLink(route.query)

// Sin aviso: lo que dejó la portada (la tabla del mes, la sede del alumno, este mes). Si el store está vacío (se
// entró directo a esta dirección) se pide eso mismo: el servidor elige la sede.
const initial = deepLink
  ? { table: deepLink.table, period: deepLink.period, scope: deepLink.scope }
  : store.selection
    ? null
    : COVER_REQUEST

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

/** Lleva el foco al título "Olimpo" cuando la combinación que pidió el aviso terminó de cargar. Sin desplazar. */
async function applyDeepLinkLanding(): Promise<void> {
  await olimpoSettled()
  await nextTick()
  olimpoPanel.value?.focusTitle()
}

// El aviso tocado estando ya en esta pantalla: no se monta de nuevo, así que se mira la query. El alumno pudo dejar
// elegida otra tabla (incluida la mensual): el puesto del aviso vale en la semanal, se vuelve a pedir.
watch(
  () => route.query,
  (query) => {
    const link = parseAgoraDeepLink(query)
    if (!link) return
    void store.loadOlimpo({ table: link.table, period: link.period, scope: link.scope })
    void applyDeepLinkLanding()
    void router.replace({ name: AGORA_OLIMPO_ROUTE_NAME, query: {} })
  },
)

onMounted(() => {
  // El panel (hijo) ya montó y pidió el Olimpo con `initial`: acá solo se lleva el foco y se limpia la dirección.
  if (deepLink) void applyDeepLinkLanding()
  if (Object.keys(route.query).length > 0)
    void router.replace({ name: AGORA_OLIMPO_ROUTE_NAME, query: {} })
})

onBeforeUnmount(() => {
  stopSettledWatch?.()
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
</style>
