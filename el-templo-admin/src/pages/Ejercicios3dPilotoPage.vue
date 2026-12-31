<template>
  <q-page class="e3d">
    <div class="e3d__col">
      <p class="e3d__kicker">Piloto · solo lo ve el dueño</p>
      <h1 class="e3d__title">Ejercicios con cuerpo 3D</h1>
      <p class="e3d__lead">
        Girá el cuerpo con un dedo, acercalo con dos, y arrastrá la barra para frenar el movimiento
        donde quieras.
      </p>

      <div class="e3d__fila" role="group" aria-label="Ejercicio">
        <button
          v-for="ej in LISTA_EJERCICIOS_3D"
          :key="ej.clave"
          type="button"
          class="e3d__chip"
          :class="{ 'e3d__chip--on': ej.clave === ejercicio.clave }"
          :aria-pressed="ej.clave === ejercicio.clave"
          @click="ejercicio = ej"
        >
          {{ ej.clave }}
        </button>
      </div>

      <div class="e3d__fila" role="group" aria-label="Cómo aparece en la planificación">
        <button
          v-for="r in RITMOS"
          :key="r.clave"
          type="button"
          class="e3d__chip e3d__chip--chico"
          :class="{ 'e3d__chip--on': r.clave === ritmo }"
          :aria-pressed="r.clave === ritmo"
          @click="ritmo = r.clave"
        >
          {{ r.titulo }}
        </button>
      </div>

      <div class="e3d__grilla">
        <VisorEjercicio3d
          :ejercicio="ejercicio"
          :ritmo="ritmo"
          @listo="alEstarListo"
          @cuadro="alCuadro"
        />

        <div class="e3d__panel">
          <section class="e3d__bloque">
            <h2 class="e3d__subtitulo">{{ ejercicio.titulo }}</h2>
            <div v-for="grupo in GRUPOS" :key="grupo">
              <template v-if="musculos && musculos[grupo].length">
                <p class="e3d__grupo">
                  <span class="e3d__punto" :style="{ background: colorDe(grupo) }" />
                  {{ TITULO_DE_GRUPO[grupo] }}
                </p>
                <ul class="e3d__lista">
                  <li v-for="m in musculos[grupo]" :key="m.m">
                    {{ m.nombre }}
                    <span v-if="!m.pintado" class="e3d__nota">(profundo, no se ve en la piel)</span>
                  </li>
                </ul>
              </template>
            </div>
          </section>

          <section class="e3d__bloque">
            <h2 class="e3d__subtitulo">Comprobaciones automáticas</h2>
            <p v-if="!comprobaciones" class="e3d__nota">Calculando…</p>
            <ul v-else class="e3d__checks">
              <li v-for="c in comprobaciones" :key="c.id" :class="{ 'e3d__check--mal': !c.ok }">
                <q-icon
                  :name="c.ok ? 'check_circle' : 'error'"
                  size="18px"
                  class="e3d__check-icono"
                />
                <div>
                  <p class="e3d__check-titulo">{{ c.titulo }}</p>
                  <p class="e3d__nota">{{ c.detalle }}</p>
                </div>
              </li>
            </ul>
          </section>

          <section class="e3d__bloque">
            <h2 class="e3d__subtitulo">Rendimiento en este dispositivo</h2>
            <p class="e3d__medida">{{ cuadrosPorSegundo }} cuadros por segundo</p>
            <p class="e3d__nota">
              Lo máximo que da una pantalla común es 60. De 50 para arriba se ve fluido; menos de 30
              se nota a los saltos. Abrí esta pantalla desde distintos teléfonos para comparar.
              Cálculo por cuadro:
              {{ msPorCuadro }} ms.
            </p>
          </section>
        </div>
      </div>
    </div>
  </q-page>
</template>

<script setup lang="ts">
/**
 * Piloto de ejercicios con cuerpo 3D (reemplazo de los videos). Solo para el dueño: sirve para
 * mirar los dos remos, ver qué músculos marca cada uno, leer las comprobaciones automáticas y
 * medir cómo rinde el visor en cada teléfono.
 */
import { computed, ref, shallowRef, watch } from 'vue';
import VisorEjercicio3d from 'components/ejercicios3d/VisorEjercicio3d.vue';
import { LISTA_EJERCICIOS_3D } from 'src/ejercicios3d/ejercicios';
import { type Comprobacion, comprobar } from 'src/ejercicios3d/motor/comprobar';
import type { Cuerpo } from 'src/ejercicios3d/motor/cuerpo';
import { Esqueleto } from 'src/ejercicios3d/motor/esqueleto';
import {
  COLOR_DE_GRUPO,
  GRUPOS,
  type GrupoMuscular,
  TITULO_DE_GRUPO,
  listaPorGrupo,
} from 'src/ejercicios3d/motor/musculos';
import type { InfoDeCuadro } from 'src/ejercicios3d/motor/visor';
import type { Ejercicio3d, Ritmo } from 'src/ejercicios3d/tipos';
import { createLogger } from 'src/utils/logger';

const log = createLogger('Ejercicios3dPiloto');

const RITMOS: { clave: Ritmo; titulo: string }[] = [
  { clave: 'CON', titulo: 'Normal' },
  { clave: 'EXC', titulo: 'Bajada lenta' },
  { clave: 'ISO', titulo: 'Sostenido' },
];

const ejercicio = shallowRef<Ejercicio3d>(LISTA_EJERCICIOS_3D[0]);
const ritmo = ref<Ritmo>('CON');
const cuerpo = shallowRef<Cuerpo | null>(null);
const comprobaciones = shallowRef<Comprobacion[] | null>(null);
const cuadrosPorSegundo = ref('—');
const msPorCuadro = ref('—');

const musculos = computed(() =>
  cuerpo.value ? listaPorGrupo(cuerpo.value, ejercicio.value.musculos) : null
);

function colorDe(grupo: GrupoMuscular): string {
  const [r, g, b] = COLOR_DE_GRUPO[grupo];
  return `rgb(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)})`;
}

let ultimaMedida = 0;
function alCuadro(info: InfoDeCuadro): void {
  // El medidor se refresca dos veces por segundo: más seguido no se puede leer.
  const ahora = performance.now();
  if (ahora - ultimaMedida < 500) return;
  ultimaMedida = ahora;
  cuadrosPorSegundo.value = info.pausado ? '—' : String(Math.round(info.cuadrosPorSegundo));
  msPorCuadro.value = info.msPorCuadro.toFixed(1);
}

function alEstarListo(c: Cuerpo): void {
  cuerpo.value = c;
}

let turno = 0;
watch(
  [cuerpo, ejercicio],
  ([c, ej]) => {
    comprobaciones.value = null;
    if (!c) return;
    const mio = ++turno;
    // Las comprobaciones recorren todo el movimiento en sus tres ritmos: se corren después de
    // que el visor ya esté dibujando, para no demorar la primera imagen.
    window.setTimeout(() => {
      if (mio !== turno) return;
      try {
        comprobaciones.value = comprobar(new Esqueleto(c.json), c, ej);
      } catch (e: unknown) {
        log.error('Fallaron las comprobaciones del ejercicio 3D', {
          error: e instanceof Error ? e.message : String(e),
          ejercicio: ej.clave,
        });
        comprobaciones.value = [];
      }
    }, 300);
  },
  { immediate: true }
);
</script>

<style lang="scss" scoped>
// Paleta cálida de la marca, sin azul.
$crema: #f2ede5;
$beige: #e5d9c8;
$carbon: #3d3732;
$terracota: #96593a;
$oliva: #8a8472;

.e3d {
  background: $crema;
  color: $carbon;
  padding: 12px 16px 32px;
}

.e3d__col {
  max-width: 1100px;
  margin: 0 auto;
}

.e3d__kicker {
  margin: 0;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: $terracota;
}

.e3d__title {
  margin: 2px 0 4px;
  font-size: 24px;
  line-height: 1.2;
  font-weight: 700;
}

.e3d__lead {
  margin: 0 0 12px;
  font-size: 14px;
  color: $oliva;
}

.e3d__fila {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;
}

.e3d__chip {
  min-height: 44px;
  padding: 0 16px;
  border: 1px solid $beige;
  border-radius: 999px;
  background: #fff;
  color: $carbon;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;

  &--chico {
    font-weight: 500;
  }

  &--on {
    background: $carbon;
    border-color: $carbon;
    color: $crema;
  }
}

.e3d__grilla {
  display: grid;
  gap: 16px;
  grid-template-columns: minmax(0, 1fr);

  @media (min-width: 900px) {
    grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
    align-items: start;
  }
}

.e3d__panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.e3d__bloque {
  padding: 14px 16px;
  border-radius: 14px;
  background: #fff;
  border: 1px solid $beige;
}

.e3d__subtitulo {
  margin: 0 0 8px;
  font-size: 16px;
  line-height: 1.3;
  font-weight: 700;
}

.e3d__grupo {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 10px 0 2px;
  font-size: 13px;
  font-weight: 700;
}

.e3d__punto {
  width: 12px;
  height: 12px;
  border-radius: 50%;
}

.e3d__lista {
  margin: 0;
  padding-left: 20px;
  font-size: 14px;
  line-height: 1.5;
}

.e3d__nota {
  margin: 0;
  font-size: 12px;
  color: $oliva;
}

.e3d__checks {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;

  li {
    display: flex;
    gap: 8px;
    align-items: flex-start;
  }
}

.e3d__check-icono {
  flex: 0 0 auto;
  margin-top: 1px;
  color: $oliva;
}

.e3d__check--mal .e3d__check-icono {
  color: $terracota;
}

.e3d__check-titulo {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
}

.e3d__medida {
  margin: 0 0 4px;
  font-size: 15px;
  font-weight: 600;
}
</style>
