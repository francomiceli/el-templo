<template>
  <span
    class="aura-pickup"
    :class="{ 'aura-pickup--float': !got && !reduced }"
    role="img"
    :aria-label="got ? 'Aura sumada' : `Suma ${amount} de Aura`"
  >
    <template v-if="got">
      <span aria-hidden="true">✓ {{ SHARE_COPY.pickupGot }}</span>
    </template>
    <template v-else>
      <span class="aura-pickup__spark" aria-hidden="true">✦</span>
      <span aria-hidden="true">+{{ amount }}</span>
    </template>
  </span>
</template>

<script setup lang="ts">
import { SHARE_COPY } from '../share-copy'
import { prefersReducedMotion } from 'src/utils/reduced-motion'

// Fase 223 (plan 12): la ficha de Aura que se posa sobre el botón "Compartir". Mismo material que
// la ficha de `EncuentroCta` (marfil con filete dorado): el dorado es solo para el Aura. Sin lógica
// de red: quien la usa decide `amount` y `got`.
defineProps<{ amount: number; got: boolean }>()

const reduced = prefersReducedMotion()
</script>

<style scoped lang="scss">
@import 'src/css/quasar.variables.scss';
@import 'src/css/brand';
@import 'src/css/premium-card';

$fillet: #d9bf74; // filete dorado de la ficha (el del contador de Aura)

.aura-pickup {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  height: 26px;
  padding: 0 10px;
  border-radius: 13px;
  background: linear-gradient(180deg, $pd-aura-ivory-a, $pd-gold-tint);
  box-shadow:
    inset 0 0 0 1.5px $fillet,
    0 3px 8px rgba(0, 0, 0, 0.4);
  font-family: 'Montserrat', sans-serif;
  font-weight: 800;
  font-size: 12px;
  line-height: 1;
  color: $pd-aura-deep;
  white-space: nowrap;
  pointer-events: none;

  &--float {
    animation: aura-pickup-float 2.4s ease-in-out infinite;
  }

  &__spark {
    font-size: 0.85em;
    color: $pd-aura-spark;
  }
}

@keyframes aura-pickup-float {
  0%,
  100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-3px);
  }
}
</style>
