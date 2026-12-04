import { describe, it, expect } from 'vitest'
import { canTapAdvance, isSectionEnd, type GuiaTapInput } from '../guia-tap'

// Fase 222.1-11: una cta del medio de la guía completa se pasa tocando; la última, no.

function input(over: Partial<GuiaTapInput>): GuiaTapInput {
  return { sectionMode: false, isLast: false, type: 'text', ...over }
}

describe('canTapAdvance (guía completa)', () => {
  it('una lámina de texto del medio se pasa tocando', () => {
    expect(canTapAdvance(input({ type: 'text' }))).toBe(true)
    expect(canTapAdvance(input({ type: 'blocks' }))).toBe(true)
    expect(canTapAdvance(input({ type: 'levels' }))).toBe(true)
  })

  it('una cta que NO es la última se pasa tocando', () => {
    expect(canTapAdvance(input({ type: 'cta', isLast: false }))).toBe(true)
  })

  it('la cta de la última lámina no avanza (se comporta como siempre)', () => {
    expect(canTapAdvance(input({ type: 'cta', isLast: true }))).toBe(false)
  })
})

describe('canTapAdvance (capítulo suelto)', () => {
  it('las láminas del medio de un capítulo se pasan tocando', () => {
    expect(canTapAdvance(input({ sectionMode: true, type: 'text' }))).toBe(true)
    expect(canTapAdvance(input({ sectionMode: true, type: 'cta', isLast: false }))).toBe(true)
  })

  it('la última lámina sin botón es el fin del capítulo: no avanza', () => {
    const last = input({ sectionMode: true, isLast: true, type: 'text' })
    expect(isSectionEnd(last)).toBe(true)
    expect(canTapAdvance(last)).toBe(false)
  })

  it('la última lámina con cta no es "fin sin botón", pero tampoco avanza', () => {
    const last = input({ sectionMode: true, isLast: true, type: 'cta' })
    expect(isSectionEnd(last)).toBe(false)
    expect(canTapAdvance(last)).toBe(false)
  })
})

describe('isSectionEnd', () => {
  it('fuera del modo capítulo nunca es fin de capítulo', () => {
    expect(isSectionEnd(input({ isLast: true, type: 'text' }))).toBe(false)
  })
})
