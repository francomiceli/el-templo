<!-- Fase 221 (plan 16, D-25): "Encuentros que ya pasaron". Presentacional: dibuja la lista que manda el servidor,
     en su orden (del más reciente al más viejo). El servidor dice el número y cuál de los dos es ("anotados"
     o "fueron"); acá solo se elige la palabra. Las filas no se tocan (no hay nada que abrir). Sin pasados la
     sección entera no se dibuja, tampoco el rótulo. -->
<template>
  <section v-if="items.length > 0" class="agora-past">
    <h2 class="agora-past__title">{{ AGORA_COPY.pastTitle }}</h2>
    <ul class="agora-past__box" role="list">
      <li v-for="row in rows" :key="row.item.id" class="agora-past__row">
        <span class="agora-past__thumb" aria-hidden="true">
          <EncuentroCover :cover="row.item.cover" />
        </span>
        <div class="agora-past__info">
          <h3 class="agora-past__name">{{ row.item.title }}</h3>
          <p class="agora-past__date">{{ row.dateLine }}</p>
        </div>
        <p class="agora-past__count">
          <strong v-if="row.count.strong" class="agora-past__count-num">{{
            row.count.strong
          }}</strong>
          <span class="agora-past__count-word">{{ row.count.text }}</span>
        </p>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import EncuentroCover from 'src/components/EncuentroCover.vue'
import { AGORA_COPY } from 'src/constants/agora-copy'
import { pastCountView, pastDateLine } from 'src/utils/agora-view'
import type { PastEncuentro } from 'src/types/agora'

const props = defineProps<{ items: PastEncuentro[] }>()

// Todo el texto sale de las funciones puras: la plantilla no arma ni elige nada.
const rows = computed(() =>
  props.items.map((item) => ({
    item,
    dateLine: pastDateLine(item.date),
    count: pastCountView(item),
  })),
)
</script>

<style scoped lang="scss">
@import 'src/css/quasar.variables.scss';
@import 'src/css/brand';
@import 'src/css/premium-card';

.agora-past {
  &__title {
    @include mt-block-title;
    margin: 0 0 8px;
    color: $pd-kicker-ink;
  }

  // Caja blanca sólida: el contraste no depende del fondo.
  &__box {
    @include pd-surface-light;
    list-style: none;
    margin: 0;
    padding: 0 16px;
  }

  &__row {
    display: flex;
    align-items: center;
    gap: 16px;
    min-height: 64px;
    padding: 8px 0;

    & + & {
      border-top: 1px solid $pd-light-line-soft;
    }
  }

  // Miniatura decorativa, apagada un poco para que se lea como "ya pasó".
  &__thumb {
    flex: none;
    width: 48px;
    height: 48px;
    border-radius: 12px;
    overflow: hidden;
    background-color: $pd-surface;
    filter: saturate(0.55);
  }

  &__info {
    flex: 1;
    min-width: 0;
  }

  &__name {
    margin: 0;
    font-family: 'Montserrat', sans-serif;
    font-size: 15px;
    font-weight: 700;
    line-height: 1.2;
    color: $pd-ink;
    overflow: hidden;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow-wrap: anywhere;
  }

  &__date {
    margin: 4px 0 0;
    font-family: 'Geologica', sans-serif;
    font-size: 13px;
    font-weight: 400;
    line-height: 1.4;
    color: $pd-ink-2;
  }

  // A la derecha, sin partir: el número fuerte y la palabra.
  &__count {
    flex: none;
    margin: 0 0 0 auto;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  &__count-num {
    margin-right: 4px;
    font-family: 'Montserrat', sans-serif;
    font-size: 15px;
    font-weight: 700;
    line-height: 1.2;
    color: $pd-ink;
  }

  &__count-word {
    font-family: 'Geologica', sans-serif;
    font-size: 13px;
    font-weight: 400;
    line-height: 1.4;
    color: $pd-ink-2;
  }
}
</style>
