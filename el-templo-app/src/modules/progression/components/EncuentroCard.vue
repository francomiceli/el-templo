<!-- Fase 219 (plan 10, D-20, D-23): tarjeta "Próximo encuentro" de Mi Templo (variante A, "La plaza").
     Presentacional: recibe el encuentro y lo pinta con el modelo de vista de `encuentro-view.ts`. No
     habla con la API ni con stores: avisa con eventos (`open`, `attend`, `reserve`), así la fase 221 la
     reusa. Todo texto sale de `ENCUENTROS_COPY` y sus funciones (D-25). Sin azul; el dorado se usa solo
     en el Aura de fondo del pie (fase 220.1, D-09): la tarjeta de Ágora (fase 221, D-11) lo hereda.
     Fase 221: dos props para Ágora (`context`, `isNew`). La etiqueta de Aura de la primera línea no
     existe: el Aura va de fondo en 'Asisto' (220.1). -->
<template>
  <article
    class="enc-card"
    :class="{ 'enc-card--cancelled': state === 'cancelado' }"
    role="link"
    tabindex="0"
    @click="emit('open')"
    @keydown.enter.self="emit('open')"
  >
    <div
      v-if="notice"
      class="enc-card__notice"
      :class="`enc-card__notice--${notice.kind}`"
      role="status"
    >
      <q-icon :name="notice.icon" size="18px" aria-hidden="true" />
      <span>{{ notice.title }}</span>
    </div>

    <div class="enc-card__head">
      <span class="enc-card__lead">
        <span class="enc-card__kicker">{{ kicker }}</span>
        <template v-if="isNew">
          <NoveltyDot />
          <span class="enc-card__new" aria-hidden="true">{{ AGORA_COPY.newLabel }}</span>
        </template>
      </span>
      <template v-if="context === 'mi-templo'">
        <span v-if="encuentro.groupSize >= 2" class="enc-card__when">
          <q-icon name="date_range" size="16px" aria-hidden="true" />
          {{ datesCountLabel(encuentro.groupSize) }}
        </span>
        <span v-else class="enc-card__when">{{ distance }}</span>
      </template>
    </div>

    <div class="enc-card__body">
      <div class="enc-card__thumb">
        <EncuentroCover :cover="encuentro.cover" />
        <div class="enc-card__badge" role="img" :aria-label="dateAria">
          <span class="enc-card__badge-month" aria-hidden="true">{{ badge.month }}</span>
          <span class="enc-card__badge-day" aria-hidden="true">{{ badge.day }}</span>
        </div>
      </div>

      <div class="enc-card__info">
        <h3 class="enc-card__title">{{ encuentro.title }}</h3>
        <p class="enc-card__date">{{ dateLine }}</p>
        <p v-if="previousPlace || placeName" class="enc-card__place">
          <q-icon name="place" size="16px" aria-hidden="true" />
          <span v-if="previousPlace" class="enc-card__place-old">{{ previousPlace }}</span>
          <span v-if="placeName" class="enc-card__place-name">{{ placeName }}</span>
        </p>
      </div>
    </div>

    <div class="enc-card__foot" :class="{ 'enc-card__foot--aura': auraBackdrop !== null }">
      <span v-if="faces.length > 0" class="enc-card__faces" aria-hidden="true">
        <span v-for="(face, i) in faces" :key="i" class="enc-card__face">
          <MemberAvatar
            :size="28"
            :url="face.photoUrl"
            :first-name="face.firstName"
            :last-initial="face.lastInitial"
          />
        </span>
      </span>

      <div class="enc-card__counter" aria-live="polite">
        <span v-if="counter.main || counter.suffix" class="enc-card__counter-line">
          <strong v-if="counter.main" class="enc-card__counter-main">{{ counter.main }}</strong>
          <span v-if="counter.suffix" class="enc-card__counter-suffix">{{ counter.suffix }}</span>
        </span>
        <span v-if="counter.waitLine" class="enc-card__counter-wait">{{ counter.waitLine }}</span>
      </div>

      <span v-if="auraBackdrop !== null" class="enc-card__aura" aria-hidden="true">
        <span class="enc-card__aura-num"
          >+{{ auraBackdrop }}<span class="enc-card__aura-spark">✦</span></span
        >
      </span>

      <q-btn
        v-if="state === 'asisto'"
        unelevated
        no-caps
        class="enc-card__cta"
        :label="ENCUENTROS_COPY.attend"
        :aria-label="auraBackdrop !== null ? attendWithAura(auraBackdrop) : undefined"
        :loading="busy"
        @click.stop="emit('attend', false)"
      />
      <q-btn
        v-else-if="state === 'lleno'"
        unelevated
        no-caps
        class="enc-card__cta enc-card__cta--secondary"
        :label="ENCUENTROS_COPY.waitlistCard"
        :loading="busy"
        @click.stop="emit('attend', true)"
      />
      <q-btn
        v-else-if="state === 'reservar'"
        unelevated
        no-caps
        class="enc-card__cta"
        :label="ENCUENTROS_COPY.reserve"
        icon-right="arrow_forward"
        @click.stop="emit('reserve')"
      />
      <span v-else-if="state === 'vas'" class="enc-card__pill enc-card__pill--done">
        <q-icon name="check_circle" size="18px" aria-hidden="true" />
        {{ ENCUENTROS_COPY.going }}
      </span>
      <span v-else-if="state === 'reservado'" class="enc-card__pill enc-card__pill--done">
        <q-icon name="check_circle" size="18px" aria-hidden="true" />
        {{ ENCUENTROS_COPY.reserved }}
      </span>
      <span v-else-if="state === 'espera'" class="enc-card__pill enc-card__pill--wait">
        <q-icon name="hourglass_top" size="18px" aria-hidden="true" />
        {{ waitText }}
      </span>
    </div>
  </article>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import EncuentroCover from 'src/components/EncuentroCover.vue'
import MemberAvatar from 'src/components/MemberAvatar.vue'
import NoveltyDot from 'src/components/NoveltyDot.vue'
import { AGORA_COPY } from 'src/constants/agora-copy'
import {
  ENCUENTROS_COPY,
  attendWithAura,
  datesCountLabel,
  waitPositionLabel,
} from 'src/constants/encuentros-copy'
import {
  asistoAuraBackdrop,
  cardDateLine,
  cardFaceCount,
  changeNotice,
  dateBadge,
  encuentroCtaState,
  goingCounter,
  longDateEs,
  relativeFutureLabel,
} from 'src/utils/encuentro-view'
import type { MemberEncuentro } from 'src/types/encuentros'

const props = withDefaults(
  defineProps<{
    encuentro: MemberEncuentro
    /** "Próximo encuentro" (el de la tarjeta de Mi Templo) o la distancia ("En 7 días") en Ágora. */
    kicker: string
    /** Reloj de la página (para "en 23 días"). */
    now: Date
    /** Hay un pedido en curso: el botón queda en `:loading`. */
    busy: boolean
    /** Dónde se dibuja: en Ágora la distancia es el rótulo y a la derecha no va ni distancia ni "N fechas". */
    context?: 'mi-templo' | 'agora'
    /** Encuentro que el alumno todavía no vio: punto de novedad y la palabra "Nuevo" al lado del rótulo. */
    isNew?: boolean
  }>(),
  { context: 'mi-templo', isNew: false },
)

const emit = defineEmits<{
  open: []
  attend: [waitlist: boolean]
  reserve: []
}>()

const state = computed(() => encuentroCtaState(props.encuentro))
const auraBackdrop = computed(() => asistoAuraBackdrop(props.encuentro))
const notice = computed(() => changeNotice(props.encuentro))
const counter = computed(() => goingCounter(props.encuentro))
const faces = computed(() =>
  props.encuentro.faces.slice(0, cardFaceCount(props.encuentro, state.value)),
)
const badge = computed(() => dateBadge(props.encuentro.date))
const dateAria = computed(() => longDateEs(props.encuentro.date))
const dateLine = computed(() => cardDateLine(props.encuentro.date, props.encuentro.startTime))
const distance = computed(() =>
  relativeFutureLabel(props.encuentro.date, props.now, props.encuentro.timezone),
)
const placeName = computed(() => props.encuentro.place.name.trim())
// El lugar anterior (tachado) solo acompaña a un aviso de cambio, nunca a una cancelación.
const previousPlace = computed(() =>
  notice.value?.kind === 'cambio' ? (props.encuentro.place.previousName?.trim() ?? '') : '',
)
const waitText = computed(() => {
  const position = props.encuentro.viewer.waitlistPosition
  return position === null ? ENCUENTROS_COPY.chipWaiting : waitPositionLabel(position)
})
</script>

<style scoped lang="scss">
@import 'src/css/quasar.variables.scss';
@import 'src/css/brand';
@import 'src/css/premium-card';

// Valores del UI-SPEC de la fase 219 sin variable propia en la app.
$card-line: #e5dbcd;
$struck: #6b6459; // 5.8:1 sobre blanco
$notice-change-bg: #fff7ea;
$notice-change-line: #ecd9b8;
$notice-cancel-bg: #f8e9e7;
$notice-cancel-line: #ecc9c5;

.enc-card {
  position: relative;
  // Columna: en una fila de tarjetas (Ágora) todas miden el alto de la más alta y el cuerpo se estira.
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background-color: #fff;
  border: 1px solid $card-line;
  border-radius: 16px;
  box-shadow: 0 6px 18px rgba($primary, 0.1);
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid $primary;
    outline-offset: 2px;
  }

  // ── Aviso de cambio o cancelación (solo para quien puso "Asisto") ──
  &__notice {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 16px;
    font-size: 13px;
    font-weight: 600;
    line-height: 20px;

    &--cambio {
      background: $notice-change-bg;
      color: $pd-kicker-ink;
      border-bottom: 1px solid $notice-change-line;
    }

    &--cancelado {
      background: $notice-cancel-bg;
      color: $pd-neg-title;
      border-bottom: 1px solid $notice-cancel-line;
    }
  }

  // ── Encabezado ──
  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 12px 16px 0;
  }

  // Rótulo y, si el encuentro es nuevo, el punto y la palabra "Nuevo": van juntos a la izquierda.
  &__lead {
    display: inline-flex;
    align-items: center;
    min-width: 0;
  }

  &__kicker {
    @include mt-block-title;
    line-height: 16px;
  }

  // El punto (NoveltyDot) trae su margen izquierdo de 8 px: la palabra va a 4 px de él.
  &__new {
    margin-left: 4px;
    font-family: 'Montserrat', sans-serif;
    font-size: 13px;
    font-weight: 700;
    line-height: 16px;
    color: $pd-ink;
    white-space: nowrap;
  }

  &__when {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 13px;
    font-weight: 400;
    line-height: 16px;
    color: $info;
  }

  // ── Cuerpo: miniatura + datos ──
  &__body {
    flex: 1;
    display: flex;
    gap: 12px;
    padding: 8px 16px 12px;
  }

  &__thumb {
    position: relative;
    flex-shrink: 0;
    width: 80px;
    height: 80px;
    border-radius: 12px;
    overflow: hidden;
    background-color: $pd-surface;
  }

  &__badge {
    position: absolute;
    top: 8px;
    left: 8px;
    min-width: 44px;
    overflow: hidden;
    border-radius: 8px;
    background: #fff;
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.25);
    text-align: center;
  }

  &__badge-month {
    display: block;
    padding: 0 4px;
    background: $pd-terra-ink;
    color: #fff;
    font-size: 13px;
    font-weight: 700;
    line-height: 18px;
    text-transform: uppercase;
  }

  &__badge-day {
    display: block;
    color: $pd-ink;
    font-size: 15px;
    font-weight: 700;
    line-height: 22px;
  }

  &__info {
    flex: 1;
    min-width: 0;
  }

  &__title {
    margin: 0;
    font-size: 18px;
    font-weight: 700;
    line-height: 1.25;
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
    font-size: 13px;
    line-height: 18px;
    color: $pd-ink-2;
  }

  &__place {
    display: flex;
    align-items: center;
    gap: 4px;
    margin: 2px 0 0;
    font-size: 13px;
    line-height: 18px;
    color: $pd-ink-2;
    min-width: 0;

    .q-icon {
      flex-shrink: 0;
      color: $pd-terra-ink;
    }
  }

  &__place-old {
    flex-shrink: 0;
    max-width: 45%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    text-decoration: line-through;
    color: $struck;
  }

  &__place-name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  // ── Pie: caras, contador y botón ──
  &__foot {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 64px;
    padding: 8px 12px 12px 16px;
    border-top: 1px solid $pd-light-line-soft;
  }

  &__faces {
    display: flex;
    flex-shrink: 0;
  }

  // Aro blanco de 2px y superposición de −8.
  &__face {
    display: inline-flex;
    border-radius: 50%;
    box-shadow: 0 0 0 2px #fff;

    & + & {
      margin-left: -8px;
    }
  }

  &__counter {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    font-size: 13px;
    line-height: 18px;
    color: $pd-ink-2;
  }

  &__counter-main {
    font-size: 15px;
    font-weight: 700;
    color: $pd-ink;
  }

  &__counter-suffix {
    margin-left: 4px;
  }

  &__counter-wait {
    font-size: 13px;
  }

  // Fase 220.1 (D-09, UI-SPEC §1): el Aura de fondo. Único uso del dorado en la tarjeta. Decorativo
  // (aria-hidden): el dato va en el nombre del botón. Si el número no entra al lado del contador, salta a
  // un segundo renglón que queda fuera de la vista: nunca se dibuja debajo del texto y no se mide nada
  // desde JavaScript (DP-11).
  &__foot--aura {
    background: linear-gradient(90deg, #fff 30%, $pd-gold-tint 100%);
    overflow: hidden;
  }

  // Con el fondo, el contador deja de estirarse: el lugar que sobra es de la caja del número.
  &__foot--aura &__counter {
    flex: 0 1 auto;
  }

  // La caja toma el lugar que sobra, con alto fijo. El puntal (::before) ocupa el primer renglón; si el
  // número no entra a su lado pasa al segundo renglón, que empieza a los 64 px y queda recortado.
  // Márgenes negativos: compensan el relleno del pie (no lo agranda) y dejan que el botón la pise 4 px.
  &__aura {
    flex: 1 1 0;
    min-width: 0;
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    align-items: center;
    align-content: flex-start;
    height: 64px;
    margin: -8px -16px -12px 0;
    overflow: hidden;
    pointer-events: none;

    &::before {
      content: '';
      flex: none;
      width: 0;
      height: 64px;
    }
  }

  &__aura-num {
    flex: none;
    display: flex;
    align-items: flex-start;
    font-family: 'Montserrat', sans-serif;
    font-weight: 800;
    font-size: 40px;
    line-height: 1;
    letter-spacing: -0.05em;
    color: $pd-aura-spark;
    opacity: 0.5;
    white-space: nowrap;
    user-select: none;
  }

  &__aura-spark {
    font-size: 14px;
    letter-spacing: 0;
    margin: 3px 0 0 3px;
  }

  // Tamaño por ancho de pantalla, mobile-first: hasta 374 px vale lo de arriba (40 px y chispa de 14).
  @media (min-width: 375px) {
    &__aura-num {
      font-size: 48px;
    }

    &__aura-spark {
      font-size: 18px;
      margin-top: 4px;
    }
  }

  @media (min-width: 430px) {
    &__aura-num {
      font-size: 60px;
    }

    &__aura-spark {
      font-size: 22px;
      margin-top: 6px;
    }
  }

  &__cta {
    @include pd-cta(44px);
    flex-shrink: 0;
    width: auto;
    min-width: 96px;

    &--secondary {
      @include pd-cta-secondary-light;
    }
  }

  &__pill {
    display: inline-flex;
    flex-shrink: 0;
    align-items: center;
    gap: 6px;
    min-height: 44px;
    padding: 0 16px;
    border-radius: 10px;
    font-size: 14px;
    font-weight: 600;

    &--done {
      background: $pd-sage-tint;
      color: $pd-sage;
    }

    // Lista de espera: arena, nunca dorado (el dorado es solo Aura).
    &--wait {
      background: $pd-sand;
      color: $pd-ink-2;

      .q-icon {
        color: $pd-terra-ink;
      }
    }
  }

  // ── Cancelado: sin opacidad, todo en gris sólido ──
  &--cancelled &__title {
    text-decoration: line-through;
  }

  &--cancelled &__title,
  &--cancelled &__date,
  &--cancelled &__place,
  &--cancelled &__counter,
  &--cancelled &__counter-main {
    color: $struck;
  }

  &--cancelled &__thumb {
    filter: grayscale(1);
  }
}

@include pd-sheen-keyframes;
</style>
