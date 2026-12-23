import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  periodNoticeCopy,
  periodPendingPiece,
  periodPieceContent,
  periodRangeText,
  periodWindowOfRef,
} from '../period-notice'
import type { PeriodItem } from '../period-notice'
import { pieceCardOf, sessionsUnit } from '../piece-copy'
import { buildPieceSpec } from '../piece-spec'
import type { ShareContext } from '../types'
import { SHARE_COPY } from '../share-copy'

// Fase 227 (plan 11, D-01, D-02): los textos del aviso de semana y mes salen de reglas puras.

describe('periodWindowOfRef', () => {
  it('semana: del lunes al domingo', () => {
    expect(periodWindowOfRef('week', 20261207)).toEqual({ start: '2026-12-07', end: '2026-12-13' })
    expect(periodWindowOfRef('week', 20261228)).toEqual({ start: '2026-12-28', end: '2027-01-03' })
  })

  it('semana: un día que no es lunes o una fecha que no existe da null', () => {
    expect(periodWindowOfRef('week', 20261208)).toBeNull()
    expect(periodWindowOfRef('week', 20261340)).toBeNull()
    expect(periodWindowOfRef('week', 202611)).toBeNull()
  })

  it('mes: del primero al último día', () => {
    expect(periodWindowOfRef('month', 202602)).toEqual({ start: '2026-02-01', end: '2026-02-28' })
    expect(periodWindowOfRef('month', 202402)).toEqual({ start: '2024-02-01', end: '2024-02-29' })
    expect(periodWindowOfRef('month', 202611)).toEqual({ start: '2026-11-01', end: '2026-11-30' })
  })

  it('mes: un mes inválido da null', () => {
    expect(periodWindowOfRef('month', 202613)).toBeNull()
    expect(periodWindowOfRef('month', 202600)).toBeNull()
    expect(periodWindowOfRef('month', 20261207)).toBeNull()
  })
})

describe('periodRangeText', () => {
  it('semana dentro de un mes', () => {
    expect(periodRangeText('week', '2026-12-07', '2026-12-13')).toBe('Del 7 al 13 de diciembre')
  })

  it('semana que cruza de mes', () => {
    expect(periodRangeText('week', '2026-11-30', '2026-12-06')).toBe(
      'Del 30 de noviembre al 6 de diciembre',
    )
  })

  it('semana que cruza de año', () => {
    expect(periodRangeText('week', '2026-12-28', '2027-01-03')).toBe(
      'Del 28 de diciembre al 3 de enero',
    )
  })

  it('mes', () => {
    expect(periodRangeText('month', '2026-11-01', '2026-11-30')).toBe('Noviembre de 2026')
  })
})

describe('periodNoticeCopy', () => {
  it('semana con Aura', () => {
    expect(periodNoticeCopy('week', '2026-12-07', '2026-12-13', 2)).toEqual({
      title: 'Tu semana en El Templo',
      body: 'Del 7 al 13 de diciembre. Ponele una foto tuya, compartila y sumá Aura.',
    })
  })

  it('sin Aura (null o 0) no promete nada', () => {
    const expected = `Del 7 al 13 de diciembre. ${SHARE_COPY.splashSubtitle}`
    expect(periodNoticeCopy('week', '2026-12-07', '2026-12-13', null).body).toBe(expected)
    expect(periodNoticeCopy('week', '2026-12-07', '2026-12-13', 0).body).toBe(expected)
    expect(expected).toBe('Del 7 al 13 de diciembre. Ponele una foto tuya y compartila.')
  })

  it('mes', () => {
    expect(periodNoticeCopy('month', '2026-11-01', '2026-11-30', 2)).toEqual({
      title: 'Tu mes en El Templo',
      body: 'Noviembre de 2026. Ponele una foto tuya, compartila y sumá Aura.',
    })
    expect(periodNoticeCopy('month', '2026-11-01', '2026-11-30', null).body).toBe(
      'Noviembre de 2026. Ponele una foto tuya y compartila.',
    )
  })
})

const ITEM: PeriodItem = {
  ref: 20261207,
  start: '2026-12-07',
  end: '2026-12-13',
  sessions: 1,
  exercises: [{ family: 'pullUps', unit: 'reps', atLeast: 10 }],
  shared: false,
}

const CONTEXT: ShareContext = {
  eligible: true,
  code: 'ABC123',
  shareUrl: null,
  instagramHandle: null,
  accessesPerInvitation: 2,
  auraOffer: 2,
} as unknown as ShareContext

describe('periodPieceContent y periodPendingPiece', () => {
  it('semana de una sola sesión', () => {
    const content = periodPieceContent('week', { sessions: 1, exercises: [] })
    expect(content.kicker).toBe('MI SEMANA')
    expect(content.hero).toEqual({ value: '1', unit: sessionsUnit(1) })
    expect(content.messageLead).toBe('Mirá mi semana en El Templo.')
    expect(content.exercises).toEqual([])
  })

  it('mes con varias sesiones', () => {
    const content = periodPieceContent('month', { sessions: 9, exercises: ITEM.exercises })
    expect(content.kicker).toBe('MI MES')
    expect(content.hero).toEqual({ value: '9', unit: sessionsUnit(9) })
    expect(content.messageLead).toBe('Mirá mi mes en El Templo.')
    expect(content.exercises).toBe(ITEM.exercises)
  })

  it('`days` viaja a la pieza si llegó, y no aparece si no', () => {
    const days = ['2026-12-07', '2026-12-09']
    const withDays = periodPieceContent('week', { sessions: 2, exercises: [], days })
    expect(withDays.days).toEqual(days)
    expect('days' in periodPieceContent('week', { sessions: 2, exercises: [] })).toBe(false)
  })

  it('la tarjeta de la semana arma la tira desde el ítem, la del mes no', () => {
    const days = ['2026-12-08', '2026-12-13']
    const week = pieceCardOf(
      buildPieceSpec(periodPendingPiece('week', { ...ITEM, ref: 20261207, days }), CONTEXT, false),
    )
    expect(week.kind === 'period' && week.weekDays).toEqual([
      false,
      true,
      false,
      false,
      false,
      false,
      true,
    ])
    const month = pieceCardOf(
      buildPieceSpec(periodPendingPiece('month', { ...ITEM, ref: 202612, days }), CONTEXT, false),
    )
    expect(month.kind === 'period' && month.weekDays).toBeNull()
  })

  it('la pieza pendiente lleva su clave y no es compacta', () => {
    const pending = periodPendingPiece('month', { ...ITEM, ref: 202611 })
    expect(pending.key).toEqual({ kind: 'month', ref: 202611 })
    expect(pending.compact).toBe(false)
    expect(pending.content.kicker).toBe('MI MES')
  })

  it('la tarjeta que sale es de período, no la plain', () => {
    const spec = buildPieceSpec(periodPendingPiece('week', ITEM), CONTEXT, false)
    expect(pieceCardOf(spec).kind).toBe('period')
  })
})

describe('period-notice.ts (fuente)', () => {
  const source = readFileSync(
    fileURLToPath(new URL('../period-notice.ts', import.meta.url)),
    'utf8',
  )

  it('es puro: sin Vue, stores, red ni reloj', () => {
    expect(source).not.toMatch(/^import .*(from 'vue'|pinia|stores\/|share-api)/m)
    expect(source).not.toContain('Date.now')
  })

  it('no usa «ranking» ni «clase» y deja dicho que el título del servidor es de respaldo', () => {
    expect(source.toLowerCase()).not.toContain('ranking')
    expect(source).not.toMatch(/\bclase\b/i)
    expect(source).toContain('de respaldo')
  })

  it('el título y la bajada no se leen de piece.title ni de piece.subtitle', () => {
    expect(source).not.toMatch(/\.title\b|\.subtitle\b/)
  })
})
