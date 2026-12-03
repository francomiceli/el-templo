<template>
  <div
    v-if="mode !== 'none'"
    ref="rootRef"
    class="olimpo-tables"
    :class="{ 'olimpo-tables--scroll': mode === 'scroll' }"
    role="tablist"
    :aria-label="AGORA_COPY.tablesAria"
  >
    <button
      v-for="table in tables"
      :id="`olimpo-tab-${table.key}`"
      :key="table.key"
      type="button"
      role="tab"
      class="olimpo-tables__tab"
      :class="{ 'olimpo-tables__tab--on': table.key === selected }"
      :aria-selected="table.key === selected"
      :aria-controls="panelId"
      :tabindex="table.key === selected ? 0 : -1"
      @click="onSelect(table.key)"
      @keydown="onKeydown($event, table.key)"
    >
      {{ table.name }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { AGORA_COPY } from 'src/constants/agora-copy'
import { olimpoTablesMode, rovingIndex } from 'src/utils/olimpo-view'
import type { OlimpoTable } from 'src/types/agora'

// Fase 221 plan 17 (D-09, D-10): control de tablas. Sketch 051: es el RESPALDO de `OlimpoAxes` (se usa solo si las
// tablas no forman la grilla qué × cuándo), ya sobre el terracota. Recibe la lista que manda la API y decide su modo solo por
// la cantidad (nada, dos botones iguales o fila que se desliza): ningún nombre de tabla está escrito acá.
const props = defineProps<{
  tables: OlimpoTable[]
  selected: string
  /** Id del bloque de abajo (`role="tabpanel"`) que este control gobierna. */
  panelId: string
}>()

const emit = defineEmits<{
  select: [key: string]
}>()

const rootRef = ref<HTMLElement | null>(null)
const mode = computed(() => olimpoTablesMode(props.tables.length))

function tabElement(key: string): HTMLElement | null {
  return rootRef.value?.querySelector<HTMLElement>(`[id="olimpo-tab-${key}"]`) ?? null
}

function reveal(): void {
  if (mode.value !== 'scroll') return
  tabElement(props.selected)?.scrollIntoView({ inline: 'nearest', block: 'nearest' })
}

function onSelect(key: string): void {
  if (key !== props.selected) emit('select', key)
}

function onKeydown(event: KeyboardEvent, key: string): void {
  const current = props.tables.findIndex((t) => t.key === key)
  const target = rovingIndex(current, props.tables.length, event.key)
  if (target === null) return
  event.preventDefault()
  const next = props.tables[target]
  if (!next) return
  onSelect(next.key)
  void nextTick(() => tabElement(next.key)?.focus())
}

watch(
  () => props.selected,
  () => void nextTick(reveal),
)
onMounted(reveal)
</script>

<style scoped lang="scss">
@import 'src/css/premium-card';

.olimpo-tables {
  display: flex;
  padding: 4px;
  border-radius: 12px;
  background: rgba(60, 28, 12, 0.38);
  box-shadow: inset 0 0 0 1px rgba(246, 220, 192, 0.22);

  &__tab {
    flex: 1;
    min-height: 44px;
    padding: 0 8px;
    border: 0;
    border-radius: 8px;
    background: none;
    color: $pd-terra-text;
    font-family: 'Geologica', sans-serif;
    font-weight: 600;
    font-size: 13px;
    text-align: center;
    cursor: pointer;

    &:focus-visible {
      outline: 2px solid $pd-terra-text-strong;
      outline-offset: 1px;
    }
  }

  &__tab--on {
    background: $pd-terra-btn-bg;
    color: $pd-btn-b;
    box-shadow: 0 2px 8px rgba(40, 18, 6, 0.3);
  }

  // Con tres tablas o más: cada botón toma el ancho de su texto y la pista llega al borde de la pantalla.
  &--scroll {
    margin: 0 -16px;
    padding: 4px 16px;
    overflow-x: auto;
    border-radius: 0;
    box-shadow: none;
    scrollbar-width: none;

    &::-webkit-scrollbar {
      display: none;
    }

    .olimpo-tables__tab {
      flex: none;
      min-width: 120px;
      padding: 0 16px;
      white-space: nowrap;
    }
  }
}
</style>
