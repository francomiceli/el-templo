<template>
  <section v-if="day" class="semana-hero" :class="{ 'semana-hero--rest': restToday }">
    <!-- Hoy es domingo: todo el contenido se ve desenfocado, inerte y oculto a lectores de pantalla -->
    <div
      class="semana-hero__body"
      :aria-hidden="restToday ? 'true' : undefined"
      :inert="restToday ? true : undefined"
    >
      <!-- El título usa todo el ancho; a la derecha solo va un dato del día, nunca un botón -->
      <div class="semana-hero__head">
        <div class="semana-hero__text">
          <MarqueeText tag="p" class="semana-hero__kicker">{{
            dayKicker(day.date, today)
          }}</MarqueeText>
          <MarqueeText tag="h1" :lines="2" class="semana-hero__title">{{ title }}</MarqueeText>
        </div>
        <span v-if="cta.showDoneChip" class="semana-hero__done">
          <q-icon name="check" size="16px" />
          Hecha
        </span>
        <!-- "Disponible el viernes", "Todavía sin plani": es un dato, no un botón apagado -->
        <span v-else-if="note" class="semana-hero__note">
          <q-icon v-if="isFuture" name="lock_clock" size="15px" aria-hidden="true" />
          {{ note }}
        </span>
      </div>

      <!-- Área de bloques: figura y tarjetas por bloque (los ejercicios se ven en el reproductor) -->
      <slot />

      <button
        v-if="cta.showLibreLink"
        type="button"
        class="semana-hero__link"
        @click="emit('go-libre')"
      >
        ¿Te quedaste con ganas? Sumá un bloque libre
      </button>
      <p v-if="cta.hint" class="semana-hero__hint">{{ cta.hint }}</p>
    </div>

    <!-- Único punto de entrada al entrenamiento: barra pegada abajo, siempre a la vista y al
         alcance del pulgar, mientras se recorren los bloques -->
    <div
      v-if="showBar"
      class="semana-hero__bar"
      :class="{ 'semana-hero__bar--pinned': pinned, 'semana-hero__bar--hidden': barHidden }"
      :inert="barHidden ? true : undefined"
    >
      <button
        type="button"
        class="semana-hero__cta"
        :class="{ 'semana-hero__cta--secondary': cta.variant === 'secondary' }"
        :aria-busy="cta.pending"
        @click="onCta"
      >
        <!-- pending (203 C-10): el botón reserva el lugar del ícono y del texto sin mostrarlos -->
        <q-icon
          v-if="cta.startsTraining || cta.pending"
          name="play_arrow"
          size="24px"
          aria-hidden="true"
          :style="cta.pending ? { visibility: 'hidden' } : undefined"
        />
        <span :style="cta.pending ? { visibility: 'hidden' } : undefined">{{ cta.label }}</span>
      </button>
      <!-- Ficha de Aura posada sobre el botón (mismo gesto que el botón de Compartir). Solo si
           entrenar hoy todavía suma: nunca se promete un Aura que no va a llegar. -->
      <AuraPickup
        v-if="showAura"
        class="semana-hero__aura"
        :amount="auraAmount ?? 0"
        :got="false"
      />
    </div>

    <p v-if="restToday" class="semana-hero__rest" role="status">
      Hoy es día de descanso. Nos vemos el lunes.
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import MarqueeText from 'src/components/MarqueeText.vue'
import { FREE_BLOCKS_ENABLED } from 'src/config/featureFlags'
import AuraPickup from 'src/modules/share/components/AuraPickup.vue'
import type { WeekDay } from '../../types/session'
import { sessionTitle } from '../../utils/blockMeta'
import { resolveSemanaCta } from '../../utils/semanaCta'
import { dayKicker } from '../../utils/weekLabels'

// Fase 197 D-03: título del día y CTA, con los estados de `resolveSemanaCta`.
// Reforma de Entrenar (2026-12): el botón dejó la mitad derecha del título (lejos del pulgar y se
// iba con el scroll) y pasó a una barra pegada abajo, a todo el ancho. Es el ÚNICO punto de entrada
// al reproductor: la sesión se entrena completa, no se entra por bloque.
// Título y kicker en una línea con desplazamiento si no entran (item 6, 2026-10-21).
// Los CTA que arrancan a entrenar (`startsTraining`) llevan el ícono de play.
const props = withDefaults(
  defineProps<{
    /** Día elegido en la tira */
    day: WeekDay | undefined
    /** Hoy en la zona de la sede */
    today: string
    /** null: todavía no se leyó el progreso local (el botón de hoy reserva su lugar, 203 C-10) */
    hasProgress: boolean | null
    /** Aura que suma entrenar hoy. null = no mostrar la ficha (hoy ya no suma, o sin Aura) */
    auraAmount?: number | null
    /** La hoja de una zona está abierta: la barra se esconde para no taparla */
    barHidden?: boolean
    /** false: la barra queda en su lugar, sin pegarse abajo (la vidriera, que no es interactiva) */
    pinned?: boolean
  }>(),
  {
    auraAmount: null,
    barHidden: false,
    pinned: true,
  },
)

const emit = defineEmits<{
  start: [date: string]
  summary: []
  'go-libre': []
}>()

const title = computed(() => {
  const session = props.day?.session
  return (session ? sessionTitle(session) : '') || 'Sin plani'
})

// Hoy es domingo: día de descanso (el chip del domingo tampoco se puede elegir)
const restToday = computed(() => props.day?.dayOfWeek === 0 && props.day.date === props.today)

const cta = computed(() =>
  resolveSemanaCta({
    date: props.day?.date ?? props.today,
    today: props.today,
    hasSession: !!props.day?.session,
    isSunday: props.day?.dayOfWeek === 0,
    completed: props.day?.state === 'completed',
    hasProgress: props.hasProgress,
    libreEnabled: FREE_BLOCKS_ENABLED,
  }),
)

// La barra existe solo cuando hay algo para hacer: empezar, continuar o ver el resumen
const showBar = computed(() => cta.value.showButton && cta.value.variant !== 'unavailable')

// Estados sin acción ("Disponible el viernes", "Todavía sin plani"): un dato al lado del título
const note = computed(() =>
  cta.value.showButton && cta.value.variant === 'unavailable' ? cta.value.label : null,
)

const isFuture = computed(() => (props.day?.date ?? props.today) > props.today)

const showAura = computed(
  () => cta.value.startsTraining && props.auraAmount !== null && props.auraAmount > 0,
)

function onCta(): void {
  const date = props.day?.date
  if (!date || cta.value.pending) return
  switch (cta.value.action) {
    case 'start':
      emit('start', date)
      break
    case 'summary':
      emit('summary')
      break
    case 'libre':
      emit('go-libre')
      break
    default:
      break
  }
}
</script>

<style scoped lang="scss">
@import 'src/css/brand';
@import 'src/css/premium-card';

.semana-hero {
  position: relative;
  display: flex;
  flex-direction: column;

  &__body {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  // Domingo de hoy: contenido desenfocado y mensaje encima (sin botón)
  &--rest &__body {
    min-height: 180px;
    filter: blur(6px);
    opacity: 0.7;
    pointer-events: none;
    user-select: none;
  }

  &__rest {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    margin: 0;
    padding: 0 24px;
    font-family: 'Montserrat', sans-serif;
    font-weight: 700;
    font-size: 20px;
    line-height: 1.3;
    text-align: center;
    color: $pd-ink;
  }

  &__head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 12px;
  }

  &__text {
    flex: 1;
    min-width: 0;
  }

  &__kicker {
    @include pd-kicker-light;
  }

  // Hasta dos líneas partiendo en palabras; si igual no entra, una línea que se desplaza (MarqueeText)
  &__title {
    margin: 2px 0 0;
    font-family: 'Montserrat', sans-serif;
    font-weight: 700;
    font-size: 28px;
    line-height: 1.1;
    color: $pd-ink;
  }

  &__done {
    @include pd-chip-done;
    flex: none;
    margin-bottom: 2px;
  }

  // Dato del día sin acción: plano, sin sombra ni forma de botón
  &__note {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 4px;
    height: 28px;
    margin-bottom: 2px;
    padding: 0 10px;
    border-radius: 999px;
    background: $pd-unavailable-bg;
    font-family: 'Geologica', sans-serif;
    font-weight: 600;
    font-size: 12.5px;
    color: $pd-ink-2;
    white-space: nowrap;
  }

  &__link {
    align-self: center;
    min-height: 44px;
    padding: 0 8px;
    border: 0;
    background: none;
    color: $pd-kicker-ink;
    font-family: 'Geologica', sans-serif;
    font-weight: 600;
    font-size: 13px;
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
  }

  &__hint {
    margin: -4px 0 0;
    font-size: 13px;
    color: $pd-ink-2;
  }

  // Barra del botón. El degradé de arriba deja ver que las tarjetas siguen por debajo.
  // `--semana-pad-bottom` es el padding inferior de quien la contiene (SemanaTab): la barra lo
  // ocupa, así al llegar al final queda a la misma altura que mientras se recorre la página.
  &__bar {
    position: relative;
    z-index: 2;
    margin-bottom: calc(-1 * var(--semana-pad-bottom, 0px));
    padding: 24px 0 14px;
    background: linear-gradient(180deg, rgba($brand-cream, 0), $brand-cream 20px);
    transition: opacity 0.15s;

    // Pegada arriba de la barra de pestañas (`--mobile-tabs-height` vale 0 en escritorio)
    &--pinned {
      position: sticky;
      bottom: var(--mobile-tabs-height, 0px);
    }

    &--hidden {
      opacity: 0;
      pointer-events: none;
    }
  }

  // Botón de 58 px a todo el ancho: el texto dice qué va a pasar y entra en una línea
  &__cta {
    @include pd-cta(58px);
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    border-radius: 16px;
    font-family: 'Montserrat', sans-serif;
    font-weight: 700;
    font-size: 17px;
    letter-spacing: 0.2px;
    line-height: 1.2;
    text-align: center;

    &--secondary {
      @include pd-cta-secondary-light;
    }

    &:focus-visible {
      outline: 2px solid $pd-ink;
      outline-offset: 2px;
    }
  }

  // La ficha se posa sobre el borde de arriba del botón, a la derecha (fuera del botón: no le
  // saca lugar al texto)
  &__aura {
    position: absolute;
    right: 12px;
    bottom: 58px;
    z-index: 1;
  }
}

@include pd-sheen-keyframes;
</style>
