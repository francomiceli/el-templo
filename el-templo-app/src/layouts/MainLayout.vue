<template>
  <q-layout view="lHh Lpr lFf" @scroll="onLayoutScroll">
    <!-- D-16 (fase 199): la foto de fondo es el primer hijo y va DETRÁS (z-index -1) -->
    <div class="app-bg" aria-hidden="true" />

    <!-- Header: full bar on mobile, greeting-only on desktop Mi Templo, hidden otherwise -->
    <q-header
      v-if="(!isDesktop || isMiTemplo) && !isEncuentroPage"
      :elevated="!isMiTemplo && !isAgoraCover"
      class="main-header"
      :class="{ 'main-header--unified': isMiTemplo, 'main-header--desktop': isDesktop }"
    >
      <q-toolbar v-if="!isDesktop">
        <q-toolbar-title class="header-title">
          <!-- Revisión 2026-11-18 (#19): el título "EL TEMPLO" no se oculta en ningún ancho. Con el
               selector de nivel visible y menos de 480 px el selector muestra solo su ícono
               (`compact`) y, en los celulares más angostos, el título se achica (ver los estilos
               de `.header-title-img`) en lugar de desaparecer. -->
          <img src="/icons/icon-48.webp" alt="El Templo" class="header-logo" />
          <img
            src="/icons/el-templo-title.png"
            alt="EL TEMPLO"
            class="header-title-img"
            style="cursor: pointer"
            @click="router.push('/mi-templo')"
          />
        </q-toolbar-title>

        <!-- Fase 214 (D-55, D-62): el selector de nivel vive solo en Entrenar. -->
        <HeaderLevelDropdown
          v-if="showLevelSelector"
          variant="bar"
          :compact="isNarrowBar"
          class="header-level-bar"
        />

        <!-- Fase 215 (D-17) y 2026-11-20: de derecha a izquierda, perfil y campana, los dos de 44x44.
             "Cerrar sesión" se mudó a Mi Perfil (arriba de "Eliminar cuenta") y el perfil ocupó su
             lugar en la punta; la campana quedó donde estaba. -->
        <!-- 2026-11-19 (sketch 038): el botón de perfil lleva el ícono y, si hay foto, la foto en el
             mismo lugar. En Mi Templo la foto aparece cuando la del encabezado queda tapada por la
             barra; en las demás pantallas está siempre. Sin foto queda el ícono. -->
        <NotificationBell v-if="authStore.isAuthenticated" class="bar-btn-44" />
        <q-btn
          v-if="authStore.isAuthenticated"
          flat
          round
          to="/profile"
          class="bar-btn-44 bar-profile"
          :class="{ 'bar-profile--photo': showBarPhoto }"
          aria-label="Mi Perfil"
        >
          <q-icon name="person" class="bar-profile__icon" />
          <MemberAvatar
            v-if="barPhotoUrl"
            class="bar-profile__photo"
            :size="32"
            :url="barPhotoUrl"
            :first-name="userStore.profile?.firstName ?? null"
            :ring="userStore.auraVisible ? 'gold' : 'white'"
            @image-error="barPhotoFailed = true"
          />
          <q-tooltip>Mi Perfil</q-tooltip>
        </q-btn>
      </q-toolbar>

      <!-- Encabezado de Mi Templo — solo escritorio (queda en el header fijo). Fase 214: el mismo
           componente que en celular (D-27). -->
      <div
        v-if="isDesktop && isMiTemplo && authStore.isAuthenticated"
        class="mi-templo-header-wrap"
      >
        <MiTemploHeader />
      </div>
    </q-header>

    <!-- Desktop side rail (icons only, expand on hover) -->
    <aside v-if="isDesktop" class="desktop-rail">
      <!-- Brand -->
      <router-link to="/mi-templo" class="desktop-rail__brand">
        <img src="/icons/icon-48.webp" alt="El Templo" class="desktop-rail__icon" />
        <img src="/icons/el-templo-title.png" alt="EL TEMPLO" class="desktop-rail__title-img" />
      </router-link>

      <!-- Navigation -->
      <nav class="desktop-rail__nav">
        <router-link
          v-for="tab in navTabs"
          :key="'rail-' + tab.key"
          :to="tab.to"
          class="desktop-rail__tab"
          :class="{ 'desktop-rail__tab--active': tab.active }"
          :aria-current="tab.active ? 'page' : undefined"
        >
          <q-icon :name="tab.icon" :size="tab.size ?? '24px'" />
          <span class="desktop-rail__label">{{ tab.label }}</span>
          <span
            v-if="tab.dot"
            class="tab-dot desktop-rail__badge"
            role="status"
            :aria-label="tab.dot.label"
          />
        </router-link>
      </nav>

      <!-- Profile + Logout -->
      <div v-if="authStore.isAuthenticated" class="desktop-rail__actions">
        <router-link
          to="/profile"
          class="desktop-rail__tab"
          :class="{ 'desktop-rail__tab--active': route.path.startsWith('/profile') }"
        >
          <q-icon name="person" size="24px" />
          <span class="desktop-rail__label">Mi Perfil</span>
        </router-link>
        <!-- Fase 215 (D-17, D-18): bandeja de notificaciones, entre Mi Perfil y Salir. -->
        <router-link
          to="/notificaciones"
          class="desktop-rail__tab"
          :class="{ 'desktop-rail__tab--active': route.name === 'notifications' }"
          :aria-label="bellAriaLabel(inboxStore.unreadCount)"
          :aria-current="route.name === 'notifications' ? 'page' : undefined"
        >
          <q-icon
            :name="inboxStore.unreadCount > 0 ? 'notifications' : 'notifications_none'"
            size="24px"
          />
          <span class="desktop-rail__label">Notificaciones</span>
          <NotificationCountBadge :count="inboxStore.unreadCount" placement="rail" />
        </router-link>
        <button class="desktop-rail__tab desktop-rail__tab--btn" @click="onLogout">
          <q-icon name="logout" size="24px" />
          <span class="desktop-rail__label">Salir</span>
        </button>
      </div>
    </aside>

    <q-page-container :class="{ 'with-desktop-rail': isDesktop }">
      <!-- Encabezado de Mi Templo — solo celular (se va con el scroll). Fase 214: un solo componente. -->
      <div v-if="!isDesktop && isMiTemplo && authStore.isAuthenticated" class="mobile-greeting">
        <MiTemploHeader />
      </div>
      <router-view />
    </q-page-container>

    <!-- Check-in FAB (hidden for Templo Online / virtual branch members) -->
    <q-btn
      v-if="showCheckInFab && !isDesktop"
      fab
      no-caps
      icon="qr_code_scanner"
      label="Marcar asistencia"
      aria-label="Marcar asistencia"
      class="check-in-fab check-in-fab--extended"
      :class="{ 'check-in-fab--with-footer': !isDesktop }"
      @click="router.push('/check-in')"
    />

    <!-- Tip de primer uso del QR (SPEC "Empezá acá" A2): globo persistente
         anclado al FAB, una sola vez por socio (useTipsSeenStorage). -->
    <transition name="fade">
      <div
        v-if="showQrTip"
        class="check-in-fab-tip"
        :class="{ 'check-in-fab-tip--with-footer': !isDesktop }"
        role="status"
      >
        <p class="check-in-fab-tip__text">{{ qrTipMessage }}</p>
        <q-btn
          flat
          dense
          no-caps
          label="Entendido"
          class="check-in-fab-tip__btn"
          @click="dismissQrTip"
        />
      </div>
    </transition>

    <!-- Mobile bottom tab bar -->
    <q-footer v-if="!isDesktop" elevated class="mobile-footer">
      <div class="mobile-tabs">
        <router-link
          v-for="tab in navTabs"
          :key="tab.key"
          :to="tab.to"
          class="mobile-tab"
          :class="{ 'mobile-tab--active': tab.active }"
          :aria-current="tab.active ? 'page' : undefined"
        >
          <q-icon :name="tab.icon" :size="tab.size ?? '24px'" />
          <span class="mobile-tab__label">{{ tab.label }}</span>
          <span
            v-if="tab.dot"
            class="tab-dot mobile-tab__badge"
            role="status"
            :aria-label="tab.dot.label"
          />
        </router-link>
      </div>
    </q-footer>

    <!-- Fase 219.1 (D-01, D-20): consentimiento de la comunidad. Va primero que todo; mientras esté
         pendiente ningún otro pop-up se abre. -->
    <CommunityConsentDialog />

    <!-- First-login soft pre-prompt for push notifications (native only). -->
    <PushPermissionDialog />

    <!-- Improvement proposal pop-up (aviso de sistema `improvement_prompt`,
         D-09: cadencia editable server-side). -->
    <ImprovementPromptDialog />

    <!-- Class rating pop-up (aviso de sistema `rating_prompt`, D-08: cadencia
         editable server-side; la guarda por clase sigue siendo local). -->
    <RatingPromptDialog />

    <!-- Plan expiry pop-up (aviso de sistema `plan_expiry`, D-10: regla de
         disparo fija en código, texto y botón editables). -->
    <PlanExpiryDialog />

    <!-- Fase 223 (D-09): pieza lista para compartir. Misma cola de un pop-up por arranque. -->
    <SharePieceSplash />

    <!-- Aviso genérico creado por el staff (D-06/D-07: gana su turno cuando
         no compite con ninguno de los 3 anteriores). -->
    <AvisoPromptDialog />

    <!-- Pop-up único de dirección (socios de sedes de Mar del Plata sin dirección cargada): solo
         en Mi Templo y solo si en esta apertura no salió ninguno de los anteriores. -->
    <AddressPromptDialog />
  </q-layout>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useQuasar } from 'quasar'
import { useAuthStore } from 'stores/useAuthStore'
import { useUserStore } from 'stores/useUserStore'
import { useProgressionStore } from 'src/modules/progression/stores/progressionStore'
import { useCommunicationsStore } from 'src/stores/useCommunicationsStore'
import { useAvisosStore } from 'src/stores/useAvisosStore'
import { useCommunityConsentStore } from 'src/stores/useCommunityConsentStore'
import { useNovedadesStore } from 'src/stores/useNovedadesStore'
import { useEncuentrosStore } from 'src/stores/useEncuentrosStore'
import { useComienzoStore } from 'src/stores/useComienzoStore'
import { useCaminoStore } from 'src/stores/useCaminoStore'
import { resetCaminoEvents } from 'src/modules/camino/camino-events'
import { resetReachedHome } from 'src/modules/camino/reached-home'
import { resolveCaminoEntryMode } from 'src/modules/camino/entry'
import { resolveCaminoAutoStepRoute } from 'src/modules/camino/auto-step'
import { createLogger } from 'src/utils/logger'
import { useYearEntryStore } from 'src/stores/useYearEntryStore'
import { useSponsorsStore } from 'src/stores/useSponsorsStore'
import { useTodayBookingStore } from 'src/stores/useTodayBookingStore'
import { useStretchStore } from 'src/stores/useStretchStore'
import { useAuraGiftsStore } from 'src/stores/useAuraGiftsStore'
import { useCardHadContentStore } from 'src/stores/useCardHadContentStore'
import CommunityConsentDialog from 'src/components/CommunityConsentDialog.vue'
import PushPermissionDialog from 'src/components/PushPermissionDialog.vue'
import ImprovementPromptDialog from 'src/components/ImprovementPromptDialog.vue'
import RatingPromptDialog from 'src/components/RatingPromptDialog.vue'
import PlanExpiryDialog from 'src/components/PlanExpiryDialog.vue'
import SharePieceSplash from 'src/modules/share/components/SharePieceSplash.vue'
import { useSharePieceStore } from 'src/stores/useSharePieceStore'
import AvisoPromptDialog from 'src/components/AvisoPromptDialog.vue'
import AddressPromptDialog from 'src/components/AddressPromptDialog.vue'
import MiTemploHeader from 'src/components/MiTemploHeader.vue'
import MemberAvatar from 'src/components/MemberAvatar.vue'
import NotificationBell from 'src/components/NotificationBell.vue'
import { useLogout } from 'src/composables/useLogout'
import NotificationCountBadge from 'src/components/NotificationCountBadge.vue'
import { useNotificationsInboxStore } from 'src/stores/useNotificationsInboxStore'
import { bellAriaLabel } from 'src/utils/notifications-view'
import HeaderLevelDropdown from 'src/modules/training/components/HeaderLevelDropdown.vue'
import { useTipsSeenStorage } from 'src/composables/useTipsSeenStorage'
import { TIPS_CONTENT } from 'src/config/tips-content'
import { isNewMember } from 'src/modules/guia/new-member'
import {
  comienzoAutoOpenStatus,
  decideIntroAutoOpen,
  INTRO_AUTO_OPEN_ROUTE,
} from 'src/modules/guia/intro-auto-open'
import { AGORA_PATH, buildNavTabs, oraculoNotices } from 'src/utils/nav-tabs'
import { useAgoraStore } from 'src/stores/useAgoraStore'
import { usePlanSummaryStore } from 'src/stores/usePlanSummaryStore'
import { useAchievementsStore } from 'src/stores/useAchievementsStore'
import { maybeRequestReview } from 'src/utils/in-app-review'
import { DEFAULT_BRANCH_TZ } from 'src/utils/tz'
import { nextHeaderPhotoHidden, showsBarPhoto, shownPhotoUrl } from 'src/utils/bar-profile-photo'

const log = createLogger('MainLayout')
const $q = useQuasar()
const { logout: onLogout } = useLogout()
const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()
const userStore = useUserStore()
const progressionStore = useProgressionStore()
const communicationsStore = useCommunicationsStore()
const avisosStore = useAvisosStore()
const consentStore = useCommunityConsentStore()
const novedadesStore = useNovedadesStore()
const encuentrosStore = useEncuentrosStore()
const comienzoStore = useComienzoStore()
const caminoStore = useCaminoStore()
const yearEntryStore = useYearEntryStore()
const agoraStore = useAgoraStore()
const sponsorsStore = useSponsorsStore()
const todayBookingStore = useTodayBookingStore()
const stretchStore = useStretchStore()
const giftsStore = useAuraGiftsStore()
const cardFlags = useCardHadContentStore()
const inboxStore = useNotificationsInboxStore()
const planSummaryStore = usePlanSummaryStore()
const sharePieceStore = useSharePieceStore()
const achievementsStore = useAchievementsStore()

// Fase 228 (P-12): ya se atendió el salto solo de esta apertura (se declara antes de los `watch` con
// `immediate`, que lo bajan al desloguear). Ver el `watch` de `avisosStore.prompt` más abajo.
let caminoAutoStepHandled = false
// Fase 228 (P-12): cuándo se pidió la cola de avisos (el store prende `loading` al pedirla). Una respuesta tardía
// no abre nada solo: se sabe cuánto tardó con esta marca.
let avisosAskedAt: number | null = null

// Fase 193 (D-20/D-21): hidrata el número de ventas del servidor + el texto
// por defecto de WhatsApp una vez por sesión, mismo patrón `watch` +
// `immediate: true` que los 4 diálogos globales de abajo (ver
// PlanExpiryDialog.vue). MainLayout es el único punto montado siempre que hay
// sesión activa, tanto en boot con token persistido como en login recién
// hecho — cubre ambos caminos de hidratación del perfil sin duplicar lógica
// en boot/auth.ts y useAuthStore.login()/register().
watch(
  () => authStore.isAuthenticated,
  (isAuth) => {
    if (isAuth) void communicationsStore.loadConfig()
  },
  { immediate: true },
)

// Fase 193 (D-06/D-07): un único punto que pide "qué pop-up toca hoy" — la
// app ya NO arbitra, cada uno de los 4 diálogos de abajo (PushPermissionDialog
// queda fuera, D-07) solo reacciona al getter que le corresponde en
// `avisosStore`. `reset()` al desloguear limpia el estado de la apertura
// anterior para que la próxima sesión evalúe de cero.
watch(
  () => authStore.isAuthenticated,
  (isAuth) => {
    if (isAuth) {
      // Fase 219.1 (D-20, Propuesto 1): primero se confirma el perfil fresco; la cola de avisos
      // (el `evaluate` del store de avisos) espera a que `consentStore.gate` sea 'clear' (watch de abajo).
      void consentStore.ensureChecked()
      // Pelotita de Planes: el flag viene en plan-status, que viaja dentro de la carga del socio.
      // ensureMemberState comparte la promesa con el boot y con Mi Templo, y cubre el boot con token
      // y el login recién hecho (el boot no corre en ese caso). Fase 203 (SC-4): un solo plan-status.
      void userStore.ensureMemberState()
      // D-04/D-06: turno de hoy + reloj de la ventana ±20 min (compartido con Mi Templo).
      void todayBookingStore.load()
      todayBookingStore.startClock()
      // Fase 203 (D-02): flags "tuvo contenido" del socio. Cubre el login sin reinicio; si el
      // boot ya los hidrató para este socio es un no-op.
      const userId = authStore.user?.id
      if (userId !== undefined) void cardFlags.hydrate(userId)
      // Fase 215 (D-17): contador de la campana al iniciar sesión (fail-open: nunca lanza).
      void inboxStore.refreshCount()
    } else {
      avisosStore.reset()
      // Fase 228 (P-12): el salto solo es una vez por apertura; la próxima sesión arranca de cero.
      caminoAutoStepHandled = false
      avisosAskedAt = null
      // Consentimiento de la comunidad (fase 219.1): la respuesta de esta apertura no se arrastra al siguiente socio.
      consentStore.reset()
      // Novedades de Mi Templo: la próxima sesión (otro socio/sede) arranca de cero.
      novedadesStore.reset()
      // Encuentros (fase 219, T-219-37): el próximo encuentro y su estado no se arrastran al siguiente socio.
      encuentrosStore.reset()
      // El comienzo (fase 222.1, T-222.1-29): el avance del socio anterior no se arrastra al siguiente.
      comienzoStore.reset()
      // Tu camino (fase 228): el avance y los eventos pendientes del alumno anterior no se arrastran al siguiente.
      caminoStore.reset()
      resetCaminoEvents()
      // El evento de llegada a Mi Templo (228-21) se manda una vez por apertura y por alumno.
      resetReachedHome()
      // Entrada «Tu 2026» de Mi Templo: el año del socio anterior no se arrastra al siguiente.
      yearEntryStore.reset()
      // Ágora (fase 221, T-221-73): lo que tenía en memoria (conteo, encuentros, Olimpo) no se arrastra al siguiente socio.
      agoraStore.reset()
      // Resumen del plan (fase 220, T-220-01): el plan del alumno anterior no se arrastra al siguiente.
      planSummaryStore.reset()
      // Patrocinadores (D-20): el feed (y sus vistas) de un socio no se arrastra al siguiente.
      sponsorsStore.reset()
      // Reservas del socio anterior + reloj: nada vivo tras el logout.
      todayBookingStore.reset()
      // Estiramiento post-clase (fase 213): la oferta del socio anterior no se arrastra al siguiente.
      stretchStore.reset()
      // Regalos de Aura (fase 215, T-215-21-02): los pendientes del socio anterior no se arrastran.
      giftsStore.reset()
      // Flags "tuvo contenido" (D-02): los del socio anterior no se arrastran al siguiente.
      cardFlags.reset()
      // Stats/check-ins (fase 203): `statsLoaded` y los datos del socio anterior no se arrastran.
      progressionStore.reset()
      // Fase 215 (T-215-19-01): el contador del socio anterior no se arrastra al siguiente.
      inboxStore.reset()
      // Fase 223 (T-223-61): la pieza que se iba a compartir no se arrastra al siguiente socio.
      sharePieceStore.reset()
      // Hazañas (fase 226): las monedas del alumno anterior no se arrastran al siguiente.
      achievementsStore.reset()
    }
  },
  { immediate: true },
)

// Fase 228 (P-12, T-11): los ping pongs II-VII entran por la cola del servidor; el orden y el uno por día los
// decide la API. Acá solo se decide si la app los abre sola: una vez por apertura y solo desde Mi Templo (la
// decisión pura vive en `modules/camino/auto-step.ts`; un deep link, un toque de notificación o cualquier pantalla
// donde el alumno ya esté haciendo algo gana). Si la navegación falla, el alumno queda donde estaba.
watch(
  () => avisosStore.loading,
  (loading) => {
    if (loading) avisosAskedAt = Date.now()
  },
)
watch(
  () => avisosStore.prompt,
  (prompt) => {
    if (prompt === null || prompt.kind !== 'camino_step') return
    if (!authStore.isAuthenticated || consentStore.gate !== 'clear') return
    const target = resolveCaminoAutoStepRoute({
      prompt,
      currentRouteName: typeof route.name === 'string' ? route.name : null,
      alreadyHandled: caminoAutoStepHandled,
      waitedMs: avisosAskedAt === null ? null : Date.now() - avisosAskedAt,
    })
    if (target === null) return
    caminoAutoStepHandled = true
    router.push(target).catch((err: unknown) => {
      log.warn('Camino auto step navigation failed', {
        error: err instanceof Error ? err.message : String(err),
      })
    })
  },
)

// Fase 219.1 (D-20, Propuesto 1: un pop-up por apertura): la cola de avisos del servidor (vencimiento,
// aviso del staff, calificar, sugerencia) solo se evalúa cuando no hay nada que preguntar del
// consentimiento ('clear'). Con 'handled' (respondió o usó "Responder la próxima vez") no se evalúa en
// esta apertura; `evaluate` ya es idempotente por apertura.
watch(
  () => consentStore.gate,
  (gate) => {
    if (gate === 'clear' && authStore.isAuthenticated) {
      // Si esta apertura arrancó volviendo a Compartir (el teléfono cerró la app con la cámara
      // abierta), no se abre ningún aviso: quedaría tapado por esa pantalla y se daría por visto.
      if (!sharePieceStore.resumed) void avisosStore.evaluate()
      // Fase 221 D-24: conteo del punto de Ágora. Acción automática: espera al consentimiento (220 D-04). No lanza.
      void agoraStore.refreshUnseenCount()
      // Fase 222.1 (DP-8): la apertura de Empezá acá espera este dato. Fail-open: con falla, todo sigue como
      // antes. Mi Templo comparte el pedido en vuelo.
      void comienzoStore.load()
    }
  },
  { immediate: true },
)

// Fase 213 (T-213-35): refresca la oferta de estiramiento solo para quien registró asistencia hoy y
// todavía no estiró (el servidor decide si ya terminó la clase). Sin intervalos propios: cuelga de
// los mismos puntos que el turno de hoy. Fail-open: `load()` nunca lanza y una falla deja la card
// como está (fase 203).
function refreshStretch(): void {
  if (todayBookingStore.attendanceMarkedAt === null) return
  if (stretchStore.cardInput.status === 'done') return
  void stretchStore.load()
}

// Asistencia recién registrada (null -> valor): primera consulta del estiramiento. Puede seguir en
// `none` hasta que termine la clase; el próximo refresco (volver a primer plano) lo trae.
watch(
  () => todayBookingStore.attendanceMarkedAt,
  (marked, prev) => {
    if (prev === null && marked !== null && authStore.isAuthenticated) {
      refreshStretch()
      // Fase 215: la asistencia recién marcada puede abrir el regalo de esa clase.
      void giftsStore.load()
    }
  },
)

// Refresca el turno de hoy al volver del escáner o de reservar (D-06).
watch(
  () => route.path,
  (path) => {
    if (authStore.isAuthenticated && (path === '/mi-templo' || path === '/reservas')) {
      void todayBookingStore.load()
    }
    // Fase 215: al volver a Mi Templo los regalos pendientes se piden de nuevo (sin intervalos).
    if (authStore.isAuthenticated && path === '/mi-templo') void giftsStore.load()
  },
)

// Fase 203 (D-08, Pitfall 7): si el boot cargó los turnos con la zona por defecto (perfil tardío),
// se recargan con la real cuando llega el perfil. Si la carga en vuelo (`loadedTz` todavía null) ya
// salió con esa misma zona, no se repite: el perfil llega con `prevTz === null`, o sea, zona por defecto.
watch(
  () => userStore.profile?.branchTimezone ?? null,
  (tz, prevTz) => {
    if (!tz || !authStore.isAuthenticated) return
    const inFlightWithThisTz =
      todayBookingStore.loadedTz === null && tz === (prevTz ?? DEFAULT_BRANCH_TZ)
    if (todayBookingStore.loadedTz !== tz && !inFlightWithThisTz) {
      void todayBookingStore.load()
      refreshStretch()
    }
  },
)

// Al volver de segundo plano también: una reserva hecha por recepción o desde
// otro teléfono no pasa por un cambio de ruta, y sin recarga el botón QR no
// aparece aunque el socio esté en la ventana ±20 min. Con el perfil pendiente
// (boot optimista) se reintenta acá: si el socio no navega, el esqueleto del saludo
// y de la card de hoy no se resolvería solo (hoy solo se reintenta al navegar).
function onVisibilityChange(): void {
  if (document.visibilityState === 'visible' && authStore.isAuthenticated) {
    void todayBookingStore.load()
    refreshStretch()
    // Fase 215: contador de la campana al volver a primer plano (una consulta liviana por evento).
    void inboxStore.refreshCount()
    if (userStore.profileStale) void userStore.retryProfileLoad()
    // Fase 221 D-24: un encuentro publicado con la app abierta prende el punto al volver a primer plano, sin
    // reiniciar. Mismo control de consentimiento que el watch de arriba (220 D-04).
    if (consentStore.gate === 'clear') void agoraStore.refreshUnseenCount()
    // Fase 222.1: una clase marcada por el staff, por Wellhub o desde otro teléfono abre la siguiente sección
    // de El comienzo sin pasar por un cambio de ruta (Mi Templo no tiene pull-to-refresh). Mismo control de
    // consentimiento: es una acción automática del layout.
    if (consentStore.gate === 'clear') void comienzoStore.load()
  }
}

onMounted(() => document.addEventListener('visibilitychange', onVisibilityChange))

onUnmounted(() => {
  document.removeEventListener('visibilitychange', onVisibilityChange)
  todayBookingStore.stopClock()
})

// Fase 195 (D-14): pedido de reseña nativa de las tiendas, neutral (sin
// preguntar antes si le gusta la app). `maybeRequestReview` decide solo: nada
// en web, nada antes de 14 días de uso, y como mucho una vez cada 120 días.
// Fase 219.1 (Propuesto 1): tampoco se pide mientras el pop-up de la comunidad esté pendiente o recién atendido.
watch(
  () => authStore.isAuthenticated && consentStore.gate === 'clear',
  (ready) => {
    if (ready) void maybeRequestReview()
  },
  { immediate: true },
)

// SPEC "Empezá acá" B — apertura automática: la primera vez que un socio
// entra DESPUÉS de completar el onboarding (o ya lo tenía completo) y nunca
// vio las historias, se abren solas una vez navegando a la Guía
// (`/training/guia`, SPEC "La Guía pasa a ser las historias" 2026-09-24: ya
// no hay una pantalla `empeza-aca` separada, las historias SON la Guía).
// `introStoriesChecked` acota la decisión a la primera vez que el perfil está
// disponible en esta sesión — MainLayout persiste durante toda la sesión (no
// se remonta entre navegaciones), así que esto nunca se re-evalúa hasta el
// próximo login. Si el socio cambia de tab antes del final, GuiaPage ya
// registró "seen" y actualizó `userStore.profile` — no vuelven a abrirse solas.
let introStoriesChecked = false
// Fase 219.1 (Propuesto 1): decide solo con `gate` 'clear'. Con 'handled' marca la decisión sin abrir nada
// (la Guía vuelve a abrirse sola en la próxima apertura); con 'unknown' o 'pending' espera.
// Fase 220 (D-03, D-04): la decisión vive en `intro-auto-open.ts` con su tabla de verdad; navega a las
// historias, no a la portada de Oráculo.
// Fase 222.1 (DP-8): quien tiene la tarjeta no recibe la apertura; mientras no llega el dato, espera sin
// marcar el intento.
watch(
  [() => userStore.profile, () => consentStore.gate, () => comienzoStore.loaded],
  ([profile, gate]) => {
    const decision = decideIntroAutoOpen({
      profile,
      gate,
      alreadyChecked: introStoriesChecked,
      routeName: route.name,
      now: new Date(),
      // Fase 228 (P-15): el alumno del camino nuevo no recibe la Guía abierta sola.
      caminoMode: resolveCaminoEntryMode(profile),
      comienzo: comienzoAutoOpenStatus({
        loaded: comienzoStore.loaded,
        ok: comienzoStore.lastLoadOk,
        state: comienzoStore.state,
      }),
    })
    if (decision === 'wait') return
    introStoriesChecked = true
    if (decision === 'open') void router.push(INTRO_AUTO_OPEN_ROUTE)
  },
  { immediate: true },
)

const isDesktop = computed(() => $q.screen.width >= 768)
const isMiTemplo = computed(() => route.path === '/mi-templo')
// Sketch 050: la portada de Ágora (solo `/agora`, no el Olimpo ni la lista) apoya su línea "Ágora · la plaza de El
// Templo" pegada a la barra de arriba, así que la barra no lleva sombra (igual que en Mi Templo).
const isAgoraCover = computed(() => route.path === AGORA_PATH)
// Fase 219 (Hallazgo 4): la página del encuentro lleva la portada hasta arriba, sin el encabezado de la app.
const isEncuentroPage = computed(() => route.name === 'encuentro')
// Fase 214 (D-55, D-62): selector de nivel en la barra de celular, solo dentro de Entrenar.
const showLevelSelector = computed(
  () => route.name === 'training' && authStore.isAuthenticated && userStore.activeLevel !== null,
)
// #19: en celulares angostos el selector muestra solo el ícono del nivel; el título no se oculta.
const isNarrowBar = computed(() => $q.screen.width < 480)

// Foto de perfil en la barra (sketch 038). Se guarda solo el sí/no, y se escribe únicamente cuando
// cambia: el layout avisa cada movimiento del scroll y no hay que redibujar por cada uno.
const headerPhotoHidden = ref(false)
function onLayoutScroll(details: { position: number }): void {
  // Con un diálogo u hoja abierta Quasar fija el body (clase `q-body--prevent-scroll`) y el scroll
  // pasa a 0 sin que el socio se haya movido: ese aviso se ignora.
  const scrollLocked = document.body.classList.contains('q-body--prevent-scroll')
  const hidden = nextHeaderPhotoHidden(headerPhotoHidden.value, details.position, scrollLocked)
  if (hidden !== headerPhotoHidden.value) headerPhotoHidden.value = hidden
}
const barPhotoUrl = computed(() => shownPhotoUrl(userStore.profile?.photo))
// Si la imagen no carga (URL firmada vencida) vuelve el ícono. Una URL nueva vuelve a intentar: en
// Mi Templo el encabezado ya pide `/me` de nuevo cuando le pasa lo mismo.
const barPhotoFailed = ref(false)
watch(barPhotoUrl, () => {
  barPhotoFailed.value = false
})
const showBarPhoto = computed(() =>
  showsBarPhoto({
    url: barPhotoUrl.value,
    failed: barPhotoFailed.value,
    isMiTemplo: isMiTemplo.value,
    headerPhotoHidden: headerPhotoHidden.value,
  }),
)

const showCheckInFab = computed(() => {
  if (!authStore.isAuthenticated) return false
  if (!userStore.profile) return false
  if (userStore.profile.branchIsVirtual) return false
  if (!userStore.hasActiveSubscription) return false
  // Solo en la ventana ±20 min de una reserva `reservado` de hoy, misma ventana
  // que el server. Fuera de la ventana escanear siempre falla (D-06).
  if (!todayBookingStore.fabVisible) return false
  return route.path === '/mi-templo' || route.path === '/reservas'
})

// SPEC "Empezá acá" A2 — tip de primer uso del QR de check-in: se muestra
// una sola vez por socio (useTipsSeenStorage), la primera vez que el FAB se
// vuelve visible. `qrTipChecked` evita re-consultar el storage en cada
// recomputo de `showCheckInFab` (cambia de página en página) — solo importa
// la PRIMERA vez que se hizo visible en esta sesión.
const tipsStorage = useTipsSeenStorage()
const qrTipMessage = TIPS_CONTENT['qr-checkin'].message
const showQrTip = ref(false)
let qrTipChecked = false

watch(
  showCheckInFab,
  (visible) => {
    if (!visible || qrTipChecked) return
    const userId = userStore.profile?.id
    if (!userId) return
    qrTipChecked = true
    // Globos de primer uso: solo socios nuevos (ver new-member.ts).
    if (!isNewMember(userStore.profile?.memberSince)) return
    void tipsStorage.hasSeen(userId, 'qr-checkin').then((seen) => {
      if (!seen) showQrTip.value = true
    })
  },
  { immediate: true },
)

async function dismissQrTip() {
  showQrTip.value = false
  const userId = userStore.profile?.id
  if (userId) await tipsStorage.markSeen(userId, 'qr-checkin')
}

// Fase 220: la lista de botones, el botón activo y el punto viven en `src/utils/nav-tabs.ts` (con
// tests); la barra de abajo y el riel recorren esta misma `navTabs`. Los avisos usan las mismas
// entradas que la portada de Oráculo, así el botón y las tarjetas no se contradicen.
const oraculoNoticesNow = computed(() =>
  oraculoNotices({
    role: userStore.profile?.role ?? null,
    introStoriesSeenAt: userStore.profile?.introStoriesSeenAt,
    memberSince: userStore.profile?.memberSince,
    hasUnseenPlanUpdate: userStore.planStatus?.hasUnseenPlanUpdate,
    now: new Date(),
  }),
)

const navTabs = computed(() =>
  buildNavTabs({
    notices: oraculoNoticesNow.value,
    path: route.path,
    evaluationEligible: progressionStore.evaluationEligible,
    agoraUnseen: agoraStore.unseenCount,
  }),
)
</script>

<style scoped lang="scss">
@import 'src/css/brand';
@import 'src/css/premium-card';
@import 'src/css/quasar.variables.scss';

// D-16 fase 199: la foto va DETRÁS de páginas y cards. z-index negativo dentro
// del stacking context raíz: se pinta sobre el fondo crema del body/canvas y
// debajo de todo el contenido en flujo. Antes iba después de q-page-container
// con z-index 0 y velaba las cards.
.app-bg {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100lvh;
  background: url('/bars-open.webp') left center / cover no-repeat;
  filter: saturate(0.3) sepia(0.4) contrast(1.05);
  opacity: 0.08;
  pointer-events: none;
  z-index: -1;
}

.main-header {
  background: linear-gradient(135deg, $brand-terracotta 0%, $brand-aged-gold 100%);

  // Android safe area — Quasar only handles iOS via q-ios-padding class
  body.platform-android & {
    padding-top: env(safe-area-inset-top, 0px);
  }

  &--unified {
    background: linear-gradient(135deg, $brand-terracotta 0%, $brand-aged-gold 100%);
  }

  &--desktop {
    padding-left: 64px;
    background: transparent !important;
    box-shadow: none !important;

    @media (min-width: 1025px) {
      padding-left: 200px;
    }

    // El degradé lo pone el propio encabezado (hereda este radio).
    .mi-templo-header-wrap {
      border-radius: 0 0 12px 12px;
    }
  }
}

.main-header--desktop .q-toolbar,
.main-header--desktop .mi-templo-header-wrap {
  max-width: 630px;
  margin-left: auto;
  margin-right: auto;
}

// En escritorio el encabezado tenía 16 arriba (en celular, 8).
.main-header--desktop .mi-templo-header-wrap :deep(.mth) {
  padding-top: 16px;
}

// #19: ancho de la barra de celular. Fijos y sin encogerse: logo 32, selector de nivel (solo ícono
// por debajo de 480 px, unos 52 más 4 de margen) y los tres botones de 44. El que se adapta es el
// título: su imagen se escala dentro del espacio que queda (`object-fit: contain`), nunca se corta
// ni se oculta. Cuentas del espacio para el título en Entrenar (con selector), con el relleno lateral
// de la barra y el aire del título que se ajustan por debajo de 400 px:
//   320 px: 320 - 20 - 132 - 56 - 6 - 32 - 6 = 68 px (se ve al 64 %)
//   360 px: 360 - 24 - 132 - 56 - 6 - 32 - 6 = 104 px (al 98 %; el tamaño completo son 106 px)
//   375 px: 119 px (tamaño completo)
// Fuera de Entrenar (sin selector) sobran 56 px más.
.header-title {
  display: flex;
  align-items: center;
  gap: 10px;
  // El aire derecho de Quasar (12) pasa a 6: es el último espacio libre de la barra.
  padding-right: 6px;
}

.header-title-img {
  flex: 0 1 auto;
  min-width: 0;
  max-width: 100%;
  height: 40px;
  width: auto;
  object-fit: contain;
  object-position: left center;
}

// 2026-12-14 (Franco): el logo y el título arrancan donde arranca la foto de la barra de Mi Templo
// (`.mth` en MiTemploHeader.vue: 16 px de relleno, 12 por debajo de 360). Si cambia uno, cambia el
// otro: lo cuida `mi-templo-medals-source.test.ts`. El título pierde esos píxeles (4 a 320 px, 8 entre
// 360 y 399) y se escala solo; el lado derecho no cambia.
.main-header :deep(.q-toolbar) {
  padding-left: 16px;
}

@media (max-width: 399px) {
  .header-title {
    gap: 6px;
  }

  .main-header :deep(.q-toolbar) {
    padding-right: 8px;
  }
}

@media (max-width: 359px) {
  .main-header :deep(.q-toolbar) {
    padding-left: 12px;
  }
}

.header-level-bar {
  margin-right: 4px;
  flex-shrink: 0;
}

// Fase 215 (UI-SPEC Pantalla 3): perfil, campana y salir pasan de 42 a 44 de caja (regla de
// tocables de 44 de la 214) y no se encogen: el que se encoge es el título.
.bar-btn-44 {
  min-width: 44px;
  min-height: 44px;
  flex-shrink: 0;
}

// Foto de perfil en la barra (sketch 038). El ícono y la foto ocupan el mismo lugar del botón: al
// mostrarse la foto, el ícono se achica y se va y la foto sube. La foto se queda montada (solo se
// oculta) para no volver a pedir la imagen en cada scroll.
.bar-profile {
  // La foto se centra contra el botón y no contra su contenido (igual que el badge de la campana).
  :deep(.q-btn__content) {
    position: static;
  }

  &__icon {
    transition:
      opacity 180ms ease,
      transform 180ms ease;
  }

  // Dos clases para ganarle al `position: relative` propio del avatar.
  .bar-profile__photo {
    position: absolute;
    top: 50%;
    left: 50%;
    margin: -16px 0 0 -16px;
    opacity: 0;
    transform: translateY(9px) scale(0.7);
    transition:
      opacity 220ms ease,
      transform 220ms ease;
    pointer-events: none;

    // Aro más fino que el del encabezado (3 en vez de 4): la foto con aro mide 38 dentro del botón
    // de 44.
    &.member-avatar--ring-gold {
      box-shadow:
        0 0 0 1.5px $pd-gold-tint,
        0 0 0 3px $pd-gold;
    }

    &.member-avatar--ring-white {
      box-shadow:
        0 0 0 1.5px rgba(255, 255, 255, 0.55),
        0 0 0 3px #fff;
    }
  }

  &--photo {
    .bar-profile__icon {
      opacity: 0;
      transform: scale(0.55);
    }

    .bar-profile__photo {
      opacity: 1;
      transform: none;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    &__icon,
    .bar-profile__photo {
      transition: none;
    }
  }
}

.header-logo {
  flex: none;
  height: 32px;
  width: 32px;
  border-radius: 6px;
  background-color: #f5f0e8;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.2);
}

/* ------------------------------------------------------------------
   Mobile Greeting (scrolls with content)
   ------------------------------------------------------------------ */
.mobile-greeting {
  position: relative;
  z-index: 1;
  background: linear-gradient(135deg, $brand-terracotta 0%, $brand-aged-gold 100%);
  margin: -1px 0 0; // close gap with header
}

/* ------------------------------------------------------------------
   Desktop Side Rail
   ------------------------------------------------------------------ */
.desktop-rail {
  position: fixed;
  left: 0;
  top: 0;
  bottom: 0;
  width: 64px;
  background: linear-gradient(180deg, $brand-aged-gold 0%, $brand-terracotta 100%);
  display: flex;
  flex-direction: column;
  z-index: 1999;
  transition: width 200ms ease;
  overflow: hidden;

  &:hover {
    width: 200px;
    box-shadow: 4px 0 16px rgba(0, 0, 0, 0.15);
  }

  @media (min-width: 1025px) {
    width: 200px;
  }
}

.desktop-rail__brand {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px 16px 8px;
  flex-shrink: 0;
  text-decoration: none;
}

.desktop-rail__icon {
  width: 32px;
  height: 32px;
  border-radius: 6px;
  background-color: #f5f0e8;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.2);
  flex-shrink: 0;
}

.desktop-rail__title-img {
  height: 40px;
  width: auto;
  opacity: 0;
  transition: opacity 200ms ease;

  .desktop-rail:hover & {
    opacity: 1;
  }

  @media (min-width: 1025px) {
    opacity: 1;
  }
}

.desktop-rail__nav {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 4px;
}

.desktop-rail__actions {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-bottom: 16px;
  border-top: 1px solid rgba(white, 0.15);
  margin-top: 8px;
  padding-top: 8px;
}

.desktop-rail__tab {
  position: relative;
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px 20px;
  color: #f2ede5; // inactiva: crema sólido, igual que la barra de abajo (fase 199-11, sketch 009 A)
  text-decoration: none;
  white-space: nowrap;
  transition:
    color 200ms ease,
    background-color 200ms ease;
  -webkit-tap-highlight-color: transparent;

  &:hover {
    background-color: rgba(white, 0.1);
  }

  // Activa: blanco + franja translúcida con filete a la izquierda, así se distingue sin
  // depender solo del color (el fondo y el filete son decoración; el texto sigue sólido).
  &--active,
  &--active:hover {
    color: #fff;
    background-color: rgba(white, 0.2);
    box-shadow: inset 3px 0 0 #fff;

    .desktop-rail__label {
      font-weight: 700;
    }
  }

  // Íconos imagen (SVG): no heredan `color`; a opacidad plena como los de la barra de abajo.
  :deep(.q-icon img) {
    opacity: 1;
  }

  &--btn {
    border: none;
    background: none;
    font: inherit;
    cursor: pointer;
    width: 100%;
  }
}

.desktop-rail__label {
  font-family: 'Geologica', sans-serif;
  font-size: 13px;
  font-weight: 500;
  letter-spacing: 0.02em;
  opacity: 0;
  transition: opacity 200ms ease;

  .desktop-rail:hover & {
    opacity: 1;
  }

  @media (min-width: 1025px) {
    opacity: 1;
  }
}

.desktop-rail__badge {
  position: absolute;
  top: 8px;
  left: 38px;
}

// Punto de novedad (evaluación, Empezá acá y plan cargado) en la barra y el rail. Crema con aro oscuro:
// un `q-badge` color primary era terracota sobre el degradé terracota y no se veía (sketch 028).
// Fase 220: el aspecto sale del mixin compartido con el punto de las tarjetas de Oráculo.
.tab-dot {
  @include pd-novelty-dot;
}

.with-desktop-rail {
  padding-left: 64px !important;

  @media (min-width: 1025px) {
    padding-left: 200px !important;
  }
}

.with-desktop-rail :deep(.q-page) {
  max-width: 630px;
  margin-left: auto;
  margin-right: auto;
}

/* ------------------------------------------------------------------
   Mobile Bottom Tab Bar
   ------------------------------------------------------------------ */
.mobile-footer {
  background: linear-gradient(135deg, $brand-aged-gold 0%, $brand-terracotta 100%);
  border-top: none;
  // Safe area for phones with home indicator — gradient fills below the tabs
  padding-bottom: env(safe-area-inset-bottom, 0px);
  // iOS Safari: force compositor layer to prevent fixed-position detach during scroll
  -webkit-backface-visibility: hidden;
  backface-visibility: hidden;
}

.mobile-tabs {
  display: flex;
  justify-content: space-around;
  align-items: center;
  height: 56px;
  padding: 0 4px;
}

.mobile-tab {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  flex: 1;
  height: 100%;
  text-decoration: none;
  color: #f2ede5; // inactiva: crema sólido (4.75 sobre el gradiente, D-15)
  transition: color 200ms ease;
  -webkit-tap-highlight-color: transparent;

  &--active {
    color: #fff;

    .mobile-tab__label {
      font-weight: 700;
    }
  }

  &__label {
    font-family: 'Geologica', sans-serif;
    font-size: 10px;
    font-weight: 500;
    letter-spacing: 0.02em;
  }

  &__badge {
    position: absolute;
    top: 4px;
    right: calc(50% - 16px);
  }

  // img-based icons (SVG via img: prefix) don't inherit CSS color.
  // El ícono no es texto (>= 3:1 alcanza): inactivo 0.9, activo 1.
  :deep(.q-icon img) {
    opacity: 0.9;
    transition: opacity 200ms ease;
  }

  &--active :deep(.q-icon img) {
    opacity: 1;
  }

  // Pestaña activa (sketch 009 A): píldora translúcida detrás del ícono que se estira
  // al activarse. El ícono blanco sobre la píldora queda ≥ 3:1 (no es texto).
  .q-icon {
    position: relative;
    z-index: 0;

    &::before {
      content: '';
      position: absolute;
      z-index: -1;
      left: 50%;
      top: 50%;
      width: 58px;
      height: 30px;
      border-radius: 999px;
      background: rgba(#fff, 0.2);
      opacity: 0;
      transform: translate(-50%, -50%) scaleX(0.5);
      transition:
        transform 250ms ease,
        opacity 200ms ease;
    }
  }

  &--active .q-icon::before {
    opacity: 1;
    transform: translate(-50%, -50%) scaleX(1);
  }

  @media (prefers-reduced-motion: reduce) {
    .q-icon::before {
      transition: none;
    }
  }
}

/* ------------------------------------------------------------------
   Check-in FAB
   ------------------------------------------------------------------ */
.check-in-fab {
  position: fixed;
  bottom: 24px;
  right: 24px;
  z-index: 100;

  &--with-footer {
    // Above mobile footer tabs (56px height + safe area)
    bottom: calc(56px + env(safe-area-inset-bottom, 0px) + 16px);
  }

  // D-06: extendido con "Marcar asistencia", solo aparece en la ventana ±20 min.
  &--extended {
    right: 16px;
    height: 56px;
    min-height: 56px;
    padding: 0 22px 0 18px;
    border-radius: 28px;
    background: #96593a;
    color: #fff;
    font-family: 'Geologica', sans-serif;
    font-weight: 600;
    font-size: 16px;
    box-shadow: 0 8px 20px rgba(150, 89, 58, 0.45);

    // Quasar centra el ícono del fab con `margin: auto` y pisa el `on-left`:
    // sin esto el ícono queda pegado al texto.
    :deep(.q-icon) {
      margin: 0 10px 0 0;
    }

    @media (prefers-reduced-motion: no-preference) {
      animation:
        fabIn 0.35s ease,
        pulse 2s ease-in-out 0.4s infinite;
    }
  }
}

@keyframes fabIn {
  from {
    transform: translateY(20px) scale(0.9);
    opacity: 0;
  }

  to {
    transform: none;
    opacity: 1;
  }
}

@keyframes pulse {
  50% {
    box-shadow:
      0 8px 20px rgba(150, 89, 58, 0.45),
      0 0 0 10px rgba(150, 89, 58, 0.15);
  }
}

/* ------------------------------------------------------------------
   Check-in FAB — tip de primer uso (SPEC "Empezá acá" A2)
   ------------------------------------------------------------------ */
.check-in-fab-tip {
  position: fixed;
  bottom: 100px;
  right: 16px;
  z-index: 101; // por encima del FAB
  max-width: 220px;
  padding: 12px 14px;
  border-radius: 14px;
  background: $primary;
  color: white;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.25);

  // Flechita apuntando al FAB
  &::after {
    content: '';
    position: absolute;
    bottom: -8px;
    right: 28px;
    border-width: 8px 8px 0;
    border-style: solid;
    border-color: $primary transparent transparent;
  }

  &--with-footer {
    bottom: calc(56px + env(safe-area-inset-bottom, 0px) + 92px);
  }
}

.check-in-fab-tip__text {
  margin: 0 0 6px;
  font-size: 13px;
  line-height: 1.4;
}

.check-in-fab-tip__btn {
  color: white;
  font-weight: 600;
  min-height: 28px;
  padding: 0 8px;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
