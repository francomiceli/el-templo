<template>
  <q-page class="mi-templo">
    <!-- Fase 203 (C-6, D-16): la página nunca se reemplaza entera por un loader ni por una pantalla
         de error. Cada card reserva su lugar (esqueleto) o degrada sola; un fallo de stats solo se
         avisa con el toast de `fetchStats`.
         Orden fijo de la pila (fase 199, D-02):
         card de hoy → El comienzo (fase 222.1) → Próximo encuentro (fase 219) → Tu 2026 → Novedades → Registro del día → Patrocinadores →
         Evaluación de nivel (si aplica) → Para vos → Frase del día. El saludo vive en el layout. -->
    <div
      class="mi-templo__content"
      :class="{ 'mi-templo__content--fab': todayBookingStore.fabVisible }"
    >
      <!-- Notification Permission Banner (per D-24): arriba de todo -->
      <PermissionBanner />

      <!-- Card de hoy (D-01/D-03, variante A'): la acción del día arriba de todo. Reemplaza a las
           4 cards viejas (sesión, clase reservada, estado sin sesión y programa). Solo pinta el modelo de resolveTodayCard. -->
      <TodayCard
        :model="todayCard"
        :gift="todayGift"
        @open-program="programSheetOpen = true"
        @open-gift="giftSheetOpen = true"
      />

      <!-- Fase 224 (D-12): quien no tiene membresía puede escribir el código de una invitación. Va FUERA de la
           card (admite un solo link y tiene alto fijo) y depende solo de `todayCard.kind`, que ya está resuelto
           cuando se pinta la card: no agrega esqueletos ni cargas. Las reglas de quién puede ser invitado las
           aplica el servidor en Activar. -->
      <q-btn
        v-if="showInvitationCodeEntry(todayCard.kind)"
        flat
        no-caps
        dense
        class="mi-templo__code-link"
        label="Tengo un código de invitación"
        data-test="invitation-code-link"
        @click="invitationCodeOpen = true"
      />
      <InvitationCodeDialog v-model="invitationCodeOpen" />

      <!-- El comienzo (fase 222.1, D-01, DP-9): entre la card de hoy y el próximo encuentro. Reserva el lugar
           con esqueleto solo si la última vez hubo tarjeta. Quien no es elegible o ya la cerró no ve nada,
           ni esqueleto. "Leer" abre la sección que le toca (visor de la Guía, ficha de Tus músculos o marca). -->
      <!-- Fase 228 (plan 19, T-07, F8): Tu camino, en el lugar de El comienzo para quien va por el camino nuevo.
           Nunca están las dos: `pickMiTemploCaminoCard` elige una o ninguna. Con el estado del camino sin
           cargar, caído o con forma rara no se ve ninguna tarjeta nueva y Mi Templo se dibuja igual. -->
      <CardSkeleton
        v-if="slots.camino === 'skeleton'"
        :height="CAMINO_CARD_SKELETON_PX"
        :radius="20"
        :label="CAMINO_CARD_COPY.loadingCard"
      />
      <CaminoCard
        v-else-if="slots.camino === 'content' && caminoView"
        :model="caminoView"
        @open="onOpenCaminoStep"
      />

      <CardSkeleton
        v-if="slots.comienzo === 'skeleton'"
        :height="COMIENZO_CARD_SKELETON_PX"
        :radius="20"
        :label="COMIENZO_CARD_COPY.loadingCard"
      />
      <ComienzoCard
        v-else-if="slots.comienzo === 'content' && comienzoView"
        :model="comienzoView"
        @read="onReadComienzo"
      />

      <!-- Próximo encuentro (fase 219, D-20): el más cercano que todavía no empezó, justo debajo de
           la card de hoy y arriba de Novedades (2026-12-03, pedido de Franco).
           Sin encuentros o con la carga fallida no aparece nada. Reserva el lugar con esqueleto solo si
           la última vez hubo tarjeta. "Voy" anota de un toque; el resto de la tarjeta abre la página. -->
      <CardSkeleton
        v-if="slots.encuentro === 'skeleton'"
        :height="ENCUENTRO_CARD_SKELETON_PX"
        :radius="16"
        :label="ENCUENTROS_COPY.loadingCard"
      />
      <EncuentroCard
        v-else-if="slots.encuentro === 'content' && encuentrosStore.next"
        :encuentro="encuentrosStore.next"
        :kicker="ENCUENTROS_COPY.kicker"
        :now="todayBookingStore.now"
        :busy="encuentroActions.busyId.value === encuentrosStore.next.id"
        @open="onOpenEncuentro"
        @attend="onAttendEncuentro"
        @reserve="onReserveEncuentro"
      />

      <!-- Fase 225 (plan 10) + sketch 060: «Tu 2026», la entrada al resumen del año, mientras el alumno sea
           elegible (lo decide la API). Franco, 2026-12-21: va DEBAJO del próximo encuentro (antes estaba
           justo debajo de la card de hoy, 2026-12-12). Como está arriba en la pila, reserva su lugar con
           esqueleto si la última vez hubo entrada (fase 203): sin eso empujaba la pila al cargar. Quien no es elegible no ve nada, ni esqueleto. -->
      <CardSkeleton
        v-if="slots.mi2026 === 'skeleton'"
        :height="YEAR_ENTRY_HEIGHT_PX"
        :radius="YEAR_ENTRY_RADIUS_PX"
        :label="YEAR_SCREEN_COPY.entry.loading"
      />
      <Mi2026Entry
        v-else-if="slots.mi2026 === 'content' && yearEntryStore.model"
        :model="yearEntryStore.model"
      />

      <!-- Novedades (D-08): mismo diseño del sketch 004, debajo del próximo encuentro.
           Sin novedades no renderiza nada (L50) y es fail-open (D-12). Fase 203 (D-02): reserva el
           lugar con esqueleto solo si la última vez tuvo novedades. -->
      <CardSkeleton
        v-if="slots.novedades === 'skeleton'"
        :height="NOVEDADES_SKELETON_PX"
        :radius="16"
        label="Cargando novedades"
      />
      <NovedadesCard v-else-if="slots.novedades === 'content'" />

      <!-- Registro del día (D-07): una pregunta por vez, colapsa a una línea. Se oculta
           para quien nunca tuvo plan (sin-plan-nunca), como el sketch. -->
      <CardSkeleton
        v-if="slots.checkIn === 'skeleton'"
        :height="CHECKIN_SKELETON_PX"
        :radius="16"
        label="Cargando el registro del día"
      />
      <CheckInPanel
        v-else-if="slots.checkIn === 'content'"
        :questions="orderedCheckIns"
        :answers="progressionStore.checkInState?.answers ?? emptyAnswers"
        :save="handleCheckInSubmit"
      />

      <!-- Patrocinadores (D-20/D-23): carrusel de marcas por país, a sangre y sin título.
           Sin marcas no renderiza nada (L50). El tap abre la hoja de detalle (abajo). -->
      <CardSkeleton
        v-if="slots.sponsors === 'skeleton'"
        :height="SPONSORS_SKELETON_PX"
        :radius="16"
        label="Cargando beneficios"
      />
      <SponsorsCarousel v-else-if="slots.sponsors === 'content'" @open="openSponsor" />

      <CardSkeleton
        v-if="slots.evaluation === 'skeleton'"
        :height="EVALUATION_SKELETON_PX"
        :radius="16"
        label="Cargando la evaluación"
      />
      <GeneralContent
        v-else-if="slots.evaluation === 'content'"
        :evaluation="progressionStore.evaluation"
        @request-evaluation="handleRequestEvaluation"
      />

      <!-- Mi Árbol — entry point into the skill-tree advancement view (Phase 127).
           Gated off for members until the v5.1 training-data rollout runs (featureFlags). -->
      <button v-if="MEMBER_TREE_ENABLED" class="mi-arbol-card" @click="goToMiArbol">
        <q-icon name="park" class="mi-arbol-card__icon" />
        <span class="mi-arbol-card__text">
          <span class="mi-arbol-card__title">Mi Árbol</span>
          <span class="mi-arbol-card__subtitle">Tu avance por cada familia de ejercicios</span>
        </span>
        <q-icon name="chevron_right" class="mi-arbol-card__chevron" />
      </button>

      <!-- Para vos (D-10): carrusel de cards claras sin dots; la siguiente asoma ~24 px.
           Orden: Invitaciones, Presencial (solo online), Planes personalizados (si no hay
           card de programa) y avisos libres del admin (D-15b). "Sugerencias" vive en Perfil (D-11). -->
      <section class="for-you" aria-label="Para vos">
        <!-- Fase 203 (D-01/C-11): hasta que llegan las tarjetas del admin, el estado del socio y el
             perfil el riel muestra esqueletos (sin texto de respaldo que después cambie por el del
             admin ni cards que aparezcan de golpe). Con el tope vencido sale lo que haya. -->
        <div v-if="slots.paraVos === 'skeleton'" class="for-you__rail" aria-busy="true">
          <CardSkeleton
            v-for="n in 2"
            :key="n"
            class="for-you__skeleton"
            inline
            :height="FOR_YOU_SKELETON_PX"
            :radius="16"
            label="Cargando"
          />
        </div>
        <div v-else class="for-you__rail">
          <ReferralCtaCard />
          <UpsellBadge v-if="showUpsellBadge" />
          <ProgramCtaCard v-if="showProgramCta" :segment="userStore.segment" />
          <AvisoCard
            v-for="t in avisosStore.tarjetasLibres"
            :key="t.id"
            :aviso-id="t.id"
            :title="t.title"
            :body="t.body"
            :button-text="t.buttonText"
            :destination="t.destination"
          />
        </div>
      </section>

      <!-- Frase del día (D-12): cierre del scroll -->
      <DailyQuote />
    </div>

    <!-- Hoja "Mi programa": selector de programa, bloques de contenido y aviso de renovación
         (antes ProgramProgressCard suelto en la pila). Programa: non-linked, o linked con
         al menos un enrollment extra (Phase 112). -->
    <ProgramSheet
      v-model="programSheetOpen"
      :progress="programProgress"
      @program-changed="onProgramChanged"
    />

    <!-- Hoja de detalle de la marca tocada en el carrusel + carnet de socio (D-22). -->
    <SponsorSheet
      v-model="sheetOpen"
      :sponsor="selectedSponsor"
      @show-card="memberCardOpen = true"
    />
    <MemberCard v-model="memberCardOpen" />

    <!-- Fase 215 (D-14): hoja "Dar Aura". Una sola, abierta desde la fila de regalo de la card; con
         varias clases pendientes abre en la más reciente y deja elegir (H18). Tras dar o si los pendientes quedaron viejos la hoja emite `stale` y se vuelven a pedir. -->
    <GiveAuraSheet
      v-model="giftSheetOpen"
      :gifts="giftsStore.pending"
      @given="onGiftGiven"
      @stale="giftsStore.load()"
    />
  </q-page>
</template>

<script setup lang="ts">
// deploy: 1.13.0 (Compartir, Mi semana, Comunidad) a staging, redeploy tras CI rojo por una sede ES sin huso que dejaba otro test en community-groups (paths-filter, 2026-12-23)
// deploy: «Tu semana» desde el viernes, redeploy tras CI rojo de period-class-wait.test (horarios borrados por la limpieza, paths-filter, 2026-12-15)
// deploy: franja «Etiquetá o mencioná» (sketch 062), redeploy tras CI rojo del test (14) de achievement-events (paths-filter, 2026-12-15)
// deploy: compartir logros (1.10.2), tercer redeploy tras CI rojo por el cupo de invitaciones que quedaba en 1 entre tests (paths-filter, 2026-12-14)
// deploy: compartir logros (1.10.2), segundo redeploy tras CI rojo de admin-access.test en staging (paths-filter, 2026-12-14)
// deploy: compartir logros + resumen del año + hazañas (1.10.2), redeploy tras CI rojo de tests de share en staging (paths-filter, 2026-12-14)
// deploy: frases 2026-12 + búsqueda por teléfono, redeploy tras CI rojo de members.test y con-06 (paths-filter, 2026-12-10)
// deploy: hotfix doble reserva + "Sin novedades", redeploy por las dudas tras CI rojo por el manifiesto de tenancy (paths-filter, 2026-12-07)
// deploy: release 222 + 222.1 + enlace en lugar de Voy (1.10.0), redeploy tras CI rojo en master por la semana de Auckland en gifts-by-coach (paths-filter, 2026-12-06)
// deploy: Egresos + Resultado por sede + Excel de recategorizaciones, redeploy tras CI rojo de egresos-identidades (paths-filter, 2026-11-13)
// deploy: 1.9.4 dirección del socio, redeploy tras fix de tests me-address (paths-filter, 2026-11-05)
// deploy: fase 213 estiramiento, redeploy tras CI rojo por 3 tests del API (paths-filter, 2026-11-12)
// deploy: fases 214+215 comunidad y regalar Aura, redeploy tras dos CI rojos (el último push solo tocó api+admin, paths-filter, 2026-11-19)
// deploy: pack de clases "Te quedan X de 20", redeploy tras CI rojo por 2 tests del API (paths-filter, 2026-12-01)
// deploy: Comunidad 2 (218-221) a staging, redeploy tras CI rojo por tenancy en el test de la 0363 (paths-filter, 2026-12-02)
// deploy: Comunidad 2 a staging, 2º intento tras CI rojo por 2 tests (zona de España en admin-create, UUID con "42-" en avatares) (paths-filter, 2026-12-02)
// deploy: detalle del Olimpo 051 + regalo con clase (H18), redeploy tras CI rojo por measure/measureName en olimpo-route (paths-filter, 2026-12-02)
/**
 * MiTemplo page — personalized daily briefing ("Tu Dia").
 *
 * Una sola pantalla con gates (fase 199): card de hoy, El comienzo (fase 222.1), Próximo encuentro, Novedades, Registro del día,
 * Patrocinadores, evaluación de nivel (si aplica), Para vos y la frase del día.
 */
import { computed, ref, onMounted, onUnmounted, watch } from 'vue'
import CardSkeleton from 'src/components/CardSkeleton.vue'
import DailyQuote from '../components/DailyQuote.vue'
import { useProgressionStore } from '../stores/progressionStore'
import { useProgressionApi } from '../composables/useProgressionApi'
import { useCheckInApi } from '../composables/useCheckInApi'
import CheckInPanel from '../components/CheckInPanel.vue'
import { CHECK_IN_QUESTIONS, type CheckInQuestionConfig, type CheckInQuestionType } from '../types'
import { useUserStore, MEMBER_STATE_MAX_AGE_MS } from 'src/stores/useUserStore'
import {
  ANATOMIA_ALUMNOS_ENABLED,
  FREE_BLOCKS_ENABLED,
  MEMBER_TREE_ENABLED,
} from 'src/config/featureFlags'
import { useWeekData } from 'src/modules/training/composables/useWeekData'
import { getRouteName } from 'src/modules/training/utils/routeNames'
import { mainBlock } from 'src/modules/training/utils/blockMeta'
import type { Session } from 'src/modules/training/types/session'
import TodayCard from '../components/TodayCard.vue'
import InvitationCodeDialog from 'src/components/InvitationCodeDialog.vue'
import { showInvitationCodeEntry } from 'src/utils/invitation-code-entry'
import ProgramSheet from '../components/ProgramSheet.vue'
import GiveAuraSheet from 'src/components/GiveAuraSheet.vue'
import { requestAuraBump } from 'src/composables/useAuraBump'
import { pickNextRoute, resolveTodayCard } from '../utils/today-card'
import { MI_TEMPLO_CARD_KEYS, resolveMiTemploSlots } from '../utils/mi-templo-slots'
import type { CheckInAnswers } from '../utils/check-in-summary'
import GeneralContent from '../components/GeneralContent.vue'
import ProgramCtaCard from 'src/modules/programs/components/ProgramCtaCard.vue'
import PermissionBanner from '../components/PermissionBanner.vue'
import NovedadesCard from '../components/NovedadesCard.vue'
import EncuentroCard from '../components/EncuentroCard.vue'
import ComienzoCard from '../components/ComienzoCard.vue'
import CaminoCard from 'src/modules/camino/components/CaminoCard.vue'
import SponsorsCarousel from '../components/SponsorsCarousel.vue'
import SponsorSheet from '../components/SponsorSheet.vue'
import MemberCard from '../components/MemberCard.vue'
import ReferralCtaCard from '../components/ReferralCtaCard.vue'
import Mi2026Entry from '../components/Mi2026Entry.vue'
import { YEAR_SCREEN_COPY } from 'src/modules/share/year-copy'
import { YEAR_ENTRY_HEIGHT_PX, YEAR_ENTRY_RADIUS_PX } from 'src/modules/share/year-entry'
import { useYearEntryStore } from 'src/stores/useYearEntryStore'
import UpsellBadge from '../components/UpsellBadge.vue'
import AvisoCard from '../components/AvisoCard.vue'
import { useAvisosStore } from 'src/stores/useAvisosStore'
import { useCardHadContentStore } from 'src/stores/useCardHadContentStore'
import { useNovedadesStore } from 'src/stores/useNovedadesStore'
import { useEncuentrosStore } from 'src/stores/useEncuentrosStore'
import { useComienzoStore } from 'src/stores/useComienzoStore'
import { useCaminoStore } from 'src/stores/useCaminoStore'
import { CAMINO_CARD_COPY } from 'src/modules/camino/camino-content'
import { resolveCaminoEntryMode } from 'src/modules/camino/entry'
import { flushCaminoEvents, trackCaminoEvent } from 'src/modules/camino/camino-events'
import {
  isReachedHomeSent,
  markReachedHomeSent,
  shouldSendReachedHome,
} from 'src/modules/camino/reached-home'
import {
  CAMINO_CARD_SKELETON_PX,
  buildCaminoCardView,
  pickMiTemploCaminoCard,
} from 'src/utils/camino-card-view'
import { useEncuentroActions } from 'src/composables/useEncuentroActions'
import { ENCUENTROS_COPY } from 'src/constants/encuentros-copy'
import { ENCUENTRO_CARD_SKELETON_PX } from 'src/utils/encuentro-view'
import {
  COMIENZO_CARD_SKELETON_PX,
  buildComienzoCardView,
  comienzoCardVisible,
} from 'src/utils/comienzo-view'
import { COMIENZO_CARD_COPY } from 'src/modules/guia/comienzo-content'
import { comienzoReadAction, comienzoSection } from 'src/modules/guia/comienzo-sections'
import { useSponsorsStore, type Sponsor } from 'src/stores/useSponsorsStore'
import { useNotificationStore } from 'src/stores/useNotificationStore'
import { useTodayBookingStore } from 'src/stores/useTodayBookingStore'
import { useStretchStore } from 'src/stores/useStretchStore'
import { useAuraGiftsStore } from 'src/stores/useAuraGiftsStore'
import {
  HIDDEN_GIFT_NOTICE,
  HIDDEN_GIFT_NOTICE_TEXT,
  giftCardAriaLabel,
  giftCardHelp,
  givenTodayText,
} from 'src/utils/gift-view'
import { useLoadDeadline } from 'src/composables/useLoadDeadline'
import { addDaysStr, formatHHMM, weekStartsFor } from 'src/utils/check-in-window'
import { DEFAULT_BRANCH_TZ, dowInTz, todayInTz } from 'src/utils/tz'
import { useRouter } from 'vue-router'
import { createLogger } from 'src/utils/logger'

// Fase 203 (D-01/D-02): altos de los esqueletos = alto de la card final, medido de sus estilos, para
// que al llegar el dato no salte el layout. Si cambia el diseño de una card, se actualiza acá.
/** NovedadesCard: borde 2 + encabezado (padding 12+2, línea de 16) + stage fijo 62 + barra de progreso 3. */
const NOVEDADES_SKELETON_PX = 97
/** CheckInPanel en su primer estado del día (pregunta + control): borde 2 + padding 12+14 + título 24 + pregunta 8+26 + control 10+44. */
const CHECKIN_SKELETON_PX = 140
/** SponsorsCarousel: el `min-height` de `.sp-card`. */
const SPONSORS_SKELETON_PX = 156
/** EvaluationRequest "Listo para evaluación": padding 32 + título ~18 + botón 12+48. */
const EVALUATION_SKELETON_PX = 110
/** Card del riel "Para vos" (ForYouCard con cuerpo de 2 líneas): borde 2 + padding 28 + kicker ~12 + título 6+20 + cuerpo ~36 + botón 2+44. */
const FOR_YOU_SKELETON_PX = 150

const log = createLogger('MiTemplo')
const notificationStore = useNotificationStore()
const router = useRouter()
const progressionStore = useProgressionStore()
const userStore = useUserStore()
const avisosStore = useAvisosStore()
const novedadesStore = useNovedadesStore()
const encuentrosStore = useEncuentrosStore()
const comienzoStore = useComienzoStore()
const caminoStore = useCaminoStore()
const encuentroActions = useEncuentroActions()
const sponsorsStore = useSponsorsStore()
const cardFlags = useCardHadContentStore()
const yearEntryStore = useYearEntryStore()
const { fetchStats, requestEvaluation } = useProgressionApi()
const { fetchTodayCheckIns, submitCheckIn } = useCheckInApi()
const todayBookingStore = useTodayBookingStore()
const stretchStore = useStretchStore()
const giftsStore = useAuraGiftsStore()
// Fase 203 (D-07): tope de carga de la página. Se arma UNA vez al montar (en `onMounted`), nunca
// dentro de un `watch`: cada `start()` vuelve `passed` a false.
const deadline = useLoadDeadline()
const {
  sessions: weekSessions,
  loaded: weekLoaded,
  error: weekError,
  fetchWeekSessions,
} = useWeekData()
// Fase 203 (D-06): my-progress, current-program, enrollments, plan-status y trial-eligibility viven
// en el store (`ensureMemberState`); la página no los pide por su cuenta.
const programProgress = computed(() => userStore.myProgress)
const programSheetOpen = ref(false)
const invitationCodeOpen = ref(false)
const giftSheetOpen = ref(false)

// Fase 215 (D-14, UI-SPEC Pantalla 1): fila de regalo de la card. El servidor decide qué hay para
// dar (`cardState`); acá solo se arman los textos con `gift-view.ts`, con el "hoy" de la SEDE (nunca
// el del teléfono). Sin dato (`null`) la card no muestra nada y no explica.
// La hoja recibe todas las clases pendientes y abre en la más reciente (H18).
const todayGift = computed(() => {
  const state = giftsStore.cardState
  if (!state) return null
  if (state.kind === 'offer') {
    const siteToday = todayInTz(
      userStore.profile?.branchTimezone ?? DEFAULT_BRANCH_TZ,
      todayBookingStore.now,
    )
    return {
      kind: 'offer' as const,
      help: giftCardHelp(giftsStore.pending, siteToday),
      ariaLabel: giftCardAriaLabel(state.first, siteToday),
    }
  }
  // #31: oculto con algo para regalar. Solo si el servidor lo dice; la app no lo deduce.
  if (state.kind === 'hidden') {
    return {
      kind: 'hidden' as const,
      parts: HIDDEN_GIFT_NOTICE,
      ariaLabel: `${HIDDEN_GIFT_NOTICE_TEXT}. Abre tu Perfil.`,
    }
  }
  return {
    kind: 'given' as const,
    text: givenTodayText(state.gift),
    anonymous: state.gift.receiver.anonymous === true,
    receiver: state.gift.receiver,
  }
})
// Fase 220.1 (D-02, DP-7): quien regala suma Aura. Se vuelve a pedir el perfil para que la ficha de
// Aura muestre el punto; `refreshProfile` no lanza y, si falla, queda el perfil anterior. No se
// celebra (D-06).
function onGiftGiven(): void {
  void userStore.refreshProfile()
}
// Marca tocada en el carrusel de patrocinadores: abre la hoja de detalle (plan 19).
const selectedSponsor = ref<Sponsor | null>(null)
const sheetOpen = computed({
  get: () => selectedSponsor.value !== null,
  set: (open: boolean) => {
    if (!open) selectedSponsor.value = null
  },
})
const memberCardOpen = ref(false)

function openSponsor(sponsor: Sponsor): void {
  selectedSponsor.value = sponsor
}

function goToMiArbol() {
  void router.push('/mi-arbol')
}

// ProgramProgressCard: non-linked program, OR linked-program member with at
// least one extra enrollment (admin add-on, bundle) — misma condición que el
// v-if histórico de la card (Phase 112).
const showProgramProgress = computed(() => {
  return (
    programProgress.value !== null &&
    (!programProgress.value.isLinkedToSubscription || userStore.allActiveEnrollments.length > 1)
  )
})

// Valor no-nulo para la card (narrowing que el template no puede hacer solo).
const programProgressCard = computed(() =>
  showProgramProgress.value ? programProgress.value : null,
)

// Planes Personalizados vive en el carrusel siempre que no corresponda la
// card de progreso (mismo criterio que el viejo v-else).
const showProgramCta = computed(() => !showProgramProgress.value)

// D-04: "hoy", día de la semana y semana actual en la zona de la SEDE, nunca la del teléfono.
const tz = computed(() => todayBookingStore.tz)
const todayStr = computed(() => todayInTz(tz.value, todayBookingStore.now))
const dow = computed(() => dowInTz(tz.value, todayBookingStore.now))

function routeNameOf(session: Session | null | undefined): string | null {
  if (!session || !session.blocks) return null
  const main = mainBlock(session.blocks)
  return main ? getRouteName(main.route) : null
}

const todayRouteName = computed(() => routeNameOf(weekSessions.value.get(todayStr.value)))

// "Próxima: <plani>" (card sin clase reservada): hoy o el próximo día cargado con sesión.
const nextRouteName = computed(() => {
  const routeByDate = new Map<string, string | null>()
  for (const [date, session] of weekSessions.value) routeByDate.set(date, routeNameOf(session))
  return pickNextRoute(todayStr.value, routeByDate)
})

const isVirtual = computed(() => userStore.profile?.branchIsVirtual ?? false)

const showUpsellBadge = computed(() => isVirtual.value)

const todayCompleted = computed(() => {
  return progressionStore.todaySession?.completed ?? false
})

const orderedCheckIns = computed((): CheckInQuestionConfig[] => {
  if (!progressionStore.checkInState) return []
  // Soreness always first, rest rotate daily
  const soreness = CHECK_IN_QUESTIONS.filter((q) => q.type === 'soreness')
  const rest = CHECK_IN_QUESTIONS.filter((q) => q.type !== 'soreness')
  const dayOfEpoch = Math.floor(Date.now() / 86400000)
  const rotateBy = dayOfEpoch % rest.length
  const rotated = [...rest.slice(rotateBy), ...rest.slice(0, rotateBy)]
  return [...soreness, ...rotated]
})

// Respuestas vacías mientras no llega el estado del día (el panel igual se oculta sin preguntas).
const emptyAnswers: CheckInAnswers = { energy: null, soreness: null, sleep: null }

// Mismo endpoint y payload que siempre (L41): devuelve si se guardó para que el panel no avance si falló.
function handleCheckInSubmit(
  questionType: CheckInQuestionType,
  value: string,
  bodyArea?: string,
): Promise<boolean> {
  return submitCheckIn(questionType, value, bodyArea)
}

async function handleRequestEvaluation() {
  await requestEvaluation()
}

// Lunes..domingo de la semana actual, a partir de la fecha de la sede.
function currentWeekDates(): string[] {
  const monday = weekStartsFor(todayStr.value)[0]
  return Array.from({ length: 7 }, (_, i) => addDaysStr(monday, i))
}

/** Semana actual: de ahí sale el nombre de la sesión de hoy y los días completados. */
async function loadWeeks(): Promise<void> {
  await fetchWeekSessions(currentWeekDates())
}

/**
 * Clave del pedido de `/sessions/weekly`: los mismos datos que arman sus parámetros
 * (zona de la sede, nivel elegido y lunes de la semana).
 */
function weeksKey(): string {
  return `${userStore.profile?.branchTimezone ?? ''}|${userStore.selectedLevel ?? ''}|${currentWeekDates()[0]}`
}

// Estado de cierre de `requestWeeks` (no es reactivo a propósito: nada lo lee desde el template).
let weeksInFlight: { key: string; promise: Promise<void> } | null = null
let weeksLoadedKey: string | null = null

/**
 * Pide la semana para `key`. Con un pedido en vuelo de la MISMA clave devuelve esa promesa. Con uno
 * en vuelo de OTRA clave espera a que termine antes de salir: `fetchWeekSessions` escribe lo último
 * que llega, y si el pedido viejo terminara después del nuevo pisaría la semana con parámetros
 * viejos. `weeksLoadedKey` solo se fija si la carga no falló (un error se puede reintentar).
 */
function startOrShareWeeks(key: string): Promise<void> {
  if (weeksInFlight?.key === key) return weeksInFlight.promise
  const previous = weeksInFlight?.promise
  const run = previous ? previous.catch(() => undefined).then(() => loadWeeks()) : loadWeeks()
  const promise: Promise<void> = run
    .then(() => {
      if (weekError.value === null) weeksLoadedKey = key
    })
    .finally(() => {
      if (weeksInFlight?.promise === promise) weeksInFlight = null
    })
  weeksInFlight = { key, promise }
  return promise
}

/**
 * Único punto que pide `/sessions/weekly` (fase 203, SC-4): un mismo juego de parámetros
 * (zona, nivel, semana) nunca se pide dos veces, salvo con `force`, que garantiza un pedido que
 * sale DESPUÉS de la llamada. Con un pedido en vuelo `force` no lo comparte (pudo salir antes del
 * cambio en el server): espera a que termine y encadena UNA recarga; dos `force` simultáneos
 * comparten la encadenada. Misma semántica que `ensureMemberState({ force: true })`.
 */
function requestWeeks(opts: { force?: boolean } = {}): Promise<void> {
  const key = weeksKey()
  if (opts.force) {
    if (weeksInFlight) {
      return weeksInFlight.promise.catch(() => undefined).then(() => startOrShareWeeks(weeksKey()))
    }
    return startOrShareWeeks(key)
  }
  if (weeksLoadedKey === key && !weeksInFlight) return Promise.resolve()
  return startOrShareWeeks(key)
}

async function onProgramChanged(): Promise<void> {
  // Bundle members switching programs from the home card. Re-fetch the member state
  // (my-progress follows the server-side current-program pointer) and the week sessions
  // so today's route + day cards reflect the new program. `force` espera la carga en vuelo
  // y encadena una carga completa, en ambos casos.
  await Promise.all([userStore.ensureMemberState({ force: true }), requestWeeks({ force: true })])
}

// Perfil tardío (boot optimista, D-08): sin perfil no se pide la semana (no hay zona ni nivel). Se
// dispara por PRESENCIA de perfil, no por la zona: `branchTimezone` es opcional en `UserProfile` y un
// perfil sin zona igual debe pedir la semana. Cuando el perfil recién llega (`!hadProfile`) se espera
// la hidratación del nivel antes de pedir, para que la clave ya lleve el nivel final:
// `retryProfileLoad` hace `setProfile` (cambia la zona) y luego `hydrateSelection` (cambia el nivel),
// y sin esta espera saldrían dos pedidos. El disparo siguiente por el cambio de nivel cae en la misma
// clave y comparte la promesa o se saltea. Cambios posteriores reales de zona o nivel -> clave nueva
// -> un pedido. No es inmediato: el montaje pide por su cuenta.
let disposed = false
watch(
  () =>
    [
      userStore.profile !== null,
      userStore.profile?.branchTimezone ?? null,
      userStore.selectedLevel,
    ] as const,
  async ([hasProfile], [hadProfile]) => {
    if (!hasProfile) return
    if (!hadProfile) await userStore.hydrateSelection()
    if (disposed) return
    void requestWeeks()
  },
)

// D-03: el modelo de la card sale de una función pura; acá solo se arma el input.
const todayCard = computed(() => {
  const sub = userStore.subscription
  const booking = todayBookingStore.todayBooking
  const waitlist = todayBookingStore.todayWaitlist
  const next = todayBookingStore.nextBooking
  const profileBranch = userStore.profile?.branchName ?? ''
  const program = isVirtual.value ? programProgress.value : null
  return resolveTodayCard({
    todayStr: todayStr.value,
    dow: dow.value,
    firstName: userStore.profile?.firstName ?? null,
    branchName: profileBranch,
    isVirtual: isVirtual.value,
    subscription: sub
      ? { status: sub.status, planName: sub.planName, startDate: sub.startDate }
      : null,
    planStatus: userStore.planStatus,
    planLoading: userStore.planStateLoading,
    // Hasta que respondan las reservas de hoy la card no afirma que falte reservar (A1). Si el perfil
    // llegó con otra zona, los turnos cargados con la zona por defecto no valen hasta que el layout
    // los recargue (D-08).
    bookingsLoading:
      !todayBookingStore.loaded || todayBookingStore.loadedTz !== todayBookingStore.tz,
    todayRoute: todayRouteName.value,
    todayCompleted: todayCompleted.value,
    todaySession: progressionStore.todaySession,
    booking: booking
      ? {
          time: formatHHMM(booking.startTime),
          branchName: booking.branchName ?? profileBranch,
          activityName: booking.activityName,
          status: booking.status,
        }
      : null,
    windowState: todayBookingStore.windowState,
    minutesToStart: todayBookingStore.minutesToStart,
    attendanceMarkedAt: todayBookingStore.attendanceMarkedAt,
    presencialSummary: progressionStore.todayPresencial !== null,
    waitlistTime: waitlist ? formatHHMM(waitlist.startTime) : null,
    nextRoute: nextRouteName.value,
    nextBooking: next
      ? {
          date: next.bookingDate,
          time: formatHHMM(next.startTime),
          branchName: next.branchName ?? profileBranch,
        }
      : null,
    program: program
      ? {
          programName: program.programName,
          currentWeek: program.currentWeek,
          durationWeeks: program.durationWeeks,
          sessionsCompletedThisWeek: program.sessionsCompletedThisWeek,
          sessionsPerWeekToAdvance: program.sessionsPerWeekToAdvance,
        }
      : null,
    hasExtraPrograms: programProgressCard.value !== null && !isVirtual.value,
    trialEligible: userStore.trialEligible,
    libreEnabled: FREE_BLOCKS_ENABLED,
    // Fase 213 (D-09): oferta de estiramiento de hoy. La calcula el servidor; sin dato o con la
    // consulta fallida es `none` y la card queda como siempre (fase 203, sin parpadeo).
    stretch: stretchStore.cardInput,
    // Fase 203: "todavía no sé" (*Loading = no llegó por primera vez) y "falló" (*Failed = falló y no hay
    // dato previo). Una falla es "no sé", nunca "no": las banderas *Failed van a la card, que sale enseguida
    // a neutral / a lo que se sabe (una falla no espera el tope; el tope es solo para lo que tarda).
    // Sin perfil la card queda en esqueleto aun con el tope vencido: lo decide `resolveTodayCard` (D-08),
    // acá no hay ningún atajo que la saque de ahí.
    profileLoading: userStore.profile === null,
    weekLoading: !weekLoaded.value,
    programLoading: !userStore.memberStateLoaded,
    trialLoading: !userStore.trialEligibilityLoaded,
    statsLoading: !progressionStore.statsLoaded,
    // Sin suscripción 204/vencida y plan-status caído no se sabe si venció ni si hay un plan programado.
    planFailed:
      userStore.planStatus === null && (userStore.subscriptionFailed || userStore.planStatusFailed),
    bookingsFailed: todayBookingStore.loadFailed,
    programFailed: userStore.programFailed,
    // Stats falló y no hay previas: "no sé", nunca "no completada" (D-07).
    statsFailed: progressionStore.statsFailed,
    deadlinePassed: deadline.passed.value,
  })
})

// Fase 228 (T-07, F8): cuál de las dos tarjetas va en el lugar de El comienzo. Para quien no va por el camino
// nuevo da exactamente lo de hoy: `comienzoCardVisible(comienzoStore.state)`.
const caminoChoice = computed(() =>
  pickMiTemploCaminoCard({
    caminoState: caminoStore.state,
    caminoLoaded: caminoStore.loaded,
    caminoOk: caminoStore.lastLoadOk,
    entryMode: resolveCaminoEntryMode(userStore.profile),
    comienzoVisible: comienzoCardVisible(comienzoStore.state),
  }),
)
const caminoView = computed(() => buildCaminoCardView(caminoStore.state))

// Fase 203 (D-01/D-02/D-07): qué se dibuja en el lugar de cada card (esqueleto, contenido u oculto) y
// qué flags "tuvo contenido" hay que guardar. La regla vive en una función pura; acá solo se arma el
// input con booleanos y conteos (D-03: nunca contenido).
const slots = computed(() => {
  const evaluation = progressionStore.evaluation
  return resolveMiTemploSlots({
    deadlinePassed: deadline.passed.value,
    todayKind: todayCard.value.kind,
    novedades: {
      loaded: novedadesStore.loaded,
      ok: novedadesStore.lastLoadOk,
      count: novedadesStore.novedades.length,
    },
    // Entrada «Tu 2026»: solo booleanos y un conteo (D-03), nunca los datos del año.
    mi2026: {
      loaded: yearEntryStore.loaded,
      ok: yearEntryStore.lastLoadOk,
      count: yearEntryStore.hasEntry ? 1 : 0,
    },
    // Fase 222.1: la tarjeta de El comienzo. Solo booleanos y un conteo (D-03).
    comienzo: {
      loaded: comienzoStore.loaded,
      ok: comienzoStore.lastLoadOk,
      count: caminoChoice.value === 'comienzo' ? 1 : 0,
    },
    // Fase 228: la tarjeta de Tu camino. Solo booleanos y un conteo (D-03). Sin vista válida no hay tarjeta.
    camino: {
      loaded: caminoStore.loaded,
      ok: caminoStore.lastLoadOk,
      count: caminoChoice.value === 'camino' && caminoView.value !== null ? 1 : 0,
    },
    // Fase 219: la tarjeta del próximo encuentro. Solo booleanos y un conteo (D-03).
    encuentro: {
      loaded: encuentrosStore.loaded,
      ok: encuentrosStore.lastLoadOk,
      count: encuentrosStore.next === null ? 0 : 1,
    },
    sponsors: {
      loaded: sponsorsStore.loaded,
      ok: sponsorsStore.lastLoadOk,
      count: sponsorsStore.sponsors.length,
    },
    checkIn: {
      settled: progressionStore.checkInSettled,
      ok: progressionStore.checkInOk,
      questions: orderedCheckIns.value.length,
    },
    stats: {
      loaded: progressionStore.statsLoaded,
      ok: progressionStore.statsOk,
      evaluationVisible: evaluation !== null && (evaluation.eligible || evaluation.pendingRequest),
    },
    paraVos: {
      tarjetasSettled: avisosStore.tarjetasSettled,
      memberStateLoaded: userStore.memberStateLoaded,
      hasProfile: userStore.profile !== null,
    },
    hadContent: cardFlags.map,
  })
})

// Fase 222.1: lo que se dibuja sale de lo que manda el servidor (la app no decide qué sección está abierta).
const comienzoView = computed(() => buildComienzoCardView(comienzoStore.state))

/**
 * "Leer" de la tarjeta de El comienzo (D-04, D-05, DP-6). Lee el estado al momento del toque y abre la sección
 * pendiente: el visor de la Guía (`?seccion=<clave>`), la ficha de Tus músculos (la VI se marca al abrir una
 * ficha) o, con la anatomía apagada, la marca de leída directa. Terminado (sin sección pendiente): no hace nada.
 */
function onReadComienzo(): void {
  const state = comienzoStore.state
  if (!state || !state.eligible || state.current === null) return
  const section = comienzoSection(state.current)
  if (!section) return
  const action = comienzoReadAction(section.number, ANATOMIA_ALUMNOS_ENABLED)
  if (action.kind === 'viewer') {
    void router.push({ name: 'guia', query: { seccion: action.key } })
  } else if (action.kind === 'route') {
    void router.push({ name: 'tu-cuerpo' })
  } else {
    void comienzoStore.markReadIfCurrent(section.number)
  }
}

/**
 * Un paso de la tarjeta de Tu camino (P-13): abre el reproductor de ese ping pong. Si la ruta no abre, el alumno
 * se queda en Mi Templo (F10). El servidor decide si el paso está habilitado; la app solo navega.
 */
function onOpenCaminoStep(step: number): void {
  router
    .push({ name: 'camino-ping-pong', params: { step: String(step) } })
    .catch((err: unknown) => {
      log.warn('no se pudo abrir el paso de Tu camino', {
        step,
        err: err instanceof Error ? err.message : String(err),
      })
    })
}

// Fase 222.1 (DP-9): el estado terminado se ve una vez. Este flag se prende cuando la tarjeta terminada se
// dibujó y nunca vuelve a false; al salir de Mi Templo se marca cerrado.
let comienzoFinaleShown = false
watch(
  [() => slots.value.comienzo, () => comienzoView.value?.panel.kind],
  ([slot, panel]) => {
    if (slot === 'content' && panel === 'terminado') comienzoFinaleShown = true
  },
  { immediate: true },
)

// Fase 219: acciones de la tarjeta del próximo encuentro. Leen `encuentrosStore.next` al momento del
// toque (no se capturan en la plantilla) para no actuar sobre un encuentro que cambió mientras tanto.
function onOpenEncuentro(): void {
  const next = encuentrosStore.next
  if (next) encuentroActions.openEncuentro(next.id)
}

async function onAttendEncuentro(waitlist: boolean): Promise<void> {
  const next = encuentrosStore.next
  if (!next) return
  const outcome = await encuentroActions.attend(next, waitlist)
  if (outcome !== 'ok') return
  // Sketch 047: con el Aura ya sumada, el contador de arriba late y cuenta (sin tarjeta de festejo). El
  // store ya refrescó la tarjeta: `auraEarned` es lo que ganó con esta inscripción (0 en la lista de espera).
  const earned = encuentrosStore.next?.id === next.id ? encuentrosStore.next.viewer.auraEarned : 0
  if (earned > 0) requestAuraBump(earned)
}

function onReserveEncuentro(): void {
  const next = encuentrosStore.next
  if (next) encuentroActions.goToReservas(next)
}

// Fase 213 (D-15): `card_seen` la primera vez que la card muestra "Estirar". `markCardSeen` es
// idempotente por día y fail-open, así que este watch solo avisa cuando el botón aparece.
watch(
  () => todayCard.value.primary?.label,
  (label) => {
    if (label === 'Estirar') void stretchStore.markCardSeen()
  },
  { immediate: true },
)

// Pitfall 6: `records` solo trae las cards cuya fuente respondió bien (nunca tras un error); `record()`
// ignora los valores que no cambian, así que este watch no entra en bucle con `cardFlags.map`.
watch(
  () => slots.value.records,
  (records) => {
    for (const card of MI_TEMPLO_CARD_KEYS) {
      const has = records[card]
      if (has !== undefined) cardFlags.record(card, has)
    }
  },
  { immediate: true },
)

onMounted(() => {
  // Fase 203 (SC-4, D-06): todo sale en el mismo tick y en paralelo, sin ningún `await` antes de los
  // pedidos. El tope de la card arranca una sola vez, acá.
  deadline.start()
  void fetchStats()
  void fetchTodayCheckIns()
  // D-15b: tarjetas del carrusel (fijas con copy editable + libres del admin).
  void avisosStore.loadTarjetas()
  // Novedades (D-12): fail-open, en cada montaje de Mi Templo. No hay
  // pull-to-refresh en esta página, así que no hay un segundo punto de carga.
  void novedadesStore.load()
  // Próximo encuentro (fase 219): fail-open y sin `await`. Sin encuentros o con la carga fallida la
  // tarjeta no aparece (el store deja `next` en null y se loguea).
  void encuentrosStore.load()
  // Entrada «Tu 2026»: fail-open y sin `await`. En cada montaje, así al volver de compartir una tarjeta
  // el abanico y la ficha de Aura ya muestran lo nuevo; mientras tanto queda a la vista lo anterior.
  void yearEntryStore.load()
  // Fase 222.1: fail-open. Con falla la tarjeta no aparece y la marca "tuvo contenido" no se pisa. El store
  // comparte el pedido en vuelo, así que no choca con la carga del layout.
  void comienzoStore.load()
  // Fase 228: Tu camino, fail-open y sin `await`. Con falla (o API vieja) no hay tarjeta nueva y Mi Templo se
  // dibuja igual; el store comparte el pedido en vuelo con cualquier otra carga.
  void caminoStore.load()
  // Patrocinadores (D-20): fail-open; el feed ya viene filtrado por país y vigencia.
  void sponsorsStore.load()
  // Estiramiento post-clase (fase 213): fail-open y sin `await`. La card arranca en `none` (= como
  // hoy) y pasa a "Estirar" cuando llega el dato; un dato previo del día se conserva (sin parpadeo).
  void stretchStore.load()
  // Regalo de Aura (fase 215): fail-open y sin `await`. La fila de la card aparece solo cuando llega
  // el dato; uno previo del mismo día se conserva (sin parpadeo).
  void giftsStore.load()

  // Estado del socio (suscripción, plan-status, trial-eligibility, my-progress, current-program y
  // enrollments): reusa la carga del boot/layout si está en vuelo o fresca, y refresca si está
  // vieja (p. ej. un socio que renovó en esta sesión y todavía tenía un plan vencido en memoria).
  void userStore.ensureMemberState({ maxAgeMs: MEMBER_STATE_MAX_AGE_MS })

  // Semana: apenas hay perfil, en paralelo con todo lo demás. Sin perfil la pide el watch de arriba.
  if (userStore.profile) void requestWeeks()

  // Handle pending deep link from notification tap (per D-30)
  const pendingRoute = notificationStore.consumePendingRoute()
  if (pendingRoute && pendingRoute !== '/mi-templo') {
    router.push(pendingRoute)
  }

  // Fase 228 (T-20, R-07): la consulta diaria lista a quien entró al camino nuevo y no tiene este evento.
  // Una vez por apertura (candado en memoria), solo con el perfil fresco y solo para el camino nuevo; sin
  // `await`, y si falla algo Mi Templo se dibuja igual. El watch es de la página: se detiene al desmontar.
  watch(
    [
      () => resolveCaminoEntryMode(userStore.profile),
      () => userStore.profile !== null && !userStore.profileStale,
    ],
    ([mode, profileFresh]) => {
      try {
        if (!shouldSendReachedHome({ mode, profileFresh, alreadySent: isReachedHomeSent() })) return
        markReachedHomeSent()
        trackCaminoEvent({ event: 'reached_home' })
        void flushCaminoEvents()
      } catch (err: unknown) {
        log.warn('No se pudo registrar la llegada a Mi Templo', {
          error: err instanceof Error ? err.message : String(err),
        })
      }
    },
    { immediate: true },
  )
})

onUnmounted(() => {
  disposed = true
  deadline.cleanup()
  encuentroActions.cleanup()
  // Se ve una vez: al salir de Mi Templo después de verlo se marca cerrado. Si la app se cierra estando acá,
  // se vuelve a ver la próxima vez (DP-9).
  if (comienzoFinaleShown) void comienzoStore.markClosed()
})
</script>

<style scoped lang="scss">
@import 'src/css/quasar.variables.scss';

.mi-templo {
  padding: 16px;
  background-color: transparent; // D-16: la foto de fondo se ve detrás

  &__content {
    display: flex;
    flex-direction: column;
    gap: 16px;

    // D-06/L28: `.mi-templo__content--fab` reserva el espacio del botón QR flotante SOLO mientras se ve.
    // Sin transición no hay salto brusco al aparecer; con reduced-motion cambia de golpe.
    @media (prefers-reduced-motion: no-preference) {
      transition: padding-bottom 0.2s ease;
    }

    &--fab {
      padding-bottom: 88px;
    }
  }
}

// Fase 224 (D-12): link discreto debajo de la card de hoy. Terracota oscuro sobre la página (6.5:1).
.mi-templo__code-link {
  align-self: center;
  min-height: 44px;
  font-family: 'Geologica', sans-serif;
  font-weight: 600;
  font-size: 14px;
  color: #7e4529;
  text-decoration: underline;
}

// Mi Árbol entry-point card (Phase 127)
.mi-arbol-card {
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  padding: 16px;
  border: 1px solid rgba($secondary, 0.25);
  border-radius: 12px;
  background-color: white;
  cursor: pointer;
  text-align: left;
  transition: background-color 0.15s ease;

  &:hover {
    background-color: rgba($secondary, 0.06);
  }

  &__icon {
    font-size: 28px;
    color: $secondary;
    flex-shrink: 0;
  }

  &__text {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-width: 0;
  }

  &__title {
    font-family: 'Montserrat', sans-serif;
    font-size: 16px;
    font-weight: 700;
    color: $primary;
  }

  &__subtitle {
    font-size: 13px;
    color: rgba($accent, 0.7);
  }

  &__chevron {
    font-size: 22px;
    color: rgba($secondary, 0.6);
    flex-shrink: 0;
  }
}

// Para vos (D-10): carrusel compacto de cards claras. Cada hijo directo del rail es una card
// (ReferralCtaCard, UpsellBadge, ProgramCtaCard, AvisoCard → ForYouCard).
.for-you {
  margin: 0 -16px; // sangra a los bordes de la página

  &__rail {
    display: flex;
    gap: 10px;
    overflow-x: auto;
    scroll-snap-type: x mandatory;
    scroll-padding-inline: 16px;
    padding: 0 16px 2px;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;

    &::-webkit-scrollbar {
      display: none;
    }

    // Ancho = pantalla - márgenes (2 × 16) - 24 px de la siguiente asomando.
    > :deep(.for-you-card) {
      flex: 0 0 calc(100% - 2 * 16px - 24px);
      scroll-snap-align: start;
    }
  }

  // Esqueleto del riel (fase 203): mismo ancho que una card real. Gana por especificidad al
  // `flex: 0 0 auto` de CardSkeleton inline, que no sabe de este ancho.
  &__rail > &__skeleton {
    flex: 0 0 calc(100% - 2 * 16px - 24px);
    scroll-snap-align: start;
  }
}
</style>
