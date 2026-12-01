import { defineStore } from 'pinia'
import { ref } from 'vue'
import { fetchPlanSummary } from 'src/modules/plan/api'
import type { PlanSummary } from 'src/modules/plan/types'

export type PlanSummaryLoadResult =
  | { status: 'ok'; summary: PlanSummary }
  | { status: 'error'; message: string }
  /** Llegó después de un `reset()`: se descarta y no toca el estado. */
  | { status: 'stale' }

/**
 * Fase 220: resumen del plan del alumno, compartido entre la tarjeta de planes de Oráculo y la
 * pantalla de Planes.
 *
 * - `load()` comparte el pedido en vuelo: si la portada ya pidió el resumen y el alumno entra a
 *   Planes antes de que llegue, Planes espera ese mismo pedido (DP-13). Una vez terminado, el
 *   siguiente `load()` vuelve a pedir: siempre se consulta al servidor.
 * - Una falla con resumen anterior en memoria CONSERVA ese resumen (DP-15) y deja `lastLoadOk`
 *   en false: la tarjeta decide si muestra el dato viejo o el error.
 * - `generation` se incrementa en `reset()`: una respuesta (o falla) que llega después se descarta
 *   y nunca repuebla con datos del alumno anterior (T-220-01). `MainLayout` llama a `reset()` al
 *   desloguear (lo cablea el plan 06).
 * - NO loguea (cada pantalla decide el nivel, DP-14) y NUNCA marca "visto" (D-13): esa marca vive
 *   solo en `PlanesPage`.
 */
export const usePlanSummaryStore = defineStore('planSummary', () => {
  const summary = ref<PlanSummary | null>(null)
  const loading = ref(false)
  const lastLoadOk = ref<boolean | null>(null)
  let generation = 0
  let inFlight: Promise<PlanSummaryLoadResult> | null = null

  async function run(mine: number): Promise<PlanSummaryLoadResult> {
    try {
      const data = await fetchPlanSummary()
      if (mine !== generation) return { status: 'stale' }
      summary.value = data
      lastLoadOk.value = true
      return { status: 'ok', summary: data }
    } catch (err: unknown) {
      if (mine !== generation) return { status: 'stale' }
      lastLoadOk.value = false
      return { status: 'error', message: err instanceof Error ? err.message : String(err) }
    } finally {
      if (mine === generation) loading.value = false
    }
  }

  function load(): Promise<PlanSummaryLoadResult> {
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
    summary.value = null
    loading.value = false
    lastLoadOk.value = null
  }

  /** Alias de `reset()` (convención de los composables de la app). */
  function cleanup(): void {
    reset()
  }

  return { summary, loading, lastLoadOk, load, reset, cleanup }
})
