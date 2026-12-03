<template>
  <!-- Sketch 051: la hoja clara con las sedes. Una lista de radios con las sedes tal como las manda el servidor
       (en su orden, por su calle). Elegir una cierra la hoja. Se cierra también arrastrando hacia abajo, tocando
       afuera, con el botón atrás de Android y al cambiar de ruta. -->
  <q-dialog :model-value="modelValue" position="bottom" @update:model-value="onUpdateModelValue">
    <q-card class="olimpo-sheet" :style="swipe.cardStyle.value">
      <div class="olimpo-sheet__grab" aria-hidden="true" v-on="swipe.handlers" />
      <h3 class="olimpo-sheet__title" v-on="swipe.handlers">{{ AGORA_COPY.scopeSheetTitle }}</h3>
      <div
        ref="listRef"
        class="olimpo-sheet__list"
        role="radiogroup"
        :aria-label="AGORA_COPY.scopesAria"
      >
        <button
          v-for="scope in scopes"
          :id="`olimpo-scope-${scope.key}`"
          :key="scope.key"
          type="button"
          role="radio"
          class="olimpo-sheet__option"
          :class="{ 'olimpo-sheet__option--on': scope.key === selected }"
          :aria-checked="scope.key === selected"
          :tabindex="scope.key === selected ? 0 : -1"
          @click="onPick(scope.key)"
          @keydown="onKeydown($event, scope.key)"
        >
          <span class="olimpo-sheet__name"
            >{{ scope.name
            }}<small v-if="scope.mine" class="olimpo-sheet__mine">
              · {{ AGORA_COPY.scopeMine }}</small
            ></span
          >
          <q-icon
            :name="scope.key === selected ? 'radio_button_checked' : 'radio_button_unchecked'"
            size="22px"
            class="olimpo-sheet__radio"
            aria-hidden="true"
          />
        </button>
      </div>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { AGORA_COPY } from 'src/constants/agora-copy'
import { useBackButtonClose } from 'src/composables/useBackButtonClose'
import { useSheetSwipeDismiss } from 'src/composables/useSheetSwipeDismiss'
import { rovingIndex } from 'src/utils/olimpo-view'
import type { OlimpoScope } from 'src/types/agora'

const props = defineProps<{
  modelValue: boolean
  scopes: OlimpoScope[]
  selected: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  select: [key: string]
}>()

const route = useRoute()
const listRef = ref<HTMLElement | null>(null)
const backClose = useBackButtonClose(close)
const swipe = useSheetSwipeDismiss({
  isOpen: () => props.modelValue,
  canDismiss: () => true,
  onDismiss: close,
})

function close(): void {
  emit('update:modelValue', false)
}

function onUpdateModelValue(value: boolean): void {
  emit('update:modelValue', value)
}

function onPick(key: string): void {
  if (key !== props.selected) emit('select', key)
  close()
}

/** La lista es vertical: arriba y abajo hacen lo que el control de una fila hace con izquierda y derecha. */
function onKeydown(event: KeyboardEvent, key: string): void {
  const mapped =
    event.key === 'ArrowDown' ? 'ArrowRight' : event.key === 'ArrowUp' ? 'ArrowLeft' : event.key
  const current = props.scopes.findIndex((s) => s.key === key)
  const target = rovingIndex(current, props.scopes.length, mapped)
  const next = target === null ? undefined : props.scopes[target]
  if (!next) return
  event.preventDefault()
  void nextTick(() =>
    listRef.value?.querySelector<HTMLElement>(`[id="olimpo-scope-${next.key}"]`)?.focus(),
  )
}

watch(
  () => props.modelValue,
  (open) => {
    if (open) void backClose.attach()
    else backClose.cleanup()
  },
  { immediate: true },
)

watch(
  () => route.fullPath,
  () => {
    if (props.modelValue) close()
  },
)

onBeforeUnmount(() => {
  swipe.cleanup()
  backClose.cleanup()
})
</script>

<style scoped lang="scss">
@import 'src/css/premium-card';

.olimpo-sheet {
  @include pd-sheet-light;

  margin: 0 auto;
  padding: 0 16px 18px;
  font-family: 'Geologica', sans-serif;

  &__grab {
    @include pd-sheet-grabber;
    @include pd-sheet-drag-handle;
  }

  &__title {
    @include pd-sheet-drag-head;

    flex: none;
    margin: 8px 0 6px;
    color: $pd-ink;
    font-family: 'Montserrat', sans-serif;
    font-weight: 700;
    font-size: 18px;
    letter-spacing: -0.01em;
  }

  &__list {
    overflow-y: auto;
  }

  &__option {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    min-height: 52px;
    padding: 0 4px;
    border: 0;
    border-top: 1px solid $pd-light-line;
    background: none;
    color: $pd-ink;
    font-family: 'Geologica', sans-serif;
    font-weight: 400;
    font-size: 15px;
    text-align: left;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;

    &:focus-visible {
      outline: 2px solid $pd-terra-ink;
      outline-offset: -2px;
    }

    &--on {
      font-weight: 600;
    }
  }

  &__name {
    flex: 1;
    min-width: 0;
  }

  &__mine {
    color: $pd-ink-2;
    font-size: 13px;
  }

  &__radio {
    flex: none;
    color: $pd-light-edge;
  }

  &__option--on &__radio {
    color: $pd-terra-ink;
  }
}
</style>
