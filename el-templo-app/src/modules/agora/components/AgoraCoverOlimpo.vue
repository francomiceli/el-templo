<!-- Sketch 048 (variante D, "El marcador elegido"): la tarjeta del Olimpo de la portada de Ágora. Material
     terracota premium, el mismo de la tarjeta de planes de Oráculo (`pd-frame-terracota`, `pd-card-terracota`,
     `pd-line-terracota`). Toda la tarjeta es UN solo botón (el "Ver más" de adentro es un dibujo, como en la guía
     de Oráculo); sin botón (menores) es una sección quieta. Presentacional: recibe lo que arma `buildAgoraCover` y
     avisa con `open`. No pide datos, no navega y no calcula nada. Sin medir la pantalla con código: los tamaños
     salen del CSS (en iPhone medir y escribir estado puede colgar la app). -->
<template>
  <component
    :is="interactive ? 'button' : 'section'"
    class="agora-cover"
    :class="{ 'agora-cover--tall': tall }"
    :type="interactive ? 'button' : undefined"
    :aria-label="view.aria"
    @click="onClick"
  >
    <span class="agora-cover__card">
      <svg class="agora-cover__relief" viewBox="0 0 200 200" aria-hidden="true">
        <g
          fill="none"
          stroke="#fff2de"
          stroke-width="5"
          stroke-linejoin="round"
          stroke-linecap="round"
        >
          <template v-if="view.kind === 'board' && view.leader">
            <path d="M100 178c-44-8-70-42-66-92" />
            <path d="M100 178c44-8 70-42 66-92" />
            <path d="M40 122c-14-2-24-10-28-22 14-2 24 4 30 14" />
            <path d="M36 92c-12-6-18-16-18-30 13 2 22 10 24 22" />
            <path d="M44 64c-8-10-10-22-4-34 11 6 16 16 14 28" />
            <path d="M160 122c14-2 24-10 28-22-14-2-24 4-30 14" />
            <path d="M164 92c12-6 18-16 18-30-13 2-22 10-24 22" />
            <path d="M156 64c8-10 10-22 4-34-11 6-16 16-14 28" />
          </template>
          <template v-else>
            <path d="M18 74 L100 28 L182 74 Z" />
            <path d="M26 90 H174" />
            <path d="M44 104 V170 M82 104 V170 M118 104 V170 M156 104 V170" />
            <path d="M20 186 H180" />
          </template>
        </g>
      </svg>

      <span class="agora-cover__kicker" aria-hidden="true">{{ AGORA_COPY.olimpoTitle }}</span>
      <span class="agora-cover__ttl" aria-hidden="true">{{ view.title }}</span>

      <template v-if="view.kind === 'board'">
        <span
          v-if="view.auraText !== null"
          class="agora-cover__num"
          :class="{ 'agora-cover__num--none': view.auraMuted }"
          aria-hidden="true"
          >{{ view.auraText }}<i class="agora-cover__spark">✦</i></span
        >
        <span v-if="view.head || view.sub.length > 0" class="agora-cover__txt" aria-hidden="true">
          <b v-if="view.head">{{ view.head }}</b
          ><template v-if="view.head && view.sub.length > 0">{{ ' ' }}</template
          ><template v-for="(part, i) in view.sub" :key="i">
            <b v-if="part.strong">{{ part.text }}</b
            ><template v-else>{{ part.text }}</template>
          </template>
        </span>

        <span class="agora-cover__grow" />
        <span class="agora-cover__lbl" aria-hidden="true">{{ view.topLabel }}</span>
        <span class="agora-cover__three" aria-hidden="true">
          <span
            v-for="(place, i) in view.places"
            :key="i"
            class="agora-cover__one"
            :class="{ 'agora-cover__one--me': !place.empty && place.isMe }"
          >
            <template v-if="place.empty">
              <span class="agora-cover__void" :style="voidStyle" />
              <span class="agora-cover__n"
                ><small>{{ place.rankText }}</small
                >{{ AGORA_COVER_COPY.emptyPlace }}</span
              >
            </template>
            <template v-else>
              <span v-if="place.group" class="agora-cover__faces">
                <MemberAvatar
                  v-for="(face, f) in place.faces"
                  :key="f"
                  :size="28"
                  tone="ivory"
                  :url="face.photoUrl"
                  :first-name="face.firstName"
                  :last-initial="face.lastInitial"
                />
              </span>
              <MemberAvatar
                v-else
                :size="faceSize"
                tone="ivory"
                :url="place.faces[0]?.photoUrl ?? null"
                :first-name="place.faces[0]?.firstName ?? null"
                :last-initial="place.faces[0]?.lastInitial ?? null"
              />
              <span class="agora-cover__n"
                ><small>{{ place.rankText }}</small
                >{{ place.name }}</span
              >
              <span class="agora-cover__a">{{ place.auraText }}<i class="agora-cover__spark">✦</i></span>
            </template>
          </span>
        </span>
      </template>

      <template v-else>
        <span class="agora-cover__txt" aria-hidden="true">{{ view.body }}</span>
        <span class="agora-cover__grow" />
      </template>

      <span v-if="view.cta" class="agora-cover__cta" aria-hidden="true">{{ view.cta }}</span>
    </span>
  </component>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import MemberAvatar from 'src/components/MemberAvatar.vue'
import { AGORA_COPY, AGORA_COVER_COPY } from 'src/constants/agora-copy'
import type { AgoraCoverView } from 'src/utils/agora-cover'

const props = defineProps<{
  view: AgoraCoverView
  /** Sin encuentro debajo la tarjeta crece: el número y las caras crecen con ella (no queda un hueco). */
  tall: boolean
}>()

const emit = defineEmits<{
  /** Se tocó la tarjeta: abre el Olimpo, el Perfil o los planes según `action` (el cartel manda cuál). */
  open: [action: 'olimpo' | 'perfil' | 'planes']
}>()

// El cartel de un menor no tiene botón: ni la tarjeta se toca.
const interactive = computed(() => props.view.kind === 'board' || props.view.action !== null)

// Los tamaños de avatar válidos de `MemberAvatar` son fijos: 40 normal, 52 con la tarjeta grande.
const faceSize = computed(() => (props.tall ? 52 : 40))
// El lugar vacío mide lo mismo que la cara.
const voidStyle = computed(() => ({ width: `${faceSize.value}px`, height: `${faceSize.value}px` }))

function onClick(): void {
  const view = props.view
  if (view.kind === 'board') emit('open', 'olimpo')
  else if (view.action) emit('open', view.action)
}
</script>

<style scoped lang="scss">
@import 'src/css/quasar.variables.scss';
@import 'src/css/brand';
@import 'src/css/premium-card';

@keyframes agora-cover-rise {
  from {
    transform: translateY(16px);
    opacity: 0;
  }

  to {
    transform: none;
    opacity: 1;
  }
}

// El marco con borde degradé quieto (`pd-frame` + `pd-frame-terracota`) es el botón; la tarjeta lo tapa
// salvo 1.5 px. Crece para llenar la pantalla cuando sobra alto y nunca se achica por debajo de su contenido.
.agora-cover {
  @include pd-frame;
  @include pd-frame-terracota;
  display: flex;
  flex: 1 0 auto;
  margin: 0;
  border: 0;
  box-shadow: 0 10px 24px rgba(44, 35, 24, 0.2);
  color: inherit;
  font: inherit;
  text-align: left;
  -webkit-tap-highlight-color: transparent;

  &:is(button) {
    cursor: pointer;
  }

  &:focus-visible {
    outline: 2px solid $pd-terra-text-strong;
    outline-offset: 3px;
  }

  &__card {
    @include pd-card;
    @include pd-card-terracota;
    display: flex;
    flex: 1;
    flex-direction: column;
    padding: 18px 18px 16px;

    // Un brillo suave arriba a la derecha.
    &::before {
      content: '';
      position: absolute;
      inset: 0;
      z-index: -2;
      background: radial-gradient(110% 70% at 90% 0%, rgba(255, 242, 222, 0.14), transparent 60%);
    }

    // La línea luminosa de abajo (`pd-line` + `pd-line-terracota`).
    &::after {
      content: '';
      @include pd-line;
      @include pd-line-terracota;
    }
  }

  // El dibujo de fondo: el templo, o el laurel si va primero. Decoración, no se toca ni se lee.
  &__relief {
    position: absolute;
    z-index: -1;
    top: 4px;
    right: -28px;
    width: 190px;
    height: 190px;
    opacity: 0.16;
    pointer-events: none;
  }

  // Rótulo, título y texto: los tamaños y pesos de `guia-home__kicker`, `__ttl` y `__txt`.
  &__kicker {
    display: block;
    font-family: 'Montserrat', sans-serif;
    font-weight: 800;
    font-size: 12px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: $pd-terra-text;
  }

  &__ttl {
    display: block;
    margin-top: 6px;
    font-family: 'Montserrat', sans-serif;
    font-weight: 700;
    font-size: 22px;
    line-height: 1.2;
    letter-spacing: -0.01em;
    color: $pd-terra-text-strong;
  }

  // El Aura del mes: el único dorado de la tarjeta (el dorado es solo Aura).
  &__num {
    display: flex;
    align-items: flex-start;
    margin: 6px 0 0 -3px;
    font-family: 'Montserrat', sans-serif;
    font-weight: 800;
    font-size: 64px;
    line-height: 0.96;
    letter-spacing: -0.05em;
    color: $pd-gold-bright;
    text-shadow:
      0 3px 0 rgba(60, 28, 12, 0.35),
      0 10px 24px rgba(60, 28, 12, 0.35);
    font-variant-numeric: tabular-nums;

    // Todo el movimiento va acá: con "reducir movimiento" el número aparece quieto.
    @media (prefers-reduced-motion: no-preference) {
      animation: agora-cover-rise 0.55s cubic-bezier(0.2, 0.7, 0.2, 1) 0.1s both;
    }

    @media (min-width: 390px) {
      font-size: 68px;
    }

    // Sin Aura todavía: el cero va atenuado.
    &--none {
      color: rgba(246, 236, 221, 0.5);
      text-shadow: none;
    }
  }

  &__spark {
    margin: 0.12em 0 0 0.08em;
    font-style: normal;
    font-size: 0.34em;
    line-height: 1;
    letter-spacing: 0;
    color: $pd-gold-bright;
  }

  &__txt {
    display: block;
    margin-top: 8px;
    font-family: 'Geologica', sans-serif;
    font-size: 14.5px;
    line-height: 1.45;
    color: $pd-terra-text;

    b {
      font-weight: 600;
      color: $pd-terra-text-strong;
    }
  }

  &__grow {
    flex: 1;
    min-height: 8px;
  }

  // "Este mes en Mario Bravo" con un filete que se apaga hacia la derecha.
  &__lbl {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 0 0 8px;
    font-family: 'Montserrat', sans-serif;
    font-weight: 800;
    font-size: 11px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: $pd-terra-text;
    white-space: nowrap;

    &::after {
      content: '';
      flex: 1;
      height: 1px;
      background: linear-gradient(90deg, rgba(246, 220, 192, 0.6), rgba(246, 220, 192, 0.08));
    }
  }

  &__three {
    display: flex;
    gap: 6px;
  }

  &__one {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 2px;
    align-items: flex-start;
    min-width: 0;

    // Foto o iniciales (marfil con terracota: el terracota de siempre se pierde contra la tarjeta).
    :deep(.member-avatar) {
      margin-bottom: 5px;
      box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.55);
    }

    &--me :deep(.member-avatar) {
      box-shadow:
        0 0 0 2px #fff,
        0 0 0 4px rgba(255, 255, 255, 0.35);
    }
  }

  // Un puesto que comparten muchos: hasta tres caras superpuestas.
  &__faces {
    display: flex;
    align-items: center;
    margin-bottom: 5px;

    :deep(.member-avatar) {
      margin-bottom: 0;
      box-shadow: 0 0 0 2px #8a4f31;
    }

    :deep(.member-avatar + .member-avatar) {
      margin-left: -8px;
    }
  }

  &__void {
    display: block;
    margin-bottom: 5px;
    border: 1.5px dashed rgba(246, 236, 221, 0.55);
    border-radius: 50%;
  }

  &__n {
    max-width: 100%;
    font-family: 'Geologica', sans-serif;
    font-weight: 600;
    font-size: 13px;
    line-height: 1.2;
    color: $pd-terra-text-strong;

    small {
      margin-right: 5px;
      font-family: 'Cinzel', serif;
      font-weight: 700;
      font-size: 11px;
      color: $pd-terra-text;
    }
  }

  &__a {
    display: flex;
    align-items: baseline;
    font-family: 'Montserrat', sans-serif;
    font-weight: 800;
    font-size: 15px;
    line-height: 1.1;
    color: $pd-gold-bright;
    white-space: nowrap;

    .agora-cover__spark {
      margin: 0 0 0 0.2em;
      font-size: 0.8em;
    }
  }

  // "Ver más": un dibujo, toda la tarjeta es el botón. Crema sobre terracota, como el de la tarjeta de planes
  // de Oráculo, a 46 de alto y a la izquierda, sin destello.
  &__cta {
    display: inline-flex;
    align-items: center;
    align-self: flex-start;
    justify-content: center;
    box-sizing: border-box;
    min-height: 46px;
    margin-top: 12px;
    padding: 0 20px;
    border-radius: 10px;
    background: $pd-terra-btn-bg;
    color: $pd-btn-b;
    font-family: 'Geologica', sans-serif;
    font-weight: 600;
    font-size: 15px;
    letter-spacing: 0.3px;
    box-shadow: 0 4px 14px rgba(60, 28, 12, 0.3);
  }

  // Sin encuentro debajo la tarjeta crece: el número, el texto y las caras crecen con ella.
  &--tall &__num {
    margin-top: 12px;
    font-size: 104px;
  }

  &--tall &__txt {
    margin-top: 12px;
    font-size: 15.5px;
  }

  &--tall &__n {
    font-size: 14px;
  }

  &--tall &__cta {
    margin-top: 16px;
  }

  // Teléfonos angostos (360): el botón de anotarse de la tarjeta de abajo baja a un renglón propio y la pantalla
  // quedaría 30 px más larga que el teléfono; se aprieta el aire y el número para que entre entera sin desplazar.
  @media (max-width: 389px) {
    &__card {
      padding: 16px 16px 14px;
    }

    &__num {
      margin-top: 4px;
      font-size: 56px;
    }

    &__txt {
      margin-top: 6px;
    }

    &__cta {
      min-height: 44px;
      margin-top: 10px;
    }
  }

  // Teléfonos altos y anchos (412 × 915): más aire y el número más grande.
  @media (min-width: 412px) and (min-height: 860px) {
    &__card {
      padding: 22px 20px 20px;
    }

    &__relief {
      width: 230px;
      height: 230px;
    }

    &__num {
      margin-top: 12px;
      font-size: 104px;
    }

    &__txt {
      margin-top: 12px;
      font-size: 15.5px;
    }

    &__cta {
      margin-top: 16px;
    }

    &--tall &__num {
      font-size: 128px;
    }
  }
}
</style>
