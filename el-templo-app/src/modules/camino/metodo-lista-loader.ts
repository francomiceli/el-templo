/**
 * Carga de una lista de El método (fase 228, plan 28). Lo comparten las dos páginas (rutas y formatos): pide el
 * catálogo, arma la vista con la función pura que le toca y guarda el estado en un `ref`.
 *
 *  - `view === null` es «cargando»; después es `ok`, `vacio` o `error` (`metodo-listas.ts`).
 *  - Nunca lanza: si el pedido o el armado de la vista fallan por cualquier motivo, la vista es `error` y el
 *    alumno ve «Reintentar». El resto de El método no se entera.
 *  - Una respuesta vieja (después de un «Reintentar» o de salir de la página) se descarta: `cleanup()` la apaga.
 *  - Sin store: nadie más comparte el catálogo, así que no queda estado que limpiar al cerrar sesión.
 */
import { ref, type Ref } from 'vue'
import { fetchCaminoCatalog } from './camino-api'
import type { MetodoListaView } from './metodo-listas'
import type { CaminoCatalog } from 'src/types/camino'

export interface MetodoListaLoader {
  /** `null` mientras carga. */
  view: Ref<MetodoListaView | null>
  load: () => Promise<void>
  cleanup: () => void
}

export function createMetodoListaLoader(
  build: (catalog: CaminoCatalog | null) => MetodoListaView,
  fetchCatalog: () => Promise<CaminoCatalog | null> = fetchCaminoCatalog,
): MetodoListaLoader {
  const view = ref<MetodoListaView | null>(null)
  let current = 0

  async function load(): Promise<void> {
    const mine = ++current
    view.value = null
    let next: MetodoListaView
    try {
      next = build(await fetchCatalog())
    } catch {
      next = { state: 'error' }
    }
    if (mine === current) view.value = next
  }

  function cleanup(): void {
    current++
  }

  return { view, load, cleanup }
}
