<!-- Fase 227 (plan 16; D-09, D-10, D-11; UI-SPEC B): la tarjeta «Tu resumen» de Ágora. Presentacional: la pestaña
     elegida, lo que dibuja (`view`) y el relieve llegan por props, y todo lo que pasa sale por eventos (`select`,
     `share`). No pide nada, no mira rutas ni guarda estado. Los tamaños son solo CSS: no se mide el layout. -->
<template>
  <div ref="rootRef" class="apc">
    <div class="apc__body">
      <div class="apc__strip">
        <div class="apc__relief" :style="reliefStyle" aria-hidden="true"></div>
        <div class="apc__veil" aria-hidden="true"></div>
        <span class="apc__label">{{ view.label }}</span>
        <div
          v-if="tabs.length === 2"
          class="apc__tabs"
          role="radiogroup"
          :aria-label="AGORA_COPY.periodTabsAria"
        >
          <button
            v-for="kind in tabs"
            :id="`apc-tab-${kind}`"
            :key="kind"
            type="button"
            role="radio"
            class="apc__tab"
            :class="{ 'apc__tab--on': kind === selected }"
            :aria-checked="kind === selected"
            :tabindex="kind === selected ? 0 : -1"
            @click="emit('select', kind)"
            @keydown="onKeydown($event, kind)"
          >
            {{ TAB_LABELS[kind] }}
          </button>
        </div>
      </div>

      <div class="apc__content">
        <div class="apc__hero">
          <span class="apc__value">{{ view.value }}</span>
          <span class="apc__unit">{{ view.unit }}</span>
        </div>
        <p class="apc__range">{{ view.range }}</p>
        <template v-if="view.exercises !== ''">
          <hr class="apc__rule" />
          <p class="apc__exercises">
            <template v-for="(item, i) in exerciseItems" :key="item">
              <template v-if="i > 0">{{ '\u00a0· ' }}</template
              ><span class="apc__ex">{{ item }}</span>
            </template>
          </p>
        </template>

        <div class="apc__cta-wrap">
          <button
            type="button"
            class="apc__cta"
            :class="{ 'apc__cta--shared': view.shared }"
            data-testid="agora-period-share"
            @click="emit('share')"
          >
            <q-icon name="ios_share" size="20px" aria-hidden="true" />
            {{ AGORA_COPY.periodShare }}
          </button>
          <AuraPickup
            v-if="view.aura !== null && !view.shared"
            class="apc__pickup"
            :amount="view.aura"
            :got="false"
          />
        </div>
        <p v-if="view.shared && view.sharedNote" class="apc__note">{{ view.sharedNote }}</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { AGORA_COPY } from 'src/constants/agora-copy'
import AuraPickup from 'src/modules/share/components/AuraPickup.vue'
import { PIECE_RELIEFS } from 'src/modules/share/piece-card-layout'
import type { PieceRelief } from 'src/modules/share/piece-card-layout'
import type { PeriodKind } from 'src/modules/share/period-notice'
import { splitExerciseLine } from '../utils/agora-period-card'
import type { PeriodCardView } from '../utils/agora-period-card'

// El relieve de la pieza, en chico: el mismo encuadre que `PIECE_RELIEFS` (medido sobre el lienzo de 1080 de ancho) y
// el tratamiento de la cabecera del resumen del año. Es un fondo CSS: no se compone ninguna imagen.
const PIECE_CANVAS_WIDTH = 1080

const TAB_LABELS: Record<PeriodKind, string> = { week: 'SEMANA', month: 'MES' }

const props = defineProps<{
  tabs: PeriodKind[]
  selected: PeriodKind
  view: PeriodCardView
  relief: PieceRelief
}>()

const emit = defineEmits<{
  select: [kind: PeriodKind]
  share: []
}>()

const rootRef = ref<HTMLElement | null>(null)

const exerciseItems = computed(() => splitExerciseLine(props.view.exercises))

const reliefStyle = computed(() => {
  const relief = PIECE_RELIEFS[props.relief]
  return {
    backgroundImage: `url('${relief.src}')`,
    backgroundSize: `${(relief.width / PIECE_CANVAS_WIDTH) * 100}% auto`,
    backgroundPosition: `${relief.posX * 100}% ${relief.posY * 100}%`,
  }
})

function onKeydown(event: KeyboardEvent, current: PeriodKind): void {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
  const index = props.tabs.indexOf(current)
  if (index < 0) return
  const step = event.key === 'ArrowRight' ? 1 : -1
  const next = props.tabs[(index + step + props.tabs.length) % props.tabs.length]
  event.preventDefault()
  emit('select', next)
  void nextTick(() => rootRef.value?.querySelector<HTMLElement>(`[id="apc-tab-${next}"]`)?.focus())
}
</script>

<style scoped lang="scss">
@import 'src/css/quasar.variables.scss';
@import 'src/css/premium-card';

.apc {
  @include pd-frame-light;
}

// 2026-12-14 (Franco): el relieve baja hasta el botón y se funde justo arriba de él. Se ubica respecto de
// la tarjeta entera (no de la franja): `bottom` deja afuera el botón (44) y el margen de abajo (12).
.apc__body {
  position: relative;
  overflow: hidden;
  border-radius: 16px;
  background: $pd-light-surface;
}

// Franja de relieve de 46 px: la imagen funde al crema hacia abajo; el rótulo y el control van encima, sin filtro.
// 2026-12-14 (Franco): lo más bajo posible, con el rótulo en la misma fila que el control (era de 64 px y el
// rótulo iba abajo, en su propia fila). 46 = 8 de margen arriba + 38 del control.
.apc__strip {
  height: 46px;
}

.apc__relief {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 56px;
  left: 0;
  background-repeat: no-repeat;
  filter: grayscale(0.6) sepia(0.28) brightness(1.06) contrast(0.96);
  -webkit-mask-image: linear-gradient(180deg, #000 40%, transparent 100%);
  mask-image: linear-gradient(180deg, #000 40%, transparent 100%);
  pointer-events: none;
}

// 2026-12-16 (Franco): los textos no se leían encima del relieve. Un velo del color de la tarjeta, entre el relieve
// y los textos: fuerte a la izquierda (donde van el rótulo, el número y las fechas) y cada vez más fuerte hacia abajo
// (donde va la línea de ejercicios, que cruza todo el ancho). El relieve queda a la vista arriba a la derecha.
.apc__veil {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 56px;
  left: 0;
  background:
    linear-gradient(
      180deg,
      rgba($pd-light-surface, 0) 46px,
      rgba($pd-light-surface, 0.6) 96px,
      rgba($pd-light-surface, 0.86) 100%
    ),
    linear-gradient(
      100deg,
      rgba($pd-light-surface, 0.92) 0%,
      rgba($pd-light-surface, 0.84) 42%,
      rgba($pd-light-surface, 0.25) 74%,
      rgba($pd-light-surface, 0) 100%
    );
  pointer-events: none;
}

.apc__label {
  position: absolute;
  left: 16px;
  top: 8px;
  font-family: 'Geologica', sans-serif;
  font-size: 12px;
  font-weight: 800;
  line-height: 38px;
  letter-spacing: 0.08em;
  color: $pd-terra-ink;
}

.apc__tabs {
  position: absolute;
  top: 8px;
  right: 8px;
  display: flex;
  padding: 3px;
  border-radius: 11px;
  background: rgba(251, 248, 243, 0.88);
}

.apc__tab {
  position: relative;
  min-height: 32px;
  padding: 0 12px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: $pd-ink-2;
  font-family: 'Geologica', sans-serif;
  font-size: 12px;
  font-weight: 800;
  line-height: 16px;
  letter-spacing: 0.06em;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;

  // Área tocable de 44 px sin hacer más alta la pastilla.
  &::after {
    content: '';
    position: absolute;
    top: 50%;
    right: -2px;
    left: -2px;
    height: 44px;
    transform: translateY(-50%);
  }

  &--on {
    background: $pd-terra-ink;
    color: #fff;
  }

  &:focus-visible {
    outline: 2px solid $pd-terra-ink;
    outline-offset: 2px;
  }
}

.apc__content {
  // Encima del relieve, que ahora le pasa por detrás.
  position: relative;
  padding: 0 16px 12px;
}

.apc__hero {
  display: flex;
  align-items: baseline;
  gap: 4px;
}

// 2026-12-16 (Franco): los textos tenían poco peso al lado de la tarjeta del Olimpo. Número más grande, unidad más
// grande, y las fechas y los ejercicios en la tinta oscura y en 600 (eran grises y en peso normal).
.apc__value {
  font-family: 'Geologica', sans-serif;
  font-size: 48px;
  font-weight: 800;
  line-height: 50px;
  color: $pd-ink;
}

.apc__unit {
  font-family: 'Geologica', sans-serif;
  font-size: 14px;
  font-weight: 800;
  line-height: 18px;
  letter-spacing: 0.08em;
  color: $pd-terra-ink;
}

.apc__range {
  margin: 2px 0 0;
  font-size: 15px;
  font-weight: 600;
  line-height: 20px;
  color: $pd-ink;
}

.apc__rule {
  height: 1px;
  margin: 8px 0 0;
  border: 0;
  background: $pd-light-line;
}

.apc__ex {
  white-space: nowrap;
}

.apc__exercises {
  margin: 8px 0 0;
  font-size: 15px;
  font-weight: 600;
  line-height: 21px;
  color: $pd-ink;
}

.apc__cta-wrap {
  position: relative;
  margin-top: 12px;
}

.apc__cta {
  @include pd-cta(44px);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;

  &--shared {
    @include pd-cta-secondary-light;
  }

  &:focus-visible {
    outline: 2px solid $pd-terra-ink;
    outline-offset: 2px;
  }
}

.apc__pickup {
  position: absolute;
  top: -13px;
  right: 14px;
}

.apc__note {
  margin: 8px 0 0;
  text-align: center;
  font-size: 14px;
  line-height: 20px;
  color: $pd-ink-2;
}
</style>
