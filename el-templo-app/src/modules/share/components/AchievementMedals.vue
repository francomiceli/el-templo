<template>
  <!-- Con datos: una moneda tocable por hazaña. Cargando sin datos: las cuatro grises, sin botones y del
       mismo alto, para que la barra no crezca cuando llegan. Sin datos y sin carga: nada. -->
  <div v-if="data" class="medals" role="group" aria-label="Tus hazañas" data-testid="medals-row">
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
      />
    </button>
  </div>
  <div v-else-if="loading" class="medals" aria-hidden="true" data-testid="medals-skeleton">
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
// con esa tarjeta marcada. La moneda mide 34 px (sketch 059, dirección A); el área tocable llega a
// 44 px de alto con relleno vertical, sin cambiar el tamaño de la moneda.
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
// La moneda ocupa 34 + el relleno de su contramarca (4 px abajo, 8 a la derecha) = 38 de alto. Botón y
// esqueleto miden lo mismo (46 px, más que los 44 del área tocable) para que la barra no salte.
.medals {
  display: flex;
  align-items: flex-start;
  gap: 3px;
  min-width: 0;
}

.medals__btn,
.medals__sk {
  flex: none;
  display: block;
  box-sizing: border-box;
  height: 46px;
  padding: 4px 0 0;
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
  padding-right: 8px;
}

.medals__sk-img {
  display: block;
}
</style>
