<!-- Fase 221 (plan 16, COM-07, D-21 a D-23): la fila de próximos encuentros de Ágora. Todos los del país del
     alumno, de cualquier sede, con la tarjeta "La plaza" de la 219 (`EncuentroCard`, `context="agora"`).
     Dibuja lo que manda el servidor, en su orden. No hace pedidos de acciones: avisa con eventos y la página
     (que tiene la única instancia de `useEncuentroActions`) decide. El armado es CSS: ninguna medida desde
     JavaScript. La app no muestra a quiénes se convocó el encuentro (D-22). Sketch 048: con `vertical` las
     tarjetas van una debajo de la otra (la pantalla "Encuentros"). -->
<template>
  <section class="agora-rail">
    <header class="agora-rail__head">
      <h2 class="agora-rail__title">{{ AGORA_COPY.encuentrosTitle }}</h2>
      <span v-if="countLabel" class="agora-rail__count">{{ countLabel }}</span>
    </header>

    <div v-if="state === 'loading'" class="agora-rail__row">
      <div v-for="n in 2" :key="n" class="agora-rail__item">
        <CardSkeleton
          inline
          :height="ENCUENTRO_CARD_SKELETON_PX"
          :radius="16"
          :label="AGORA_COPY.encuentrosLoading"
        />
      </div>
    </div>

    <div v-else-if="state === 'error'" class="agora-rail__box" role="alert">
      <q-icon name="cloud_off" size="32px" class="agora-rail__box-icon" aria-hidden="true" />
      <p class="agora-rail__box-text">{{ AGORA_COPY.encuentrosLoadError }}</p>
      <button type="button" class="agora-rail__retry" @click="onRetry">
        {{ ENCUENTROS_COPY.retry }}
      </button>
    </div>

    <div v-else-if="state === 'empty'" class="agora-rail__box agora-rail__box--empty">
      <p class="agora-rail__empty-title">{{ AGORA_COPY.noUpcomingTitle }}</p>
      <p class="agora-rail__box-text">{{ AGORA_COPY.noUpcomingBody }}</p>
    </div>

    <div
      v-else
      class="agora-rail__row"
      :class="{
        'agora-rail__row--single': store.upcoming.length === 1,
        'agora-rail__row--column': vertical,
      }"
      role="list"
      :aria-label="AGORA_COPY.upcomingListAria"
    >
      <div
        v-for="item in store.upcoming"
        :key="item.encuentro.id"
        class="agora-rail__item"
        role="listitem"
      >
        <EncuentroCard
          context="agora"
          :is-new="item.isNew"
          :encuentro="item.encuentro"
          :kicker="kickerOf(item.encuentro)"
          :now="now"
          :busy="busyId === item.encuentro.id"
          @open="onOpen(item.encuentro)"
          @attend="onAttend(item.encuentro, $event)"
          @reserve="onReserve(item.encuentro)"
        />
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import CardSkeleton from 'src/components/CardSkeleton.vue'
import EncuentroCard from 'src/modules/progression/components/EncuentroCard.vue'
import { AGORA_COPY } from 'src/constants/agora-copy'
import { ENCUENTROS_COPY } from 'src/constants/encuentros-copy'
import { useAgoraStore } from 'src/stores/useAgoraStore'
import { railKicker, upcomingCountLabel, upcomingRailState } from 'src/utils/agora-view'
import { ENCUENTRO_CARD_SKELETON_PX } from 'src/utils/encuentro-view'
import type { MemberEncuentro } from 'src/types/encuentros'

const props = defineProps<{
  /** Reloj de la página (para "en 7 días"). */
  now: Date
  /** Las tarjetas una debajo de la otra (la pantalla de todos los encuentros) en vez de la fila que se desliza. */
  vertical?: boolean
  /** Encuentro con una acción en curso (el botón de su tarjeta queda en `:loading`). */
  busyId: number | null
}>()

const emit = defineEmits<{
  attend: [encuentro: MemberEncuentro, waitlist: boolean]
  reserve: [encuentro: MemberEncuentro]
  open: [id: number]
  retry: []
}>()

const store = useAgoraStore()

const state = computed(() => upcomingRailState(store.upcomingStatus, store.upcoming.length))
// Sin encuentros o cargando no hay contador: solo con la lista a la vista.
const countLabel = computed(() =>
  state.value === 'list' ? upcomingCountLabel(store.upcoming.length) : null,
)

/** El rótulo de cada tarjeta es la distancia ("En 7 días"); el CSS de la tarjeta lo pasa a mayúsculas. */
function kickerOf(e: MemberEncuentro): string {
  return railKicker(e, props.now)
}

function onAttend(e: MemberEncuentro, waitlist: boolean): void {
  emit('attend', e, waitlist)
}

function onReserve(e: MemberEncuentro): void {
  emit('reserve', e)
}

function onOpen(e: MemberEncuentro): void {
  emit('open', e.id)
}

function onRetry(): void {
  emit('retry')
}
</script>

<style scoped lang="scss">
@import 'src/css/quasar.variables.scss';
@import 'src/css/brand';
@import 'src/css/premium-card';

.agora-rail {
  // 8 px más los 16 de abajo de la fila: el aire hasta la sección que sigue (UI-SPEC Pantalla 1).
  margin-bottom: 8px;

  // Título de sección y contador, alineados a la línea de base.
  &__head {
    display: flex;
    align-items: baseline;
    gap: 8px;
    padding: 0 16px;
    margin-bottom: 4px;
  }

  &__title {
    margin: 0;
    font-family: 'Montserrat', sans-serif;
    font-size: 22px;
    font-weight: 700;
    line-height: 1.2;
    letter-spacing: -0.01em;
    color: $pd-ink;
  }

  &__count {
    font-family: 'Geologica', sans-serif;
    font-size: 13px;
    font-weight: 400;
    line-height: 1.4;
    color: $pd-ink-2;
  }

  // ── Fila que se desliza ──
  // Llega a los bordes de la pantalla. Cada tarjeta frena alineada con el margen (`start` y el relleno de
  // 16). Sin barra de scroll a la vista; el deslizamiento es el del sistema.
  &__row {
    display: flex;
    align-items: stretch;
    gap: 16px;
    padding: 4px 16px 16px;
    overflow-x: auto;
    scroll-snap-type: x mandatory;
    scroll-padding-left: 16px;
    overscroll-behavior-x: contain;
    scrollbar-width: none;

    &::-webkit-scrollbar {
      display: none;
    }
  }

  // Grid de una columna: la tarjeta (la raíz del hijo) se estira al alto del elemento, que toma el de la
  // más alta de la fila. Sin medir nada desde JavaScript.
  &__item {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    flex: none;
    width: min(340px, calc(100% - 40px));
    scroll-snap-align: start;
  }

  // Un solo encuentro: toda la fila para él y nada que deslizar.
  &__row--single &__item {
    width: 100%;
  }

  // Una debajo de la otra (sketch 048, pantalla "Encuentros"): nada que deslizar, cada tarjeta a todo el ancho.
  &__row--column {
    flex-direction: column;
    overflow-x: visible;
    scroll-snap-type: none;
  }

  &__row--column &__item {
    width: 100%;
  }

  // ── Error y vacío: un cuadro a todo el ancho ──
  &__box {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    margin: 4px 16px 16px;
    padding: 24px 16px;
    border: 1.5px dashed $pd-light-edge;
    border-radius: 16px;
    text-align: center;

    &--empty {
      gap: 4px;
    }
  }

  &__box-icon {
    color: $info;
  }

  &__box-text {
    margin: 0;
    font-family: 'Geologica', sans-serif;
    font-size: 15px;
    font-weight: 400;
    line-height: 1.5;
    color: $pd-ink-2;
  }

  &__empty-title {
    margin: 0;
    font-family: 'Montserrat', sans-serif;
    font-size: 15px;
    font-weight: 700;
    line-height: 1.2;
    color: $pd-ink;
  }

  &__retry {
    @include pd-cta(44px);
    @include pd-cta-secondary-light;
    width: auto;
    min-width: 96px;

    &:focus-visible {
      outline: 2px solid $pd-terra-ink;
      outline-offset: 2px;
    }
  }
}
</style>
