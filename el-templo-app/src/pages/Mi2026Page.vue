<template>
  <!-- El gesto de deslizar vale en toda la pantalla: presentación, tarjetas y cierre se recorren
       como una sola tira, tipo historias (Franco, 2026-12-14). -->
  <div
    class="m26"
    role="dialog"
    aria-modal="true"
    :aria-label="YEAR_SCREEN_COPY.barTitle"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="endDrag"
  >
    <!-- Preparando el resumen (o saliendo, si el alumno no lo tiene). -->
    <div v-if="phase === 'loading' || phase === 'hidden'" class="m26__center" role="status">
      <q-spinner color="white" size="36px" />
    </div>

    <!-- Sin conexión o el servidor no respondió: se puede reintentar sin salir. -->
    <div v-else-if="phase === 'error'" class="m26__center" role="alert">
      <p class="m26__msg">{{ SHARE_COPY.contextError }}</p>
      <button class="m26__plain" type="button" data-testid="m26-reload" @click="reload">
        {{ SHARE_COPY.retry }}
      </button>
    </div>

    <template v-else>
      <!-- Presentación y cierre (D-25, D-27): pantallas completas con su barra de avance. -->
      <YearIntroScreen
        v-if="step.kind === 'presentation'"
        variant="presentation"
        :steps="steps.length"
        :current="stepIndex"
        :card-count="cards.length"
        @primary="next"
      />
      <YearIntroScreen
        v-else-if="step.kind === 'closing'"
        variant="closing"
        :steps="steps.length"
        :current="stepIndex"
        :card-count="cards.length"
        @primary="goToGeneral"
        @secondary="goToMiTemplo"
      />
      <button
        v-if="step.kind === 'presentation' || step.kind === 'closing'"
        class="m26__x m26__x--over"
        :class="{ 'm26__x--light': step.kind === 'closing' }"
        type="button"
        :aria-label="SHARE_COPY.close"
        data-testid="m26-close-intro"
        @click="leave"
      >
        <q-icon name="close" size="24px" />
      </button>
      <!-- Tocar el costado también pasa de pantalla (Franco, 2026-12-14): en la presentación el
           borde derecho lleva a la primera tarjeta y en el cierre el izquierdo vuelve a la última,
           igual que tocar una vecina en las tarjetas. Son botones invisibles con ancho de CSS (no se
           mide dónde cayó el dedo). Cada uno con su propio v-if, sin v-else. -->
      <button
        v-if="step.kind === 'presentation'"
        class="m26__edge m26__edge--next"
        type="button"
        :aria-label="YEAR_SCREEN_COPY.nav.next"
        data-testid="m26-edge-next"
        @click="onPeek(stepIndex + 1, $event)"
      ></button>
      <button
        v-if="step.kind === 'closing'"
        class="m26__edge m26__edge--prev"
        type="button"
        :aria-label="YEAR_SCREEN_COPY.nav.prev"
        data-testid="m26-edge-prev"
        @click="onPeek(stepIndex - 1, $event)"
      ></button>

      <!-- Vista de tarjeta (sketch 061, dirección B · La mesa): la tarjeta es un objeto grande sobre
           la mesa, con las vecinas asomando a los costados. Se pasa deslizando, tocando una vecina o
           con los puntos. Al compartir, la tarjeta se achica, se inclina y se aleja hacia arriba
           mientras sube el menú del teléfono, y todo lo demás se apaga. -->
      <div
        v-if="(step.kind === 'card' || step.kind === 'welcome') && current"
        class="m26__mesa"
        :class="{ 'm26__mesa--sharing': sharing }"
      >
        <header class="m26__bar">
          <button
            class="m26__x"
            type="button"
            :aria-label="SHARE_COPY.close"
            data-testid="m26-close"
            @click="leave"
          >
            <q-icon name="close" size="24px" />
          </button>
          <div class="m26__head m26__fade">
            <h1 class="m26__title" data-testid="m26-name">{{ headTitle }}</h1>
            <p v-if="isWelcome" class="m26__count" data-testid="m26-welcome-notice">
              {{ YEAR_SCREEN_COPY.welcome.notice }}
            </p>
            <p v-else class="m26__count" data-testid="m26-count">{{ position }}</p>
          </div>
        </header>

        <div class="m26__stage" data-testid="m26-stage">
          <div class="m26__track" :class="{ 'm26__track--drag': dragging }" :style="trackStyle">
            <div
              v-for="slot in slots"
              :key="slot.step"
              class="m26__slot"
              :class="{ 'm26__slot--cur': slot.current }"
            >
              <!-- La tarjeta de este paso: la imagen tal como va a salir. -->
              <template v-if="slot.current">
                <img
                  v-if="current.url"
                  class="m26__img"
                  :src="current.url"
                  :alt="SHARE_COPY.pieceAlt"
                  draggable="false"
                />
                <div
                  v-if="current.status === 'pending' || current.status === 'composing'"
                  class="m26__spin"
                  role="status"
                  aria-live="polite"
                >
                  <q-spinner color="white" size="34px" />
                </div>
                <!-- Nunca una tarjeta en blanco: si no se pudo armar, se dice y se reintenta. -->
                <div v-else-if="current.status === 'error'" class="m26__spin" role="alert">
                  <p class="m26__msg">{{ SHARE_COPY.composeError }}</p>
                  <button
                    class="m26__plain"
                    type="button"
                    data-testid="m26-retry"
                    @click="year.retry(currentIndex ?? 0)"
                  >
                    {{ SHARE_COPY.retry }}
                  </button>
                </div>
              </template>
              <!-- Una vecina: asoma al costado y, tocándola, se pasa a ella. Si su imagen ya está
                   armada se ve; si no, queda la silueta. -->
              <button
                v-else-if="slot.near"
                class="m26__peek"
                type="button"
                :aria-label="slot.label"
                :data-testid="slot.before ? 'm26-prev' : 'm26-next'"
                @click="onPeek(slot.step, $event)"
              >
                <img v-if="slot.url" class="m26__img" :src="slot.url" alt="" draggable="false" />
              </button>
            </div>
          </div>
        </div>

        <!-- Un punto por tarjeta: el de la actual es una barrita, los de las ya compartidas van en dorado. -->
        <div
          v-if="!isWelcome"
          class="m26__dots m26__fade"
          role="group"
          :aria-label="YEAR_SCREEN_COPY.barTitle"
        >
          <button
            v-for="(card, i) in cards"
            :key="card.spec.ref"
            class="m26__dot"
            :class="{ 'm26__dot--on': i === currentIndex, 'm26__dot--ok': isDone(i) }"
            type="button"
            :aria-label="YEAR_SCREEN_COPY.screenTitle(card.spec.title, i + 1, cards.length)"
            :aria-current="i === currentIndex ? 'step' : undefined"
            data-testid="m26-dot"
            @click="goTo(i + 1)"
          >
            <i aria-hidden="true"></i>
          </button>
        </div>

        <div class="m26__foot m26__fade">
          <p
            v-if="notice"
            class="m26__small"
            :class="{ 'm26__small--err': notice.tone === 'error' }"
            :role="notice.tone === 'error' ? 'alert' : 'status'"
          >
            {{ notice.text }}
            <button
              v-if="notice.tone === 'error'"
              class="m26__inline"
              type="button"
              @click="onShare"
            >
              {{ SHARE_COPY.retry }}
            </button>
          </p>

          <!-- Sketch 062: «Etiquetá o mencioná a @cuenta», fijo y sin paso extra antes del menú. -->
          <ShareTagBand v-if="tagHandleOf" :handle="tagHandleOf" :disabled="sharing" />

          <!-- «Compartir» abre directo el menú del teléfono. La ficha «✦ +2» va adentro del botón
               mientras la tarjeta todavía no sumó; al sumar, el botón se vuelve dorado. -->
          <button
            class="m26__go"
            :class="{ 'm26__go--gold': justSharedHere }"
            type="button"
            :disabled="current.status !== 'ready' || sharing"
            :aria-busy="sharing"
            data-testid="m26-share"
            @click="onShare"
          >
            {{ shareLabel }}
            <AuraPickup v-if="showPickup" :amount="pickupAmount" :got="false" />
          </button>

          <!-- Con código o sin código: un renglón chico, no una ficha. Vale para todas las tarjetas. -->
          <button
            v-if="hasCode"
            class="m26__code"
            type="button"
            role="switch"
            :aria-checked="withCode"
            :aria-label="YEAR_SCREEN_COPY.codeLine.label"
            :disabled="sharing"
            data-testid="m26-code-switch"
            @click="setWithCode(!withCode)"
          >
            {{ withCode ? YEAR_SCREEN_COPY.codeLine.on : YEAR_SCREEN_COPY.codeLine.off }} ·
            <u>{{ withCode ? YEAR_SCREEN_COPY.codeLine.off : YEAR_SCREEN_COPY.codeLine.on }}</u>
          </button>

          <p v-if="isWelcome" class="m26__note" data-testid="m26-welcome-footer">
            {{ YEAR_SCREEN_COPY.welcome.footer }}
          </p>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { createLogger } from 'src/utils/logger'
import { copyWithFallback } from 'src/utils/clipboard'
import { useUserStore } from 'src/stores/useUserStore'
import { SHARE_COPY, tagHandle } from 'src/modules/share/share-copy'
import { useYear2026 } from 'src/modules/share/useYear2026'
import { resolveSwipe, swipeIntent } from 'src/modules/share/swipe'
import { YEAR_SCREEN_COPY } from 'src/modules/share/year-copy'
import { YEAR_CARD_AURA } from 'src/modules/share/year-types'
import AuraPickup from 'src/modules/share/components/AuraPickup.vue'
import ShareTagBand from 'src/modules/share/components/ShareTagBand.vue'
import YearIntroScreen from 'src/modules/share/components/YearIntroScreen.vue'

// Fase 225 (plan 09, D-03, D-15, D-25): «Mi 2026 en El Templo». Una pantalla con el resumen del
// año del alumno: presentación, sus tarjetas de a una y el cierre (o solo la bienvenida si no
// llega al piso de sesiones). Cada tarjeta se comparte con el menú del teléfono (`runShare` de la
// 223, vía `useYear2026`) y suma Aura la primera vez, bien a la vista. Sin entrada directa a
// ninguna red social.
//
// 2026-12-14 (sketch 061, Franco eligió la B · La mesa): la tarjeta ya no se ve dentro de una vista
// previa de compartir. Es un objeto grande sobre un fondo terracota, con las vecinas asomando a los
// costados; se pasa deslizando (el gesto lo resuelve `swipe.ts`, sin medir nada en pantalla), tocando
// una vecina, con los puntos o con las flechas del teclado. «Compartir» abre directo el menú del
// teléfono y, mientras está abierto, la tarjeta se achica, se inclina y se aleja hacia arriba.

const log = createLogger('Mi2026Page')
const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

interface Notice {
  tone: 'info' | 'error'
  text: string
}

function startAtFromQuery(): number {
  const raw = Array.isArray(route.query.paso) ? route.query.paso[0] : route.query.paso
  const parsed = Number(raw)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 0
}

const year = useYear2026({
  startAt: startAtFromQuery(),
  firstName: () => userStore.profile?.firstName ?? null,
})
const {
  phase,
  cards,
  isWelcome,
  steps,
  stepIndex,
  step,
  current,
  currentIndex,
  withCode,
  hasCode,
  sharing,
  justShared,
  showAura,
  isDone,
  goTo,
  goToGeneral,
  next,
  prev,
  setWithCode,
} = year

const notice = ref<Notice | null>(null)
/** Pasó `onBeforeUnmount`: nada que llegue tarde escribe estado. */
let disposed = false

/** La tarjeta de esta pantalla se acaba de compartir y el servidor sumó el Aura. */
const justSharedHere = computed(() => {
  const idx = currentIndex.value
  return idx !== null && justShared.value === idx
})
/** La ficha «✦ +2» dentro del botón: solo mientras esta tarjeta todavía no sumó su Aura. */
const showPickup = computed(() => {
  const idx = currentIndex.value
  if (!showAura.value || idx === null) return false
  return !isDone(idx)
})
const pickupAmount = computed(() => current.value?.context?.auraOffer ?? YEAR_CARD_AURA)
/** La cuenta de la sede para la franja de etiquetar (null: la sede no tiene cuenta). */
const tagHandleOf = computed(() => tagHandle(current.value?.context?.instagramHandle ?? null))
const shareLabel = computed(() => {
  if (isWelcome.value) return YEAR_SCREEN_COPY.welcome.button
  const idx = currentIndex.value
  if (justSharedHere.value) return YEAR_SCREEN_COPY.buttons.earned
  if (idx !== null && isDone(idx)) return YEAR_SCREEN_COPY.buttons.shareAgain
  return YEAR_SCREEN_COPY.buttons.share
})

// ── La mesa: título, vecinas y gesto de deslizar ─────────────────────────────

/** Arriba: el nombre de la tarjeta («Mi entrenamiento»); en la bienvenida, el de la pantalla. */
const headTitle = computed(() =>
  isWelcome.value || !current.value ? YEAR_SCREEN_COPY.barTitle : current.value.spec.title,
)
/** Debajo del nombre: «2 de 6». */
const position = computed(() =>
  YEAR_SCREEN_COPY.position((currentIndex.value ?? 0) + 1, cards.value.length),
)

interface Slot {
  /** Paso al que lleva (0 = presentación, 1..n = tarjetas, n + 1 = cierre). */
  step: number
  current: boolean
  /** Vecina inmediata: es la que asoma y se puede tocar. */
  near: boolean
  before: boolean
  /** Imagen ya armada de esa tarjeta, si la hay (el composable arma la actual y la siguiente). */
  url: string | null
  label: string
}

/**
 * Un lugar en la mesa por cada paso, en orden. La presentación y el cierre también tienen el suyo
 * (una silueta sin imagen): así en la primera y en la última tarjeta sigue asomando algo a cada
 * costado y deslizar hacia ahí lleva a esas pantallas.
 */
const slots = computed<Slot[]>(() =>
  steps.value.map((s, i) => {
    const before = i < stepIndex.value
    const view = s.kind === 'card' ? (cards.value[s.index] ?? null) : null
    let label: string = before ? YEAR_SCREEN_COPY.nav.prev : YEAR_SCREEN_COPY.nav.next
    if (s.kind === 'presentation') label = YEAR_SCREEN_COPY.edges.presentation
    if (s.kind === 'closing') label = YEAR_SCREEN_COPY.edges.closing
    return {
      step: i,
      current: i === stepIndex.value,
      near: Math.abs(i - stepIndex.value) === 1,
      before,
      url: view?.url ?? null,
      label,
    }
  }),
)

/** Cuánto corrió el dedo la mesa, en px (0 = en su lugar). */
const dragX = ref(0)
const dragging = ref(false)
/** Los estilos ubican la mesa con estas dos variables: qué paso va al centro y el corrimiento del dedo. */
const trackStyle = computed(() => ({
  '--i': String(stepIndex.value),
  '--drag': `${dragX.value}px`,
}))

interface DragStart {
  id: number
  x: number
  y: number
  at: number
}
let dragStart: DragStart | null = null
/** Momento en que terminó el último arrastre: el toque que llega pegado no cuenta como toque. */
let lastDragEnd = Number.NEGATIVE_INFINITY

function endDrag(): void {
  dragStart = null
  dragging.value = false
  dragX.value = 0
}

function onPointerDown(event: PointerEvent): void {
  // En la bienvenida hay una sola tarjeta; con el menú abierto no se pasa de tarjeta.
  if (isWelcome.value || sharing.value) return
  if (event.pointerType === 'mouse' && event.button !== 0) return
  dragStart = { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp }
}

function onPointerMove(event: PointerEvent): void {
  if (!dragStart || event.pointerId !== dragStart.id) return
  const dx = event.clientX - dragStart.x
  const dy = event.clientY - dragStart.y
  if (!dragging.value) {
    const intent = swipeIntent(dx, dy)
    if (intent === 'wait') return
    if (intent === 'ignore') {
      dragStart = null
      return
    }
    dragging.value = true
  }
  dragX.value = dx
}

function onPointerUp(event: PointerEvent): void {
  if (!dragStart || event.pointerId !== dragStart.id) return
  const wasDragging = dragging.value
  const result = wasDragging
    ? resolveSwipe({
        dx: event.clientX - dragStart.x,
        dy: event.clientY - dragStart.y,
        ms: event.timeStamp - dragStart.at,
      })
    : null
  endDrag()
  if (wasDragging) lastDragEnd = event.timeStamp
  if (result === 'next') next()
  else if (result === 'prev') prev()
}

/**
 * Tocar una vecina (o el costado de la presentación o del cierre) lleva a ese paso. Si el «toque»
 * es el final de un arrastre, no cuenta.
 */
function onPeek(target: number, event: MouseEvent): void {
  if (sharing.value) return
  if (event.timeStamp - lastDragEnd < 350) return
  goTo(target)
}

/** Flechas del teclado, para quien no desliza (escritorio, teclado externo). */
function onKeydown(event: KeyboardEvent): void {
  // Vale en todos los pasos: también desde la presentación y desde el cierre.
  if (sharing.value || isWelcome.value) return
  if (event.key === 'ArrowRight') next()
  else if (event.key === 'ArrowLeft') prev()
}

// Cualquier cambio de paso borra el aviso de la tarjeta anterior.
watch(
  () => year.stepIndex.value,
  () => {
    notice.value = null
  },
)

// Quien no tiene resumen (menores, sesión vencida) no ve una pantalla vacía: se lo saca.
watch(phase, (value) => {
  if (value === 'hidden') leave()
})

// ── Salida ───────────────────────────────────────────────────────────────────

function leave(): void {
  // vue-router deja en `history.state.back` la ruta anterior: sin ella no hay a dónde volver.
  const state: unknown = window.history.state
  const hasHistory =
    typeof state === 'object' &&
    state !== null &&
    'back' in state &&
    typeof (state as { back: unknown }).back === 'string'
  if (hasHistory) router.back()
  else void router.replace('/mi-templo')
}

/** «Volver a Mi Templo» del cierre. */
function goToMiTemplo(): void {
  void router.replace('/mi-templo')
}

function reload(): void {
  void year.load()
}

// ── Compartir ────────────────────────────────────────────────────────────────

async function onShare(): Promise<void> {
  notice.value = null
  try {
    const result = await year.share()
    if (disposed || !result) return
    if (result.auraAwarded > 0) void userStore.refreshProfile()
    if (result.outcome.kind === 'downloaded') {
      // Último respaldo: el menú no se pudo abrir. El link no se pierde: queda copiado.
      const copied = await copyWithFallback(result.text)
      if (disposed) return
      notice.value = {
        tone: 'info',
        text: copied ? SHARE_COPY.downloaded : SHARE_COPY.downloadedNoLink,
      }
    } else if (result.outcome.kind === 'failed') {
      notice.value = { tone: 'error', text: SHARE_COPY.shareFailed }
    }
    // `canceled` y `shared`: no se muestra nada.
  } catch (err: unknown) {
    // `runShare` no lanza; esto es solo una red de seguridad para no dejar la pantalla colgada.
    log.error('Falló el flujo de compartir', { message: err instanceof Error ? err.message : '' })
    if (!disposed) notice.value = { tone: 'error', text: SHARE_COPY.shareFailed }
  }
}

// ── Ciclo de vida ────────────────────────────────────────────────────────────

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  void year.load()
})

onBeforeUnmount(() => {
  disposed = true
  window.removeEventListener('keydown', onKeydown)
  year.cleanup()
})
</script>

<style scoped lang="scss">
// Sketch 061, dirección B · La mesa. Fondo terracota (no el negro de una vista previa), letras crema.
$ink: #2c2318;
$cream: #fbf3e6;
$cream-soft: #f6dfc6;
$button: #f6efe4;
$slab: #d8cfc0;
$gold: #ecc977;
$ink-gold: #3a2a08;

// Separación entre un lugar de la mesa y el siguiente, y lo que queda libre a cada costado de la
// tarjeta (ahí asoman las vecinas).
$slot-gap: 4px;
$side-room: 72px;

.m26 {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  flex-direction: column;
  // Las tarjetas que quedan fuera de la pantalla se cortan acá.
  overflow: hidden;
  // El gesto de costado es nuestro en toda la pantalla (presentación, tarjetas y cierre).
  touch-action: pan-y;
  background: radial-gradient(120% 70% at 50% 30%, #8f5234 0%, #5a3220 55%, $ink 100%);
  color: $cream;
  padding-top: env(safe-area-inset-top, 0px);
  padding-bottom: env(safe-area-inset-bottom, 0px);
  font-family: 'Geologica', sans-serif;

  &__center {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 0 24px;
    text-align: center;
  }

  &__msg {
    margin: 0;
    font-size: 14px;
    line-height: 1.4;
    color: rgba($cream, 0.9);
  }

  &__plain {
    min-height: 44px;
    padding: 0 16px;
    border: 0;
    background: none;
    color: $cream;
    font-family: 'Montserrat', sans-serif;
    font-weight: 700;
    font-size: 14px;
    text-decoration: underline;
    cursor: pointer;
  }

  // ── la mesa: ocupa toda la pantalla, en columna ──
  &__mesa {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }

  // Lo que se apaga mientras el menú del teléfono está abierto (queda solo la tarjeta).
  &__fade {
    transition: opacity 220ms ease;
  }

  &__mesa--sharing &__fade {
    opacity: 0;
    pointer-events: none;
  }

  // ── arriba: cerrar, nombre de la tarjeta y «2 de 6» ──
  &__bar {
    position: relative;
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    height: 64px;
  }

  &__x {
    position: absolute;
    left: 6px;
    top: 10px;
    z-index: 2;
    width: 44px;
    height: 44px;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 0;
    background: none;
    color: $cream;
    cursor: pointer;
  }

  // Cerrar sobre la presentación o el cierre (por encima de la pantalla completa).
  &__x--over {
    z-index: 5;
    top: calc(26px + env(safe-area-inset-top, 0px));
    left: 6px;
    color: #3d3732;
  }

  &__x--light {
    color: $cream;
  }

  // Costado tocable de la presentación y del cierre: invisible, por encima de la pantalla completa
  // y por debajo de la X. El ancho sale de CSS, con un mínimo cómodo para el dedo.
  &__edge {
    position: absolute;
    top: 0;
    bottom: 0;
    z-index: 4;
    width: 22%;
    min-width: 64px;
    max-width: 120px;
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;

    &:focus-visible {
      outline: 2px solid currentColor;
      outline-offset: -4px;
    }

    // Presentación (crema): llega hasta abajo. Si pisa la punta de «Ver mi 2026» no importa,
    // los dos llevan a la primera tarjeta.
    &--next {
      right: 0;
      color: #3d3732;
    }

    // Cierre (oscuro): termina arriba del botón y de «Volver a Mi Templo», que hacen otra cosa.
    &--prev {
      left: 0;
      bottom: calc(136px + env(safe-area-inset-bottom, 0px));
      color: $cream;
    }
  }

  &__head {
    min-width: 0;
    padding: 0 56px;
    text-align: center;
  }

  &__title {
    margin: 0;
    font-family: 'Montserrat', sans-serif;
    font-weight: 800;
    font-size: 15px;
    line-height: 1.2;
    color: $cream;
  }

  &__count {
    margin: 3px 0 0;
    font-weight: 500;
    font-size: 12.5px;
    line-height: 1.2;
    color: $cream-soft;
  }

  // ── la mesa propiamente dicha ──
  // Ocupa lo que sobra. Es un contenedor de tamaño: la tarjeta sale de sus medidas con CSS (nada de
  // medir el layout). `pan-y`: el navegador no se queda con el gesto de costado.
  &__stage {
    flex: 1;
    min-height: 0;
    container-type: size;
    touch-action: pan-y;
    user-select: none;
    -webkit-user-select: none;
  }

  // La fila de lugares. `--w` es el ancho de una tarjeta: el que deja la pantalla con sus dos
  // costados libres o, si la pantalla es baja, el que da el alto (siempre 9:16). `--i` (qué paso va
  // al centro) y `--drag` (el corrimiento del dedo) los pone la página.
  &__track {
    // Sin unidades de contenedor (iOS 15 o menos): se estima con la ventana; 270 px es lo que ocupan
    // la barra de arriba, los puntos y el pie.
    --w: min(100vw - #{$side-room}, (100vh - 270px) * 9 / 16);
    --center: 50vw;

    display: flex;
    align-items: center;
    gap: $slot-gap;
    height: 100%;
    transform: translateX(
      calc(
        var(--center) - var(--w) / 2 - var(--i, 0) * (var(--w) + #{$slot-gap}) + var(--drag, 0px)
      )
    );
    transition: transform 340ms cubic-bezier(0.22, 0.8, 0.3, 1);

    @supports (width: 1cqw) {
      --w: min(100cqw - #{$side-room}, (100cqh - 28px) * 9 / 16);
      --center: 50cqw;
    }

    // Con el dedo apoyado la mesa lo sigue al instante.
    &--drag {
      transition: none;
    }
  }

  // Un lugar de la mesa. El que no es el actual es una silueta más chica y apagada (la vecina).
  &__slot {
    position: relative;
    flex: none;
    width: var(--w);
    aspect-ratio: 9 / 16;
    border-radius: 18px;
    overflow: hidden;
    background: $slab;
    opacity: 0.55;
    transform: scale(0.91);
    transform-origin: 50% 0;
    transition:
      transform 420ms cubic-bezier(0.2, 0.8, 0.2, 1),
      opacity 240ms ease;

    &--cur {
      background: rgba($cream, 0.08);
      opacity: 1;
      transform: none;
      box-shadow: 0 22px 44px rgba(0, 0, 0, 0.5);
    }
  }

  // El lugar se achica desde el centro salvo al compartir, que sale desde arriba.
  &__slot:not(&__slot--cur) {
    transform-origin: 50% 50%;
  }

  // Al compartir: la tarjeta se achica, se inclina y se aleja hacia arriba; las vecinas se apagan.
  &__mesa--sharing &__slot {
    opacity: 0;
  }

  &__mesa--sharing &__slot--cur {
    opacity: 1;
    transform: translateY(-36px) scale(0.66) rotate(-4deg);
  }

  &__peek {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;

    &:focus-visible {
      outline: 2px solid $cream;
      outline-offset: -4px;
      border-radius: 18px;
    }
  }

  &__img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    pointer-events: none;
    -webkit-user-drag: none;
  }

  &__spin {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    padding: 0 20px;
    text-align: center;
  }

  // ── los puntos ──
  &__dots {
    flex: none;
    display: flex;
    justify-content: center;
    align-items: center;
    height: 28px;
  }

  // El botón es más grande que el punto, para poder tocarlo.
  &__dot {
    display: grid;
    place-items: center;
    min-width: 14px;
    height: 28px;
    padding: 0 3.5px;
    border: 0;
    background: none;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;

    i {
      display: block;
      width: 7px;
      height: 7px;
      border-radius: 4px;
      background: rgba($cream, 0.35);
      transition:
        width 220ms ease,
        background-color 220ms ease;
    }

    &--ok i {
      background: $gold;
    }

    &--on i {
      width: 20px;
      background: $cream;
    }

    &--on#{&}--ok i {
      background: $gold;
    }

    &:focus-visible {
      outline: 2px solid $cream;
      outline-offset: -4px;
      border-radius: 8px;
    }
  }

  // ── abajo: avisos, «Compartir» y el renglón del código ──
  &__foot {
    flex: none;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding: 6px 20px 14px;
  }

  &__small {
    margin: 0 0 2px;
    max-width: 360px;
    font-size: 12.5px;
    line-height: 1.4;
    text-align: center;
    color: $cream-soft;

    &--err {
      color: #f1b9a6;
    }
  }

  &__inline {
    border: 0;
    background: none;
    padding: 0 2px;
    color: $cream;
    font-weight: 700;
    font-size: 12.5px;
    text-decoration: underline;
    cursor: pointer;
  }

  &__go {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    width: 100%;
    max-width: 480px;
    height: 56px;
    border: 0;
    border-radius: 14px;
    background: $button;
    color: $ink;
    font-family: 'Montserrat', sans-serif;
    font-weight: 800;
    font-size: 17px;
    cursor: pointer;

    &--gold {
      background: linear-gradient(180deg, #f3d98f, #cfa244);
      color: $ink-gold;
    }

    &:disabled {
      opacity: 0.55;
      cursor: default;
    }
  }

  // «Con tu código · Sin código»: un renglón, con área tocable de 44 px.
  &__code {
    min-height: 44px;
    margin-bottom: -10px;
    padding: 0 12px;
    border: 0;
    background: none;
    color: $cream-soft;
    font-family: 'Geologica', sans-serif;
    font-size: 12.5px;
    cursor: pointer;

    u {
      font-weight: 600;
      text-underline-offset: 3px;
    }

    &:disabled {
      opacity: 0.5;
      cursor: default;
    }
  }

  &__note {
    margin: 4px 0 0;
    max-width: 340px;
    text-align: center;
    font-size: 11.5px;
    line-height: 1.35;
    color: $cream-soft;
  }
}

// Movimiento reducido: nada se desliza ni se aleja; la tarjeta cambia en el lugar.
@media (prefers-reduced-motion: reduce) {
  .m26__track,
  .m26__slot,
  .m26__fade,
  .m26__dot i {
    transition: none;
  }

  .m26__mesa--sharing .m26__slot--cur {
    transform: none;
  }
}
</style>
