import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PIECE_CARD, layoutPieceCard, pieceCardFontSpecs } from '../piece-card-layout'
import type {
  PieceCardLayout,
  PieceElement,
  PieceGradientElement,
  PieceLogoElement,
  PiecePhotoElement,
  PieceSurface,
  PieceTextElement,
} from '../piece-card-layout'
import { periodCard, plainCard } from '../piece-copy'
import type { PieceCard } from '../piece-copy'
import type { PieceInvite } from '../types'
import { YEAR_LAYOUT, YEAR_PALETTE, baselineIn, layoutCodeBand } from '../year-layout'
import type { YearRuleElement } from '../year-layout'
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

const PHOTO: PieceSurface = { photo: true }
const SOLID: PieceSurface = { photo: false, relief: 'anillas' }
const { x: LEFT, width: WIDTH } = YEAR_LAYOUT.content
const RIGHT = LEFT + WIDTH
const CANVAS_HEIGHT = YEAR_LAYOUT.canvas.height
const GAP = PIECE_CARD.photo.codeBottomGap
const BAND_BOTTOM = CANVAS_HEIGHT - GAP

function photoOf(
  card: PieceCard,
  invite: PieceInvite = INVITE,
  overrides?: { codeBottomGap?: number },
): PieceCardLayout {
  return layoutPieceCard(card, invite, PHOTO, measure, overrides)
}

const week = (lines: ExerciseLine[], sessions = 4): PieceCard => periodCard('week', sessions, lines)
const inviteCard = (value = '3', unit = 'sesiones gratis\nde prueba'): PieceCard =>
  plainCard('TE INVITO A EL TEMPLO', { value, unit })
const COMPACT: PieceInvite = { ...INVITE, compact: true }

const gradients = (layout: PieceCardLayout): PieceGradientElement[] =>
  layout.elements.filter((e): e is PieceGradientElement => e.kind === 'gradient')

/** Posición `y` de una parada, ya en píxeles del lienzo. */
const stopY = (g: PieceGradientElement, index: number): number =>
  g.y + (g.stops[index]?.offset ?? Number.NaN) * g.height

/** Alfa de un color del degradé. */
function alphaOf(color: string): number {
  const match = /^rgba\((\d+), (\d+), (\d+), ([\d.]+)\)$/.exec(color)
  if (match === null) throw new Error(`color inesperado: ${color}`)
  return Number(match[4])
}

/** Alfa del degradé en la posición `y` (interpolación lineal entre paradas). */
function alphaAt(g: PieceGradientElement, y: number): number {
  const points = g.stops.map((s, i) => ({ y: stopY(g, i), a: alphaOf(s.color) }))
  const first = points[0]
  const last = points[points.length - 1]
  if (first === undefined || last === undefined) throw new Error('degradé sin paradas')
  if (y <= first.y) return first.a
  if (y >= last.y) return last.a
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1] as { y: number; a: number }
    const b = points[i] as { y: number; a: number }
    if (y <= b.y) return a.a + ((b.a - a.a) * (y - a.y)) / (b.y - a.y)
  }
  return last.a
}

const rgbOf = (color: string): string => /^rgba\((\d+, \d+, \d+),/.exec(color)?.[1] ?? color

function veilAndFade(layout: PieceCardLayout): {
  veil: PieceGradientElement
  fade: PieceGradientElement
} {
  const [veil, fade] = gradients(layout)
  if (veil === undefined || fade === undefined) throw new Error('faltan el velo o el fundido')
  return { veil, fade }
}

/** El oscurecido del título: el último degradé, y siempre cae encima del velo y del fundido. */
function scrimOf(layout: PieceCardLayout): PieceGradientElement {
  const all = gradients(layout)
  const scrim = all[all.length - 1]
  if (scrim === undefined || all.length < 2) throw new Error('falta el oscurecido del título')
  return scrim
}

const isBandElement = (e: PieceElement): boolean => e.kind === 'text' && e.role.startsWith('band')

/** Los elementos del bloque de datos: todo menos la foto, los degradés y la franja. */
const blockOf = (layout: PieceCardLayout): PieceElement[] => {
  const bandRuleY = layout.band?.top
  return layout.elements.filter(
    (e) =>
      e.kind !== 'photo' &&
      e.kind !== 'gradient' &&
      !isBandElement(e) &&
      !(e.kind === 'rule' && e.y === bandRuleY),
  )
}

describe('semana con cuatro ejercicios, con foto (D-05 a D-09)', () => {
  const layout = photoOf(week(FOUR))
  const band = layout.band as { top: number; bottom: number }

  it('el orden de dibujo: foto, velo, fundido, oscurecido del título, logo, textos, línea fina y, al final, la franja', () => {
    const kinds = layout.elements.map((e) => e.kind)
    expect(kinds.slice(0, 4)).toEqual(['photo', 'gradient', 'gradient', 'gradient'])
    expect(kinds[4]).toBe('logo')
    expect(kinds).not.toContain('relief')
    expect(kinds).not.toContain('band')
    // La franja es lo último: su línea fina y sus textos, sin nada de los datos después.
    const bandRuleIndex = layout.elements.findIndex((e) => e.kind === 'rule' && e.y === band.top)
    expect(bandRuleIndex).toBeGreaterThan(4)
    expect(
      layout.elements.slice(bandRuleIndex + 1).every((e) => e.kind === 'text' && isBandElement(e)),
    ).toBe(true)
  })

  it('la foto cubre todo el lienzo y no lleva tinte ni filtro (D-05)', () => {
    const photo = layout.elements[0] as PiecePhotoElement
    expect(photo).toEqual({ kind: 'photo', x: 0, y: 0, width: 1080, height: 1920 })
  })

  it('el fondo es el oscuro del año (lo que se ve si la foto no cubre)', () => {
    expect(layout.background).toBe(YEAR_PALETTE.dark)
  })

  it('la franja termina exactamente a 170 px del borde de abajo (D-08)', () => {
    expect(GAP).toBe(170)
    expect(band.bottom).toBeCloseTo(1750, 2)
    expect(band.bottom).toBeCloseTo(BAND_BOTTOM, 2)
  })

  it('la franja es la del año con superficie «fade», con la línea fina primero y sin sombra (D-07)', () => {
    const expected = (
      layoutCodeBand(INVITE, measure, { surface: 'fade', bottom: BAND_BOTTOM })?.elements ?? []
    ).map((e) => (e.kind === 'text' ? { ...e, shadow: false } : e))
    expect(layout.elements.slice(layout.elements.length - expected.length)).toEqual(expected)
    const first = expected[0] as YearRuleElement
    expect(first.kind).toBe('rule')
    expect(first.color).toBe(YEAR_PALETTE.photoRule)
    expect(first.y).toBe(band.top)
  })

  it('el borde de abajo de los datos queda 36 px sobre la franja', () => {
    expect(layout.dataBottom).toBeCloseTo(band.top - 36, 0)
  })

  it('el fundido arranca 200 px sobre la franja, llega al borde de abajo y termina en el oscuro al .82 (D-07)', () => {
    const { fade } = veilAndFade(layout)
    expect(fade.x).toBe(0)
    expect(fade.width).toBe(1080)
    expect(fade.y).toBeCloseTo(band.top - 200, 1)
    expect(fade.y + fade.height).toBeCloseTo(CANVAS_HEIGHT, 1)
    const offsets = fade.stops.map((s) => s.offset)
    for (let i = 1; i < offsets.length; i += 1) {
      expect(offsets[i] as number).toBeGreaterThan(offsets[i - 1] as number)
    }
    expect(offsets[0]).toBe(0)
    expect(alphaOf((fade.stops[0] as { color: string }).color)).toBe(0)
    expect((fade.stops[fade.stops.length - 1] as { color: string }).color).toBe(
      'rgba(46, 42, 38, 0.82)',
    )
  })

  it('las paradas del fundido: 0, 190, 322 y 425 px desde su inicio, en 0, .451, .7626 y .82', () => {
    const { fade } = veilAndFade(layout)
    const at = [0, 1, 2, 3].map((i) => stopY(fade, i) - fade.y)
    expect(at[0]).toBeCloseTo(0, 1)
    expect(at[1]).toBeCloseTo(190, 1)
    expect(at[2]).toBeCloseTo(322, 1)
    expect(at[3]).toBeCloseTo(425, 1)
    expect(alphaOf((fade.stops[1] as { color: string }).color)).toBeCloseTo(0.451, 5)
    expect(alphaOf((fade.stops[2] as { color: string }).color)).toBeCloseTo(0.7626, 5)
    expect(alphaOf((fade.stops[3] as { color: string }).color)).toBeCloseTo(0.82, 5)
    for (const stop of fade.stops) expect(rgbOf(stop.color)).toBe('46, 42, 38')
  })

  it('a la altura de la franja el fundido ya está en .46 o más, y abajo del todo en .82', () => {
    const { fade } = veilAndFade(layout)
    expect(alphaAt(fade, band.top)).toBeGreaterThanOrEqual(0.46)
    expect(alphaAt(fade, CANVAS_HEIGHT)).toBeCloseTo(0.82, 5)
  })

  it('el velo: alfa 0 arriba, .50 abajo, con el color base del velo', () => {
    const { veil } = veilAndFade(layout)
    expect(veil.x).toBe(0)
    expect(veil.width).toBe(1080)
    expect(alphaOf((veil.stops[0] as { color: string }).color)).toBe(0)
    expect(alphaOf((veil.stops[veil.stops.length - 1] as { color: string }).color)).toBeCloseTo(
      0.5,
      5,
    )
    for (const stop of veil.stops) expect(rgbOf(stop.color)).toBe('24, 16, 10')
  })

  it('el velo empieza 500 px sobre los datos, llega a .50 a 250 px y sigue en .50 hasta el fundido', () => {
    const { veil, fade } = veilAndFade(layout)
    expect(stopY(veil, 0)).toBeCloseTo(layout.dataBottom - 500, 1)
    expect(veil.y).toBeCloseTo(layout.dataBottom - 500, 1)
    // Todo el bloque, aun con cuatro ejercicios, tiene algo de velo.
    expect(veil.y).toBeLessThan(layout.dataTop)
    expect(alphaAt(veil, layout.dataBottom - 500)).toBe(0)
    expect(alphaAt(veil, layout.dataBottom - 250)).toBeCloseTo(0.5, 5)
    expect(alphaAt(veil, fade.y)).toBeCloseTo(0.5, 5)
    expect(alphaAt(veil, fade.y - 1)).toBeCloseTo(0.5, 5)
    // Y no vuelve a clarear por debajo: la foto sigue velada bajo el fundido.
    expect(veil.y + veil.height).toBeCloseTo(CANVAS_HEIGHT, 1)
    expect(alphaAt(veil, CANVAS_HEIGHT)).toBeCloseTo(0.5, 5)
  })

  it('el logo es de 264 x 60, crema, con sombra, en la fila de arriba del bloque (D-09)', () => {
    const logo = layout.elements.find((e): e is PieceLogoElement => e.kind === 'logo')
    expect(logo).toMatchObject({
      x: LEFT,
      y: layout.dataTop,
      width: 264,
      height: 60,
      color: YEAR_PALETTE.photoCream,
      shadow: true,
    })
    // Pegado a los datos: justo sobre el dato grande, no arriba de la pieza.
    expect(layout.dataTop).toBeGreaterThan(YEAR_LAYOUT.safeTop + 400)
  })

  it('el título va a 33 px del logo, en durazno', () => {
    const title = one(layout, 'title')
    expect(title.text).toBe('MI SEMANA')
    expect(title.color).toBe(YEAR_PALETTE.peach)
    expect(title.x).toBe(LEFT + 264 + 33)
  })

  it('el número de 180 px en crema y «SESIONES» en durazno a 30 px', () => {
    const hero = one(layout, 'hero')
    expect(hero.size).toBe(180)
    expect(hero.color).toBe(YEAR_PALETTE.photoCream)
    const unit = one(layout, 'unit')
    expect(unit.color).toBe(YEAR_PALETTE.peach)
    expect(unit.size).toBe(36)
    expect(unit.x).toBeCloseTo(hero.x + hero.width + 30, 2)
  })

  it('la línea fina es de 4,5 px, de la columna y en el blanco translúcido de la foto', () => {
    const rule = layout.elements.find(
      (e): e is YearRuleElement => e.kind === 'rule' && e.y !== band.top,
    ) as YearRuleElement
    expect(rule).toMatchObject({
      x: LEFT,
      width: WIDTH,
      height: YEAR_LAYOUT.facts.ruleHeight,
      color: YEAR_PALETTE.photoRule,
    })
  })

  it('valores en crema; prefijos, rótulos y «+ DE» en durazno', () => {
    expect(cellsOf(layout)).toHaveLength(4)
    for (const cell of cellsOf(layout)) {
      expect(cell.value.color).toBe(YEAR_PALETTE.photoCream)
      expect(cell.prefix?.color).toBe(YEAR_PALETTE.peach)
      expect(cell.label?.color).toBe(YEAR_PALETTE.peach)
    }
    for (const small of byRole(layout, 'gridSmall')) {
      expect(small.color).toBe(YEAR_PALETTE.photoCream)
    }
  })

  it('ningún texto del bloque usa los colores de la superficie sin foto', () => {
    const forbidden: string[] = [YEAR_PALETTE.ink, YEAR_PALETTE.accent, YEAR_PALETTE.tan]
    expect(blockOf(layout).length).toBeGreaterThan(10)
    for (const e of blockOf(layout)) {
      if (e.kind === 'text' || e.kind === 'logo' || e.kind === 'rule') {
        expect(forbidden, `${e.kind}`).not.toContain(e.color)
      }
    }
  })

  it('los cuatro ejercicios llevan «+ DE», también vertical y plancha (D-12)', () => {
    const cells = cellsOf(layout)
    expect(cells).toHaveLength(4)
    expect(cells.map((c) => c.prefix?.text)).toEqual(['+ DE', '+ DE', '+ DE', '+ DE'])
  })

  it('todos los textos y el logo del bloque llevan sombra, y los de la franja no (T-225.1-41)', () => {
    const block = blockOf(layout)
    expect(block.length).toBeGreaterThan(10)
    for (const e of block) {
      if (e.kind === 'text' || e.kind === 'logo') expect(e.shadow, `${e.kind}`).toBe(true)
    }
    const bandTexts = texts(layout).filter((t) => t.role.startsWith('band'))
    expect(bandTexts.length).toBeGreaterThan(2)
    expect(bandTexts.every((t) => t.shadow === false)).toBe(true)
  })

  it('el bloque con foto es 61,8 px más bajo que sin foto: logo, aire, número y línea con las medidas de la foto', () => {
    const solid = layoutPieceCard(week(FOUR), INVITE, SOLID, measure)
    const photoHeight = layout.dataBottom - layout.dataTop
    const solidHeight = solid.dataBottom - solid.dataTop
    // logo 75 a 60, aire 42 a 36, número 216 a 180 (alto 172,8 a 144), línea 36 a 30 y aire 30 a 24.
    expect(solidHeight - photoHeight).toBeCloseTo(15 + 6 + 28.8 + 6 + 6, 2)
  })
})

describe('degradé más bajo y más suave (D-07, fase 232)', () => {
  const layout = photoOf(week(FOUR))

  it('las medidas aprobadas: velo, fundido y sombra del título', () => {
    expect(PIECE_CARD.photo.veil).toMatchObject({ startAbove: 500, fullAbove: 250, alpha: 0.5 })
    expect(PIECE_CARD.photo.fade).toMatchObject({ reach: 200, opacity: 0.82 })
    expect(PIECE_CARD.photo.titleScrim).toMatchObject({
      alpha: 0.42,
      fadeAbove: 120,
      fadeBelow: 200,
      holdAbove: 12,
      holdBelow: 12,
    })
  })

  it('el fundido nunca es opaco: su techo es .82', () => {
    const { fade } = veilAndFade(layout)
    expect(Math.max(...fade.stops.map((s) => alphaOf(s.color)))).toBeCloseTo(0.82, 5)
  })

  it('el degradé no mueve ningún texto: las posiciones dependen solo de la franja', () => {
    // Las mismas distancias a la línea fina con cualquier `codeBottomGap`.
    const offsets = (l: PieceCardLayout): number[] =>
      texts(l).map((t) => Math.round((t.y - (l.band?.top ?? 0)) * 1000) / 1000)
    expect(offsets(photoOf(week(FOUR), INVITE, { codeBottomGap: 255 }))).toEqual(offsets(layout))
    expect(layout.dataBottom).toBeCloseTo((layout.band?.top ?? 0) - PIECE_CARD.photo.dataGap, 6)
  })
})

describe('cantidad de ejercicios con foto (D-13)', () => {
  const four = photoOf(week(FOUR))

  it('sin ejercicios no hay línea ni celdas, el borde de abajo no cambia y la foto gana lugar', () => {
    const none = photoOf(week([]))
    expect(none.elements.some((e) => e.kind === 'rule' && e.y !== none.band?.top)).toBe(false)
    expect(texts(none).some((t) => GRID_ROLES.includes(t.role))).toBe(false)
    expect(none.dataBottom).toBe(four.dataBottom)
    expect(none.dataTop).toBeGreaterThan(four.dataTop)
    expect(one(none, 'hero').text).toBe('4')
  })

  it.each([1, 2, 3, 4])('con %i ejercicios hay exactamente esos valores y esos «+ DE»', (count) => {
    const layout = photoOf(week(FOUR.slice(0, count)))
    expect(byRole(layout, 'gridValue')).toHaveLength(count)
    expect(byRole(layout, 'gridPrefix')).toHaveLength(count)
    expect(byRole(layout, 'gridPrefix').every((t) => t.text === '+ DE')).toBe(true)
    expect(byRole(layout, 'gridLabel')).toHaveLength(count)
    expect(layout.dataBottom).toBe(four.dataBottom)
  })

  it('con solo vertical y plancha también llevan «+ DE»', () => {
    const layout = photoOf(week([lineOf('vertical', 2), lineOf('plank', 3)]))
    expect(byRole(layout, 'gridPrefix').map((t) => t.text)).toEqual(['+ DE', '+ DE'])
  })

  it('cuatro cifras («1000», «120 MIN», «120 MIN», «1000») entran en la columna y no se enciman', () => {
    const layout = photoOf(
      periodCard('month', 100, [
        lineOf('pullUps', 1000),
        lineOf('vertical', 120),
        lineOf('plank', 120),
        lineOf('squats', 1000),
      ]),
    )
    const cells = cellsOf(layout)
    expect(cells).toHaveLength(4)
    expect(cells[0]?.x).toBe(LEFT)
    expect(Math.max(...cells.map((c) => c.right))).toBeLessThanOrEqual(RIGHT + 0.5)
    for (const gap of gapsOf(cells)) expect(gap).toBeGreaterThanOrEqual(30 - 0.01)
  })
})

describe('el código a 170 px del borde de abajo es UN valor (D-08, T-225.1-40)', () => {
  const base = photoOf(week(FOUR))
  const moved = photoOf(week(FOUR), INVITE, { codeBottomGap: 320 })

  it('con 320 en vez de 170 sube todo exactamente 150 px: franja, línea, fundido, velo y datos', () => {
    expect(moved.band?.top).toBeCloseTo((base.band?.top ?? 0) - 150, 2)
    expect(moved.band?.bottom).toBeCloseTo(1600, 2)
    expect(moved.dataTop).toBeCloseTo(base.dataTop - 150, 2)
    expect(moved.dataBottom).toBeCloseTo(base.dataBottom - 150, 2)
    const a = veilAndFade(base)
    const b = veilAndFade(moved)
    for (const [from, to] of [
      [a.veil, b.veil],
      [a.fade, b.fade],
      [scrimOf(base), scrimOf(moved)],
    ] as const) {
      expect(to.y).toBeCloseTo(from.y - 150, 2)
      expect(to.stops).toHaveLength(from.stops.length)
      from.stops.forEach((stop, index) => {
        // Si la última parada es el borde de abajo del lienzo (velo y fundido), ahí no se mueve nada.
        const reachesCanvasBottom = Math.abs(from.y + from.height - CANVAS_HEIGHT) < 0.01
        if (stop.offset === 1 && reachesCanvasBottom)
          return expect(stopY(to, index)).toBeCloseTo(CANVAS_HEIGHT, 2)
        expect(stopY(to, index)).toBeCloseTo(stopY(from, index) - 150, 2)
        expect(to.stops[index]?.color).toBe(stop.color)
      })
    }
  })

  it('cada elemento del bloque y de la franja sube 150 px y la foto no se mueve', () => {
    expect(moved.elements).toHaveLength(base.elements.length)
    expect(moved.elements[0]).toEqual(base.elements[0])
    base.elements.forEach((element, index) => {
      const other = moved.elements[index] as PieceElement
      expect(other.kind).toBe(element.kind)
      if (element.kind === 'photo' || element.kind === 'gradient') return
      if (other.kind === 'photo' || other.kind === 'gradient') return
      expect((other as { y: number }).y, `${element.kind} #${index}`).toBeCloseTo(
        (element as { y: number }).y - 150,
        2,
      )
      if (element.kind === 'text' && other.kind === 'text') {
        expect(other.x).toBe(element.x)
        expect(other.size).toBe(element.size)
      }
    })
  })

  it('sin el parámetro da lo mismo que pasar el valor por defecto', () => {
    expect(photoOf(week(FOUR), INVITE, { codeBottomGap: GAP })).toEqual(base)
    expect(photoOf(week(FOUR), INVITE, {})).toEqual(base)
  })

  it('la invitación también se mueve junto con su franja', () => {
    const card = inviteCard()
    const a = photoOf(card, COMPACT)
    const b = photoOf(card, COMPACT, { codeBottomGap: 300 })
    expect(b.dataTop).toBeCloseTo(a.dataTop - 130, 2)
    expect(b.band?.top).toBeCloseTo((a.band?.top ?? 0) - 130, 2)
  })
})

describe('invitación con foto (D-20)', () => {
  const card = inviteCard()
  const layout = photoOf(card, COMPACT)
  const logo = layout.elements.find(
    (e): e is PieceLogoElement => e.kind === 'logo',
  ) as PieceLogoElement

  it('lleva el logo de 264 x 60 en crema y con sombra, y ninguna fila de ejercicios', () => {
    expect(logo).toMatchObject({
      width: 264,
      height: 60,
      color: YEAR_PALETTE.photoCream,
      shadow: true,
      y: layout.dataTop,
    })
    expect(texts(layout).some((t) => GRID_ROLES.includes(t.role))).toBe(false)
    expect(byRole(layout, 'title')).toHaveLength(0)
  })

  it('el sobretítulo de 28,5 px en durazno va 30 px abajo del logo', () => {
    const kicker = one(layout, 'kicker')
    expect(kicker.size).toBe(28.5)
    expect(kicker.color).toBe(YEAR_PALETTE.peach)
    expect(kicker.shadow).toBe(true)
    const lineHeight = 28.5 * PIECE_CARD.plain.inviteLineHeight
    expect(kicker.y).toBeCloseTo(baselineIn(logo.y + 60 + 30, lineHeight, 28.5), 2)
  })

  it('el número de 174 px en crema va 27 px abajo del sobretítulo', () => {
    const kicker = one(layout, 'kicker')
    const hero = one(layout, 'hero')
    expect(hero.size).toBe(174)
    expect(hero.color).toBe(YEAR_PALETTE.photoCream)
    expect(hero.shadow).toBe(true)
    const kickerBottom = logo.y + 60 + 30 + 28.5 * PIECE_CARD.plain.inviteLineHeight
    expect(kicker.y).toBeLessThan(kickerBottom)
    expect(hero.y).toBeCloseTo(
      baselineIn(kickerBottom + 27, 174 * YEAR_LAYOUT.number.lineHeight, 174),
      2,
    )
  })

  it('la unidad va a la DERECHA del número, a 30 px, en durazno, de 34,5 px y en dos renglones', () => {
    const hero = one(layout, 'hero')
    const lines = byRole(layout, 'unit')
    expect(lines.map((t) => t.text)).toEqual(['SESIONES GRATIS', 'DE PRUEBA'])
    for (const line of lines) {
      expect(line.size).toBe(34.5)
      expect(line.color).toBe(YEAR_PALETTE.peach)
      expect(line.shadow).toBe(true)
      expect(line.x).toBeGreaterThan(hero.x + hero.width)
      expect(line.x).toBeCloseTo(hero.x + hero.width + 30, 2)
      expect(rightOf(line)).toBeLessThanOrEqual(RIGHT + 0.5)
    }
    // Interlineado 1,3 entre los dos renglones.
    expect((lines[1] as PieceTextElement).y - (lines[0] as PieceTextElement).y).toBeCloseTo(
      34.5 * 1.3,
      2,
    )
  })

  it('la unidad queda alineada abajo con el número (3 px de margen, como el sketch)', () => {
    const lines = byRole(layout, 'unit')
    const lineHeight = 34.5 * 1.3
    const kickerBottom = logo.y + 60 + 30 + 28.5 * PIECE_CARD.plain.inviteLineHeight
    const numberBottom = kickerBottom + 27 + 174 * YEAR_LAYOUT.number.lineHeight
    const last = lines[lines.length - 1] as PieceTextElement
    expect(last.y).toBeCloseTo(baselineIn(numberBottom - 3 - lineHeight, lineHeight, 34.5), 2)
  })

  it('el bloque mide logo + 30 + sobretítulo + 27 + número', () => {
    const expected = 60 + 30 + 28.5 * PIECE_CARD.plain.inviteLineHeight + 27 + 174 * 0.8
    expect(layout.dataBottom - layout.dataTop).toBeCloseTo(expected, 2)
    expect(layout.dataBottom).toBeCloseTo((layout.band?.top ?? 0) - 36, 0)
  })

  it('la franja no repite el beneficio: no hay texto «bandRight»', () => {
    expect(byRole(layout, 'bandRight')).toHaveLength(0)
    expect(one(layout, 'bandMain').text).toBe('AB-7K2Q')
  })

  it('sin código y con cuenta: «ESCRIBÍ A» sobre el fundido, con «1» y su unidad', () => {
    const none = photoOf(inviteCard('1', 'sesión gratis\nde prueba'), { ...NO_CODE, compact: true })
    expect(one(none, 'bandLabel').text).toBe('ESCRIBÍ A')
    expect(one(none, 'bandMain').text).toBe('@eltemplomdp')
    expect(gradients(none)).toHaveLength(3)
    expect(one(none, 'hero').text).toBe('1')
    expect(none.band?.bottom).toBeCloseTo(BAND_BOTTOM, 2)
  })
})

describe('franja y fundido según el código', () => {
  it('sin código ni cuenta: no hay franja, no hay fundido, el velo sigue y los datos no se mueven', () => {
    const withBand = photoOf(week(FOUR))
    const none = photoOf(week(FOUR), NOTHING)
    expect(none.band).toBeNull()
    // Solo el velo y el oscurecido del título: sin franja no hay fundido.
    expect(gradients(none)).toHaveLength(2)
    expect(none.elements.some((e) => isBandElement(e))).toBe(false)
    const veil = gradients(none)[0] as PieceGradientElement
    expect(alphaAt(veil, none.dataBottom - 250)).toBeCloseTo(0.5, 5)
    expect(none.dataBottom).toBeCloseTo(withBand.dataBottom, 0)
    expect(none.dataTop).toBeCloseTo(withBand.dataTop, 0)
  })

  it('sin código y con cuenta: «ESCRIBÍ A» sobre el fundido', () => {
    const layout = photoOf(week(FOUR), NO_CODE)
    expect(one(layout, 'bandLabel').text).toBe('ESCRIBÍ A')
    expect(gradients(layout)).toHaveLength(3)
    expect(layout.band?.bottom).toBeCloseTo(BAND_BOTTOM, 2)
  })

  it('un código largo se achica, no pisa el beneficio y queda en la columna', () => {
    const long = photoOf(week(FOUR), { ...INVITE, code: 'ALEJANDRA-7K2Q' })
    const main = one(long, 'bandMain')
    expect(main.size).toBeLessThan(one(photoOf(week(FOUR)), 'bandMain').size)
    expect(rightOf(main)).toBeLessThanOrEqual(RIGHT + 0.5)
    const benefitLeft = Math.min(...byRole(long, 'bandRight').map(leftOf))
    expect(rightOf(main)).toBeLessThanOrEqual(benefitLeft + 0.5)
  })
})

describe('zonas de Instagram con foto (D-09)', () => {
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
    ['invitación', inviteCard(), COMPACT],
    [
      'invitación sin código',
      inviteCard('1', 'sesión gratis\nde prueba'),
      { ...NO_CODE, compact: true },
    ],
    ['semana sin código ni cuenta', week(FOUR), NOTHING],
  ]

  it.each(cards)(
    '%s: nada arriba de los 250 px, ni pasado de la columna',
    (_name, card, invite) => {
      const layout = photoOf(card, invite)
      for (const e of layout.elements) {
        if (e.kind === 'text' && !e.role.startsWith('band')) {
          expect(topOf(e), `${e.role} ${e.text}`).toBeGreaterThanOrEqual(YEAR_LAYOUT.safeTop)
        }
        if (e.kind === 'logo') expect(e.y).toBeGreaterThanOrEqual(YEAR_LAYOUT.safeTop)
        if (e.kind === 'text')
          expect(rightOf(e), `${e.role} ${e.text}`).toBeLessThanOrEqual(RIGHT + 0.5)
      }
    },
  )

  it.each(cards)(
    '%s: los datos no pasan de la franja ni hay texto en los últimos 170 px',
    (_name, card, invite) => {
      const layout = photoOf(card, invite)
      const limit = layout.band?.top ?? layout.dataBottom + 36
      for (const e of blockOf(layout)) {
        if (e.kind === 'text') expect(e.y, `${e.role} ${e.text}`).toBeLessThanOrEqual(limit)
        if (e.kind === 'rule') expect(e.y + e.height).toBeLessThanOrEqual(limit)
      }
      for (const e of texts(layout)) expect(e.y, `${e.role}`).toBeLessThan(BAND_BOTTOM)
      if (layout.band !== null) expect(layout.band.bottom).toBeCloseTo(BAND_BOTTOM, 2)
    },
  )
})

describe('la superficie sin foto no cambia al sumar la foto (T-225.1-42)', () => {
  const semana = week(FOUR)
  const invitacion = inviteCard()

  it.each([
    ['semana', semana, INVITE],
    ['invitación', invitacion, COMPACT],
  ] as const)('%s: el quinto parámetro no la afecta', (_name, card, invite) => {
    const plain = layoutPieceCard(card, invite, SOLID, measure)
    expect(layoutPieceCard(card, invite, SOLID, measure, { codeBottomGap: 400 })).toEqual(plain)
    expect(layoutPieceCard(card, invite, SOLID, measure, { codeBottomGap: GAP })).toEqual(plain)
  })

  it('sin foto sigue con el logo de 330 x 75, el número de 216 y la franja sólida', () => {
    const solid = layoutPieceCard(semana, INVITE, SOLID, measure)
    expect(solid.elements.find((e) => e.kind === 'logo')).toMatchObject({ width: 330, height: 75 })
    expect(one(solid, 'hero').size).toBe(216)
    expect(solid.elements.some((e) => e.kind === 'band')).toBe(true)
    expect(solid.elements.some((e) => e.kind === 'photo' || e.kind === 'gradient')).toBe(false)
  })
})

describe('fuentes con foto', () => {
  it('suma las del número de 180 y de 174 y conserva las de 216 y 336, sin repetidos', () => {
    const specs = pieceCardFontSpecs()
    expect(new Set(specs).size).toBe(specs.length)
    for (const size of [180, 174, 216, 336]) {
      expect(specs).toContain(`900 ${size}px 'Montserrat', sans-serif`)
    }
    expect(specs).toContain(`800 28.5px 'Montserrat', sans-serif`)
    expect(specs).toContain(`800 34.5px 'Montserrat', sans-serif`)
  })
})

describe('oscurecido detrás del título (UAT 5)', () => {
  const SCRIM = PIECE_CARD.photo.titleScrim
  const monthCard = periodCard('month', 14, FOUR)
  const cards: [string, PieceCard][] = [
    ['semana con cuatro ejercicios', week(FOUR)],
    ['semana sin ejercicios', week([])],
    ['mes', monthCard],
    ['invitación', inviteCard()],
  ]
  const titleOf = (layout: PieceCardLayout): PieceTextElement =>
    layout.elements.find(
      (e): e is PieceTextElement =>
        e.kind === 'text' && (e.role === 'title' || e.role === 'kicker'),
    ) as PieceTextElement
  const logoOf = (layout: PieceCardLayout): PieceLogoElement =>
    layout.elements.find((e): e is PieceLogoElement => e.kind === 'logo') as PieceLogoElement

  it('la intensidad es una sola constante y es un alfa razonable (más que nada, menos que opaco)', () => {
    expect(SCRIM.alpha).toBeGreaterThan(0.2)
    expect(SCRIM.alpha).toBeLessThan(0.7)
  })

  for (const [name, card] of cards) {
    describe(name, () => {
      const layout = photoOf(card)
      const scrim = scrimOf(layout)
      const title = titleOf(layout)
      const logo = logoOf(layout)

      it('existe uno solo, a todo el ancho, del color del velo', () => {
        expect(gradients(layout)).toHaveLength(3)
        expect(scrim.x).toBe(0)
        expect(scrim.width).toBe(1080)
        for (const stop of scrim.stops) expect(rgbOf(stop.color)).toBe('24, 16, 10')
      })

      it('se dibuja encima de la foto, del velo y del fundido y debajo del logo y de los textos', () => {
        const at = layout.elements.indexOf(scrim)
        const kinds = layout.elements.map((e) => e.kind)
        expect(kinds.indexOf('photo')).toBeLessThan(at)
        const [veil, fade] = gradients(layout)
        expect(layout.elements.indexOf(veil as PieceGradientElement)).toBeLessThan(at)
        expect(layout.elements.indexOf(fade as PieceGradientElement)).toBeLessThan(at)
        expect(at).toBeLessThan(layout.elements.indexOf(logo))
        expect(at).toBeLessThan(layout.elements.indexOf(title))
        expect(at).toBeLessThan(kinds.indexOf('text'))
      })

      it('cubre el logo y el título con toda su intensidad', () => {
        expect(alphaAt(scrim, logo.y)).toBeCloseTo(SCRIM.alpha, 5)
        expect(alphaAt(scrim, logo.y + logo.height)).toBeCloseTo(SCRIM.alpha, 5)
        // Los renglones son de mayúsculas: de la línea base hacia arriba son las letras.
        expect(alphaAt(scrim, title.y - title.size)).toBeCloseTo(SCRIM.alpha, 5)
        expect(alphaAt(scrim, title.y)).toBeCloseTo(SCRIM.alpha, 5)
        // Y le sobra: no empieza ni termina pegado a las letras.
        expect(scrim.y).toBeLessThan(logo.y - SCRIM.fadeAbove)
        expect(scrim.y + scrim.height).toBeGreaterThan(title.y + SCRIM.fadeBelow)
      })

      it('los bordes son suaves: transparente en las puntas y sin saltos entre paradas', () => {
        const alphas = scrim.stops.map((s) => alphaOf(s.color))
        expect(alphas[0]).toBe(0)
        expect(alphas[alphas.length - 1]).toBe(0)
        expect(Math.max(...alphas)).toBeCloseTo(SCRIM.alpha, 5)
        for (let i = 1; i < alphas.length; i += 1) {
          expect(Math.abs((alphas[i] as number) - (alphas[i - 1] as number))).toBeLessThan(
            SCRIM.alpha * 0.5,
          )
          expect(scrim.stops[i]?.offset as number).toBeGreaterThan(
            scrim.stops[i - 1]?.offset as number,
          )
        }
        expect(scrim.stops[0]?.offset).toBe(0)
        expect(scrim.stops[scrim.stops.length - 1]?.offset).toBeCloseTo(1, 10)
        // El fundido de arriba y el de abajo miden lo que dicen las constantes.
        const rampUp = scrim.stops.findIndex((s) => alphaOf(s.color) === SCRIM.alpha)
        expect(stopY(scrim, rampUp) - scrim.y).toBeCloseTo(SCRIM.fadeAbove, 1)
        const last = scrim.stops.length - 1
        const rampDown = scrim.stops.length - 1 - [...alphas].reverse().indexOf(SCRIM.alpha)
        expect(stopY(scrim, last) - stopY(scrim, rampDown)).toBeCloseTo(SCRIM.fadeBelow, 1)
      })

      it('no toca las medidas del resto: el bloque sigue anclado sobre la franja', () => {
        expect(layout.dataBottom).toBeCloseTo((layout.band?.top ?? 0) - 36, 0)
        expect(layout.band?.bottom).toBeCloseTo(BAND_BOTTOM, 2)
      })
    })
  }

  it('también está si no hay franja (sin código ni cuenta) y cubre el título', () => {
    const layout = photoOf(week(FOUR), NOTHING)
    const scrim = scrimOf(layout)
    expect(layout.band).toBeNull()
    expect(alphaAt(scrim, titleOf(layout).y)).toBeCloseTo(SCRIM.alpha, 5)
  })

  it('sigue al título cuando cambia la cantidad de ejercicios: baja con el bloque', () => {
    const four = photoOf(week(FOUR))
    const none = photoOf(week([]))
    expect(none.dataTop).toBeGreaterThan(four.dataTop)
    expect(scrimOf(none).y - scrimOf(four).y).toBeCloseTo(none.dataTop - four.dataTop, 1)
  })

  it('la pieza SIN foto no lo tiene', () => {
    for (const [, card] of cards) {
      const solid = layoutPieceCard(card, INVITE, SOLID, measure)
      expect(solid.elements.some((e) => e.kind === 'gradient')).toBe(false)
    }
  })

  it('el color y la intensidad salen de constantes: el archivo no repite el alfa', () => {
    const source = readFileSync(join(__dirname, '..', 'piece-card-layout.ts'), 'utf-8')
    expect(source.match(/alpha: 0\.42/g)).toHaveLength(1)
    expect(source).toMatch(/titleScrim: \{/)
  })
})

describe('el archivo del layout, con foto', () => {
  const source = readFileSync(join(__dirname, '..', 'piece-card-layout.ts'), 'utf-8')

  it('la distancia al borde de abajo es una sola constante', () => {
    expect(source.match(/codeBottomGap: 170/g)).toHaveLength(1)
    expect(source).toMatch(/surface: 'fade'/)
    expect(source).toMatch(/PIECE_CARD\.photo/)
  })

  it('no deja la rama vacía de la primera tarea y sigue siendo puro', () => {
    expect(source).not.toMatch(/se completa en la tarea/)
    for (const word of ['document', 'window', 'getContext', 'Image', 'console']) {
      expect(source, word).not.toMatch(new RegExp(`\\b${word}\\b`))
    }
  })

  it('no copia los colores del año ni la posición de su franja', () => {
    for (const literal of ['#f2ede5', '#3d3732', '#96593a', '#c9a57c', '#2e2a26', '1347']) {
      expect(source, literal).not.toContain(literal)
    }
  })
})
