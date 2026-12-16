import axios from 'axios'
import { createLogger } from 'src/utils/logger'
import { postShareEvent } from './share-api'
import type { PieceKey } from './types'

// Fase 223 (plan 14, D-09): el aviso a pantalla completa le avisa al servidor que se mostró con el
// evento `presented`. Es lo que hace que la pieza no se repita en cada apertura, así que si el
// primer intento falla se reintenta un par de veces. Si igual no llega, la pieza puede volver a
// ofrecerse en otra apertura (nunca dos veces en la misma: eso lo cuida el splash).

const log = createLogger('present-piece')

/** Esperas antes del 2.º y del 3.º intento. */
export const PRESENTED_RETRY_DELAYS_MS: readonly number[] = [2000, 6000]

export interface PresentDeps {
  post: (key: PieceKey) => Promise<unknown>
  wait: (ms: number) => Promise<void>
  /** El alumno cerró sesión o la pantalla se fue: ya no tiene sentido seguir intentando. */
  isCancelled: () => boolean
}

const DEFAULT_DEPS: PresentDeps = {
  post: (key) => postShareEvent(key, 'presented'),
  wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  isCancelled: () => false,
}

/**
 * El servidor contestó que ese aviso no corresponde (400 a 499, salvo el 429). Un 400 de `presented`
 * es un aviso que ya no vale (la semana o el mes dejaron de ser los que se ofrecen, la pieza no
 * existe): repetir el pedido no cambia la respuesta y solo suma eventos contra el tope por alumno.
 * El 429 sí se reintenta: es ese mismo tope y se levanta con el minuto. Los cortes de red (sin
 * respuesta) y los 5xx también.
 */
export function isRejectedByServer(err: unknown): boolean {
  if (!axios.isAxiosError(err)) return false
  const status = err.response?.status
  return status !== undefined && status >= 400 && status <= 499 && status !== 429
}

/**
 * Manda `presented` y lo reintenta si falla (3 intentos en total, salvo un rechazo del servidor:
 * ese corta al primer intento). Nunca lanza: devuelve `true` si
 * el servidor lo recibió. Un evento que falla jamás frena al alumno.
 */
export async function sendPresented(
  key: PieceKey,
  deps: Partial<PresentDeps> = {},
): Promise<boolean> {
  const { post, wait, isCancelled }: PresentDeps = { ...DEFAULT_DEPS, ...deps }
  for (let attempt = 0; attempt <= PRESENTED_RETRY_DELAYS_MS.length; attempt++) {
    try {
      await post(key)
      return true
    } catch (err: unknown) {
      log.warn('No se pudo registrar que la pieza se mostró', {
        attempt: attempt + 1,
        message: err instanceof Error ? err.message : String(err),
      })
      if (isRejectedByServer(err)) return false
    }
    const delay = PRESENTED_RETRY_DELAYS_MS[attempt]
    if (delay === undefined) break
    await wait(delay)
    if (isCancelled()) return false
  }
  return false
}

/** Rechaza si `promise` no termina en `ms`. El resultado tardío se descarta (no se usa). */
export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (err: unknown) => {
        clearTimeout(timer)
        reject(err)
      },
    )
  })
}
