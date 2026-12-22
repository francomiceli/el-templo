<!-- Sketch 062, variante A · La cinta (Franco, 2026-12-15): franja fija arriba de «Compartir» que
     invita a etiquetar o mencionar la cuenta de la sede del alumno. NO es un paso: «Compartir» sigue
     abriendo el menú del teléfono de una. «Copiar» es opcional: deja la cuenta con arroba en el
     portapapeles y muestra un aviso de éxito arriba de la franja. El aviso vive acá y no en un
     `Notify`: la pantalla de compartir va por encima de todo y lo taparía.
     Fase 232 (D-04): la franja es crema. `compact` es la forma angosta de Compartir, que deja lugar
     a «Sticker» en la misma fila: sin el círculo de arroba y copiar solo con el ícono. -->
<template>
  <div class="tag-band" :class="{ 'tag-band--compact': compact }" data-testid="share-tag">
    <transition name="tag-band-flash">
      <p
        v-if="flash"
        :key="flash.text"
        class="tag-band__flash"
        :class="{ 'tag-band__flash--err': flash.tone === 'error' }"
        :role="flash.tone === 'error' ? 'alert' : 'status'"
        data-testid="share-tag-flash"
      >
        <span v-if="flash.tone === 'ok'" class="tag-band__flash-ok" aria-hidden="true">
          <q-icon name="check" size="15px" />
        </span>
        {{ flash.text }}
      </p>
    </transition>

    <span v-if="!compact" class="tag-band__at" aria-hidden="true">@</span>
    <div class="tag-band__text">
      <span class="tag-band__lead">{{ SHARE_COPY.tagLead }}</span>
      <span class="tag-band__handle" data-testid="share-tag-handle">@{{ handle }}</span>
      <span class="tag-band__sub">{{ SHARE_COPY.tagSub }}</span>
    </div>
    <button
      class="tag-band__copy"
      :class="{ 'tag-band__copy--done': copied }"
      type="button"
      :aria-label="`${SHARE_COPY.tagCopyLabel} @${handle}`"
      :disabled="disabled"
      data-testid="share-tag-copy"
      @click="onCopy"
    >
      <q-icon :name="copied ? 'check' : 'content_copy'" :size="compact ? '24px' : '15px'" />
      <template v-if="!compact">
        {{ copied ? SHARE_COPY.tagCopied : SHARE_COPY.tagCopy }}
      </template>
    </button>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import { copyWithFallback } from 'src/utils/clipboard'
import { SHARE_COPY, tagClipboardText, tagCopiedNotice } from '../share-copy'

const props = defineProps<{
  /** La cuenta sin arroba (ya limpia con `tagHandle`). */
  handle: string
  disabled?: boolean
  /** La forma angosta de Compartir; en «Mi 2026» no se pasa. */
  compact?: boolean
}>()

/** Cuánto se ve el aviso de éxito o de error. */
const FLASH_MS = 2600

const copied = ref(false)
const flash = ref<{ tone: 'ok' | 'error'; text: string } | null>(null)
let flashTimer: ReturnType<typeof setTimeout> | null = null
let disposed = false

function showFlash(tone: 'ok' | 'error', text: string): void {
  if (flashTimer !== null) clearTimeout(flashTimer)
  flash.value = { tone, text }
  flashTimer = setTimeout(() => {
    flash.value = null
    flashTimer = null
  }, FLASH_MS)
}

async function onCopy(): Promise<void> {
  const handle = props.handle
  const ok = await copyWithFallback(tagClipboardText(handle))
  // La pantalla se cerró o cambió de cuenta mientras se copiaba: no se muestra nada viejo.
  if (disposed || handle !== props.handle) return
  copied.value = ok
  showFlash(ok ? 'ok' : 'error', ok ? tagCopiedNotice(handle) : SHARE_COPY.tagCopyFailed)
}

// Otra cuenta (otra tarjeta en Mi 2026 con otro contexto): «Copiar» vuelve a su estado inicial.
watch(
  () => props.handle,
  () => {
    copied.value = false
    flash.value = null
  },
)

onBeforeUnmount(() => {
  disposed = true
  if (flashTimer !== null) clearTimeout(flashTimer)
})
</script>

<style scoped lang="scss">
$cream: #fbf3e6;
$terracotta: #7e4529;

.tag-band {
  position: relative;
  width: 100%;
  max-width: 480px;
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 10px 10px 10px 12px;
  border-radius: 14px;
  background: $cream;
  box-shadow: 0 0 0 1px rgba($terracotta, 0.33);
  color: $terracotta;
  text-align: left;

  &__at {
    flex: none;
    width: 34px;
    height: 34px;
    border-radius: 50%;
    background: $terracotta;
    color: $cream;
    display: flex;
    align-items: center;
    justify-content: center;
    font-family: 'Montserrat', sans-serif;
    font-weight: 900;
    font-size: 18px;
    line-height: 1;
  }

  &__text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }

  &__lead {
    font-family: 'Geologica', sans-serif;
    font-weight: 500;
    font-size: 12px;
    line-height: 1.3;
    color: $terracotta;
  }

  &__handle {
    margin-top: 1px;
    font-family: 'Montserrat', sans-serif;
    font-weight: 800;
    font-size: 16.5px;
    line-height: 1.2;
    color: $terracotta;
    overflow-wrap: anywhere;
  }

  &__sub {
    margin-top: 2px;
    font-family: 'Geologica', sans-serif;
    font-size: 11px;
    line-height: 1.3;
    color: $terracotta;
  }

  &__copy {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-height: 36px;
    padding: 0 12px;
    border-radius: 18px;
    border: 1px solid $terracotta;
    background: none;
    color: $terracotta;
    font-family: 'Geologica', sans-serif;
    font-weight: 600;
    font-size: 12px;
    cursor: pointer;

    &:disabled {
      opacity: 0.5;
      cursor: default;
    }

    &:focus-visible {
      outline: 2px solid $terracotta;
      outline-offset: 2px;
    }

    &--done {
      background: $terracotta;
      color: $cream;
    }
  }

  // El aviso flota arriba de la franja, sobre el borde de abajo de la pieza: no corre nada de lugar.
  &__flash {
    position: absolute;
    left: 0;
    right: 0;
    bottom: calc(100% + 8px);
    z-index: 2;
    width: fit-content;
    max-width: 100%;
    margin: 0 auto;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 9px 14px 9px 10px;
    border-radius: 22px;
    background: #2f4a2a;
    color: #eef5e6;
    font-family: 'Geologica', sans-serif;
    font-weight: 500;
    font-size: 12.5px;
    line-height: 1.3;
    box-shadow:
      0 8px 22px rgba(0, 0, 0, 0.5),
      inset 0 0 0 1px rgba(214, 234, 196, 0.18);
    pointer-events: none;

    &--err {
      background: #5a2a1e;
      color: #f6d9cf;
      padding-left: 14px;
    }
  }

  &__flash-ok {
    flex: none;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: #8fbf6e;
    color: #1f3319;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  // La forma angosta de Compartir: la franja toma lo que «Sticker» le deja en la fila.
  &--compact {
    flex: 1;
    min-width: 0;
    justify-content: space-between;
    gap: 2px;
    padding: 8px 2px 8px 11px;

    // Sin el aire entre renglones de la forma ancha: la fila mide lo aprobado (sketch 071) y la pieza
    // no pierde alto.
    .tag-band__handle,
    .tag-band__sub {
      margin-top: 0;
    }

    .tag-band__copy {
      justify-content: center;
      width: 48px;
      height: 48px;
      padding: 0;
      border: 0;
      border-radius: 50%;
    }

    // Copiado: cambia el ícono por la tilde, sin rellenar el círculo.
    .tag-band__copy--done {
      background: none;
      color: $terracotta;
    }
  }
}

.tag-band-flash-enter-active,
.tag-band-flash-leave-active {
  transition:
    opacity 180ms ease,
    transform 180ms ease;
}

.tag-band-flash-enter-from,
.tag-band-flash-leave-to {
  opacity: 0;
  transform: translateY(8px);
}

@media (prefers-reduced-motion: reduce) {
  .tag-band-flash-enter-active,
  .tag-band-flash-leave-active {
    transition: none;
  }
}
</style>
