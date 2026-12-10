/**
 * Código de invitación pendiente (Fase 194, plan 28, D-06).
 *
 * El link de invitación (`/invitacion/:code`, o el viejo `/register?ref=`) puede
 * abrirse SIN sesión: el código se recuerda localmente mientras la persona se
 * registra o inicia sesión y se consume en "Activar invitación". El storage solo
 * recuerda el código (T-194-87): el servidor valida todo al activar.
 *
 * Lógica pura sobre un storage inyectable (testeable en entorno node); en runtime
 * se usa `localStorage` vía `pendingInvitation`. NO guarda teléfono ni datos
 * personales: el teléfono tipeado en el registro viaja por memoria
 * (`rememberPhoneForActivation`), nunca por storage persistente.
 */
import { createLogger } from 'src/utils/logger'
import { INVITATION_CODE_PATTERN } from 'src/utils/invitation-code'
import { parseStoredPiece, type InvitationPiece } from 'src/utils/invitation-piece'

export interface PendingInvitationStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export const PENDING_INVITATION_KEY = 'pendingInvitation'
/** Pasada una semana el código pendiente se descarta (el cupo y las reglas cambian). */
export const PENDING_INVITATION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

/**
 * Motivos de `eligibility`/`activate` que no se resuelven reintentando: el código
 * pendiente se limpia al verlos (D-26). `inviter_not_member`/`inviter_quota_exhausted`
 * dependen del invitador y NO están acá (pueden cambiar).
 */
export const DEFINITIVE_INVITATION_REASONS = [
  'invitee_is_member',
  'invitee_recent_member',
  'invitee_recent_invitation',
  'self_invite',
  'inviter_not_found',
  // F1 (2026-10-29): el país de la sede del invitado no cambia por una invitación.
  'invitee_other_country',
] as const

/** Motivos del servidor (campo `reason`) que cierran la invitación para esta persona. */
export type DefinitiveInvitationReason = (typeof DEFINITIVE_INVITATION_REASONS)[number]

const DEFINITIVE_REASONS: ReadonlySet<string> = new Set(DEFINITIVE_INVITATION_REASONS)

export function isDefinitiveInvitationReason(reason: string | null | undefined): boolean {
  return !!reason && DEFINITIVE_REASONS.has(reason)
}

/** trim + mayúsculas; null si no tiene el formato de un código (vacío, > 24, caracteres raros). */
export function normalizeInvitationCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const code = raw.trim().toUpperCase()
  return INVITATION_CODE_PATTERN.test(code) ? code : null
}

interface StoredPending {
  code: string
  savedAt: number
  /** Fase 224 (D-03): pieza que trajo a la persona. Lo guardado antes de la fase no la tiene. */
  piece?: InvitationPiece
}

/** Lee el valor guardado sin validar la vigencia ni borrar nada; null si no hay o está corrupto. */
function readStored(
  storage: PendingInvitationStorage,
): { code: string; savedAt: number; piece: InvitationPiece | null } | null {
  const raw = storage.getItem(PENDING_INVITATION_KEY)
  if (!raw) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed === 'object' && parsed !== null) {
      const { code, savedAt, piece } = parsed as Partial<StoredPending>
      const valid = normalizeInvitationCode(code)
      if (valid && typeof savedAt === 'number') {
        return { code: valid, savedAt, piece: parseStoredPiece(piece) }
      }
    }
  } catch {
    // JSON corrupto: se trata como "no hay pendiente".
  }
  return null
}

/**
 * Guarda el código (normalizado) con su timestamp. Devuelve false si el código no es válido.
 *
 * Fase 224 (D-03): `piece` es la pieza que trajo a la persona. Con un objeto se guarda; con `null`
 * no se guarda ninguna; con `undefined` (los callers que solo conocen el código: registro, login,
 * activar) se conserva la pieza ya guardada PARA EL MISMO código, y con otro código no se hereda
 * nada. El pendiente sigue sin guardar datos personales.
 */
export function savePendingInvitation(
  storage: PendingInvitationStorage,
  raw: unknown,
  now: number = Date.now(),
  piece?: InvitationPiece | null,
): boolean {
  const code = normalizeInvitationCode(raw)
  if (!code) return false
  let keptPiece: InvitationPiece | null = null
  if (piece) {
    keptPiece = parseStoredPiece(piece)
  } else if (piece === undefined) {
    const previous = readStored(storage)
    if (previous && previous.code === code) keptPiece = previous.piece
  }
  const value: StoredPending = { code, savedAt: now }
  if (keptPiece) value.piece = keptPiece
  storage.setItem(PENDING_INVITATION_KEY, JSON.stringify(value))
  return true
}

/** Lee el código pendiente; null si no hay, está corrupto o pasaron más de 7 días (y lo borra). */
export function readPendingInvitation(
  storage: PendingInvitationStorage,
  now: number = Date.now(),
): string | null {
  const raw = storage.getItem(PENDING_INVITATION_KEY)
  if (!raw) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed === 'object' && parsed !== null) {
      const { code, savedAt } = parsed as Partial<StoredPending>
      const valid = normalizeInvitationCode(code)
      if (valid && typeof savedAt === 'number' && now - savedAt <= PENDING_INVITATION_MAX_AGE_MS) {
        return valid
      }
    }
  } catch {
    // JSON corrupto: se trata como "no hay pendiente" y se limpia abajo.
  }
  storage.removeItem(PENDING_INVITATION_KEY)
  return null
}

/**
 * Pieza guardada junto al código pendiente. Solo si el código guardado es `code` y no pasaron
 * 7 días; null si no hay pieza (por ejemplo, un pendiente guardado antes de la fase 224) o es
 * inválida. No borra nada.
 */
export function readPendingInvitationPiece(
  storage: PendingInvitationStorage,
  now: number = Date.now(),
  code: string,
): InvitationPiece | null {
  const wanted = normalizeInvitationCode(code)
  const stored = readStored(storage)
  if (!wanted || !stored || stored.code !== wanted) return null
  if (now - stored.savedAt > PENDING_INVITATION_MAX_AGE_MS) return null
  return stored.piece
}

export function clearPendingInvitation(storage: PendingInvitationStorage): void {
  storage.removeItem(PENDING_INVITATION_KEY)
}

// ---- Runtime: localStorage best-effort (modo privado / cuota llena nunca bloquean el flujo) ----

const log = createLogger('pending-invitation')

function browserStorage(): PendingInvitationStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch (err: unknown) {
    log.warn('localStorage no disponible', {
      err: err instanceof Error ? err.message : String(err),
    })
    return null
  }
}

function guarded<T>(fallback: T, action: (storage: PendingInvitationStorage) => T): T {
  const storage = browserStorage()
  if (!storage) return fallback
  try {
    return action(storage)
  } catch (err: unknown) {
    log.warn('storage de invitación falló', {
      err: err instanceof Error ? err.message : String(err),
    })
    return fallback
  }
}

export const pendingInvitation = {
  save: (raw: unknown, piece?: InvitationPiece | null): boolean =>
    guarded(false, (s) => savePendingInvitation(s, raw, Date.now(), piece)),
  read: (): string | null => guarded(null, (s) => readPendingInvitation(s)),
  readPiece: (code: string): InvitationPiece | null =>
    guarded(null, (s) => readPendingInvitationPiece(s, Date.now(), code)),
  clear: (): void => guarded(undefined, (s) => clearPendingInvitation(s)),
}

// ---- Teléfono del registro → "Activar invitación" (solo memoria, sin PII persistente) ----

let rememberedPhone: string | null = null

/** El registro ya pidió el teléfono: se lo pasa a la pantalla de activación para no tipearlo dos veces. */
export function rememberPhoneForActivation(phone: string | null | undefined): void {
  const trimmed = (phone ?? '').trim()
  rememberedPhone = trimmed ? trimmed : null
}

/** Devuelve el teléfono recordado y lo olvida (se consume una sola vez). */
export function takeRememberedPhone(): string | null {
  const phone = rememberedPhone
  rememberedPhone = null
  return phone
}
