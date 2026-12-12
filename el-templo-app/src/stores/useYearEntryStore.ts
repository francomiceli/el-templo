import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { fetchYearSummary } from 'src/modules/share/year-api'
import { buildYearEntryModel } from 'src/modules/share/year-entry'
import type { YearSummaryResponse } from 'src/modules/share/year-types'
import { createLogger } from 'src/utils/logger'

const log = createLogger('useYearEntryStore')

/**
 * Entrada «Tu 2026» de Mi Templo: el resumen del año que la alimenta.
 *
 * Vive en un store (y no dentro del componente) para que Mi Templo le reserve el lugar como al resto de
 * sus tarjetas (fase 203): `loaded`, `lastLoadOk` y `hasEntry` entran a `resolveMiTemploSlots`.
 *
 * - Fail-open: una falla no rompe nada. `loaded` queda en true y `lastLoadOk` en false (nunca null); lo
 *   que ya se había cargado se conserva (la entrada sigue a la vista con el dato anterior) y el flag
 *   «tuvo contenido» no se pisa.
 * - `load()` comparte el pedido en vuelo: dos llamadas seguidas hacen un solo `GET`.
 * - `generation` sube en `reset()`: una respuesta que llega tarde (el logout a mitad de pedido) se descarta
 *   y nunca repuebla con el año del alumno anterior.
 * - `reset()` al desloguear (lo llama `MainLayout`); `cleanup()` es un alias.
 */
export const useYearEntryStore = defineStore('yearEntry', () => {
  const summary = ref<YearSummaryResponse | null>(null)
  const loaded = ref(false)
  const lastLoadOk = ref<boolean | null>(null)
  let generation = 0
  let inFlight: Promise<void> | null = null

  /** Lo que se dibuja; `null` si no hay entrada (no elegible, sin tarjetas o sin dato). */
  const model = computed(() => buildYearEntryModel(summary.value))
  const hasEntry = computed(() => model.value !== null)

  async function fetchSummary(mine: number): Promise<void> {
    try {
      const data = await fetchYearSummary()
      if (mine !== generation) return
      summary.value = data
      loaded.value = true
      lastLoadOk.value = true
    } catch (err: unknown) {
      if (mine !== generation) return
      loaded.value = true
      lastLoadOk.value = false
      log.warn('No se pudo cargar la entrada del resumen del año', {
        error: err instanceof Error ? err.message : String(err),
      })
    }
  }

  function load(): Promise<void> {
    if (inFlight) return inFlight
    const mine = generation
    const pending: Promise<void> = fetchSummary(mine).finally(() => {
      // Solo el pedido vigente limpia: uno viejo (tras un reset) no pisa al nuevo.
      if (inFlight === pending) inFlight = null
    })
    inFlight = pending
    return pending
  }

  function reset(): void {
    generation++
    inFlight = null
    summary.value = null
    loaded.value = false
    lastLoadOk.value = null
  }

  return { summary, loaded, lastLoadOk, model, hasEntry, load, reset, cleanup: reset }
})
