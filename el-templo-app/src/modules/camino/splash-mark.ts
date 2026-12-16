/**
 * Marca local «el splash de Tu camino ya se mostró» (fase 228, plan 16).
 *
 * Es la ÚNICA clave nueva de almacenamiento de la fase: `camino.splashShown.<userId>` = ISO del momento en
 * que el splash se montó. Es la segunda defensa (T-10) si falla `POST /members/camino/splash/shown`: aunque
 * el servidor siga ofreciendo el splash, esta marca evita repetirlo.
 *
 * Seguridad (T-228-16-04): la clave guarda solo el id propio y una fecha, y se escribe por usuario (otro
 * alumno en el mismo teléfono tiene su propia clave). Borrar o editar la marca solo puede volver a mostrar
 * el splash si el servidor todavía lo ofrece (T-228-16-02).
 *
 * Nunca lanza: sin storage, con storage que falla o sin usuario devuelve `false` / no escribe. Una marca que
 * no se puede leer significa «no mostrado», que es el lado seguro porque el servidor decide si hay splash.
 * Lógica pura sobre un storage inyectable; en runtime se usa `localStorage`.
 */
import { createLogger } from 'src/utils/logger'

export interface SplashMarkStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export const SPLASH_MARK_PREFIX = 'camino.splashShown'

export function splashMarkKey(userId: number): string {
  return `${SPLASH_MARK_PREFIX}.${userId}`
}

export function hasSplashMark(storage: SplashMarkStorage, userId: number): boolean {
  return storage.getItem(splashMarkKey(userId)) !== null
}

export function writeSplashMark(
  storage: SplashMarkStorage,
  userId: number,
  now: Date = new Date(),
): void {
  storage.setItem(splashMarkKey(userId), now.toISOString())
}

// ---- Runtime: localStorage best-effort (nunca lanza) ----

const log = createLogger('camino-splash-mark')

function browserStorage(): SplashMarkStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch (err: unknown) {
    log.warn('localStorage no disponible', {
      err: err instanceof Error ? err.message : String(err),
    })
    return null
  }
}

function guarded<T>(fallback: T, action: (storage: SplashMarkStorage) => T): T {
  const storage = browserStorage()
  if (!storage) return fallback
  try {
    return action(storage)
  } catch (err: unknown) {
    log.warn('marca del splash falló', {
      err: err instanceof Error ? err.message : String(err),
    })
    return fallback
  }
}

/** true si este alumno ya vio el splash en este teléfono. Sin usuario o con storage roto: false. */
export function hasLocalSplashMark(userId: number | undefined): boolean {
  if (typeof userId !== 'number') return false
  return guarded(false, (s) => hasSplashMark(s, userId))
}

/** Guarda la marca. Sin usuario o con storage roto no hace nada (nunca lanza). */
export function writeLocalSplashMark(userId: number | undefined, now: Date = new Date()): void {
  if (typeof userId !== 'number') return
  guarded(undefined, (s) => writeSplashMark(s, userId, now))
}
