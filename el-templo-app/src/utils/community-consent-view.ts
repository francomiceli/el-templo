/**
 * Fase 219.1: reglas puras del pop-up de consentimiento (sin Vue ni Quasar, con test).
 *
 * - D-20 / Propuesto 1 y 2 / DP-25 / DP-26: cuándo se pregunta y cuándo espera.
 * - D-30: qué pasa si falla el guardado (error por tipo y salida tras dos fallas).
 * - D-08: los dos botones salen de una misma lista y comparten clase.
 */
import {
  COMMUNITY_CONSENT_ACCEPT,
  COMMUNITY_CONSENT_DECLINE,
  COMMUNITY_CONSENT_ERROR_OFFLINE,
  COMMUNITY_CONSENT_ERROR_SERVER,
} from 'src/constants/community-consent-copy'
import { CONSENT_FIRST_OPENING } from 'src/utils/consent-openings'
import type { ConsentAnswer } from 'src/types/community'

/**
 * - `unknown`: hay sesión pero todavía no se confirmó el perfil fresco (no se abre nada más).
 * - `pending`: hay que preguntar.
 * - `handled`: ya se respondió o se salió con "Responder la próxima vez" en esta apertura.
 * - `clear`: no hay nada que preguntar (sin sesión, staff, perfil sin datos frescos o ya respondido).
 */
export type ConsentGate = 'unknown' | 'pending' | 'handled' | 'clear'

/** Propuesto 2: el pop-up espera en estas rutas (onboarding, check-in y sesiones en curso). */
export const CONSENT_WAIT_ROUTES: readonly string[] = [
  'onboarding',
  'check-in',
  'day-player',
  'free-block-player',
  'stretch-player',
  'desafio-barra-timer',
  // Fase 228: el splash y los ping pongs de Tu camino son pantalla completa y se ven una vez: el pop-up espera.
  'camino-splash',
  'camino-ping-pong',
]

export interface ConsentGateInput {
  isAuthenticated: boolean
  /** Ya se pidió el perfil fresco en esta apertura (`ensureChecked`). */
  checked: boolean
  profilePresent: boolean
  /** El boot optimista dejó la sesión sin perfil rico (sin red). */
  profileStale: boolean
  role: string | null
  required: boolean | undefined
  handledThisOpening: boolean
  /** Cuántas veces entró el alumno a la app en este teléfono (ver `consent-openings.ts`). */
  opening: number
}

export function consentGate(input: ConsentGateInput): ConsentGate {
  if (!input.isAuthenticated) return 'clear'
  if (!input.checked) return 'unknown'
  // Sin perfil fresco no se puede saber: nunca encerrar a nadie sin conexión (T-219.1-29).
  if (!input.profilePresent || input.profileStale) return 'clear'
  if (input.role !== 'member') return 'clear'
  if (input.handledThisOpening) return 'handled'
  if (input.required !== true) return 'clear'
  // 2026-12-16 (Franco): en las primeras entradas no se pregunta, y los demás avisos no esperan.
  return input.opening >= CONSENT_FIRST_OPENING ? 'pending' : 'clear'
}

export function shouldOpenConsent(
  gate: ConsentGate,
  routeName: string | null | undefined,
): boolean {
  if (gate !== 'pending') return false
  return !(routeName && CONSENT_WAIT_ROUTES.includes(routeName))
}

export type ConsentFailure = 'server' | 'offline'

/** Un error de axios sin `response` = sin conexión o tiempo agotado; todo lo demás, el servidor. */
export function consentFailureOf(err: unknown): ConsentFailure {
  if (typeof err === 'object' && err !== null) {
    const candidate = err as { isAxiosError?: unknown; response?: unknown }
    if (candidate.isAxiosError === true && !candidate.response) return 'offline'
  }
  return 'server'
}

export function consentErrorText(failure: ConsentFailure): string {
  return failure === 'offline' ? COMMUNITY_CONSENT_ERROR_OFFLINE : COMMUNITY_CONSENT_ERROR_SERVER
}

/** D-30: la salida aparece con 2 o más fallas y nunca con un guardado en curso. */
export function canSkipConsent(input: { failedAttempts: number; saving: boolean }): boolean {
  return input.failedAttempts >= 2 && !input.saving
}

/** D-08: misma lista, misma clase, orden fijo. */
export const CONSENT_BUTTONS: ReadonlyArray<{ answer: ConsentAnswer; label: string }> = [
  { answer: 'acepto', label: COMMUNITY_CONSENT_ACCEPT },
  { answer: 'no_acepto', label: COMMUNITY_CONSENT_DECLINE },
]

export const CONSENT_BUTTON_CLASS = 'consent-btn'
