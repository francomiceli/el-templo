<template>
  <q-page class="rev">
    <div class="rev__col">
      <p class="rev__kicker">Ejercicios con cuerpo 3D</p>
      <h1 class="rev__title">Revisión</h1>
      <p class="rev__lead">
        Mirá el movimiento y tocá «Ver músculos». Si representa bien el ejercicio, pasa. Si no,
        contanos qué hay que corregir.
      </p>

      <p v-if="store.loading && !store.cargado" class="rev__estado">Cargando…</p>

      <div v-else-if="!store.cargado" class="rev__aviso" role="alert">
        <p>{{ store.error ?? 'No pudimos cargar las revisiones.' }}</p>
        <button type="button" class="rev__boton rev__boton--claro" @click="store.cargar()">
          Reintentar
        </button>
      </div>

      <template v-else>
        <div class="rev__avance">
          <p class="rev__avance-texto">{{ textoDeAvance }}</p>
          <div class="rev__barra" aria-hidden="true">
            <div class="rev__barra-llena" :style="{ width: `${porcentaje}%` }" />
          </div>
        </div>

        <section v-if="!actual" class="rev__bloque rev__listo">
          <q-icon name="check_circle" size="32px" />
          <h2 class="rev__subtitulo">No te queda nada por revisar</h2>
          <p class="rev__nota">
            Cuando se sume o se corrija un ejercicio va a aparecer acá. Abajo podés volver a abrir
            cualquiera para cambiar lo que pusiste.
          </p>
        </section>

        <section v-else class="rev__tarjeta" :class="claseDeSalida">
          <div class="rev__encabezado">
            <div>
              <h2 class="rev__nombre">{{ actual.clave }}</h2>
              <p class="rev__nota">
                {{ actual.titulo }} · {{ TEXTO_DE_RITMO[actual.contraccion] }}
              </p>
            </div>
            <span v-if="mia" class="rev__sello" :class="`rev__sello--${mia.verdict}`">
              {{ mia.verdict === 'pass' ? 'Pusiste: pasa' : 'Pusiste: no pasa' }}
            </span>
          </div>

          <!-- Cambiar de cuerpo arma el visor de nuevo: cada cuerpo es otra malla en la placa gráfica. -->
          <VisorEjercicio3d
            :key="cuerpoElegido"
            :ejercicio="actual"
            :cuerpo="cuerpoElegido"
            :ritmo="actual.contraccion"
            @listo="alEstarListo"
          />

          <div class="rev__fila" role="group" aria-label="Cuerpo">
            <button
              v-for="c in CUERPOS"
              :key="c.clave"
              type="button"
              class="rev__chip"
              :class="{ 'rev__chip--on': c.clave === cuerpoElegido }"
              :aria-pressed="c.clave === cuerpoElegido"
              @click="elegirCuerpo(c.clave)"
            >
              {{ c.nombre }}
            </button>
          </div>

          <details v-if="musculos" class="rev__detalle">
            <summary>Qué músculos marca</summary>
            <div v-for="grupo in GRUPOS" :key="grupo">
              <template v-if="musculos[grupo].length">
                <p class="rev__grupo">
                  <span class="rev__punto" :style="{ background: colorDe(grupo) }" />
                  {{ TITULO_DE_GRUPO[grupo] }}
                </p>
                <p class="rev__musculos">{{ musculos[grupo].map((m) => m.nombre).join(', ') }}</p>
              </template>
            </div>
          </details>

          <ul v-if="deOtros.length" class="rev__otros">
            <li v-for="r in deOtros" :key="r.id">
              <strong>{{ r.reviewerName }}</strong>
              ({{ r.verdict === 'pass' ? 'pasa' : 'no pasa' }}): {{ r.comment }}
            </li>
          </ul>

          <label class="rev__etiqueta" for="rev-comentario">Comentario (opcional)</label>
          <textarea
            id="rev-comentario"
            ref="cajaDeComentario"
            v-model="comentario"
            class="rev__comentario"
            :class="{ 'rev__comentario--pide': pideComentario }"
            rows="3"
            maxlength="1000"
            placeholder="Qué habría que corregir: postura, recorrido, músculos…"
          />
          <p v-if="pideComentario" class="rev__pide">
            Si nos contás qué está mal lo corregimos más rápido. Escribilo arriba, o tocá de nuevo
            para guardarlo sin comentario.
          </p>
          <p v-if="store.error" class="rev__error" role="alert">{{ store.error }}</p>

          <div class="rev__acciones">
            <button
              type="button"
              class="rev__boton rev__boton--no"
              :disabled="store.guardando"
              @click="noPasa"
            >
              <q-icon name="close" size="22px" />
              {{ pideComentario && !comentario.trim() ? 'No pasa, sin comentario' : 'No pasa' }}
            </button>
            <button
              type="button"
              class="rev__boton rev__boton--si"
              :disabled="store.guardando"
              @click="guardar('pass')"
            >
              <q-icon name="check" size="22px" />
              Pasa
            </button>
          </div>
          <button
            v-if="haySiguiente"
            type="button"
            class="rev__saltar"
            :disabled="store.guardando"
            @click="saltar"
          >
            Dejarlo para después
          </button>
        </section>

        <section class="rev__bloque">
          <h2 class="rev__subtitulo">Todos los ejercicios</h2>
          <ul class="rev__todos">
            <li v-for="fila in filas" :key="fila.ejercicio.clave">
              <button
                type="button"
                class="rev__item"
                :class="{ 'rev__item--on': fila.ejercicio.clave === actual?.clave }"
                @click="abrir(fila.ejercicio)"
              >
                <span class="rev__item-nombre">{{ fila.ejercicio.clave }}</span>
                <span class="rev__item-estado" :class="`rev__item-estado--${fila.resumen.estado}`">
                  {{ textoDeEstado(fila.resumen) }}
                </span>
                <span class="rev__item-mio">{{ fila.mio }}</span>
              </button>
              <ul v-if="fila.resumen.comentarios.length" class="rev__comentarios">
                <li v-for="r in fila.resumen.comentarios" :key="r.id">
                  <strong>{{ r.reviewerName }}:</strong> {{ r.comment }}
                </li>
              </ul>
            </li>
          </ul>
        </section>

        <router-link v-if="esDueno" to="/ejercicios-3d/piloto" class="rev__enlace">
          Ver la revisión automática y el rendimiento de cada ejercicio
        </router-link>
      </template>
    </div>
  </q-page>
</template>

<script setup lang="ts">
/**
 * Revisión de los ejercicios con cuerpo 3D: los revisores (dueño, admin y profes planificadores)
 * los ven de a uno, dicen si pasa o no pasa y pueden dejar un comentario. Al guardar pasa solo al
 * siguiente que les falta. El arrastre sobre el cuerpo ya se usa para girarlo, por eso el
 * veredicto va con botones y no deslizando la tarjeta.
 */
import { computed, nextTick, onMounted, ref, shallowRef, watch } from 'vue';
import VisorEjercicio3d from 'components/ejercicios3d/VisorEjercicio3d.vue';
import { LISTA_EJERCICIOS_3D } from 'src/ejercicios3d/ejercicios';
import type { Cuerpo, VarianteDeCuerpo } from 'src/ejercicios3d/motor/cuerpo';
import {
  COLOR_DE_GRUPO,
  GRUPOS,
  type GrupoMuscular,
  TITULO_DE_GRUPO,
  listaPorGrupo,
} from 'src/ejercicios3d/motor/musculos';
import type { Ejercicio3d, Ritmo } from 'src/ejercicios3d/tipos';
import { useAuthStore } from 'src/stores/useAuthStore';
import { useEjercicios3dRevisionStore } from 'src/stores/useEjercicios3dRevisionStore';
import {
  miRevision,
  pendientesDe,
  type ResumenDeEjercicio,
  resumenDe,
  revisionDe,
  revisionesVigentes,
  siguientePendiente,
  type Veredicto3d,
} from 'src/utils/ejercicios3d-revision';

const TEXTO_DE_RITMO: Record<Ritmo, string> = {
  CON: 'movimiento normal',
  EXC: 'bajada lenta',
  ISO: 'se sostiene la posición',
};

const CUERPOS: readonly { clave: VarianteDeCuerpo; nombre: string }[] = [
  { clave: 'hombre', nombre: 'Cuerpo masculino' },
  { clave: 'mujer', nombre: 'Cuerpo femenino' },
];

/** Lo que tarda la tarjeta en irse hacia un costado antes de mostrar el ejercicio siguiente. */
const MS_DE_SALIDA = 220;

const store = useEjercicios3dRevisionStore();
const authStore = useAuthStore();

const miId = computed(() => authStore.user?.id ?? 0);
const esDueno = computed(() => authStore.user?.role === 'owner');

const actual = shallowRef<Ejercicio3d | null>(null);
const cuerpoElegido = ref<VarianteDeCuerpo>('hombre');
const cuerpo = shallowRef<Cuerpo | null>(null);
const comentario = ref('');
const pideComentario = ref(false);
const claseDeSalida = ref('');
const cajaDeComentario = ref<HTMLTextAreaElement | null>(null);

const pendientes = computed(() => pendientesDe(LISTA_EJERCICIOS_3D, store.revisiones, miId.value));
const total = LISTA_EJERCICIOS_3D.length;
const porcentaje = computed(() =>
  total ? Math.round(((total - pendientes.value.length) / total) * 100) : 0
);
const textoDeAvance = computed(() => {
  const faltan = pendientes.value.length;
  if (faltan === 0) return `Revisaste los ${total} ejercicios`;
  return faltan === 1 ? `Te falta 1 de ${total}` : `Te faltan ${faltan} de ${total}`;
});

const mia = computed(() =>
  actual.value ? miRevision(actual.value, store.revisiones, miId.value) : null
);

/** Lo que comentaron los demás sobre el ejercicio que estoy mirando. */
const deOtros = computed(() =>
  actual.value
    ? revisionesVigentes(actual.value, store.revisiones).filter(
        (r) => r.reviewerUserId !== miId.value && r.comment
      )
    : []
);

const haySiguiente = computed(
  () =>
    siguientePendiente(
      LISTA_EJERCICIOS_3D,
      store.revisiones,
      miId.value,
      actual.value?.clave ?? null
    ) !== null
);

const musculos = computed(() =>
  cuerpo.value && actual.value ? listaPorGrupo(cuerpo.value, actual.value.musculos) : null
);

const filas = computed(() =>
  LISTA_EJERCICIOS_3D.map((ejercicio) => {
    const propia = miRevision(ejercicio, store.revisiones, miId.value);
    let mio = 'Te falta';
    if (propia) mio = propia.verdict === 'pass' ? 'Pusiste: pasa' : 'Pusiste: no pasa';
    return { ejercicio, resumen: resumenDe(ejercicio, store.revisiones), mio };
  })
);

function textoDeEstado(resumen: ResumenDeEjercicio): string {
  switch (resumen.estado) {
    case 'sin-revisar':
      return 'Sin revisar';
    case 'pasa':
      return `Pasa (${resumen.pasan})`;
    case 'no-pasa':
      return `No pasa (${resumen.noPasan})`;
    case 'dividido':
      return `${resumen.pasan} pasa · ${resumen.noPasan} no pasa`;
  }
}

function colorDe(grupo: GrupoMuscular): string {
  const [r, g, b] = COLOR_DE_GRUPO[grupo];
  return `rgb(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)})`;
}

function alEstarListo(c: Cuerpo): void {
  cuerpo.value = c;
}

function elegirCuerpo(clave: VarianteDeCuerpo): void {
  if (clave === cuerpoElegido.value) return;
  // Hasta que cargue el otro cuerpo, la lista de músculos queda en espera.
  cuerpo.value = null;
  cuerpoElegido.value = clave;
}

/** Al cambiar de ejercicio, la caja arranca con lo que yo ya había comentado (o vacía). */
watch(actual, (ej) => {
  pideComentario.value = false;
  store.error = null;
  comentario.value = ej ? (miRevision(ej, store.revisiones, miId.value)?.comment ?? '') : '';
});

function abrir(ejercicio: Ejercicio3d): void {
  actual.value = ejercicio;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/** La tarjeta se va hacia un costado y recién ahí se muestra el ejercicio que sigue. */
function pasarA(siguiente: Ejercicio3d | null, hacia: 'der' | 'izq'): void {
  claseDeSalida.value = `rev__tarjeta--sale-${hacia}`;
  window.setTimeout(() => {
    actual.value = siguiente;
    claseDeSalida.value = '';
  }, MS_DE_SALIDA);
}

async function guardar(veredicto: Veredicto3d): Promise<void> {
  const ejercicio = actual.value;
  if (!ejercicio) return;
  const texto = comentario.value.trim();
  const ok = await store.guardar({
    exerciseKey: ejercicio.clave,
    revision: revisionDe(ejercicio),
    verdict: veredicto,
    comment: texto ? texto : null,
  });
  if (!ok) return;
  const siguiente = siguientePendiente(
    LISTA_EJERCICIOS_3D,
    store.revisiones,
    miId.value,
    ejercicio.clave
  );
  pasarA(siguiente, veredicto === 'pass' ? 'der' : 'izq');
}

async function noPasa(): Promise<void> {
  // Un «no pasa» sin explicación no dice qué corregir: se pide una vez, sin obligar.
  if (!comentario.value.trim() && !pideComentario.value) {
    pideComentario.value = true;
    await nextTick();
    cajaDeComentario.value?.focus();
    return;
  }
  await guardar('fail');
}

function saltar(): void {
  const siguiente = siguientePendiente(
    LISTA_EJERCICIOS_3D,
    store.revisiones,
    miId.value,
    actual.value?.clave ?? null
  );
  if (siguiente) pasarA(siguiente, 'izq');
}

onMounted(async () => {
  await store.cargar();
  if (store.cargado) actual.value = pendientes.value[0] ?? null;
});
</script>

<style lang="scss" scoped>
// Paleta cálida de la marca, sin azul.
$crema: #f2ede5;
$beige: #e5d9c8;
$carbon: #3d3732;
$terracota: #96593a;
$oliva: #8a8472;
$verde: #5d6b3a;

.rev {
  background: $crema;
  color: $carbon;
  padding: 12px 16px 40px;
}

.rev__col {
  max-width: 640px;
  margin: 0 auto;
}

.rev__kicker {
  margin: 0;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: $terracota;
}

.rev__title {
  margin: 2px 0 4px;
  font-size: 24px;
  line-height: 1.2;
  font-weight: 700;
}

.rev__lead {
  margin: 0 0 12px;
  font-size: 14px;
  color: $oliva;
}

.rev__estado {
  margin: 24px 0;
  font-size: 14px;
  color: $oliva;
}

.rev__aviso {
  padding: 14px 16px;
  border-radius: 14px;
  background: #fff;
  border: 1px solid $beige;
  font-size: 14px;

  p {
    margin: 0 0 10px;
  }
}

.rev__avance {
  margin-bottom: 12px;
}

.rev__avance-texto {
  margin: 0 0 6px;
  font-size: 14px;
  font-weight: 700;
}

.rev__barra {
  height: 6px;
  border-radius: 999px;
  background: $beige;
  overflow: hidden;
}

.rev__barra-llena {
  height: 100%;
  border-radius: 999px;
  background: $verde;
  transition: width 0.3s ease;
}

.rev__bloque {
  margin-top: 16px;
  padding: 14px 16px;
  border-radius: 14px;
  background: #fff;
  border: 1px solid $beige;
}

.rev__listo {
  text-align: center;
  color: $verde;

  .rev__subtitulo {
    margin-top: 4px;
    color: $carbon;
  }
}

.rev__subtitulo {
  margin: 0 0 8px;
  font-size: 16px;
  line-height: 1.3;
  font-weight: 700;
}

.rev__nota {
  margin: 0;
  font-size: 12px;
  color: $oliva;
}

.rev__tarjeta {
  padding: 14px 16px 16px;
  border-radius: 18px;
  background: #fff;
  border: 1px solid $beige;
  box-shadow: 0 6px 18px rgba(61, 55, 50, 0.08);
  transition:
    transform 0.22s ease,
    opacity 0.22s ease;

  &--sale-der {
    transform: translateX(40%) rotate(5deg);
    opacity: 0;
  }

  &--sale-izq {
    transform: translateX(-40%) rotate(-5deg);
    opacity: 0;
  }

  @media (prefers-reduced-motion: reduce) {
    transition: opacity 0.22s ease;

    &--sale-der,
    &--sale-izq {
      transform: none;
    }
  }
}

.rev__encabezado {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
}

.rev__nombre {
  margin: 0;
  font-size: 20px;
  line-height: 1.2;
  font-weight: 700;
}

.rev__sello {
  flex: 0 0 auto;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;

  &--pass {
    background: rgba($verde, 0.14);
    color: $verde;
  }

  &--fail {
    background: rgba($terracota, 0.14);
    color: $terracota;
  }
}

.rev__fila {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 10px 0;
}

.rev__chip {
  min-height: 40px;
  padding: 0 14px;
  border: 1px solid $beige;
  border-radius: 999px;
  background: #fff;
  color: $carbon;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;

  &--on {
    background: $carbon;
    border-color: $carbon;
    color: $crema;
  }
}

.rev__detalle {
  margin-bottom: 10px;
  font-size: 13px;

  summary {
    min-height: 32px;
    cursor: pointer;
    color: $terracota;
    font-weight: 600;
  }
}

.rev__grupo {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 8px 0 2px;
  font-size: 13px;
  font-weight: 700;
}

.rev__punto {
  width: 12px;
  height: 12px;
  border-radius: 50%;
}

.rev__musculos {
  margin: 0;
  font-size: 13px;
  line-height: 1.45;
}

.rev__otros {
  margin: 0 0 10px;
  padding: 10px 12px 10px 28px;
  border-radius: 10px;
  background: $crema;
  font-size: 13px;
  line-height: 1.45;
}

.rev__etiqueta {
  display: block;
  margin-bottom: 4px;
  font-size: 13px;
  font-weight: 700;
}

.rev__comentario {
  display: block;
  box-sizing: border-box;
  width: 100%;
  padding: 10px 12px;
  border: 1px solid $beige;
  border-radius: 12px;
  background: #fff;
  color: $carbon;
  font: inherit;
  font-size: 16px; // menos de 16 hace que el iPhone acerque la pantalla al escribir
  line-height: 1.4;
  resize: vertical;

  &:focus {
    outline: 2px solid $terracota;
    outline-offset: 1px;
  }

  &--pide {
    border-color: $terracota;
  }
}

.rev__pide,
.rev__error {
  margin: 6px 0 0;
  font-size: 13px;
  color: $terracota;
}

.rev__acciones {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  margin-top: 12px;
}

.rev__boton {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 56px;
  padding: 0 12px;
  border: 2px solid transparent;
  border-radius: 14px;
  font-size: 16px;
  font-weight: 700;
  line-height: 1.15;
  cursor: pointer;

  &:disabled {
    opacity: 0.5;
    cursor: default;
  }

  &--si {
    background: $verde;
    color: #fff;
  }

  &--no {
    background: #fff;
    border-color: $terracota;
    color: $terracota;
  }

  &--claro {
    min-height: 44px;
    background: $carbon;
    color: $crema;
  }
}

.rev__saltar {
  display: block;
  width: 100%;
  min-height: 44px;
  margin-top: 6px;
  border: 0;
  background: transparent;
  color: $oliva;
  font-size: 14px;
  font-weight: 600;
  text-decoration: underline;
  cursor: pointer;
}

.rev__todos {
  list-style: none;
  margin: 0;
  padding: 0;

  > li + li {
    border-top: 1px solid $beige;
  }
}

.rev__item {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 2px 10px;
  align-items: center;
  width: 100%;
  min-height: 52px;
  padding: 8px 4px;
  border: 0;
  background: transparent;
  color: $carbon;
  text-align: left;
  cursor: pointer;

  &--on .rev__item-nombre {
    color: $terracota;
  }
}

.rev__item-nombre {
  font-size: 14px;
  font-weight: 700;
}

.rev__item-estado {
  justify-self: end;
  padding: 2px 8px;
  border-radius: 999px;
  background: $crema;
  font-size: 12px;
  font-weight: 700;
  color: $oliva;

  &--pasa {
    background: rgba($verde, 0.14);
    color: $verde;
  }

  &--no-pasa,
  &--dividido {
    background: rgba($terracota, 0.14);
    color: $terracota;
  }
}

.rev__item-mio {
  grid-column: 1 / -1;
  font-size: 12px;
  color: $oliva;
}

.rev__comentarios {
  margin: 0 0 10px;
  padding-left: 22px;
  font-size: 13px;
  line-height: 1.45;
}

.rev__enlace {
  display: inline-block;
  margin-top: 16px;
  font-size: 13px;
  font-weight: 600;
  color: $terracota;
}
</style>
