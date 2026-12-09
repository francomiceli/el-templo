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
 * Manda `presented` y lo reintenta si falla (3 intentos en total). Nunca lanza: devuelve `true` si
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
