<!-- Fase 219 (plan 14, D-23): vista previa de cómo se ve un encuentro en la app. Réplica estática de la
     tarjeta "Próximo encuentro" de Mi Templo (variant "card") y de la portada de la página del encuentro
     (variant "cover"). Excepción del UI-SPEC: lleva la escala de la APP (358 de ancho, textos de 13/15/18),
     no la del admin, porque es lo que ve el alumno.

     Solo lectura. Todo texto se interpola con `{{ }}` (Vue escapa) y la portada va siempre en un `<img>`:
     PROHIBIDA la directiva de HTML crudo de Vue (mismo criterio que NovedadPreview.vue). El botón "Quiero ir"
     es dibujo: no es interactivo y queda fuera del árbol de accesibilidad (`aria-hidden`). Sketch 047:
     es el reposo del botón de la app (terracota con la ficha de Aura a la derecha), sin animaciones y sin
     el "+N" de fondo de la 220.1. 2026-12-03: bajo los datos va "Ver toda la información" y, si el
     encuentro tiene un enlace, el botón oscuro que el alumno ve en la tarjeta cuando ya está anotado
     (con una nota debajo que lo aclara, porque la tarjeta dibujada todavía muestra "Quiero ir").
     2026-12-04: con "Reemplazar «Quiero ir» por este botón" (`linkReplacesGoing`) la tarjeta dibujada ya muestra
     el botón del enlace, claro u oscuro, en el lugar de "Quiero ir" y con la misma ficha de Aura.
     Textos: `ENCUENTROS_ADMIN_COPY` (D-25). Dibujos: `encuentro-covers.ts`, espejo de los de la app. -->
<template>
  <div class="enc-preview" :class="`enc-preview--${variant}`">
    <!-- Portada de la página (358×212, con la ficha de fecha que sobresale) -->
    <div v-if="variant === 'cover'" class="enc-hero">
      <img class="enc-hero__img" :src="coverSrc" alt="" @error="onCoverError" />
      <div class="enc-hero__shade" aria-hidden="true" />
      <template v-if="badge">
        <p class="enc-hero__kicker">{{ kicker }}</p>
        <div class="enc-hero__badge" role="img" :aria-label="dateAria">
          <span class="enc-hero__badge-month" aria-hidden="true">{{ badge.month }}</span>
          <span class="enc-hero__badge-day" aria-hidden="true">{{ badge.day }}</span>
        </div>
      </template>
    </div>

    <!-- Tarjeta de Mi Templo (358 de ancho) -->
    <article v-else class="enc-card">
      <div class="enc-card__head">
        <span class="enc-card__kicker">{{ COPY.preview.kicker }}</span>
        <span v-if="datesCount >= 2" class="enc-card__when">
          <q-icon name="date_range" size="16px" aria-hidden="true" />
          {{ COPY.datesCountLabel(datesCount) }}
        </span>
      </div>

      <div class="enc-card__body">
        <div class="enc-card__thumb">
          <img class="enc-card__img" :src="coverSrc" alt="" @error="onCoverError" />
          <div v-if="badge" class="enc-card__badge" role="img" :aria-label="dateAria">
            <span class="enc-card__badge-month" aria-hidden="true">{{ badge.month }}</span>
            <span class="enc-card__badge-day" aria-hidden="true">{{ badge.day }}</span>
          </div>
        </div>

        <div class="enc-card__info">
          <h3 class="enc-card__title" :class="{ 'enc-card__muted': !title.trim() }">
            {{ title.trim() || COPY.preview.noTitle }}
          </h3>
          <p class="enc-card__date" :class="{ 'enc-card__muted': !date }">
            {{ date ? dateLine : COPY.preview.noDate }}
          </p>
          <p v-if="placeLabel" class="enc-card__place">
            <q-icon name="place" size="16px" aria-hidden="true" />
            <span class="enc-card__place-name">{{ placeLabel }}</span>
          </p>
          <p class="enc-card__more">{{ COPY.preview.seeAllInfo }}</p>
        </div>
      </div>

      <div class="enc-card__foot">
        <div class="enc-card__counter">
          <span v-if="capacity !== null" class="enc-card__counter-line">
            {{ COPY.capacityLine(capacity) }}
          </span>
        </div>
        <span class="enc-card__cta" :class="ctaClasses" aria-hidden="true">
          <span class="enc-card__cta-label">
            <span class="enc-card__cta-text">{{
              replacesGoing ? linkLabel : goingLabel?.trim() || COPY.preview.attend
            }}</span>
            <q-icon v-if="replacesGoing" name="open_in_new" size="16px" />
          </span>
          <span v-if="auraBackdrop !== null" class="enc-card__tok"
            >+{{ auraBackdrop }}<span class="enc-card__tok-spark">✦</span></span
          >
        </span>
      </div>
    </article>
    <!-- El botón del enlace: en la app ocupa el lugar de "Quiero ir" cuando el alumno ya está anotado. Dibujo. -->
    <div v-if="variant === 'card' && linkLabel" class="enc-preview__link">
      <p class="enc-preview__note">{{ COPY.preview.linkNote }}</p>
      <span
        class="enc-preview__link-btn"
        :class="linkPremium ? 'enc-preview__link-btn--premium' : 'enc-preview__link-btn--light'"
        aria-hidden="true"
      >
        {{ linkLabel }}
        <q-icon name="open_in_new" size="16px" />
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { ENCUENTROS_ADMIN_COPY as COPY } from 'src/constants/encuentros-copy';
import type { CoverKind } from 'src/types/encuentros';
import { cardDateLine, dateBadge, longDateEs, pageKicker } from 'src/utils/encuentro-wizard';
import {
  DEFAULT_COVER_KEY,
  ENCUENTRO_COVER_KEYS,
  ENCUENTRO_COVERS,
  type EncuentroCoverKey,
} from './encuentro-covers';

const props = withDefaults(
  defineProps<{
    title: string;
    /** YYYY-MM-DD, o null mientras falta elegirla. */
    date: string | null;
    startTime: string;
    /** Nombre de la sede o lugar escrito, como lo va a leer el alumno. */
    placeLabel: string;
    coverKind: CoverKind;
    coverKey: string | null;
    coverUrl: string | null;
    capacity: number | null;
    /** Fechas del grupo (con 2 o más la tarjeta muestra "N fechas"). */
    datesCount: number;
    /** Aura que suma anotarse: el "+N ✦" de la ficha del botón (sketch 047), o null (botón sin ficha). */
    auraBackdrop?: number | null;
    /** Texto del botón del enlace externo (el que el alumno ve, ya anotado, en el lugar de "Quiero ir"), o null si no hay enlace. */
    linkLabel?: string | null;
    /** Ese botón va destacado (oscuro) o claro. */
    linkPremium?: boolean;
    /** El botón del enlace ya ocupa el lugar de "Quiero ir" en la tarjeta dibujada (con la ficha de Aura). */
    linkReplacesGoing?: boolean;
    /** Texto propio del botón de anotarse, o null: "Quiero ir". */
    goingLabel?: string | null;
    variant?: 'card' | 'cover';
  }>(),
  {
    variant: 'card',
    auraBackdrop: null,
    linkLabel: null,
    linkPremium: false,
    linkReplacesGoing: false,
    goingLabel: null,
  }
);

const photoFailed = ref(false);

// Otra foto (otra URL) vuelve a intentar con la imagen.
watch(
  () => props.coverUrl,
  () => {
    photoFailed.value = false;
  }
);

function isCoverKey(key: string | null): key is EncuentroCoverKey {
  return key !== null && (ENCUENTRO_COVER_KEYS as readonly string[]).includes(key);
}

const drawingSrc = computed(() => {
  const key = isCoverKey(props.coverKey) ? props.coverKey : DEFAULT_COVER_KEY;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(ENCUENTRO_COVERS[key].svg)}`;
});

const coverSrc = computed(() =>
  props.coverKind === 'foto' && props.coverUrl && !photoFailed.value
    ? props.coverUrl
    : drawingSrc.value
);

/** Una foto que no carga cae al dibujo por defecto, igual que en la app. */
function onCoverError(): void {
  if (props.coverKind === 'foto') photoFailed.value = true;
}

/** El botón de la tarjeta dibujada es el del enlace (solo con texto de botón: sin enlace no hay nada que dibujar). */
const replacesGoing = computed(() => props.linkReplacesGoing && props.linkLabel !== null);
const ctaClasses = computed(() => ({
  'enc-card__cta--aura': props.auraBackdrop !== null,
  'enc-card__cta--link-light': replacesGoing.value && !props.linkPremium,
  'enc-card__cta--link-premium': replacesGoing.value && props.linkPremium,
}));

const badge = computed(() => (props.date ? dateBadge(props.date) : null));
const dateAria = computed(() => (props.date ? longDateEs(props.date) : ''));
const dateLine = computed(() => (props.date ? cardDateLine(props.date, props.startTime) : ''));
const kicker = computed(() => (props.date ? pageKicker(props.date, props.startTime) : ''));
</script>

<style lang="scss" scoped>
@import 'src/css/encuentros';

// Paleta de la app copiada de el-templo-app/src/css/_brand.scss y _premium-card.scss (el admin no
// comparte esas variables). Sin azul y sin dorado: el dorado es solo de la Aura.
$terracotta: #96593a;
$ink: #2c2318;
$ink-2: #5f584d;
$info: #6b6459;
$card-line: #e5dbcd;
$foot-line: #f0e8dc;
$surface: #f3ede4;
// Ficha de Aura del botón (de _premium-card.scss de la app): único uso del dorado en la tarjeta.
$gold-tint: #f6efdc;
$aura-ivory: #fffdf8;
$aura-deep: #6a5217;
$aura-spark: #c9a227;
$fillet: #d9bf74;

.enc-preview {
  width: 358px;
  max-width: 100%;

  // Aclaración del admin (no es parte de la tarjeta): escala del admin, no la de la app.
  &__note {
    margin: 8px 0 0;
    font-size: 12px;
    line-height: 16px;
    color: $info;
  }

  // El botón del enlace, dibujado debajo de la tarjeta con su aclaración.
  &__link {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
  }

  &__link-btn {
    &--light {
      @include enc-app-link-light;
    }

    &--premium {
      @include enc-app-link-dark;
    }
  }
}

// ── Tarjeta ──
.enc-card {
  overflow: hidden;
  background: #fff;
  border: 1px solid $card-line;
  border-radius: 16px;
  box-shadow: 0 6px 18px rgba($terracotta, 0.1);

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 12px 16px 0;
  }

  &__kicker {
    font-size: 13px;
    font-weight: 700;
    line-height: 16px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: $terracotta;
  }

  &__when {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 13px;
    line-height: 16px;
    color: $info;
  }

  &__body {
    display: flex;
    gap: 12px;
    padding: 8px 16px 12px;
  }

  &__thumb {
    position: relative;
    flex-shrink: 0;
    width: 80px;
    height: 80px;
    overflow: hidden;
    border-radius: 12px;
    background: $surface;
  }

  &__img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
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
    background: $terracotta;
    color: #fff;
    font-size: 13px;
    font-weight: 700;
    line-height: 18px;
    text-transform: uppercase;
  }

  &__badge-day {
    display: block;
    color: $ink;
    font-size: 15px;
    font-weight: 700;
    line-height: 22px;
  }

  &__info {
    flex: 1;
    min-width: 0;
  }

  &__title {
    display: -webkit-box;
    margin: 0;
    overflow: hidden;
    font-size: 18px;
    font-weight: 700;
    line-height: 1.25;
    color: $ink;
    overflow-wrap: anywhere;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }

  &__date {
    margin: 4px 0 0;
    font-size: 13px;
    line-height: 18px;
    color: $ink-2;
  }

  // Lo que todavía no se cargó: gris, para que no parezca dato real.
  &__muted {
    color: $info;
    font-weight: 400;
  }

  &__place {
    display: flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
    margin: 2px 0 0;
    font-size: 13px;
    line-height: 18px;
    color: $ink-2;

    .q-icon {
      flex-shrink: 0;
      color: $terracotta;
    }
  }

  &__place-name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  // Con wrap, como la tarjeta de la app: en una pantalla angosta el botón baja a su propio renglón.
  // "Ver toda la información": texto subrayado bajo los datos (en la app abre la página del encuentro).
  &__more {
    margin: 4px 0 0;
    font-size: 13px;
    line-height: 18px;
    color: $terracotta;
    text-decoration: underline;
  }

  &__foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
    min-height: 64px;
    padding: 8px 12px 12px 16px;
    border-top: 1px solid $foot-line;
  }

  &__counter {
    display: flex;
    flex: 1 1 0;
    flex-direction: column;
    min-width: 4.6em;
    font-size: 13px;
    line-height: 18px;
    color: $ink-2;
  }

  &__counter-main {
    font-size: 15px;
    font-weight: 700;
    color: $ink;
  }

  // Botón dibujado: no se toca (la tarjeta real sí es interactiva en la app).
  &__cta {
    display: inline-flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    min-width: 96px;
    min-height: 44px;
    margin-left: auto;
    padding: 0 20px;
    border-radius: 10px;
    background: linear-gradient(135deg, #a35f3c, #7e4529);
    color: #fff;
    font-size: 15px;
    font-weight: 600;
    letter-spacing: 0.3px;
    box-shadow:
      0 4px 14px rgba(126, 69, 41, 0.45),
      inset 0 1px 0 rgba(255, 255, 255, 0.18);
    user-select: none;

    // Con Aura: la palabra y, a la derecha, la ficha (5 px de marco; 12 px de separación).
    &--aura {
      gap: 12px;
      padding: 0 5px 0 18px;
    }
  }

  &__cta-label {
    display: flex;
    flex: 1 1 auto;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-width: 0;
    text-align: center;

    .q-icon {
      flex: none;
    }
  }

  // El texto largo se corta con puntos suspensivos, como en la app (el ícono y la ficha no se achican).
  &__cta-text {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  // El botón del enlace en el lugar de "Quiero ir" (opción del admin): mismas medidas y misma ficha, otra piel.
  // Claro: blanco con borde terracota. Destacado: oscuro con el borde degradé (copiados de la app).
  &__cta--link-light {
    min-width: 0;
    max-width: 100%;
    background: #fff;
    color: $terracotta;
    box-shadow: inset 0 0 0 1.5px $terracotta;
  }

  &__cta--link-premium {
    min-width: 0;
    max-width: 100%;
    background:
      linear-gradient(#2c2318, #2c2318) padding-box,
      linear-gradient(115deg, #4a3a2b 0%, #a35f3c 30%, #f0d2b4 45%, #a35f3c 60%, #4a3a2b 100%)
        border-box;
    border: 1.5px solid transparent;
    box-shadow: 0 6px 16px rgba(44, 35, 24, 0.22);
    color: #f0e6d6;

    .q-icon {
      color: #e3c9a8;
    }
  }

  // La ficha: el material del contador de Aura (marfil con filete dorado fino y sombra suave).
  &__tok {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    gap: 1px;
    min-height: 34px;
    padding: 0 10px;
    border-radius: 8px;
    background: linear-gradient(180deg, $aura-ivory, $gold-tint);
    box-shadow:
      inset 0 0 0 1.5px $fillet,
      0 1px 2px rgba(58, 26, 8, 0.4);
    font-family: 'Montserrat', sans-serif;
    font-size: 19px;
    font-weight: 800;
    line-height: 1;
    letter-spacing: 0;
    color: $aura-deep;
    white-space: nowrap;
  }

  &__tok-spark {
    font-size: 0.72em;
    color: $aura-spark;
  }
}

// ── Portada de la página (358×212) ──
.enc-hero {
  position: relative;
  width: 358px;
  max-width: 100%;
  height: 212px;
  overflow: visible;
  border-radius: 12px;
  background: $ink;

  &__img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    border-radius: 12px;
  }

  &__shade {
    position: absolute;
    inset: 0;
    border-radius: 12px;
    background: linear-gradient(
      180deg,
      rgba(29, 26, 23, 0.35),
      transparent 35%,
      transparent 55%,
      rgba(29, 26, 23, 0.55)
    );
    pointer-events: none;
  }

  &__kicker {
    position: absolute;
    right: 16px;
    bottom: 8px;
    left: 88px;
    margin: 0;
    font-size: 13px;
    font-weight: 700;
    line-height: 1.35;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #fff;
    text-shadow: 0 1px 4px rgba(0, 0, 0, 0.6);
  }

  // Ficha grande: sobresale 24 de la portada.
  &__badge {
    position: absolute;
    bottom: -24px;
    left: 16px;
    width: 60px;
    overflow: hidden;
    border-radius: 12px;
    background: #fff;
    box-shadow: 0 6px 16px rgba(44, 35, 24, 0.25);
    text-align: center;
  }

  &__badge-month {
    display: block;
    padding: 4px 0;
    background: $terracotta;
    color: #fff;
    font-size: 13px;
    font-weight: 700;
    line-height: 1.35;
    text-transform: uppercase;
  }

  &__badge-day {
    display: block;
    padding: 2px 0 6px;
    font-size: 24px;
    font-weight: 700;
    line-height: 1.15;
    color: $ink;
  }
}

// La ficha sobresale 24 por abajo: se reserva el espacio para que no pise lo que viene después.
.enc-preview--cover {
  padding-bottom: 24px;
}
</style>
