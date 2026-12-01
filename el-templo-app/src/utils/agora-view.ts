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
