import { describe, expect, it } from 'vitest'
import { PIECE_CARD, layoutPieceCard, pieceCardFontSpecs } from '../piece-card-layout'
import type {
  PieceCardLayout,
  PieceGradientElement,
  PieceLogoElement,
  PieceSurface,
  PieceSvgElement,
  PieceTextElement,
} from '../piece-card-layout'
import { pieceCardOf } from '../piece-copy'
import type { PieceCard } from '../piece-copy'
import type { PieceInvite, PieceSpec } from '../types'
import { YEAR_LAYOUT, YEAR_PALETTE, baselineIn, layoutCodeBand } from '../year-layout'
import type { YearRuleElement } from '../year-layout'
import {
  INVITE,
  NOTHING,
  byRole,
  leftOf,
  measure,
  one,
  rightOf,
  texts,
  topOf,
} from './helpers/piece-layout-helpers'

// Fase 232, plan 01 (D-08): la hazaña con foto o video. La moneda chica va abajo a la derecha, sin
// halo, y los datos bajan hasta la franja con los colores de foto.

const PHOTO: PieceSurface = { photo: true }
const { x: LEFT, width: WIDTH } = YEAR_LAYOUT.content
const RIGHT = LEFT + WIDTH
const COIN = 270
/** La contramarca, a la misma escala que la moneda (270 de 450). */
const SCALE = 0.6

function achievementCard(ref: number, value: string, unit: string): PieceCard {
  const spec: PieceSpec = {
    key: { kind: 'achievement', ref },
    content: { kicker: 'X', hero: { value, unit }, exercises: [], messageLead: 'Mirá' },
    invite: INVITE,
    auraOffer: null,
  }
  const card = pieceCardOf(spec)
  if (card.kind !== 'achievement') throw new Error('no es una hazaña')
  return card
}

const IN_TEMPLE = '\nEN EL TEMPLO'
const SPECIALS_UNIT = 'ACTIVIDADES\nESPECIALES'

const SESSIONS = achievementCard(2000100, '100', `SESIONES${IN_TEMPLE}`)
const TENURE = achievementCard(1000024, '2', `AÑOS${IN_TEMPLE}`)
const PODIUM = achievementCard(4261130, '1', 'PODIO\nDE LA SEMANA')

/** Las cuatro clases de hazaña con sus variantes. */
const CARDS: [string, PieceCard][] = [
  ['sesiones (100)', SESSIONS],
  ['antigüedad (2 años)', TENURE],
  ['antigüedad (11 meses)', achievementCard(1000011, '11', `MESES${IN_TEMPLE}`)],
  ['especiales (×1)', achievementCard(3000001, '1', 'ACTIVIDAD\nESPECIAL')],
  ['especiales (×25)', achievementCard(3000025, '25', SPECIALS_UNIT)],
  ['podio de la semana (1.º)', PODIUM],
]

/** Números y textos largos. */
const LONG: [string, PieceCard][] = [
  ['1000 sesiones', achievementCard(2001000, '1000', `SESIONES${IN_TEMPLE}`)],
  ['1250 sesiones', achievementCard(2001250, '1250', `SESIONES${IN_TEMPLE}`)],
  ['10000 sesiones', achievementCard(2010000, '10000', `SESIONES${IN_TEMPLE}`)],
  ['puesto 10 con «º»', achievementCard(5002611, '10', 'PODIO\nDEL MES')],
  ['1000 actividades', achievementCard(3001000, '1000', SPECIALS_UNIT)],
  // Con una unidad corta la columna no alcanza a achicar el número: lo frena la medalla.
  ['10000 con unidad corta', achievementCard(2010000, '10000', 'DÍAS')],
]

const ALL = [...CARDS, ...LONG]

function photoOf(
  card: PieceCard,
  invite: PieceInvite = INVITE,
  overrides?: { codeBottomGap?: number },
): PieceCardLayout {
  return layoutPieceCard(card, invite, PHOTO, measure, overrides)
}

const svgs = (layout: PieceCardLayout): PieceSvgElement[] =>
  layout.elements.filter((e): e is PieceSvgElement => e.kind === 'svg')

function coinOf(layout: PieceCardLayout): PieceSvgElement {
  const coin = svgs(layout)[0]
  if (coin === undefined) throw new Error('falta la moneda')
  return coin
}

function logoOf(layout: PieceCardLayout): PieceLogoElement {
  const logo = layout.elements.find((e): e is PieceLogoElement => e.kind === 'logo')
  if (logo === undefined) throw new Error('falta el logo')
  return logo
}

/** La regla del bloque (la otra línea fina es la de la franja). */
function ruleOf(layout: PieceCardLayout): YearRuleElement {
  const rule = layout.elements.find(
    (e): e is YearRuleElement => e.kind === 'rule' && e.y !== layout.band?.top,
  )
  if (rule === undefined) throw new Error('falta la regla')
  return rule
}

const blockTexts = (layout: PieceCardLayout): PieceTextElement[] =>
  texts(layout).filter((t) => !t.role.startsWith('band'))

interface Box {
  left: number
  right: number
  top: number
  bottom: number
}

/** La caja completa de la letra: del ascenso al descenso. */
const textBox = (t: PieceTextElement): Box => ({
  left: leftOf(t),
  right: rightOf(t),
  top: topOf(t),
  bottom: t.y + t.size * (YEAR_LAYOUT.lineNormal - YEAR_LAYOUT.ascent),
})

const svgBox = (e: PieceSvgElement): Box => ({
  left: e.x,
  right: e.x + e.width,
  top: e.y,
  bottom: e.y + e.height,
})

const overlaps = (a: Box, b: Box): boolean =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

/** Base de la caja del número (`lineHeight` .8), deducida de su línea base. */
const heroBoxBottom = (layout: PieceCardLayout): number => {
  const hero = one(layout, 'hero')
  const box = hero.size * PIECE_CARD.achievement.hero.lineHeight
  return hero.y - baselineIn(0, box, hero.size) + box
}

describe('las medidas aprobadas de la hazaña con foto', () => {
  it('moneda de 270, 21 px sobre la unidad y 24 px entre el número y la medalla', () => {
    expect(PIECE_CARD.achievement.photo).toEqual({ coinSize: 270, unitGap: 21, heroClearance: 24 })
    expect(COIN / PIECE_CARD.achievement.coin.size).toBeCloseTo(SCALE, 10)
  })
})

describe.each(CARDS)('hazaña con foto: %s', (_name, card) => {
  const layout = photoOf(card)
  const coin = coinOf(layout)
  const mark = svgs(layout)[1]
  const isPodium = card.kind === 'achievement' && card.mark === null

  it('foto, velo, fundido y oscurecido del título; ni relieve ni halo', () => {
    const kinds = layout.elements.map((e) => e.kind)
    expect(kinds.slice(0, 5)).toEqual(['photo', 'gradient', 'gradient', 'gradient', 'svg'])
    expect(kinds).not.toContain('relief')
    expect(kinds).not.toContain('band')
    expect(svgs(layout)).toHaveLength(isPodium ? 1 : 2)
    expect(svgs(layout).some((e) => e.width === PIECE_CARD.achievement.halo.size)).toBe(false)
    expect(layout.background).toBe(YEAR_PALETTE.dark)
  })

  it('la moneda es de 270 x 270, en x 700,2 e y 991, y su svg lo dice', () => {
    expect([coin.width, coin.height]).toEqual([COIN, COIN])
    expect(coin.x).toBeCloseTo(700.2, 5)
    expect(Math.abs(coin.y - 991)).toBeLessThanOrEqual(2)
    expect(coin.svg).toContain(`width="${COIN}"`)
    expect(coin.svg).toContain(`height="${COIN}"`)
  })

  it('la contramarca va a la misma escala y su borde derecho cae en 1008', () => {
    if (isPodium) {
      expect(mark).toBeUndefined()
      expect(byRole(layout, 'coinMark')).toHaveLength(0)
      return
    }
    if (mark === undefined) throw new Error('falta la contramarca')
    expect(mark.x + mark.width).toBeCloseTo(RIGHT, 5)
    expect(mark.x + mark.width - (coin.x + coin.width)).toBeCloseTo(63 * SCALE, 5)
    expect(mark.y + mark.height - (coin.y + coin.height)).toBeCloseTo(33 * SCALE, 5)
    const [value, unit] = byRole(layout, 'coinMark')
    expect(value?.size).toBeCloseTo(54, 5)
    expect(value?.font).toContain(' 54px ')
    if (unit !== undefined) {
      expect(unit.size).toBeCloseTo(54 * 0.78, 5)
      expect(rightOf(unit)).toBeLessThanOrEqual(mark.x + mark.width)
    }
    for (const t of byRole(layout, 'coinMark')) {
      expect(t.x).toBeGreaterThanOrEqual(mark.x)
      expect(rightOf(t)).toBeLessThanOrEqual(mark.x + mark.width)
    }
  })

  it('la contramarca termina 21 px sobre el primer renglón de la unidad', () => {
    const first = byRole(layout, 'unit')[0] as PieceTextElement
    const lineHeight = first.size * PIECE_CARD.block.unit.lineHeight
    const unitTop = first.y - baselineIn(0, lineHeight, first.size)
    expect(coin.y + coin.height + 33 * SCALE).toBeCloseTo(unitTop - 21, 5)
  })

  it('el pie termina 36 px sobre la franja y la regla está 30 px sobre el pie', () => {
    expect(layout.dataBottom).toBeCloseTo((layout.band?.top ?? 0) - 36, 5)
    const foot = byRole(layout, 'foot')[0] as PieceTextElement
    const footTop = layout.dataBottom - foot.size * PIECE_CARD.achievement.foot.lineHeight
    expect(foot.y).toBeCloseTo(baselineIn(footTop, layout.dataBottom - footTop, foot.size), 5)
    expect(ruleOf(layout).y).toBeCloseTo(footTop - 30, 5)
    expect(layout.band?.bottom).toBeCloseTo(YEAR_LAYOUT.canvas.height - 170, 5)
  })

  it('la fila del logo va 102 px sobre el tope del número, y la moneda la supera', () => {
    const logo = logoOf(layout)
    const hero = one(layout, 'hero')
    const heroTop = heroBoxBottom(layout) - hero.size * PIECE_CARD.achievement.hero.lineHeight
    expect(heroTop - logo.y).toBeCloseTo(102, 5)
    expect(logo).toMatchObject({ x: LEFT, width: 312, height: 69 })
    expect(layout.dataTop).toBeCloseTo(Math.min(logo.y, coin.y), 5)
  })

  it('colores de foto y sombra en todo el bloque, menos en el número de la contramarca', () => {
    expect(logoOf(layout)).toMatchObject({ color: YEAR_PALETTE.photoCream, shadow: true })
    expect(ruleOf(layout).color).toBe(YEAR_PALETTE.photoRule)
    for (const role of ['title', 'unit', 'foot'] as const) {
      for (const t of byRole(layout, role)) expect(t.color, role).toBe(YEAR_PALETTE.peach)
    }
    for (const role of ['hero', 'heroSup'] as const) {
      for (const t of byRole(layout, role)) expect(t.color, role).toBe(YEAR_PALETTE.photoCream)
    }
    for (const t of blockTexts(layout)) expect(t.shadow, t.role).toBe(t.role !== 'coinMark')
    for (const t of texts(layout)) {
      if (t.role.startsWith('band')) expect(t.shadow).toBe(false)
    }
  })

  it('nada arriba de la zona segura ni pasado de la columna', () => {
    expect(layout.dataTop).toBeGreaterThanOrEqual(YEAR_LAYOUT.safeTop)
    for (const t of texts(layout)) {
      expect(rightOf(t), `${t.role} ${t.text}`).toBeLessThanOrEqual(RIGHT + 0.5)
      expect(leftOf(t), `${t.role} ${t.text}`).toBeGreaterThanOrEqual(LEFT - 0.5)
    }
  })
})

describe('la moneda no se pisa con nada', () => {
  it.each(ALL)('%s', (_name, card) => {
    const layout = photoOf(card)
    const boxes = svgs(layout).map(svgBox)
    const others = blockTexts(layout).filter((t) => t.role !== 'coinMark')
    expect(others.length).toBeGreaterThan(3)
    for (const box of boxes) {
      for (const t of others) {
        expect(overlaps(textBox(t), box), `${t.role} «${t.text}»`).toBe(false)
      }
    }
  })

  it.each(ALL)('%s: el número con su «º» queda a 24 px o más de la medalla', (_name, card) => {
    const layout = photoOf(card)
    const limit = Math.min(...svgs(layout).map((e) => e.x)) - 24
    for (const t of [...byRole(layout, 'hero'), ...byRole(layout, 'heroSup')]) {
      expect(rightOf(t), t.text).toBeLessThanOrEqual(limit + 0.5)
    }
  })

  it('un número largo se achica sin mover su base, la regla ni la unidad', () => {
    const short = photoOf(SESSIONS)
    const long = photoOf(achievementCard(2010000, '10000', `SESIONES${IN_TEMPLE}`))
    expect(one(short, 'hero').size).toBe(252)
    expect(one(long, 'hero').size).toBeLessThan(252)
    expect(heroBoxBottom(long)).toBeCloseTo(heroBoxBottom(short), 5)
    expect(ruleOf(long).y).toBeCloseTo(ruleOf(short).y, 5)
    const unitYs = byRole(short, 'unit').map((t) => t.y)
    byRole(long, 'unit').forEach((t, index) => expect(t.y).toBeCloseTo(unitYs[index] ?? 0, 5))
    expect(coinOf(long).y).toBeCloseTo(coinOf(short).y, 5)
  })

  it('el podio deja la moneda en el mismo lugar que las otras', () => {
    const sessions = coinOf(photoOf(SESSIONS))
    const podium = coinOf(photoOf(PODIUM))
    expect(podium.x).toBeCloseTo(sessions.x, 5)
    expect(Math.abs(podium.y - sessions.y)).toBeLessThanOrEqual(2)
  })

  it('el podio lleva el período en el pie, a la derecha', () => {
    const [name, period] = byRole(photoOf(PODIUM), 'foot')
    if (name === undefined || period === undefined) throw new Error('falta el pie')
    expect(period.align).toBe('right')
    expect(period.x).toBe(RIGHT)
    expect(rightOf(name)).toBeLessThan(leftOf(period))
  })
})

describe('la franja de la hazaña con foto', () => {
  it('es la del año con superficie «fade» y va al final', () => {
    const layout = photoOf(SESSIONS)
    const expected = (
      layoutCodeBand(INVITE, measure, {
        surface: 'fade',
        bottom: YEAR_LAYOUT.canvas.height - 170,
      })?.elements ?? []
    ).map((e) => (e.kind === 'text' ? { ...e, shadow: false } : e))
    expect(layout.elements.slice(-expected.length)).toEqual(expected)
  })

  it.each(ALL)(
    '%s: sin código ni cuenta no hay franja ni fundido y los datos no se mueven',
    (_name, card) => {
      const withBand = photoOf(card)
      const none = photoOf(card, NOTHING)
      expect(none.band).toBeNull()
      const gradients = none.elements.filter(
        (e): e is PieceGradientElement => e.kind === 'gradient',
      )
      expect(gradients).toHaveLength(2)
      expect(texts(none).some((t) => t.role.startsWith('band'))).toBe(false)
      expect(none.dataTop).toBeCloseTo(withBand.dataTop, 0)
      expect(none.dataBottom).toBeCloseTo(withBand.dataBottom, 0)
      expect(coinOf(none).y).toBeCloseTo(coinOf(withBand).y, 0)
    },
  )

  it.each(ALL)('%s: con un código largo nada se sale de la columna', (_name, card) => {
    const layout = photoOf(card, { ...INVITE, code: 'ALEJANDRA-7K2Q' })
    for (const t of texts(layout)) {
      expect(rightOf(t), `${t.role} ${t.text}`).toBeLessThanOrEqual(RIGHT + 0.5)
    }
    for (const e of svgs(layout)) expect(e.x + e.width).toBeLessThanOrEqual(RIGHT + 0.5)
  })

  it('`codeBottomGap` mueve juntos la franja, los datos y la moneda', () => {
    const base = photoOf(SESSIONS)
    const moved = photoOf(SESSIONS, INVITE, { codeBottomGap: 255 })
    expect(moved.band?.top).toBeCloseTo((base.band?.top ?? 0) - 85, 5)
    expect(moved.dataTop).toBeCloseTo(base.dataTop - 85, 5)
    expect(coinOf(moved).y).toBeCloseTo(coinOf(base).y - 85, 5)
    expect(one(moved, 'hero').y).toBeCloseTo(one(base, 'hero').y - 85, 5)
  })
})

describe('las fuentes de la hazaña con foto', () => {
  it('cada texto usa una fuente que se espera, también la contramarca a escala', () => {
    const specs = new Set(pieceCardFontSpecs())
    for (const [, card] of CARDS) {
      for (const t of texts(photoOf(card))) {
        // Un número que se achicó (otro tamaño) no entra a la lista: solo los nominales.
        if (t.role === 'hero' && t.size !== 252) continue
        if (t.role === 'heroSup' && Math.abs(t.size - 252 * 0.42) > 0.01) continue
        expect(specs.has(t.font), `${t.role} ${t.font}`).toBe(true)
      }
    }
  })
})
