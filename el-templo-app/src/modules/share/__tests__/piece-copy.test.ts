import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  PERIOD_EXERCISE_COPY,
  PERIOD_EXERCISE_ORDER,
  PERIOD_TITLES,
  periodCard,
  pieceCardOf,
  plainCard,
  sessionsUnit,
} from '../piece-copy'
import type { PeriodCard, PlainCard } from '../piece-copy'
import { buildInvitePiece } from '../build-invite-piece'
import { buildPieceSpec } from '../piece-spec'
import type { PieceKind, PieceSpec, ShareContext } from '../types'
import { EXERCISE_LABELS, EXERCISE_PREFIX } from '../year-copy'
import type { ExerciseFamily, ExerciseLine } from '../year-types'

/** Una línea de ejercicio con la unidad que le corresponde a su familia. */
function lineOf(family: ExerciseFamily, atLeast: number): ExerciseLine {
  return { family, unit: EXERCISE_LABELS[family].unit, atLeast }
}

const FOUR: ExerciseLine[] = [
  lineOf('pullUps', 75),
  lineOf('vertical', 2),
  lineOf('plank', 3),
  lineOf('squats', 300),
]

function period(card: ReturnType<typeof periodCard>): PeriodCard {
  expect(card.kind).toBe('period')
  return card
}

describe('títulos y unidad de sesiones (D-10, D-11)', () => {
  it('los títulos son «MI SEMANA» y «MI MES»', () => {
    expect(PERIOD_TITLES.week).toBe('MI SEMANA')
    expect(PERIOD_TITLES.month).toBe('MI MES')
  })

  it('una sesión va en singular y las demás en plural', () => {
    expect(sessionsUnit(1)).toBe('SESIÓN')
    for (const n of [0, 2, 4, 14, 31]) expect(sessionsUnit(n)).toBe('SESIONES')
  })

  it('«4 SESIONES» en la semana y «1 SESIÓN» en el mes', () => {
    const week = period(periodCard('week', 4, []))
    expect(week.title).toBe('MI SEMANA')
    expect(week.hero).toEqual({ value: '4', unit: 'SESIONES' })
    expect(week.cells).toEqual([])
    const month = period(periodCard('month', 1, []))
    expect(month.title).toBe('MI MES')
    expect(month.hero).toEqual({ value: '1', unit: 'SESIÓN' })
  })

  it('las sesiones no enteras o negativas se llevan a un entero no negativo', () => {
    expect(period(periodCard('week', 3.9, [])).hero.value).toBe('3')
    expect(period(periodCard('week', -2, [])).hero.value).toBe('0')
    expect(period(periodCard('week', -0.4, [])).hero.value).toBe('0')
    expect(period(periodCard('week', Number.NaN, [])).hero.value).toBe('0')
  })
})

describe('el orden y las palabras de los ejercicios (D-12)', () => {
  it('el orden es dominadas, vertical, plancha, sentadillas', () => {
    expect(PERIOD_EXERCISE_ORDER).toEqual(['pullUps', 'vertical', 'plank', 'squats'])
  })

  it('los cuatro llevan el mismo prefijo «+ DE», que sale de EXERCISE_PREFIX', () => {
    expect(EXERCISE_PREFIX.toUpperCase()).toBe('+ DE')
    for (const family of PERIOD_EXERCISE_ORDER) {
      expect(PERIOD_EXERCISE_COPY[family].prefix, family).toBe(EXERCISE_PREFIX.toUpperCase())
    }
  })

  it('«MIN» chico solo en vertical y plancha, y los rótulos en una palabra', () => {
    expect(PERIOD_EXERCISE_COPY.pullUps).toMatchObject({ small: '', label: 'DOMINADAS' })
    expect(PERIOD_EXERCISE_COPY.vertical).toMatchObject({ small: 'MIN', label: 'VERTICAL' })
    expect(PERIOD_EXERCISE_COPY.plank).toMatchObject({ small: 'MIN', label: 'PLANCHA' })
    expect(PERIOD_EXERCISE_COPY.squats).toMatchObject({ small: '', label: 'SENTADILLAS' })
  })

  it('la unidad de cada familia es la de year-copy: «MIN» va donde las unidades son minutos', () => {
    for (const family of PERIOD_EXERCISE_ORDER) {
      const minutes = EXERCISE_LABELS[family].unit === 'minutes'
      expect(PERIOD_EXERCISE_COPY[family].small === 'MIN', family).toBe(minutes)
    }
  })

  it('las cuatro líneas salen siempre en el mismo orden, sea cual sea el de entrada', () => {
    const orders: ExerciseLine[][] = [
      FOUR,
      [...FOUR].reverse(),
      [FOUR[3], FOUR[1], FOUR[0], FOUR[2]].filter((l): l is ExerciseLine => l !== undefined),
      [FOUR[2], FOUR[3], FOUR[1], FOUR[0]].filter((l): l is ExerciseLine => l !== undefined),
    ]
    for (const lines of orders) {
      const cells = period(periodCard('month', 12, lines)).cells
      expect(cells.map((c) => c.family)).toEqual(['pullUps', 'vertical', 'plank', 'squats'])
    }
  })

  it('la semana típica da tres celdas y vertical no sale', () => {
    const cells = period(
      periodCard('week', 3, [lineOf('pullUps', 15), lineOf('plank', 1), lineOf('squats', 75)]),
    ).cells
    expect(cells).toEqual([
      { family: 'pullUps', prefix: '+ DE', value: '15', small: '', label: 'DOMINADAS' },
      { family: 'plank', prefix: '+ DE', value: '1', small: 'MIN', label: 'PLANCHA' },
      { family: 'squats', prefix: '+ DE', value: '75', small: '', label: 'SENTADILLAS' },
    ])
  })

  it('el mes típico da cuatro celdas, con vertical «+ DE» / «2 MIN» / «VERTICAL»', () => {
    const cells = period(periodCard('month', 12, FOUR)).cells
    expect(cells).toHaveLength(4)
    expect(cells[1]).toEqual({
      family: 'vertical',
      prefix: '+ DE',
      value: '2',
      small: 'MIN',
      label: 'VERTICAL',
    })
    expect(cells.map((c) => c.value)).toEqual(['75', '2', '3', '300'])
  })
})

describe('cantidad de ejercicios (D-13)', () => {
  it('sin líneas no hay celdas', () => {
    expect(period(periodCard('week', 2, [])).cells).toEqual([])
  })

  it('con una sola línea hay una sola celda', () => {
    const cells = period(periodCard('week', 2, [lineOf('squats', 40)])).cells
    expect(cells).toHaveLength(1)
    expect(cells[0]).toMatchObject({ family: 'squats', value: '40', label: 'SENTADILLAS' })
  })
})

describe('líneas que se descartan', () => {
  it('una unidad que no le corresponde a su familia', () => {
    const wrong: ExerciseLine = { family: 'pullUps', unit: 'minutes', atLeast: 10 }
    const wrongToo: ExerciseLine = { family: 'plank', unit: 'reps', atLeast: 10 }
    expect(period(periodCard('week', 2, [wrong, wrongToo])).cells).toEqual([])
  })

  it('un mínimo en 0, negativo, NaN o infinito', () => {
    const bad = [0, -5, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]
    for (const atLeast of bad) {
      expect(
        period(periodCard('week', 2, [lineOf('pullUps', atLeast)])).cells,
        String(atLeast),
      ).toEqual([])
    }
  })

  it('una línea mala no tapa a las buenas', () => {
    const cells = period(periodCard('week', 2, [lineOf('pullUps', 0), lineOf('squats', 50)])).cells
    expect(cells.map((c) => c.family)).toEqual(['squats'])
  })

  it('la segunda línea de una misma familia', () => {
    const cells = period(
      periodCard('month', 9, [lineOf('pullUps', 40), lineOf('pullUps', 75)]),
    ).cells
    expect(cells).toHaveLength(1)
    expect(cells[0]?.value).toBe('40')
  })

  it('si la primera línea de la familia es mala, vale la siguiente buena', () => {
    const cells = period(
      periodCard('month', 9, [lineOf('pullUps', Number.NaN), lineOf('pullUps', 75)]),
    ).cells
    expect(cells.map((c) => c.value)).toEqual(['75'])
  })

  it('una familia desconocida', () => {
    const unknown = { family: 'burpees', unit: 'reps', atLeast: 20 } as unknown as ExerciseLine
    expect(period(periodCard('week', 2, [unknown])).cells).toEqual([])
  })
})

describe('plainCard: la invitación', () => {
  it('«TE INVITO A EL TEMPLO», el número y la unidad en dos renglones', () => {
    const card = plainCard('Te invito a El Templo ', {
      value: '3',
      unit: 'sesiones gratis\nde prueba',
    })
    expect(card.kind).toBe('plain')
    expect(card.kicker).toBe('TE INVITO A EL TEMPLO')
    expect(card.hero.value).toBe('3')
    expect(card.hero.unitLines).toEqual(['SESIONES GRATIS', 'DE PRUEBA'])
  })

  it('sin código: «1» y «SESIÓN GRATIS» / «DE PRUEBA»', () => {
    const card = plainCard('Te invito a El Templo', {
      value: '1',
      unit: 'sesión gratis\nde prueba',
    })
    expect(card.hero.unitLines).toEqual(['SESIÓN GRATIS', 'DE PRUEBA'])
  })

  it('conserva tres renglones, descarta los vacíos y recorta cada uno', () => {
    expect(plainCard('a', { value: '3', unit: 'uno\n  dos \ntres' }).hero.unitLines).toEqual([
      'UNO',
      'DOS',
      'TRES',
    ])
    expect(plainCard('a', { value: '3', unit: 'uno\n\n   \ndos\r\ntres' }).hero.unitLines).toEqual([
      'UNO',
      'DOS',
      'TRES',
    ])
  })

  it('una unidad vacía no deja renglones', () => {
    expect(plainCard('a', { value: '3', unit: '' }).hero.unitLines).toEqual([])
    expect(plainCard('a', { value: '3', unit: ' \n ' }).hero.unitLines).toEqual([])
  })
})

function specOf(kind: PieceKind, heroValue: string, exercises?: ExerciseLine[]): PieceSpec {
  return {
    key: { kind, ref: 1 },
    content: {
      kicker: 'KICKER',
      hero: { value: heroValue, unit: 'cosas' },
      routes: [],
      messageLead: 'Mirá',
      ...(exercises === undefined ? {} : { exercises }),
    },
    invite: { code: 'AB-7K2Q', handle: 'eltemplomdp', accesses: 3, compact: false },
    auraOffer: null,
  }
}

const SHARE_CONTEXT: ShareContext = {
  eligible: true,
  code: 'FRAN-7K2Q',
  shareUrl: 'https://example.test/invitacion/FRAN-7K2Q',
  instagramHandle: 'eltemplomdp',
  accessesPerInvitation: 3,
  auraOffer: null,
}

function plain(card: ReturnType<typeof pieceCardOf>): PlainCard {
  expect(card.kind).toBe('plain')
  return card as PlainCard
}

describe('pieceCardOf: de la pieza del contrato a la tarjeta (plan 06)', () => {
  it('una semana con 4 sesiones y ejercicios es una tarjeta de período con tres celdas en orden', () => {
    const lines = [lineOf('squats', 75), lineOf('pullUps', 15), lineOf('plank', 1)]
    const card = period(pieceCardOf(specOf('week', '4', lines)))
    expect(card.title).toBe('MI SEMANA')
    expect(card.hero).toEqual({ value: '4', unit: 'SESIONES' })
    expect(card.cells.map((c) => c.family)).toEqual(['pullUps', 'plank', 'squats'])
  })

  it('un mes con 1 sesión y sin el campo exercises: «MI MES», «SESIÓN» y sin celdas', () => {
    const card = period(pieceCardOf(specOf('month', '1')))
    expect(card.title).toBe('MI MES')
    expect(card.hero).toEqual({ value: '1', unit: 'SESIÓN' })
    expect(card.cells).toEqual([])
  })

  it('una semana con exercises vacío no tiene celdas', () => {
    expect(period(pieceCardOf(specOf('week', '4', []))).cells).toEqual([])
  })

  it('un mes con las cuatro familias las muestra todas', () => {
    expect(period(pieceCardOf(specOf('month', '12', FOUR))).cells).toHaveLength(4)
  })

  it('sesiones que no son un entero en dígitos caen a la tarjeta simple, sin inventar un número', () => {
    for (const value of ['muchas', '', '-3', '3.5', '1e3', ' 4', '4 ', '٣']) {
      const card = plain(pieceCardOf(specOf('week', value, FOUR)))
      expect(card.kicker, value).toBe('KICKER')
      expect(card.hero.value, value).toBe(value)
    }
  })

  it('0 sesiones es un número válido y se escribe', () => {
    const card = period(pieceCardOf(specOf('month', '0')))
    expect(card.hero).toEqual({ value: '0', unit: 'SESIONES' })
  })

  it('la invitación es una tarjeta simple con el kicker y la unidad en dos renglones, aunque traiga exercises', () => {
    const spec = specOf('invite', '3', FOUR)
    spec.content.kicker = 'TE INVITO A EL TEMPLO'
    spec.content.hero.unit = 'sesiones gratis\nde prueba'
    const card = plain(pieceCardOf(spec))
    expect(card.kicker).toBe('TE INVITO A EL TEMPLO')
    expect(card.hero).toEqual({ value: '3', unitLines: ['SESIONES GRATIS', 'DE PRUEBA'] })
  })

  it('un logro es una tarjeta simple, también con dígitos en el número', () => {
    expect(plain(pieceCardOf(specOf('achievement', '7', FOUR))).hero.value).toBe('7')
  })

  it('el año no es de período', () => {
    expect(plain(pieceCardOf(specOf('year', '2026'))).hero.value).toBe('2026')
  })

  it('no modifica el spec que recibe', () => {
    const spec = specOf('week', '4', FOUR)
    const before = JSON.stringify(spec)
    pieceCardOf(spec)
    expect(JSON.stringify(spec)).toBe(before)
  })

  it('las líneas inválidas del contrato no rompen la pieza', () => {
    const bad: ExerciseLine = { family: 'pullUps', unit: 'minutes', atLeast: 10 }
    const card = period(pieceCardOf(specOf('week', '2', [bad, lineOf('squats', 40)])))
    expect(card.cells.map((c) => c.family)).toEqual(['squats'])
  })

  it('de punta a punta, la invitación con código: «3» y dos renglones', () => {
    const spec = buildPieceSpec(buildInvitePiece('Franco', 3), SHARE_CONTEXT, true)
    const card = plain(pieceCardOf(spec))
    expect(card.kicker).toBe('TE INVITO A EL TEMPLO')
    expect(card.hero).toEqual({ value: '3', unitLines: ['SESIONES GRATIS', 'DE PRUEBA'] })
  })

  it('de punta a punta, la invitación sin código: «1» y «SESIÓN GRATIS / DE PRUEBA»', () => {
    const spec = buildPieceSpec(buildInvitePiece('Franco', 3), SHARE_CONTEXT, false)
    const card = plain(pieceCardOf(spec))
    expect(card.hero).toEqual({ value: '1', unitLines: ['SESIÓN GRATIS', 'DE PRUEBA'] })
  })
})

describe('el archivo de las palabras', () => {
  const source = readFileSync(join(__dirname, '..', 'piece-copy.ts'), 'utf-8')
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

  it('no dice «clase» ni toca el DOM o la consola', () => {
    expect(source).not.toMatch(/clase/i)
    expect(source).not.toMatch(/\bdocument\b/)
    expect(source).not.toMatch(/\bwindow\b/)
    expect(source).not.toMatch(/\bconsole\b/)
  })

  it('el «+ de» no está escrito fuera de los comentarios: sale de EXERCISE_PREFIX', () => {
    expect(code).not.toMatch(/\+ de/i)
    expect(code).toMatch(/EXERCISE_PREFIX/)
  })
})
