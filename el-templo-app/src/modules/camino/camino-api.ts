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
import { NETWORK_WAIT_MS, withTimeout } from 'src/utils/with-timeout'
import type { CaminoCompleteBody, CaminoEventInput, CaminoState } from 'src/types/camino'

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
