<template>
  <component :is="rootTag" class="camino-player" :class="{ 'camino-player--metodo': isMetodo }">
    <CaminoScreenView
      v-if="visible && chapter !== null && screen !== null"
      :key="`${chapter.step}:${state.index}`"
      :chapter="chapter"
      :screen="screen"
      :index="state.index"
      :total="screens.length"
      :state="state"
      :mode="mode"
      :still="still"
      :links="metodoLinks"
      :links-title="isMetodo ? METODO_COPY.linksTitle : null"
      :awarded="coinAwarded"
      @next="advance"
      @skip="onSkip"
      @answer="onAnswer"
      @primary="advance"
      @secondary="finish"
      @link="onLink"
    />
    <!-- El método: el encabezado de la app no tiene «atrás», así que la salida va acá, siempre a la vista. -->
    <button
      v-if="isMetodo && chapter !== null"
      type="button"
      class="camino-player__back"
      :aria-label="METODO_COPY.volver"
      @click="leaveMetodo"
    >
      <q-icon name="arrow_back" size="20px" aria-hidden="true" />
      <span>{{ METODO_COPY.volver }}</span>
    </button>
  </component>
</template>

<script setup lang="ts">
// Página del reproductor de Tu camino. Tiene tres usos:
//  - `camino-splash` (/bienvenida) y `camino-ping-pong` (/tu-camino/:step): el reproductor del alumno
//    (228-17). Toda la lógica de salida y de registro vive en `player-session.ts`; acá solo se juntan la
//    máquina, las pantallas y las dependencias reales. CUALQUIER falla (contenido, dibujo, manejador)
//    termina en Mi Templo con `replace`, y el botón de saltar nunca espera a la red (R-01).
//  - `camino-dev`: recorre los siete capítulos con el contenido real, sin red, sin eventos y sin
//    almacenamiento (228-13). No cambia.
//  - `metodo-capitulo` (228-27): El método. Lee un capítulo sin preguntas ni botón de saltar, dentro del layout de la
//    app (encabezado y barra de abajo). NO arma sesión: no completa, no saltea, no registra eventos ni toca el
//    store de Tu camino (P-14). Si algo falla, vuelve a la portada de El método.
// La lógica de pantallas vive en `player.ts`; los textos, en `camino-content.ts`.
import { computed, onBeforeUnmount, onErrorCaptured, ref, watch } from 'vue'
import { QPage } from 'quasar'
import { useRoute, useRouter } from 'vue-router'
import { ANATOMIA_ALUMNOS_ENABLED } from 'src/config/featureFlags'
import { useAuthStore } from 'src/stores/useAuthStore'
import { useCaminoStore } from 'src/stores/useCaminoStore'
import { useUserStore } from 'src/stores/useUserStore'
import { createLogger } from 'src/utils/logger'
import { METODO_COPY, caminoChapter, metodoLinksFor } from '../camino-content'
import { flushCaminoEvents, trackCaminoEvent } from '../camino-events'
import { CAMINO_FALLBACK_PATH, resolveCaminoEntryMode, type CaminoEntryMode } from '../entry'
import {
  advanceCaminoPlayer,
  answerCaminoScreen,
  caminoCompleteBody,
  caminoScreensFor,
  startCaminoPlayer,
  type CaminoPlayerMode,
  type CaminoPlayerState,
} from '../player'
import {
  CAMINO_HOME_ROUTE,
  createCaminoPlayerSession,
  resolveCaminoPlayerMount,
  type CaminoPlayerSession,
} from '../player-session'
import { METODO_BACK_PATH_PREFIX, metodoChapterStep, metodoExitMode } from '../metodo'
import { openMetodoLink } from '../metodo-nav'
import {
  caminoDevAnswerChoice,
  caminoDevAwarded,
  parseCaminoDevQuery,
  type CaminoDevStill,
} from '../screen-view'
import { hasLocalSplashMark, writeLocalSplashMark } from '../splash-mark'
import CaminoScreenView from '../components/CaminoScreenView.vue'

// `props: true` en la ruta del ping pong entrega `step`; la página lo lee de la ruta igual.
const props = defineProps<{ step?: string }>()

const log = createLogger('Camino')
const route = useRoute()
const router = useRouter()

/** Aura que acreditó el servidor al completar este capítulo (la moneda del cierre); null = todavía no se sabe. */
const liveAwarded = ref<number | null>(null)
/** Solo la ruta de desarrollo: el monto con el que se dibuja la moneda (`?a=` o el nominal). */
const devAwarded = ref<number | null>(null)

/** Ruta del alumno (splash o ping pong) o la de desarrollo: se decide una vez, al montar. */
const live = route.name === 'camino-splash' || route.name === 'camino-ping-pong'
/** `metodo-capitulo` (El método, 228-27): vive dentro del layout y nunca escribe. */
const isMetodo = route.name === 'metodo-capitulo'
const mode: CaminoPlayerMode = live
  ? route.name === 'camino-splash'
    ? 'splash'
    : 'pingpong'
  : isMetodo
    ? 'metodo'
    : 'dev'
/** Dentro del layout hace falta la página de Quasar (toma el alto entre el encabezado y la barra de abajo). */
const rootTag = isMetodo ? QPage : 'div'

/**
 * `replace` a Mi Templo. Si el router rechaza (chunk de Mi Templo que no carga, navegación rota), el último
 * recurso es una navegación completa a `/mi-templo`: el alumno nunca queda en una pantalla vacía (F10).
 * La marca local ya está escrita, así que la recarga no vuelve al splash.
 */
function replaceHome(to: typeof CAMINO_HOME_ROUTE): Promise<unknown> {
  return router.replace(to).catch((err: unknown) => {
    window.location.href = CAMINO_FALLBACK_PATH
    throw err
  })
}

/** Salida de último recurso si ni siquiera se pudo armar la sesión: Mi Templo, sin esperar ni propagar. */
function leaveToHome(): void {
  try {
    void replaceHome(CAMINO_HOME_ROUTE).catch((err: unknown) => {
      log.warn('No se pudo salir a Mi Templo', {
        error: err instanceof Error ? err.message : String(err),
      })
    })
  } catch (err: unknown) {
    log.warn('No se pudo salir a Mi Templo', {
      error: err instanceof Error ? err.message : String(err),
    })
  }
}

// ---- Sesión del alumno (splash y ping pong) ----

/** Arma la sesión y decide si se dibuja algo. Nunca lanza: ante un error sale a Mi Templo. */
function mountLive(): { session: CaminoPlayerSession | null; step: number; visible: boolean } {
  try {
    const mount = resolveCaminoPlayerMount({
      routeName: typeof route.name === 'string' ? route.name : null,
      stepParam: props.step ?? route.params.step,
      chapter: caminoChapter,
    })
    const userStore = useUserStore()
    const entryMode: CaminoEntryMode = userStore.profileStale
      ? 'desconocido'
      : resolveCaminoEntryMode(userStore.profile)
    const session = createCaminoPlayerSession({
      mode,
      step: mount.step ?? 0,
      userId: useAuthStore().user?.id,
      store: useCaminoStore(),
      track: trackCaminoEvent,
      replace: replaceHome,
      hasLocalMark: hasLocalSplashMark,
      writeLocalMark: (userId) => writeLocalSplashMark(userId),
      // Moneda del cierre (plan 30): lo que acreditó el servidor, cuando llega. Sin respuesta, sin moneda.
      onAwarded: (awarded) => {
        liveAwarded.value = awarded
      },
      entryMode,
      splashPending: userStore.profile?.camino?.splashPending === true,
      log,
    })
    if (!mount.ok) {
      // F3: capítulo inexistente o sin pantallas.
      session.fail('content_missing')
      return { session, step: mount.step ?? 0, visible: false }
    }
    return { session, step: mount.step, visible: session.start() === 'show' }
  } catch (err: unknown) {
    log.error('No se pudo armar el reproductor de Tu camino', {
      error: err instanceof Error ? err.message : String(err),
    })
    leaveToHome()
    return { session: null, step: 0, visible: false }
  }
}

const liveMount = live ? mountLive() : null
const session: CaminoPlayerSession | null = liveMount?.session ?? null
const visible = ref(live ? liveMount?.visible === true : true)

const chapterStep = computed(() => {
  if (liveMount !== null) return liveMount.step
  const raw = route.params.step
  if (isMetodo) return metodoChapterStep(Array.isArray(raw) ? raw[0] : raw) ?? 0
  return Number(Array.isArray(raw) ? raw[0] : raw)
})
const chapter = computed(() => (live && !visible.value ? null : caminoChapter(chapterStep.value)))
const screens = computed(() => (chapter.value ? caminoScreensFor(chapter.value, mode) : []))

const state = ref<CaminoPlayerState>(startCaminoPlayer())
const still = ref<CaminoDevStill | null>(null)
const screen = computed(() => screens.value[state.value.index] ?? null)
/** El monto de la moneda: en vivo, lo que acreditó el servidor; en desarrollo, el nominal; en El método no hay moneda. */
const coinAwarded = computed(() => (live ? liveAwarded.value : devAwarded.value))

/** Links del cierre de un capítulo de El método (228-28). En los demás modos nunca hay. */
const metodoLinks = computed(() =>
  isMetodo && screen.value?.kind === 'cierre' && chapter.value !== null
    ? metodoLinksFor(chapter.value.step, ANATOMIA_ALUMNOS_ENABLED)
    : [],
)

/** Arma el estado inicial de la ruta de desarrollo: capítulo y, si vienen, `?s=`, `?r=` y `?f=` (capturas). */
function load(): void {
  // Solo la ruta de desarrollo; al salir de la página la ruta ya es otra: no hay nada que armar.
  if (live || route.name !== 'camino-dev') return
  if (chapter.value === null) {
    log.warn('Capítulo inexistente en la ruta de desarrollo', { step: String(route.params.step) })
    state.value = startCaminoPlayer()
    still.value = null
    return
  }
  const query = parseCaminoDevQuery(route.query, screens.value.length)
  let next: CaminoPlayerState = { ...startCaminoPlayer(), index: query.index }
  const target = screens.value[query.index]
  const choice = target ? caminoDevAnswerChoice(target, query.answer) : null
  if (target && choice !== null) next = answerCaminoScreen(next, target, choice).state
  state.value = next
  still.value = query.still
  devAwarded.value = caminoDevAwarded(chapter.value.step, query.awarded)
}

// Cambiar de capítulo (o de query) por la ruta de desarrollo reinicia el estado.
watch(() => route.fullPath, load, { immediate: true })

// ---- El método (228-27): sin sesión, sin store, sin eventos ----

/** A la portada de El método con `replace`; si el router rechaza, navegación completa: nunca pantalla en blanco. */
function goMetodoHome(): void {
  try {
    void router.replace({ name: 'guia-inicio' }).catch((err: unknown) => {
      log.warn('No se pudo volver a El método', {
        error: err instanceof Error ? err.message : String(err),
      })
      window.location.href = METODO_BACK_PATH_PREFIX
    })
  } catch (err: unknown) {
    log.warn('No se pudo volver a El método', {
      error: err instanceof Error ? err.message : String(err),
    })
    window.location.href = METODO_BACK_PATH_PREFIX
  }
}

/** Salir de un capítulo: volver un paso si se vino de la portada (no la apila dos veces), o `replace` a ella. */
function leaveMetodo(): void {
  try {
    if (metodoExitMode(router.options.history.state.back) === 'back') {
      router.back()
      return
    }
  } catch (err: unknown) {
    log.warn('No se pudo volver un paso desde El método', {
      error: err instanceof Error ? err.message : String(err),
    })
  }
  goMetodoHome()
}

/** Arma el capítulo de El método. Un número fuera de 1 a 7 o sin pantallas vuelve a la portada. */
function loadMetodo(): void {
  // Al salir de la página la ruta ya es otra: no hay nada que armar.
  if (!isMetodo || route.name !== 'metodo-capitulo') return
  if (chapter.value === null || screens.value.length === 0) {
    log.warn('Capítulo inexistente en El método', { step: String(route.params.step) })
    goMetodoHome()
    return
  }
  state.value = startCaminoPlayer()
}
watch(() => route.fullPath, loadMetodo, { immediate: true })

// Primera pantalla del splash o del ping pong (la marca local ya se escribió en `start()`).
if (session !== null && visible.value) {
  const first = screens.value[0]
  if (first !== undefined) session.shown(first.n)
}

/** Toda acción de pantalla corre acá: una excepción termina en Mi Templo, nunca queda sin atrapar (F4). */
function run(action: () => void): void {
  try {
    action()
  } catch (err: unknown) {
    if (session === null) {
      log.error(isMetodo ? 'Error en El método' : 'Error en el reproductor de desarrollo', {
        error: err instanceof Error ? err.message : String(err),
      })
      if (isMetodo) leaveMetodo()
      return
    }
    session.fail('handler', err, screen.value?.n)
  }
}

function advance(): void {
  run(() => {
    const next = advanceCaminoPlayer(state.value, screens.value.length)
    if (next === 'fin') {
      finish()
      return
    }
    state.value = next
    const entered = screens.value[next.index]
    if (session === null || entered === undefined) return
    session.shown(entered.n)
    if (entered.kind === 'cierre' && chapter.value !== null) {
      session.enterScreen('cierre', caminoCompleteBody(chapter.value, next))
    }
  })
}

/** En desarrollo, el final de un capítulo pasa al siguiente (de 1 a 7); en vivo, el cierre sale a Mi Templo. */
function finish(): void {
  run(() => {
    if (session !== null) {
      session.finish()
      return
    }
    if (isMetodo) {
      leaveMetodo()
      return
    }
    void router.replace({ name: 'camino-dev', params: { step: (chapterStep.value % 7) + 1 } })
  })
}

/** Un link del cierre de El método (228-28): solo ahí, por nombre de ruta; nunca escribe nada. */
function onLink(routeName: string): void {
  if (isMetodo) openMetodoLink(router, routeName, log)
}

function onSkip(): void {
  run(() => {
    if (session !== null) {
      session.skip(screen.value?.n ?? 0)
      return
    }
    finish()
  })
}

function onAnswer(choice: string): void {
  run(() => {
    const current = screen.value
    if (current === null) return
    const answered = answerCaminoScreen(state.value, current, choice)
    state.value = answered.state
    session?.answer(current.n, choice, answered.correct)
  })
}

onErrorCaptured((err: unknown) => {
  if (session !== null) {
    // F4: un error al dibujar una pantalla saca al alumno a Mi Templo (una sola vez, con evento).
    session.fail('render', err, screen.value?.n)
  } else {
    log.error(isMetodo ? 'Error al dibujar El método' : 'Error al dibujar el reproductor', {
      error: err instanceof Error ? err.message : String(err),
    })
    if (isMetodo) goMetodoHome()
  }
  return false
})

onBeforeUnmount(() => {
  if (session !== null) void flushCaminoEvents()
})
</script>

<style lang="scss" scoped>
.camino-player {
  position: fixed;
  inset: 0;
  overflow: hidden;
  background: var(--charcoal, #2e2a26);
}

// El método: dentro del layout (encabezado y barra de abajo), no a pantalla completa. El alto lo da la página de
// Quasar (`min-height` entre el encabezado y la barra), sin medir nada desde JS. La barra del layout ya cubre la
// zona segura, así que los márgenes del reproductor no la suman otra vez.
.camino-player--metodo {
  position: relative;
  inset: auto;
  --camino-safe-top: 0px;
  --camino-safe-bottom: 0px;
}

// Volver: siempre a la vista, encima de las pantallas, a la izquierda de los puntos de avance.
.camino-player__back {
  position: absolute;
  left: 6px;
  top: 6px;
  z-index: 10;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 44px;
  padding: 0 12px 0 8px;
  border: 0;
  background: none;
  cursor: pointer;
  font:
    500 14px 'Geologica',
    sans-serif;
  color: rgba(240, 230, 214, 0.85);
}
</style>
