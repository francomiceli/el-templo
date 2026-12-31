import { describe, it, expect } from 'vitest'
import type { Block } from '../../types/session'
import { isClassMode, resolveClassBlock } from '../classMode'

const HOY = '2026-12-16'

function block(blockId: string): Block {
  return {
    blockId,
    role: 'NUCLEUS',
    route: 'PL',
    pattern: 'General',
    intensity: 5,
    repsBudget: 0,
    format: 'Cluster',
    formatParams: { type: 'cluster' },
    formatDescription: null,
    sortOrder: 0,
    exercises: [],
    mobilityExercise: null,
  }
}

describe('isClassMode (las tarjetas de bloque abren sus ejercicios)', () => {
  it('hoy con asistencia marcada: sí', () => {
    expect(isClassMode({ selectedDate: HOY, today: HOY, presencialDates: [HOY] })).toBe(true)
  })

  it('hoy sin asistencia: no (se entra solo por "Empezar entrenamiento")', () => {
    expect(isClassMode({ selectedDate: HOY, today: HOY, presencialDates: [] })).toBe(false)
    expect(isClassMode({ selectedDate: HOY, today: HOY, presencialDates: ['2026-12-15'] })).toBe(
      false,
    )
  })

  it('un día pasado con asistencia: no (solo se ve la plani del día corriente)', () => {
    expect(
      isClassMode({
        selectedDate: '2026-12-15',
        today: HOY,
        presencialDates: ['2026-12-15', HOY],
      }),
    ).toBe(false)
  })

  it('un día futuro, aunque hoy haya asistencia: no', () => {
    expect(isClassMode({ selectedDate: '2026-12-18', today: HOY, presencialDates: [HOY] })).toBe(
      false,
    )
  })

  it('sin día elegido o con un API que todavía no manda el dato: no', () => {
    expect(isClassMode({ selectedDate: null, today: HOY, presencialDates: [HOY] })).toBe(false)
    expect(isClassMode({ selectedDate: HOY, today: HOY, presencialDates: undefined })).toBe(false)
  })
})

describe('resolveClassBlock (qué bloque muestra la consulta)', () => {
  const blocks = [block('a'), block('b')]

  it('hoy y el bloque es de la sesión: ese bloque', () => {
    expect(resolveClassBlock({ date: HOY, today: HOY, blocks, blockId: 'b' })?.blockId).toBe('b')
  })

  it('otro día (pasado o futuro): nada', () => {
    expect(resolveClassBlock({ date: '2026-12-15', today: HOY, blocks, blockId: 'b' })).toBeNull()
    expect(resolveClassBlock({ date: '2026-12-18', today: HOY, blocks, blockId: 'b' })).toBeNull()
  })

  it('un bloque que no es de la sesión, o un día sin sesión: nada', () => {
    expect(resolveClassBlock({ date: HOY, today: HOY, blocks, blockId: 'zzz' })).toBeNull()
    expect(resolveClassBlock({ date: HOY, today: HOY, blocks: null, blockId: 'a' })).toBeNull()
  })
})
