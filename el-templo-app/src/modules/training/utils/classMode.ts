/**
 * Modo clase de Entrenar (reforma 2026-12). Funciones puras: reciben `today` como string de la
 * sede, nunca leen el reloj del teléfono.
 *
 * Quien todavía no marcó asistencia entra al reproductor por un solo lugar (el botón "Empezar
 * entrenamiento") y entrena la sesión completa: así suma Aura. Quien ya marcó asistencia está en
 * la clase: ese día el Aura ya la sumó la asistencia y el reloj lo lleva el profe, así que las
 * tarjetas de bloque se vuelven tocables y abren los ejercicios de ESE bloque para consultarlos
 * (video y explicación), sin cuenta regresiva ni cronómetro.
 */
import type { Block } from '../types/session'

export interface ClassModeInput {
  /** Día elegido en la tira ("YYYY-MM-DD") */
  selectedDate: string | null
  /** Hoy en la zona de la sede ("YYYY-MM-DD") */
  today: string
  /** Días con asistencia presencial que manda `GET /sessions/weekly` (un API viejo no lo manda) */
  presencialDates: readonly string[] | undefined
}

/** true = las tarjetas de bloque abren sus ejercicios. Solo HOY y solo con asistencia marcada. */
export function isClassMode(i: ClassModeInput): boolean {
  if (i.selectedDate === null || i.selectedDate !== i.today) return false
  return (i.presencialDates ?? []).includes(i.today)
}

export interface ClassBlockInput {
  /** Día de la ruta ("YYYY-MM-DD") */
  date: string
  today: string
  /** Bloques de la sesión de ese día; null si no hay sesión */
  blocks: readonly Block[] | null
  blockId: string
}

/**
 * Bloque que muestra la consulta, o null si no corresponde mostrar nada: solo se consulta la plani
 * del día corriente (ni días pasados ni futuros) y el bloque tiene que ser de esa sesión.
 */
export function resolveClassBlock(i: ClassBlockInput): Block | null {
  if (i.date !== i.today) return null
  return i.blocks?.find((b) => b.blockId === i.blockId) ?? null
}
