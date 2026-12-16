import { describe, it, expect, vi } from 'vitest'

vi.mock('src/utils/logger', () => ({
  createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}))

import {
  CONSENT_FIRST_OPENING,
  consentOpeningsKey,
  countConsentOpening,
  countOpening,
  type ConsentOpeningsStorage,
} from '../consent-openings'

function memory(initial: Record<string, string> = {}): ConsentOpeningsStorage & {
  data: Record<string, string>
} {
  const data = { ...initial }
  return {
    data,
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => {
      data[key] = value
    },
  }
}

describe('cuenta de entradas para el pop-up de la comunidad (2026-12-16)', () => {
  it('el pop-up sale desde la segunda entrada', () => {
    expect(CONSENT_FIRST_OPENING).toBe(2)
  })

  it('cuenta 1, 2 y no pasa de 2', () => {
    const storage = memory()
    expect(countOpening(storage, 7)).toBe(1)
    expect(countOpening(storage, 7)).toBe(2)
    expect(countOpening(storage, 7)).toBe(2)
    expect(storage.data[consentOpeningsKey(7)]).toBe('2')
  })

  it('cada alumno tiene su cuenta en el mismo teléfono', () => {
    const storage = memory()
    countOpening(storage, 7)
    countOpening(storage, 7)
    expect(countOpening(storage, 8)).toBe(1)
  })

  it('un valor roto se toma como cero', () => {
    for (const broken of ['', 'abc', '-4', 'NaN']) {
      expect(countOpening(memory({ [consentOpeningsKey(7)]: broken }), 7)).toBe(1)
    }
  })

  it('sin storage o sin alumno devuelve la entrada en la que ya se pregunta', () => {
    // Vitest corre en `node`: no hay localStorage.
    expect(countConsentOpening(7)).toBe(CONSENT_FIRST_OPENING)
    expect(countConsentOpening(null)).toBe(CONSENT_FIRST_OPENING)
    expect(countConsentOpening(undefined)).toBe(CONSENT_FIRST_OPENING)
  })
})
