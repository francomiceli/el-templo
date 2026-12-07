<!-- Fase 219 (plan 10, D-20, D-23): tarjeta "Próximo encuentro" de Mi Templo (variante A, "La plaza").
     Presentacional: recibe el encuentro y lo pinta con el modelo de vista de `encuentro-view.ts`. No
     habla con la API ni con stores: avisa con eventos (`open`, `attend`, `reserve`), así la fase 221 la
     reusa. Todo texto sale de `ENCUENTROS_COPY` y sus funciones (D-25). Sin azul; el dorado se usa solo
     en la ficha de Aura del botón de anotarse (sketch 047, que reemplazó al "+N" de fondo del pie de la
     220.1): la tarjeta de Ágora (fase 221, D-11) lo hereda. Fase 221: dos props para Ágora (`context`,
     `isNew`; en el aspecto de Mi Templo el punto de novedad va al lado del título). La novedad es solo el
     punto (sketch 050, sin la palabra "Nuevo"). Con `kicker` en `null` (portada de Ágora) la fila del rótulo
     no se dibuja: la página pone el título de la sección. La etiqueta de Aura de la primera línea no
     existe: el Aura va en la ficha del botón. 2026-12-03: la flecha del encabezado se fue; bajo los datos
     va "Ver toda la información" (subrayado). Ya anotado y con un enlace cargado, el botón del enlace
     ocupa el lugar de "Quiero ir" (EncuentroAttend lo revela después del festejo). 2026-12-04: si el admin eligió
     reemplazar "Quiero ir" por el botón del enlace, ese botón (con la ficha de Aura) ya está en su lugar antes de
     anotarse: el pie es el mismo de después, sin saltos. -->
<template>
  <article
    class="enc-card"
    :class="{ 'enc-card--cancelled': state === 'cancelado', 'enc-card--bare': kicker === null }"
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

    <div v-if="kicker !== null" class="enc-card__head">
      <span class="enc-card__lead">
        <span class="enc-card__kicker">{{ kicker }}</span>
        <NoveltyDot v-if="isNew && context === 'agora'" />
      </span>
      <template v-if="context === 'mi-templo'">
        <span v-if="encuentro.groupSize >= 2" class="enc-card__when">
          <q-icon name="date_range" size="16px" aria-hidden="true" />
          {{ datesCountLabel(encuentro.groupSize) }}
        </span>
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
        <div class="enc-card__headline">
          <h3 class="enc-card__title">{{ encuentro.title }}</h3>
          <!-- Sketch 048 y 050: en el aspecto de Mi Templo la novedad es solo el punto, al lado del título
               (sin la palabra "Nuevo": el punto trae su "Novedad" para el lector de pantalla). -->
          <span v-if="isNew && context === 'mi-templo'" class="enc-card__tag">
            <NoveltyDot />
          </span>
        </div>
        <p class="enc-card__date">{{ dateLine }}</p>
        <p v-if="previousPlace || placeName" class="enc-card__place">
          <q-icon name="place" size="16px" aria-hidden="true" />
          <span v-if="previousPlace" class="enc-card__place-old">{{ previousPlace }}</span>
          <span v-if="placeName" class="enc-card__place-name">{{ placeName }}</span>
        </p>
        <!-- La tarjeta entera abre la página del encuentro: este texto lo dice (el toque sube a la tarjeta). -->
        <p class="enc-card__more">{{ ENCUENTROS_COPY.seeAllInfo }}</p>
      </div>
    </div>

    <div
      class="enc-card__foot"
      :class="{ 'enc-card__foot--link': goingLink !== null || replacesLink !== null }"
    >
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

      <!-- Contador y botón: un grupo que normalmente no dibuja caja (`display: contents`); con el botón
           del enlace pasa a ser la pieza del pie que nunca se va (ver `&__foot--link`). -->
      <div class="enc-card__main">
        <div class="enc-card__counter" aria-live="polite">
          <span v-if="counter.main || counter.suffix" class="enc-card__counter-line">
            <strong v-if="counter.main" class="enc-card__counter-main">{{ counter.main }}</strong>
            <span v-if="counter.suffix" class="enc-card__counter-suffix">{{ counter.suffix }}</span>
          </span>
          <span v-if="counter.waitLine" class="enc-card__counter-wait">{{ counter.waitLine }}</span>
        </div>

        <!-- "Quiero ir" y "En lista" son el mismo elemento (el botón y su pastilla): no cambia de ancho al confirmar.
             Con un enlace cargado, ya anotado, en este mismo lugar queda el botón del enlace. -->
        <EncuentroAttend
          v-if="state === 'asisto' || state === 'vas'"
          class="enc-card__attend"
          :link="goingLink"
          :replaces-link="replacesLink"
          :label="goingWord"
          :ariaLabel="ctaAriaLabel"
          :aura="auraBackdrop"
          :earned="encuentro.viewer.auraEarned"
          :going="state === 'vas'"
          :busy="busy"
          :encuentro-id="encuentro.id"
          invite
          @attend="emit('attend', false)"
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
        <!-- Reservado y con enlace: el botón del enlace, también en el lugar del botón. -->
        <EncuentroLinkButton
          v-else-if="state === 'reservado' && goingLink"
          class="enc-card__attend"
          :label="goingLink.label"
          :url="goingLink.url"
          :premium="goingLink.premium"
        />
        <span v-else-if="state === 'reservado'" class="enc-card__pill enc-card__pill--done">
          <q-icon name="check_circle" size="18px" aria-hidden="true" />
          {{ ENCUENTROS_COPY.reserved }}
        </span>
        <span v-else-if="state === 'espera'" class="enc-card__pill enc-card__pill--wait">
          <q-icon name="hourglass_top" size="18px" aria-hidden="true" />
          {{ waitText }}
        </span>
      </div>
    </div>
  </article>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import EncuentroCover from 'src/components/EncuentroCover.vue'
import EncuentroAttend from 'src/components/EncuentroAttend.vue'
import EncuentroLinkButton from 'src/components/EncuentroLinkButton.vue'
import MemberAvatar from 'src/components/MemberAvatar.vue'
import NoveltyDot from 'src/components/NoveltyDot.vue'
import { ENCUENTROS_COPY, datesCountLabel, waitPositionLabel } from 'src/constants/encuentros-copy'
import {
  asistoAuraBackdrop,
  attendAriaLabel,
  attendButtonLabel,
  cardDateLine,
  cardFaceCount,
  changeNotice,
  dateBadge,
  encuentroCtaState,
  cardGoingCounter,
  goingLinkButton,
  longDateEs,
  replacesGoingLinkButton,
} from 'src/utils/encuentro-view'
import type { MemberEncuentro } from 'src/types/encuentros'

const props = withDefaults(
  defineProps<{
    encuentro: MemberEncuentro
    /** "Próximo encuentro" (Mi Templo) o el de la lista de Ágora. `null`: sin fila de rótulo ni flecha (portada de Ágora). */
    kicker: string | null
    /** Reloj de la página (para "en 23 días"). */
    now: Date
    /** Hay un pedido en curso. "Quiero ir" no usa `:loading` (la ficha ya salió); "Lista de espera" sí. */
    busy: boolean
    /** Dónde se dibuja: en Ágora la distancia es el rótulo y a la derecha no va ni distancia ni "N fechas". */
    context?: 'mi-templo' | 'agora'
    /** Encuentro que el alumno todavía no vio: el punto de novedad (sin la palabra "Nuevo"). */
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
// El Aura de la ficha del botón (null si no hay: Aura 0, reservable, lleno o ya anotado).
const auraBackdrop = computed(() => asistoAuraBackdrop(props.encuentro))
// Nombre accesible del botón de anotarse y de su pastilla ("Quiero ir. Sumás 5 de Aura" / "En lista. Sumaste 5 de Aura").
// La palabra del botón: la del admin o "Quiero ir".
const goingWord = computed(() => attendButtonLabel(props.encuentro))
const ctaAriaLabel = computed(() => attendAriaLabel(props.encuentro, state.value))
const notice = computed(() => changeNotice(props.encuentro))
// El botón del enlace externo: solo para quien ya está anotado (null en cualquier otro estado).
const goingLink = computed(() => goingLinkButton(props.encuentro, state.value))
// El botón del enlace en el lugar de "Quiero ir" (opción del admin; solo con el botón libre): abre el enlace y anota.
const replacesLink = computed(() => replacesGoingLinkButton(props.encuentro, state.value))
const faces = computed(() =>
  props.encuentro.faces.slice(0, cardFaceCount(props.encuentro, state.value)),
)
const counter = computed(() => cardGoingCounter(props.encuentro, faces.value.length))
const badge = computed(() => dateBadge(props.encuentro.date))
const dateAria = computed(() => longDateEs(props.encuentro.date))
const dateLine = computed(() => cardDateLine(props.encuentro.date, props.encuentro.startTime))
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

  // ── Aviso de cambio o cancelación (solo para quien está en lista) ──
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

  // Rótulo y, si el encuentro es nuevo, el punto de novedad: van juntos a la izquierda.
  &__lead {
    display: inline-flex;
    align-items: center;
    min-width: 0;
  }

  &__kicker {
    @include mt-block-title;
    line-height: 16px;
  }

  // Título y, si el encuentro es nuevo, el punto de novedad al lado.
  &__headline {
    display: flex;
    align-items: flex-start;
    gap: 6px;
  }

  &__headline &__title {
    flex: 1 1 auto;
    min-width: 0;
  }

  // El punto trae su margen izquierdo de 8 px: acá no hace falta (el aire lo da el `gap`). Solo el punto:
  // 6 px de margen arriba lo dejan a la altura del primer renglón del título.
  &__tag {
    display: inline-flex;
    flex: none;
    align-items: center;
    margin: 6px 2px 0 0;
    line-height: 16px;

    :deep(.novelty-dot) {
      margin-left: 0;
    }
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

  // Sin fila de rótulo (portada de Ágora, sketch 050): el cuerpo recupera el aire de arriba.
  &--bare &__body {
    padding-top: 12px;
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

  // "Ver toda la información": texto subrayado bajo los datos (no es un botón: la tarjeta es el enlace).
  &__more {
    margin: 4px 0 0;
    font-size: 13px;
    line-height: 18px;
    color: $pd-terra-ink;
    text-decoration: underline;
  }

  // ── Pie: caras, contador y botón ──
  // Con wrap como red: con "Quiero ir" y la ficha (unos 160 px) el botón entra al lado de las dos caras y el
  // contador "12 en lista" a 360 px (verificado con capturas, 2026-12-07); con un texto propio más largo o con
  // letra grande del sistema baja a un renglón propio, a la derecha, en vez de apretar el contador (que no
  // baja de 4,6 em). Si el texto es más ancho que la tarjeta se corta con puntos suspensivos.
  &__foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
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
    flex: 1 1 0;
    min-width: 4.6em;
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

  // El espacio solo cuando hay número delante: con la cantidad oculta "en lista" va pegado a las caras.
  &__counter-main + &__counter-suffix {
    margin-left: 4px;
  }

  &__counter-wait {
    font-size: 13px;
  }

  // El lugar del botón de anotarse (y del botón del enlace, ya anotado): pegado a la derecha, también
  // cuando baja a su propio renglón.
  &__attend {
    margin-left: auto;
  }

  // Contador + botón. Sin caja propia: sus hijos son piezas del pie, como siempre.
  &__main {
    display: contents;
  }

  // Con el botón del enlace el pie es UN renglón: el botón queda donde estaba "Quiero ir" y no baja. Se ven las
  // caras que entran ENTERAS, sin medir nada desde JavaScript: el pie se arma de derecha a izquierda (primero
  // el grupo contador + botón, después las caras) y lo que no entra pasa a un segundo renglón que queda
  // fuera de la vista (alto fijo). Las caras van últimas: son las únicas que pueden irse. Si ni el grupo
  // entra (texto del botón muy largo), el contador queda entero y el texto del botón se corta con puntos
  // suspensivos.
  &__foot--link {
    flex-direction: row-reverse;
    align-content: flex-start;
    gap: 20px 0;
    height: 64px;
    overflow: hidden;
  }

  &__foot--link &__main {
    order: 1;
    display: flex;
    flex: 1 1 auto;
    align-items: center;
    min-width: 0;
    max-width: 100%;
  }

  &__foot--link &__counter {
    flex: 0 0 auto;
    min-width: 0;
    margin-right: 12px;
  }

  &__foot--link &__attend {
    flex: 0 1 auto;
    min-width: 0;
  }

  // Las caras pasan a ser piezas del pie (su contenedor no dibuja caja).
  &__foot--link &__faces {
    display: contents;
  }

  // De derecha a izquierda, la última cara queda junto al contador y las anteriores a su izquierda: se ven
  // en el mismo orden de siempre, y cuando falta lugar se van primero las de la izquierda. (Hasta 3 caras.)
  &__foot--link &__face {
    order: 2;
    flex: none;
    margin: 0 -8px 0 0;

    &:nth-last-child(2) {
      order: 3;
    }

    &:nth-last-child(3) {
      order: 4;
    }

    &:last-child {
      margin-right: 12px;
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
