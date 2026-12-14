<template>
  <!-- Con datos: una moneda tocable por hazaña. Cargando sin datos: las cuatro grises, sin botones y del
       mismo alto, para que la barra no crezca cuando llegan. Sin datos y sin carga: nada.
       El `.medals` de afuera es el contenedor que mide cuánto lugar deja la columna del nombre; la
       fila de adentro se acomoda a ese ancho (ver los estilos). -->
  <div v-if="data" class="medals" role="group" aria-label="Tus hazañas" data-testid="medals-row">
    <div class="medals__row">
      <button
        v-for="item in items"
        :key="item.key"
        type="button"
        class="medals__btn"
        :aria-label="item.label"
        :data-testid="`medal-${item.key}`"
        @click="open(item.key)"
      >
        <AchievementCoin
          :medal-key="item.key"
          :metal="item.metal"
          :size="COIN_SIZE"
          :face="item.face"
          fluid
        />
      </button>
    </div>
  </div>
  <div v-else-if="loading" class="medals" aria-hidden="true" data-testid="medals-skeleton">
    <div class="medals__row">
      <span v-for="key in MEDAL_ORDER" :key="key" class="medals__sk">
        <img
          :src="grayCoin(key)"
          :width="COIN_SIZE"
          :height="COIN_SIZE"
          alt=""
          class="medals__sk-img"
        />
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import AchievementCoin from './AchievementCoin.vue'
import { coinDataUrl, coinMetalOf, coinSvg } from '../achievement-coin'
import type { CoinMetal } from '../achievement-coin'
import { MEDAL_ORDER } from '../achievement-types'
import type { AchievementsData, MedalKey } from '../achievement-types'
import {
  ACHIEVEMENT_NAMES,
  coinFace,
  coinMetalValue,
  medalStatus,
  visibleMedals,
} from '../achievement-copy'

// Fase 226 (plan 12, D-01, D-02, D-12, D-14): la fila de monedas debajo del nombre en la barra de Mi
// Templo, en el orden antigüedad, sesiones, especiales, podio. No hay moneda de Aura: el Aura sigue
// en su ficha dorada. Las no ganadas se ven grises con «×0» (D-09). Tocar una abre «Mis hazañas»
// con esa tarjeta marcada. La moneda mide hasta 32 px (34 en el sketch 059; 2026-12-14: la barra bajó
// a 56 px de alto) y se achica, con su
// contramarca, si la columna del nombre deja menos lugar (plan 16b, ver los estilos); el área tocable
// llega a 44 px de alto con relleno vertical, sin cambiar el tamaño de la moneda ni el alto de la fila.
const props = defineProps<{
  data: AchievementsData | null
  loading: boolean
}>()

const COIN_SIZE = 34

const router = useRouter()

interface MedalItem {
  key: MedalKey
  metal: CoinMetal
  face: { value: string; unit: string }
  label: string
}

const items = computed<MedalItem[]>(() => {
  const data = props.data
  if (!data) return []
  return visibleMedals(data).map((key) => ({
    key,
    metal: coinMetalOf(key, coinMetalValue(key, data.medals)),
    face: coinFace(key, data.medals),
    label: `${ACHIEVEMENT_NAMES[key]}: ${medalStatus(key, data.medals)}`,
  }))
})

function grayCoin(key: MedalKey): string {
  return coinDataUrl(coinSvg({ key, metal: 'gris', size: COIN_SIZE }))
}

function open(key: MedalKey): void {
  void router.push({ name: 'mis-hazanas', query: { hazana: key } })
}
</script>

<style scoped lang="scss">
// Plan 16b. La fila de monedas se adapta al ancho que deja la columna del nombre (entre la foto y la
// ficha de Aura) y no pisa nunca la ficha. Sin medir nada desde JavaScript:
//
// - `.medals` es un contenedor de tamaño en línea (`container-type: inline-size`): su ancho es el de la
//   columna, que ya viene recortado por la foto y la ficha.
// - Toda la fila sale de UNA variable, `--coin` (el tamaño de la moneda). Cada ítem mide `--coin`
//   más el corrimiento de su contramarca (8/34 de la moneda): 42 px a 34. Cuatro ítems y tres huecos de
//   3 px son `4 × 1,2353 × --coin + 9`; de ahí `--coin = (ancho − 9) / 4,9412`, entre 25 y 32 px.
// - Si ni a 25 px entran las cuatro en una línea (ancho de menos de 132,5 px), la fila pasa a dos por
//   línea (2 × 2) con la moneda otra vez a su tamaño: más alta, pero sin pisar la ficha ni salirse.
//
// Soporte: `cqw`, `@container` y `@supports (width: 1cqw)` existen desde Safari/iOS 16 y Chrome 105
// (WebView de Android). En iOS 15 o menos no se aplican y queda la base: moneda de 28 px y la fila
// que baja de línea cuando no entra (`flex-wrap: wrap`), sin pisar nada pero sin ajuste fino.
//
// 2026-12-13: la fila mide de alto lo que mide la moneda (la contramarca ya no sale por debajo), para
// que nombre + monedas igualen a la foto y a la ficha de Aura. Botón y esqueleto miden 44 px (el área
// tocable) y sobresalen por igual arriba y abajo con margen negativo: no le suman alto a la fila.
.medals {
  container-type: inline-size;
  min-width: 0;
  // La fila usa 4 px de los 12 de separación con la ficha de Aura; el contenedor se agranda lo mismo,
  // así que las cuentas de abajo son sobre este ancho. Siempre quedan 8 px libres entre la última
  // contramarca y la ficha (6 px en pantallas de menos de 360 px, donde la separación es de 10).
  // 2026-12-14: eran 8 px prestados; con la ficha más chica ya no hace falta arrimarse tanto.
  margin-right: -4px;
}

.medals__row {
  --coin: 28px;

  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 3px;
  min-width: 0;
}

.medals__btn,
.medals__sk {
  flex: none;
  // La moneda va centrada en los 44 px, así sobresale lo mismo arriba que abajo. Sin relleno de arriba:
  // un botón con alto fijo ya centra su contenido, y el relleno lo corría para abajo.
  display: flex;
  align-items: center;
  box-sizing: border-box;
  height: 44px;
  margin: calc((var(--coin) - 44px) / 2) 0;
  padding: 0;
  line-height: 0;
}

.medals__btn {
  border: 0;
  background: none;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;

  &:focus-visible {
    outline: 2px solid #fff;
    outline-offset: -2px;
    border-radius: 8px;
  }
}

// El esqueleto lleva el mismo relleno derecho que la moneda (la contramarca que no tiene).
.medals__sk {
  padding-right: calc(var(--coin) * 8 / 34);
}

.medals__sk-img {
  display: block;
  width: var(--coin);
  height: var(--coin);
}

@supports (width: 1cqw) {
  .medals__row {
    --coin: clamp(25px, calc((100cqw - 9px) / 4.9412), 32px);

    flex-wrap: nowrap;
  }

  @container (max-width: 132.5px) {
    .medals__row {
      --coin: clamp(20px, calc((100cqw - 3px) / 2.4706), 32px);

      display: grid;
      grid-template-columns: repeat(2, max-content);
      justify-content: start;
    }
  }
}
</style>
