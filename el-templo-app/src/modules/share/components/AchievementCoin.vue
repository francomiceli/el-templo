<template>
  <span
    class="coin"
    :class="{ 'coin--gray': metal === 'gris', 'coin--light': tone === 'light' }"
    :style="boxStyle"
  >
    <img :src="src" :width="size" :height="size" alt="" aria-hidden="true" class="coin__img" />
    <span v-if="face" class="coin__cm" :style="cmStyle">
      {{ face.value }}<small v-if="face.unit">{{ face.unit }}</small>
    </span>
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { coinDataUrl, coinSvg } from '../achievement-coin'
import type { CoinMetal } from '../achievement-coin'
import type { MedalKey } from '../achievement-types'

// Fase 226 (plan 11): la moneda de una hazaña en pantalla, UNA sola para la barra de Mi Templo, «Mis
// hazañas» y el aviso. La moneda es una IMAGEN (`<img>` con un `data:` que genera `coinSvg`, con
// `width` y `height` explícitos por WebKit) y la contramarca con el número es CSS aparte: el texto de
// un SVG-imagen no usa las fuentes de la página (D-22, D-23). Nunca con marcado crudo (T-226-22).
//
// Las medidas son las del sketch 059: de 60 px para arriba la letra mide `round(size × .2)` y el
// corrimiento `round(size × .14)`; por debajo, 10 px y 8 px. Todo se calcula desde `size`: nada mide
// el layout desde JavaScript.
const props = defineProps<{
  medalKey: MedalKey
  metal: CoinMetal
  size: number
  /** La contramarca con el número; sin ella (el aviso del podio) la moneda va sola. */
  face?: { value: string; unit: string } | null
  tone?: 'light' | 'dark'
}>()

const BIG_FROM = 60

const src = computed(() =>
  coinDataUrl(coinSvg({ key: props.medalKey, metal: props.metal, size: props.size })),
)

const fontSize = computed(() => (props.size >= BIG_FROM ? Math.round(props.size * 0.2) : 10))
const shift = computed(() => (props.size >= BIG_FROM ? Math.round(props.size * 0.14) : 8))

const boxStyle = computed(() =>
  props.face
    ? {
        paddingRight: `${shift.value}px`,
        paddingBottom: `${Math.round(fontSize.value * 0.35)}px`,
      }
    : {},
)

const cmStyle = computed(() => ({ fontSize: `${fontSize.value}px` }))
</script>

<style scoped lang="scss">
.coin {
  position: relative;
  display: inline-block;
  flex: none;
}

.coin__img {
  display: block;
}

.coin__cm {
  position: absolute;
  right: 0;
  bottom: 0;
  white-space: nowrap;
  font-family: 'Montserrat', sans-serif;
  font-weight: 900;
  line-height: 1;
  color: #fbecc6;
  background: linear-gradient(180deg, #3a322b, #26201b);
  border-radius: 0.32em;
  padding: 0.2em 0.32em 0.18em;
  box-shadow:
    inset 0 1px 1.5px rgba(0, 0, 0, 0.7),
    0 0 0 1px rgba(240, 213, 143, 0.55),
    0 1px 2px rgba(0, 0, 0, 0.3);
  letter-spacing: -0.01em;

  small {
    font-weight: 800;
    font-size: 0.78em;
    letter-spacing: 0;
    margin-left: 0.12em;
  }
}

.coin--gray .coin__cm {
  color: rgba(255, 255, 255, 0.92);
  background: rgba(70, 62, 55, 0.55);
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.35);
}

.coin--light.coin--gray .coin__cm {
  color: #8b847a;
  background: #ebe6de;
  box-shadow: 0 0 0 1px #cfc8bd;
}
</style>
