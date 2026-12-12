// Helpers puros del Registro del día compacto (fase 199, D-07).
// Sin reloj ni estado: la fecha de hoy y las respuestas se inyectan.

import type { CheckInAnswerValue, CheckInQuestionConfig, CheckInQuestionType } from '../types'

export type CheckInAnswers = Record<CheckInQuestionType, CheckInAnswerValue | null>

/** Primera pregunta del orden que todavía no tiene respuesta, o null si están las tres. */
export function nextUnanswered(
  ordered: CheckInQuestionConfig[],
  answers: CheckInAnswers,
): CheckInQuestionConfig | null {
  return ordered.find((q) => !answers[q.type]) ?? null
}

/** Cantidad de preguntas del orden que ya tienen respuesta. */
export function answeredCount(ordered: CheckInQuestionConfig[], answers: CheckInAnswers): number {
  return ordered.filter((q) => answers[q.type]).length
}

export type CheckInAdviceTone = 'ok' | 'care'

export interface CheckInAdvice {
  text: string
  tone: CheckInAdviceTone
}

/**
 * Cierre del registro completo (UAT 2026-10-16): un consejo según las respuestas en vez del
 * resumen. Prioridad (D-10 de v4.4): energía baja > molestia moderada > dormiste mal. Si
 * nada de eso pasa, un mensaje positivo. Antes era un chip de la card de hoy.
 */
export function checkInAdvice(answers: CheckInAnswers): CheckInAdvice {
  if (answers.energy?.value === 'bajo') return { text: 'Hoy priorizá la técnica', tone: 'care' }
  if (answers.soreness?.value === 'moderada') {
    return { text: 'Considerá movilidad hoy', tone: 'care' }
  }
  if (answers.sleep?.value === 'mal') return { text: 'Escuchá a tu cuerpo hoy', tone: 'care' }
  return { text: '¡Hoy estás para darlo todo!', tone: 'ok' }
}
