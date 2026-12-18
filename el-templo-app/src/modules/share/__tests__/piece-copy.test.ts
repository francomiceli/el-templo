import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  PERIOD_EXERCISE_COPY,
  PERIOD_EXERCISE_ORDER,
  PERIOD_TITLES,
  PERIOD_MAX_CELLS,
  periodCard,
  pieceCardOf,
  weekDaysOf,
  plainCard,
  sessionsUnit,
} from '../piece-copy'
import type { AchievementCard, PeriodCard, PieceCard, PlainCard } from '../piece-copy'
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

function period(card: PieceCard): PeriodCard {
  expect(card.kind).toBe('period')
  return card as PeriodCard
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
  it('el orden es las cuatro principales y después remos, flexiones, estocadas y front lever', () => {
    expect(PERIOD_EXERCISE_ORDER).toEqual([
      'pullUps',
      'vertical',
      'plank',
      'squats',
      'rows',
      'pushUps',
      'lunges',
      'frontLever',
    ])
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
    expect(PERIOD_EXERCISE_COPY.squats).toMatchObject({ small: '', label: 'SQUATS' })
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
      { family: 'squats', prefix: '+ DE', value: '75', small: '', label: 'SQUATS' },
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
    expect(cells[0]).toMatchObject({ family: 'squats', value: '40', label: 'SQUATS' })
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

function specOf(kind: PieceKind, heroValue: string, exercises: ExerciseLine[] = []): PieceSpec {
  return {
    key: { kind, ref: 1 },
    content: {
      kicker: 'KICKER',
      hero: { value: heroValue, unit: 'cosas' },
      exercises,
      messageLead: 'Mirá',
    },
    invite: { code: 'AB-7K2Q', handle: 'eltemplomdp', accesses: 3, compact: false },
    auraOffer: null,
  }
}

/** Una pieza de hazaña con el `ref` y el número grande que arma la app (`achievementPieceContent`). */
function achievementSpec(ref: number, heroValue: string, heroUnit: string): PieceSpec {
  return {
    key: { kind: 'achievement', ref },
    content: {
      kicker: 'LA TENAZ',
      hero: { value: heroValue, unit: heroUnit },
      exercises: [],
      messageLead: 'Mirá',
    },
    invite: { code: 'AB-7K2Q', handle: 'eltemplomdp', accesses: 3, compact: false },
    auraOffer: null,
  }
}

function achievement(spec: PieceSpec): AchievementCard {
  const card = pieceCardOf(spec)
  expect(card.kind).toBe('achievement')
  return card as AchievementCard
}

const SHARE_CONTEXT: ShareContext = {
  eligible: true,
  code: 'FRAN-7K2Q',
  shareUrl: 'https://example.test/invitacion/FRAN-7K2Q',
  instagramHandle: 'eltemplomdp',
  accessesPerInvitation: 3,
  auraOffer: null,
}

function plain(card: PieceCard): PlainCard {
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

  it('un mes con 1 sesión y sin líneas de ejercicios: «MI MES», «SESIÓN» y sin celdas', () => {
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

  it('un logro con un ref válido es la tarjeta de hazaña; con un ref inválido sigue siendo una tarjeta simple', () => {
    expect(pieceCardOf(achievementSpec(2000100, '100', 'SESIONES\nEN EL TEMPLO')).kind).toBe(
      'achievement',
    )
    // `specOf` arma el ref 1: no es de ninguna familia.
    expect(plain(pieceCardOf(specOf('achievement', '7', FOUR))).hero.value).toBe('7')
    expect(pieceCardOf(achievementSpec(7, '7', 'cosas')).kind).toBe('plain')
    expect(pieceCardOf(achievementSpec(6000001, '7', 'cosas')).kind).toBe('plain')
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

describe('pieceCardOf: hazañas (fase 226)', () => {
  it('100 sesiones: la moneda de sesiones en plata, el número y el nombre en el pie', () => {
    const card = achievement(achievementSpec(2000100, '100', 'SESIONES\nEN EL TEMPLO'))
    expect(card).toEqual({
      kind: 'achievement',
      medalKey: 'sessions',
      metal: 'plata',
      mark: { value: '100', unit: '' },
      title: 'MI HAZAÑA',
      hero: { value: '100', sup: '', unitLines: ['SESIONES', 'EN EL TEMPLO'] },
      foot: { name: 'LA TENAZ', period: null },
    })
  })

  it('sesiones: bronce hasta 50, plata desde 100 y oro en 200', () => {
    expect(achievement(achievementSpec(2000025, '25', 'SESIONES')).metal).toBe('bronce')
    expect(achievement(achievementSpec(2000050, '50', 'SESIONES')).metal).toBe('bronce')
    expect(achievement(achievementSpec(2000150, '150', 'SESIONES')).metal).toBe('plata')
    expect(achievement(achievementSpec(2000200, '200', 'SESIONES')).metal).toBe('oro')
  })

  it('antigüedad: «2 años» en oro con el reloj de arena, «6 meses» en bronce', () => {
    const years = achievement(achievementSpec(1000024, '2', 'AÑOS\nEN EL TEMPLO'))
    expect(years.medalKey).toBe('tenure')
    expect(years.mark).toEqual({ value: '2', unit: 'años' })
    expect(years.metal).toBe('oro')
    expect(years.foot).toEqual({ name: 'LA HISTÓRICA', period: null })
    const months = achievement(achievementSpec(1000006, '6', 'MESES\nEN EL TEMPLO'))
    expect(months.metal).toBe('bronce')
    expect(months.mark).toEqual({ value: '6', unit: 'meses' })
    expect(achievement(achievementSpec(1000012, '1', 'AÑO\nEN EL TEMPLO')).mark).toEqual({
      value: '1',
      unit: 'año',
    })
  })

  it('especiales: la contramarca es «×N», bronce con 1 y plata desde 5', () => {
    const five = achievement(achievementSpec(3000005, '5', 'ACTIVIDADES\nESPECIALES'))
    expect(five.medalKey).toBe('specials')
    expect(five.mark).toEqual({ value: '×5', unit: '' })
    expect(five.metal).toBe('plata')
    expect(five.foot.name).toBe('LA AVENTURERA')
    const one = achievement(achievementSpec(3000001, '1', 'ACTIVIDAD\nESPECIAL'))
    expect(one.metal).toBe('bronce')
    expect(one.mark).toEqual({ value: '×1', unit: '' })
  })

  it('podio de la semana: el puesto con «º», sin contramarca y con el período en el pie', () => {
    const card = achievement(achievementSpec(4261130, '2', 'PODIO\nDE LA SEMANA'))
    expect(card.medalKey).toBe('podium')
    expect(card.mark).toBeNull()
    expect(card.metal).toBe('plata')
    expect(card.hero).toEqual({ value: '2', sup: 'º', unitLines: ['PODIO', 'DE LA SEMANA'] })
    expect(card.foot).toEqual({ name: 'LA OLÍMPICA', period: 'AURA SUMADA · 30 NOV AL 6 DIC' })
  })

  it('podio: el metal sale del puesto: 1.º oro, 2.º plata y 3.º bronce', () => {
    expect(achievement(achievementSpec(4261130, '1', 'PODIO\nDE LA SEMANA')).metal).toBe('oro')
    expect(achievement(achievementSpec(4261130, '2', 'PODIO\nDE LA SEMANA')).metal).toBe('plata')
    expect(achievement(achievementSpec(4261130, '3', 'PODIO\nDE LA SEMANA')).metal).toBe('bronce')
  })

  it('podio del mes: el período es el mes y el año', () => {
    const card = achievement(achievementSpec(5002611, '1', 'PODIO\nDEL MES'))
    expect(card.foot.period).toBe('AURA SUMADA · NOVIEMBRE 2026')
    expect(card.hero.unitLines).toEqual(['PODIO', 'DEL MES'])
  })

  it('un podio con un período que no existe queda sin período en el pie', () => {
    // 4261131: el 31 de noviembre no existe.
    const card = achievement(achievementSpec(4261131, '1', 'PODIO\nDE LA SEMANA'))
    expect(card.foot.period).toBeNull()
  })

  it('sesiones, antigüedad y especiales no llevan «º» ni período', () => {
    for (const ref of [1000024, 2000100, 3000005]) {
      const card = achievement(achievementSpec(ref, '5', 'X'))
      expect(card.hero.sup, String(ref)).toBe('')
      expect(card.foot.period, String(ref)).toBeNull()
    }
  })

  it('el título es «MI HAZAÑA» en las cuatro y el nombre del pie va en mayúsculas', () => {
    const names = [1000024, 2000100, 3000005, 4261130].map((ref) => {
      const card = achievement(achievementSpec(ref, '1', 'X'))
      expect(card.title).toBe('MI HAZAÑA')
      return card.foot.name
    })
    expect(names).toEqual(['LA HISTÓRICA', 'LA TENAZ', 'LA AVENTURERA', 'LA OLÍMPICA'])
  })

  it('una hazaña no modifica el spec y no mira el kicker (el nombre sale de la familia del ref)', () => {
    const spec = achievementSpec(2000100, '100', 'SESIONES\nEN EL TEMPLO')
    spec.content.kicker = 'OTRA COSA'
    const before = JSON.stringify(spec)
    expect(achievement(spec).foot.name).toBe('LA TENAZ')
    expect(JSON.stringify(spec)).toBe(before)
  })

  it('semana, mes e invitación no cambian con los refs de hazaña a mano', () => {
    const spec = specOf('week', '4', FOUR)
    spec.key.ref = 2000100
    expect(pieceCardOf(spec).kind).toBe('period')
    const invite = specOf('invite', '3')
    invite.key.ref = 2000100
    expect(pieceCardOf(invite).kind).toBe('plain')
  })
})

describe('familias de relleno: remos, flexiones, estocadas y front lever', () => {
  it('tienen su rótulo, su unidad y su «MIN» en el front lever', () => {
    expect(PERIOD_EXERCISE_COPY.rows).toMatchObject({ label: 'REMOS', small: '' })
    expect(PERIOD_EXERCISE_COPY.pushUps).toMatchObject({ label: 'FLEXIONES', small: '' })
    expect(PERIOD_EXERCISE_COPY.lunges).toMatchObject({ label: 'ESTOCADAS', small: '' })
    expect(PERIOD_EXERCISE_COPY.frontLever).toMatchObject({ label: 'FRONT LEVER', small: 'MIN' })
    expect(EXERCISE_LABELS.rows).toEqual({ label: 'remos', unit: 'reps' })
    expect(EXERCISE_LABELS.pushUps).toEqual({ label: 'flexiones', unit: 'reps' })
    expect(EXERCISE_LABELS.lunges).toEqual({ label: 'estocadas', unit: 'reps' })
    expect(EXERCISE_LABELS.frontLever).toEqual({ label: 'front lever', unit: 'minutes' })
  })

  it('entran como celdas, después de las principales y con el mismo prefijo', () => {
    const lines = [
      lineOf('pushUps', 30),
      lineOf('squats', 75),
      lineOf('rows', 20),
      lineOf('vertical', 1),
    ]
    const cells = period(periodCard('week', 4, lines)).cells
    expect(cells.map((cell) => cell.label)).toEqual(['VERTICAL', 'SQUATS', 'REMOS', 'FLEXIONES'])
    expect(cells.map((cell) => cell.value)).toEqual(['1', '75', '20', '30'])
    expect(cells.every((cell) => cell.prefix === '+ DE')).toBe(true)
  })

  it('front lever lleva «MIN» chico y estocadas no', () => {
    const cells = period(
      periodCard('week', 3, [lineOf('frontLever', 1), lineOf('lunges', 40)]),
    ).cells
    expect(cells.map((cell) => [cell.label, cell.value, cell.small])).toEqual([
      ['ESTOCADAS', '40', ''],
      ['FRONT LEVER', '1', 'MIN'],
    ])
  })

  it('corta en 4 celdas aunque lleguen las ocho', () => {
    const all: ExerciseLine[] = PERIOD_EXERCISE_ORDER.map((family) => lineOf(family, 5))
    expect(PERIOD_MAX_CELLS).toBe(4)
    const cells = period(periodCard('month', 9, all)).cells
    expect(cells.map((cell) => cell.family)).toEqual(['pullUps', 'vertical', 'plank', 'squats'])
  })

  it('con las principales incompletas, las de relleno ocupan su lugar hasta 4', () => {
    const lines = [
      lineOf('pullUps', 15),
      lineOf('rows', 20),
      lineOf('pushUps', 30),
      lineOf('lunges', 40),
      lineOf('frontLever', 1),
    ]
    const cells = period(periodCard('week', 5, lines)).cells
    expect(cells.map((cell) => cell.family)).toEqual(['pullUps', 'rows', 'pushUps', 'lunges'])
  })

  it('una familia desconocida se sigue descartando, y la de relleno con otra unidad también', () => {
    const unknown = { family: 'burpees', unit: 'reps', atLeast: 20 } as unknown as ExerciseLine
    const wrongUnit = { family: 'rows', unit: 'minutes', atLeast: 20 } as ExerciseLine
    expect(
      period(periodCard('week', 2, [unknown, wrongUnit, lineOf('pushUps', 30)])).cells,
    ).toHaveLength(1)
  })
})

describe('tira de días (solo semana)', () => {
  const REF = 20261207 // lunes 7/12/2026

  it('marca lunes a domingo según los días con sesión', () => {
    expect(weekDaysOf(REF, ['2026-12-07', '2026-12-08', '2026-12-10', '2026-12-11'])).toEqual([
      true,
      true,
      false,
      true,
      true,
      false,
      false,
    ])
    expect(weekDaysOf(REF, ['2026-12-13'])).toEqual([
      false,
      false,
      false,
      false,
      false,
      false,
      true,
    ])
  })

  it('ignora las fechas de fuera de la semana y repetidas', () => {
    expect(weekDaysOf(REF, ['2026-12-06', '2026-12-14', '2026-12-09', '2026-12-09'])).toEqual([
      false,
      false,
      true,
      false,
      false,
      false,
      false,
    ])
  })

  it('sin nada que marcar, sin `days` o con un ref que no es de un lunes no hay tira', () => {
    expect(weekDaysOf(REF, undefined)).toBeNull()
    expect(weekDaysOf(REF, [])).toBeNull()
    expect(weekDaysOf(REF, ['2026-12-20'])).toBeNull()
    expect(weekDaysOf(20261208, ['2026-12-08'])).toBeNull()
    expect(weekDaysOf(20261340, ['2026-12-08'])).toBeNull()
    expect(weekDaysOf(202612, ['2026-12-08'])).toBeNull()
  })

  it('cruza el cambio de mes y de año', () => {
    expect(weekDaysOf(20261228, ['2026-12-31', '2027-01-01', '2027-01-03'])).toEqual([
      false,
      false,
      false,
      true,
      true,
      false,
      true,
    ])
  })

  it('periodCard: la semana la lleva, el mes y la semana sin `days` no', () => {
    const days = ['2026-12-07']
    expect(period(periodCard('week', 1, [], { ref: REF, days })).weekDays).toEqual([
      true,
      false,
      false,
      false,
      false,
      false,
      false,
    ])
    expect(period(periodCard('month', 1, [], { ref: 202612, days })).weekDays).toBeNull()
    expect(period(periodCard('month', 1, [], { ref: REF, days })).weekDays).toBeNull()
    expect(period(periodCard('week', 1, [], { ref: REF, days: undefined })).weekDays).toBeNull()
    expect(period(periodCard('week', 1, [])).weekDays).toBeNull()
  })

  it('pieceCardOf arma la tira desde `content.days` y el `ref` de la pieza', () => {
    const piece = (kind: 'week' | 'month', ref: number) =>
      ({
        key: { kind, ref },
        content: {
          kicker: 'x',
          hero: { value: '2', unit: 'sesiones' },
          exercises: [],
          days: ['2026-12-09', '2026-12-12'],
          messageLead: 'y',
        },
        invite: { code: null, handle: null, accesses: null, compact: false },
        auraOffer: null,
      }) as PieceSpec
    expect(period(pieceCardOf(piece('week', REF))).weekDays).toEqual([
      false,
      false,
      true,
      false,
      false,
      true,
      false,
    ])
    expect(period(pieceCardOf(piece('month', 202612))).weekDays).toBeNull()
  })
})
