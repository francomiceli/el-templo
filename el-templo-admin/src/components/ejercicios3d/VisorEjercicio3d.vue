<template>
  <div class="visor3d">
    <div class="visor3d__lienzo" :style="{ background: AMBIENTE.fondoCss }">
      <canvas
        ref="lienzo"
        class="visor3d__canvas"
        aria-label="Cuerpo en 3D haciendo el ejercicio"
      />

      <div v-if="cargando" class="visor3d__estado" role="status">
        <q-spinner size="28px" />
        <span>Cargando el cuerpo…</span>
      </div>
      <div v-else-if="error" class="visor3d__estado" role="alert">
        <span>{{ error }}</span>
      </div>

      <div v-if="!cargando && !error" class="visor3d__fase" aria-live="off">{{ fase }}</div>
      <button
        v-if="!cargando && !error"
        type="button"
        class="visor3d__reencuadrar"
        aria-label="Volver a la vista inicial"
        @click="reencuadrar"
      >
        <q-icon name="center_focus_strong" size="20px" />
      </button>
    </div>

    <div v-if="!cargando && !error" class="visor3d__controles">
      <button
        type="button"
        class="visor3d__boton"
        :aria-label="pausado ? 'Reproducir' : 'Pausar'"
        @click="alternar"
      >
        <q-icon :name="pausado ? 'play_arrow' : 'pause'" size="24px" />
      </button>
      <input
        class="visor3d__tiempo"
        type="range"
        min="0"
        :max="duracion"
        step="0.01"
        :value="tiempo"
        aria-label="Instante del movimiento"
        @input="alArrastrar"
      />
      <button
        v-if="ejercicio.camaraMusculos"
        type="button"
        class="visor3d__vista"
        :aria-pressed="vista === 'musculos'"
        @click="alternarVista"
      >
        <q-icon :name="vista === 'musculos' ? 'directions_run' : 'accessibility_new'" size="18px" />
        {{ vista === 'musculos' ? 'Ver movimiento' : 'Ver músculos' }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * Visor de un ejercicio con cuerpo 3D: animación en bucle, pausa, barra de tiempo, cámara que
 * se gira, se acerca y se desplaza con el dedo o el mouse, músculos pintados sobre la piel y
 * un botón que gira la cámara hacia donde mejor se ven.
 *
 * Cada cuerpo (malla + esqueleto, ~740 KB) se baja una sola vez para todos los ejercicios. El
 * cuerpo no se cambia en caliente: quien lo cambie tiene que armar el componente de nuevo (`key`).
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { AMBIENTE_POR_DEFECTO } from 'src/ejercicios3d/motor/ambiente';
import {
  type Cuerpo,
  type VarianteDeCuerpo,
  cuerpoCompartido,
} from 'src/ejercicios3d/motor/cuerpo';
import { type InfoDeCuadro, type Vista, Visor } from 'src/ejercicios3d/motor/visor';
import type { Ejercicio3d, Ritmo } from 'src/ejercicios3d/tipos';
import { createLogger } from 'src/utils/logger';

const props = withDefaults(
  defineProps<{ ejercicio: Ejercicio3d; ritmo: Ritmo; cuerpo?: VarianteDeCuerpo }>(),
  { cuerpo: 'hombre' }
);
const emit = defineEmits<{
  listo: [cuerpo: Cuerpo];
  cuadro: [info: InfoDeCuadro];
}>();

const log = createLogger('VisorEjercicio3d');

/** El lienzo es transparente donde no hay escena: el fondo del ambiente lo pone esta caja. */
const AMBIENTE = AMBIENTE_POR_DEFECTO;

const lienzo = ref<HTMLCanvasElement | null>(null);
const cargando = ref(true);
const error = ref<string | null>(null);
const pausado = ref(false);
const vista = ref<Vista>('movimiento');
const tiempo = ref(0);
const duracion = ref(1);
const fase = ref('');

let visor: Visor | null = null;
let desmontado = false;

function mensajeDe(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

onMounted(async () => {
  try {
    const cuerpo = await cuerpoCompartido(
      `${import.meta.env.BASE_URL}ejercicios3d/cuerpo-${props.cuerpo}`
    );
    if (desmontado || !lienzo.value) return;
    visor = new Visor(lienzo.value, cuerpo, AMBIENTE);
    visor.alCuadro = (info) => {
      tiempo.value = info.tiempo;
      duracion.value = info.duracion;
      fase.value = info.tramo.fase.nombre;
      pausado.value = info.pausado;
      emit('cuadro', info);
    };
    visor.alError = (e) => {
      error.value = 'No se pudo dibujar el ejercicio.';
      log.error('Falló un cuadro del visor 3D', {
        error: e.message,
        ejercicio: props.ejercicio.clave,
      });
    };
    visor.cargar(props.ejercicio, props.ritmo);
    visor.reproducir();
    cargando.value = false;
    emit('listo', cuerpo);
  } catch (e: unknown) {
    cargando.value = false;
    error.value = 'No se pudo mostrar el cuerpo en 3D en este dispositivo.';
    log.error('No arrancó el visor 3D', { error: mensajeDe(e) });
  }
});

watch(
  () => [props.ejercicio, props.ritmo] as const,
  ([ejercicio, ritmo]) => {
    if (!visor) return;
    try {
      visor.cargar(ejercicio, ritmo);
      error.value = null;
      visor.reproducir();
    } catch (e: unknown) {
      error.value = 'No se pudo mostrar este ejercicio.';
      log.error('No se pudo cargar el ejercicio 3D', {
        error: mensajeDe(e),
        ejercicio: ejercicio.clave,
      });
    }
  }
);

function alternar(): void {
  visor?.alternar();
  pausado.value = visor?.estaPausado ?? false;
}

function alArrastrar(evento: Event): void {
  if (!visor) return;
  // Arrastrar la barra frena la animación en ese instante: es como se elige el momento a mirar.
  visor.pausar();
  visor.irA(Number((evento.target as HTMLInputElement).value));
  pausado.value = true;
}

function alternarVista(): void {
  vista.value = vista.value === 'musculos' ? 'movimiento' : 'musculos';
  visor?.mirar(vista.value);
}

function reencuadrar(): void {
  visor?.reencuadrar();
}

onBeforeUnmount(() => {
  desmontado = true;
  visor?.cleanup();
  visor = null;
});

defineExpose({
  pausar: () => visor?.pausar(),
  irA: (segundos: number) => visor?.irA(segundos),
  tiempoActual: () => visor?.tiempoActual ?? 0,
});
</script>

<style lang="scss" scoped>
// Paleta cálida de la marca, sin azul.
$carbon: #1c1a17;
$crema: #f2ede5;
$terracota: #c07a56;

.visor3d {
  display: flex;
  flex-direction: column;
  background: $carbon;
  border-radius: 14px;
  overflow: hidden;
}

.visor3d__lienzo {
  position: relative;
  width: 100%;
  aspect-ratio: 1 / 1;
  max-height: 72vh;
}

.visor3d__canvas {
  width: 100%;
  height: 100%;
  display: block;
  // El dedo sobre el cuerpo mueve la cámara, no la página.
  touch-action: none;
  cursor: grab;

  &:active {
    cursor: grabbing;
  }
}

.visor3d__estado {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 24px;
  color: $crema;
  text-align: center;
  font-size: 14px;
}

.visor3d__fase {
  position: absolute;
  left: 12px;
  top: 12px;
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba($carbon, 0.72);
  color: $crema;
  font-size: 13px;
  font-weight: 600;
  pointer-events: none;
}

.visor3d__reencuadrar {
  position: absolute;
  right: 10px;
  top: 10px;
  width: 44px;
  height: 44px;
  border: 0;
  border-radius: 50%;
  background: rgba($carbon, 0.72);
  color: $crema;
  cursor: pointer;
}

.visor3d__controles {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
}

.visor3d__boton {
  flex: 0 0 auto;
  width: 44px;
  height: 44px;
  border: 0;
  border-radius: 50%;
  background: rgba($crema, 0.1);
  color: $crema;
  cursor: pointer;
}

.visor3d__vista {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 40px;
  padding: 0 14px;
  border: 0;
  border-radius: 999px;
  background: $terracota;
  color: $carbon;
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
}

.visor3d__tiempo {
  flex: 1 1 auto;
  min-width: 0;
  height: 44px;
  accent-color: $terracota;
}
</style>
