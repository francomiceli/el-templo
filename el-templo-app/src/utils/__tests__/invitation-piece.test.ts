import { describe, it, expect } from 'vitest'
import { PIECE_REF_MAX, parseStoredPiece, pieceFromQuery } from '../invitation-piece'

describe('pieceFromQuery (fase 224-10, D-03)', () => {
  it('lee una pieza con ref de fecha', () => {
    expect(pieceFromQuery('week', 'week-20261207')).toEqual({ kind: 'week', ref: 20261207 })
  })

  it('la invitación simple es invite con ref 0', () => {
    expect(pieceFromQuery('invite', 'invite-0')).toEqual({ kind: 'invite', ref: 0 })
  })

  it('acepta todos los tipos de pieza', () => {
    for (const kind of ['invite', 'week', 'month', 'year', 'achievement']) {
      expect(pieceFromQuery(kind, `${kind}-7`)).toEqual({ kind, ref: 7 })
    }
  })

  it('toma el primer valor de los arrays de vue-router', () => {
    expect(pieceFromQuery(['week', 'month'], ['week-5', 'month-1'])).toEqual({
      kind: 'week',
      ref: 5,
    })
  })

  it('un tipo desconocido o ausente da null', () => {
    expect(pieceFromQuery('story', 'story-1')).toBeNull()
    expect(pieceFromQuery(undefined, 'week-1')).toBeNull()
    expect(pieceFromQuery('week', undefined)).toBeNull()
    expect(pieceFromQuery(null, null)).toBeNull()
    expect(pieceFromQuery([], [])).toBeNull()
    expect(pieceFromQuery(42, 'week-1')).toBeNull()
  })

  it('un content de otro tipo da null', () => {
    expect(pieceFromQuery('month', 'week-1')).toBeNull()
    expect(pieceFromQuery('week', 'weekly-1')).toBeNull()
    expect(pieceFromQuery('week', '1')).toBeNull()
  })

  it('un ref no numérico, negativo o decimal da null', () => {
    expect(pieceFromQuery('week', 'week-abc')).toBeNull()
    expect(pieceFromQuery('week', 'week--1')).toBeNull()
    expect(pieceFromQuery('week', 'week-1.5')).toBeNull()
    expect(pieceFromQuery('week', 'week-')).toBeNull()
    expect(pieceFromQuery('week', 'week-1e3')).toBeNull()
    expect(pieceFromQuery('week', 'week- 1')).toBeNull()
  })

  it('un ref mayor al tope da null y el tope exacto pasa', () => {
    expect(pieceFromQuery('week', `week-${PIECE_REF_MAX}`)).toEqual({
      kind: 'week',
      ref: PIECE_REF_MAX,
    })
    expect(pieceFromQuery('week', `week-${PIECE_REF_MAX + 1}`)).toBeNull()
    expect(pieceFromQuery('week', 'week-99999999999')).toBeNull()
  })
})

describe('parseStoredPiece', () => {
  it('devuelve la pieza válida', () => {
    expect(parseStoredPiece({ kind: 'month', ref: 202612 })).toEqual({ kind: 'month', ref: 202612 })
  })

  it('descarta cualquier otra forma', () => {
    expect(parseStoredPiece(null)).toBeNull()
    expect(parseStoredPiece(undefined)).toBeNull()
    expect(parseStoredPiece('week')).toBeNull()
    expect(parseStoredPiece({})).toBeNull()
    expect(parseStoredPiece({ kind: 'story', ref: 1 })).toBeNull()
    expect(parseStoredPiece({ kind: 'week', ref: '1' })).toBeNull()
    expect(parseStoredPiece({ kind: 'week', ref: -1 })).toBeNull()
    expect(parseStoredPiece({ kind: 'week', ref: 1.5 })).toBeNull()
    expect(parseStoredPiece({ kind: 'week', ref: PIECE_REF_MAX + 1 })).toBeNull()
  })

  it('no arrastra campos de más', () => {
    expect(parseStoredPiece({ kind: 'year', ref: 2026, extra: 'x' })).toEqual({
      kind: 'year',
      ref: 2026,
    })
  })
})
