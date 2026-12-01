import { describe, expect, it } from 'vitest'
import {
  pastCountView,
  pastDateLine,
  railKicker,
  shouldMarkAgoraSeen,
  upcomingCountLabel,
  upcomingRailState,
} from 'src/utils/agora-view'
import { upcomingCount } from 'src/constants/agora-copy'
import { relativeFutureLabel } from 'src/utils/encuentro-view'
import type { PastEncuentro } from 'src/types/agora'
import type { MemberEncuentro } from 'src/types/encuentros'

const TZ = 'America/Argentina/Buenos_Aires'
// Mediodía en Buenos Aires: hoy es 2026-12-10 también en UTC.
const NOW = new Date('2026-12-10T15:00:00Z')

function encuentro(date: string): MemberEncuentro {
  return { date, timezone: TZ } as MemberEncuentro
}

function past(count: number, countKind: PastEncuentro['countKind']): PastEncuentro {
  return {
    id: 1,
    title: 'Asado',
    date: '2026-11-28',
    cover: { kind: 'dibujo', key: null, url: null },
    count,
    countKind,
  }
}

describe('railKicker', () => {
  it.each([
    ['2026-12-10', 'hoy'],
    ['2026-12-11', 'mañana'],
    ['2026-12-17', 'en 7 días'],
    ['2026-12-26', 'en 2 semanas'],
  ])('%s: %s', (date, expected) => {
    expect(railKicker(encuentro(date), NOW)).toBe(expected)
    expect(railKicker(encuentro(date), NOW)).toBe(relativeFutureLabel(date, NOW, TZ))
  })
})

describe('pastDateLine', () => {
  it('"Sábado 28 de noviembre" con la inicial en mayúscula', () => {
    expect(pastDateLine('2026-11-28')).toBe('Sábado 28 de noviembre')
  })
})

describe('pastCountView', () => {
  it.each([
    [18, 'anotados', '18', 'anotados'],
    [1, 'anotados', '1', 'anotado'],
    [0, 'anotados', null, 'Nadie se anotó'],
    [16, 'fueron', '16', 'fueron'],
    [1, 'fueron', '1', 'fue'],
    [0, 'fueron', null, 'Nadie fue'],
  ] as const)('%i %s', (count, kind, strong, text) => {
    expect(pastCountView(past(count, kind))).toEqual({ strong, text })
  })
})

describe('contador de próximos', () => {
  it('upcomingCount: singular y plural', () => {
    expect(upcomingCount(1)).toBe('1 próximo')
    expect(upcomingCount(3)).toBe('3 próximos')
  })

  it('upcomingCountLabel: sin nada que contar no hay contador', () => {
    expect(upcomingCountLabel(0)).toBeNull()
    expect(upcomingCountLabel(1)).toBe('1 próximo')
    expect(upcomingCountLabel(3)).toBe('3 próximos')
  })
})

describe('upcomingRailState (estados de la fila de encuentros)', () => {
  it.each([
    ['idle', 0, 'loading'],
    ['loading', 0, 'loading'],
    ['error', 0, 'error'],
    ['ok', 0, 'empty'],
    ['ok', 1, 'list'],
    ['ok', 5, 'list'],
    // Con tarjetas a la vista nunca se cambian por un cartel (un refresco que falla las conserva).
    ['loading', 2, 'list'],
    ['error', 2, 'list'],
  ] as const)('%s con %i: %s', (status, count, expected) => {
    expect(upcomingRailState(status, count)).toBe(expected)
  })
})

describe('shouldMarkAgoraSeen (221 D-24, T-221-72)', () => {
  it('verdadero solo con la lista cargada, el consentimiento resuelto y sin marcar todavía', () => {
    expect(shouldMarkAgoraSeen({ upcomingStatus: 'ok', gate: 'clear', marked: false })).toBe(true)
  })

  it.each(['loading', 'error', 'idle'] as const)('falso con la lista en %s', (upcomingStatus) => {
    expect(shouldMarkAgoraSeen({ upcomingStatus, gate: 'clear', marked: false })).toBe(false)
  })

  it.each(['unknown', 'pending', 'handled'] as const)(
    'falso con el consentimiento en %s',
    (gate) => {
      expect(shouldMarkAgoraSeen({ upcomingStatus: 'ok', gate, marked: false })).toBe(false)
    },
  )

  it('falso si ya se marcó en esta entrada', () => {
    expect(shouldMarkAgoraSeen({ upcomingStatus: 'ok', gate: 'clear', marked: true })).toBe(false)
  })
})
