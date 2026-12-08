<template>
  <div class="olimpo-board">
    <div v-if="state === 'empty' && empty" class="olimpo-board__empty">
      <p class="olimpo-board__empty-title">{{ empty.title }}</p>
      <p class="olimpo-board__empty-body"><OlimpoRichText :parts="empty.body" /></p>
    </div>

    <div
      v-if="
        state === 'loading' || state === 'error' || (state === 'board' && rows.length > 0) || ownRow
      "
      class="olimpo-board__surface"
    >
      <div v-if="state === 'loading'" role="status" aria-busy="true">
        <span class="olimpo-board__sr">{{ AGORA_COPY.olimpoLoading }}</span>
        <div v-for="n in skeletonRows + 1" :key="n" class="olimpo-row olimpo-row--skeleton">
          <span class="olimpo-row__ghost-face" />
          <span class="olimpo-row__ghost-bar" />
        </div>
      </div>

      <div v-else-if="state === 'error'" class="olimpo-board__state" role="alert">
        <q-icon name="cloud_off" size="32px" class="olimpo-board__state-icon" aria-hidden="true" />
        <p class="olimpo-board__state-text">{{ AGORA_COPY.olimpoLoadError }}</p>
        <button type="button" class="olimpo-board__retry" @click="emit('retry')">
          {{ ENCUENTROS_COPY.retry }}
        </button>
      </div>

      <ul v-else role="list" :aria-label="listLabel" class="olimpo-board__list">
        <li
          v-for="(row, index) in rows"
          :key="index"
          class="olimpo-row"
          :class="[
            `olimpo-row--${row.tone}`,
            { 'olimpo-row--sep': row.separator, 'olimpo-row--me': row.isMe },
          ]"
          :aria-label="row.aria"
        >
          <!-- Desglose (2026-12-08): toda la fila es el botón. Solo existe si el servidor mandó la clave de la fila. -->
          <button
            v-if="row.ref"
            type="button"
            class="olimpo-row__open"
            :aria-label="breakdownButtonAria(row)"
            @click="onOpenRow(row)"
          />
          <span class="olimpo-row__inner" aria-hidden="true">
            <span class="olimpo-row__rank">{{ row.rankLabel }}</span>
            <MemberAvatar
              :size="40"
              :url="row.photoUrl"
              :first-name="row.firstName"
              :last-initial="row.lastInitial"
              tone="ivory"
            />
            <span class="olimpo-row__name" :class="{ 'olimpo-row__name--me': row.isMe }">{{
              row.name
            }}</span>
            <span class="olimpo-row__aura">{{ row.auraText }}<i class="olimpo-spark">✦</i></span>
          </span>
        </li>
        <li v-if="cutLine" class="olimpo-cut">{{ cutLine }}</li>
        <!-- Tu fila, al final de la lista (pedido de Franco: nada flotando; si hay que desplazar, se desplaza). -->
        <li
          v-if="ownRow"
          class="olimpo-row olimpo-row--me olimpo-row--own"
          :class="{ 'olimpo-row--other': ownRow.kind === 'otra_sede' }"
          :aria-label="ownRow.aria"
        >
          <button
            v-if="ownRow.ref"
            type="button"
            class="olimpo-row__open"
            :aria-label="AGORA_COPY.breakdownMineAria"
            @click="onOpenMe"
          />
          <span v-if="ownRow.kind === 'otra_sede'" class="olimpo-row__branch" aria-hidden="true">{{
            ownRow.branchText
          }}</span>
          <span v-else class="olimpo-row__inner" aria-hidden="true">
            <span class="olimpo-row__rank">{{ ownRow.rankText }}</span>
            <MemberAvatar
              :size="40"
              :url="mePhoto.url"
              :first-name="mePhoto.firstName"
              :last-initial="mePhoto.lastInitial"
              tone="ivory"
            />
            <span class="olimpo-row__me-text">
              <strong class="olimpo-row__name olimpo-row__name--me"
                >{{ ownRow.name
                }}<small v-if="ownRow.kind === 'puesto' && ownRow.detail" class="olimpo-row__tied">
                  · {{ ownRow.detail }}</small
                ></strong
              >
              <span v-if="ownRowSub" class="olimpo-row__gap">{{ ownRowSub }}</span>
            </span>
            <span v-if="ownRow.auraText" class="olimpo-row__aura"
              >{{ ownRow.auraText }}<i class="olimpo-spark">✦</i></span
            >
          </span>
        </li>
      </ul>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import MemberAvatar from 'src/components/MemberAvatar.vue'
import { AGORA_COPY } from 'src/constants/agora-copy'
import { ENCUENTROS_COPY } from 'src/constants/encuentros-copy'
import {
  breakdownButtonAria,
  breakdownTargetOfMe,
  breakdownTargetOfRow,
} from 'src/utils/olimpo-view'
import type {
  OlimpoBreakdownTarget,
  OlimpoEmptyView,
  OlimpoMeView,
  OlimpoRowView,
} from 'src/utils/olimpo-view'
import OlimpoRichText from './OlimpoRichText.vue'

// Fase 221 plan 18 (D-06 a D-08, D-14, D-15) y sketch 051: la lista del Olimpo (desde donde termina el podio), la
// línea del corte, tu fila pegada abajo y los estados. Solo dibuja lo que recibe y en su orden: no ordena, no calcula
// puestos ni compara Aura. `rows` ya viene sin los que están en el podio, y `showMe` lo decide el panel mirando la
// lista COMPLETA (quien está en el podio no repite su fila abajo).
const props = defineProps<{
  state: 'loading' | 'error' | 'empty' | 'board'
  rows: OlimpoRowView[]
  cutLine: string | null
  me: OlimpoMeView | null
  showMe: boolean
  mePhoto: { url: string | null; firstName: string; lastInitial: string | null }
  listLabel: string
  empty: OlimpoEmptyView | null
  skeletonRows: number
}>()

const emit = defineEmits<{
  retry: []
  /** Desglose (2026-12-08): se tocó una fila; el panel abre la hoja y pide el detalle. */
  open: [target: OlimpoBreakdownTarget]
}>()

/** Tu fila de abajo solo existe con una lista (o una lista vacía) a la vista. */
const ownRow = computed(() =>
  props.me && props.showMe && (props.state === 'board' || props.state === 'empty')
    ? props.me
    : null,
)

function onOpenRow(row: OlimpoRowView): void {
  const target = breakdownTargetOfRow(row)
  if (target) emit('open', target)
}

function onOpenMe(): void {
  const target = breakdownTargetOfMe(ownRow.value, props.mePhoto)
  if (target) emit('open', target)
}

/** El renglón chico de tu fila: con puesto, a cuánto estás del de arriba; sin Aura, por qué. */
const ownRowSub = computed(() => {
  const own = ownRow.value
  if (!own) return null
  return own.kind === 'puesto' ? own.gapText : own.detail
})
</script>

<style scoped lang="scss">
@import 'src/css/quasar.variables.scss';
@import 'src/css/premium-card';

.olimpo-board {
  // La lista sobre el terracota, más oscura que la página.
  &__surface {
    margin: 14px 0 0;
    overflow: hidden;
    border: 1px solid rgba(246, 220, 192, 0.2);
    border-radius: 16px;
    background: rgba(48, 22, 9, 0.42);
  }

  &__list {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  &__empty {
    margin: 12px 0 0;
    padding: 18px 16px;
    border: 1.5px dashed rgba(246, 236, 221, 0.6);
    border-radius: 16px;
    text-align: center;
  }

  &__empty-title {
    margin: 0;
    color: $pd-terra-text-strong;
    font-family: 'Geologica', sans-serif;
    font-weight: 700;
    font-size: 15px;
  }

  &__empty-body {
    margin: 2px 0 0;
    color: $pd-terra-text;
    font-family: 'Geologica', sans-serif;
    font-weight: 400;
    font-size: 14px;
    line-height: 1.45;
  }

  &__state {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding: 24px 16px;
    text-align: center;
  }

  &__state-icon {
    color: $pd-terra-text;
  }

  &__state-text {
    margin: 0;
    color: $pd-terra-text;
    font-family: 'Geologica', sans-serif;
    font-weight: 400;
    font-size: 15px;
  }

  &__retry {
    min-height: 44px;
    padding: 0 24px;
    border: 0;
    border-radius: 10px;
    background: $pd-terra-btn-bg;
    color: $pd-btn-b;
    font-family: 'Geologica', sans-serif;
    font-weight: 600;
    font-size: 15px;
    letter-spacing: 0.3px;
    cursor: pointer;

    &:focus-visible {
      outline: 2px solid $pd-terra-text-strong;
      outline-offset: 2px;
    }
  }

  // Solo para el lector de pantalla.
  &__sr {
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
}

.olimpo-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 54px;
  padding: 0 16px 0 8px;
  font-variant-numeric: tabular-nums;

  // Desglose: un botón invisible que ocupa toda la fila (el dibujo de la fila no cambia).
  &__open {
    position: absolute;
    inset: 0;
    width: 100%;
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;

    &:active {
      background: rgba(246, 236, 221, 0.1);
    }

    &:focus-visible {
      outline: 2px solid $pd-terra-text-strong;
      outline-offset: -2px;
    }
  }

  &--sep {
    border-top: 1px solid rgba(246, 220, 192, 0.14);
  }

  &--me {
    background: rgba(246, 236, 221, 0.12);
    box-shadow: inset 3px 0 0 $pd-terra-btn-bg;
  }

  &--skeleton {
    border-top: 1px solid rgba(246, 220, 192, 0.14);
  }

  &__ghost-face {
    flex: none;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: rgba(246, 220, 192, 0.14);
  }

  &__ghost-bar {
    width: 45%;
    height: 14px;
    border-radius: 7px;
    background: rgba(246, 220, 192, 0.14);
  }

  &__inner {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 8px;
    min-width: 0;

    :deep(.member-avatar) {
      box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.55);
    }
  }

  &--me &__inner :deep(.member-avatar) {
    box-shadow:
      0 0 0 2px #fff,
      0 0 0 5px rgba(255, 255, 255, 0.35);
  }

  &__rank {
    flex: none;
    width: 40px;
    color: $pd-terra-text-strong;
    font-family: 'Geologica', sans-serif;
    font-weight: 700;
    font-size: 15px;
    text-align: center;
  }

  // Mismo puesto que la fila de arriba: atenuado.
  &--dim .olimpo-row__rank {
    color: rgba(246, 236, 221, 0.72);
  }

  &--first .olimpo-row__rank {
    font-size: 18px;
  }

  &__name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    color: $pd-terra-text-strong;
    font-family: 'Geologica', sans-serif;
    font-weight: 400;
    font-size: 15px;
    text-overflow: ellipsis;
    white-space: nowrap;

    &--me {
      font-weight: 700;
    }
  }

  // El Aura es lo único dorado.
  &__aura {
    display: inline-flex;
    flex: none;
    align-items: center;
    color: $pd-gold-bright;
    font-family: 'Geologica', sans-serif;
    font-weight: 700;
    font-size: 15px;
  }
}

.olimpo-spark {
  margin-left: 0.18em;
  font-style: normal;
  font-size: 0.78em;
}

.olimpo-cut {
  min-height: 40px;
  padding: 0 16px 0 56px;
  border-top: 1px solid rgba(246, 220, 192, 0.14);
  color: $pd-terra-text;
  font-family: 'Geologica', sans-serif;
  font-weight: 400;
  font-size: 13px;
  line-height: 40px;
}

// Tu fila, al final de la lista: resaltada como cuando estás en la lista, con un renglón chico debajo del nombre.
.olimpo-row--own {
  min-height: 60px;
  border-top: 1px solid rgba(246, 220, 192, 0.14);

  .olimpo-row__me-text {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }

  .olimpo-row__name {
    flex: none;
  }
}

.olimpo-row__tied {
  color: $pd-terra-text;
  font-weight: 400;
  font-size: 13px;
}

.olimpo-row__gap {
  overflow: hidden;
  color: $pd-terra-text;
  font-family: 'Geologica', sans-serif;
  font-weight: 400;
  font-size: 12.5px;
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}

// Mirando otra sede: una frase en lugar de la fila.
.olimpo-row--other {
  padding: 10px 16px;
}

.olimpo-row__branch {
  color: $pd-terra-text;
  font-family: 'Geologica', sans-serif;
  font-weight: 400;
  font-size: 13px;
  line-height: 1.4;
}
</style>
