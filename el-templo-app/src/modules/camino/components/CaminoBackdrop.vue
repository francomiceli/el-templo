<template>
  <div
    class="camino-backdrop"
    :style="{ '--camino-bar-train': `url(${CAMINO_BACKGROUNDS.pantalla})` }"
  >
    <div class="ob-bg"></div>
    <div class="ob-wash"></div>
  </div>
</template>

<script setup lang="ts">
// Fondo de las pantallas del camino (sketch 063: .ob-bg + .ob-wash). Mismos valores que
// OnboardingBackground.vue, SIN logo, polvo ni brasas (el sketch no los tiene).
import { CAMINO_BACKGROUNDS } from '../camino-content'
</script>

<style lang="scss" scoped>
.camino-backdrop {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.ob-bg {
  position: absolute;
  inset: 0;
  background: var(--charcoal, #2e2a26);
}

.ob-bg::before {
  content: '';
  position: absolute;
  inset: 0;
  background: var(--camino-bar-train) center / cover no-repeat;
  filter: saturate(0.2) sepia(0.6) contrast(1.1);
  opacity: 0.45;
}

.ob-bg::after {
  content: '';
  position: absolute;
  inset: 0;
  background:
    radial-gradient(
      ellipse at 50% 40%,
      rgba(192, 122, 86, 0.12) 0%,
      rgba(212, 168, 67, 0.06) 25%,
      transparent 75%
    ),
    radial-gradient(
      ellipse at 50% 45%,
      transparent 20%,
      rgba(0, 0, 0, 0.25) 50%,
      rgba(0, 0, 0, 0.55) 75%,
      rgba(0, 0, 0, 0.8) 100%
    );
}

.ob-wash {
  position: absolute;
  inset: 0;
  background: radial-gradient(
    ellipse at 50% 45%,
    rgba(46, 42, 38, 0.38) 0%,
    rgba(0, 0, 0, 0.52) 60%,
    rgba(0, 0, 0, 0.68) 100%
  );
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
}
</style>
