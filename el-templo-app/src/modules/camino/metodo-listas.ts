/**
 * Las dos listas de El método (fase 228, plan 28): las rutas con su línea de «qué trabaja» y los formatos usados
 * en clase. Vistas PURAS (sin Vue, sin red): reciben lo que devolvió `fetchCaminoCatalog` y arman las filas.
 *
 * Nunca queda un renglón vacío: una fila sin nombre se descarta y una línea nula o en blanco no se dibuja.
 */
import { getRouteLabel } from 'src/constants/route-labels'
import type { CaminoCatalog } from 'src/types/camino'

export interface MetodoListaRow {
  key: string
  name: string
  /** «Qué trabaja» o cómo se juega; `null` si el catálogo no trae texto (no se inventa ninguno). */
  line: string | null
}

export type MetodoListaView =
  | { state: 'ok'; rows: MetodoListaRow[] }
  | { state: 'vacio' }
  | { state: 'error' }

function cleanText(value: string | null | undefined): string | null {
  const text = typeof value === 'string' ? value.trim() : ''
  return text === '' ? null : text
}

/** Arma la vista descartando filas sin nombre y claves repetidas (la primera gana). */
function toView(rows: MetodoListaRow[]): MetodoListaView {
  const seen = new Set<string>()
  const clean = rows.filter((row) => {
    if (row.name === '' || seen.has(row.key)) return false
    seen.add(row.key)
    return true
  })
  return clean.length === 0 ? { state: 'vacio' } : { state: 'ok', rows: clean }
}

/**
 * Rutas, en el orden del servidor. El nombre es `displayName ?? getRouteLabel(code)`: HT, NC y QC no tienen nombre
 * en la base (A5) y salen como Hip Thrust, Nordic Curl y Quad Curl solo acá. Un `displayName` en blanco cuenta
 * como sin nombre; si tampoco hay etiqueta se muestra el código.
 */
export function buildMetodoRutasView(catalog: CaminoCatalog | null): MetodoListaView {
  if (catalog === null) return { state: 'error' }
  return toView(
    catalog.routes.map((route) => ({
      key: route.code,
      name: cleanText(route.displayName) ?? cleanText(getRouteLabel(route.code)) ?? '',
      line: cleanText(route.description),
    })),
  )
}

/** Formatos usados en clase, en el orden del servidor. */
export function buildMetodoFormatosView(catalog: CaminoCatalog | null): MetodoListaView {
  if (catalog === null) return { state: 'error' }
  return toView(
    catalog.formats.map((format) => ({
      key: String(format.id),
      name: cleanText(format.name) ?? '',
      line: cleanText(format.description),
    })),
  )
}
