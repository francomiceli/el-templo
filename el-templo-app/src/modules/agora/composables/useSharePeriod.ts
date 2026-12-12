import { ref } from 'vue'
import type { Ref } from 'vue'
import { fetchSharePeriod } from 'src/modules/share/period-api'
import type { SharePeriodResponse } from 'src/modules/share/period-api'
import { createLogger } from 'src/utils/logger'

// Fase 227 (plan 15; D-09, D-11, T-227-37; UI-SPEC B «Carga» y «Error al cargar»): la carga de los
// datos de la tarjeta «Tu resumen» de Ágora. La pantalla (plan 16) decide qué dibujar con
// `periodTabs`/`initialPeriodTab`; acá solo se pide y se cuida que una respuesta vieja no pise a
// la nueva.
//
// - Cada `load` sube una generación; lo que llega de una generación anterior, o después de
//   `cleanup()`, se descarta (ni datos, ni estado, ni registro).
// - Error al cargar: `status: 'error'`, `data: null` y un `createLogger().error`. No hay cuadro de
//   error: la tarjeta es optativa y simplemente no se dibuja.
// - El composable no se engancha al ciclo de vida: la página llama a `cleanup()` al salir y a
//   `load()` de nuevo al volver de compartir (así la tarjeta muestra «ya compartido»).

const log = createLogger('agora-period')

export type SharePeriodStatus = 'idle' | 'loading' | 'ready' | 'error'

export interface UseSharePeriod {
  status: Ref<SharePeriodStatus>
  data: Ref<SharePeriodResponse | null>
  load: () => Promise<void>
  cleanup: () => void
}

export function useSharePeriod(): UseSharePeriod {
  const status = ref<SharePeriodStatus>('idle')
  const data = ref<SharePeriodResponse | null>(null)
  let generation = 0

  async function load(): Promise<void> {
    generation += 1
    const mine = generation
    status.value = 'loading'
    try {
      const response = await fetchSharePeriod()
      if (mine !== generation) return
      data.value = response
      status.value = 'ready'
    } catch (err: unknown) {
      if (mine !== generation) return
      data.value = null
      status.value = 'error'
      log.error('No se pudo cargar la tarjeta de la semana y el mes', {
        err: err instanceof Error ? err.message : String(err),
      })
    }
  }

  function cleanup(): void {
    generation += 1
  }

  return { status, data, load, cleanup }
}
