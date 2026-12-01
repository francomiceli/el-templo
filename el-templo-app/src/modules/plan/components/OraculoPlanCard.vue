<template>
  <!-- Toda la tarjeta lleva a Planes (D-10). El botón es la forma de llegar con teclado o lector de pantalla. -->
  <div class="oraculo-plan" @click="emit('open')">
    <TuPlanCard
      v-if="model.state === 'ready'"
      :model="model.timeline"
      tone="terracota"
      :show-cta="false"
    >
      <template #kicker-extra>
        <NoveltyDot v-if="model.hasNotice" />
      </template>
      <template #actions>
        <button type="button" class="oraculo-plan__btn" @click.stop="emit('open')">
          {{ PLAN_CARD_COPY.ctaView }}
        </button>
      </template>
    </TuPlanCard>

    <TuPlanCardSkeleton v-else-if="model.state === 'loading'" tone="terracota" />

    <section v-else class="oraculo-plan__error" :aria-label="PLAN_CARD_COPY.label">
      <div class="oraculo-plan__error-card">
        <span class="oraculo-plan__error-line" aria-hidden="true" />
        <div class="oraculo-plan__error-top">
          <p class="oraculo-plan__error-kicker">
            {{ PLAN_CARD_COPY.label }}<NoveltyDot v-if="model.hasNotice" />
          </p>
          <div class="oraculo-plan__error-ttl">{{ PLAN_CARD_COPY.errorTitle }}</div>
          <div class="oraculo-plan__error-txt">{{ PLAN_CARD_COPY.errorHint }}</div>
        </div>
        <button type="button" class="oraculo-plan__btn" @click.stop="emit('open')">
          {{ PLAN_CARD_COPY.ctaView }}
        </button>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
/**
 * Fase 220 (D-21): la tarjeta de planes de Oráculo ES la tarjeta premium "Tu plan" de Planes, en
 * terracota y con el botón "Ver planes". Sin título y sin reloj de días.
 *
 * Solo dibuja: recibe el modelo ya armado y emite `open`. No pide datos, no navega, no arma textos ni
 * fechas y no conoce la regla de "por vencer": la tarjeta lista dice exactamente lo mismo que Planes porque
 * es el mismo componente con el mismo modelo. Nunca marca "visto" (D-13): eso lo hace la pantalla de
 * Planes al abrirse.
 */
import NoveltyDot from 'src/components/NoveltyDot.vue'
import { PLAN_CARD_COPY } from 'src/constants/oraculo-copy'
import type { OraculoPlanCardModel } from '../utils/plan-card'
import TuPlanCard from './TuPlanCard.vue'
import TuPlanCardSkeleton from './TuPlanCardSkeleton.vue'

defineProps<{ model: OraculoPlanCardModel }>()
const emit = defineEmits<{ open: [] }>()
</script>

<style lang="scss" scoped>
@import 'src/css/premium-card';

.oraculo-plan {
  flex: none;
  width: 100%;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

// Botón "Ver planes": claro sobre la terracota, sin destello. Va dentro de la tarjeta (hueco `actions`
// de Tu plan o la tarjeta de error), sobre la línea luminosa. Mide lo mismo que "Ver la guía" y
// "Explorar" de las otras dos tarjetas (46 de alto, ancho según el texto, a la izquierda): Franco pidió
// que no ocupe todo el ancho.
.oraculo-plan__btn {
  position: relative;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  align-self: flex-start;
  width: auto;
  flex: none;
  box-sizing: border-box;
  min-height: 46px;
  margin: 4px 18px 12px;
  padding: 0 20px;
  border: 0;
  border-radius: 10px;
  background: $pd-terra-btn-bg;
  color: $pd-btn-b;
  font-family: 'Geologica', sans-serif;
  font-weight: 600;
  font-size: 15px;
  letter-spacing: 0.3px;
  cursor: pointer;
  box-shadow: 0 4px 14px rgba(60, 28, 12, 0.3);

  // Cabe en el margen de 4 px (arriba) y 12 px (abajo): la tarjeta recorta lo que sale de ella.
  &:focus-visible {
    outline: 2px solid $pd-terra-text-strong;
    outline-offset: 2px;
  }
}

// ── Error al cargar: el mismo marco, superficie y línea terracota de Tu plan (mixins compartidos) ──
.oraculo-plan__error {
  @include pd-frame;
  @include pd-frame-terracota;
  box-shadow: 0 10px 24px rgba(44, 35, 24, 0.2);
}

.oraculo-plan__error-card {
  @include pd-card;
  @include pd-card-terracota;
  display: flex;
  flex-direction: column;
}

.oraculo-plan__error-line {
  @include pd-line;
  @include pd-line-terracota;
}

.oraculo-plan__error-top {
  position: relative;
  z-index: 2;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 18px 18px 6px;
}

.oraculo-plan__error-kicker {
  @include pd-kicker-light;
  color: $pd-terra-text;
}

.oraculo-plan__error-ttl {
  font-family: 'Montserrat', sans-serif;
  font-weight: 700;
  font-size: 22px;
  line-height: 1.25;
  color: $pd-terra-text-strong;
  overflow-wrap: anywhere;
}

.oraculo-plan__error-txt {
  font-size: 14px;
  line-height: 1.4;
  color: $pd-terra-text;
}
</style>
