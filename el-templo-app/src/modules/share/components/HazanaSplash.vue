<template>
  <div class="hz-splash" :class="{ 'hz-splash--bare': bare }" data-testid="hazana-splash">
    <button
      v-if="!bare"
      class="hz-splash__x"
      type="button"
      :aria-label="SHARE_COPY.close"
      data-testid="hazana-splash-dismiss-x"
      @click="emit('dismiss')"
    >
      <q-icon name="close" size="24px" />
    </button>

    <div class="hz-splash__scroll">
      <p class="hz-splash__kicker">{{ notice.kicker }}</p>

      <div class="hz-splash__rays">
        <AchievementCoin
          :medal-key="notice.medalKey"
          :metal="notice.metal"
          :size="COIN_SIZE"
          :face="notice.face"
          tone="dark"
        />
      </div>

      <h2 class="hz-splash__title">{{ notice.title }}</h2>
      <p class="hz-splash__name">{{ notice.name }}</p>
      <p class="hz-splash__body">{{ notice.body }}</p>
      <p v-if="notice.note" class="hz-splash__note">{{ notice.note }}</p>
    </div>

    <SplashFooter
      :aura="notice.aura"
      :shared="shared === true"
      @share="emit('share')"
      @dismiss="emit('dismiss')"
    />
  </div>
</template>

<script setup lang="ts">
import AchievementCoin from './AchievementCoin.vue'
import SplashFooter from './SplashFooter.vue'
import { SHARE_COPY } from '../share-copy'
import type { AchievementNotice } from '../achievement-notice'

// Fase 226 (plan 15, D-21): el aviso a pantalla completa de UNA hazaña nueva (S4 del sketch 059 es el
// contrato visual). Presentacional: la hazaña llega por props y se responde con eventos; no lee
// stores ni el router, para que la fase 227 pueda repetirlo dentro de un carrusel de varios avisos.
// Todo texto va interpolado (nunca como marcado, T-226-22) y los tamaños son solo CSS.
// Fase 227 (plan 12, D-05, D-08): el pie es el común de la tanda (`SplashFooter`). Con `bare` la tanda
// pone el fondo y la «×», y este aviso no dibuja ninguno; `shared` marca la hazaña ya compartida.
defineProps<{ notice: AchievementNotice; bare?: boolean; shared?: boolean }>()
const emit = defineEmits<{ share: []; dismiss: [] }>()

/** Tamaño de la moneda del aviso (el sketch usa 170 px). */
const COIN_SIZE = 170
</script>

<style scoped lang="scss">
.hz-splash {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  height: 100%;
  width: 100%;
  color: #f2ede5;
  background: radial-gradient(ellipse at 50% 34%, #4a3826 0, #241d17 55%, #16120e 100%);
  padding-top: calc(60px + env(safe-area-inset-top, 0px));

  // Dentro de la tanda el fondo es uno solo para todos los avisos.
  &--bare {
    background: transparent;
  }

  // El texto se desplaza si no entra; el pie queda siempre a la vista.
  &__scroll {
    flex: 1;
    min-height: 0;
    width: 100%;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    align-items: center;
    padding-bottom: 24px;
  }

  &__x {
    position: absolute;
    z-index: 5;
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
  }

  &__kicker {
    margin: 36px 0 0;
    font-family: 'Montserrat', sans-serif;
    font-weight: 800;
    font-size: 11px;
    letter-spacing: 0.26em;
    color: #c9a57c;
  }

  // Rayos detrás de la moneda: el dibujo del sketch, solo con CSS.
  &__rays {
    position: relative;
    margin-top: 26px;
    flex: none;
    width: 260px;
    height: 230px;
    display: grid;
    place-items: center;

    &::before {
      content: '';
      position: absolute;
      inset: -10px;
      border-radius: 50%;
      background: repeating-conic-gradient(
        from 0deg,
        rgba(240, 213, 143, 0.1) 0 6deg,
        transparent 6deg 18deg
      );
      -webkit-mask-image: radial-gradient(circle, #000 30%, transparent 70%);
      mask-image: radial-gradient(circle, #000 30%, transparent 70%);
    }

    > * {
      position: relative;
    }
  }

  &__title {
    margin: 18px 24px 0;
    font-family: 'Montserrat', sans-serif;
    font-weight: 800;
    font-size: 32px;
    line-height: 1.1;
    text-align: center;
  }

  &__name {
    margin: 8px 0 0;
    font-family: 'Montserrat', sans-serif;
    font-weight: 700;
    font-size: 12px;
    letter-spacing: 0.2em;
    text-transform: uppercase;
    color: #c9a57c;
  }

  &__body {
    margin: 12px 40px 0;
    font-family: 'Geologica', sans-serif;
    font-size: 14px;
    line-height: 1.45;
    text-align: center;
    color: #e3d8c8;
  }

  &__note {
    margin: 6px 40px 0;
    font-family: 'Geologica', sans-serif;
    font-size: 12px;
    line-height: 1.45;
    text-align: center;
    color: #a99c8a;
  }
}
</style>
