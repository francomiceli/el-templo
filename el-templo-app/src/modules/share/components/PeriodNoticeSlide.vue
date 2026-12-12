<template>
  <div class="period-slide" data-testid="period-notice-slide">
    <div class="period-slide__stage">
      <div class="period-slide__frame">
        <img class="period-slide__img" :src="imageUrl" :alt="SHARE_COPY.pieceAlt" />
      </div>
    </div>

    <div class="period-slide__copy">
      <h2 class="period-slide__title">{{ title }}</h2>
      <p class="period-slide__body">{{ body }}</p>
    </div>

    <SplashFooter :aura="aura" :shared="shared" @share="emit('share')" @dismiss="emit('dismiss')" />
  </div>
</template>

<script setup lang="ts">
import SplashFooter from './SplashFooter.vue'
import { SHARE_COPY } from '../share-copy'

// Fase 227 (plan 12, D-01, D-02, D-05, UI-SPEC A): el aviso de «Mi semana» o «Mi mes» dentro de la
// tanda. Es el armado del aviso de la 223 (la pieza ya compuesta, título y texto) con el pie común.
// Presentacional: la imagen y los textos llegan ya armados, todo va interpolado y los tamaños son
// solo CSS. El fondo lo pone la tanda.
defineProps<{
  imageUrl: string
  title: string
  body: string
  aura: number | null
  shared: boolean
}>()
const emit = defineEmits<{ share: []; dismiss: [] }>()
</script>

<style scoped lang="scss">
.period-slide {
  display: flex;
  flex-direction: column;
  height: 100%;
  width: 100%;
  background: transparent;
  color: #f2ede5;
  // La «×» del carrusel (.batch__x) ocupa de 26 a 70 px desde arriba más el área segura: la pieza
  // empieza 6 px por debajo de su borde inferior.
  padding-top: calc(76px + env(safe-area-inset-top, 0px));
  font-family: 'Geologica', sans-serif;

  // La pieza ocupa lo que sobra; su tamaño lo resuelve solo CSS (flex + aspect-ratio).
  &__stage {
    flex: 1;
    min-height: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0 24px;

    // El marco se dimensiona con las unidades del escenario (ver &__frame).
    @supports (width: 1cqw) {
      container-type: size;
    }
  }

  &__frame {
    position: relative;
    height: 100%;
    max-height: 58vh;
    max-width: 100%;
    aspect-ratio: 9 / 16;
    border-radius: 14px;
    overflow: hidden;
    background: rgba(255, 255, 255, 0.05);
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.55);

    // Siempre 9:16: el ancho es el menor entre el del escenario, el que da su alto y el que da el
    // tope de 58vh; el alto sale de la proporción. Lo de arriba queda como respaldo.
    @supports (width: 1cqw) {
      height: auto;
      max-height: none;
      width: min(100cqw, calc(100cqh * 9 / 16), calc(58vh * 9 / 16));
    }
  }

  &__img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  // Al menos 32 px entre el texto y el pie.
  &__copy {
    flex: none;
    padding: 16px 24px 32px;
    text-align: center;
  }

  &__title {
    margin: 0;
    font-family: 'Montserrat', sans-serif;
    font-weight: 800;
    font-size: 20px;
    line-height: 1.2;
    color: #f2ede5;
  }

  &__body {
    margin: 5px 0 0;
    font-size: 14px;
    line-height: 1.4;
    color: #e3d8c8;
  }
}
</style>
