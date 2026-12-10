/**
 * Marca local "esta apertura ya se contó hoy" (fase 224, plan 10, D-15).
 *
 * Las aperturas se cuentan sin ningún dato del visitante. Los robots de vista previa no ejecutan JS,
 * así que contar desde la página ya los excluye; esta marca evita que una persona que recarga
 * la página el mismo día sume otra apertura de la misma pieza. En modo privado (storage bloqueado)
 * puede contar de más y se acepta: la API además tiene tope por IP. La marca vieja no se borra
 * (una clave chica por código y pieza).
 *
 * Lógica pura sobre un storage inyectable; en runtime se usa `localStorage` vía `invitationOpenMark`.
 */
import { createLogger } from 'src/utils/logger'
import type { InvitationPiece } from 'src/utils/invitation-piece'

export interface OpenMarkStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export const OPEN_MARK_PREFIX = 'invitation-open'

/** `invitation-open:<CODE>:<kind>:<ref>`, o `invitation-open:<CODE>:none:0` sin pieza. */
export function openMarkKey(code: string, piece: InvitationPiece | null): string {
  const kind = piece ? piece.kind : 'none'
  const ref = piece ? piece.ref : 0
  return `${OPEN_MARK_PREFIX}:${code}:${kind}:${ref}`
}

/** Día local `YYYY-MM-DD` (no UTC: el día de la persona). */
export function localDay(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

/** true si todavía no se contó esta apertura hoy. */
export function shouldCountOpen(
  storage: OpenMarkStorage,
  code: string,
  piece: InvitationPiece | null,
  today: string,
): boolean {
  return storage.getItem(openMarkKey(code, piece)) !== today
}

export function markOpenCounted(
  storage: OpenMarkStorage,
  code: string,
  piece: InvitationPiece | null,
  today: string,
): void {
  storage.setItem(openMarkKey(code, piece), today)
}

// ---- Runtime: localStorage best-effort (nunca lanza) ----

const log = createLogger('invitation-open-mark')

function browserStorage(): OpenMarkStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch (err: unknown) {
    log.warn('localStorage no disponible', {
      err: err instanceof Error ? err.message : String(err),
    })
    return null
  }
}

function guarded<T>(fallback: T, action: (storage: OpenMarkStorage) => T): T {
  const storage = browserStorage()
  if (!storage) return fallback
  try {
    return action(storage)
  } catch (err: unknown) {
    log.warn('marca de apertura falló', {
      err: err instanceof Error ? err.message : String(err),
    })
    return fallback
  }
}

export const invitationOpenMark = {
  /** Sin storage o con storage que falla: true (se cuenta de más antes que no contar). */
  shouldCount: (code: string, piece: InvitationPiece | null): boolean =>
    guarded(true, (s) => shouldCountOpen(s, code, piece, localDay())),
  mark: (code: string, piece: InvitationPiece | null): void =>
    guarded(undefined, (s) => markOpenCounted(s, code, piece, localDay())),
}
