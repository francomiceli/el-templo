<template>
  <div
    v-if="scopes.length > 1"
    ref="rootRef"
    class="olimpo-scopes"
    role="radiogroup"
    :aria-label="AGORA_COPY.scopesAria"
  >
    <button
      v-for="scope in scopes"
      :id="`olimpo-scope-${scope.key}`"
      :key="scope.key"
      type="button"
      role="radio"
      class="olimpo-scopes__scope"
      :class="{ 'olimpo-scopes__scope--on': scope.key === selected }"
      :aria-checked="scope.key === selected"
      :tabindex="scope.key === selected ? 0 : -1"
      @click="onSelect(scope.key)"
      @keydown="onKeydown($event, scope.key)"
    >
      {{ scope.name }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onMounted, ref } from 'vue'
import { AGORA_COPY } from 'src/constants/agora-copy'
import { rovingIndex } from 'src/utils/olimpo-view'
import type { OlimpoScope } from 'src/types/agora'

// Fase 221 plan 17 (D-11, D-12): fila de sedes. Dibuja lo que manda el servidor, en su orden, y no existe con
// una sola opción. Los nombres ("Todas las sedes", cada calle) llegan en `scopes`.
const props = defineProps<{
  scopes: OlimpoScope[]
  selected: string
}>()

const emit = defineEmits<{
  select: [key: string]
}>()

const rootRef = ref<HTMLElement | null>(null)

function scopeElement(key: string): HTMLElement | null {
  return rootRef.value?.querySelector<HTMLElement>(`[id="olimpo-scope-${key}"]`) ?? null
}

function onSelect(key: string): void {
  if (key !== props.selected) emit('select', key)
}

function onKeydown(event: KeyboardEvent, key: string): void {
  const current = props.scopes.findIndex((s) => s.key === key)
  const target = rovingIndex(current, props.scopes.length, event.key)
  if (target === null) return
  event.preventDefault()
  const next = props.scopes[target]
  if (!next) return
  onSelect(next.key)
  void nextTick(() => {
    const el = scopeElement(next.key)
    el?.focus()
    el?.scrollIntoView({ inline: 'nearest', block: 'nearest' })
  })
}

// Con la fila deslizable, la sede elegida se trae a la vista al entrar.
onMounted(() => {
  scopeElement(props.selected)?.scrollIntoView({ inline: 'nearest', block: 'nearest' })
})
</script>

<style scoped lang="scss">
@import 'src/css/premium-card';

.olimpo-scopes {
  display: flex;
  gap: 8px;
  margin: 8px -16px 0;
  padding: 4px 16px;
  overflow-x: auto;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }

  &__scope {
    @include pd-hit-44;

    flex: none;
    height: 36px;
    padding: 0 16px;
    border: 1px solid $pd-light-edge;
    border-radius: 999px;
    background: #fff;
    color: $pd-ink-2;
    font-family: 'Geologica', sans-serif;
    font-weight: 600;
    font-size: 13px;
    white-space: nowrap;
    cursor: pointer;

    &:focus-visible {
      outline: 2px solid $pd-terra-ink;
      outline-offset: 2px;
    }
  }

  &__scope--on {
    border-color: $pd-surface;
    background: $pd-surface;
    color: $pd-cream;
  }
}
</style>
