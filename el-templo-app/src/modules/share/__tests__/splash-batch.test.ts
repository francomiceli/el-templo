import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  BATCH_ARIA_LABEL,
  EDGE_RESISTANCE,
  SWIPE_MIN_PX,
  batchIdOf,
  batchLabel,
  dragOffset,
  nextIndex,
  returnStep,
} from '../splash-batch'

// Fase 227 (plan 11, D-05, D-08): las reglas de la tanda de avisos, sin pantalla.

describe('constantes', () => {
  it('umbral de 40 px y resistencia de un tercio en los bordes', () => {
    expect(SWIPE_MIN_PX).toBe(40)
    expect(EDGE_RESISTANCE).toBeCloseTo(1 / 3, 10)
    expect(BATCH_ARIA_LABEL).toBe('Tus avisos')
  })
})

describe('nextIndex', () => {
  it('pasa al siguiente con -40 o más, no con -39', () => {
    expect(nextIndex(0, 3, -40)).toBe(1)
    expect(nextIndex(0, 3, -39)).toBe(0)
    expect(nextIndex(0, 3, -200)).toBe(1)
  })

  it('pasa al anterior con 40 o más, no con 39', () => {
    expect(nextIndex(1, 3, 40)).toBe(0)
    expect(nextIndex(1, 3, 45)).toBe(0)
    expect(nextIndex(1, 3, 39)).toBe(1)
  })

  it('no se sale por los bordes', () => {
    expect(nextIndex(2, 3, -80)).toBe(2)
    expect(nextIndex(0, 3, 60)).toBe(0)
    expect(nextIndex(0, 1, -80)).toBe(0)
    expect(nextIndex(0, 1, 80)).toBe(0)
  })
})

describe('dragOffset', () => {
  it('en el medio sigue al dedo', () => {
    expect(dragOffset(1, 3, 30)).toBe(30)
    expect(dragOffset(1, 3, -30)).toBe(-30)
  })

  it('en el primero frena el arrastre hacia la derecha a un tercio', () => {
    expect(dragOffset(0, 3, 30)).toBeCloseTo(10, 10)
    expect(dragOffset(0, 3, -30)).toBe(-30)
  })

  it('en el último frena el arrastre hacia la izquierda a un tercio', () => {
    expect(dragOffset(2, 3, -30)).toBeCloseTo(-10, 10)
    expect(dragOffset(2, 3, 30)).toBe(30)
  })

  it('con un solo aviso frena para los dos lados', () => {
    expect(dragOffset(0, 1, -30)).toBeCloseTo(-10, 10)
    expect(dragOffset(0, 1, 30)).toBeCloseTo(10, 10)
  })
})

describe('returnStep (D-08)', () => {
  it('compartió: vuelve parado en el siguiente', () => {
    expect(returnStep({ index: 0, count: 3, tapped: true })).toEqual({ reopen: true, index: 1 })
  })

  it('compartió el último: vuelve en ese mismo', () => {
    expect(returnStep({ index: 2, count: 3, tapped: true })).toEqual({ reopen: true, index: 2 })
  })

  it('no tocó Compartir: vuelve en el mismo', () => {
    expect(returnStep({ index: 1, count: 3, tapped: false })).toEqual({ reopen: true, index: 1 })
  })

  it('con un solo aviso y Compartir no reaparece', () => {
    expect(returnStep({ index: 0, count: 1, tapped: true })).toEqual({ reopen: false })
  })

  it('con un solo aviso sin tocar Compartir vuelve en el 0', () => {
    expect(returnStep({ index: 0, count: 1, tapped: false })).toEqual({ reopen: true, index: 0 })
  })
})

describe('etiquetas', () => {
  it('batchLabel cuenta desde 1', () => {
    expect(batchLabel(1, 3)).toBe('Aviso 2 de 3')
    expect(batchLabel(0, 1)).toBe('Aviso 1 de 1')
  })

  it('batchIdOf es estable y depende del orden', () => {
    const a = { kind: 'month', ref: 202611 }
    const b = { kind: 'week', ref: 20261207 }
    expect(batchIdOf([a, b])).toBe('month:202611|week:20261207')
    expect(batchIdOf([a, b])).toBe(batchIdOf([a, b]))
    expect(batchIdOf([b, a])).not.toBe(batchIdOf([a, b]))
    expect(batchIdOf([])).toBe('')
  })
})

describe('splash-batch.ts (fuente)', () => {
  const source = readFileSync(fileURLToPath(new URL('../splash-batch.ts', import.meta.url)), 'utf8')

  it('es puro: sin Vue, stores, red ni reloj', () => {
    expect(source).not.toMatch(/^import .*(from 'vue'|pinia|stores\/|share-api)/m)
    expect(source).not.toContain('Date.now')
    expect(source).not.toMatch(/getBoundingClientRect|offsetWidth|clientWidth/)
  })

  it('no usa «ranking» ni «clase»', () => {
    expect(source.toLowerCase()).not.toContain('ranking')
    expect(source).not.toMatch(/\bclase\b/i)
  })
})
