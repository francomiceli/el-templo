<template>
  <div class="camino-player">
    <CaminoScreenView
      v-if="chapter !== null && screen !== null"
      :key="`${chapter.step}:${state.index}`"
      :chapter="chapter"
      :screen="screen"
      :index="state.index"
      :total="screens.length"
      :state="state"
      :mode="mode"
      :still="still"
      @next="advance"
      @skip="finish"
      @answer="onAnswer"
      @primary="advance"
      @secondary="finish"
    />
  </div>
</template>

<script setup lang="ts">
// Página del reproductor de Tu camino. En 228-13 solo corre en modo `dev` (ruta `camino-dev`): recorre los
// siete capítulos con el contenido real, sin red, sin eventos y sin almacenamiento. El splash, los ping
// pongs y El método se conectan en 228-17 y 228-27. La lógica vive en `player.ts`; acá solo se juntan
// la máquina y las pantallas.
import { computed, onErrorCaptured, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { createLogger } from 'src/utils/logger'
import { caminoChapter } from '../camino-content'
import {
  advanceCaminoPlayer,
  answerCaminoScreen,
  caminoScreensFor,
  startCaminoPlayer,
  type CaminoPlayerMode,
  type CaminoPlayerState,
} from '../player'
import { caminoDevAnswerChoice, parseCaminoDevQuery, type CaminoDevStill } from '../screen-view'
import CaminoScreenView from '../components/CaminoScreenView.vue'

const log = createLogger('Camino')
const route = useRoute()
const router = useRouter()

/** Hasta 228-17 cualquier valor de `meta.caminoPlayerMode` se trata como `dev`. */
const mode: CaminoPlayerMode = 'dev'

const step = computed(() => {
  const raw = route.params.step
  return Number(Array.isArray(raw) ? raw[0] : raw)
})
const chapter = computed(() => caminoChapter(step.value))
const screens = computed(() => (chapter.value ? caminoScreensFor(chapter.value, mode) : []))

const state = ref<CaminoPlayerState>(startCaminoPlayer())
const still = ref<CaminoDevStill | null>(null)
const screen = computed(() => screens.value[state.value.index] ?? null)

/** Arma el estado inicial: capítulo de la ruta y, si vienen, `?s=`, `?r=` y `?f=` (capturas). */
function load(): void {
  // Al salir de la página la ruta ya es otra: no hay nada que armar (ni que avisar).
  if (route.name !== 'camino-dev') return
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

// Cambiar de capítulo (o de query) por la ruta reinicia el estado.
watch(() => route.fullPath, load, { immediate: true })

function advance(): void {
  const next = advanceCaminoPlayer(state.value, screens.value.length)
  if (next === 'fin') {
    finish()
    return
  }
  state.value = next
}

/** En desarrollo, el final de un capítulo (o saltearlo) pasa al siguiente, en ronda de 1 a 7. */
function finish(): void {
  void router.replace({ name: 'camino-dev', params: { step: (step.value % 7) + 1 } })
}

function onAnswer(choice: string): void {
  const current = screen.value
  if (current === null) return
  state.value = answerCaminoScreen(state.value, current, choice).state
}

onErrorCaptured((err: unknown) => {
  log.error('Error al dibujar el reproductor', {
    error: err instanceof Error ? err.message : String(err),
  })
  return false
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
