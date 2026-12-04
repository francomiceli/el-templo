import { defineStore } from 'pinia'
import { ref } from 'vue'
import { api } from 'src/boot/axios'
import { ANATOMIA_ALUMNOS_ENABLED } from 'src/config/featureFlags'
import { comienzoSkipMusculos } from 'src/modules/guia/comienzo-sections'
import { createLogger } from 'src/utils/logger'
import type { ComienzoState } from 'src/types/comienzo'

const log = createLogger('useComienzoStore')

/**
 * Fase 222.1: estado de El comienzo del alumno.
 *
 * - El servidor decide qué sección está abierta (D-04): la app solo pide marcar leída la que el servidor dice
 *   pendiente y abierta (`state.current === n && state.currentReady`). Si alguien manda otra, el servidor
 *   responde 409; acá ni se intenta (DP-6).
 * - Fail-open (DP-8): una falla de carga no rompe nada. `state` queda en null, `loaded` en true y
 *   `lastLoadOk` en false (nunca null). Con eso `comienzoAutoOpenStatus` da `'none'` y "Empezá acá" se abre
 *   como siempre, y el slot de Mi Templo queda oculto.
 * - Las respuestas de `markReadIfCurrent` y `markClosed` invalidan cualquier `load()` en vuelo
 *   (`mutationEpoch`): un GET que salió antes de la escritura no pisa el estado que ella dejó.
 * - `load()` comparte el pedido en vuelo: dos llamadas seguidas hacen un solo `GET`.
 * - `generation` sube en `reset()`: una respuesta que llega tarde (el logout a mitad de pedido) se descarta y
 *   nunca repuebla con el avance del alumno anterior (T-222.1-21).
 * - `reset()` al desloguear (lo llama `MainLayout`); `cleanup()` es un alias.
 */
export const useComienzoStore = defineStore('comienzo', () => {
  const state = ref<ComienzoState | null>(null)
  const loaded = ref(false)
  const lastLoadOk = ref<boolean | null>(null)
  const loading = ref(false)
  let generation = 0
  // Sube con cada respuesta de una mutación (read/close). Un `load()` que se inició antes de esa respuesta
  // trae un estado anterior a la escritura: se descarta, no pisa lo que la mutación dejó (WR-03).
  let mutationEpoch = 0
  let inFlight: Promise<void> | null = null

  async function fetchState(mine: number): Promise<void> {
    const epoch = mutationEpoch
    try {
      const { data } = await api.get<ComienzoState>('/members/comienzo/state')
      if (mine !== generation || epoch !== mutationEpoch) return
      state.value = data ?? null
      loaded.value = true
      lastLoadOk.value = true
    } catch (err: unknown) {
      if (mine !== generation || epoch !== mutationEpoch) return
      state.value = null
      loaded.value = true
      lastLoadOk.value = false
      log.warn('Failed to load El comienzo state', {
        error: err instanceof Error ? err.message : String(err),
      })
    }
  }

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

  /** El estado que devuelve una mutación es el más nuevo: invalida cualquier `load()` que ya estaba en vuelo. */
  function applyMutation(data: ComienzoState): void {
    mutationEpoch++
    state.value = data
  }

  /**
   * Marca leída la sección `n` si el servidor la tiene como pendiente y abierta. Si el estado en memoria no
   * dice que `n` está abierta y pendiente (no hay estado, o está viejo: la clase se marcó después de la
   * última carga), vuelve a pedirlo al servidor y recién ahí decide. Así nunca se postea una sección que el
   * servidor no tiene como pendiente, y una lectura no se pierde por un estado viejo. true solo si el POST
   * salió bien y el estado sigue siendo de esta cuenta; falla → `log.warn`, false y el estado queda como
   * estaba.
   */
  async function markReadIfCurrent(n: number): Promise<boolean> {
    const known = state.value
    if (!known || !known.eligible || known.current !== n || !known.currentReady) await load()
    const current = state.value
    if (!current || !current.eligible || current.current !== n || !current.currentReady) {
      return false
    }
    const mine = generation
    try {
      const { data } = await api.post<ComienzoState>(`/members/comienzo/sections/${n}/read`, {
        skipMusculos: comienzoSkipMusculos(n, ANATOMIA_ALUMNOS_ENABLED),
      })
      if (mine !== generation) return false
      if (data) applyMutation(data)
      return true
    } catch (err: unknown) {
      log.warn('Failed to mark El comienzo section as read', {
        section: n,
        error: err instanceof Error ? err.message : String(err),
      })
      return false
    }
  }

  /** Estampa el cierre de la tarjeta: solo si terminó y todavía no lo vio. Una falla no lanza. */
  async function markClosed(): Promise<void> {
    const current = state.value
    if (!current || !current.eligible || !current.completed || current.closed) return
    const mine = generation
    try {
      const { data } = await api.post<ComienzoState>('/members/comienzo/close', {})
      if (mine !== generation) return
      if (data) applyMutation(data)
    } catch (err: unknown) {
      log.warn('Failed to close El comienzo', {
        error: err instanceof Error ? err.message : String(err),
      })
    }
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

  return { state, loaded, lastLoadOk, loading, load, markReadIfCurrent, markClosed, reset, cleanup }
})
