<template>
  <section
    class="yi"
    :class="{ 'yi--closing': isClosing }"
    :aria-label="copy.kicker"
    data-testid="year-intro"
  >
    <div class="yi__relief" aria-hidden="true"></div>

    <!-- Avance: una barra por tarjeta, más la presentación y el cierre. -->
    <div
      class="yi__steps"
      role="progressbar"
      :aria-valuemin="1"
      :aria-valuemax="steps"
      :aria-valuenow="current + 1"
    >
      <i
        v-for="n in steps"
        :key="n"
        class="yi__step"
        :class="{ 'yi__step--on': n - 1 <= current }"
      ></i>
    </div>

    <div class="yi__content">
      <i class="yi__logo" aria-hidden="true"></i>
      <p class="yi__kicker">{{ copy.kicker }}</p>
      <h1 class="yi__title">{{ copy.title }}</h1>
      <p class="yi__text">{{ copy.body }}</p>
    </div>

    <div class="yi__foot">
      <button
        class="yi__btn"
        type="button"
        data-testid="year-intro-primary"
        @click="emit('primary')"
      >
        {{ copy.button }}
      </button>
      <!-- 2026-12-14 (Franco): se fue el renglón «6 tarjetas · compartí la que más te guste…» de la
           presentación. El botón secundario va solo en el cierre. -->
      <button
        v-if="isClosing"
        class="yi__sub yi__sub--link"
        type="button"
        data-testid="year-intro-secondary"
        @click="emit('secondary')"
      >
        {{ YEAR_SCREEN_COPY.closing.back }}
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { YEAR_SCREEN_COPY } from 'src/modules/share/year-copy'

// Fase 225 (plan 09, D-25, D-27): la presentación (crema) y el cierre (oscuro) del resumen del año.
// Es solo vista: los textos salen de `YEAR_SCREEN_COPY`, el avance lo decide quien la usa. El plan
// 10 la reutiliza en el aviso de apertura de la app.
const props = defineProps<{
  variant: 'presentation' | 'closing'
  /** Cantidad total de barras de avance (tarjetas + presentación + cierre). */
  steps: number
  /** Paso actual (0 = presentación). */
  current: number
  /** Cantidad de tarjetas del resumen (para el renglón de la presentación). */
  cardCount: number
}>()

const emit = defineEmits<{
  (e: 'primary'): void
  (e: 'secondary'): void
}>()

const isClosing = computed(() => props.variant === 'closing')
const copy = computed(() =>
  props.variant === 'closing' ? YEAR_SCREEN_COPY.closing : YEAR_SCREEN_COPY.presentation,
)
</script>

<style scoped lang="scss">
// Paleta cálida de la ronda 4 del sketch 057 (sin azul).
$cream: #f2ede5;
$ink: #3d3732;
$dark: #2e2a26;
$accent: #96593a;
$tan: #c9a57c;
$label: #4d463f;

.yi {
  --yi-bg: #{$cream};
  --yi-ink: #{$ink};
  --yi-kicker: #{$accent};
  --yi-text: #{$label};
  --yi-btn-bg: #{$ink};
  --yi-btn-fg: #{$cream};
  --yi-sub: #{$label};
  // Barras: tinta sobre la crema, para que se vean sobre el relieve claro.
  --yi-step: rgba(61, 55, 50, 0.22);
  --yi-step-on: #{$ink};

  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--yi-bg);
  color: var(--yi-ink);
  font-family: 'Geologica', sans-serif;
  padding-top: env(safe-area-inset-top, 0px);
  padding-bottom: env(safe-area-inset-bottom, 0px);

  // Cierre: fondo oscuro y barras crema.
  &--closing {
    --yi-bg: #{$dark};
    --yi-ink: #{$cream};
    --yi-kicker: #{$tan};
    --yi-text: rgba(242, 237, 229, 0.9);
    --yi-btn-bg: #{$cream};
    --yi-btn-fg: #{$ink};
    --yi-sub: rgba(242, 237, 229, 0.85);
    --yi-step: rgba(242, 237, 229, 0.35);
    --yi-step-on: #{$cream};
  }

  &__relief {
    position: absolute;
    left: 0;
    right: 0;
    top: 0;
    height: 300px;
    background: url('/bars-open.webp') 4% 0% / 170% auto no-repeat;
    filter: grayscale(0.6) sepia(0.28) brightness(1.06) contrast(0.96);
    -webkit-mask-image: linear-gradient(180deg, #000 66%, transparent 100%);
    mask-image: linear-gradient(180deg, #000 66%, transparent 100%);
    pointer-events: none;
  }

  &--closing &__relief {
    filter: grayscale(1) contrast(1.15) brightness(0.95);
    opacity: 0.34;
  }

  &__steps {
    position: absolute;
    top: calc(14px + env(safe-area-inset-top, 0px));
    left: 12px;
    right: 12px;
    z-index: 3;
    display: flex;
    gap: 4px;
  }

  &__step {
    flex: 1;
    height: 3px;
    border-radius: 2px;
    background: var(--yi-step);

    &--on {
      background: var(--yi-step-on);
    }
  }

  &__content {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 232px 24px 16px;
  }

  &__logo {
    display: block;
    width: 110px;
    height: 25px;
    background: var(--yi-ink);
    -webkit-mask: url('/desafio-aura/el-templo.png') left center / contain no-repeat;
    mask: url('/desafio-aura/el-templo.png') left center / contain no-repeat;
  }

  &__kicker {
    margin: 11px 0 0;
    font-family: 'Montserrat', sans-serif;
    font-weight: 800;
    font-size: 10.5px;
    letter-spacing: 0.2em;
    color: var(--yi-kicker);
  }

  &__title {
    margin: 10px 0 0;
    font-family: 'Montserrat', sans-serif;
    font-weight: 900;
    font-size: 35px;
    line-height: 1.02;
    letter-spacing: -0.02em;
  }

  &__text {
    margin: 14px 0 0;
    font-weight: 500;
    font-size: 14px;
    line-height: 1.45;
    color: var(--yi-text);
  }

  &__foot {
    position: relative;
    flex: none;
    padding: 0 24px 24px;
    text-align: center;
  }

  &__btn {
    width: 100%;
    height: 50px;
    border: 0;
    border-radius: 26px;
    background: var(--yi-btn-bg);
    color: var(--yi-btn-fg);
    font-family: 'Montserrat', sans-serif;
    font-weight: 800;
    font-size: 15px;
    cursor: pointer;
  }

  &__sub {
    margin: 10px 0 0;
    font-weight: 500;
    font-size: 11.5px;
    color: var(--yi-sub);

    &--link {
      min-height: 44px;
      padding: 0 12px;
      border: 0;
      background: none;
      text-decoration: underline;
      cursor: pointer;
    }
  }
}
</style>
