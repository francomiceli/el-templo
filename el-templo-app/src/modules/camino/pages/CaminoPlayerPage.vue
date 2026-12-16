<template>
  <div class="camino-player">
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
      @next="advance"
      @skip="onSkip"
      @answer="onAnswer"
      @primary="advance"
      @secondary="finish"
    />
  </div>
</template>

<script setup lang="ts">
// Página del reproductor de Tu camino. Tiene tres usos:
//  - `camino-splash` (/bienvenida) y `camino-ping-pong` (/tu-camino/:step): el reproductor del alumno
//    (228-17). Toda la lógica de salida y de registro vive en `player-session.ts`; acá solo se juntan la
//    máquina, las pantallas y las dependencias reales. CUALQUIER falla (contenido, dibujo, manejador)
//    termina en Mi Templo con `replace`, y el botón de saltar nunca espera a la red (R-01).
//  - `camino-dev`: recorre los siete capítulos con el contenido real, sin red, sin eventos y sin
//    almacenamiento (228-13). No cambia.
//  - El método (228-27) se conecta después.
// La lógica de pantallas vive en `player.ts`; los textos, en `camino-content.ts`.
import { computed, onBeforeUnmount, onErrorCaptured, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from 'src/stores/useAuthStore'
import { useCaminoStore } from 'src/stores/useCaminoStore'
import { useUserStore } from 'src/stores/useUserStore'
import { createLogger } from 'src/utils/logger'
import { caminoChapter } from '../camino-content'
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
import { caminoDevAnswerChoice, parseCaminoDevQuery, type CaminoDevStill } from '../screen-view'
import { hasLocalSplashMark, writeLocalSplashMark } from '../splash-mark'
import CaminoScreenView from '../components/CaminoScreenView.vue'

// `props: true` en la ruta del ping pong entrega `step`; la página lo lee de la ruta igual.
const props = defineProps<{ step?: string }>()

const log = createLogger('Camino')
const route = useRoute()
const router = useRouter()

/** Ruta del alumno (splash o ping pong) o la de desarrollo: se decide una vez, al montar. */
const live = route.name === 'camino-splash' || route.name === 'camino-ping-pong'
const mode: CaminoPlayerMode = live
  ? route.name === 'camino-splash'
    ? 'splash'
    : 'pingpong'
  : 'dev'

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
  return Number(Array.isArray(raw) ? raw[0] : raw)
})
const chapter = computed(() => (live && !visible.value ? null : caminoChapter(chapterStep.value)))
const screens = computed(() => (chapter.value ? caminoScreensFor(chapter.value, mode) : []))

const state = ref<CaminoPlayerState>(startCaminoPlayer())
const still = ref<CaminoDevStill | null>(null)
const screen = computed(() => screens.value[state.value.index] ?? null)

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
}

// Cambiar de capítulo (o de query) por la ruta de desarrollo reinicia el estado.
watch(() => route.fullPath, load, { immediate: true })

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
      log.error('Error en el reproductor de desarrollo', {
        error: err instanceof Error ? err.message : String(err),
      })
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
    void router.replace({ name: 'camino-dev', params: { step: (chapterStep.value % 7) + 1 } })
  })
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
    log.error('Error al dibujar el reproductor', {
      error: err instanceof Error ? err.message : String(err),
    })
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
</style>
