<template>
  <button
    type="button"
    class="oraculo-plan"
    :class="{ 'oraculo-plan--sin-plan': model.tone === 'sin-plan' }"
    :aria-busy="model.busy ? 'true' : undefined"
    @click="emit('open')"
  >
    <span class="oraculo-plan__in">
      <span class="oraculo-plan__kicker">
        {{ model.label }}
        <NoveltyDot v-if="model.dot" />
      </span>
      <span v-if="model.title !== null" class="oraculo-plan__ttl">{{ model.title }}</span>
      <span v-else class="oraculo-plan__skel oraculo-plan__skel--ttl" aria-hidden="true" />
      <span v-if="model.situation !== null" class="oraculo-plan__sit">{{ model.situation }}</span>
      <span v-else class="oraculo-plan__skel oraculo-plan__skel--sit" aria-hidden="true" />
      <span v-if="model.busy" class="oraculo-plan__sr">{{ PLAN_CARD_COPY.loading }}</span>
      <span v-if="model.dialSrText" class="oraculo-plan__sr">{{ model.dialSrText }}</span>
      <span class="oraculo-plan__grow" />
      <span class="oraculo-plan__cta">{{ model.cta }}</span>
    </span>

    <span class="oraculo-plan__dial" aria-hidden="true">
      <template v-if="iconName === null">
        <svg class="oraculo-plan__svg" viewBox="0 0 104 104" focusable="false">
          <circle class="oraculo-plan__track" cx="52" cy="52" :r="RADIUS" />
          <circle
            v-if="arcDash !== null"
            class="oraculo-plan__arc"
            cx="52"
            cy="52"
            :r="RADIUS"
            :stroke-dasharray="arcDash"
          />
        </svg>
        <span v-if="ring !== null" class="oraculo-plan__num">
          <span class="oraculo-plan__val">{{ ring.value }}</span>
          <span v-if="ring.unit !== null" class="oraculo-plan__unit">{{ ring.unit }}</span>
        </span>
      </template>
      <q-icon v-else class="oraculo-plan__icon" :name="iconName" size="40px" />
    </span>
  </button>
</template>

<script setup lang="ts">
/**
 * Fase 220 (D-09, D-20): tarjeta de planes de Oráculo, variante B "La puerta" del sketch 042 con los
 * ajustes de contraste del UI-SPEC.
 *
 * ELECCIÓN PROVISORIA de Claude (Franco todavía no eligió): pasar a la A ("La fila") o a la C ("La
 * tablilla") es reescribir SOLO este archivo. El modelo, sus tests, la página, los textos y el punto
 * no se tocan.
 *
 * Solo dibuja (DP-16): recibe el modelo ya armado y emite `open`. No pide datos, no navega, no arma
 * textos ni fechas y no conoce la regla de "por vencer". Nunca marca "visto" (D-13): eso lo hace la
 * pantalla de Planes al abrirse.
 */
import { computed } from 'vue'
import NoveltyDot from 'src/components/NoveltyDot.vue'
import { PLAN_CARD_COPY } from 'src/constants/oraculo-copy'
import type { PlanCardModel } from '../utils/plan-card'

const props = defineProps<{ model: PlanCardModel }>()
const emit = defineEmits<{ open: [] }>()

// Círculo del reloj: radio 44 en un cuadro de 104. Circunferencia = 2 * pi * 44 = 276.46.
const RADIUS = 44
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

/** El aro con número, o null si el reloj es otra cosa. */
const ring = computed(() => (props.model.dial.kind === 'ring' ? props.model.dial : null))

/** Nombre del ícono del reloj, o null si el reloj es un aro. */
const iconName = computed(() => (props.model.dial.kind === 'icon' ? props.model.dial.icon : null))

/** Largo del arco seguido de la circunferencia entera. Sin progreso no hay arco (las puntas redondas dejarían un punto). */
const arcDash = computed(() => {
  const dial = ring.value
  if (dial === null || dial.progress <= 0) return null
  const arc = (CIRCUMFERENCE * Math.min(dial.progress, 100)) / 100
  return `${arc.toFixed(2)} ${CIRCUMFERENCE.toFixed(2)}`
})
</script>

<style lang="scss" scoped>
@import 'src/css/brand';
@import 'src/css/premium-card';

// Los dos colores de la variante "sin plan activo" no tienen token: se declaran acá.
$plan-sin-a: #5a3a2a;
$plan-sin-b: #33241a;
$plan-sin-sit: #f1c1b2;

.oraculo-plan {
  position: relative;
  display: block;
  flex: none;
  width: 100%;
  min-height: 176px;
  padding: 0;
  overflow: hidden;
  border: 0;
  border-radius: 20px;
  background: linear-gradient(135deg, $brand-terracotta 0%, $pd-btn-b 100%);
  color: #fff;
  text-align: left;
  box-shadow: 0 10px 26px rgba($pd-btn-b, 0.34);
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;

  &:focus-visible {
    outline: 2px solid $pd-terra-ink;
    outline-offset: 2px;
  }

  // Brillo de la esquina: se apaga al 33 % del ancho desde la derecha, no pasa detrás del texto.
  &::before {
    content: '';
    position: absolute;
    inset: 0;
    background: radial-gradient(60% 90% at 100% 0%, rgba(255, 231, 200, 0.22) 0%, transparent 55%);
    pointer-events: none;
  }
}

.oraculo-plan--sin-plan {
  background: linear-gradient(135deg, $plan-sin-a 0%, $plan-sin-b 100%);
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.28);

  .oraculo-plan__sit {
    color: $plan-sin-sit;
  }
}

.oraculo-plan__in {
  position: relative;
  z-index: 2;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  min-height: 176px;
  max-width: 66%;
  padding: 16px 18px;
}

.oraculo-plan__kicker {
  @include pd-role-label;
  display: block;
  font-size: 12px;
  line-height: 1.2;
  letter-spacing: 0.1em;
  color: $brand-cream;
}

.oraculo-plan__ttl {
  display: -webkit-box;
  margin-top: 4px;
  overflow: hidden;
  overflow-wrap: anywhere;
  font-family: 'Montserrat', sans-serif;
  font-weight: 700;
  font-size: 22px;
  line-height: 1.2;
  letter-spacing: -0.01em;
  color: #fff;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.oraculo-plan__sit {
  display: -webkit-box;
  margin-top: 4px;
  overflow: hidden;
  font-family: 'Geologica', sans-serif;
  font-weight: 400;
  font-size: 14px;
  line-height: 1.4;
  color: $brand-cream;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

// Barras del estado "cargando": quietas, del alto de la línea que reemplazan.
.oraculo-plan__skel {
  display: block;
  margin-top: 4px;
  border-radius: 4px;
  background: rgba($brand-cream, 0.22);
}

.oraculo-plan__skel--ttl {
  width: 62%;
  height: 22px;
}

.oraculo-plan__skel--sit {
  width: 44%;
  height: 14px;
}

.oraculo-plan__grow {
  flex: 1;
  min-height: 8px;
}

// Botón falso: toda la tarjeta es el botón. No usa el mixin del botón terracota (sin destello),
// solo toma su tipografía.
.oraculo-plan__cta {
  display: inline-flex;
  align-items: center;
  align-self: flex-start;
  min-height: 40px;
  padding: 0 20px;
  border-radius: 10px;
  background: $brand-cream;
  color: $pd-btn-b;
  font-family: 'Geologica', sans-serif;
  font-weight: 600;
  font-size: 15px;
  line-height: 1.2;
  letter-spacing: 0.3px;
  box-shadow: 0 3px 10px rgba(60, 28, 12, 0.28);
}

.oraculo-plan__dial {
  position: absolute;
  top: 50%;
  right: 16px;
  z-index: 2;
  width: 104px;
  height: 104px;
  transform: translateY(-50%);
}

.oraculo-plan__svg {
  display: block;
  width: 100%;
  height: 100%;
  transform: rotate(-90deg);
}

.oraculo-plan__track {
  fill: none;
  stroke: rgba($brand-cream, 0.22);
  stroke-width: 7;
}

.oraculo-plan__arc {
  fill: none;
  stroke: $brand-cream;
  stroke-width: 7;
  stroke-linecap: round;
}

.oraculo-plan__num {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.oraculo-plan__val {
  font-family: 'Montserrat', sans-serif;
  font-weight: 700;
  font-size: 28px;
  line-height: 1;
  color: #fff;
}

.oraculo-plan__unit {
  margin-top: 4px;
  font-family: 'Geologica', sans-serif;
  font-weight: 600;
  font-size: 12px;
  line-height: 1.2;
  color: $brand-cream;
  white-space: nowrap;
}

// Reloj de ícono: centrado en el mismo cuadro de 104, sin aro.
.oraculo-plan__icon {
  position: absolute;
  top: 50%;
  left: 50%;
  color: $brand-cream;
  transform: translate(-50%, -50%);
}

.oraculo-plan__sr {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
</style>
