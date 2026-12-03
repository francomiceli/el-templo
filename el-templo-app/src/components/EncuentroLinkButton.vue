<!-- 2026-12-03: botón del enlace externo de un encuentro (por ejemplo "Comprar entradas"). Lo ve solo quien
     ya está anotado y ocupa el lugar del botón de anotarse, igual en la tarjeta (Mi Templo y Ágora) y en la
     barra de la página. Dos aspectos, que elige el admin al cargar el enlace: claro (borde terracota) o
     destacado (oscuro, como la card de hoy de Mi Templo). Presentacional: abre el enlace en el navegador y
     no deja pasar el toque (en la tarjeta, abajo está el enlace a la página). -->
<template>
  <button
    type="button"
    class="enc-linkbtn"
    :class="[
      premium ? 'enc-linkbtn--premium' : 'enc-linkbtn--light',
      { 'enc-linkbtn--wide': wide },
    ]"
    @click.stop="openExternal(url)"
  >
    <span class="enc-linkbtn__lbl">{{ label }}</span>
    <q-icon name="open_in_new" aria-hidden="true" />
  </button>
</template>

<script setup lang="ts">
import { openExternal } from 'src/utils/open-external'

withDefaults(
  defineProps<{
    /** Lo que dice el botón ("Comprar entradas"). */
    label: string
    /** A dónde lleva: ya validado como https (`linkButton`). */
    url: string
    /** Destacado: oscuro con el borde degradé. Si no, claro. */
    premium: boolean
    /** Barra de la página: ancho completo y 48 px de alto. */
    wide?: boolean
  }>(),
  { wide: false },
)
</script>

<style scoped lang="scss">
@import 'src/css/quasar.variables.scss';
@import 'src/css/brand';
@import 'src/css/premium-card';

.enc-linkbtn {
  @include pd-cta(44px);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  // En la tarjeta mide lo que su texto; si no entra en el lugar que le toca, el texto se corta con puntos
  // suspensivos (el ícono no se achica).
  width: auto;
  min-width: 0;
  max-width: 100%;
  margin: 0;
  padding: 0 14px;
  // En la tarjeta va un punto más chico que "Voy" (como la pastilla "Sumaste"): deja lugar a las caras.
  font-size: 14px;
  line-height: 1.2;
  -webkit-tap-highlight-color: transparent;
  -webkit-appearance: none;
  appearance: none;

  &:focus-visible {
    outline: 2px solid $pd-terra-ink;
    outline-offset: 3px;
  }

  &__lbl {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .q-icon {
    flex: none;
    font-size: 16px;
  }

  // Claro: el botón secundario de las pantallas claras.
  &--light {
    @include pd-cta-secondary-light;
  }

  // Destacado: oscuro, como la card de hoy de arriba de Mi Templo (superficie #2c2318 con el borde degradé).
  &--premium {
    @include pd-cta-dark;

    .q-icon {
      color: $pd-cream-2;
    }
  }

  &--wide {
    display: flex;
    gap: 8px;
    width: 100%;
    min-height: 48px;
    padding: 0 20px;
    font-size: 15px;

    .q-icon {
      font-size: 18px;
    }
  }

  @media (prefers-reduced-motion: no-preference) {
    transition: transform 100ms ease-out;

    &:active {
      transform: scale(0.97);
    }
  }
}

@include pd-sheen-keyframes;
</style>
