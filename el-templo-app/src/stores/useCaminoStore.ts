import { defineStore } from 'pinia'
import { ref } from 'vue'
import {
  fetchCaminoState,
  isCaminoState,
  postCaminoComplete,
  postCaminoSkip,
  postCaminoSplashShown,
} from 'src/modules/camino/camino-api'
import { createLogger } from 'src/utils/logger'
import type { CaminoCompleteBody, CaminoState } from 'src/types/camino'

const log = createLogger('useCaminoStore')

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

/**
 * Fase 228 (228-15): estado de Tu camino (el camino nuevo de 7 capítulos) del alumno.
 *
 * Todo «fallar abierto» (T-12 c y d, R-01): nada de acá frena la entrada ni el avance del alumno.
 *
 * - F8 (parte store): si el estado no carga (red, 401, 500, tope de 8 s, respuesta con otra forma), `state`
 *   queda en null, `loaded` en true y `lastLoadOk` en false: no hay tarjeta nueva. La otra mitad de F8
 *   («ComienzoCard no se muestra a `mode: 'nuevo'`») es de `MiTemplo.vue` (plan 228-19).
 * - F6: `completeStep` y `skipStep` resuelven `false` ante cualquier falla y el estado queda como estaba. No
 *   consultan el estado antes: el servidor decide (404/409); la app no filtra pasos.
 * - F5: `markSplashShown` resuelve siempre; si falla se anota y el estado no cambia.
 * - Ninguna función de este store propaga un error hacia quien la llama.
 * - Las respuestas de las escrituras invalidan cualquier `load()` en vuelo (`mutationEpoch`): un GET que
 *   salió antes de la escritura no pisa el estado que ella dejó.
 * - `load()` comparte el pedido en vuelo: dos llamadas seguidas hacen un solo `GET`.
 * - `generation` sube en `reset()`: una respuesta que llega después del logout se descarta y nunca repuebla
 *   con el avance del alumno anterior (T-228-15-04).
 * - No guarda nada en el dispositivo: la marca local del splash es de los planes 228-16 y 228-17.
 * - `reset()` al desloguear; `cleanup()` es un alias.
 */
export const useCaminoStore = defineStore('camino', () => {
  const state = ref<CaminoState | null>(null)
  const loaded = ref(false)
  const lastLoadOk = ref<boolean | null>(null)
  const loading = ref(false)
  let generation = 0
  // Sube con cada respuesta de una escritura. Un `load()` iniciado antes trae un estado anterior: se descarta.
  let mutationEpoch = 0
  let inFlight: Promise<void> | null = null

  async function fetchState(mine: number): Promise<void> {
    const epoch = mutationEpoch
    try {
      const data = await fetchCaminoState()
      if (mine !== generation || epoch !== mutationEpoch) return
      if (!isCaminoState(data)) {
        state.value = null
        loaded.value = true
        lastLoadOk.value = false
        log.warn('Tu camino devolvió una respuesta con forma inesperada')
        return
      }
      state.value = data
      loaded.value = true
      lastLoadOk.value = true
    } catch (err: unknown) {
      if (mine !== generation || epoch !== mutationEpoch) return
      state.value = null
      loaded.value = true
      lastLoadOk.value = false
      log.warn('No se pudo cargar Tu camino', { error: errorMessage(err) })
    }
  }

  /** Carga el estado. Nunca rechaza: si falla, queda `state` null y `lastLoadOk` false. */
  function load(): Promise<void> {
    if (inFlight) return inFlight
    const mine = generation
    loading.value = true
    const pending: Promise<void> = fetchState(mine).finally(() => {
      // Solo el pedido vigente limpia: uno viejo (tras un reset) no pisa al nuevo.
      if (inFlight === pending && mine === generation) {
        inFlight = null
        loading.value = false
      }
    })
    inFlight = pending
    return pending
  }

  /** El estado que devuelve una escritura es el más nuevo: invalida cualquier `load()` en vuelo. */
  function applyMutation(data: CaminoState): void {
    mutationEpoch++
    state.value = data
    loaded.value = true
    lastLoadOk.value = true
  }

  /**
   * Corre una escritura y aplica su respuesta. true solo si salió bien, la respuesta tiene la forma esperada
   * y el estado sigue siendo de esta cuenta. Cualquier otra cosa: `log.warn`, false y el estado no cambia.
   */
  async function runWrite(
    label: string,
    context: Record<string, unknown>,
    call: () => Promise<CaminoState>,
  ): Promise<boolean> {
    const mine = generation
    try {
      const data = await call()
      if (mine !== generation) return false
      if (!isCaminoState(data)) {
        log.warn(`${label}: respuesta con forma inesperada`, context)
        return false
      }
      applyMutation(data)
      return true
    } catch (err: unknown) {
      log.warn(label, { ...context, error: errorMessage(err) })
      return false
    }
  }

  /** Completa el capítulo `step`. true si el servidor lo guardó; si no, false (el reproductor sigue igual). */
  function completeStep(step: number, body: CaminoCompleteBody = {}): Promise<boolean> {
    return runWrite('No se pudo completar un capítulo de Tu camino', { step }, () =>
      postCaminoComplete(step, body),
    )
  }

  /** Saltea el capítulo `step`. true si el servidor lo guardó; si no, false. */
  function skipStep(step: number): Promise<boolean> {
    return runWrite('No se pudo saltear un capítulo de Tu camino', { step }, () =>
      postCaminoSkip(step),
    )
  }

  /** Marca el splash como ofrecido. Resuelve siempre; una falla se anota y no cambia nada. */
  async function markSplashShown(): Promise<void> {
    await runWrite('No se pudo marcar el splash de Tu camino', {}, () => postCaminoSplashShown())
  }

  /** Vuelve todo al estado inicial y descarta cualquier respuesta en vuelo. */
  function reset(): void {
    generation++
    inFlight = null
    state.value = null
    loaded.value = false
    lastLoadOk.value = null
    loading.value = false
  }

  /** Alias de `reset()` (convención de los composables y stores de la app). */
  function cleanup(): void {
    reset()
  }

  return {
    state,
    loaded,
    lastLoadOk,
    loading,
    load,
    completeStep,
    skipStep,
    markSplashShown,
    reset,
    cleanup,
  }
})
