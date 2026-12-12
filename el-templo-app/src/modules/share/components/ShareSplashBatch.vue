<template>
  <div
    ref="root"
    class="batch"
    role="region"
    :aria-label="BATCH_ARIA_LABEL"
    tabindex="-1"
    data-testid="share-splash-batch"
    @keydown="onKeydown"
  >
    <!-- Barras de avance: decorativas, solo con 2 avisos o más. -->
    <div v-if="items.length >= 2" class="batch__bars" aria-hidden="true" data-testid="batch-bars">
      <span
        v-for="(item, i) in items"
        :key="`bar-${item.key.kind}-${item.key.ref}`"
        class="batch__bar"
        :class="{ 'batch__bar--on': i <= index }"
      />
    </div>

    <!-- Lo que anuncia el lector de pantalla: «Aviso 2 de 3». -->
    <p v-if="items.length >= 2" class="batch__live" aria-live="polite">
      {{ batchLabel(index, items.length) }}
    </p>

    <button
      class="batch__x"
      type="button"
      :aria-label="SHARE_COPY.close"
      data-testid="batch-dismiss-x"
      @click="emit('dismiss')"
    >
      <q-icon name="close" size="24px" />
    </button>

    <div class="batch__nudge" :class="{ 'batch__nudge--on': nudging }">
      <div
        class="batch__track"
        :class="{ 'batch__track--still': dragging || !animate }"
        :style="{ transform: `translateX(calc(${-index * 100}% + ${offset}px))` }"
        data-testid="batch-track"
        @touchstart.passive="onTouchStart"
        @touchmove.passive="onTouchMove"
        @touchend="onTouchEnd"
        @touchcancel="onTouchCancel"
      >
        <div
          v-for="(item, i) in items"
          :key="`slide-${item.key.kind}-${item.key.ref}`"
          class="batch__slide"
          :inert="i !== index ? true : undefined"
          :aria-hidden="i !== index ? 'true' : undefined"
          :aria-label="batchLabel(i, items.length)"
          data-testid="batch-slide"
        >
          <HazanaSplash
            v-if="item.type === 'achievement'"
            :notice="item.notice"
            bare
            :shared="item.shared"
            @share="emit('share', i)"
            @dismiss="emit('dismiss')"
          />
          <PeriodNoticeSlide
            v-else
            :image-url="item.imageUrl"
            :title="item.title"
            :body="item.body"
            :aura="item.aura"
            :shared="item.shared"
            @share="emit('share', i)"
            @dismiss="emit('dismiss')"
          />
        </div>
      </div>
    </div>

    <!-- Flechas: solo en pantallas anchas y solo con 2 avisos o más. -->
    <button
      v-if="items.length >= 2 && index > 0"
      class="batch__arrow batch__arrow--prev"
      type="button"
      :aria-label="YEAR_SCREEN_COPY.nav.prev"
      data-testid="batch-prev"
      @click="go(-1)"
    >
      <q-icon name="chevron_left" size="28px" />
    </button>
    <button
      v-if="items.length >= 2 && index < items.length - 1"
      class="batch__arrow batch__arrow--next"
      type="button"
      :aria-label="YEAR_SCREEN_COPY.nav.next"
      data-testid="batch-next"
      @click="go(1)"
    >
      <q-icon name="chevron_right" size="28px" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import HazanaSplash from './HazanaSplash.vue'
import PeriodNoticeSlide from './PeriodNoticeSlide.vue'
import { SHARE_COPY } from '../share-copy'
import { YEAR_SCREEN_COPY } from '../year-copy'
import { BATCH_ARIA_LABEL, batchLabel, dragOffset, nextIndex } from '../splash-batch'
import type { BatchItem } from '../splash-batch-types'

// Fase 227 (plan 13; D-05, D-07, D-08; UI-SPEC A): el carrusel de la tanda de avisos. Presentacional:
// recibe los avisos ya preparados y el índice, y responde con eventos (`update:index`, `share`,
// `dismiss`). No llama a la API, ni a stores, ni al router: eso es del plan 14.
// Un solo fondo para toda la tanda; los avisos son transparentes y se deslizan sobre él. Nada mide
// el layout desde JavaScript (en iOS provoca bucles de WebKit): el índice es estado y la posición se
// escribe con `transform: translateX(calc(...))`; el gesto lee solo `clientX` del evento y el
// umbral y el índice siguiente salen de `splash-batch.ts`.
const props = defineProps<{
  items: BatchItem[]
  index: number
  /** Mostrar la pista de deslizar esta vez (solo la primera que se abre la tanda). */
  hint: boolean
  /** Falso al volver de compartir: sin animación de entrada. */
  animate: boolean
}>()
const emit = defineEmits<{
  'update:index': [index: number]
  share: [index: number]
  dismiss: []
}>()

const HINT_DELAY_MS = 400
const HINT_DURATION_MS = 600

const root = ref<HTMLElement | null>(null)
const offset = ref(0)
const dragging = ref(false)
const nudging = ref(false)
let startX = 0
let hintTimer: ReturnType<typeof setTimeout> | null = null
let hintEndTimer: ReturnType<typeof setTimeout> | null = null

function go(step: number): void {
  const next = Math.min(Math.max(props.index + step, 0), props.items.length - 1)
  if (next !== props.index) emit('update:index', next)
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'ArrowLeft') {
    go(-1)
    event.preventDefault()
  } else if (event.key === 'ArrowRight') {
    go(1)
    event.preventDefault()
  }
}

function onTouchStart(event: TouchEvent): void {
  if (props.items.length < 2) return
  const touch = event.touches[0]
  if (!touch) return
  startX = touch.clientX
  dragging.value = true
  stopHint()
}

function onTouchMove(event: TouchEvent): void {
  if (!dragging.value) return
  const touch = event.touches[0]
  if (!touch) return
  offset.value = dragOffset(props.index, props.items.length, touch.clientX - startX)
}

function onTouchEnd(event: TouchEvent): void {
  if (!dragging.value) return
  const touch = event.changedTouches[0]
  dragging.value = false
  offset.value = 0
  if (!touch) return
  const next = nextIndex(props.index, props.items.length, touch.clientX - startX)
  if (next !== props.index) emit('update:index', next)
}

function onTouchCancel(): void {
  dragging.value = false
  offset.value = 0
}

function stopHint(): void {
  if (hintTimer) clearTimeout(hintTimer)
  if (hintEndTimer) clearTimeout(hintEndTimer)
  hintTimer = null
  hintEndTimer = null
  nudging.value = false
}

onMounted(() => {
  root.value?.focus({ preventScroll: true })
  if (props.hint && props.items.length >= 2) {
    hintTimer = setTimeout(() => {
      nudging.value = true
      hintEndTimer = setTimeout(() => {
        nudging.value = false
      }, HINT_DURATION_MS)
    }, HINT_DELAY_MS)
  }
})

onBeforeUnmount(() => {
  stopHint()
})
</script>

<style scoped lang="scss">
.batch {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  outline: none;
  background: radial-gradient(ellipse at 50% 34%, #4a3826 0, #241d17 55%, #16120e 100%);
  color: #f2ede5;
  font-family: 'Geologica', sans-serif;

  &__bars {
    position: absolute;
    z-index: 6;
    top: calc(16px + env(safe-area-inset-top, 0px));
    left: 12px;
    right: 12px;
    display: flex;
    gap: 4px;
    pointer-events: none;
  }

  &__bar {
    flex: 1;
    height: 3px;
    border-radius: 2px;
    background: rgba(242, 237, 229, 0.28);

    &--on {
      background: #f2ede5;
    }
  }

  // Oculta a la vista, disponible para el lector de pantalla.
  &__live {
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

  &__x {
    position: absolute;
    z-index: 6;
    top: calc(26px + env(safe-area-inset-top, 0px));
    left: 6px;
    width: 44px;
    height: 44px;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 0;
    background: none;
    color: #f2ede5;
    cursor: pointer;

    &:focus-visible {
      outline: 2px solid #fbf3e6;
      outline-offset: 2px;
    }
  }

  &__nudge {
    width: 100%;
    height: 100%;

    &--on {
      animation: batch-nudge 600ms ease-in-out;
    }
  }

  &__track {
    display: flex;
    width: 100%;
    height: 100%;
    touch-action: pan-y;
    transition: transform 250ms ease-out;

    &--still {
      transition: none;
    }
  }

  &__slide {
    flex: 0 0 100%;
    width: 100%;
    height: 100%;
    min-width: 0;
  }

  // Flechas: solo desde 768 px, a los costados (como las del resumen del año).
  &__arrow {
    display: none;
    position: absolute;
    z-index: 6;
    top: 50%;
    width: 44px;
    height: 44px;
    margin-top: -22px;
    align-items: center;
    justify-content: center;
    border: 0;
    background: none;
    color: rgba(242, 237, 229, 0.8);
    cursor: pointer;

    &--prev {
      left: 12px;
    }

    &--next {
      right: 12px;
    }

    &:focus-visible {
      outline: 2px solid #fbf3e6;
      outline-offset: 2px;
    }
  }

  @media (min-width: 768px) {
    &__arrow {
      display: flex;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    &__track {
      transition: none;
    }

    &__nudge--on {
      animation: none;
    }
  }
}

// Empujón de la pista de deslizar: 24 px a la izquierda y de vuelta.
@keyframes batch-nudge {
  0%,
  100% {
    transform: translateX(0);
  }

  40% {
    transform: translateX(-24px);
  }
}
</style>
