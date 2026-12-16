<!-- Fase 228 (plan 19, T-07, P-13, F-02): tarjeta "Tu camino" de Mi Templo para quien va por el camino nuevo.
     Mismo esqueleto visual que "El comienzo" (sketch 052, variante D "La columnata"): siete columnas con el romano
     en el fuste (completado: crema con el romano terracota; listo: dorada; pendiente: dorada más tenue; las que
     todavía no se abren: punteadas), la etiqueta del Aura colgada del borde superior derecho y un panel con el
     paso. El panel ofrece el paso de número más bajo que esté listo o pendiente y, debajo, una fila por cada uno
     de los demás (F-02: puede haber varios a la vez).
     Presentacional: no habla con la API ni con stores; avisa con `open` y la página decide qué abrir. Todo texto
     sale del modelo (que lo toma de `CAMINO_CARD_COPY`). Accesibilidad: cada columna se lee "Paso N de 7, estado"
     con un texto solo para lector de pantalla (`sr-only`) y el romano es decorativo. Sin azul, sin medir el
     layout desde JS (WebKit) y sin animaciones propias. -->
<template>
  <section class="camino-card" aria-labelledby="camino-card-title">
    <div class="camino-card__top">
      <h2 id="camino-card-title" class="camino-card__kick">{{ model.header }}</h2>
      <span v-if="model.tag" class="camino-card__tag" role="img" :aria-label="model.tag.ariaLabel">
        <span>{{ model.tag.text }}</span>
        <span class="camino-card__spark" aria-hidden="true">{{ model.tag.spark }}</span>
      </span>
    </div>
    <p class="camino-card__subt">{{ model.subtitle }}</p>

    <div class="camino-card__arch" aria-hidden="true"></div>
    <ol class="camino-card__cols">
      <li
        v-for="col in model.columns"
        :key="col.step"
        class="camino-card__col"
        :class="`camino-card__col--${col.state}`"
      >
        <span class="sr-only">{{ col.ariaLabel }}</span>
        <i class="camino-card__cap" aria-hidden="true"></i>
        <span class="camino-card__sh">
          <b aria-hidden="true">{{ col.roman }}</b>
        </span>
        <i class="camino-card__base" aria-hidden="true"></i>
      </li>
    </ol>
    <div class="camino-card__floor" aria-hidden="true"></div>

    <div
      v-if="model.panel.kind === 'listo'"
      class="camino-card__panel camino-card__panel--listo"
      data-state="listo"
    >
      <div class="camino-card__row">
        <div class="camino-card__text">
          <p class="camino-card__step">
            <span class="sr-only">{{ model.panel.stepAria }}</span>
            <span aria-hidden="true">{{ model.panel.stepLabel }}</span>
          </p>
          <h3 id="camino-card-panel-title" class="camino-card__title">
            {{ model.panel.title }}
          </h3>
          <p class="camino-card__line">{{ model.panel.line }}</p>
        </div>
        <button
          type="button"
          class="camino-card__cta"
          aria-describedby="camino-card-panel-title"
          @click="onOpen(model.panel.step)"
        >
          {{ model.panel.action }}
        </button>
      </div>

      <div v-if="model.panel.others.length > 0" class="camino-card__others">
        <p class="camino-card__others-title">{{ othersTitle }}</p>
        <ul class="camino-card__others-list">
          <li v-for="other in model.panel.others" :key="other.step">
            <button
              type="button"
              class="camino-card__other"
              :class="`camino-card__other--${other.status}`"
              :aria-label="other.ariaLabel"
              @click="onOpen(other.step)"
            >
              <b class="camino-card__other-roman" aria-hidden="true">{{ other.roman }}</b>
              <span class="camino-card__other-title" aria-hidden="true">{{ other.title }}</span>
              <q-icon name="chevron_right" size="20px" aria-hidden="true" />
            </button>
          </li>
        </ul>
      </div>
    </div>

    <div v-else class="camino-card__panel camino-card__panel--wait" data-state="esperando">
      <q-icon name="lock" size="26px" aria-hidden="true" />
      <div class="camino-card__text">
        <p class="camino-card__step">
          <span class="sr-only">{{ model.panel.stepAria }}</span>
          <span aria-hidden="true">{{ model.panel.stepLabel }}</span>
        </p>
        <h3 class="camino-card__title">{{ model.panel.title }}</h3>
        <p class="camino-card__line">{{ model.panel.line }}</p>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { CAMINO_CARD_COPY } from 'src/modules/camino/camino-content'
import type { CaminoCardView } from 'src/utils/camino-card-view'

defineProps<{ model: CaminoCardView }>()

const emit = defineEmits<{ open: [step: number] }>()

const othersTitle = CAMINO_CARD_COPY.othersTitle

function onOpen(step: number): void {
  emit('open', step)
}
</script>

<style scoped lang="scss">
@import 'src/css/quasar.variables.scss';
@import 'src/css/premium-card';

// Valores del sketch 052 (variante D) sin variable propia en la app.
$terra-top: rgba(140, 80, 50, 0.95);
$terra-bottom: rgba(110, 60, 36, 0.96);
$stone: rgba(240, 230, 214, 0.45);
$col-done: #f0e6d6;
$col-done-ink: #7e4529;
$col-now: #e9c96e;
$col-now-ink: #4f3b06;
$col-next-line: rgba(240, 230, 214, 0.4);
$col-next-ink: rgba(240, 230, 214, 0.5);
$tag-a: #f6e5ad;
$tag-b: #e3c063;
$tag-ink: #5a4410;

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.camino-card {
  position: relative;
  overflow: hidden;
  padding: 14px 16px 16px;
  border-radius: 20px;
  color: $pd-cream;
  background:
    linear-gradient(180deg, $terra-top, $terra-bottom),
    url('/bars-open.webp') center / cover;
  box-shadow: 0 8px 22px rgba(110, 60, 36, 0.28);

  // ── Encabezado y etiqueta del Aura, en la misma fila ──
  // 222.1-12: "Tu camino empieza acá" a 16 px vuelve a la fila de la etiqueta (la etiqueta ahora es "+20 ✦", más
  // angosta). La fila es un flex: la etiqueta ocupa su lugar en el flujo y el encabezado usa el resto, así que no
  // se pisan nunca (en lugar de un padding-right fijo, que dejaría de valer con 3 cifras o con la tilde). Los
  // márgenes negativos de la fila cancelan el relleno de la tarjeta para que la etiqueta siga colgada del borde
  // superior derecho; el alto mínimo (27 px) es el que ocupaba el encabezado de 13 px, así que la tarjeta no crece.
  &__top {
    display: flex;
    align-items: flex-start;
    min-height: 27px;
    margin: -14px -16px 0 0;
  }

  &__kick {
    flex: 1 1 auto;
    min-width: 0;
    // 14 px desde el borde de arriba, el relleno de la tarjeta (UAT visual 2026-12-04: a 7 px quedaba pegado).
    margin: 14px 0 0;
    padding-right: 6px;
    font-family: 'Cinzel', serif;
    font-weight: 700;
    font-size: 15px;
    line-height: 1;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: $pd-cream;
  }

  &__subt {
    margin: 8px 0 0;
    font-size: 12.5px;
    line-height: 1.35;
    color: $pd-cream;
  }

  // Etiqueta del Aura, colgada del borde superior derecho: "+20 ✦" (el ✦ es el símbolo del Aura en toda la app).
  &__tag {
    display: flex;
    flex: none;
    align-items: center;
    gap: 3px;
    padding: 7px 10px 8px 10px;
    border-bottom-left-radius: 14px;
    background: linear-gradient(135deg, $tag-a, $tag-b);
    color: $tag-ink;
    font-family: 'Montserrat', sans-serif;
    font-weight: 800;
    font-size: 15px;
    line-height: 1;
    box-shadow:
      inset 1px -1px 0 rgba(255, 255, 255, 0.6),
      -1px 1px 6px rgba(40, 20, 5, 0.35);
  }

  &__spark {
    font-size: 13px;
  }

  // ── La columnata ──
  &__arch {
    height: 2px;
    margin: 14px -2px 0;
    border-radius: 2px;
    background: $stone;
  }

  &__cols {
    display: flex;
    justify-content: space-between;
    gap: 5px;
    height: 74px;
    margin: 0;
    padding: 0 2px;
    list-style: none;
  }

  &__col {
    display: flex;
    flex: 1;
    flex-direction: column;
    align-items: center;
  }

  &__cap,
  &__base {
    display: block;
    width: 100%;
    height: 6px;
    border-radius: 1px;
  }

  &__sh {
    position: relative;
    display: grid;
    flex: 1;
    place-items: center;
    width: 70%;
    background-image: repeating-linear-gradient(
      90deg,
      transparent 0 3px,
      rgba(0, 0, 0, 0.1) 3px 4px
    );

    b {
      position: relative;
      z-index: 1;
      padding: 2px 0;
      font-family: 'Cinzel', serif;
      font-weight: 700;
      font-size: 10.5px;
      line-height: 1;
      letter-spacing: 0.02em;
    }
  }

  &__col--completado {
    .camino-card__cap,
    .camino-card__base,
    .camino-card__sh {
      background-color: $col-done;
    }

    .camino-card__sh b {
      background: $col-done;
      color: $col-done-ink;
    }
  }

  &__col--disponible {
    .camino-card__cap,
    .camino-card__base,
    .camino-card__sh {
      background-color: $col-now;
      box-shadow: 0 0 10px rgba(240, 213, 143, 0.8);
    }

    .camino-card__sh b {
      background: $col-now;
      color: $col-now-ink;
      font-size: 11.5px;
    }
  }

  &__col--bloqueado {
    .camino-card__cap,
    .camino-card__base,
    .camino-card__sh {
      background-color: transparent;
      background-image: none;
      outline: 1px dashed $col-next-line;
      outline-offset: -1px;
    }

    .camino-card__sh b {
      color: $col-next-ink;
    }
  }

  &__floor {
    height: 3px;
    margin: 0 -2px 14px;
    border-radius: 2px;
    background: $stone;
  }

  // ── Panel del paso ──
  &__panel {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 12px 12px 12px 14px;
    border-radius: 14px;
    background: rgba(255, 253, 248, 0.96);
    color: $pd-ink;

    &--wait {
      background: rgba(255, 253, 248, 0.12);
      color: $pd-cream;
      box-shadow: inset 0 0 0 1px rgba(240, 230, 214, 0.3);

      .camino-card__step,
      .camino-card__line {
        color: $pd-cream-2;
      }

      .q-icon {
        flex: none;
        color: $pd-cream-2;
      }
    }
  }

  &__text {
    flex: 1 1 auto;
    min-width: 0;
  }

  &__step {
    margin: 0;
    font-family: 'Cinzel', serif;
    font-weight: 700;
    font-size: 11px;
    letter-spacing: 0.12em;
    color: $pd-terra-ink;
  }

  &__title {
    margin: 1px 0 0;
    font-family: 'Montserrat', sans-serif;
    font-weight: 700;
    font-size: 17px;
    line-height: 1.2;
  }

  &__line {
    margin: 2px 0 0;
    font-size: 12.5px;
    line-height: 1.35;
    color: $pd-ink-2;
  }

  &__cta {
    @include pd-cta(44px);
    flex: none;
    width: auto;
    margin-left: auto;
    padding: 0 14px;
  }
}

// ── Lo propio de Tu camino: el paso pendiente y la lista de los demás pasos ──
.camino-card {
  // El panel con el paso listo apila la fila (texto y botón) y, debajo, la lista de los demás pasos.
  &__panel--listo {
    flex-direction: column;
    align-items: stretch;
    gap: 0;
  }

  &__row {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  // Pendiente (el alumno lo dejó para después): igual que el de hoy, más tenue.
  &__col--salteado {
    opacity: 0.7;

    .camino-card__cap,
    .camino-card__base,
    .camino-card__sh {
      background-color: $col-now;
    }

    .camino-card__sh b {
      background: $col-now;
      color: $col-now-ink;
    }
  }

  &__others {
    margin-top: 10px;
    padding-top: 10px;
    border-top: 1px solid rgba(110, 60, 36, 0.18);
  }

  &__others-title {
    margin: 0 0 4px;
    font-family: 'Cinzel', serif;
    font-weight: 700;
    font-size: 11px;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: $pd-terra-ink;
  }

  &__others-list {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  &__other {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    min-height: 44px;
    padding: 0 2px;
    border: 0;
    background: transparent;
    color: $pd-ink;
    font-family: 'Montserrat', sans-serif;
    font-size: 14px;
    text-align: left;
    cursor: pointer;
  }

  &__other-roman {
    flex: none;
    min-width: 28px;
    font-family: 'Cinzel', serif;
    font-weight: 700;
    font-size: 12px;
    letter-spacing: 0.04em;
    color: $pd-terra-ink;
  }

  &__other-title {
    flex: 1 1 auto;
    min-width: 0;
    font-weight: 600;
  }

  &__other--salteado {
    opacity: 0.8;
  }

  &__other .q-icon {
    flex: none;
    color: $pd-terra-ink;
  }
}
</style>
