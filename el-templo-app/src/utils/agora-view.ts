import { pastCountText, upcomingCount } from 'src/constants/agora-copy'
import type { AgoraListStatus } from 'src/stores/useAgoraStore'
import type { PastEncuentro } from 'src/types/agora'
import type { ConsentGate } from 'src/utils/community-consent-view'
import type { MemberEncuentro } from 'src/types/encuentros'
import { longDateEs, relativeFutureLabel } from 'src/utils/encuentro-view'

/**
 * Textos y reglas puras de Ágora para los encuentros (fase 221, plan 14). Los del Olimpo viven en
 * `olimpo-view.ts`. Acá no se ordena ni se filtra nada: la lista y su orden los manda el servidor.
 */

/** Rótulo de la distancia sobre la tarjeta ("hoy", "mañana", "en 5 días"), con la zona de su sede. */
export function railKicker(e: MemberEncuentro, now: Date): string {
  return relativeFutureLabel(e.date, now, e.timezone)
}

export type UpcomingRailState = 'loading' | 'error' | 'empty' | 'list'

/**
 * Qué dibuja la fila de próximos. Con tarjetas a la vista siempre `list` (un refresco que falla las conserva);
 * sin ninguna: `empty` si la carga salió bien, `error` si falló y `loading` mientras no hay respuesta (también
 * antes de pedir: así no se ve un "no hay encuentros" de un instante).
 */
export function upcomingRailState(status: AgoraListStatus, count: number): UpcomingRailState {
  if (count > 0) return 'list'
  if (status === 'ok') return 'empty'
  if (status === 'error') return 'error'
  return 'loading'
}

export type AgoraSectionKey = 'resumen' | 'encuentros' | 'olimpo'
export type EncuentrosPlacement = 'top' | 'bottom'

/**
 * Dónde va la sección ENCUENTROS en la portada de Ágora (Franco, 2026-12-16): `bottom` (debajo de todas las
 * demás) SOLO cuando la app SABE que no hay ningún encuentro a futuro, es decir cuando la fila de próximos
 * está en `empty` (la carga salió bien y la lista vino vacía: la misma definición de "a futuro" que la sección, la
 * lista que manda el servidor). En cualquier otro caso queda en su lugar de siempre (`top`, entre TU RESUMEN y
 * OLIMPO): con tarjetas, mientras carga sin dato previo, si la carga falló o si la lista no es una lista.
 * Con un dato previo (el store conserva `ok` y la lista entre visitas, también durante un refresco) decide desde
 * el primer dibujo, sin saltar.
 */
export function encuentrosPlacement(status: unknown, upcoming: unknown): EncuentrosPlacement {
  if (!Array.isArray(upcoming)) return 'top'
  if (status !== 'ok' && status !== 'idle' && status !== 'loading' && status !== 'error')
    return 'top'
  return upcomingRailState(status, upcoming.length) === 'empty' ? 'bottom' : 'top'
}

/** El orden de las secciones de la portada, de arriba abajo. Cada una se dibuja una sola vez, en este orden. */
export function agoraSectionOrder(placement: EncuentrosPlacement): AgoraSectionKey[] {
  return placement === 'bottom'
    ? ['resumen', 'olimpo', 'encuentros']
    : ['resumen', 'encuentros', 'olimpo']
}

/** Contador al lado del título "Encuentros": "1 próximo" / "3 próximos"; sin nada que contar, `null`. */
export function upcomingCountLabel(n: number): string | null {
  return n > 0 ? upcomingCount(n) : null
}

/** "Sábado 28 de noviembre" (`longDateEs` con la inicial en mayúscula). */
export function pastDateLine(date: string): string {
  const text = longDateEs(date)
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/**
 * Cuántos de un encuentro que ya pasó: número fuerte y palabra. Con 0 no hay número y la frase va entera
 * ("Nadie se anotó"). El servidor manda el número y cuál de los dos es; la app solo elige la palabra.
 */
export function pastCountView(item: PastEncuentro): { strong: string | null; text: string } {
  return {
    strong: item.count > 0 ? String(item.count) : null,
    text: pastCountText(item.countKind, item.count),
  }
}

/**
 * Cuándo la página marca "visto" (221 D-24, DP-23, T-221-72): con la lista de próximos bien cargada, sin un pop-up
 * de consentimiento encima (`gate === 'clear'`, regla de la 220) y una sola vez por entrada. Con la carga fallida no
 * se marca nada: el alumno no vio la lista.
 */
export function shouldMarkAgoraSeen(input: {
  upcomingStatus: AgoraListStatus
  gate: ConsentGate
  marked: boolean
}): boolean {
  return input.upcomingStatus === 'ok' && input.gate === 'clear' && !input.marked
}
