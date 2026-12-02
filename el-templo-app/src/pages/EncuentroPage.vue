<!-- Fase 219 (plan 12, D-02, D-12, D-29): página del encuentro (variante A del sketch 039). Cada fecha es
     un encuentro: `/encuentros/:id`. Dibuja lo que manda el servidor con el modelo de vista de
     `encuentro-view.ts` (D-23); todo texto sale de `ENCUENTROS_COPY` (D-25). Sin azul; el dorado es solo
     de la Aura. La barra de acciones va en un `q-page-sticky`: Quasar la ubica encima de la barra de
     abajo de la app, nunca la tapa. -->
<template>
  <q-page ref="pageRef" class="enc-page" :class="{ 'enc-page--no-footer': noFooter }">
    <div class="enc-page__col">
      <!-- Portada: a sangre, hasta arriba (sin encabezado de la app) -->
      <div class="enc-hero" :class="{ 'enc-hero--empty': !encuentro }">
        <div v-if="encuentro" class="enc-hero__img">
          <EncuentroCover :cover="encuentro.cover" />
        </div>
        <div class="enc-hero__shade" aria-hidden="true" />
        <button
          type="button"
          class="enc-hero__back"
          :aria-label="ENCUENTROS_COPY.back"
          @click="goBack"
        >
          <q-icon name="arrow_back" size="24px" aria-hidden="true" />
        </button>
        <template v-if="encuentro">
          <p class="enc-hero__kicker">{{ kicker }}</p>
          <div class="enc-hero__badge" role="img" :aria-label="dateAria">
            <span class="enc-hero__badge-month" aria-hidden="true">{{ badge.month }}</span>
            <span class="enc-hero__badge-day" aria-hidden="true">{{ badge.day }}</span>
          </div>
        </template>
      </div>

      <!-- Cargando -->
      <div
        v-if="status === 'loading'"
        class="enc-body"
        role="status"
        aria-busy="true"
        :aria-label="ENCUENTROS_COPY.loadingCard"
      >
        <q-skeleton type="text" width="70%" height="32px" :animation="skeletonAnimation" />
        <q-skeleton type="text" width="60%" :animation="skeletonAnimation" />
        <q-skeleton type="text" width="50%" :animation="skeletonAnimation" />
        <div class="enc-box enc-box--skeleton">
          <div class="enc-faces">
            <q-skeleton
              v-for="n in 6"
              :key="n"
              type="circle"
              size="40px"
              :animation="skeletonAnimation"
            />
          </div>
        </div>
      </div>

      <!-- Error de red o 5xx -->
      <div v-else-if="status === 'error'" class="enc-body enc-state" role="alert">
        <q-icon name="cloud_off" size="32px" class="enc-state__icon" aria-hidden="true" />
        <p class="enc-state__text">{{ ENCUENTROS_COPY.loadError }}</p>
        <q-btn
          unelevated
          no-caps
          class="enc-state__btn enc-state__btn--secondary"
          :label="ENCUENTROS_COPY.retry"
          @click="retry"
        />
      </div>

      <!-- No existe o no tiene acceso (404) -->
      <div v-else-if="status === 'notfound'" class="enc-body enc-state">
        <p class="enc-state__text">{{ ENCUENTROS_COPY.unavailable }}</p>
        <q-btn
          unelevated
          no-caps
          class="enc-state__btn"
          :label="ENCUENTROS_COPY.goToMiTemplo"
          @click="goToMiTemplo"
        />
      </div>

      <template v-else-if="encuentro">
        <!-- Aviso de cambio o cancelación (solo para quien puso "Asisto") -->
        <div v-if="notice" class="enc-notice" :class="`enc-notice--${notice.kind}`" role="status">
          <q-icon :name="notice.icon" size="20px" aria-hidden="true" />
          <div>
            <p class="enc-notice__title">{{ notice.title }}</p>
            <p class="enc-notice__detail">{{ notice.detail }}</p>
          </div>
        </div>

        <div class="enc-body" :class="{ 'enc-body--after-notice': notice }" :style="bodyStyle">
          <h1 class="enc-title" :class="{ 'enc-title--cancelled': ctaState === 'cancelado' }">
            {{ encuentro.title }}
          </h1>

          <div class="enc-tags">
            <span class="enc-tag">
              <q-icon
                :name="encuentro.mode === 'reservable' ? 'event_available' : 'groups'"
                size="16px"
                aria-hidden="true"
              />
              {{ who }}
            </span>
            <span v-if="encuentro.groupSize >= 2" class="enc-tag">
              <q-icon name="date_range" size="16px" aria-hidden="true" />
              {{ datesCountLabel(encuentro.groupSize) }}
            </span>
          </div>

          <!-- Cuándo -->
          <div class="enc-row">
            <q-icon name="schedule" size="20px" class="enc-row__icon" aria-hidden="true" />
            <div class="enc-row__text">
              <p class="enc-row__main">{{ dateLine }}</p>
              <p v-if="arrivalLine" class="enc-row__sub">{{ arrivalLine }}</p>
            </div>
          </div>

          <!-- Dónde -->
          <div v-if="placeName || placeAddress" class="enc-row">
            <q-icon name="place" size="20px" class="enc-row__icon" aria-hidden="true" />
            <div class="enc-row__text">
              <p class="enc-row__main">{{ placeName || placeAddress }}</p>
              <p v-if="placeName && placeAddress" class="enc-row__sub">{{ placeAddress }}</p>
              <button v-if="mapUrl" type="button" class="enc-link" @click="openMap">
                {{ ENCUENTROS_COPY.howToGet }}
              </button>
            </div>
          </div>

          <!-- Quiénes van -->
          <!-- UAT 2026-12-02: sin anotados no se muestra la caja (antes decía "Sé el primero"). -->
          <section
            v-if="encuentro.goingCount > 0"
            class="enc-box"
            :aria-label="ENCUENTROS_COPY.whoIsGoing"
          >
            <div class="enc-box__head">
              <h2 class="enc-box__kicker">{{ ENCUENTROS_COPY.whoIsGoing.toUpperCase() }}</h2>
              <button
                v-if="showFaces && sheetSource"
                type="button"
                class="enc-link enc-link--end"
                @click="openSheet"
              >
                {{ ENCUENTROS_COPY.seeAll }}
              </button>
            </div>

            <template v-if="encuentro.goingCount > 0">
              <p class="enc-box__counter" aria-live="polite">
                <strong class="enc-box__number">{{ counter.main }}</strong>
                <span v-if="counter.suffix" class="enc-box__suffix">{{ counter.suffix }}</span>
              </p>
              <div
                v-if="encuentro.capacity !== null"
                class="enc-bar-track"
                role="img"
                :aria-label="`${encuentro.goingCount} ${capacityLabel(encuentro.capacity)}`"
              >
                <div class="enc-bar-track__fill" :style="{ width: `${fillPercent}%` }" />
              </div>
              <p v-if="fullLine" class="enc-box__wait">{{ fullLine }}</p>

              <!-- Quien mira está oculto o sin plan: solo el número -->
              <div v-if="!encuentro.viewer.canSeeList" class="enc-note">
                <q-icon
                  :name="encuentro.viewer.listReason === 'oculto' ? 'visibility_off' : 'lock'"
                  size="20px"
                  class="enc-note__icon"
                  aria-hidden="true"
                />
                <p class="enc-note__text">
                  <template v-if="encuentro.viewer.listReason === 'oculto'">
                    {{ ENCUENTROS_COPY.hiddenNote }}
                    <button type="button" class="enc-link enc-link--inline" @click="goToProfile">
                      {{ ENCUENTROS_COPY.changeInProfile }}
                    </button>
                  </template>
                  <template v-else>{{ noPlanNotice(encuentro.goingCount) }}</template>
                </p>
              </div>

              <template v-else-if="showFaces">
                <button
                  type="button"
                  class="enc-faces enc-faces--btn"
                  :aria-label="ENCUENTROS_COPY.seeAll"
                  :disabled="!sheetSource"
                  @click="openSheet"
                >
                  <span v-for="(face, i) in encuentro.faces" :key="i" class="enc-faces__item">
                    <MemberAvatar
                      :size="40"
                      :url="face.photoUrl"
                      :first-name="face.firstName"
                      :last-initial="face.lastInitial"
                    />
                  </span>
                  <span v-if="moreCount > 0" class="enc-faces__more">+{{ moreCount }}</span>
                </button>
                <p v-if="names" class="enc-box__names">{{ names }}</p>
              </template>
            </template>
          </section>

          <!-- Aura (solo con Aura > 0 y en "Asisto") -->
          <p v-if="pill" class="enc-aura">
            <span class="enc-aura__spark" aria-hidden="true">✦</span>{{ pill }}
          </p>

          <section class="enc-section">
            <h2 class="enc-section__kicker">{{ ENCUENTROS_COPY.about.toUpperCase() }}</h2>
            <p class="enc-section__text">{{ encuentro.description }}</p>
          </section>

          <section v-if="encuentro.whatToBring" class="enc-section">
            <h2 class="enc-section__kicker">{{ ENCUENTROS_COPY.whatToBring.toUpperCase() }}</h2>
            <p class="enc-section__text">{{ encuentro.whatToBring }}</p>
          </section>

          <section v-if="dateChips.length >= 2" class="enc-section">
            <h2 class="enc-section__kicker">{{ ENCUENTROS_COPY.otherDates.toUpperCase() }}</h2>
            <div class="enc-chips" role="list">
              <template v-for="chip in dateChips" :key="chip.id">
                <span
                  v-if="chip.current"
                  class="enc-chip enc-chip--current"
                  role="listitem"
                  aria-current="date"
                >
                  <span class="enc-chip__date">{{ chip.dateLabel }}</span>
                  <span class="enc-chip__state">{{ chip.label }}</span>
                </span>
                <button
                  v-else
                  type="button"
                  class="enc-chip"
                  :class="{ 'enc-chip--struck': chip.struck }"
                  role="listitem"
                  :aria-label="`${chip.dateLabel}, ${chip.label}`"
                  @click="goToDate(chip.id)"
                >
                  <span class="enc-chip__date">{{ chip.dateLabel }}</span>
                  <span class="enc-chip__state">{{ chip.label }}</span>
                </button>
              </template>
            </div>
          </section>
        </div>
      </template>
    </div>

    <!-- Barra fija: Quasar la ubica encima del q-footer de MainLayout -->
    <q-page-sticky v-if="status === 'loading' || encuentro" position="bottom" expand>
      <div v-if="status === 'loading'" class="enc-stickybar">
        <q-skeleton type="rect" height="48px" :animation="skeletonAnimation" />
      </div>
      <EncuentroActionBar
        v-else-if="encuentro"
        :encuentro="encuentro"
        :state="ctaState"
        :busy="busy"
        @attend="onAttend"
        @leave="onLeave"
        @reserve="onReserve"
      />
    </q-page-sticky>

    <AttendeesSheet
      v-model="sheetOpen"
      :source="sheetSource"
      @attend="onAttend"
      @reserve="onReserve"
    />
  </q-page>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { QPage, scroll, useQuasar } from 'quasar'
import AttendeesSheet from 'src/components/AttendeesSheet.vue'
import EncuentroActionBar from 'src/components/EncuentroActionBar.vue'
import EncuentroCover from 'src/components/EncuentroCover.vue'
import MemberAvatar from 'src/components/MemberAvatar.vue'
import {
  ENCUENTROS_COPY,
  capacityLabel,
  datesCountLabel,
  noPlanNotice,
  waitlistCountLabel,
} from 'src/constants/encuentros-copy'
import { useEncuentroActions } from 'src/composables/useEncuentroActions'
import { errorCodeOf, errorStatusOf, useEncuentrosStore } from 'src/stores/useEncuentrosStore'
import { displayTime, type AttendeesSheetSource } from 'src/utils/attendees-view'
import {
  allDateChips,
  auraPill,
  changeNotice,
  dateBadge,
  encuentroCtaState,
  goingCounter,
  longDateEs,
  longDateLine,
  mapsUrlFor,
  namesLine,
  pageKicker,
  whoLabel,
} from 'src/utils/encuentro-view'
import { createLogger } from 'src/utils/logger'
import { prefersReducedMotion } from 'src/utils/reduced-motion'
import { todayInTz } from 'src/utils/tz'
import type { MemberEncuentro } from 'src/types/encuentros'

const log = createLogger('EncuentroPage')
const route = useRoute()
const router = useRouter()
const $q = useQuasar()
const store = useEncuentrosStore()
const actions = useEncuentroActions()

type PageStatus = 'loading' | 'ready' | 'notfound' | 'error'

const status = ref<PageStatus>('loading')
const encuentro = ref<MemberEncuentro | null>(null)
const sheetOpen = ref(false)
const pageRef = ref<InstanceType<typeof QPage> | null>(null)
const skeletonAnimation = prefersReducedMotion() ? 'none' : 'pulse'

/** Cada carga invalida las respuestas en vuelo de la anterior (otro `:id`, reintento o recarga). */
let requestSeq = 0

/** El `:id` de la URL; un valor que no es un número entero positivo da `null` ("ya no está disponible"). */
function idFromRoute(): number | null {
  const raw = route.params.id
  const text = Array.isArray(raw) ? (raw[0] ?? '') : raw
  if (!/^\d+$/.test(text)) return null
  const id = Number(text)
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

/**
 * Carga el detalle. `silent` (después de una acción) no vuelve al esqueleto y, si falla por red,
 * deja lo que ya se veía. Un 404 siempre manda a "ya no está disponible": T-219-46, el servidor
 * no distingue "no existe" de "no es tuyo".
 */
async function load(silent = false): Promise<void> {
  const mine = ++requestSeq
  const id = idFromRoute()
  if (id === null) {
    encuentro.value = null
    status.value = 'notfound'
    return
  }
  if (!silent) {
    status.value = 'loading'
    encuentro.value = null
  }
  try {
    const data = await store.loadDetail(id)
    if (mine !== requestSeq) return
    encuentro.value = data
    status.value = 'ready'
  } catch (err: unknown) {
    if (mine !== requestSeq) return
    if (errorStatusOf(err) === 404 || errorCodeOf(err) === 'ENCUENTRO_NO_ENCONTRADO') {
      encuentro.value = null
      status.value = 'notfound'
      return
    }
    log.warn('Failed to load encuentro', {
      encuentroId: id,
      silent,
      error: err instanceof Error ? err.message : String(err),
    })
    if (!silent) status.value = 'error'
  }
}

function retry(): void {
  void load()
}

// ── Modelo de vista ─────────────────────────────────────────────────────────

const ctaState = computed(() => (encuentro.value ? encuentroCtaState(encuentro.value) : 'asisto'))
const notice = computed(() => (encuentro.value ? changeNotice(encuentro.value) : null))
const pill = computed(() => (encuentro.value ? auraPill(encuentro.value) : null))
const who = computed(() => (encuentro.value ? whoLabel(encuentro.value) : ''))
const counter = computed(() =>
  encuentro.value ? goingCounter(encuentro.value) : { main: '', suffix: '', waitLine: null },
)
const kicker = computed(() =>
  encuentro.value ? pageKicker(encuentro.value.date, encuentro.value.startTime) : '',
)
const badge = computed(() =>
  encuentro.value ? dateBadge(encuentro.value.date) : { month: '', day: 0 },
)
const dateAria = computed(() => (encuentro.value ? longDateEs(encuentro.value.date) : ''))
const dateLine = computed(() =>
  encuentro.value ? longDateLine(encuentro.value.date, encuentro.value.startTime) : '',
)
const arrivalLine = computed(() => {
  const arrival = encuentro.value?.arrivalTime
  return arrival ? `${ENCUENTROS_COPY.arriveAt} ${displayTime(arrival)}` : ''
})
const placeName = computed(() => encuentro.value?.place.name.trim() ?? '')
const placeAddress = computed(() => encuentro.value?.place.address?.trim() ?? '')
const mapUrl = computed(() => (encuentro.value ? mapsUrlFor(encuentro.value) : null))
const busy = computed(() => encuentro.value !== null && actions.busyId.value === encuentro.value.id)

/** Caras y "Ver todos": solo si la lista existe y quien mira puede verla. */
const showFaces = computed(() => {
  const e = encuentro.value
  return e !== null && e.listAvailable && e.viewer.canSeeList && e.faces.length > 0
})
const moreCount = computed(() => {
  const e = encuentro.value
  return e === null ? 0 : Math.max(0, e.goingCount - e.faces.length)
})
const names = computed(() =>
  encuentro.value ? namesLine(encuentro.value.faces, encuentro.value.goingCount) : '',
)
const fillPercent = computed(() => {
  const e = encuentro.value
  if (e === null || e.capacity === null || e.capacity <= 0) return 0
  return Math.min(100, Math.round((e.goingCount / e.capacity) * 100))
})
/** "Cupo completo · 4 en lista de espera", o solo la espera si todavía hay lugar. */
const fullLine = computed(() => {
  const e = encuentro.value
  if (e === null) return null
  const waiting = e.waitlistCount > 0 ? waitlistCountLabel(e.waitlistCount) : null
  const full = e.capacity !== null && e.goingCount >= e.capacity
  if (full)
    return waiting ? `${ENCUENTROS_COPY.fullCapacity} · ${waiting}` : ENCUENTROS_COPY.fullCapacity
  return waiting
})

/** "Otras fechas": las que todavía no pasaron, más la actual. */
const dateChips = computed(() => {
  const e = encuentro.value
  if (e === null) return []
  const today = todayInTz(e.timezone)
  return allDateChips(e).filter((c) => c.current || c.date >= today)
})

// ── Barra fija: espacio para que el último bloque no quede tapado ───────────

// Mismo criterio que `isDesktop` de MainLayout: con 768 px o más no hay barra de abajo.
const noFooter = computed(() => $q.screen.width >= 768)

/** Con nota bajo el botón la barra es más alta. Mínimo 96 px. */
const barHeight = computed(() => {
  const withNote =
    ctaState.value === 'asisto' || ctaState.value === 'lleno' || ctaState.value === 'reservar'
  return withNote ? 128 : 96
})
const bodyStyle = computed(() => ({ '--enc-bar-h': `${barHeight.value}px` }))

// ── Hoja "Quiénes van" ──────────────────────────────────────────────────────

/**
 * Asisto: la lista del encuentro. Reservable: la del horario (D-07), porque sus anotados son
 * reservas. Sin lista (reservable sin horario o a más de 31 días) no hay hoja.
 */
const sheetSource = computed<AttendeesSheetSource | null>(() => {
  const e = encuentro.value
  if (e === null || !e.listAvailable) return null
  if (e.mode === 'asisto') {
    return {
      kind: 'encuentro',
      encuentroId: e.id,
      title: e.title,
      date: e.date,
      capacity: e.capacity,
      ctaState: ctaState.value,
    }
  }
  if (e.scheduleId === null) return null
  return {
    kind: 'slot',
    scheduleId: e.scheduleId,
    date: e.date,
    startTime: e.startTime,
    activityName: e.title,
    maxCapacity: e.capacity ?? 0,
    footer: {
      startTime: e.startTime,
      isBooked: e.viewer.state === 'reservado',
      isPast: e.started,
      isHoliday: false,
      isFull: e.capacity !== null && e.goingCount >= e.capacity,
      canJoinWaitlist: false,
      specialBlocked: false,
    },
  }
})

function openSheet(): void {
  if (sheetSource.value) sheetOpen.value = true
}

// ── Acciones ────────────────────────────────────────────────────────────────

/** Después de CUALQUIER acción se recarga el detalle: así la barra pasa sola a "lleno" o a "vas". */
async function onAttend(waitlist: boolean): Promise<void> {
  const e = encuentro.value
  if (e === null) return
  await actions.attend(e, waitlist)
  await load(true)
}

async function onLeave(): Promise<void> {
  const e = encuentro.value
  if (e === null) return
  const outcome = await actions.leave(e)
  if (outcome !== 'cancelled') await load(true)
}

function onReserve(): void {
  const e = encuentro.value
  if (e !== null) actions.goToReservas(e)
}

// ── Navegación ──────────────────────────────────────────────────────────────

function goBack(): void {
  // vue-router deja en `history.state.back` la ruta anterior: sin ella (llegada desde un aviso) no hay a dónde volver.
  const state: unknown = window.history.state
  const hasHistory =
    typeof state === 'object' &&
    state !== null &&
    'back' in state &&
    typeof (state as { back: unknown }).back === 'string'
  if (hasHistory) router.back()
  else void router.push('/mi-templo')
}

function goToMiTemplo(): void {
  void router.push('/mi-templo')
}

function goToProfile(): void {
  void router.push({ path: '/profile', hash: '#comunidad' })
}

function goToDate(id: number): void {
  void router.replace({ name: 'encuentro', params: { id: String(id) } })
}

/** "Cómo llegar": la URL siempre la arma `mapsUrlFor` (google.com/maps con la consulta codificada). */
function openMap(): void {
  if (mapUrl.value) window.open(mapUrl.value, '_blank')
}

function scrollToTop(): void {
  const el = pageRef.value?.$el
  if (!(el instanceof HTMLElement)) return
  scroll.setVerticalScrollPosition(scroll.getScrollTarget(el), 0, 0)
}

watch(
  () => route.params.id,
  () => {
    sheetOpen.value = false
    scrollToTop()
    void load()
  },
)

onMounted(() => {
  void load()
})

onUnmounted(() => {
  requestSeq++
  actions.cleanup()
})
</script>

<style scoped lang="scss">
@import 'src/css/quasar.variables.scss';
@import 'src/css/brand';
@import 'src/css/premium-card';

// Valores del UI-SPEC de la fase 219 sin variable propia en la app.
$page-bg: #fbf8f3;
$line: #e5dbcd;
$tag-bg: #f3ede4;
$tag-ink: #5a5347;
$struck: #6b6459; // 5.8:1 sobre blanco
$track: #ece3d6;
$more-bg: #e9e1d5;
$notice-change-bg: #fff7ea;
$notice-change-line: #ecd9b8;
$notice-cancel-bg: #f8e9e7;
$notice-cancel-line: #ecc9c5;
$hero-empty: #7d5d42;
$chip-edge: #8c806f;

.enc-page {
  background: $page-bg;

  // Sin barra de abajo (escritorio) la barra fija respeta el borde inferior del teléfono/ventana.
  &--no-footer :deep(.enc-bar) {
    padding-bottom: calc(16px + env(safe-area-inset-bottom, 0px));
  }

  &__col {
    max-width: 630px;
    margin: 0 auto;
  }
}

// ── Portada ──
.enc-hero {
  position: relative;
  height: calc(212px + env(safe-area-inset-top, 0px));
  background: $hero-empty;

  &__img {
    position: absolute;
    inset: 0;
    overflow: hidden;
  }

  &__shade {
    position: absolute;
    inset: 0;
    background: linear-gradient(
      180deg,
      rgba(29, 26, 23, 0.35),
      transparent 35%,
      transparent 55%,
      rgba(29, 26, 23, 0.55)
    );
    pointer-events: none;
  }

  &__back {
    position: absolute;
    top: calc(16px + env(safe-area-inset-top, 0px));
    left: 16px;
    width: 44px;
    height: 44px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 0;
    border-radius: 50%;
    background: rgba(44, 35, 24, 0.6);
    color: #fff;
    cursor: pointer;

    &:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
  }

  &__kicker {
    position: absolute;
    left: 88px;
    right: 16px;
    bottom: 8px;
    margin: 0;
    font-family: 'Montserrat', sans-serif;
    font-size: 13px;
    font-weight: 700;
    line-height: 1.35;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #fff;
    text-shadow: 0 1px 4px rgba(0, 0, 0, 0.6);
  }

  // Ficha grande: sobresale 24 de la portada.
  &__badge {
    position: absolute;
    left: 16px;
    bottom: -24px;
    width: 60px;
    overflow: hidden;
    border-radius: 12px;
    background: #fff;
    box-shadow: 0 6px 16px rgba(44, 35, 24, 0.25);
    text-align: center;
  }

  &__badge-month {
    display: block;
    padding: 4px 0;
    background: $pd-terra-ink;
    color: #fff;
    font-family: 'Montserrat', sans-serif;
    font-size: 13px;
    font-weight: 700;
    line-height: 1.35;
    text-transform: uppercase;
  }

  &__badge-day {
    display: block;
    padding: 2px 0 6px;
    font-family: 'Montserrat', sans-serif;
    font-size: 24px;
    font-weight: 700;
    line-height: 1.15;
    color: $pd-ink;
  }
}

// ── Aviso de cambio o cancelación ──
.enc-notice {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  min-height: 56px;
  padding: 16px 16px 12px 92px; // 92: deja libre la ficha de fecha, que sobresale de la portada
  font-size: 13px;
  line-height: 1.35;

  &__title {
    margin: 0;
    font-family: 'Montserrat', sans-serif;
    font-weight: 700;
  }

  &__detail {
    margin: 2px 0 0;
  }

  &--cambio {
    background: $notice-change-bg;
    color: $pd-kicker-ink;
    border-bottom: 1px solid $notice-change-line;
  }

  &--cancelado {
    background: $notice-cancel-bg;
    color: $pd-neg-title;
    border-bottom: 1px solid $notice-cancel-line;
  }
}

// ── Cuerpo ──
.enc-body {
  padding: 40px 16px 24px;
  // Espacio para la barra fija: el último bloque no queda tapado.
  padding-bottom: calc(var(--enc-bar-h, 96px) + 24px);

  &--after-notice {
    padding-top: 16px;
  }
}

.enc-title {
  margin: 0;
  font-family: 'Montserrat', sans-serif;
  font-size: 24px;
  font-weight: 700;
  line-height: 1.15;
  color: $pd-ink;
  overflow-wrap: anywhere;

  &--cancelled {
    text-decoration: line-through;
    color: $struck;
  }
}

.enc-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 12px 0 8px;
}

.enc-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 24px;
  padding: 0 8px;
  border-radius: 999px;
  background: $tag-bg;
  font-size: 13px;
  line-height: 1.35;
  color: $tag-ink;

  .q-icon {
    color: $pd-terra-ink;
  }
}

.enc-row {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  padding: 8px 0;

  &__icon {
    flex-shrink: 0;
    margin-top: 2px;
    color: $pd-terra-ink;
  }

  &__text {
    min-width: 0;
  }

  &__main {
    margin: 0;
    font-size: 15px;
    line-height: 1.5;
    color: $pd-ink;
  }

  &__sub {
    margin: 0;
    font-size: 13px;
    line-height: 1.35;
    color: $pd-ink-2;
  }
}

.enc-link {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 0;
  border: 0;
  background: transparent;
  font-family: 'Geologica', sans-serif;
  font-size: 13px;
  line-height: 1.35;
  color: $pd-terra-ink;
  text-decoration: underline;
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid $pd-terra-ink;
    outline-offset: 2px;
  }

  &--end {
    padding: 0 4px;
  }

  &--inline {
    min-height: 0;
    font-size: inherit;
  }
}

// ── Caja "Quiénes van" ──
.enc-box {
  margin-top: 16px;
  padding: 16px;
  border: 1px solid $line;
  border-radius: 16px;
  background: #fff;

  &--skeleton {
    margin-top: 24px;
  }

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  &__kicker {
    @include mt-block-title;
    margin: 0;
  }

  &__counter {
    margin: 4px 0 0;
    display: flex;
    align-items: baseline;
    gap: 8px;
  }

  &__number {
    font-family: 'Montserrat', sans-serif;
    font-size: 18px;
    font-weight: 700;
    line-height: 1.2;
    color: $pd-ink;
  }

  &__suffix {
    font-size: 13px;
    line-height: 1.35;
    color: $info;
  }

  &__wait {
    margin: 8px 0 0;
    font-size: 13px;
    line-height: 1.35;
    color: $pd-ink-2;
  }

  &__empty {
    margin: 8px 0 0;
    font-size: 15px;
    line-height: 1.5;
    color: $pd-ink-2;
  }

  &__names {
    margin: 8px 0 0;
    font-size: 13px;
    line-height: 1.35;
    color: $pd-ink-2;
  }
}

.enc-bar-track {
  height: 6px;
  margin-top: 8px;
  border-radius: 3px;
  background: $track;
  overflow: hidden;

  &__fill {
    height: 100%;
    border-radius: 3px;
    background: $pd-terra-ink;
  }
}

.enc-faces {
  display: flex;
  align-items: center;
  margin-top: 12px;
  padding: 0;
  border: 0;
  background: transparent;

  &--btn {
    cursor: pointer;

    &:focus-visible {
      outline: 2px solid $pd-terra-ink;
      outline-offset: 4px;
      border-radius: 20px;
    }
  }

  // Superpuestas −8, con aro blanco.
  &__item {
    display: inline-flex;
    border-radius: 50%;
    box-shadow: 0 0 0 2px #fff;

    & + & {
      margin-left: -8px;
    }
  }

  &__more {
    margin-left: -8px;
    width: 40px;
    height: 40px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
    background: $more-bg;
    box-shadow: 0 0 0 2px #fff;
    font-family: 'Montserrat', sans-serif;
    font-size: 13px;
    font-weight: 700;
    color: $pd-ink-2;
  }
}

.enc-box--skeleton .enc-faces {
  margin-top: 0;
  gap: 8px;
}

.enc-note {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-top: 12px;
  padding: 12px;
  border-radius: 10px;
  background: $tag-bg;

  &__icon {
    flex-shrink: 0;
    color: $pd-terra-ink;
  }

  &__text {
    margin: 0;
    font-size: 13px;
    line-height: 1.35;
    color: $pd-ink-2;
  }
}

// ── Aura: el único dorado de la página ──
.enc-aura {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin: 16px 0 0;
  padding: 8px 16px;
  border-radius: 999px;
  background: $pd-gold-tint;
  font-size: 13px;
  line-height: 1.35;
  color: $pd-gold-ink;

  &__spark {
    color: $pd-aura-spark;
  }
}

.enc-section {
  margin-top: 24px;

  &__kicker {
    @include mt-block-title;
    margin: 0 0 8px;
  }

  &__text {
    margin: 0;
    font-size: 15px;
    line-height: 1.5;
    color: $pd-ink;
    white-space: pre-line;
    overflow-wrap: anywhere;
  }
}

// ── Otras fechas ──
.enc-chips {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding-bottom: 4px;
}

.enc-chip {
  flex-shrink: 0;
  display: inline-flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  min-height: 48px;
  padding: 8px 16px;
  border: 1px solid $chip-edge;
  border-radius: 10px;
  background: #fff;
  color: $pd-ink;
  cursor: pointer;
  text-align: left;

  &:focus-visible {
    outline: 2px solid $pd-terra-ink;
    outline-offset: 2px;
  }

  &__date {
    font-family: 'Montserrat', sans-serif;
    font-size: 15px;
    font-weight: 700;
    line-height: 1.2;
  }

  &__state {
    font-size: 13px;
    line-height: 1.35;
    color: $pd-ink-2;
  }

  &--current {
    border-color: $pd-terra-ink;
    background: $pd-terra-ink;
    color: #fff;
    cursor: default;

    .enc-chip__state {
      color: #fff;
    }
  }

  &--struck {
    color: $struck;

    .enc-chip__date {
      text-decoration: line-through;
    }

    .enc-chip__state {
      color: $struck;
    }
  }
}

// ── Estados de la página ──
.enc-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding-top: 32px;
  text-align: center;

  &__icon {
    color: $info;
  }

  &__text {
    margin: 0;
    font-size: 15px;
    line-height: 1.5;
    color: $pd-ink;
  }

  &__btn {
    @include pd-cta(48px);
    width: auto;
    min-width: 200px;

    &--secondary {
      @include pd-cta-secondary-light;
    }
  }
}

.enc-stickybar {
  width: 100%;
  padding: 8px 16px 16px;
  background: $page-bg;
  border-top: 1px solid $line;
}

@include pd-sheen-keyframes;
</style>
