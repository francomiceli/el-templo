<template>
  <span
    class="coin"
    :class="{
      'coin--gray': metal === 'gris',
      'coin--light': tone === 'light',
      'coin--fluid': fluid,
      'coin--face': face,
    }"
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
// Con `fluid` (la barra de Mi Templo, plan 16b) la moneda no mide `size` px: mide lo que diga la
// variable CSS `--coin` que pone quien la contiene (la fila de monedas la calcula del ancho real que
// le deja la columna del nombre), y la contramarca se achica con ella en las mismas proporciones que
// a 34 px (letra 10, corrimiento 8; sin relleno de abajo: la contramarca va al ras de la moneda).
// `size` sigue siendo el tamaño del SVG y de los
// atributos `width`/`height` (WebKit); el CSS los pisa. Sin `--coin` definida no se ve nada: usar solo
// dentro de `AchievementMedals`.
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
  /** El tamaño sale de la variable CSS `--coin` del contenedor, no de `size` (ver arriba). */
  fluid?: boolean
}>()

const BIG_FROM = 60

const src = computed(() =>
  coinDataUrl(coinSvg({ key: props.medalKey, metal: props.metal, size: props.size })),
)

const fontSize = computed(() => (props.size >= BIG_FROM ? Math.round(props.size * 0.2) : 10))
const shift = computed(() => (props.size >= BIG_FROM ? Math.round(props.size * 0.14) : 8))

const boxStyle = computed(() =>
  props.face && !props.fluid
    ? {
        paddingRight: `${shift.value}px`,
        paddingBottom: `${Math.round(fontSize.value * 0.35)}px`,
      }
    : {},
)

const cmStyle = computed(() => (props.fluid ? {} : { fontSize: `${fontSize.value}px` }))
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

// A 34 px: letra 10 y corrimiento 8. La contramarca va al ras del borde de abajo de la moneda, sin
// relleno (2026-12-13: subió 4 px para que la fila de la barra mida lo que mide la moneda). La letra no
// baja de 8 px para que el número siga legible con la moneda más chica.
.coin--fluid {
  &.coin--face {
    padding-right: calc(var(--coin) * 8 / 34);
  }

  .coin__img {
    width: var(--coin);
    height: var(--coin);
  }

  .coin__cm {
    font-size: max(8px, calc(var(--coin) * 10 / 34));
  }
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
    margin-left: 0.25em;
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
