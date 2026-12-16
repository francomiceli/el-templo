/**
 * Fase 228 (228-15): las llamadas de la app a `/api/members/camino/*`. Sin Pinia y sin Vue.
 *
 * Cada llamada lleva tope de tiempo propio (`withTimeout`): en nativo `CapacitorHttp` no aplica el
 * `timeout` de axios y un pedido colgado dejaría esperando para siempre. Ningún cuerpo lleva `userId` ni
 * `tenantId`: la identidad sale del token (T-228-15-01).
 *
 * Estas funciones SÍ propagan el error (como `fetchProfile`): quien las llama decide qué hacer. El store
 * y la cola de eventos son los que las envuelven y nunca lanzan.
 */
import { api } from 'src/boot/axios'
import { createLogger } from 'src/utils/logger'
import { NETWORK_WAIT_MS, withTimeout } from 'src/utils/with-timeout'
import type {
  CaminoCatalog,
  CaminoCatalogFormat,
  CaminoCatalogRoute,
  CaminoCompleteBody,
  CaminoEventInput,
  CaminoState,
} from 'src/types/camino'

const log = createLogger('Camino.api')

/** Estado y escrituras: 8 s. */
export const CAMINO_REQUEST_TIMEOUT_MS = NETWORK_WAIT_MS
/** Registro de pantallas: 5 s (es de mejor esfuerzo, no vale esperar más). */
export const CAMINO_EVENTS_TIMEOUT_MS = 5000

const BASE = '/members/camino'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/**
 * Chequeo mínimo de forma de lo que devuelve la API. Una respuesta con otra forma (una API vieja, un proxy
 * que devuelve HTML, un `null`) no se usa: el que llama la trata como una falla más y queda «desconocido».
 */
export function isCaminoState(value: unknown): value is CaminoState {
  if (!isRecord(value)) return false
  return (
    typeof value.eligible === 'boolean' &&
    (value.mode === 'nuevo' || value.mode === 'viejo') &&
    typeof value.on === 'boolean' &&
    Array.isArray(value.steps) &&
    typeof value.completedCount === 'number' &&
    typeof value.completed === 'boolean'
  )
}

export async function fetchCaminoState(): Promise<CaminoState> {
  const { data } = await withTimeout(
    api.get<CaminoState>(`${BASE}/state`),
    CAMINO_REQUEST_TIMEOUT_MS,
  )
  return data
}

export async function postCaminoComplete(
  step: number,
  body: CaminoCompleteBody,
): Promise<CaminoState> {
  const { data } = await withTimeout(
    api.post<CaminoState>(`${BASE}/steps/${step}/complete`, body),
    CAMINO_REQUEST_TIMEOUT_MS,
  )
  return data
}

export async function postCaminoSkip(step: number): Promise<CaminoState> {
  const { data } = await withTimeout(
    api.post<CaminoState>(`${BASE}/steps/${step}/skip`, {}),
    CAMINO_REQUEST_TIMEOUT_MS,
  )
  return data
}

export async function postCaminoSplashShown(): Promise<CaminoState> {
  const { data } = await withTimeout(
    api.post<CaminoState>(`${BASE}/splash/shown`, {}),
    CAMINO_REQUEST_TIMEOUT_MS,
  )
  return data
}

/** Lote de 1 a 20 eventos; la API responde 204. */
export async function postCaminoEvents(events: CaminoEventInput[]): Promise<void> {
  await withTimeout(api.post(`${BASE}/events`, { events }), CAMINO_EVENTS_TIMEOUT_MS)
}

/** Texto o `null`: cualquier otra cosa (número, objeto, undefined) cuenta como «sin dato». */
function textOrNull(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

/**
 * Normaliza lo que devuelve el catálogo de El método (228-28). Una respuesta que no sea un objeto con las dos
 * listas (una API vieja, un proxy que devuelve HTML, un `null`) da `null`. Una fila con forma rara (sin código,
 * sin id o sin nombre) se descarta sin tirar abajo el resto; un `description` o `displayName` que no sea texto
 * queda en `null`.
 */
export function parseCaminoCatalog(value: unknown): CaminoCatalog | null {
  if (!isRecord(value) || !Array.isArray(value.routes) || !Array.isArray(value.formats)) return null
  const routes: CaminoCatalogRoute[] = []
  for (const row of value.routes as unknown[]) {
    if (!isRecord(row) || typeof row.code !== 'string') continue
    routes.push({
      code: row.code,
      displayName: textOrNull(row.displayName),
      description: textOrNull(row.description),
    })
  }
  const formats: CaminoCatalogFormat[] = []
  for (const row of value.formats as unknown[]) {
    if (!isRecord(row) || typeof row.id !== 'number' || typeof row.name !== 'string') continue
    formats.push({ id: row.id, name: row.name, description: textOrNull(row.description) })
  }
  return { routes, formats }
}

/**
 * Catálogo de El método: rutas y formatos usados en clase. A diferencia de las demás llamadas, NUNCA lanza: con
 * una falla de red, un 401/500, más de 8 s o una forma rara devuelve `null` y la pantalla muestra «Reintentar».
 */
export async function fetchCaminoCatalog(): Promise<CaminoCatalog | null> {
  try {
    const { data } = await withTimeout(
      api.get<unknown>(`${BASE}/catalog`),
      CAMINO_REQUEST_TIMEOUT_MS,
    )
    const catalog = parseCaminoCatalog(data)
    if (catalog === null) log.warn('El catálogo de El método llegó con otra forma')
    return catalog
  } catch (err: unknown) {
    log.warn('No se pudo cargar el catálogo de El método', {
      error: err instanceof Error ? err.message : String(err),
    })
    return null
  }
}
