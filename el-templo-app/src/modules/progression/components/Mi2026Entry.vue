<template>
  <!-- Entrada «Tu 2026» de Mi Templo (sketch 060, la elegida): terracota oscura con el templo de Sunión
       en dos tintas, «Tu 2026» en blanco lleno, «en El Templo» debajo, las mini tarjetas del resumen en
       abanico a la derecha (doradas las ya compartidas) y, abajo a la izquierda, solo la ficha de Aura.
       Sin piso: una sola mini tarjeta y la frase de bienvenida (nunca se nombra el mínimo de sesiones).
       Solo pinta el modelo: lo arma `buildYearEntryModel` y lo carga `useYearEntryStore`; Mi Templo
       decide cuándo va el esqueleto y cuándo esta tarjeta. -->
  <button
    class="m26-entry"
    :class="{ 'm26-entry--welcome': model.kind === 'welcome' }"
    type="button"
    data-testid="mi-2026-entry"
    :aria-label="YEAR_SCREEN_COPY.entry.label"
    @click="openYear"
  >
    <span class="m26-entry__temple" aria-hidden="true" />
    <span class="m26-entry__shade" aria-hidden="true" />
    <span class="m26-entry__fan" aria-hidden="true">
      <span
        v-for="mini in model.minis"
        :key="mini.ref"
        class="m26-entry__mini"
        :class="{ 'm26-entry__mini--shared': mini.shared, 'm26-entry__mini--small': mini.small }"
        :style="{ transform: `rotate(${mini.angle}deg)` }"
      >
        <span class="m26-entry__value">{{ mini.value }}</span>
      </span>
    </span>
    <span class="m26-entry__in">
      <span class="m26-entry__title">{{ YEAR_SCREEN_COPY.entry.title }}</span>
      <span class="m26-entry__sub">{{ YEAR_SCREEN_COPY.entry.sub }}</span>
      <span class="m26-entry__foot">
        <span v-if="model.kind === 'presentation'" class="m26-entry__aura" data-testid="mi-2026-aura">
          {{ model.aura }}
        </span>
        <span v-else class="m26-entry__notice">{{ model.notice }}</span>
      </span>
    </span>
  </button>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'
import { YEAR_SCREEN_COPY } from 'src/modules/share/year-copy'
import type { YearEntryModel } from 'src/modules/share/year-entry'

defineProps<{ model: YearEntryModel }>()

const router = useRouter()

function openYear(): void {
  void router.push({ name: 'mi-2026' })
}
</script>

<style scoped lang="scss">
// Paleta cálida del sketch 060 (terracota, crema, tinta y el dorado del Aura).
$terracotta: #8f5234;
$terracotta-shade: #7e4529;
$white: #fffaf2;
$peach: #f6dfc6;
$cream: #f2ede5;
$ink: #3d3732;
$gold: #d4b46a;
$gold-fill: #f3e2ae;
$gold-ink: #6a5217;

.m26-entry {
  // El alto es fijo y es el mismo que reserva el esqueleto (`YEAR_ENTRY_HEIGHT_PX`).
  display: block;
  position: relative;
  flex: none;
  width: 100%;
  height: 156px;
  padding: 0;
  border: 0;
  border-radius: 18px;
  overflow: hidden;
  background: $terracotta;
  color: $white;
  box-shadow: 0 8px 20px rgba(44, 35, 24, 0.2);
  cursor: pointer;
  text-align: left;
  font-family: 'Geologica', sans-serif;

  &__temple {
    position: absolute;
    inset: 0;
    background: url('/agora-olimpo.webp') 0% 58% / 150% auto no-repeat;
    filter: grayscale(1) contrast(1.25) brightness(1.05);
    mix-blend-mode: multiply;
    opacity: 0.5;
  }

  &__shade {
    position: absolute;
    inset: 0;
    background: linear-gradient(
      90deg,
      rgba($terracotta-shade, 0.92) 0%,
      rgba($terracotta-shade, 0.55) 52%,
      rgba($terracotta-shade, 0.1) 100%
    );
  }

  // El abanico gira alrededor de un punto que queda debajo de la tarjeta.
  &__fan {
    position: absolute;
    right: 90px;
    bottom: -18px;
    width: 0;
    height: 0;
  }

  &__mini {
    position: absolute;
    left: -30px;
    bottom: 0;
    width: 60px;
    height: 100px;
    border-radius: 7px;
    overflow: hidden;
    background: $cream;
    box-shadow: -2px 3px 8px rgba(0, 0, 0, 0.4);
    transform-origin: 50% 150%;

    // El relieve de las anillas y la franja oscura del código, como en las tarjetas de verdad.
    &::before {
      content: '';
      position: absolute;
      inset: 36% 0 24% 0;
      background: url('/bars-open.webp') 30% 20% / 190px auto;
      opacity: 0.6;
    }

    &::after {
      content: '';
      position: absolute;
      inset: 78% 0 0 0;
      background: $ink;
    }

    &--shared {
      background: $gold-fill;
      box-shadow:
        -2px 3px 8px rgba(0, 0, 0, 0.4),
        inset 0 0 0 2px $gold;
    }
  }

  &__value {
    position: absolute;
    left: 5px;
    top: 6px;
    font-family: 'Montserrat', sans-serif;
    font-size: 16px;
    font-weight: 900;
    line-height: 1.2;
    letter-spacing: -0.04em;
    color: $ink;
    white-space: nowrap;
  }

  &__mini--small &__value {
    top: 8px;
    font-size: 11px;
    letter-spacing: -0.02em;
  }

  &__mini--shared &__value {
    color: $gold-ink;
  }

  &__in {
    position: relative;
    display: flex;
    flex-direction: column;
    height: 100%;
    padding: 16px;
  }

  &__title {
    font-family: 'Montserrat', sans-serif;
    font-size: 48px;
    font-weight: 900;
    line-height: 0.9;
    letter-spacing: -0.05em;
  }

  &__sub {
    margin-top: 5px;
    font-family: 'Montserrat', sans-serif;
    font-size: 17px;
    font-weight: 800;
    line-height: 1.2;
    letter-spacing: -0.01em;
  }

  &__foot {
    display: flex;
    align-items: center;
    margin-top: auto;
  }

  &__aura {
    padding: 3px 8px;
    border-radius: 999px;
    background: linear-gradient(#fffdf8, #f6efdc);
    box-shadow: 0 0 0 1.5px $gold;
    color: $gold-ink;
    font-family: 'Montserrat', sans-serif;
    font-size: 11.5px;
    font-weight: 800;
    line-height: 1.5;
    white-space: nowrap;
  }

  &__notice {
    // Deja libre el lugar de la mini tarjeta: en pantallas angostas la frase baja a dos renglones
    // en vez de escribirse encima.
    max-width: calc(100% - 124px);
    text-wrap: balance;
    font-size: 12.5px;
    font-weight: 600;
    line-height: 1.35;
    color: $peach;
  }
}
</style>
