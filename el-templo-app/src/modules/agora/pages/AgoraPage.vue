<!-- Sketch 048 (variante D): la portada de Ágora. Responde "¿cuánta Aura sumé este mes, dónde estoy y quiénes van arriba
     en mi sede?" con dos piezas, en este orden fijo: la tarjeta del Olimpo del mes (un solo botón que abre el
     detalle) y el próximo encuentro (la tarjeta de Mi Templo, el más cercano en fecha). Debajo, un enlace a todos
     los encuentros. Todo lo demás (la lista de 10, las tablas, las sedes, los períodos y los encuentros que ya
     pasaron) está a un toque, en `/agora/olimpo` y `/agora/encuentros`. El título de la pantalla existe solo para el
     lector de pantalla. Esta página tiene la única instancia de las acciones de un encuentro y refresca solo la
     tarjeta tocada. Una sola llamada del Olimpo (la tabla del mes): el detalle abre con lo que ya guardó el store. -->
<template>
  <q-page class="agora-page">
    <h1 class="agora-page__sr">{{ AGORA_TAB_LABEL }}</h1>

    <div class="agora-page__stack">
      <CardSkeleton
        v-if="coverState === 'loading'"
        :height="COVER_SKELETON_PX"
        :radius="21"
        :label="AGORA_COVER_COPY.loading"
      />
      <AgoraNotice
        v-else-if="coverState === 'error'"
        :text="AGORA_COPY.olimpoLoadError"
        :retry-label="ENCUENTROS_COPY.retry"
        @retry="onRetryOlimpo"
      />
      <AgoraCoverOlimpo v-else-if="cover" :view="cover" :tall="tall" @open="onOpenCover" />

      <CardSkeleton
        v-if="encuentroState === 'loading'"
        :height="ENCUENTRO_CARD_SKELETON_PX"
        :radius="16"
        :label="AGORA_COPY.encuentrosLoading"
      />
      <AgoraNotice
        v-else-if="encuentroState === 'error'"
        :text="AGORA_COPY.encuentrosLoadError"
        :retry-label="ENCUENTROS_COPY.retry"
        @retry="onRetryEncuentros"
      />
      <AgoraNotice
        v-else-if="encuentroState === 'empty'"
        :title="AGORA_COPY.noUpcomingTitle"
        :text="AGORA_COPY.noUpcomingBody"
      />
      <EncuentroCard
        v-else-if="next"
        :encuentro="next.encuentro"
        :is-new="next.isNew"
        :kicker="ENCUENTROS_COPY.kicker"
        :now="todayBookingStore.now"
        :busy="busyId === next.encuentro.id"
        @open="onOpen(next.encuentro.id)"
        @attend="onAttend(next.encuentro, $event)"
        @reserve="onReserve(next.encuentro)"
      />

      <button v-if="encuentrosLink" type="button" class="agora-page__more" @click="goEncuentros">
        {{ encuentrosLink.text }}<q-icon name="chevron_right" size="18px" aria-hidden="true" />
      </button>
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import CardSkeleton from 'src/components/CardSkeleton.vue'
import EncuentroCard from 'src/modules/progression/components/EncuentroCard.vue'
import { useTipsSeenStorage } from 'src/composables/useTipsSeenStorage'
import { AGORA_COPY, AGORA_COVER_COPY } from 'src/constants/agora-copy'
import { ENCUENTROS_COPY } from 'src/constants/encuentros-copy'
import { AGORA_TAB_LABEL } from 'src/constants/oraculo-copy'
import { useAgoraStore } from 'src/stores/useAgoraStore'
import { useTodayBookingStore } from 'src/stores/useTodayBookingStore'
import { useUserStore } from 'src/stores/useUserStore'
import { parseAgoraDeepLink } from 'src/utils/agora-deep-link'
import {
  COVER_REQUEST,
  buildAgoraCover,
  coverCardState,
  coverEncuentrosLink,
} from 'src/utils/agora-cover'
import { upcomingRailState } from 'src/utils/agora-view'
import { ENCUENTRO_CARD_SKELETON_PX } from 'src/utils/encuentro-view'
import {
  AGORA_ENCUENTROS_ROUTE_NAME,
  AGORA_OLIMPO_ROUTE_NAME,
  AGORA_ROUTE_NAME,
} from 'src/utils/nav-tabs'
import { olimpoComboKey, olimpoGateRoute } from 'src/utils/olimpo-view'
import AgoraCoverOlimpo from '../components/AgoraCoverOlimpo.vue'
import AgoraNotice from '../components/AgoraNotice.vue'
import { useAgoraEncuentroActions } from '../composables/useAgoraEncuentroActions'
import { useAgoraSeen } from '../composables/useAgoraSeen'

/** Alto reservado de la tarjeta del Olimpo mientras carga (la de un alumno con puesto, sin desplazar). */
const COVER_SKELETON_PX = 372
/** La marca de "ya abrió la portada" en este teléfono (primera visita). */
const FIRST_VISIT_TIP = 'agora-portada'

const store = useAgoraStore()
const todayBookingStore = useTodayBookingStore()
const userStore = useUserStore()
const tips = useTipsSeenStorage()
const route = useRoute()
const router = useRouter()
const { busyId, onAttend, onReserve, onOpen, cleanup } = useAgoraEncuentroActions()
const seen = useAgoraSeen()

// ── La tarjeta del Olimpo ───────────────────────────────────────────────────

// Primera visita: una marca guardada en el teléfono. Se lee al entrar y se escribe enseguida: la frase de
// bienvenida queda a la vista durante esta visita y no vuelve a salir.
const firstVisit = ref(false)

// La portada pide UNA sola vez la tabla del mes (sede y período: lo que elige el servidor). La lista de esa
// combinación es la que se dibuja, y es la misma que abre el detalle sin esperar.
const meta = computed(() => store.olimpoMeta)
const selected = computed(() => {
  const sel = store.selection
  return sel && sel.table === COVER_REQUEST.table && sel.period === COVER_REQUEST.period ? sel : null
})
const boardEntry = computed(() => (selected.value ? store.boards[olimpoComboKey(selected.value)] : undefined))
const scopeName = computed(
  () => meta.value?.scopes.find((s) => s.key === selected.value?.scope)?.name ?? null,
)
const monthStart = computed(
  () => store.olimpoPeriods[COVER_REQUEST.table]?.find((p) => p.key === COVER_REQUEST.period)?.start ?? null,
)

const cover = computed(() => {
  const current = meta.value
  if (!current) return null
  return buildAgoraCover({
    access: current.access,
    board: boardEntry.value?.status === 'ok' ? boardEntry.value.data : null,
    scopeName: scopeName.value,
    monthStart: monthStart.value,
    firstVisit: firstVisit.value,
  })
})

const coverState = computed(() =>
  coverCardState({
    view: cover.value,
    metaLoaded: meta.value !== null,
    olimpoStatus: store.olimpoStatus,
    boardStatus: boardEntry.value?.status,
  }),
)

function onOpenCover(action: 'olimpo' | 'perfil' | 'planes'): void {
  if (action === 'olimpo') void router.push({ name: AGORA_OLIMPO_ROUTE_NAME })
  else void router.push(olimpoGateRoute(action))
}

function onRetryOlimpo(): void {
  void store.loadOlimpo(COVER_REQUEST)
}

// ── El próximo encuentro ────────────────────────────────────────────────────

const encuentroState = computed(() => upcomingRailState(store.upcomingStatus, store.upcoming.length))
// Siempre el más cercano en fecha, como Mi Templo: el servidor manda la lista por fecha, hora e id. Aunque haya
// otro "Nuevo" más adelante, la portada muestra el primero.
const next = computed(() => store.upcoming[0] ?? null)
const encuentrosLink = computed(() => coverEncuentrosLink(store.upcoming.length, store.past.length))
// Sin encuentro debajo la tarjeta del Olimpo crece (el número y las caras crecen con ella).
const tall = computed(() => encuentroState.value === 'empty')

function goEncuentros(): void {
  void router.push({ name: AGORA_ENCUENTROS_ROUTE_NAME })
}

function onRetryEncuentros(): void {
  seen.loadList()
}

// ── Entrada ─────────────────────────────────────────────────────────────────

// El aviso del lunes tocado estando ya en la portada: la página no se monta de nuevo, así que se mira la query y
// se pasa al detalle del Olimpo, que sabe abrirse en la semana pasada y todas las sedes. (Si se entra desde afuera
// con esa dirección, la ruta ya redirige antes de montar la portada.)
watch(
  () => route.query,
  (query) => {
    if (parseAgoraDeepLink(query)) {
      void router.replace({ name: AGORA_OLIMPO_ROUTE_NAME, query: { ...route.query } })
    }
  },
)

onMounted(() => {
  // Cada entrada a la portada arranca en lo que el servidor elige por defecto (Propuesta 23).
  store.resetOlimpo()
  void store.loadOlimpo(COVER_REQUEST)
  seen.loadList()
  // Hay "Encuentros que ya pasaron" para el enlace de debajo cuando no hay próximos.
  void store.loadPast()
  const userId = userStore.profile?.id
  if (userId) {
    void tips.hasSeen(userId, FIRST_VISIT_TIP).then((already) => {
      if (already) return
      firstVisit.value = true
      void tips.markSeen(userId, FIRST_VISIT_TIP)
    })
  }
  if (Object.keys(route.query).length > 0 && !parseAgoraDeepLink(route.query)) {
    void router.replace({ name: AGORA_ROUTE_NAME, query: {} })
  }
})

onBeforeUnmount(() => {
  cleanup()
})
</script>

<style scoped lang="scss">
@import 'src/css/quasar.variables.scss';
@import 'src/css/premium-card';

.agora-page {
  display: flex;
  flex-direction: column;
  background-color: transparent; // se ve el fondo del layout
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

// La tarjeta del Olimpo crece para llenar la pantalla cuando sobra alto y nunca se achica por debajo de su
// contenido: con poco alto la página se desplaza con el scroll normal de `q-page`, y nada se corta.
.agora-page__stack {
  display: flex;
  flex: 1 0 auto;
  flex-direction: column;
  gap: 8px;
  padding: 14px;

  // Teléfonos angostos (360): el botón de anotarse baja a un renglón propio; con menos aire la pantalla entra sin desplazar.
  @media (max-width: 389px) {
    gap: 6px;
    padding: 12px 14px 8px;
  }

  @media (min-width: 412px) {
    gap: 12px;
    padding: 16px;
  }
}

// "Ver los 2 encuentros" / "Encuentros que ya pasaron": un enlace a la derecha, con área tocable de 44 px.
.agora-page__more {
  position: relative;
  display: inline-flex;
  align-items: center;
  align-self: flex-end;
  gap: 2px;
  min-height: 30px;
  margin: 0;
  padding: 0 2px;
  border: 0;
  background: none;
  color: $pd-kicker-ink;
  font-family: 'Geologica', sans-serif;
  font-weight: 600;
  font-size: 13px;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;

  &::after {
    content: '';
    position: absolute;
    top: 50%;
    right: -8px;
    left: -8px;
    height: 44px;
    transform: translateY(-50%);
  }

  &:focus-visible {
    outline: 2px solid $pd-terra-ink;
    outline-offset: 2px;
  }
}
</style>
