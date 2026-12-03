<template>
  <!-- Sketch 051: la pieza quieta "Así terminó la semana pasada". Los tres primeros de la lista cerrada, las fechas y
       tu resultado. NO es un control: sin botones ni enlaces, sin flechas. Nada de navegar hacia atrás en el tiempo. -->
  <section
    class="olimpo-closed"
    :class="{ 'olimpo-closed--hero': view.hero }"
    :aria-labelledby="titleId"
  >
    <h3 :id="titleId" ref="titleRef" tabindex="-1" class="olimpo-closed__title">
      {{ view.title }}
    </h3>
    <p class="olimpo-closed__dates">{{ view.dates }}</p>
    <ul role="list" class="olimpo-closed__three">
      <li
        v-for="(row, index) in view.top"
        :key="index"
        class="olimpo-closed__one"
        :aria-label="row.aria"
      >
        <MemberAvatar
          aria-hidden="true"
          :size="32"
          :url="row.photoUrl"
          :first-name="row.firstName"
          :last-initial="row.lastInitial"
          tone="ivory"
        />
        <span class="olimpo-closed__name" aria-hidden="true"
          ><small>{{ row.rankLabel }}</small
          >{{ row.name }}</span
        >
        <span class="olimpo-closed__aura" aria-hidden="true"
          >{{ row.auraText }}<i class="olimpo-closed__spark">✦</i></span
        >
      </li>
    </ul>
    <p v-if="view.me" class="olimpo-closed__me"><OlimpoRichText :parts="view.me" /></p>
  </section>
</template>

<script setup lang="ts">
import { ref, useId } from 'vue'
import MemberAvatar from 'src/components/MemberAvatar.vue'
import OlimpoRichText from './OlimpoRichText.vue'
import type { OlimpoClosedView } from 'src/utils/olimpo-view'

// Sketch 051: presentacional. Recibe todo armado por `olimpoClosedView`. El foco al llegar por el aviso del lunes
// va al título (sin desplazar), así que expone `focus()`.
defineProps<{
  view: OlimpoClosedView
}>()

const titleId = useId()
const titleRef = ref<HTMLElement | null>(null)

function focus(): void {
  titleRef.value?.focus({ preventScroll: true })
}

defineExpose({ focus })
</script>

<style scoped lang="scss">
@import 'src/css/premium-card';

@keyframes olimpo-closed-rise {
  from {
    transform: translateY(12px);
    opacity: 0;
  }

  to {
    transform: none;
    opacity: 1;
  }
}

.olimpo-closed {
  position: relative;
  margin: 12px 0 0;
  padding: 14px 14px 12px;
  overflow: hidden;
  border: 1px solid rgba(246, 220, 192, 0.26);
  border-radius: 16px;
  background: rgba(40, 18, 7, 0.5);

  // La línea luminosa de abajo (`pd-line` + `pd-line-terracota`).
  &::after {
    content: '';
    position: absolute;
    right: 12%;
    bottom: 0;
    left: 12%;
    height: 1.5px;
    @include pd-line-terracota;
  }

  &__title {
    margin: 0;
    color: #f6dcc0;
    font-family: 'Cinzel', serif;
    font-weight: 700;
    font-size: 11px;
    letter-spacing: 0.14em;
    text-transform: uppercase;

    &:focus-visible {
      outline: 2px solid $pd-terra-text-strong;
      outline-offset: 3px;
    }
  }

  &__dates {
    margin: 2px 0 10px;
    color: $pd-terra-text;
    font-family: 'Geologica', sans-serif;
    font-weight: 400;
    font-size: 12.5px;
  }

  &__three {
    display: flex;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  &__one {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 2px;
    align-items: flex-start;
    min-width: 0;

    :deep(.member-avatar) {
      margin-bottom: 4px;
      box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.55);
    }
  }

  &__name {
    max-width: 100%;
    overflow: hidden;
    color: $pd-terra-text-strong;
    font-family: 'Geologica', sans-serif;
    font-weight: 600;
    font-size: 13px;
    line-height: 1.2;
    text-overflow: ellipsis;
    white-space: nowrap;

    small {
      margin-right: 5px;
      color: $pd-terra-text;
      font-family: 'Cinzel', serif;
      font-weight: 700;
      font-size: 11px;
    }
  }

  // El único dorado de la pieza: el Aura.
  &__aura {
    color: $pd-gold-bright;
    font-family: 'Montserrat', sans-serif;
    font-weight: 800;
    font-size: 15px;
    line-height: 1.1;
  }

  &__spark {
    margin-left: 0.18em;
    font-style: normal;
    font-size: 0.78em;
  }

  &__me {
    margin: 12px 0 0;
    padding: 10px 0 0;
    border-top: 1px solid rgba(246, 220, 192, 0.26);
    color: $pd-terra-text;
    font-family: 'Geologica', sans-serif;
    font-weight: 400;
    font-size: 14px;
    line-height: 1.4;
  }

  // Al llegar por el aviso del lunes tu puesto va en grande.
  &--hero &__me {
    font-size: 16px;
  }

  @media (prefers-reduced-motion: no-preference) {
    animation: olimpo-closed-rise 0.5s cubic-bezier(0.2, 0.7, 0.2, 1) both;
  }
}
</style>
