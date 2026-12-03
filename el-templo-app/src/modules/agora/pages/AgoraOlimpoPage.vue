<!-- Sketch 048 y 051: el detalle del Olimpo (`/agora/olimpo`), a un toque de la portada. Fondo propio: el terracota de
     la tarjeta de Sunión hecho pantalla (la misma foto y el mismo velo, recortados arriba). Aloja `OlimpoPanel` (los
     dos selectores, el podio, la lista y tu fila pegada abajo) y pone la sede en un botón arriba a la derecha. Al llegar
     desde la portada abre con lo que ya guardó el store: no hace otro pedido. Fase 221 D-20: el aviso del lunes abre acá
     directo, en la tabla de la semana y todas las sedes, con la pieza quieta "Así terminó la semana pasada" primero.
     El título de la pantalla existe solo para el lector de pantalla. -->
<template>
  <q-page class="agora-detail">
    <div class="agora-detail__clip" aria-hidden="true">
      <span class="agora-detail__photo" />
      <span class="agora-detail__veil" />
    </div>
    <h1 class="agora-detail__sr">{{ AGORA_TAB_LABEL }}</h1>
    <AgoraDetailHeader tone="terra">
      <template #end>
        <OlimpoScopes :scopes="scopes" :selected="selectedScope" @select="onScope" />
      </template>
    </AgoraDetailHeader>
    <OlimpoPanel ref="olimpoPanel" :initial="initial" :closed-first="closedFirst" />
  </q-page>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { AGORA_TAB_LABEL } from 'src/constants/oraculo-copy'
import { useAgoraStore } from 'src/stores/useAgoraStore'
import { parseAgoraDeepLink } from 'src/utils/agora-deep-link'
import { COVER_REQUEST } from 'src/utils/agora-cover'
import { AGORA_OLIMPO_ROUTE_NAME } from 'src/utils/nav-tabs'
import { olimpoComboKey } from 'src/utils/olimpo-view'
import type { OlimpoSelection } from 'src/types/agora'
import AgoraDetailHeader from '../components/AgoraDetailHeader.vue'
import OlimpoPanel from '../components/OlimpoPanel.vue'
import OlimpoScopes from '../components/OlimpoScopes.vue'

const store = useAgoraStore()
const route = useRoute()
const router = useRouter()
const olimpoPanel = ref<InstanceType<typeof OlimpoPanel> | null>(null)

// Fase 221 plan 20 (D-20, Propuesta 14, D-29, DP-29) y sketch 051: al llegar por el aviso del lunes, el Olimpo se abre
// en la tabla semanal y todas las sedes, y la pieza quieta "Así terminó la semana pasada" va primero con el puesto que
// el aviso anuncia (`closedFirst`). La tabla en curso es la de ESTA semana: ya no se navega hacia atrás en el tiempo.
// La dirección se valida acá (`parseAgoraDeepLink`: cualquier cosa rara da `null`); el servidor valida igual la sede y
// el acceso, y si la persona ya no puede ver el Olimpo, el panel dibuja su cartel.
const deepLink = parseAgoraDeepLink(route.query)

// Sin aviso: lo que dejó la portada (la tabla del mes, la sede de la persona, este mes). Si el store está vacío (se
// entró directo a esta dirección) se pide eso mismo: el servidor elige la sede.
const initial = ref<Partial<OlimpoSelection> | null>(
  deepLink
    ? { table: deepLink.table, period: 'esta', scope: deepLink.scope }
    : store.selection
      ? null
      : COVER_REQUEST,
)
const closedFirst = ref(deepLink?.period === 'pasada')

// La sede vive en el botón de arriba: sale de lo que mandó el servidor y no se pide hasta que llegó.
const scopes = computed(() => store.olimpoMeta?.scopes ?? [])
const selectedScope = computed(() => store.selection?.scope ?? '')

function onScope(key: string): void {
  void store.loadOlimpo({ scope: key, period: 'esta' })
}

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

/** Lleva el foco al título de la pieza quieta (o al "Olimpo" oculto) cuando lo que pidió el aviso terminó de cargar. */
async function applyDeepLinkLanding(): Promise<void> {
  await olimpoSettled()
  await nextTick()
  olimpoPanel.value?.focusTitle()
}

// El aviso tocado estando ya en esta pantalla: no se monta de nuevo, así que se mira la query. Pudo haber quedado
// elegida otra tabla (incluida la mensual): el puesto del aviso vale en la semanal, se vuelve a pedir.
watch(
  () => route.query,
  (query) => {
    const link = parseAgoraDeepLink(query)
    if (!link) return
    initial.value = { table: link.table, period: 'esta', scope: link.scope }
    closedFirst.value = link.period === 'pasada'
    void store.loadOlimpo({ table: link.table, period: 'esta', scope: link.scope })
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
@import 'src/css/premium-card';

// El terracota como página (sketch 051). La foto y el velo son los de la tarjeta de la portada (`agora-cover__photo` y
// `__veil`), en un bloque de 430 px recortado arriba; el velo es un poco más cerrado que el de la tarjeta (con el de la
// tarjeta la bajada daba 4,55:1 a 412). Texto encima: $pd-terra-text 5,7:1 o más.
.agora-detail {
  position: relative;
  padding: 8px 0 24px;
  background: linear-gradient(
    180deg,
    $pd-terra-page-a 0,
    $pd-terra-page-b 420px,
    $pd-terra-page-c 100%
  );
  isolation: isolate;

  &__clip {
    position: absolute;
    top: 0;
    right: 0;
    left: 0;
    z-index: -1;
    height: 430px;
    overflow: hidden;
    pointer-events: none;
  }

  &__photo {
    position: absolute;
    inset: 0;
    background: url('/agora-olimpo.webp') 22% 38% / cover no-repeat;
    filter: sepia(0.55) saturate(0.7) contrast(1.05);
    transform: scale(1.5);
    transform-origin: 22% 38%;
  }

  &__veil {
    position: absolute;
    inset: 0;
    background: linear-gradient(
      180deg,
      rgba(120, 65, 38, 0.93) 0%,
      rgba(112, 60, 34, 0.89) 45%,
      rgba(109, 58, 33, 0.96) 86%,
      #6d3a21 100%
    );
  }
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
