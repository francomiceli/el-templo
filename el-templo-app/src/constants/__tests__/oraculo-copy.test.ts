import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import * as copy from '../oraculo-copy'
import {
  AGORA_TAB_LABEL,
  ORACULO_DOT_LABELS,
  ORACULO_TAB_LABEL,
  PLAN_CARD_COPY,
} from '../oraculo-copy'

/** Recorre una constante y junta todos los textos (anidados). */
function collectTexts(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') {
    out.push(value)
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

  it('el recorrido junta textos de todas las constantes (el test de vocabulario no es vacío)', () => {
    const texts = collectTexts(copy)
    expect(texts.length).toBeGreaterThan(10)
    expect(texts).toContain(PLAN_CARD_COPY.errorHint)
    expect(texts).toContain(ORACULO_DOT_LABELS.both)
  })

  it('ningún texto usa vocabulario prohibido', () => {
    for (const text of collectTexts(copy)) {
      expect(text, text).not.toMatch(/ranking/i)
      expect(text, text).not.toMatch(/Guía/)
      expect(text, text).not.toMatch(/veces por semana/i)
      expect(text, text).not.toMatch(/cargaron/i)
    }
  })

  it('las etiquetas del punto del botón son distintas y "both" nombra las dos novedades', () => {
    const { plan, intro, both } = ORACULO_DOT_LABELS
    expect(new Set([plan, intro, both]).size).toBe(3)
    expect(both).toContain('plan cargado')
    expect(both).toContain('Empezá acá')
  })
})

describe('oraculo-copy: nada sin usar', () => {
  // Cada constante exportada (y cada clave de las que son objetos) tiene al menos un uso en `src/`
  // fuera de los tests y de este archivo: un texto que ya nadie dibuja se borra, no se deja de adorno.
  const SRC = fileURLToPath(new URL('../../', import.meta.url))
  const OWN = fileURLToPath(new URL('../oraculo-copy.ts', import.meta.url))
  const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.(ts|vue)$/.test(f))
    .map((f) => SRC + f)
    .filter((f) => f !== OWN && !f.includes('/__tests__/'))
  const usage = files.map((f) => readFileSync(f, 'utf8')).join('\n')

  it('el recorrido de archivos encontró código de la app', () => {
    expect(files.length).toBeGreaterThan(100)
    expect(usage.includes('NoveltyDot')).toBe(true)
  })

  for (const [name, value] of Object.entries(copy)) {
    if (value !== null && typeof value === 'object') {
      for (const key of Object.keys(value)) {
        it(`${name}.${key} se usa en la app`, () => {
          expect(usage.includes(`${name}.${key}`), `${name}.${key} sin uso`).toBe(true)
        })
      }
    } else {
      it(`${name} se usa en la app`, () => {
        expect(usage.includes(name), `${name} sin uso`).toBe(true)
      })
    }
  }
})
