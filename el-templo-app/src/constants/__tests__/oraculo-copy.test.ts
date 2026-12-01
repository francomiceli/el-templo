import { describe, expect, it } from 'vitest'
import * as copy from '../oraculo-copy'
import {
  AGORA_TAB_LABEL,
  ORACULO_DOT_LABELS,
  ORACULO_TAB_LABEL,
  PLAN_CARD_COPY,
} from '../oraculo-copy'

/** Recorre una constante y junta todos los textos (anidados, y el resultado de las funciones). */
function collectTexts(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') {
    out.push(value)
  } else if (typeof value === 'function') {
    const result: unknown = (value as (arg: string) => unknown)('x')
    collectTexts(result, out)
  } else if (Array.isArray(value)) {
    for (const item of value as unknown[]) collectTexts(item, out)
  } else if (value !== null && typeof value === 'object') {
    for (const item of Object.values(value as Record<string, unknown>)) collectTexts(item, out)
  }
  return out
}

describe('oraculo-copy', () => {
  it('los nombres de las pestañas son Oráculo y Ágora', () => {
    expect(ORACULO_TAB_LABEL).toBe('Oráculo')
    expect(AGORA_TAB_LABEL).toBe('Ágora')
  })

  it('expiredOn arma "Venció el <fecha>"', () => {
    expect(PLAN_CARD_COPY.expiredOn('26 nov')).toBe('Venció el 26 nov')
  })

  it('el recorrido junta textos de todas las constantes (el test de vocabulario no es vacío)', () => {
    const texts = collectTexts(copy)
    expect(texts.length).toBeGreaterThan(25)
    expect(texts).toContain('Venció el x')
    expect(texts).toContain(PLAN_CARD_COPY.dial.classes)
  })

  it('ningún texto usa vocabulario prohibido', () => {
    for (const text of collectTexts(copy)) {
      expect(text, text).not.toMatch(/ranking/i)
      expect(text, text).not.toMatch(/Guía/)
      expect(text, text).not.toMatch(/veces por semana/i)
      expect(text, text).not.toMatch(/cargaron/i)
    }
  })

  it('los dos botones de la tarjeta son distintos entre sí', () => {
    expect(PLAN_CARD_COPY.ctaView).not.toBe(PLAN_CARD_COPY.ctaRenew)
  })

  it('las etiquetas del punto del botón son distintas y "both" nombra las dos novedades', () => {
    const { plan, intro, both } = ORACULO_DOT_LABELS
    expect(new Set([plan, intro, both]).size).toBe(3)
    expect(both).toContain('plan cargado')
    expect(both).toContain('Empezá acá')
  })

  it('las cinco palabras del reloj no están vacías', () => {
    const words = Object.values(PLAN_CARD_COPY.dial)
    expect(words).toHaveLength(5)
    for (const word of words) expect(word.trim().length).toBeGreaterThan(0)
  })
})
