import { defineStore } from 'pinia'
import { ref } from 'vue'
import { fetchAchievements } from 'src/modules/share/achievement-api'
import type { AchievementsData } from 'src/modules/share/achievement-types'

/**
 * - `ok`: llegaron las hazañas del alumno.
 * - `ineligible`: el servidor dice que este alumno no tiene hazañas (`data` queda en null).
 * - `error`: falló el pedido (se conserva el dato anterior, si había).
 * - `stale`: la respuesta llegó después de un `reset()` y se descartó.
 */
export type AchievementsLoadResult = 'ok' | 'error' | 'stale' | 'ineligible'

/**
 * Fase 226 (plan 10): las hazañas del alumno, compartidas entre la barra de Mi Templo, «Mis
 * hazañas» y el aviso de la hazaña nueva.
 *
 * - `load()` comparte el pedido en vuelo: si la barra ya pidió las hazañas y el alumno entra a
 *   «Mis hazañas» antes de que lleguen, esa pantalla espera el mismo pedido. Terminado el pedido, el
 *   siguiente `load()` vuelve a pedir: siempre se consulta al servidor (así, al volver de compartir,
 *   llega el `shared` nuevo; por eso no hay un `markShared` acá).
 * - Una falla con datos anteriores en memoria CONSERVA esos datos y deja `lastLoadOk` en false: la
 *   pantalla decide si muestra el dato viejo o el error.
 * - `generation` sube en `reset()`: una respuesta (o falla) que llega después se descarta y nunca
 *   puebla con las hazañas del alumno anterior (T-226-24). `MainLayout` llama a `reset()` al cerrar
 *   sesión.
 * - NO loguea: decide cada pantalla.
 */
export const useAchievementsStore = defineStore('achievements', () => {
  const data = ref<AchievementsData | null>(null)
  const loading = ref(false)
  const lastLoadOk = ref<boolean | null>(null)
  let generation = 0
  let inFlight: Promise<AchievementsLoadResult> | null = null

  async function run(mine: number): Promise<AchievementsLoadResult> {
    try {
      const response = await fetchAchievements()
      if (mine !== generation) return 'stale'
      lastLoadOk.value = true
      if (!response.eligible) {
        data.value = null
        return 'ineligible'
      }
      data.value = response
      return 'ok'
    } catch {
      if (mine !== generation) return 'stale'
      lastLoadOk.value = false
      return 'error'
    } finally {
      if (mine === generation) loading.value = false
    }
  }

  function load(): Promise<AchievementsLoadResult> {
    if (inFlight) return inFlight
    loading.value = true
    const request = run(generation)
    inFlight = request
    // Se registra antes de que nadie más espere `request`: cuando el que llamó retoma, ya está libre.
    void request.finally(() => {
      if (inFlight === request) inFlight = null
    })
    return request
  }

  /** Vuelve todo al estado inicial y descarta cualquier respuesta en vuelo. */
  function reset(): void {
    generation++
    inFlight = null
    data.value = null
    loading.value = false
    lastLoadOk.value = null
  }

  /** Alias de `reset()` (convención de los composables de la app). */
  function cleanup(): void {
    reset()
  }

  return { data, loading, lastLoadOk, load, reset, cleanup }
})
