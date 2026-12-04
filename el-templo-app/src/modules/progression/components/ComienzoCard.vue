<!-- Fase 222.1 (plan 08, D-01, D-02, D-03, D-10, DP-9): tarjeta "El comienzo" de Mi Templo, variante D del
     sketch 052 ("La columnata"). Siete columnas con su número romano en el fuste (leída: crema con el número
     terracota; la de hoy: dorada; las que faltan: punteadas), la etiqueta del Aura colgada del borde superior
     derecho y un panel con el paso. Cuatro estados (recién pagó, paso listo, esperando la próxima clase,
     terminado) que arma `buildComienzoCardView` (`utils/comienzo-view.ts`).
     Presentacional: no habla con la API ni con stores; avisa con `read` y la página decide qué abrir. Todo
     texto sale del modelo (que lo toma de `COMIENZO_CARD_COPY`). Accesibilidad: cada columna se lee "Paso N de
     7, estado" y el paso del panel "Paso N de 7" con un texto solo para lector de pantalla (`sr-only`: un
     `aria-label` en un <p> o en un <li> no interactivo se ignora), y el romano es decorativo. El dorado es solo del Aura (la etiqueta) y de la columna de hoy,
     como en el sketch. Sin azul, sin medir el layout desde JS (WebKit) y sin animaciones propias. -->
<template>
  <section class="comienzo-card" aria-labelledby="comienzo-card-title">
    <div class="comienzo-card__top">
      <h2 id="comienzo-card-title" class="comienzo-card__kick">{{ model.header }}</h2>
      <span
        v-if="model.tag"
        class="comienzo-card__tag"
        role="img"
        :aria-label="model.tag.ariaLabel"
      >
        <q-icon v-if="model.tag.done" name="check" size="16px" aria-hidden="true" />
        <span>{{ model.tag.text }}</span>
        <span class="comienzo-card__spark" aria-hidden="true">{{ model.tag.spark }}</span>
      </span>
    </div>
    <p class="comienzo-card__subt">{{ model.subtitle }}</p>

    <div class="comienzo-card__arch" aria-hidden="true"></div>
    <ol class="comienzo-card__cols">
      <li
        v-for="col in model.columns"
        :key="col.number"
        class="comienzo-card__col"
        :class="`comienzo-card__col--${col.state}`"
      >
        <span class="sr-only">{{ col.ariaLabel }}</span>
        <i class="comienzo-card__cap" aria-hidden="true"></i>
        <span class="comienzo-card__sh">
          <b aria-hidden="true">{{ col.roman }}</b>
        </span>
        <i class="comienzo-card__base" aria-hidden="true"></i>
      </li>
    </ol>
    <div class="comienzo-card__floor" aria-hidden="true"></div>

    <div v-if="model.panel.kind === 'listo'" class="comienzo-card__panel" data-state="listo">
      <div class="comienzo-card__text">
        <p class="comienzo-card__step">
          <span class="sr-only">{{ model.panel.stepAria }}</span>
          <span aria-hidden="true">{{ model.panel.step }}</span>
        </p>
        <h3 id="comienzo-card-panel-title" class="comienzo-card__title">
          {{ model.panel.title }}
        </h3>
        <p class="comienzo-card__line">{{ model.panel.line }}</p>
      </div>
      <button
        type="button"
        class="comienzo-card__cta"
        aria-describedby="comienzo-card-panel-title"
        @click="onRead"
      >
        {{ model.panel.action }}
      </button>
    </div>

    <div
      v-else-if="model.panel.kind === 'esperando'"
      class="comienzo-card__panel comienzo-card__panel--wait"
      data-state="esperando"
    >
      <q-icon name="lock" size="26px" aria-hidden="true" />
      <div class="comienzo-card__text">
        <p class="comienzo-card__step">
          <span class="sr-only">{{ model.panel.stepAria }}</span>
          <span aria-hidden="true">{{ model.panel.step }}</span>
        </p>
        <h3 class="comienzo-card__title">{{ model.panel.title }}</h3>
        <p class="comienzo-card__line">{{ model.panel.line }}</p>
      </div>
    </div>

    <div v-else class="comienzo-card__panel" data-state="terminado">
      <div class="comienzo-card__text">
        <p class="comienzo-card__step">{{ model.panel.kicker }}</p>
        <h3 class="comienzo-card__title">{{ model.panel.title }}</h3>
        <p class="comienzo-card__line">
          <template v-if="model.panel.aura"
            ><strong>{{ model.panel.aura }}</strong
            >{{ ' ' }}</template
          >{{ model.panel.tail }}
        </p>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { ComienzoCardView } from 'src/utils/comienzo-view'

defineProps<{ model: ComienzoCardView }>()

const emit = defineEmits<{ read: [] }>()

function onRead(): void {
  emit('read')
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

.comienzo-card {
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

  &__col--leida {
    .comienzo-card__cap,
    .comienzo-card__base,
    .comienzo-card__sh {
      background-color: $col-done;
    }

    .comienzo-card__sh b {
      background: $col-done;
      color: $col-done-ink;
    }
  }

  &__col--hoy {
    .comienzo-card__cap,
    .comienzo-card__base,
    .comienzo-card__sh {
      background-color: $col-now;
      box-shadow: 0 0 10px rgba(240, 213, 143, 0.8);
    }

    .comienzo-card__sh b {
      background: $col-now;
      color: $col-now-ink;
      font-size: 11.5px;
    }
  }

  &__col--falta {
    .comienzo-card__cap,
    .comienzo-card__base,
    .comienzo-card__sh {
      background-color: transparent;
      background-image: none;
      outline: 1px dashed $col-next-line;
      outline-offset: -1px;
    }

    .comienzo-card__sh b {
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

      .comienzo-card__step,
      .comienzo-card__line {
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
</style>
