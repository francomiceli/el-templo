<template>
  <q-page class="guia-home">
    <!-- Sin título visible (D-22): el h1 es solo para lector de pantalla. -->
    <h1 class="guia-home__sr">{{ ORACULO_TAB_LABEL }}</h1>

    <div class="guia-home__hub">
      <!-- Tarjeta de planes: solo dibuja el modelo. Al tocarla va a Planes (D-10). -->
      <OraculoPlanCard :model="planCard" @open="abrirPlanes" />

      <!-- El método (fase 222.1-11): la guía única, oscura con la foto de las barras. No es un botón entero (no se anidan
           botones): cada capítulo del índice abre SOLO ese capítulo y el botón de abajo abre la guía completa (ruta
           `guia`, desde la portada). La VI solo aparece con el interruptor de anatomía. -->
      <template v-if="!metodoNuevo">
        <section class="guia-home__card guia-home__card--guia" :style="fotoStyle">
          <div class="guia-home__in guia-home__in--guia">
            <span class="guia-home__kicker guia-home__kicker--dark"
              >{{ COMIENZO_METODO_COPY.kicker }}<NoveltyDot v-if="notices.intro"
            /></span>
            <!-- 222.1-12: dos renglones fijos ("El Templo" solo en el segundo); el espacio antes del <br> es para el lector de pantalla. -->
            <h2 class="guia-home__ttl">
              {{ COMIENZO_METODO_COPY.titleLine1 }}{{ ' ' }}<br />{{
                COMIENZO_METODO_COPY.titleLine2
              }}
            </h2>
            <p class="guia-home__txt guia-home__txt--dark">{{ COMIENZO_METODO_COPY.txt }}</p>
            <ul class="guia-home__list">
              <li v-for="section in comienzoSections" :key="section.key" class="guia-home__li">
                <button
                  type="button"
                  class="guia-home__row"
                  :aria-label="section.title"
                  @click="abrirSeccion(section)"
                >
                  <span class="guia-home__roman" aria-hidden="true">{{ section.roman }}</span>
                  <span class="guia-home__row-ttl">{{ section.title }}</span>
                </button>
              </li>
            </ul>
            <button type="button" class="guia-home__cta" @click="abrirHistorias">
              {{ COMIENZO_METODO_COPY.cta }}
            </button>
          </div>
        </section>
      </template>
      <!-- El método nuevo (fase 228, T-24): con el primer mes encendido, los siete capítulos de Tu camino para leer
           sin apuro. Leer acá no suma a Tu camino. Apagado, o con una API vieja, queda El método de hoy (la de
           arriba, sin tocar). Es otra tarjeta con el mismo aspecto (ver los estilos de `--guia`); nunca se ven las dos. -->
      <section
        v-if="metodoNuevo"
        class="guia-home__card--metodo guia-home__card"
        :style="fotoStyle"
      >
        <div class="guia-home__in guia-home__in--guia">
          <span class="guia-home__kicker guia-home__kicker--dark">{{ METODO_COPY.kicker }}</span>
          <h2 class="guia-home__ttl">
            {{ METODO_COPY.titleLine1 }}{{ ' ' }}<br />{{ METODO_COPY.titleLine2 }}
          </h2>
          <p class="guia-home__txt guia-home__txt--dark">{{ METODO_COPY.txt }}</p>
          <ul class="guia-home__list">
            <li v-for="ch in CAMINO_CHAPTERS" :key="ch.step" class="guia-home__li">
              <button
                type="button"
                class="guia-home__row"
                :aria-label="`${METODO_COPY.chapterAria} ${ch.roman}: ${ch.title}`"
                @click="abrirCapitulo(ch.step)"
              >
                <span class="guia-home__roman" aria-hidden="true">{{ ch.roman }}</span>
                <span class="guia-home__row-ttl">{{ ch.title }}</span>
              </button>
            </li>
            <!-- Las dos listas de El método (228-28): sin número romano (la columna vacía alinea el texto con los capítulos), debajo de ellos. -->
            <li class="guia-home__li">
              <button type="button" class="guia-home__row" @click="abrirRutas">
                <span class="guia-home__roman" aria-hidden="true" />
                <span class="guia-home__row-ttl">
                  {{ METODO_COPY.rutasEntry }}
                  <span class="guia-home__row-txt">{{ METODO_COPY.rutasEntryTxt }}</span>
                </span>
              </button>
            </li>
            <li class="guia-home__li">
              <button type="button" class="guia-home__row" @click="abrirFormatos">
                <span class="guia-home__roman" aria-hidden="true" />
                <span class="guia-home__row-ttl">
                  {{ METODO_COPY.formatosEntry }}
                  <span class="guia-home__row-txt">{{ METODO_COPY.formatosEntryTxt }}</span>
                </span>
              </button>
            </li>
          </ul>
        </div>
      </section>

      <!-- Tus músculos: blanca con el cuerpo encendido asomando a la derecha. Con el interruptor de anatomía apagado la portada igual existe, y esta tarjeta no (la ruta `tu-cuerpo` no se registra). -->
      <button
        v-if="showTusMusculos"
        type="button"
        class="guia-home__card guia-home__card--cuerpo"
        @click="abrirTuCuerpo"
      >
        <span class="guia-home__fig" aria-hidden="true">
          <BodyFigure side="front" :lit="[]" :roles="HUB_ROLES" :height="380" />
        </span>
        <span class="guia-home__in guia-home__in--cuerpo">
          <span class="guia-home__kicker">Tus músculos</span>
          <span class="guia-home__ttl">Qué trabaja cada ejercicio</span>
          <span class="guia-home__txt">
            Tocá un músculo: qué hace y en qué ejercicios lo usás.
          </span>
          <span class="guia-home__grow" />
          <span class="guia-home__cta">Explorar</span>
        </span>
      </button>
    </div>
  </q-page>
</template>

<script setup lang="ts">
/**
 * Fase 220: esta página es la portada de Oráculo (conserva el nombre de archivo y la ruta
 * `guia-inicio`, DP-2 y DP-21). Existe siempre, con o sin ANATOMIA_ALUMNOS_ENABLED (DP-6): apagado
 * solo se oculta la tarjeta "Tus músculos". Orden fijo para todos (D-08): tarjeta de planes, "El método" y
 * "Tus músculos". Sin título visible (D-22): el `<h1>` queda solo para lector de pantalla.
 *
 * Fase 222.1-11 (UAT del sketch 054): la guía es UNA sola. "El método" (antes "Empezá acá") lleva el índice de los
 * siete capítulos (cada fila abre solo ese capítulo) y el botón "Ver la guía completa", que va a la ruta `guia`
 * sin `?seccion=` y abre la guía entera desde la portada. Ya no hay una cuarta tarjeta suelta.
 *
 * Fase 200 D12 (sketch 020 "Síntesis"): las dos tarjetas de hoy. D13: el botón va a la ruta `guia`.
 *
 * Esta página carga el resumen del plan, arma el modelo y navega; la tarjeta solo dibuja. Nunca marca
 * el plan como "visto" (D-13): eso lo hace Planes al abrirse.
 */
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import BodyFigure from 'src/components/anatomy/BodyFigure.vue'
import NoveltyDot from 'src/components/NoveltyDot.vue'
import OraculoPlanCard from 'src/modules/plan/components/OraculoPlanCard.vue'
import { ANATOMIA_ALUMNOS_ENABLED } from 'src/config/featureFlags'
import { ORACULO_TAB_LABEL } from 'src/constants/oraculo-copy'
import { CAMINO_CHAPTERS, METODO_COPY } from 'src/modules/camino/camino-content'
import { isMetodoNuevo } from 'src/modules/camino/metodo'
import { COMIENZO_METODO_COPY } from 'src/modules/guia/comienzo-content'
import { comienzoOraculoSections, type ComienzoSection } from 'src/modules/guia/comienzo-sections'
import { NOCHE_GRADIENT, sceneBackgroundStyle } from 'src/constants/sceneVeil'
import { branchToday } from 'src/modules/plan/utils/branch-today'
import { buildPlanCard } from 'src/modules/plan/utils/plan-card'
import { MEMBER_STATE_MAX_AGE_MS, useUserStore } from 'src/stores/useUserStore'
import { usePlanSummaryStore } from 'src/stores/usePlanSummaryStore'
import { oraculoNotices } from 'src/utils/nav-tabs'
import { createLogger } from 'src/utils/logger'
import type { CaminoStepNumber } from 'src/types/camino'

const log = createLogger('GuiaHomePage')
const router = useRouter()
const userStore = useUserStore()
const planSummaryStore = usePlanSummaryStore()

// Sin el interruptor, la ruta `tu-cuerpo` no existe: la tarjeta tampoco.
const showTusMusculos = ANATOMIA_ALUMNOS_ENABLED

// Fase 222.1 (DP-7): los capítulos del índice de "El método". La portada solo navega: nunca marca nada (eso lo hace
// el visor al llegar a la última lámina, o la ficha de Tus músculos).
const comienzoSections = comienzoOraculoSections(ANATOMIA_ALUMNOS_ENABLED)

// Fase 228 (T-24): El método nuevo lo ven todos los alumnos con la app nueva mientras el primer mes esté encendido.
// Apagado, sin el campo (API vieja) o sin perfil, queda El método de hoy, sin cambios.
const metodoNuevo = computed(() => isMetodoNuevo(userStore.profile))

// Los avisos salen de la MISMA función y con las mismas entradas que el botón de la barra, así la
// tarjeta y el botón nunca se contradicen.
const notices = computed(() =>
  oraculoNotices({
    role: userStore.profile?.role ?? null,
    introStoriesSeenAt: userStore.profile?.introStoriesSeenAt,
    memberSince: userStore.profile?.memberSince,
    hasUnseenPlanUpdate: userStore.planStatus?.hasUnseenPlanUpdate,
    now: new Date(),
  }),
)

const today = computed(() => branchToday(userStore.profile))

const planCard = computed(() =>
  buildPlanCard({
    summary: planSummaryStore.summary,
    today: today.value,
    loadFailed: planSummaryStore.lastLoadOk === false,
    hasUnseenPlan: notices.value.plan,
  }),
)

async function cargarPlan(): Promise<void> {
  const result = await planSummaryStore.load()
  if (result.status === 'ok') {
    // El servidor no tiene nada sin ver: un aviso viejo en memoria no corresponde. Solo memoria.
    if (!result.summary.hasUnseen) userStore.clearPlanUpdateUnseen()
  } else if (result.status === 'error') {
    log.warn('No se pudo cargar el resumen del plan en Oráculo', { error: result.message })
  }
  // 'stale': se deslogueó a mitad de pedido, no se toca nada.
}

// Se carga en CADA entrada a la portada. Con un resumen en memoria la tarjeta lo muestra al instante
// y se actualiza sola cuando llega el nuevo. El aviso de plan sale del mismo estado que usan Mi
// Templo, Entrenar y Perfil.
onMounted(() => {
  void userStore.ensureMemberState({ maxAgeMs: MEMBER_STATE_MAX_AGE_MS })
  void cargarPlan()
})

// Misma foto y velo que la Guía (`/bars-open.webp`, sin URLs nuevas).
const fotoStyle = sceneBackgroundStyle(NOCHE_GRADIENT)

// `HUB_LIT` del sketch: pecho, abdomen, cuádriceps, espalda alta, glúteo y hombro trabajan fuerte;
// isquios, oblicuos y gemelos sostienen.
const HUB_ROLES: Record<string, 'fuerte' | 'sostiene'> = {
  chest: 'fuerte',
  abs: 'fuerte',
  quadriceps: 'fuerte',
  'upper-back': 'fuerte',
  gluteal: 'fuerte',
  deltoids: 'fuerte',
  hamstring: 'sostiene',
  obliques: 'sostiene',
  calves: 'sostiene',
}

function abrirPlanes(): void {
  void router.push({ name: 'planes' })
}

function abrirHistorias(): void {
  void router.push({ name: 'guia' })
}

function abrirTuCuerpo(): void {
  void router.push({ name: 'tu-cuerpo' })
}

function abrirSeccion(section: ComienzoSection): void {
  if (section.target.kind === 'slides') {
    void router.push({ name: 'guia', query: { seccion: section.key } })
  } else {
    void router.push({ name: section.target.name })
  }
}

// Fase 228 (P-14): cada capítulo de El método nuevo abre `metodo-capitulo`, que solo lee: no completa ni saltea nada.
function abrirCapitulo(step: CaminoStepNumber): void {
  void router.push({ name: 'metodo-capitulo', params: { step: String(step) } })
}

// Fase 228 (F-03): las listas de rutas y de formatos de El método nuevo.
function abrirRutas(): void {
  void router.push({ name: 'metodo-rutas' })
}

function abrirFormatos(): void {
  void router.push({ name: 'metodo-formatos' })
}
</script>

<style lang="scss" scoped>
@import 'src/css/brand';
@import 'src/css/premium-card';

@include pd-sheen-keyframes;

.guia-home {
  display: flex;
  flex-direction: column;
  background-color: transparent;
}

.guia-home__sr {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

// El hub crece para llenar la pantalla cuando sobra alto y nunca se achica por debajo de su contenido:
// con poco alto la página scrollea con el scroll normal de `q-page` (DP-11). "Tus músculos" se queda con lo que
// sobra (flex 1 con base 0, al menos 248); la tarjeta "El método" mide lo que mide su índice.
// El hub pone el margen de 14 px contra los bordes de la pantalla y los 12 px entre tarjetas: sin esta regla las
// tarjetas quedan pegadas a los bordes y entre sí (se perdió en 222.1-11 y salió así en la 1.10.0).
.guia-home__hub {
  display: flex;
  flex: 1 0 auto;
  flex-direction: column;
  gap: 12px;
  padding: 14px;
}

// `display: flex` en columna + `flex: 1 1 auto` en `__in` (DP-31): cuando el alto de la tarjeta sale del
// mínimo (248) y no de un alto definido, `height: 100%` no se resuelve y el botón dejaría de quedar
// pegado abajo. Sin cambio de aspecto buscado.
.guia-home__card {
  position: relative;
  display: flex;
  flex: 1 1 0;
  flex-direction: column;
  width: 100%;
  min-height: 248px;
  padding: 0;
  overflow: hidden;
  border: 1px solid $pd-light-line;
  border-radius: 20px;
  background: #fff;
  color: $pd-ink;
  text-align: left;
  box-shadow: 0 6px 18px rgba(150, 89, 58, 0.08);
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;

  &:focus-visible {
    outline: 2px solid $pd-terra-ink;
    outline-offset: 2px;
  }
}

.guia-home__card--guia,
.guia-home__card--metodo {
  flex: 0 0 auto;
  border-color: $pd-surface;
  background-color: $pd-surface;
  color: $pd-cream;
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.22);
  // No es un botón entero: cada fila y el botón de abajo lo son.
  cursor: default;
}

.guia-home__in {
  position: relative;
  z-index: 2;
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  height: 100%;
  padding: 20px 18px 18px;
}

// El cuerpo asoma a la derecha: el texto se queda en el 58 % de la izquierda.
.guia-home__in--cuerpo {
  max-width: 58%;
}

// Kicker en sans bold (Montserrat 800, como el rol de los bloques): Cinzel a 11 px se leía finito.
.guia-home__kicker {
  @include pd-role-label;
  display: block;
  font-size: 12px;
  letter-spacing: 0.1em;
}

.guia-home__kicker--dark {
  color: $pd-cream-2;
}

.guia-home__ttl {
  display: -webkit-box;
  margin-top: 6px;
  overflow: hidden;
  font-family: 'Montserrat', sans-serif;
  font-weight: 700;
  font-size: 22px;
  line-height: 1.2;
  letter-spacing: -0.01em;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
}

// Con poco alto el texto se recorta (2 líneas) antes de pisar el botón.
.guia-home__txt {
  display: -webkit-box;
  margin-top: 8px;
  overflow: hidden;
  font-family: 'Geologica', sans-serif;
  font-size: 14.5px;
  line-height: 1.45;
  color: $pd-ink-2;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.guia-home__txt--dark {
  color: $pd-cream-3;
}

.guia-home__grow {
  flex: 1;
  min-height: 8px;
}

// Botón lleno del rework (el de la card de hoy): "Ver la guía completa", debajo del índice.
.guia-home__cta {
  @include pd-cta(46px);
  display: inline-flex;
  align-items: center;
  align-self: flex-start;
  justify-content: center;
  width: auto;
  flex: none;
}

// La tarjeta "El método" crece con su índice: el alto no sale de la pantalla.
.guia-home__in--guia {
  height: auto;

  .guia-home__cta {
    margin-top: 16px;
  }
}

// h2 y p sin los márgenes del navegador: el ritmo lo ponen `__ttl` y `__txt`.
h2.guia-home__ttl,
p.guia-home__txt {
  margin-bottom: 0;
}

// Índice I a VII sobre el fondo oscuro: filas en crema (contraste AA), separadas por una línea suave.
.guia-home__list {
  display: flex;
  flex-direction: column;
  margin: 12px 0 0;
  padding: 0;
  list-style: none;
}

.guia-home__li + .guia-home__li {
  border-top: 1px solid rgba($pd-cream, 0.18);
}

.guia-home__row {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 48px;
  padding: 6px 0;
  border: 0;
  background: transparent;
  color: $pd-cream;
  font-family: 'Geologica', sans-serif;
  font-size: 15px;
  text-align: left;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;

  &:focus-visible {
    outline: 2px solid $pd-cream-2;
    outline-offset: 2px;
  }
}

.guia-home__roman {
  flex: none;
  min-width: 34px;
  font-family: 'Cinzel', serif;
  font-weight: 700;
  font-size: 15px;
  letter-spacing: 0.04em;
  color: $pd-cream-2;
}

.guia-home__row-ttl {
  flex: 1;
  min-width: 0;
}

// La línea chica de las entradas «Las rutas» y «Los formatos» (228-28).
.guia-home__row-txt {
  display: block;
  margin-top: 2px;
  font-size: 13px;
  line-height: 1.35;
  color: $pd-cream-3;
}

.guia-home__fig {
  position: absolute;
  top: 14px;
  right: -30px;
  z-index: 1;
  pointer-events: none;

  :deep(.body-figure__caption) {
    display: none;
  }

  // Lo que no trabaja queda en un beige liso (sketch: `.mu:not(.r-*) path { fill: #ece3d6 }`).
  :deep(.mu:not(.mu--r-fuerte):not(.mu--r-sostiene):not(.mu--x) path) {
    fill: #ece3d6;
  }
}
</style>
