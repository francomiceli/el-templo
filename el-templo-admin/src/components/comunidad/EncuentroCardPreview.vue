<!-- Fase 219 (plan 14, D-23): vista previa de cómo se ve un encuentro en la app. Réplica estática de la
     tarjeta "Próximo encuentro" de Mi Templo (variant "card") y de la portada de la página del encuentro
     (variant "cover"). Excepción del UI-SPEC: lleva la escala de la APP (358 de ancho, textos de 13/15/18),
     no la del admin, porque es lo que ve el alumno.

     Solo lectura. Todo texto se interpola con `{{ }}` (Vue escapa) y la portada va siempre en un `<img>`:
     PROHIBIDA la directiva de HTML crudo de Vue (mismo criterio que NovedadPreview.vue). El botón "Asisto"
     es dibujo: no es interactivo y queda fuera del árbol de accesibilidad (`aria-hidden`).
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
        </div>
      </div>

      <div class="enc-card__foot" :class="{ 'enc-card__foot--aura': auraBackdrop !== null }">
        <div class="enc-card__counter">
          <span v-if="capacity !== null" class="enc-card__counter-line">
            {{ COPY.capacityLine(capacity) }}
          </span>
        </div>
        <span v-if="auraBackdrop !== null" class="enc-card__aura" aria-hidden="true">
          <span class="enc-card__aura-num"
            >+{{ auraBackdrop }}<span class="enc-card__aura-spark">✦</span></span
          >
        </span>
        <span class="enc-card__cta" aria-hidden="true">{{ COPY.preview.attend }}</span>
      </div>
    </article>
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
    /** "+N" de Aura de fondo junto al botón (220.1), o null. */
    auraBackdrop?: number | null;
    variant?: 'card' | 'cover';
  }>(),
  { variant: 'card', auraBackdrop: null }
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

const badge = computed(() => (props.date ? dateBadge(props.date) : null));
const dateAria = computed(() => (props.date ? longDateEs(props.date) : ''));
const dateLine = computed(() => (props.date ? cardDateLine(props.date, props.startTime) : ''));
const kicker = computed(() => (props.date ? pageKicker(props.date, props.startTime) : ''));
</script>

<style lang="scss" scoped>
// Paleta de la app copiada de el-templo-app/src/css/_brand.scss y _premium-card.scss (el admin no
// comparte esas variables). Sin azul y sin dorado: el dorado es solo de la Aura.
$terracotta: #96593a;
$ink: #2c2318;
$ink-2: #5f584d;
$info: #6b6459;
$card-line: #e5dbcd;
$foot-line: #f0e8dc;
$surface: #f3ede4;
// Dorado del Aura de fondo (de _premium-card.scss de la app): único uso del dorado en la tarjeta.
$gold-tint: #f6efdc;
$aura-spark: #c9a227;

.enc-preview {
  width: 358px;
  max-width: 100%;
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

  &__foot {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 64px;
    padding: 8px 12px 12px 16px;
    border-top: 1px solid $foot-line;
  }

  // Fase 220.1 (D-09): el "+N" de Aura de fondo, copia de EncuentroCard.vue de la app con el tamaño de
  // una pantalla de 375 a 429 px (la vista previa mide 358, como la tarjeta en un teléfono de 390).
  &__foot--aura {
    background: linear-gradient(90deg, #fff 30%, $gold-tint 100%);
    overflow: hidden;
  }

  &__foot--aura &__counter {
    flex: 0 1 auto;
  }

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
    font-size: 48px;
    line-height: 1;
    letter-spacing: -0.05em;
    color: $aura-spark;
    opacity: 0.5;
    white-space: nowrap;
    user-select: none;
  }

  &__aura-spark {
    font-size: 18px;
    letter-spacing: 0;
    margin: 4px 0 0 3px;
  }

  &__counter {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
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
    padding: 0 20px;
    border-radius: 10px;
    background: linear-gradient(135deg, #a8643f, #7e4529);
    color: #fff;
    font-size: 15px;
    font-weight: 600;
    letter-spacing: 0.3px;
    box-shadow: 0 4px 14px rgba(126, 69, 41, 0.45);
    user-select: none;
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
