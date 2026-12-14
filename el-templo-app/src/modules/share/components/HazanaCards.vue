<template>
  <div class="hz-list">
    <article
      v-for="card in cards"
      :id="`hazana-${card.key}`"
      :key="card.key"
      class="hz"
      :class="{ 'hz--gray': card.gray, 'hz--highlight': highlight === card.key }"
      :data-testid="`hazana-${card.key}`"
    >
      <div class="hz__medal">
        <AchievementCoin
          :medal-key="card.key"
          :metal="card.metal"
          :size="72"
          :face="card.face"
          tone="light"
        />
      </div>

      <div class="hz__body">
        <div class="hz__kind">{{ card.kind }}</div>
        <h2 class="hz__name">{{ card.name }}</h2>
        <div class="hz__status">{{ card.status }}</div>
        <p class="hz__desc">{{ card.description }}</p>

        <div
          v-if="card.progress !== null"
          class="hz__bar"
          role="progressbar"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-valuenow="card.progress"
          :aria-label="`Avance de ${card.name}`"
        >
          <i :style="{ width: `${card.progress}%` }"></i>
        </div>
        <div v-if="card.missing" class="hz__missing">{{ card.missing }}</div>
        <div v-if="card.note" class="hz__note">{{ card.note }}</div>

        <!-- Antigüedad, sesiones y especiales: un solo «Compartir», el del escalón actual (D-16). -->
        <div v-if="card.share" class="hz__share">
          <button
            type="button"
            class="hz-btn"
            :class="{ 'hz-btn--out': card.share.shared }"
            :data-testid="`hazana-share-${card.key}`"
            :aria-label="`Compartir ${card.name}`"
            @click="emit('share', card.share.ref)"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
            </svg>
            {{ shareLabel }}
          </button>
          <AuraPickup
            v-if="data.auraPerShare !== null && showPick(card.share.shared)"
            :amount="data.auraPerShare"
            :got="false"
          />
          <span v-else-if="card.share.shared && sharedText" class="hz__done">{{ sharedText }}</span>
        </div>
      </div>

      <!-- Podio: una fila por podio ganado, cada una con su «Compartir» (D-17). Los más nuevos arriba.
           2026-12-14 (Franco, con 7 podios la lista era demasiado larga): filas compactas a todo el
           ancho de la tarjeta (texto a la izquierda, «Compartir» a la derecha) y, con más de
           PODIUMS_IN_VIEW, la lista tiene alto fijo y se desliza por dentro. -->
      <ul
        v-if="card.key === 'podium' && podiums.length > 0"
        class="hz__podiums"
        :class="{ 'hz__podiums--scroll': podiums.length > PODIUMS_IN_VIEW }"
        data-testid="hazana-podiums"
      >
        <li
          v-for="item in podiums"
          :key="item.ref"
          class="hz__podium"
          :data-testid="`hazana-podium-${item.ref}`"
        >
          <div class="hz__podium-text">
            <span class="hz__podium-title">
              {{ podiumPlace(item.place) }} · {{ podiumTitle(item) }}
            </span>
            <span class="hz__podium-when">{{ podiumPeriodText(item) }}</span>
          </div>
          <div
            v-if="data.canShare"
            class="hz__podium-share"
            :class="{ 'hz__podium-share--done': item.shared && sharedText }"
          >
            <button
              type="button"
              class="hz-btn hz-btn--sm"
              :class="{ 'hz-btn--out': item.shared }"
              :data-testid="`hazana-share-podium-${item.ref}`"
              :aria-label="`Compartir ${podiumTitle(item)} ${podiumPeriodText(item)}`"
              @click="emit('share', item.ref)"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
              </svg>
              {{ shareLabel }}
            </button>
            <AuraPickup
              v-if="data.auraPerShare !== null && showPick(item.shared)"
              :amount="data.auraPerShare"
              :got="false"
            />
            <span v-else-if="item.shared && sharedText" class="hz__done">{{ sharedText }}</span>
          </div>
        </li>
      </ul>
    </article>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import AuraPickup from './AuraPickup.vue'
import AchievementCoin from './AchievementCoin.vue'
import { coinMetalOf } from '../achievement-coin'
import type { CoinMetal } from '../achievement-coin'
import {
  ACHIEVEMENT_DESCRIPTIONS,
  ACHIEVEMENT_KIND_LABELS,
  ACHIEVEMENT_NAMES,
  coinFace,
  coinMetalValue,
  medalMissing,
  medalNote,
  medalProgress,
  medalStatus,
  podiumPeriodText,
  podiumPlace,
  podiumTitle,
  shareCaption,
  sharedNote,
  visibleMedals,
} from '../achievement-copy'
import type { AchievementPodiumItem, AchievementsData, MedalKey } from '../achievement-types'

// Fase 226 (plan 11): las cuatro tarjetas de «Mis hazañas» (D-14, D-15). PRESENTACIONAL: recibe los
// datos y avisa con `share(ref)`; no lee stores ni navega, así la usa también la demo (plan 16).
// El contrato visual es el sketch 059 (dirección A, S2): moneda a la izquierda, tipo, nombre, estado,
// descripción, barra de avance, lo que falta y la nota de las sesiones (D-22, D-23).
//
// - Las no ganadas se ven en gris con «×0» y dicen lo que falta (D-09).
// - D-20: el botón «Compartir» solo existe bajo `data.canShare`; los menores ven las tarjetas.
// - D-18: el «+N» sale de `auraPerShare` del servidor (con null no se promete nada); una hazaña ya
//   compartida dice «Ya sumaste el +N» en vez de la ficha.
// - Sin `shareRef` (todavía sin escalón) no hay botón. Los `ref` que se emiten salen siempre de los
//   datos del servidor (T-226-01).
const props = defineProps<{ data: AchievementsData; highlight?: MedalKey | null }>()

const emit = defineEmits<{ share: [ref: number] }>()

/** Los podios que se listan: el servidor los manda del más nuevo al más viejo. */
const PODIUMS_SHOWN = 10
/** Hasta acá la lista de podios se ve entera; con más, tiene alto fijo y se desliza por dentro. */
const PODIUMS_IN_VIEW = 3

interface CardShare {
  ref: number
  shared: boolean
}

interface Card {
  key: MedalKey
  metal: CoinMetal
  gray: boolean
  face: { value: string; unit: string }
  kind: string
  name: string
  status: string
  description: string
  progress: number | null
  missing: string | null
  note: string | null
  share: CardShare | null
}

/** El «Compartir» de una moneda de escalones; null en el podio, sin escalón o si no puede compartir. */
function shareOf(key: MedalKey, data: AchievementsData): CardShare | null {
  if (!data.canShare || key === 'podium') return null
  const medal = data.medals[key]
  return medal.shareRef === null ? null : { ref: medal.shareRef, shared: medal.shared }
}

const cards = computed<Card[]>(() =>
  visibleMedals(props.data).map((key) => {
    const medals = props.data.medals
    const metal = coinMetalOf(key, coinMetalValue(key, medals))
    return {
      key,
      metal,
      gray: metal === 'gris',
      face: coinFace(key, medals),
      kind: ACHIEVEMENT_KIND_LABELS[key],
      name: ACHIEVEMENT_NAMES[key],
      status: medalStatus(key, medals),
      description: ACHIEVEMENT_DESCRIPTIONS[key],
      progress: medalProgress(key, medals),
      missing: medalMissing(key, medals),
      note: medalNote(key),
      share: shareOf(key, props.data),
    }
  }),
)

const podiums = computed<AchievementPodiumItem[]>(() =>
  props.data.medals.podium.recent.slice(0, PODIUMS_SHOWN),
)

const shareLabel = computed(() => shareCaption(false, props.data.auraPerShare).label)

const sharedText = computed(() => sharedNote(props.data.auraPerShare))

/** La ficha «+N» solo si el servidor confirmó un monto y todavía no se sumó (D-18). */
function showPick(shared: boolean): boolean {
  return shareCaption(shared, props.data.auraPerShare).pick !== null
}
</script>

<style scoped lang="scss">
$ink: #3d3732;
$terracotta: #96593a;
$line: #e5dbcd;

.hz-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.hz {
  display: grid;
  grid-template-columns: 92px 1fr;
  gap: 12px;
  align-items: start;
  background: #fbf8f3;
  border: 1px solid $line;
  border-radius: 18px;
  padding: 14px;

  &--gray {
    background: #f6f3ee;
  }

  &--highlight {
    border-color: $terracotta;
    box-shadow: 0 0 0 2px rgba(150, 89, 58, 0.25);
  }

  &__medal {
    display: flex;
    justify-content: center;
    align-items: center;
    min-height: 86px;
  }

  &__body {
    min-width: 0;
  }

  &__kind {
    font:
      800 9.5px/1.2 'Montserrat',
      sans-serif;
    letter-spacing: 0.18em;
    text-transform: uppercase;
    color: $terracotta;
  }

  &__name {
    margin: 3px 0 0;
    font:
      800 18px/1.15 'Montserrat',
      sans-serif;
    color: #2c2318;
  }

  &--gray &__name {
    color: #7a7266;
  }

  &__status {
    margin-top: 3px;
    font:
      600 13.5px/1.3 'Geologica',
      sans-serif;
    color: $ink;
  }

  &__desc {
    margin: 5px 0 0;
    font:
      400 12px/1.4 'Geologica',
      sans-serif;
    color: #5f584d;
  }

  &__bar {
    height: 6px;
    margin-top: 9px;
    border-radius: 3px;
    background: #ebe3d6;
    overflow: hidden;

    i {
      display: block;
      height: 100%;
      background: $terracotta;
      border-radius: 3px;
    }
  }

  &__missing {
    margin-top: 5px;
    font:
      500 12px/1.35 'Geologica',
      sans-serif;
    color: $ink;
  }

  &__note {
    margin-top: 3px;
    font:
      italic 400 11px/1.35 'Geologica',
      sans-serif;
    color: #7a7266;
  }

  &__share {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 11px;
  }

  &__done {
    font:
      500 11.5px 'Geologica',
      sans-serif;
    color: #7a7266;
    white-space: nowrap;
  }

  // La lista de podios va debajo de la moneda y del texto, a todo el ancho de la tarjeta.
  &__podiums {
    grid-column: 1 / -1;
    list-style: none;
    margin: 0;
    padding: 0;
    border-top: 1px solid $line;

    // Más de tres podios: se ven tres filas y un poco de la cuarta (para que se note que sigue) y el
    // resto se desliza por dentro de la tarjeta. Abajo, un degradé fijo hacia el color de la tarjeta.
    &--scroll {
      max-height: 206px;
      // Un poco de aire a los costados (compensado con margen) para que no se corte la sombra de la
      // ficha «+2».
      margin: 0 -8px;
      padding: 0 8px;
      overflow-y: auto;
      -webkit-overflow-scrolling: touch;

      &::after {
        content: '';
        position: sticky;
        bottom: 0;
        display: block;
        height: 22px;
        margin-top: -22px;
        background: linear-gradient(rgba(251, 248, 243, 0), #fbf8f3);
        pointer-events: none;
      }
    }

    // Al llegar al final, el degradé cae sobre este espacio y no sobre el último podio.
    &--scroll > li:last-child {
      margin-bottom: 16px;
    }
  }

  // Una fila: qué podio fue a la izquierda, «Compartir» a la derecha. Todas del mismo alto mínimo.
  &__podium {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    box-sizing: border-box;
    min-height: 58px;
    padding: 7px 0;
    border-top: 1px solid $line;

    &:first-child {
      border-top: 0;
    }
  }

  &__podium-text {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
  }

  &__podium-title {
    font:
      600 12.5px/1.3 'Geologica',
      sans-serif;
    color: $ink;
  }

  &__podium-when {
    font:
      400 11.5px/1.3 'Geologica',
      sans-serif;
    color: #5f584d;
  }

  &__podium-share {
    flex: none;
    display: flex;
    align-items: center;
    gap: 8px;

    // Ya compartido: «Ya sumaste el +2» va chico debajo del botón, alineado a la derecha.
    &--done {
      flex-direction: column;
      align-items: flex-end;
      gap: 3px;
    }
  }

  &__podium-share &__done {
    font-size: 10.5px;
  }

  // Pantallas angostas (hasta 360 px de ancho inclusive): la ficha «+2» baja debajo del botón, así
  // «1.º · Podio de la semana» entra en un renglón.
  @media (max-width: 369px) {
    &__podium-share {
      flex-direction: column;
      align-items: flex-end;
      gap: 3px;
    }

    // Las filas quedan más altas: la lista crece lo justo para seguir mostrando tres y un poco más.
    &__podiums--scroll {
      max-height: 262px;
    }
  }
}

.hz-btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 38px;
  padding: 0 16px;
  border: 0;
  border-radius: 19px;
  background: $terracotta;
  color: #fff;
  font:
    700 13.5px 'Montserrat',
    sans-serif;
  cursor: pointer;

  svg {
    width: 15px;
    height: 15px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2.2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  &--out {
    background: transparent;
    color: $terracotta;
    box-shadow: inset 0 0 0 1.5px #c9a98a;
  }

  // El de cada fila de podio: más bajo y angosto. El área tocable sigue llegando a 44 px de alto.
  &--sm {
    position: relative;
    gap: 6px;
    height: 32px;
    padding: 0 12px;
    font-size: 12.5px;

    svg {
      width: 13px;
      height: 13px;
    }

    &::after {
      content: '';
      position: absolute;
      inset: -6px 0;
    }
  }
}
</style>
