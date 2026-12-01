import { describe, expect, it } from 'vitest'
import { pastCountView, pastDateLine, railKicker, upcomingCountLabel } from 'src/utils/agora-view'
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
