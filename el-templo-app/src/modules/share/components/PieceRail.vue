<!-- Fase 232 (D-02): la pieza de Compartir. Una fila con un fondo por lugar (y, con foto o video, la
     propia primero) que se pasa deslizando, tocando la vecina que asoma, con las flechas del teclado o
     con los botones para lector de pantalla. No decide nada: avisa `step` y `code`, y la página manda.
     El tamaño sale solo de CSS (contenedor de tamaño); nunca se mide el layout, que en iPhone puede
     colgar la pantalla en bucle. Lo que va encima de la pieza entra por el slot. -->
<template>
  <div class="rail" role="group" :aria-label="SHARE_COPY.reliefGroup">
    <div
      class="rail__view"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="endDrag"
    >
      <div
        class="rail__track"
        :class="{ 'rail__track--drag': dragging }"
        :style="{ '--i': String(index), '--drag': `${dragX}px` }"
      >
        <div v-for="(slide, i) in slides" :key="slide.id" class="rail__slide">
          <img
            v-if="slide.url"
            class="rail__img"
            :class="{ 'rail__img--stale': busy && i === index }"
            :src="slide.url"
            :alt="i === index ? SHARE_COPY.pieceAlt : ''"
            draggable="false"
          />
          <div v-if="dim" class="rail__dim" aria-hidden="true"></div>
          <!-- La que se ve gira mientras se arma; si falló, el aviso lo pone la página. -->
          <div
            v-if="i === index ? busy : !slide.url"
            class="rail__wait"
            :role="i === index ? 'status' : undefined"
          >
            <q-spinner color="white" size="34px" />
          </div>
          <div
            v-if="duration && slide.id === 'own'"
            class="rail__dur"
            aria-hidden="true"
            data-testid="share-video-badge"
          >
            <q-icon name="play_arrow" size="17px" />
            {{ duration }}
          </div>
          <!-- Tocar el código de la pieza permite ocultarlo o mostrarlo: zona invisible abajo. -->
          <button
            v-if="codeToggle && i === index"
            class="rail__code"
            type="button"
            role="switch"
            :aria-checked="codeVisible"
            :aria-label="SHARE_COPY.showCode"
            :disabled="locked"
            data-testid="share-code-zone"
            @click="onCode"
          ></button>
          <!-- Repite a los botones de abajo: fuera del teclado y del lector de pantalla. -->
          <button
            v-if="Math.abs(i - index) === 1"
            class="rail__peek"
            type="button"
            tabindex="-1"
            aria-hidden="true"
            :disabled="locked"
            @click="go(i > index ? 1 : -1, $event)"
          ></button>
        </div>
      </div>
    </div>

    <button
      class="rail__nav rail__nav--prev"
      type="button"
      :disabled="locked || index <= 0"
      data-testid="share-slide-prev"
      @click="go(-1, $event)"
    >
      {{ SHARE_COPY.slidePrev }}
    </button>
    <button
      class="rail__nav rail__nav--next"
      type="button"
      :disabled="locked || index >= slides.length - 1"
      data-testid="share-slide-next"
      @click="go(1, $event)"
    >
      {{ SHARE_COPY.slideNext }}
    </button>
    <p class="rail__live" aria-live="polite">{{ slides[index]?.name }}</p>

    <slot />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { SHARE_COPY } from '../share-copy'
import { resolveSwipe, swipeIntent } from '../swipe'
import type { SlideId } from '../usePieceSlides'

const props = defineProps<{
  slides: { id: SlideId; url: string | null; name: string }[]
  index: number
  /** La que se ve todavía se está armando. */
  busy: boolean
  /** Duración del video propio («0:24»), o null. */
  duration: string | null
  /** Hay código para ocultar o mostrar. */
  codeToggle: boolean
  codeVisible: boolean
  /** Oscurece la mitad de arriba, solo en pantalla, para que resalte el botón de la foto. */
  dim: boolean
  /** Nada se mueve: se está compartiendo, eligiendo o armando. */
  locked: boolean
}>()

const emit = defineEmits<{
  (e: 'step', delta: 1 | -1): void
  (e: 'code'): void
}>()

/** Cuánto corrió el dedo la fila, en px (0 = en su lugar). */
const dragX = ref(0)
const dragging = ref(false)

let dragStart: { id: number; x: number; y: number; at: number } | null = null
/** Cuándo terminó el último arrastre: el toque que llega pegado no cuenta como toque. */
let lastDragEnd = Number.NEGATIVE_INFINITY

function endedByDrag(event: Event): boolean {
  return event.timeStamp - lastDragEnd < 350
}

function endDrag(): void {
  dragStart = null
  dragging.value = false
  dragX.value = 0
}

function onPointerDown(event: PointerEvent): void {
  if (props.locked) return
  if (event.pointerType === 'mouse' && event.button !== 0) return
  dragStart = { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp }
}

function onPointerMove(event: PointerEvent): void {
  if (!dragStart || event.pointerId !== dragStart.id) return
  // El mouse se soltó fuera de la pieza antes de empezar a arrastrar.
  if (event.pointerType === 'mouse' && event.buttons === 0) {
    endDrag()
    return
  }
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
    // Con el dedo la captura ya es del navegador; con el mouse hay que pedirla.
    if (event.pointerType === 'mouse' && event.currentTarget instanceof HTMLElement) {
      event.currentTarget.setPointerCapture(event.pointerId)
    }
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
  if (result !== null && !props.locked) emit('step', result === 'next' ? 1 : -1)
}

function go(delta: 1 | -1, event: Event): void {
  if (props.locked || endedByDrag(event)) return
  emit('step', delta)
}

function onCode(event: Event): void {
  if (props.locked || endedByDrag(event)) return
  emit('code')
}

/** Flechas del teclado, para quien no desliza. En la ventana: al abrir, el foco no está en la fila. */
function onKeydown(event: KeyboardEvent): void {
  if (props.locked) return
  if (event.key === 'ArrowLeft') emit('step', -1)
  else if (event.key === 'ArrowRight') emit('step', 1)
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<style scoped lang="scss">
$cream: #fbf3e6;
$night: #14100d;
$gap: 12px;

.rail {
  position: relative;
  width: 100%;
  height: 100%;

  // `pan-y`: el navegador no se queda con el gesto de costado.
  &__view {
    width: 100%;
    height: 100%;
    overflow: hidden;
    container-type: size;
    touch-action: pan-y;
    user-select: none;
    -webkit-user-select: none;
  }

  // `--w` es el ancho de una pieza (siempre 9:16). `--i` (cuál va al centro) y `--drag` (el
  // corrimiento del dedo) los pone la plantilla.
  &__track {
    // Sin unidades de contenedor (iOS 15 o menos): se estima con la ventana.
    --w: min(100vw, (100vh - 200px) * 9 / 16);
    --center: 50vw;

    display: flex;
    align-items: center;
    gap: $gap;
    height: 100%;
    transform: translateX(
      calc(var(--center) - var(--w) / 2 - var(--i, 0) * (var(--w) + #{$gap}) + var(--drag, 0px))
    );
    transition: transform 340ms cubic-bezier(0.22, 0.8, 0.3, 1);

    @supports (width: 1cqw) {
      --w: min(100cqw, 100cqh * 9 / 16);
      --center: 50cqw;
    }

    &--drag {
      transition: none;
    }
  }

  &__slide {
    position: relative;
    flex: none;
    width: var(--w);
    aspect-ratio: 9 / 16;
    overflow: hidden;
    border-radius: 10px;
    background: #2a211a;
  }

  &__img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    pointer-events: none;
    -webkit-user-drag: none;

    &--stale {
      opacity: 0.45;
    }
  }

  &__wait {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    pointer-events: none;
  }

  &__dim {
    position: absolute;
    inset: 0 0 45%;
    background: linear-gradient(#14100d8c 55%, #14100d00);
    pointer-events: none;
  }

  &__dur {
    position: absolute;
    top: 68px;
    right: 10px;
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 4px 10px 4px 6px;
    border-radius: 14px;
    background: $night;
    color: $cream;
    font-family: 'Montserrat', sans-serif;
    font-weight: 700;
    font-size: 13px;
  }

  &__code,
  &__peek {
    position: absolute;
    display: block;
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;

    &:disabled {
      cursor: default;
    }
  }

  &__code {
    left: 0;
    right: 0;
    bottom: 0;
    width: 100%;
    height: 20%;

    &:focus-visible {
      outline: 3px solid #fff;
      outline-offset: -6px;
    }
  }

  &__peek {
    inset: 0;
    width: 100%;
    height: 100%;
  }

  // Ocultos a la vista y presentes para el lector de pantalla y el teclado; al recibir foco se ven.
  &__nav {
    position: absolute;
    bottom: 8px;
    z-index: 8;
    width: 1px;
    height: 1px;
    padding: 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
    border: 0;
    background: $night;
    color: $cream;
    font-family: 'Montserrat', sans-serif;
    font-weight: 700;
    font-size: 14px;
    cursor: pointer;

    &--prev {
      left: 8px;
    }

    &--next {
      right: 8px;
    }

    &:focus {
      width: auto;
      min-width: 48px;
      height: 48px;
      padding: 0 16px;
      clip-path: none;
      border-radius: 24px;
      outline: 3px solid #fff;
      outline-offset: 2px;
    }
  }

  &__live {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rail__track {
    transition: none;
  }
}
</style>
