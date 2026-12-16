/**
 * Fase 228 (228-15, REQ-17, F7): cola de eventos de pantalla de Tu camino. «Mejor esfuerzo»:
 *
 * - `trackCaminoEvent` no devuelve promesa y nunca espera a la red: no bloquea un toque ni la navegación.
 * - Tope de 50 eventos en memoria: pasado el tope se descarta el más viejo antes que crecer.
 * - Lotes de hasta 20 (el máximo del schema de la API); se manda a los 10 eventos o a los 2 s.
 * - Un lote que falla (red, 400, 429, 500, tope de 5 s) se descarta con un `log.warn`: sin reintentos, así
 *   una falla nunca multiplica pedidos contra los topes de la API (T-228-15-02).
 * - Sin `localStorage` ni ninguna otra persistencia: lo pendiente se pierde si la app se cierra (aceptado).
 * - Solo viajan claves de pantalla, opción elegida y versión; nunca email, nombre ni token (T-228-15-03).
 *
 * Es estado de módulo (sin Pinia ni Vue). `resetCaminoEvents()` va en el cierre de sesión.
 */
import { Capacitor } from '@capacitor/core'
import { postCaminoEvents } from 'src/modules/camino/camino-api'
import { getAppVersion } from 'src/utils/app-version'
import { toSignupPlatform } from 'src/utils/attribution'
import { createLogger } from 'src/utils/logger'
import type { CaminoEventInput } from 'src/types/camino'

const log = createLogger('Camino.events')

export const CAMINO_EVENTS_MAX_QUEUE = 50
export const CAMINO_EVENTS_BATCH = 20
export const CAMINO_EVENTS_FLUSH_AT = 10
export const CAMINO_EVENTS_DELAY_MS = 2000

const APP_VERSION_MAX = 20

export type CaminoEventDraft = Omit<CaminoEventInput, 'appVersion' | 'platform'>

let queue: CaminoEventDraft[] = []
let timer: ReturnType<typeof setTimeout> | null = null
let sending: Promise<void> | null = null
// Sube en `resetCaminoEvents()`: un envío en vuelo de la sesión anterior no sigue con la cola nueva.
let generation = 0

function clearTimer(): void {
  if (timer !== null) {
    clearTimeout(timer)
    timer = null
  }
}

/** Datos del dispositivo que se agregan a cada evento al enviarlo. Nunca rechaza. */
async function deviceInfo(): Promise<Pick<CaminoEventInput, 'appVersion' | 'platform'>> {
  let appVersion: string | undefined
  try {
    appVersion = (await getAppVersion()).slice(0, APP_VERSION_MAX)
  } catch (err: unknown) {
    log.warn('No se pudo leer la versión de la app', {
      error: err instanceof Error ? err.message : String(err),
    })
  }
  let platform: CaminoEventInput['platform']
  try {
    platform = toSignupPlatform(Capacitor.getPlatform())
  } catch (err: unknown) {
    log.warn('No se pudo leer la plataforma', {
      error: err instanceof Error ? err.message : String(err),
    })
  }
  return { appVersion, platform }
}

async function drain(mine: number): Promise<void> {
  while (queue.length > 0 && mine === generation) {
    const batch = queue.splice(0, CAMINO_EVENTS_BATCH)
    try {
      const device = await deviceInfo()
      if (mine !== generation) return
      await postCaminoEvents(batch.map((draft) => ({ ...draft, ...device })))
    } catch (err: unknown) {
      log.warn('No se pudieron registrar pantallas de Tu camino', {
        count: batch.length,
        error: err instanceof Error ? err.message : String(err),
      })
    }
  }
}

/**
 * Manda ya lo pendiente (en lotes de hasta 20) y resuelve cuando termina. Nunca rechaza. Si ya hay un envío
 * en curso, espera a ese (que vacía la cola entera).
 */
export function flushCaminoEvents(): Promise<void> {
  clearTimer()
  if (sending) return sending
  const mine = generation
  const pending: Promise<void> = drain(mine)
    .catch((err: unknown) => {
      log.warn('Falló el envío de pantallas de Tu camino', {
        error: err instanceof Error ? err.message : String(err),
      })
    })
    .finally(() => {
      if (sending === pending) sending = null
    })
  sending = pending
  return pending
}

/** Anota que una pantalla se vio, se respondió, etc. No devuelve nada, no espera a la red y nunca falla. */
export function trackCaminoEvent(input: CaminoEventDraft): void {
  queue.push(input)
  while (queue.length > CAMINO_EVENTS_MAX_QUEUE) queue.shift()
  if (queue.length >= CAMINO_EVENTS_FLUSH_AT) {
    void flushCaminoEvents()
    return
  }
  if (timer === null) {
    timer = setTimeout(() => {
      timer = null
      void flushCaminoEvents()
    }, CAMINO_EVENTS_DELAY_MS)
  }
}

/** Cierre de sesión: vacía la cola, cancela el temporizador y suelta cualquier envío en curso. */
export function resetCaminoEvents(): void {
  generation++
  queue = []
  clearTimer()
  sending = null
}
