<template>
  <div ref="rootRef" class="olimpo-rule" @focusout="onFocusOut">
    <div class="olimpo-rule__caption">
      <p v-if="whenLabel" class="olimpo-rule__when">
        {{ whenLabel }}<i v-if="whenCloses" class="olimpo-rule__closes"> · {{ whenCloses }}</i>
      </p>
      <p class="olimpo-rule__blurb">
        <strong v-if="tableName" class="olimpo-rule__name">{{ tableName }}</strong>
        {{ blurb }}
      </p>
    </div>
    <button
      ref="buttonRef"
      type="button"
      class="olimpo-rule__button"
      :aria-label="AGORA_COPY.ruleButtonAria"
      :aria-expanded="open"
      :aria-controls="tipId"
      @click="toggle"
    >
      <q-icon name="info" size="20px" />
    </button>
    <div
      :id="tipId"
      role="status"
      class="olimpo-rule__tip"
      :class="{ 'olimpo-rule__tip--open': open }"
    >
      <p v-if="open" class="olimpo-rule__text">
        <strong class="olimpo-rule__lead">{{ AGORA_COPY.ruleLead }}</strong>
        <span v-for="sentence in sentences" :key="sentence"> {{ sentence }}</span>
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue'
import { AGORA_COPY } from 'src/constants/agora-copy'
import { ruleSentences } from 'src/utils/olimpo-view'
import type { OlimpoPeriodKind } from 'src/types/agora'

// Fase 221 plan 17 (D-18, COM-04, D-29) y sketch 051: el texto del tiempo (no se navega), la bajada de la tabla y el
// globo con la regla. No es el tooltip de
// Quasar (ese abre con el mouse, no con un toque ni con el teclado): es un botón nativo con `aria-expanded` y un
// globo `role="status"` que siempre está en la página y se llena al abrir, para que el lector de pantalla lo lea.
// La posición del globo es fija por CSS (debajo de la línea, a la derecha): no se mide nada.
const props = withDefaults(
  defineProps<{
    blurb: string
    rule: string
    /** El `period` de la tabla elegida: decide la última frase (cuándo se reinicia). */
    periodKind: OlimpoPeriodKind
    /** Con una sola tabla (no hay control de tablas) su nombre va adelante. */
    tableName?: string | null
    /** Combinación de tabla, sede y período: cuando cambia, el globo se cierra. */
    closeKey: string
    /** Sketch 051: el renglón del tiempo sobre la bajada ("Esta semana"), con su cierre ("cierra el domingo"). */
    whenLabel?: string | null
    whenCloses?: string | null
  }>(),
  { tableName: null, whenLabel: null, whenCloses: null },
)

const tipId = useId()
const open = ref(false)
const rootRef = ref<HTMLElement | null>(null)
const buttonRef = ref<HTMLButtonElement | null>(null)

const sentences = computed(() => ruleSentences(props.rule, props.periodKind))

function onDocumentKeydown(event: KeyboardEvent): void {
  if (event.key !== 'Escape') return
  close()
  buttonRef.value?.focus()
}

function onDocumentPointerdown(event: PointerEvent): void {
  const target = event.target
  if (target instanceof Node && rootRef.value?.contains(target)) return
  close()
}

function attach(): void {
  document.addEventListener('keydown', onDocumentKeydown)
  document.addEventListener('pointerdown', onDocumentPointerdown)
}

function detach(): void {
  document.removeEventListener('keydown', onDocumentKeydown)
  document.removeEventListener('pointerdown', onDocumentPointerdown)
}

function openTip(): void {
  if (open.value) return
  open.value = true
  attach()
}

function close(): void {
  open.value = false
  detach()
}

function toggle(): void {
  if (open.value) close()
  else openTip()
}

/** El foco salió del componente (Tab hacia otro lado): se cierra. Sin destino de foco no se hace nada. */
function onFocusOut(event: FocusEvent): void {
  const next = event.relatedTarget
  if (next instanceof Node && !rootRef.value?.contains(next)) close()
}

watch(
  () => props.closeKey,
  () => close(),
)

onBeforeUnmount(detach)
</script>

<style scoped lang="scss">
@import 'src/css/premium-card';

.olimpo-rule {
  position: relative;
  display: flex;
  align-items: flex-start;
  min-height: 44px;
  margin-top: 10px;

  &__caption {
    flex: 1;
    min-width: 0;
  }

  // El renglón del tiempo: los valores del rótulo de la portada (`agora-cover__lbl`).
  &__when {
    margin: 0;
    color: $pd-terra-text;
    font-family: 'Montserrat', sans-serif;
    font-weight: 800;
    font-size: 11px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  &__closes {
    font-style: normal;
    font-weight: 700;
  }

  &__blurb {
    margin: 3px 0 0;
    color: $pd-terra-text;
    font-family: 'Geologica', sans-serif;
    font-weight: 400;
    font-size: 13px;
    line-height: 1.4;
  }

  &__name {
    color: $pd-terra-text-strong;
    font-weight: 700;
  }

  &__button {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    margin: -8px -12px 0 auto;
    padding: 0;
    border: 0;
    background: none;
    color: $pd-terra-text-strong;
    cursor: pointer;

    &:focus-visible {
      outline: 2px solid $pd-terra-text-strong;
      outline-offset: -4px;
      border-radius: 12px;
    }
  }

  // Siempre en la página, vacío y sin lugar mientras está cerrado: el aspecto va en `--open`.
  &__tip {
    position: absolute;
    top: 100%;
    right: 0;
    z-index: 5;
    width: min(320px, 100%);

    &--open {
      padding: 16px;
      border-radius: 12px;
      background: $pd-surface;
      color: $pd-cream;
      box-shadow: 0 10px 26px rgba(0, 0, 0, 0.35);

      // Piquito debajo del ícono, a 16 px del borde derecho.
      &::before {
        position: absolute;
        top: -6px;
        right: 16px;
        width: 12px;
        height: 12px;
        background: $pd-surface;
        transform: rotate(45deg);
        content: '';
      }
    }
  }

  &__text {
    position: relative;
    margin: 0;
    font-family: 'Geologica', sans-serif;
    font-weight: 400;
    font-size: 13px;
    line-height: 1.5;
  }

  &__lead {
    color: #fff;
    font-weight: 700;
  }
}
</style>
