<!-- Fase 232 (D-01, D-09): «Poné tu foto o video» sobre la pieza, con la cámara a la derecha, y
     «Cambiar» cuando la pieza que se ve es la propia. Las dos formas comparten los menús: el de la
     cámara y, en las apps sin la galería única, el de los dos caminos de antes. No elige nada: avisa,
     y la página llama al teléfono. Menús propios, sin los de Quasar (quedarían detrás de Compartir).
     Ocupa todo el escenario sin atajar toques: solo los botones, el menú y el velo los reciben. -->
<template>
  <div ref="root" class="media" :class="{ 'media--top': top, 'media--intro': intro }">
    <button
      v-if="change"
      class="media__change"
      type="button"
      :aria-expanded="legacy ? menu === 'old' : undefined"
      :disabled="disabled"
      data-testid="share-change"
      @click="onMain"
    >
      <q-icon name="autorenew" size="22px" />
      {{ SHARE_COPY.changeMedia }}
    </button>
    <div v-else class="media__pill">
      <button
        class="media__main"
        type="button"
        :aria-expanded="legacy ? menu === 'old' : undefined"
        :disabled="disabled"
        data-testid="share-media"
        @click="onMain"
      >
        <span class="media__circle" aria-hidden="true">
          <q-icon name="photo_library" size="26px" />
        </span>
        <span class="media__label">
          {{ mode === 'photo' ? SHARE_COPY.addPhoto : SHARE_COPY.addMedia }}
        </span>
      </button>
      <button
        v-if="camera"
        class="media__cam"
        type="button"
        :aria-label="SHARE_COPY.openCamera"
        :aria-expanded="menu === 'camera'"
        :disabled="disabled"
        data-testid="share-media-camera"
        @click="toggle('camera')"
      >
        <q-icon name="photo_camera" size="26px" />
      </button>
    </div>

    <template v-if="menu && !disabled">
      <div class="media__veil" @click="menu = null"></div>
      <div v-if="menu === 'camera'" class="media__menu" role="group">
        <button
          class="media__item"
          type="button"
          data-testid="share-take-photo"
          @click="choose('take-photo')"
        >
          <q-icon name="photo_camera" size="22px" />
          {{ SHARE_COPY.fromCamera }}
        </button>
        <button
          v-if="video"
          class="media__item"
          type="button"
          data-testid="share-video-record"
          @click="choose('record')"
        >
          <q-icon name="videocam" size="22px" />
          <span>
            {{ SHARE_COPY.recordVideo }}
            <small class="media__hint">{{ SHARE_COPY.videoHint }}</small>
          </span>
        </button>
      </div>
      <div v-if="menu === 'old'" class="media__menu" role="group">
        <button
          class="media__item"
          type="button"
          data-testid="share-old-photo"
          @click="choose('old-photo')"
        >
          <q-icon name="photo_library" size="22px" />
          {{ SHARE_COPY.pickPhotoOld }}
        </button>
        <button
          class="media__item"
          type="button"
          data-testid="share-old-video"
          @click="choose('old-video')"
        >
          <q-icon name="video_library" size="22px" />
          {{ SHARE_COPY.pickVideoOld }}
        </button>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { SHARE_COPY } from '../share-copy'

const props = defineProps<{
  /** `photo`: acá no se puede usar video, el botón no lo ofrece. */
  mode: 'media' | 'photo'
  /** Hay mitad de cámara (solo en la app instalada: el navegador ya la ofrece en su selector). */
  camera: boolean
  /** Se puede grabar y elegir video. */
  video: boolean
  /** App instalada sin la galería única: elegir entre los dos caminos de antes. */
  legacy: boolean
  /** Arriba de todo, para no tapar la medalla de la hazaña. */
  top: boolean
  disabled: boolean
  /** La entrada con rebote y pulsos, solo la primera vez que se ve. */
  intro: boolean
  /** La pieza que se ve ya es la propia: «Cambiar» en lugar del botón grande. */
  change: boolean
}>()

const emit = defineEmits<{
  (e: 'library' | 'take-photo' | 'record' | 'old-photo' | 'old-video'): void
}>()

const root = ref<HTMLElement | null>(null)
const menu = ref<'camera' | 'old' | null>(null)

function toggle(kind: 'camera' | 'old'): void {
  menu.value = menu.value === kind ? null : kind
}

/** También la usa la página cuando recién al tocar se sabe que la app no tiene la galería única. */
function openOld(): void {
  if (props.video) toggle('old')
  // Sin video no hay entre qué elegir.
  else emit('old-photo')
}

function onMain(): void {
  if (props.legacy) {
    openOld()
    return
  }
  menu.value = null
  emit('library')
}

function choose(choice: 'take-photo' | 'record' | 'old-photo' | 'old-video'): void {
  menu.value = null
  emit(choice)
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') menu.value = null
}

/** El velo cubre el escenario; esto cierra el menú al tocar el pie. */
function onOutside(event: PointerEvent): void {
  if (menu.value === null) return
  const target = event.target
  if (target instanceof Node && root.value?.contains(target)) return
  menu.value = null
}

watch(
  () => props.change,
  () => {
    menu.value = null
  },
)

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('pointerdown', onOutside)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('pointerdown', onOutside)
})

defineExpose({ openOld })
</script>

<style scoped lang="scss">
$cream: #fbf3e6;
$terracotta: #7e4529;
$cta: #a8481f;
$cta-deep: #7c3214;
$night: #14100d;

.media {
  position: absolute;
  inset: 0;
  z-index: 4;
  pointer-events: none;

  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    pointer-events: auto;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;

    &:disabled {
      cursor: default;
    }

    &:focus-visible {
      outline: 3px solid #fff;
      outline-offset: 2px;
      box-shadow: 0 0 0 6px $night;
    }
  }

  // `max-content`: anclada al 50 %, sin esto se aplastaría contra la mitad derecha.
  &__pill {
    position: absolute;
    left: 50%;
    top: max(112px, 25%);
    transform: translate(-50%, -50%);
    display: flex;
    width: max-content;
    border-radius: 36px;
    filter: drop-shadow(0 10px 22px rgba(0, 0, 0, 0.6));

    &::before {
      content: '';
      position: absolute;
      inset: 0;
      border-radius: 36px;
      box-shadow: 0 0 0 3px #fff;
      opacity: 0;
      pointer-events: none;
    }
  }

  &__main {
    height: 70px;
    gap: 11px;
    padding: 0 20px 0 10px;
    border: 3px solid #fff;
    border-right: 0;
    border-radius: 35px 0 0 35px;
    background: $cta;
    color: #fff;
    font-family: 'Montserrat', sans-serif;
    font-weight: 800;
    font-size: 17px;
    line-height: 1.15;

    // Sin cámara el botón es una sola pieza.
    &:only-child {
      border-right: 3px solid #fff;
      border-radius: 35px;
    }
  }

  &__cam {
    width: 64px;
    height: 70px;
    padding: 0;
    border: 3px solid #fff;
    border-left: 1px solid rgba(255, 255, 255, 0.35);
    border-radius: 0 35px 35px 0;
    background: $cta-deep;
    color: #fff;
  }

  &__circle {
    flex: none;
    width: 46px;
    height: 46px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
    background: #fff;
    color: $cta;
  }

  // Parte «Poné tu foto / o video» en dos renglones.
  &__label {
    max-width: 7.1em;
  }

  &__change {
    position: absolute;
    top: 8px;
    right: 8px;
    height: 48px;
    gap: 8px;
    padding: 0 16px 0 12px;
    border: 0;
    border-radius: 24px;
    background: $night;
    box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.25);
    color: #fff;
    font-family: 'Geologica', sans-serif;
    font-weight: 600;
    font-size: 14px;
  }

  &__veil {
    position: absolute;
    inset: 0;
    z-index: 5;
    pointer-events: auto;
  }

  &__menu {
    position: absolute;
    left: 50%;
    top: calc(max(112px, 25%) + 44px);
    z-index: 7;
    transform: translateX(-50%);
    display: flex;
    flex-direction: column;
    width: max-content;
    min-width: 236px;
    overflow: hidden;
    border-radius: 16px;
    background: $cream;
    box-shadow: 0 10px 34px rgba(0, 0, 0, 0.65);
    pointer-events: auto;
  }

  & &__item {
    width: 100%;
    min-height: 52px;
    justify-content: flex-start;
    gap: 10px;
    padding: 6px 18px 6px 14px;
    border: 0;
    background: none;
    color: $terracotta;
    font-family: 'Geologica', sans-serif;
    font-weight: 600;
    font-size: 14px;
    line-height: 1.2;
    text-align: left;

    & + .media__item {
      border-top: 1px solid rgba($terracotta, 0.2);
    }

    &:focus-visible {
      outline: 3px solid $terracotta;
      outline-offset: -4px;
      box-shadow: none;
    }
  }

  &__hint {
    display: block;
    font-weight: 400;
    font-size: 12px;
  }
}

// Hazaña: arriba de todo y corrido a la derecha para no pisar «Cerrar».
.media--top {
  .media__pill {
    top: 8px;
    left: calc(50% + 30px);
    transform: translateX(-50%);
  }

  .media__main,
  .media__cam {
    height: 58px;
  }

  .media__main {
    padding: 0 14px 0 6px;
    font-size: 15px;
  }

  .media__circle {
    width: 40px;
    height: 40px;
  }

  .media__cam {
    width: 56px;
  }

  .media__menu {
    top: 74px;
  }
}

// El menú de «Cambiar» sale debajo del botón, arriba a la derecha.
.media__change ~ .media__menu {
  left: auto;
  right: 8px;
  top: 64px;
  transform: none;
}

@media (max-width: 374px) {
  .media__main {
    padding-right: 14px;
    font-size: 15.5px;
  }

  .media__cam {
    width: 58px;
  }

  .media--top {
    .media__pill {
      top: 4px;
    }

    .media__main,
    .media__cam {
      height: 50px;
    }

    .media__main {
      font-size: 14px;
    }

    .media__circle {
      width: 34px;
      height: 34px;
    }

    // Con el hermano `~`, el menú de «Cambiar» no se mueve.
    .media__pill ~ .media__menu {
      top: 60px;
    }
  }
}

// Con movimiento reducido no se mueve nada: la entrada vive solo acá.
@media (prefers-reduced-motion: no-preference) {
  .media--intro .media__pill {
    animation: media-drop 0.42s 0.12s cubic-bezier(0.2, 1.3, 0.4, 1) both;

    &::before {
      animation: media-pulse 1.5s 0.7s ease-out 3;
    }
  }

  @keyframes media-drop {
    from {
      opacity: 0;
      scale: 0.7;
    }
  }

  @keyframes media-pulse {
    0% {
      opacity: 0.95;
      transform: scale(1);
    }
    100% {
      opacity: 0;
      transform: scale(1.22, 1.75);
    }
  }
}
</style>
