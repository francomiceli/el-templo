import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_PIECE_RELIEF,
  PIECE_CARD,
  PIECE_RELIEFS,
  PIECE_RELIEF_IDS,
  layoutPieceCard,
  pieceCardFontSpecs,
} from '../piece-card-layout'
import type {
  PieceCardLayout,
  PieceElement,
  PieceRelief,
  PieceSurface,
  PieceTextElement,
} from '../piece-card-layout'
import { periodCard, plainCard } from '../piece-copy'
import type { PieceCard } from '../piece-copy'
import type { PieceInvite } from '../types'
import {
  RELIEF_IMAGE_ASPECT,
  YEAR_LAYOUT,
  YEAR_PALETTE,
  baselineIn,
  layoutCodeBand,
} from '../year-layout'
import type { YearReliefElement, YearRuleElement } from '../year-layout'
import type { ExerciseLine } from '../year-types'
import {
  FOUR,
  GRID_ROLES,
  INVITE,
  NOTHING,
  NO_CODE,
  byRole,
  cellsOf,
  gapsOf,
  leftOf,
  lineOf,
  measure,
  one,
  rightOf,
  texts,
  topOf,
} from './helpers/piece-layout-helpers'
import type { Cell } from './helpers/piece-layout-helpers'

const SOLID: PieceSurface = { photo: false, relief: 'anillas' }

const { x: LEFT, width: WIDTH } = YEAR_LAYOUT.content
const RIGHT = LEFT + WIDTH
const BAND_TOP = PIECE_CARD.plain.bandTop

function layoutOf(
  card: PieceCard,
  invite: PieceInvite = INVITE,
  surface: PieceSurface = SOLID,
): PieceCardLayout {
  return layoutPieceCard(card, invite, surface, measure)
}

const week = (lines: ExerciseLine[], sessions = 4): PieceCard => periodCard('week', sessions, lines)

function relief(layout: PieceCardLayout): YearReliefElement {
  const found = layout.elements.find((e): e is YearReliefElement => e.kind === 'relief')
  if (found === undefined) throw new Error('la pieza no tiene relieve')
  return found
}

const dataElements = (layout: PieceCardLayout): PieceElement[] =>
  layout.elements.filter((e) => e.kind !== 'relief' && !isBand(e))

function isBand(e: PieceElement): boolean {
  return e.kind === 'band' || (e.kind === 'text' && e.role.startsWith('band'))
}

describe('semana con cuatro ejercicios, sin foto (D-01, D-10 a D-12)', () => {
  const layout = layoutOf(week(FOUR))

  it('el fondo es el crema del año', () => {
    expect(layout.background).toBe(YEAR_PALETTE.cream)
  })

  it('el orden de dibujo: relieve, logo, textos, línea fina y, al final, la franja', () => {
    const kinds = layout.elements.map((e) => e.kind)
    expect(kinds[0]).toBe('relief')
    expect(kinds[1]).toBe('logo')
    expect(kinds.indexOf('rule')).toBeGreaterThan(
      kinds.lastIndexOf('text', kinds.indexOf('rule')) - 1,
    )
    const bandIndex = kinds.indexOf('band')
    expect(bandIndex).toBeGreaterThan(kinds.indexOf('rule'))
    // El rectángulo de la franja se dibuja antes que sus textos, y nada sigue a la franja.
    const after = layout.elements.slice(bandIndex + 1)
    expect(after.length).toBeGreaterThan(0)
    expect(after.every((e) => e.kind === 'text' && e.role.startsWith('band'))).toBe(true)
    // Los textos de los datos van antes de la línea fina (título, número, unidad).
    expect(kinds.slice(2, kinds.indexOf('rule')).every((k) => k === 'text')).toBe(true)
  })

  it('el bloque se ancla abajo: termina 126 px sobre la franja', () => {
    expect(layout.dataBottom).toBeCloseTo(BAND_TOP - 126, 1)
    expect(layout.dataBottom).toBeCloseTo(1362, 1)
    expect(layout.dataTop).toBeGreaterThan(853)
    expect(layout.dataTop).toBeLessThan(857)
  })

  it('el logo va en (72, dataTop), de 330 x 75 y teñido de tinta', () => {
    const logo = layout.elements.find((e) => e.kind === 'logo')
    expect(logo).toMatchObject({
      x: LEFT,
      y: layout.dataTop,
      width: YEAR_LAYOUT.logo.width,
      height: YEAR_LAYOUT.logo.height,
      color: YEAR_PALETTE.ink,
      shadow: false,
    })
    expect(YEAR_LAYOUT.logo.width).toBe(330)
    expect(YEAR_LAYOUT.logo.height).toBe(75)
  })

  it('el título «MI SEMANA» va a 33 px del logo, de 30 px y en terracota', () => {
    const title = one(layout, 'title')
    expect(title.text).toBe('MI SEMANA')
    expect(title.size).toBe(30)
    expect(title.color).toBe(YEAR_PALETTE.accent)
    expect(title.x).toBe(LEFT + 330 + 33)
  })

  it('el borde inferior del renglón del título coincide con el del logo', () => {
    const title = one(layout, 'title')
    const logoBottom = layout.dataTop + YEAR_LAYOUT.logo.height
    expect(title.y).toBeCloseTo(baselineIn(logoBottom - 30 * 1.2, 30 * 1.2, 30), 5)
  })

  it('el número «4» de 216 px en tinta y «SESIONES» de 36 px en terracota a 30 px', () => {
    const number = one(layout, 'hero')
    const unit = one(layout, 'unit')
    expect(number.text).toBe('4')
    expect(number.size).toBe(216)
    expect(number.color).toBe(YEAR_PALETTE.ink)
    expect(number.x).toBe(LEFT)
    expect(unit.text).toBe('SESIONES')
    expect(unit.size).toBe(36)
    expect(unit.color).toBe(YEAR_PALETTE.accent)
    expect(unit.x).toBeCloseTo(number.x + number.width + 30, 5)
  })

  it('la unidad queda alineada abajo con el número', () => {
    const rule = layout.elements.find((e) => e.kind === 'rule')
    if (rule?.kind !== 'rule') throw new Error('falta la línea fina')
    const heroBottom = rule.y - 36
    const numberHeight = 216 * YEAR_LAYOUT.number.lineHeight
    expect(one(layout, 'hero').y).toBeCloseTo(
      baselineIn(heroBottom - numberHeight, numberHeight, 216),
      5,
    )
    expect(one(layout, 'unit').y).toBeCloseTo(baselineIn(heroBottom - 36 * 1.3, 36 * 1.3, 36), 5)
  })

  it('la línea fina: 4,5 px, ancho de la columna, tostada, entre el número y las celdas', () => {
    const rule = layout.elements.find((e) => e.kind === 'rule')
    expect(rule).toMatchObject({
      x: LEFT,
      width: WIDTH,
      height: 4.5,
      color: YEAR_PALETTE.tan,
    })
    if (rule?.kind !== 'rule') throw new Error('falta la línea fina')
    const hero = one(layout, 'hero')
    expect(rule.y).toBeGreaterThan(hero.y)
    for (const cell of cellsOf(layout)) {
      expect(topOf(cell.prefix as PieceTextElement)).toBeGreaterThan(rule.y + 4.5)
    }
    // 30 px de aire entre la línea y el prefijo.
    const first = cellsOf(layout)[0] as Cell
    const prefix = first.prefix as PieceTextElement
    const prefixTop =
      prefix.y -
      ((prefix.size * 1.2 - YEAR_LAYOUT.lineNormal * prefix.size) / 2 +
        YEAR_LAYOUT.ascent * prefix.size)
    expect(prefixTop).toBeCloseTo(rule.y + 4.5 + 30, 5)
  })

  it('cuatro celdas en el orden dominadas, vertical, plancha, sentadillas', () => {
    const cells = cellsOf(layout)
    expect(cells.map((c) => c.label?.text)).toEqual(['DOMINADAS', 'VERTICAL', 'PLANCHA', 'SQUATS'])
    expect(cells.map((c) => c.value.text)).toEqual(['75', '2', '3', '300'])
  })

  it('los valores son de 81 px o menos, del mismo tamaño y en la misma línea base', () => {
    const cells = cellsOf(layout)
    for (const cell of cells) {
      expect(cell.value.size).toBeLessThanOrEqual(81)
      expect(cell.value.size).toBe((cells[0] as Cell).value.size)
      expect(cell.value.y).toBe((cells[0] as Cell).value.y)
      expect(cell.value.color).toBe(YEAR_PALETTE.ink)
    }
  })

  it('las cuatro celdas llevan «+ DE» arriba, también vertical y plancha (D-12)', () => {
    const prefixes = byRole(layout, 'gridPrefix')
    expect(prefixes).toHaveLength(4)
    expect(prefixes.map((p) => p.text)).toEqual(['+ DE', '+ DE', '+ DE', '+ DE'])
    for (const cell of cellsOf(layout)) {
      expect((cell.prefix as PieceTextElement).y).toBeLessThan(cell.value.y)
      expect((cell.prefix as PieceTextElement).color).toBe(YEAR_PALETTE.accent)
    }
  })

  it('«MIN» chico (.36 del valor) pegado al número de vertical y de plancha', () => {
    const smalls = byRole(layout, 'gridSmall')
    expect(smalls.map((s) => s.text)).toEqual(['MIN', 'MIN'])
    const cells = cellsOf(layout)
    for (const cell of [cells[1], cells[2]] as Cell[]) {
      const small = cell.small as PieceTextElement
      expect(small.size).toBeCloseTo(cell.value.size * 0.36, 5)
      expect(small.y).toBe(cell.value.y)
      expect(small.x).toBeCloseTo(cell.value.x + cell.value.width + 0.12 * small.size, 5)
    }
    expect((cells[0] as Cell).small).toBeUndefined()
    expect((cells[3] as Cell).small).toBeUndefined()
  })

  it('los rótulos van en terracota, debajo del valor', () => {
    for (const cell of cellsOf(layout)) {
      const label = cell.label as PieceTextElement
      expect(label.color).toBe(YEAR_PALETTE.accent)
      expect(label.y).toBeGreaterThan(cell.value.y)
      expect(label.size).toBeLessThanOrEqual(23.4)
      expect(label.size).toBeGreaterThanOrEqual(18)
    }
  })

  it('ninguna celda se encima con la siguiente y la última termina en la columna', () => {
    const cells = cellsOf(layout)
    for (const gap of gapsOf(cells)) expect(gap).toBeGreaterThan(0)
    expect((cells[3] as Cell).right).toBeLessThanOrEqual(RIGHT + 0.5)
  })

  it('ningún texto de la pieza tiene sombra (la sombra es de la superficie con foto)', () => {
    expect(texts(layout).every((t) => !t.shadow)).toBe(true)
  })
})

describe('cantidad de ejercicios (D-13)', () => {
  const four = layoutOf(week(FOUR))

  it('sin ejercicios no hay línea fina ni fila: solo las sesiones', () => {
    const layout = layoutOf(week([]))
    expect(layout.elements.some((e) => e.kind === 'rule' && e.x === LEFT)).toBe(false)
    expect(texts(layout).some((t) => GRID_ROLES.includes(t.role))).toBe(false)
    expect(byRole(layout, 'hero')).toHaveLength(1)
    expect(layout.dataBottom).toBe(four.dataBottom)
  })

  it('sin ejercicios el bloque es más bajo: empieza más abajo y el relieve gana ese lugar', () => {
    const empty = layoutOf(week([]))
    expect(empty.dataTop).toBeGreaterThan(four.dataTop)
    expect(empty.dataTop).toBeGreaterThan(1070)
    expect(empty.dataTop).toBeLessThan(1074)
    expect(relief(empty).clipHeight).toBeGreaterThan(relief(four).clipHeight)
  })

  it.each([1, 2, 3, 4])(
    'con %i ejercicio(s) hay esa cantidad de valores y de prefijos «+ DE»',
    (n) => {
      const layout = layoutOf(week(FOUR.slice(0, n)))
      expect(byRole(layout, 'gridValue')).toHaveLength(n)
      const prefixes = byRole(layout, 'gridPrefix')
      expect(prefixes).toHaveLength(n)
      expect(prefixes.every((p) => p.text === '+ DE')).toBe(true)
    },
  )

  it('con un solo ejercicio la celda arranca en x 72', () => {
    const layout = layoutOf(week([lineOf('squats', 40)]))
    const cells = cellsOf(layout)
    expect(cells).toHaveLength(1)
    expect((cells[0] as Cell).x).toBe(LEFT)
  })

  it('cada ejercicio de más suma ninguna altura: todas las filas miden lo mismo', () => {
    const heights = [1, 2, 3, 4].map((n) => {
      const layout = layoutOf(week(FOUR.slice(0, n)))
      return layout.dataBottom - layout.dataTop
    })
    expect(new Set(heights.map((h) => h.toFixed(3))).size).toBe(1)
  })

  it('con solo vertical y plancha el bloque mide lo mismo que con dominadas y sentadillas', () => {
    const minutes = layoutOf(week([lineOf('vertical', 2), lineOf('plank', 3)]))
    const reps = layoutOf(week([lineOf('pullUps', 15), lineOf('squats', 75)]))
    expect(byRole(minutes, 'gridPrefix')).toHaveLength(2)
    expect(minutes.dataTop).toBeCloseTo(reps.dataTop, 5)
    const m = byRole(minutes, 'gridPrefix')[0] as PieceTextElement
    const r = byRole(reps, 'gridPrefix')[0] as PieceTextElement
    expect(m.y).toBeCloseTo(r.y, 5)
  })

  it('el ancho de la celda no cambia por tener prefijo: el prefijo es siempre más angosto que el valor', () => {
    for (const cell of cellsOf(layoutOf(week(FOUR)))) {
      const prefix = cell.prefix as PieceTextElement
      expect(prefix.width).toBeLessThan(cell.value.width)
    }
  })
})

describe('que nada se encime (D-12)', () => {
  const WORST: ExerciseLine[] = [
    lineOf('pullUps', 1000),
    lineOf('vertical', 120),
    lineOf('plank', 120),
    lineOf('squats', 1000),
  ]
  const worst = cellsOf(layoutOf(periodCard('month', 31, WORST)))

  it('cuatro ejercicios con números de cuatro cifras entran en los 936 px', () => {
    expect(worst).toHaveLength(4)
    expect((worst[0] as Cell).x).toBe(LEFT)
    expect((worst[3] as Cell).right).toBeLessThanOrEqual(RIGHT + 0.5)
  })

  it('con separación de 30 px o más entre las celdas', () => {
    for (const gap of gapsOf(worst)) expect(gap).toBeGreaterThanOrEqual(30 - 0.001)
  })

  it('el valor baja de a 3 px y queda entre 54 y 81', () => {
    const size = (worst[0] as Cell).value.size
    expect(size).toBeLessThan(81)
    expect(size).toBeGreaterThanOrEqual(54)
    expect((81 - size) % 3).toBe(0)
    for (const cell of worst) expect(cell.value.size).toBe(size)
  })

  it('el rótulo baja en la misma proporción y nunca queda menor a 18', () => {
    const size = (worst[0] as Cell).value.size
    const label = (worst[0] as Cell).label as PieceTextElement
    expect(label.size).toBeCloseTo(Math.max(18, 23.4 * (size / 81)), 5)
    expect(label.size).toBeGreaterThanOrEqual(18)
    const prefix = (worst[0] as Cell).prefix as PieceTextElement
    expect(prefix.size).toBeCloseTo(21 * (size / 81), 5)
  })

  it('la semana típica conserva el valor en 81 y la separación en 66', () => {
    const typical = cellsOf(
      layoutOf(
        week([
          lineOf('pullUps', 15),
          lineOf('vertical', 1),
          lineOf('plank', 1),
          lineOf('squats', 75),
        ]),
      ),
    )
    expect(typical).toHaveLength(4)
    for (const cell of typical) expect(cell.value.size).toBe(81)
    for (const gap of gapsOf(typical)) expect(gap).toBeCloseTo(66, 3)
  })

  it('con tres celdas anchas la separación se achica antes de bajar el valor', () => {
    const wide = cellsOf(
      layoutOf(
        periodCard('month', 12, [
          lineOf('pullUps', 1000),
          lineOf('vertical', 120),
          lineOf('squats', 1000),
        ]),
      ),
    )
    for (const cell of wide) expect(cell.value.size).toBe(81)
    for (const gap of gapsOf(wide)) {
      expect(gap).toBeGreaterThanOrEqual(30 - 0.001)
      expect(gap).toBeLessThanOrEqual(66 + 0.001)
    }
  })

  it('sesiones de dos y tres cifras entran en la columna, número y unidad juntos', () => {
    for (const sessions of [31, 100, 1000]) {
      const layout = layoutOf(periodCard('month', sessions, FOUR))
      const unit = one(layout, 'unit')
      expect(rightOf(unit), String(sessions)).toBeLessThanOrEqual(RIGHT + 0.5)
      expect(rightOf(one(layout, 'hero'))).toBeLessThanOrEqual(unit.x)
    }
  })

  it('un número tan largo que no entra con la unidad se achica', () => {
    const layout = layoutOf(periodCard('month', 99999999, []))
    const number = one(layout, 'hero')
    expect(number.size).toBeLessThan(216)
    expect(number.size).toBeGreaterThanOrEqual(YEAR_LAYOUT.number.minSize)
    expect(rightOf(one(layout, 'unit'))).toBeLessThanOrEqual(RIGHT + 0.5)
  })
})

describe('«1 SESIÓN» y el mes', () => {
  it('el mes con una sesión dice «MI MES» y «SESIÓN»', () => {
    const layout = layoutOf(periodCard('month', 1, []))
    expect(one(layout, 'title').text).toBe('MI MES')
    expect(one(layout, 'hero').text).toBe('1')
    expect(one(layout, 'unit').text).toBe('SESIÓN')
  })
})

describe('tira de días de la semana', () => {
  const rulesOf = (layout: PieceCardLayout): YearRuleElement[] =>
    layout.elements.filter((e): e is YearRuleElement => e.kind === 'rule')
  const DAYS = ['2026-12-07', '2026-12-08', '2026-12-10', '2026-12-11']
  const weekWithStrip = (lines: ExerciseLine[]): PieceCard =>
    periodCard('week', 4, lines, { ref: 20261207, days: DAYS })

  it('dibuja L M M J V S D, con la marca solo en los días con sesión', () => {
    const layout = layoutOf(weekWithStrip(FOUR))
    const letters = byRole(layout, 'weekDay')
    expect(letters.map((e) => e.text)).toEqual(['L', 'M', 'M', 'J', 'V', 'S', 'D'])
    const marked = letters.map((e) => !e.color.startsWith('rgba'))
    expect(marked).toEqual([true, true, false, true, true, false, false])
    const marks = rulesOf(layout).filter((e) => e.width < 100)
    expect(marks).toHaveLength(4)
  })

  it('va debajo del dato grande y arriba de la línea fina y de las celdas', () => {
    const layout = layoutOf(weekWithStrip(FOUR))
    const hero = one(layout, 'hero')
    const letters = byRole(layout, 'weekDay')
    const rule = rulesOf(layout).find((e) => e.width >= 100)
    const marks = rulesOf(layout).filter((e) => e.width < 100)
    expect(rule).toBeDefined()
    for (const letter of letters) expect(topOf(letter)).toBeGreaterThan(hero.y)
    const stripBottom = Math.max(...marks.map((e) => e.y + e.height))
    expect(stripBottom).toBeLessThan(rule?.y ?? 0)
    expect(Math.min(...byRole(layout, 'gridPrefix').map(topOf))).toBeGreaterThan(stripBottom)
  })

  it('cada letra queda dentro de la columna', () => {
    const letters = byRole(layoutOf(weekWithStrip(FOUR)), 'weekDay')
    for (const letter of letters) {
      expect(leftOf(letter)).toBeGreaterThanOrEqual(LEFT)
      expect(rightOf(letter)).toBeLessThanOrEqual(RIGHT)
    }
    for (let i = 1; i < letters.length; i += 1) {
      expect(leftOf(letters[i])).toBeGreaterThan(rightOf(letters[i - 1]))
    }
  })

  it('se ve aunque no haya celdas de ejercicios, y entonces no hay línea fina', () => {
    const layout = layoutOf(weekWithStrip([]))
    expect(byRole(layout, 'weekDay')).toHaveLength(7)
    expect(layout.elements.filter((e) => e.kind === 'rule' && e.width >= 100)).toHaveLength(0)
    expect(byRole(layout, 'gridValue')).toHaveLength(0)
  })

  it('suma su alto al bloque de datos: el logo queda más arriba que sin tira', () => {
    const without = layoutOf(periodCard('week', 4, FOUR))
    const withStrip = layoutOf(weekWithStrip(FOUR))
    expect(withStrip.dataTop).toBeLessThan(without.dataTop)
    expect(withStrip.dataBottom).toBe(without.dataBottom)
  })

  it('sin `days` o en el mes no hay tira y la pieza queda como antes', () => {
    const plain = layoutOf(periodCard('week', 4, FOUR))
    expect(byRole(plain, 'weekDay')).toHaveLength(0)
    const month = layoutOf(periodCard('month', 4, FOUR, { ref: 202612, days: DAYS }))
    expect(byRole(month, 'weekDay')).toHaveLength(0)
    expect(month.dataTop).toBe(layoutOf(periodCard('month', 4, FOUR)).dataTop)
  })

  it('con FRONT LEVER y ESTOCADAS (el rótulo más largo) las celdas entran en la columna', () => {
    const lines = [
      lineOf('lunges', 40),
      lineOf('frontLever', 1),
      lineOf('rows', 20),
      lineOf('pushUps', 30),
    ]
    const layout = layoutOf(periodCard('week', 4, lines, { ref: 20261207, days: DAYS }))
    for (const label of byRole(layout, 'gridLabel')) {
      expect(leftOf(label)).toBeGreaterThanOrEqual(LEFT)
      expect(rightOf(label)).toBeLessThanOrEqual(RIGHT + 0.5)
    }
  })
})

describe('los tres relieves (D-02)', () => {
  const EXPECTED: Record<PieceRelief, { src: string; width: number }> = {
    anillas: { src: '/bars-open.webp', width: 1836 },
    barra: { src: '/bar-train2.webp', width: 1620 },
    templo: { src: '/temple3.webp', width: 1300 },
  }

  it('hay tres relieves y se abre en «Las anillas»', () => {
    expect(PIECE_RELIEF_IDS).toEqual(['anillas', 'barra', 'templo'])
    expect(DEFAULT_PIECE_RELIEF).toBe('anillas')
    expect(PIECE_RELIEF_IDS.map((id) => PIECE_RELIEFS[id].label)).toEqual([
      'Las anillas',
      'La barra',
      'El templo',
    ])
  })

  for (const id of PIECE_RELIEF_IDS) {
    describe(id, () => {
      const layout = layoutOf(week(FOUR), INVITE, { photo: false, relief: id })
      const el = relief(layout)
      const r = PIECE_RELIEFS[id]

      it('imagen y ancho del sketch', () => {
        expect(el.src).toBe(EXPECTED[id].src)
        expect(el.width).toBe(EXPECTED[id].width)
      })

      it('x sale de la posición horizontal y la imagen arranca arriba', () => {
        expect(el.x).toBeCloseTo((1080 - r.width) * r.posX, 5)
        expect(el.y).toBe(0)
      })

      it('se funde desde el 60% (no desde el 66% del año)', () => {
        expect(el.fadeFrom).toBe(0.6)
        expect(el.fadeFrom).not.toBe(YEAR_LAYOUT.relief.fadeFrom)
      })

      it('llega 114 px por debajo del bloque y no pasa del alto de la imagen', () => {
        expect(el.clipHeight).toBeCloseTo(
          Math.min(layout.dataTop + 114, r.width * RELIEF_IMAGE_ASPECT),
          5,
        )
        const bare = relief(layoutOf(week([]), INVITE, { photo: false, relief: id }))
        expect(bare.clipHeight).toBeCloseTo(
          Math.min(bare.clipHeight, r.width * RELIEF_IMAGE_ASPECT),
          5,
        )
        expect(bare.clipHeight).toBeLessThanOrEqual(r.width * RELIEF_IMAGE_ASPECT + 1e-9)
      })

      it('el encuadre vertical depende de la posición', () => {
        const expected = (el.clipHeight - r.width * RELIEF_IMAGE_ASPECT) * r.posY
        expect(el.imageOffsetY).toBeCloseTo(expected, 5)
        // Con la franja más baja (fase 232) el templo, que es la imagen más corta, entra entero:
        // no sobra imagen para encuadrar.
        if (id === 'templo') expect(el.clipHeight).toBeCloseTo(r.width * RELIEF_IMAGE_ASPECT, 5)
        if (id === 'barra') expect(el.imageOffsetY).toBeLessThan(0)
        else expect(el.imageOffsetY).toBe(0)
      })
    })
  }

  it('las anillas usan los datos del año tal cual', () => {
    const r = PIECE_RELIEFS.anillas
    expect(r.src).toBe(YEAR_LAYOUT.relief.src)
    expect(r.width).toBe(YEAR_LAYOUT.relief.width)
    expect(r.filter).toBe(YEAR_LAYOUT.relief.filter)
    expect(r.posX).toBe(0.04)
    expect(relief(layoutOf(week(FOUR))).x).toBeCloseTo(YEAR_LAYOUT.relief.x, 5)
  })

  it('cada relieve tiene su filtro; el templo (una foto con cielo) va en gris completo', () => {
    expect(PIECE_RELIEFS.barra.filter).not.toBe(PIECE_RELIEFS.anillas.filter)
    expect(PIECE_RELIEFS.templo.filter).not.toBe(PIECE_RELIEFS.barra.filter)
    expect(PIECE_RELIEFS.templo.filter).toContain('grayscale(1)')
  })

  it('cambiar de relieve no mueve ningún otro elemento', () => {
    const base = layoutOf(week(FOUR), INVITE, { photo: false, relief: 'anillas' })
    for (const id of ['barra', 'templo'] as const) {
      const other = layoutOf(week(FOUR), INVITE, { photo: false, relief: id })
      expect(other.elements.filter((e) => e.kind !== 'relief')).toEqual(
        base.elements.filter((e) => e.kind !== 'relief'),
      )
      expect(other.dataTop).toBe(base.dataTop)
      expect(other.band).toEqual(base.band)
    }
  })
})

describe('franja del código (D-21, D-22)', () => {
  it('en semana y mes es la misma franja del año, con el beneficio a la derecha', () => {
    const layout = layoutOf(week(FOUR))
    const expected = (layoutCodeBand(INVITE, measure, { top: BAND_TOP })?.elements ?? []).map(
      (e) => (e.kind === 'text' ? { ...e, shadow: false } : e),
    )
    expect(layout.elements.slice(layout.elements.length - expected.length)).toEqual(expected)
    expect(layout.band).toEqual({ top: BAND_TOP, bottom: expect.any(Number) as number })
    expect(layout.band?.top).toBe(PIECE_CARD.plain.bandTop)
    expect(byRole(layout, 'bandRight').map((t) => t.text)).toEqual([
      '3 SESIONES GRATIS',
      'DE PRUEBA',
    ])
  })

  it('«USÁ EL CÓDIGO», el código y el pie con la cuenta', () => {
    const layout = layoutOf(week(FOUR))
    expect(one(layout, 'bandLabel').text).toBe('USÁ EL CÓDIGO')
    expect(one(layout, 'bandMain').text).toBe('AB-7K2Q')
    expect(one(layout, 'bandFoot').text).toBe('En la app, o envialo a @eltemplomdp')
  })

  it('un código largo se achica, no pisa el beneficio y queda en la columna', () => {
    const long = layoutOf(week(FOUR), { ...INVITE, code: 'ALEJANDRA-7K2Q' })
    const main = one(long, 'bandMain')
    const normal = one(layoutOf(week(FOUR)), 'bandMain')
    expect(main.size).toBeLessThan(normal.size)
    expect(rightOf(main)).toBeLessThanOrEqual(RIGHT + 0.5)
    const benefitLeft = Math.min(...byRole(long, 'bandRight').map(leftOf))
    expect(rightOf(main)).toBeLessThanOrEqual(benefitLeft + 0.5)
  })

  it('un código de 24 caracteres baja hasta el mínimo de la franja y no se sale de la columna', () => {
    // Con la medida falsa (mayúsculas anchas) ni el mínimo entra junto al beneficio: es un límite de
    // la franja del año, que este plan no toca. Lo que se exige acá es que quede dentro de la columna.
    const long = layoutOf(week(FOUR), { ...INVITE, code: 'ABCD-EFGH-IJKL-MNOP-QRST' })
    const main = one(long, 'bandMain')
    expect(main.text).toHaveLength(24)
    expect(main.size).toBeCloseTo(YEAR_LAYOUT.band.mainMinSize, 5)
    expect(rightOf(main)).toBeLessThanOrEqual(RIGHT + 0.5)
    const compact = layoutOf(week(FOUR), {
      ...INVITE,
      code: 'ABCD-EFGH-IJKL-MNOP-QRST',
      compact: true,
    })
    expect(one(compact, 'bandMain').size).toBeGreaterThan(main.size)
  })

  it('sin código y con cuenta: «ESCRIBÍ A», la cuenta y «1 SESIÓN GRATIS»', () => {
    const layout = layoutOf(week(FOUR), NO_CODE)
    expect(one(layout, 'bandLabel').text).toBe('ESCRIBÍ A')
    expect(one(layout, 'bandMain').text).toBe('@eltemplomdp')
    expect(byRole(layout, 'bandRight').map((t) => t.text)).toEqual(['1 SESIÓN GRATIS', 'DE PRUEBA'])
  })

  it('sin código ni cuenta no se dibuja nada abajo y el bloque no cambia de lugar', () => {
    const layout = layoutOf(week(FOUR), NOTHING)
    const withBand = layoutOf(week(FOUR))
    expect(layout.band).toBeNull()
    expect(layout.elements.some(isBand)).toBe(false)
    expect(layout.dataTop).toBe(withBand.dataTop)
    expect(layout.dataBottom).toBe(withBand.dataBottom)
    expect(dataElements(layout)).toEqual(dataElements(withBand))
  })

  it('el bloque termina antes de la franja y el pie de la franja antes del margen de abajo (D-06)', () => {
    const cards: PieceCard[] = [
      week(FOUR),
      week([]),
      plainCard('TE INVITO', { value: '3', unit: 'sesiones gratis\nde prueba' }),
    ]
    for (const card of cards) {
      for (const invite of [INVITE, NO_CODE]) {
        const layout = layoutOf(card, invite)
        expect(layout.dataBottom).toBeLessThan(layout.band?.top ?? 0)
        expect(layout.band?.bottom ?? 0).toBeLessThanOrEqual(
          YEAR_LAYOUT.canvas.height - PIECE_CARD.photo.codeBottomGap,
        )
      }
    }
  })

  it('los textos de la franja no llevan sombra', () => {
    const layout = layoutOf(week(FOUR))
    expect(
      texts(layout)
        .filter((t) => t.role.startsWith('band'))
        .every((t) => t.shadow === false),
    ).toBe(true)
  })
})

describe('invitación (D-19, D-20)', () => {
  const card = plainCard('Te invito a El Templo', {
    value: '3',
    unit: 'sesiones gratis\nde prueba',
  })
  const invite: PieceInvite = { ...INVITE, compact: true }
  const layout = layoutOf(card, invite)

  it('sobretítulo de 31,5 px en terracota, número de 336 px en tinta y unidad de 39 px', () => {
    const kicker = one(layout, 'kicker')
    expect(kicker.text).toBe('TE INVITO A EL TEMPLO')
    expect(kicker.size).toBe(31.5)
    expect(kicker.color).toBe(YEAR_PALETTE.accent)
    const number = one(layout, 'hero')
    expect(number.text).toBe('3')
    expect(number.size).toBe(336)
    expect(number.color).toBe(YEAR_PALETTE.ink)
    const units = byRole(layout, 'unit')
    expect(units.map((u) => u.text)).toEqual(['SESIONES GRATIS', 'DE PRUEBA'])
    for (const unit of units) {
      expect(unit.size).toBe(39)
      expect(unit.color).toBe(YEAR_PALETTE.accent)
    }
  })

  it('lleva el logo arriba, de tinta, y ninguna fila de ejercicios ni título de período', () => {
    expect(layout.elements.find((e) => e.kind === 'logo')).toMatchObject({
      x: LEFT,
      y: layout.dataTop,
      color: YEAR_PALETTE.ink,
    })
    expect(byRole(layout, 'title')).toHaveLength(0)
    expect(texts(layout).some((t) => GRID_ROLES.includes(t.role))).toBe(false)
    expect(layout.elements.some((e) => e.kind === 'rule' && e.x === LEFT)).toBe(false)
  })

  it('los renglones van de arriba abajo: logo, sobretítulo, número y unidad', () => {
    const ys = [
      one(layout, 'kicker').y,
      one(layout, 'hero').y,
      ...byRole(layout, 'unit').map((u) => u.y),
    ]
    expect([...ys].sort((a, b) => a - b)).toEqual(ys)
    expect(one(layout, 'kicker').y).toBeGreaterThan(layout.dataTop + YEAR_LAYOUT.logo.height)
  })

  it('el bloque termina 98 px sobre la franja', () => {
    expect(layout.dataBottom).toBeCloseTo(BAND_TOP - 98, 1)
    expect(layout.dataTop).toBeGreaterThan(812)
    expect(layout.dataTop).toBeLessThan(815)
  })

  it('la franja no repite el beneficio: no hay texto «bandRight»', () => {
    expect(byRole(layout, 'bandRight')).toHaveLength(0)
    expect(one(layout, 'bandMain').text).toBe('AB-7K2Q')
    expect(layout.band?.top).toBe(BAND_TOP)
  })

  it('con el código el relieve llega 114 px por debajo del bloque', () => {
    expect(relief(layout).clipHeight).toBeCloseTo(layout.dataTop + 114, 5)
  })

  it('sin código: «1» y «SESIÓN GRATIS» / «DE PRUEBA», franja «ESCRIBÍ A»', () => {
    const none = layoutOf(
      plainCard('Te invito a El Templo', { value: '1', unit: 'sesión gratis\nde prueba' }),
      { ...NO_CODE, compact: true },
    )
    expect(one(none, 'hero').text).toBe('1')
    expect(byRole(none, 'unit').map((u) => u.text)).toEqual(['SESIÓN GRATIS', 'DE PRUEBA'])
    expect(one(none, 'bandLabel').text).toBe('ESCRIBÍ A')
    expect(byRole(none, 'bandRight')).toHaveLength(0)
  })

  it('una unidad de tres renglones también entra', () => {
    const three = layoutOf(plainCard('Hola', { value: '3', unit: 'uno\ndos\ntres' }), invite)
    expect(byRole(three, 'unit')).toHaveLength(3)
    expect(three.dataBottom).toBeCloseTo(BAND_TOP - 98, 1)
  })

  it('una unidad larga se achica para entrar en la columna', () => {
    const long = layoutOf(
      plainCard('Hola', { value: '3', unit: 'sesiones gratis de prueba para vos y tus amigos' }),
      invite,
    )
    const unit = one(long, 'unit')
    expect(unit.size).toBeLessThan(39)
    expect(rightOf(unit)).toBeLessThanOrEqual(RIGHT + 0.5)
  })
})

describe('zonas de Instagram', () => {
  const cards: Array<[string, PieceCard, PieceInvite]> = [
    ['semana con cuatro ejercicios', week(FOUR), INVITE],
    ['semana sin ejercicios', week([]), INVITE],
    ['mes con una sesión', periodCard('month', 1, [lineOf('plank', 1)]), NO_CODE],
    [
      'mes con números largos',
      periodCard('month', 100, [
        lineOf('pullUps', 1000),
        lineOf('vertical', 120),
        lineOf('plank', 120),
        lineOf('squats', 1000),
      ]),
      INVITE,
    ],
    [
      'invitación',
      plainCard('TE INVITO A EL TEMPLO', { value: '3', unit: 'sesiones gratis\nde prueba' }),
      { ...INVITE, compact: true },
    ],
    [
      'invitación sin código',
      plainCard('TE INVITO A EL TEMPLO', { value: '1', unit: 'sesión gratis\nde prueba' }),
      { ...NO_CODE, compact: true },
    ],
    ['semana sin código ni cuenta', week(FOUR), NOTHING],
  ]

  it.each(cards)(
    '%s: nada por arriba de los 250 px ni pasado de la columna',
    (_name, card, invite) => {
      for (const id of PIECE_RELIEF_IDS) {
        const layout = layoutOf(card, invite, { photo: false, relief: id })
        for (const e of layout.elements) {
          if (e.kind === 'text' && !e.role.startsWith('band')) {
            expect(topOf(e), `${e.role} ${e.text}`).toBeGreaterThanOrEqual(YEAR_LAYOUT.safeTop)
          }
          if (e.kind === 'logo') expect(e.y).toBeGreaterThanOrEqual(YEAR_LAYOUT.safeTop)
          if (e.kind === 'text')
            expect(rightOf(e), `${e.role} ${e.text}`).toBeLessThanOrEqual(RIGHT + 0.5)
        }
      }
    },
  )
})

describe('fuentes', () => {
  it('sin repetidos, con los pesos de Montserrat y el pie en Geologica', () => {
    const specs = pieceCardFontSpecs()
    expect(new Set(specs).size).toBe(specs.length)
    expect(specs.some((s) => s.startsWith('900 ') && s.includes('Montserrat'))).toBe(true)
    expect(specs.some((s) => s.startsWith('800 ') && s.includes('Montserrat'))).toBe(true)
    expect(specs.some((s) => s.includes('Geologica'))).toBe(true)
  })

  it('incluye las del título, las celdas y la franja', () => {
    const specs = pieceCardFontSpecs()
    expect(specs).toContain(`800 ${PIECE_CARD.block.title.size}px 'Montserrat', sans-serif`)
    expect(specs).toContain(
      `900 ${PIECE_CARD.block.cell.value.startSize}px 'Montserrat', sans-serif`,
    )
    expect(specs).toContain(`900 ${YEAR_LAYOUT.band.mainSize}px 'Montserrat', sans-serif`)
  })
})

describe('el archivo del layout', () => {
  const source = readFileSync(join(__dirname, '..', 'piece-card-layout.ts'), 'utf-8')

  it('es puro: no menciona el DOM, el lienzo ni la consola, ni en los comentarios', () => {
    for (const word of ['document', 'window', 'getContext', 'console']) {
      expect(source, word).not.toMatch(new RegExp(`\\b${word}\\b`))
    }
  })

  it('no copia los colores ni la posición de la franja del año', () => {
    for (const literal of ['#f2ede5', '#3d3732', '#96593a', '#c9a57c', '#2e2a26', '1347']) {
      expect(source, literal).not.toContain(literal)
    }
  })

  it('no dice «clase» y no usa azul', () => {
    expect(source).not.toMatch(/clase/i)
    expect(source).not.toMatch(/\bblue\b|azul/i)
  })

  it('usa la franja y la paleta del año, sin reescribirlas', () => {
    expect(source).toMatch(/from '\.\/year-layout'/)
    expect(source).toMatch(/layoutCodeBand\(invite, measure\)/)
    expect(source).not.toMatch(/function (layoutCodeBand|makeText|fitSize|baselineIn|wrapText)\b/)
  })
})
