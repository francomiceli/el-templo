<template>
  <section
    class="cine"
    :class="modeClass"
    :style="{ '--camino-bars-open': `url(${CAMINO_BACKGROUNDS.apertura})` }"
    @click="emit('next')"
  >
    <div class="bg"></div>
    <div class="veil"></div>
    <div class="top">
      <button v-if="skipLabel !== null" type="button" class="skip" @click.stop="emit('skip')">
        {{ skipLabel }}
      </button>
    </div>
    <div class="lines">
      <div v-for="(group, gi) in groups" :key="gi" class="ph" :class="{ big: gi === BIG_GROUP }">
        <p v-for="(line, li) in group" :key="li" :class="timeClass(gi, li)">{{ line }}</p>
        <div v-if="gi === BIG_GROUP" class="rule"></div>
        <div v-if="gi === BIG_GROUP && screen.greeting.length > 0" class="greet">
          <p v-for="(line, li) in screen.greeting" :key="li" :class="`e${li + 1}`">{{ line }}</p>
        </div>
      </div>
    </div>
    <div v-if="screen.hint !== null" class="hint">{{ screen.hint }}</div>
  </section>
</template>

<script setup lang="ts">
// Apertura de película del sketch 063 (pantalla 1). Todo el texto llega por `screen` (camino-content.ts).
// 2026-12-16 (Franco, al verla en staging): sin las franjas negras de cine (la de abajo se leía como un bloque
// roto debajo de la pista para seguir), textos más grandes y una bienvenida bajo la frase final.
// Los tiempos son del CSS (sin JS, sin medir nada): un toque pasa a la siguiente, el saltear está desde el
// primer render.
import { computed } from 'vue'
import { CAMINO_BACKGROUNDS } from '../camino-content'
import type { CaminoScreen } from '../camino-content'

type AperturaScreen = Extract<CaminoScreen, { kind: 'apertura' }>

const props = defineProps<{
  screen: AperturaScreen
  /** `fa1` / `fa2` / `final`: cuadros quietos para las capturas; `null` = la animación completa. */
  still: 'fa1' | 'fa2' | 'final' | null
  skipLabel: string | null
}>()

const emit = defineEmits<{
  next: []
  skip: []
}>()

/** Las cuatro frases del sketch; la cuarta es la grande. */
const GROUPS = 4
const BIG_GROUP = 3
const LETTERS = ['a', 'b', 'c', 'd'] as const

const groups = computed(() => props.screen.phrases.slice(0, GROUPS))

const modeClass = computed(() => {
  if (props.still === 'final') return 'still'
  if (props.still === 'fa1' || props.still === 'fa2') return props.still
  return 'play'
})

/** `a1 a2 b1 b2 c1 c2 d1 d2`: grupo y línea dentro del grupo. */
function timeClass(group: number, line: number): string {
  const letter = LETTERS[group]
  return letter === undefined ? '' : `${letter}${line + 1}`
}
</script>

<style lang="scss" scoped>
.cine {
  position: absolute;
  inset: 0;
  overflow: hidden;
  font-family: 'Geologica', sans-serif;
}

.bg {
  position: absolute;
  inset: 0;
  background: var(--camino-bars-open) center / cover no-repeat;
  filter: grayscale(0.35) brightness(0.55);
  transform: scale(1.12);
  animation: kenburns 15s ease-out forwards;
}

.veil {
  position: absolute;
  inset: 0;
  background: radial-gradient(
    ellipse at 50% 55%,
    rgba(20, 18, 16, 0.55) 0%,
    rgba(10, 9, 8, 0.92) 70%,
    #070605 100%
  );
}

.lines {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  z-index: 3;
}

.ph {
  grid-area: 1 / 1;
  text-align: center;
  padding: 0 24px;
  color: var(--cream, #f0e6d6);
}

.ph p {
  margin: 0;
  opacity: 0;
  font:
    400 clamp(22px, 7vw, 27px) / 1.4 'Geologica',
    sans-serif;
  letter-spacing: 0.02em;
  color: rgba(240, 230, 214, 0.96);
  text-wrap: balance;
}

.ph p + p {
  margin-top: 4px;
}

.ph.big p {
  font:
    800 clamp(28px, 9.8vw, 38px) / 1.12 'Montserrat',
    sans-serif;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: #f2ede5;
  text-shadow: 0 2px 12px rgba(0, 0, 0, 0.6);
}

.ph.big .rule {
  width: 48px;
  height: 1px;
  margin: 22px auto 0;
  background: rgba(150, 89, 58, 0.9);
  opacity: 0;
}

// Bienvenida bajo la frase final: texto corrido, sin mayúsculas.
.ph.big .greet {
  margin: 22px auto 0;
  max-width: 310px;
}

.ph.big .greet p {
  font:
    400 17px/1.45 'Geologica',
    sans-serif;
  letter-spacing: 0.01em;
  text-transform: none;
  color: rgba(240, 230, 214, 0.9);
  text-shadow: none;
}

.ph.big .greet p + p {
  margin-top: 6px;
}

// Botón de saltear: visible desde el primer render, siempre encima de todo y con zona de toque amplia.
.top {
  position: absolute;
  left: 0;
  right: 0;
  top: var(--camino-safe-top, env(safe-area-inset-top, 0px));
  height: 52px;
  z-index: 6;
  display: flex;
  align-items: center;
  justify-content: center;
}

.skip {
  position: absolute;
  right: 14px;
  top: 13px;
  padding: 4px 8px;
  border: 0;
  background: none;
  cursor: pointer;
  font:
    500 14px 'Geologica',
    sans-serif;
  color: rgba(240, 230, 214, 0.75);
}

.skip::after {
  content: '';
  position: absolute;
  inset: -10px;
}

.hint {
  position: absolute;
  left: 0;
  right: 0;
  bottom: calc(22px + var(--camino-safe-bottom, env(safe-area-inset-bottom, 0px)));
  text-align: center;
  font:
    500 11px 'Geologica',
    sans-serif;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  color: rgba(240, 230, 214, 0.5);
  z-index: 5;
  opacity: 0;
}

// Tiempos: cada frase entra en dos tiempos, con 1 s entre la primera y la segunda línea.
.play .a1 {
  animation:
    lineIn 0.7s 0.4s ease both,
    lineOut 0.6s 3.4s ease forwards;
}

.play .a2 {
  animation:
    lineIn 0.7s 1.1s ease both,
    lineOut 0.6s 3.4s ease forwards;
}

.play .b1 {
  animation:
    lineIn 0.7s 4.2s ease both,
    lineOut 0.6s 7.2s ease forwards;
}

.play .b2 {
  animation:
    lineIn 0.7s 4.9s ease both,
    lineOut 0.6s 7.2s ease forwards;
}

.play .c1 {
  animation:
    lineIn 0.7s 8s ease both,
    lineOut 0.6s 11s ease forwards;
}

.play .c2 {
  animation:
    lineIn 0.7s 8.7s ease both,
    lineOut 0.6s 11s ease forwards;
}

.play .d1 {
  animation: bigIn 1.3s 11.8s ease both;
}

.play .d2 {
  animation: bigIn 1.3s 12.5s ease both;
}

.play .rule {
  animation: bigIn 0.8s 13.7s ease both;
}

.play .e1 {
  animation: lineIn 0.7s 14.3s ease both;
}

.play .e2 {
  animation: lineIn 0.7s 15s ease both;
}

.play .hint {
  animation: bigIn 0.8s 16s ease both;
}

// Cuadros quietos (capturas): ?f=final, ?f=fa1, ?f=fa2.
.still .d1,
.still .d2,
.still .rule,
.still .e1,
.still .e2,
.still .hint {
  opacity: 1;
}

.still .bg {
  animation: none;
  transform: scale(1);
}

.fa1 .a1,
.fa2 .a1,
.fa2 .a2 {
  opacity: 1;
}

.fa1 .bg,
.fa2 .bg {
  animation: none;
  transform: scale(1.1);
}

@keyframes lineIn {
  from {
    opacity: 0;
    transform: translateY(8px);
    filter: blur(3px);
  }
  to {
    opacity: 1;
    transform: none;
    filter: blur(0);
  }
}

@keyframes lineOut {
  to {
    opacity: 0;
    filter: blur(2px);
  }
}

@keyframes bigIn {
  from {
    opacity: 0;
    letter-spacing: 0.22em;
  }
  to {
    opacity: 1;
  }
}

@keyframes kenburns {
  from {
    transform: scale(1.12);
  }
  to {
    transform: scale(1);
  }
}
</style>
