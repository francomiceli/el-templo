import { describe, it, expect } from 'vitest'
import { trainingAuraHint } from '../trainingAura'

describe('trainingAuraHint (ficha de Aura del botón "Empezar entrenamiento")', () => {
  it('con Aura visible y sin plan a medida: el monto de entrenar', () => {
    expect(trainingAuraHint({ auraVisible: true, hasActiveGoalPlan: false, amount: 3 })).toBe(3)
  })

  it('sin módulo de Aura: sin ficha', () => {
    expect(trainingAuraHint({ auraVisible: false, hasActiveGoalPlan: false, amount: 3 })).toBeNull()
  })

  it('con plan a medida: sin ficha (el plan suma por su propia fuente)', () => {
    expect(trainingAuraHint({ auraVisible: true, hasActiveGoalPlan: true, amount: 3 })).toBeNull()
  })

  it('monto en cero o negativo: sin ficha, nunca "+0"', () => {
    expect(trainingAuraHint({ auraVisible: true, hasActiveGoalPlan: false, amount: 0 })).toBeNull()
    expect(trainingAuraHint({ auraVisible: true, hasActiveGoalPlan: false, amount: -1 })).toBeNull()
  })
})
