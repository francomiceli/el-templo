/**
 * 2026-12-16 (Franco): el pop-up de la comunidad no sale en la primera entrada del alumno (ahí ya ve el
 * splash de Tu camino). Espera a la segunda vez que entra a la app en ese teléfono.
 *
 * Cuenta local por alumno: `community.consentOpenings.<userId>` = cuántas veces entró. Se suma una vez por
 * apertura con sesión (la llama `useCommunityConsentStore.ensureChecked`). Guarda solo un número.
 *
 * Nunca lanza. Sin storage o con storage que falla devuelve `CONSENT_FIRST_OPENING`: si no se puede contar,
 * se pregunta como siempre (nunca se deja de preguntar por un fallo del teléfono).
 * Lógica pura sobre un storage inyectable; en runtime se usa `localStorage`.
 */
import { createLogger } from 'src/utils/logger'

export interface ConsentOpeningsStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

/** Desde qué entrada a la app sale el pop-up. */
export const CONSENT_FIRST_OPENING = 2

export const CONSENT_OPENINGS_PREFIX = 'community.consentOpenings'

export function consentOpeningsKey(userId: number): string {
  return `${CONSENT_OPENINGS_PREFIX}.${userId}`
}

/** Suma una entrada y devuelve el total. No pasa de `CONSENT_FIRST_OPENING` (no hace falta contar más). */
export function countOpening(storage: ConsentOpeningsStorage, userId: number): number {
  const stored = Number.parseInt(storage.getItem(consentOpeningsKey(userId)) ?? '', 10)
  const previous = Number.isFinite(stored) && stored > 0 ? stored : 0
  const next = Math.min(previous + 1, CONSENT_FIRST_OPENING)
  if (next !== previous) storage.setItem(consentOpeningsKey(userId), String(next))
  return next
}

// ---- Runtime: localStorage best-effort (nunca lanza) ----

const log = createLogger('consent-openings')

export function countConsentOpening(userId: number | null | undefined): number {
  if (typeof userId !== 'number') return CONSENT_FIRST_OPENING
  try {
    if (typeof localStorage === 'undefined') return CONSENT_FIRST_OPENING
    return countOpening(localStorage, userId)
  } catch (err: unknown) {
    log.warn('No se pudo contar la entrada', {
      err: err instanceof Error ? err.message : String(err),
    })
    return CONSENT_FIRST_OPENING
  }
}
