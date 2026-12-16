<!-- Sketch 048 (variante D) y 050 (títulos y contexto): la portada de Ágora. Responde "¿qué encuentros vienen y
     cuánta Aura sumé este mes, dónde estoy y quiénes van arriba en mi sede?" con tres secciones en este orden (ENCUENTROS baja al final solo si no hay ningún encuentro a futuro, `encuentrosPlacement`):
     TU RESUMEN (fase 227, D-09 a D-11: la semana desde su viernes y el último mes cerrado para compartir; condicional, si no
     hay nada que compartir ni el título se dibuja y ENCUENTROS queda primero), ENCUENTROS (el más cercano en fecha,
     con la tarjeta de Mi Templo sin su fila de rótulo) y OLIMPO (la tarjeta del mes, un solo botón que abre el
     detalle). Los nombres de las secciones salen de las tarjetas a la página, con un filete; el enlace "Ver los 2"
     vive en el rótulo de ENCUENTROS. Arriba de todo, pegada a la barra, va la línea "Ágora · la plaza de El Templo"
     (es el `<h1>`). Todo lo demás (la lista de 10, las tablas, las sedes, los períodos y los encuentros que ya
     pasaron) está a un toque, en `/agora/olimpo` y `/agora/encuentros`. Esta página tiene la única instancia de las
     acciones de un encuentro y refresca solo la tarjeta tocada. Una sola llamada del Olimpo (la tabla del mes): el
     detalle abre con lo que ya guardó el store. -->
<template>
  <q-page class="agora-page">
    <!-- La línea va AFUERA de la pila y es el primer hijo de la página: sin padding de arriba que la despegue de la barra. -->
    <h1 class="agora-page__ins">
      <i aria-hidden="true" />
      <span>{{ AGORA_TAB_LABEL }} · {{ AGORA_COVER_COPY.tagline }}</span>
      <i aria-hidden="true" />
    </h1>

    <div class="agora-page__stack">
      <template v-for="key in sectionOrder" :key="key">
        <template v-if="key === 'resumen'">
          <section
            v-if="resumenVisible"
            class="agora-page__sec"
            aria-labelledby="agora-sec-resumen"
          >
            <header class="agora-page__head">
              <h2 id="agora-sec-resumen" class="agora-page__title">
                {{ AGORA_COPY.resumenTitle }}
              </h2>
            </header>

            <CardSkeleton
              v-if="resumenSkeleton"
              :height="RESUMEN_SKELETON_PX"
              :radius="16"
              :label="AGORA_COPY.resumenLoading"
            />
            <AgoraPeriodCard
              v-else-if="resumenView && resumenTab"
              :tabs="resumenTabs"
              :selected="resumenTab"
              :view="resumenView"
              :relief="resumenRelief"
              @select="onResumenSelect"
              @share="onResumenShare"
            />
          </section>
        </template>
        <template v-else-if="key === 'encuentros'">
          <section class="agora-page__sec" aria-labelledby="agora-sec-encuentros">
            <header class="agora-page__head">
              <h2 id="agora-sec-encuentros" class="agora-page__title">
                {{ AGORA_COPY.encuentrosTitle }}
              </h2>
              <button
                v-if="encuentrosLink"
                type="button"
                class="agora-page__more"
                :aria-label="encuentrosLink.aria"
                @click="goEncuentros"
              >
                {{ encuentrosLink.text
                }}<q-icon name="chevron_right" size="18px" aria-hidden="true" />
              </button>
            </header>

            <CardSkeleton
              v-if="encuentroState === 'loading'"
              :height="ENCUENTRO_COVER_SKELETON_PX"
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
              :title="AGORA_COVER_COPY.noUpcomingTitle"
              :text="AGORA_COPY.noUpcomingBody"
            />
            <EncuentroCard
              v-else-if="next"
              :encuentro="next.encuentro"
              :is-new="next.isNew"
              :kicker="null"
              :now="todayBookingStore.now"
              :busy="busyId === next.encuentro.id"
              @open="onOpen(next.encuentro.id)"
              @attend="onAttend(next.encuentro, $event)"
              @reserve="onReserve(next.encuentro)"
            />
          </section>
        </template>
        <template v-else-if="key === 'olimpo'">
          <section class="agora-page__sec" aria-labelledby="agora-sec-olimpo">
            <header class="agora-page__head">
              <h2 id="agora-sec-olimpo" class="agora-page__title">{{ AGORA_COPY.olimpoTitle }}</h2>
            </header>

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
          </section>
        </template>
      </template>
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
import { DEFAULT_PIECE_RELIEF } from 'src/modules/share/piece-card-layout'
import { periodPendingPiece } from 'src/modules/share/period-notice'
import type { PeriodKind } from 'src/modules/share/period-notice'
import { useAgoraStore } from 'src/stores/useAgoraStore'
import { useCardHadContentStore } from 'src/stores/useCardHadContentStore'
import { useSharePieceStore } from 'src/stores/useSharePieceStore'
import { useTodayBookingStore } from 'src/stores/useTodayBookingStore'
import { useUserStore } from 'src/stores/useUserStore'
import { parseAgoraDeepLink } from 'src/utils/agora-deep-link'
import {
  COVER_REQUEST,
  buildAgoraCover,
  coverCardState,
  coverEncuentrosLink,
} from 'src/utils/agora-cover'
import { agoraSectionOrder, encuentrosPlacement, upcomingRailState } from 'src/utils/agora-view'
import { ENCUENTRO_CARD_SKELETON_PX } from 'src/utils/encuentro-view'
import {
  AGORA_ENCUENTROS_ROUTE_NAME,
  AGORA_OLIMPO_ROUTE_NAME,
  AGORA_ROUTE_NAME,
} from 'src/utils/nav-tabs'
import { olimpoComboKey, olimpoGateRoute } from 'src/utils/olimpo-view'
import AgoraCoverOlimpo from '../components/AgoraCoverOlimpo.vue'
import AgoraNotice from '../components/AgoraNotice.vue'
import AgoraPeriodCard from '../components/AgoraPeriodCard.vue'
import { useAgoraEncuentroActions } from '../composables/useAgoraEncuentroActions'
import { useAgoraSeen } from '../composables/useAgoraSeen'
import { useSharePeriod } from '../composables/useSharePeriod'
import { initialPeriodTab, periodCardView, periodTabs } from '../utils/agora-period-card'

/** Alto reservado de la tarjeta del Olimpo mientras carga (la de un alumno con puesto, sin desplazar). Sketch 050: 24 px menos que antes (el rótulo y su margen ya no van adentro). */
const COVER_SKELETON_PX = 348
/** Alto de la fila del rótulo de la tarjeta del encuentro (12 de aire arriba + 16 de línea), que la portada no dibuja. */
const ENCUENTRO_HEAD_PX = 28
/** Lo que el cuerpo de la tarjeta suma arriba cuando no hay fila de rótulo (`enc-card--bare`: 12 en vez de 8). */
const ENCUENTRO_BARE_EXTRA_PX = 4
/** Alto reservado del encuentro de la portada mientras carga: la tarjeta de Mi Templo sin la fila del rótulo. */
const ENCUENTRO_COVER_SKELETON_PX =
  ENCUENTRO_CARD_SKELETON_PX - ENCUENTRO_HEAD_PX + ENCUENTRO_BARE_EXTRA_PX
/** Alto reservado de la tarjeta «Tu resumen» mientras carga (UI-SPEC B: 296 px, solo si la última vez hubo tarjeta). */
const RESUMEN_SKELETON_PX = 296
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
const resumen = useSharePeriod()
const cardFlags = useCardHadContentStore()
const pieceStore = useSharePieceStore()

// ── Tu resumen (fase 227, D-09 a D-11) ──────────────────────────────────────

// La semana (desde su viernes) y el último mes cerrado: el servidor decide cuáles son (y si el alumno puede compartir).
// Sin nada que compartir, o con un error al cargar, la sección entera no se dibuja y ENCUENTROS queda primero.
const resumenTab = ref<PeriodKind | null>(null)
// La tarjeta va SIEMPRE con «Las anillas» (Franco, 2026-12-14): antes tomaba el último fondo que el alumno había usado
// al compartir. Esa elección sigue valiendo en la pantalla de compartir, no acá.
const resumenRelief = DEFAULT_PIECE_RELIEF

const resumenTabs = computed<PeriodKind[]>(() => {
  const data = resumen.data.value
  return data ? periodTabs(data) : []
})

const resumenItem = computed(() => {
  const data = resumen.data.value
  const kind = resumenTab.value
  if (!data || !data.eligible || !kind) return null
  return data[kind]
})

const resumenView = computed(() => {
  const data = resumen.data.value
  const kind = resumenTab.value
  const item = resumenItem.value
  if (!data || !data.eligible || !kind || !item) return null
  return periodCardView(kind, item, data.auraPerShare)
})

// El esqueleto reserva lugar SOLO si la última vez que abrió Ágora la tarjeta tenía contenido.
const resumenSkeleton = computed(
  () => resumen.status.value === 'loading' && cardFlags.hadContent('agoraResumen'),
)
const resumenReady = computed(() => resumen.status.value === 'ready' && resumenView.value !== null)
const resumenVisible = computed(() => resumenSkeleton.value || resumenReady.value)

// Al llegar el dato: la pestaña con que abre (no se recuerda entre visitas) y la marca de «tuvo contenido». La marca
// se escribe SOLO tras una respuesta buena: un error no dice que no haya tarjeta.
watch(resumen.status, (status) => {
  if (status !== 'ready') return
  const data = resumen.data.value
  const current = resumenTab.value
  resumenTab.value =
    current !== null && resumenTabs.value.includes(current)
      ? current
      : data
        ? initialPeriodTab(data)
        : null
  cardFlags.record('agoraResumen', resumenTabs.value.length > 0)
})

function onResumenSelect(kind: PeriodKind): void {
  resumenTab.value = kind
}

// Lleva a la pantalla de compartir con la pieza de la pestaña elegida (el mismo camino que la tanda de avisos). La
// página se monta de nuevo al volver y vuelve a pedir el dato: la tarjeta muestra «ya compartido».
function onResumenShare(): void {
  const kind = resumenTab.value
  const item = resumenItem.value
  if (!kind || !item) return
  pieceStore.open(periodPendingPiece(kind, item))
  void router.push({ name: 'compartir' })
}

// ── La tarjeta del Olimpo ───────────────────────────────────────────────────

// Primera visita: una marca guardada en el teléfono. Se lee al entrar y se escribe enseguida: la frase de
// bienvenida queda a la vista durante esta visita y no vuelve a salir.
const firstVisit = ref(false)

// La portada pide UNA sola vez la tabla del mes (sede y período: lo que elige el servidor). La lista de esa
// combinación es la que se dibuja, y es la misma que abre el detalle sin esperar.
const meta = computed(() => store.olimpoMeta)
const selected = computed(() => {
  const sel = store.selection
  return sel && sel.table === COVER_REQUEST.table && sel.period === COVER_REQUEST.period
    ? sel
    : null
})
const boardEntry = computed(() =>
  selected.value ? store.boards[olimpoComboKey(selected.value)] : undefined,
)
const scopeName = computed(
  () => meta.value?.scopes.find((s) => s.key === selected.value?.scope)?.name ?? null,
)
const monthStart = computed(
  () =>
    store.olimpoPeriods[COVER_REQUEST.table]?.find((p) => p.key === COVER_REQUEST.period)?.start ??
    null,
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

const encuentroState = computed(() =>
  upcomingRailState(store.upcomingStatus, store.upcoming.length),
)
// Siempre el más cercano en fecha, como Mi Templo: el servidor manda la lista por fecha, hora e id. Aunque haya
// otro nuevo más adelante, la portada muestra el primero.
const next = computed(() => store.upcoming[0] ?? null)
// Sin ningún encuentro a futuro (y con la respuesta ya en la mano) ENCUENTROS baja al final de la portada; en cualquier
// otro caso (con encuentros, cargando sin dato previo, error) queda en su lugar. El store conserva `ok` y la lista
// entre visitas, así que con dato previo ya decide en el primer dibujo.
const sectionOrder = computed(() =>
  agoraSectionOrder(encuentrosPlacement(store.upcomingStatus, store.upcoming)),
)
const encuentrosLink = computed(() => coverEncuentrosLink(store.upcoming.length, store.past.length))
// Sin encuentro (solo el aviso) la tarjeta del Olimpo crece (el número y las caras crecen con ella).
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
  void resumen.load()
  // Cada entrada a la portada arranca en lo que el servidor elige por defecto (Propuesta 23).
  store.resetOlimpo()
  void store.loadOlimpo(COVER_REQUEST)
  seen.loadList()
  // Hay "Ya pasaron" para el enlace del rótulo ENCUENTROS cuando no hay próximos de más.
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
  resumen.cleanup()
})
</script>

<style scoped lang="scss">
@import 'src/css/quasar.variables.scss';
@import 'src/css/brand';
@import 'src/css/premium-card';

.agora-page {
  display: flex;
  flex-direction: column;
  background-color: transparent; // se ve el fondo del layout
}

// Sketch 050: la línea de la portada sigue el terracota de la barra de arriba y se deshace hacia la página.
// Va PEGADA a la barra, sin ningún espacio claro ni raya: sin padding arriba en la página (la línea es su primer
// hijo y va afuera de la pila), -1 px de margen (como `.mobile-greeting` de MainLayout) y la barra sin sombra en
// esta ruta (`isAgoraCover` en MainLayout). El fondo es un ::before con máscara: el texto no se apaga.
.agora-page__ins {
  @include pd-kicker-light; // Cinzel 700, 0.14em, mayúsculas
  position: relative;
  isolation: isolate;
  display: flex;
  flex: none;
  align-items: flex-start;
  justify-content: center;
  gap: 10px;
  height: 38px;
  margin: -1px 0 -8px;
  padding: 4px 16px 0;
  font-size: 12px;
  line-height: 16px;
  color: $pd-terra-text; // el claro de los textos sobre terracota (el de la tarjeta del Olimpo)
  white-space: nowrap;

  // Los colores del borde de abajo de la barra (su degradé es a 135°): terracota a la izquierda, dorado viejo a la derecha.
  &::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    background: linear-gradient(
      90deg,
      mix($brand-terracotta, $brand-aged-gold, 80%),
      $brand-aged-gold
    );
    mask-image: linear-gradient(
      180deg,
      #000 0%,
      #000 52%,
      rgba(#000, 0.55) 74%,
      rgba(#000, 0.18) 90%,
      transparent 100%
    );
    -webkit-mask-image: linear-gradient(
      180deg,
      #000 0%,
      #000 52%,
      rgba(#000, 0.55) 74%,
      rgba(#000, 0.18) 90%,
      transparent 100%
    );
  }

  // Dos filetes cortos que flanquean el texto, en marfil: se apagan hacia afuera.
  i {
    flex: 1;
    height: 1px;
    margin-top: 8px;
    background: linear-gradient(90deg, transparent, currentColor);
    opacity: 0.55;

    &:last-child {
      transform: scaleX(-1);
    }
  }

  @media (min-width: 412px) {
    height: 44px;
    padding-top: 6px;
  }

  // Escritorio: ahí la barra de arriba no se dibuja en Ágora, así que no hay terracota al que pegarse. La línea
  // queda sobre la página, en tinta, sin banda.
  @media (min-width: 768px) {
    height: 32px;
    margin: 0;
    padding-top: 12px;
    color: $pd-kicker-ink;

    &::before {
      display: none;
    }
  }
}

// La portada: las dos secciones, cada una de su alto. Con poco alto la página se desplaza con el scroll normal
// de `q-page`, y nada se corta. SIN padding de arriba mayor a 10 px en ningún ancho: es el aire entre la línea y el
// primer título, ya descontado el `margin-bottom: -8px` de la línea (que hace que el degradé termine justo donde
// empieza ENCUENTROS).
.agora-page__stack {
  display: flex;
  flex: 1 0 auto;
  flex-direction: column;
  gap: 22px; // entre secciones: mayor que entre título y tarjeta, para que cada título se lea con lo suyo
  padding: 8px 14px 12px;

  @media (min-width: 390px) {
    padding-bottom: 14px;
  }

  @media (min-width: 412px) {
    gap: 24px;
    padding: 10px 16px 16px;
  }
}

// Sección de la portada: el título a 8 px de su tarjeta, como `.profile-section` de Perfil.
.agora-page__sec {
  display: flex;
  flex-direction: column;
  gap: 8px;

  @media (min-width: 412px) {
    gap: 10px;
  }
}

// Título de sección + filete que se apaga a la derecha (el de `agora-cover__lbl`, en terracota) + enlace.
.agora-page__head {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 16px;
  margin: 0 2px;

  &::after {
    content: '';
    order: 1;
    flex: 1;
    height: 1px;
    background: linear-gradient(90deg, rgba($pd-terra-ink, 0.5), rgba($pd-terra-ink, 0.1));
  }
}

// Sobre la PÁGINA va en tinta (terracota no llega a AA ahí): igual que `.profile-title` y `.planes-title`.
.agora-page__title {
  @include mt-block-title;
  margin: 0;
  line-height: 16px;
  color: $pd-ink;
  white-space: nowrap;
}

// "Ver los 2" / "Ya pasaron": el enlace del rótulo ENCUENTROS, a la derecha del filete, con área tocable de 44 px.
.agora-page__more {
  position: relative;
  display: inline-flex;
  order: 2; // después del filete
  align-items: center;
  align-self: center;
  gap: 2px;
  min-height: 16px; // comparte renglón con el título
  margin: -7px 0; // no hace más alto el renglón
  padding: 0 2px;
  border: 0;
  background: none;
  color: $pd-kicker-ink;
  font-family: 'Geologica', sans-serif;
  font-weight: 600;
  font-size: 13px;
  white-space: nowrap;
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
