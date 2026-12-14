import { describe, expect, it } from 'vitest'
import { PIECE_CARD, layoutPieceCard, pieceCardFontSpecs } from '../piece-card-layout'
import type {
  PieceCardLayout,
  PieceElement,
  PieceSurface,
  PieceSvgElement,
} from '../piece-card-layout'
import { pieceCardOf } from '../piece-copy'
import type { PieceCard } from '../piece-copy'
import type { PieceInvite, PieceSpec } from '../types'
import { YEAR_LAYOUT, YEAR_PALETTE, baselineIn, layoutCodeBand } from '../year-layout'
import type { YearReliefElement } from '../year-layout'
import {
  INVITE,
  NOTHING,
  byRole,
  measure,
  one,
  rightOf,
  texts,
  topOf,
} from './helpers/piece-layout-helpers'

const SOLID: PieceSurface = { photo: false, relief: 'anillas' }
const { x: LEFT, width: WIDTH } = YEAR_LAYOUT.content
const RIGHT = LEFT + WIDTH

/** Lo que arma la app para una hazaña: el `ref` y el número grande con su leyenda. */
function achievementCard(ref: number, value: string, unit: string): PieceCard {
  const spec: PieceSpec = {
    key: { kind: 'achievement', ref },
    content: { kicker: 'X', hero: { value, unit }, exercises: [], messageLead: 'Mirá' },
    invite: INVITE,
    auraOffer: null,
  }
  const card = pieceCardOf(spec)
  expect(card.kind).toBe('achievement')
  return card
}

const SESSIONS = (): PieceCard => achievementCard(2000100, '100', 'SESIONES\nEN EL TEMPLO')
const TENURE = (): PieceCard => achievementCard(1000024, '2', 'AÑOS\nEN EL TEMPLO')
const SPECIALS = (): PieceCard => achievementCard(3000005, '5', 'ACTIVIDADES\nESPECIALES')
const PODIUM = (): PieceCard => achievementCard(4261130, '2', 'PODIO\nDE LA SEMANA')

function layoutOf(
  card: PieceCard,
  invite: PieceInvite = INVITE,
  surface: PieceSurface = SOLID,
): PieceCardLayout {
  return layoutPieceCard(card, invite, surface, measure)
}

const svgs = (layout: PieceCardLayout): PieceSvgElement[] =>
  layout.elements.filter((e): e is PieceSvgElement => e.kind === 'svg')

/** Halo, moneda y (si hay) contramarca, en el orden en que se dibujan. */
function parts(layout: PieceCardLayout): {
  halo: PieceSvgElement
  coin: PieceSvgElement
  mark: PieceSvgElement | undefined
} {
  const [halo, coin, mark] = svgs(layout)
  if (halo === undefined || coin === undefined) throw new Error('faltan el halo o la moneda')
  return { halo, coin, mark }
}

describe('orden de dibujo (D-22, D-23)', () => {
  it('relieve, halo, moneda, contramarca y su número, logo, título, número, unidad, regla, pie, franja', () => {
    const layout = layoutOf(SESSIONS())
    const order = layout.elements.map((e) => (e.kind === 'text' ? `text:${e.role}` : e.kind))
    const withoutBand = order.filter((entry) => !entry.startsWith('text:band') && entry !== 'band')
    expect(withoutBand).toEqual([
      'relief',
      'svg',
      'svg',
      'svg',
      'text:coinMark',
      'logo',
      'text:title',
      'text:hero',
      'text:unit',
      'text:unit',
      'rule',
      'text:foot',
    ])
    // La franja del código va al final.
    const lastData = order.lastIndexOf('text:foot')
    expect(order.slice(lastData + 1).every((e) => e === 'band' || e.startsWith('text:band'))).toBe(
      true,
    )
  })

  it('el podio no lleva la contramarca: el halo y la moneda y nada más', () => {
    const layout = layoutOf(PODIUM())
    expect(svgs(layout)).toHaveLength(2)
    expect(byRole(layout, 'coinMark')).toHaveLength(0)
  })

  it('sin foto: nunca hay un elemento photo ni degradé, tampoco con la superficie de foto', () => {
    for (const surface of [SOLID, { photo: true } as PieceSurface]) {
      const layout = layoutOf(SESSIONS(), INVITE, surface)
      expect(layout.elements.some((e) => e.kind === 'photo' || e.kind === 'gradient')).toBe(false)
      expect(layout.background).toBe(YEAR_PALETTE.cream)
    }
  })

  it('con la superficie de foto sale igual que sin foto', () => {
    expect(layoutOf(SESSIONS(), INVITE, { photo: true })).toEqual(layoutOf(SESSIONS()))
  })

  it('con otro relieve, el relieve elegido; con foto, el de siempre', () => {
    const barra = layoutOf(SESSIONS(), INVITE, { photo: false, relief: 'barra' }).elements[0]
    expect((barra as YearReliefElement).src).toBe('/bar-train2.webp')
    const conFoto = layoutOf(SESSIONS(), INVITE, { photo: true }).elements[0]
    expect((conFoto as YearReliefElement).src).toBe(YEAR_LAYOUT.relief.src)
  })
})

describe('relieve, halo y moneda (S3 del sketch 059, por 3)', () => {
  const layout = layoutOf(SESSIONS())

  it('el relieve llega hasta 900 y se funde desde el 55%', () => {
    const relief = layout.elements[0] as YearReliefElement
    expect(relief.kind).toBe('relief')
    expect(relief.clipHeight).toBe(PIECE_CARD.achievement.reliefBottom)
    expect(relief.clipHeight).toBe(900)
    expect(relief.fadeFrom).toBe(0.55)
  })

  it('el halo es de 750 y está centrado en (540, 504), del color de la crema', () => {
    const { halo } = parts(layout)
    expect([halo.width, halo.height]).toEqual([750, 750])
    expect([halo.x + halo.width / 2, halo.y + halo.height / 2]).toEqual([540, 504])
    expect(halo.svg).toContain('width="750"')
    expect(halo.svg).toContain(YEAR_PALETTE.cream)
  })

  it('la moneda es de 450, centrada, con el tope en 276, y su svg lo dice', () => {
    const { coin } = parts(layout)
    expect([coin.x, coin.y, coin.width, coin.height]).toEqual([315, 276, 450, 450])
    expect(coin.x + coin.width / 2).toBe(YEAR_LAYOUT.canvas.width / 2)
    expect(coin.svg).toContain('width="450"')
    expect(coin.svg).toContain('height="450"')
  })

  it('la moneda sale de coinSvg con su metal: sesiones en plata, el podio del 2.º en plata y el del 1.º en oro', () => {
    expect(parts(layout).coin.svg).toContain('coin-sessions-plata')
    expect(parts(layoutOf(PODIUM())).coin.svg).toContain('coin-podium-plata')
    expect(
      parts(layoutOf(achievementCard(4261130, '1', 'PODIO\nDE LA SEMANA'))).coin.svg,
    ).toContain('coin-podium-oro')
  })

  it('la moneda de antigüedad es el reloj de arena (D-25)', () => {
    const { coin } = parts(layoutOf(TENURE()))
    expect(coin.svg).toContain('coin-tenure-oro')
    expect(coin.svg).toContain('M27 12 H73 M27 88 H73')
  })

  it('ningún svg lleva texto: los números se escriben con el lienzo', () => {
    for (const card of [SESSIONS(), TENURE(), SPECIALS(), PODIUM()]) {
      for (const el of svgs(layoutOf(card))) expect(el.svg, card.kind).not.toContain('<text')
    }
  })

  it('el halo queda detrás de la moneda y la moneda arriba de la fila del título', () => {
    const { halo, coin } = parts(layout)
    const order = layout.elements.indexOf(halo) < layout.elements.indexOf(coin)
    expect(order).toBe(true)
    expect(coin.y + coin.height).toBeLessThan(layout.dataTop)
  })
})

describe('contramarca de la moneda (familias 1 a 3)', () => {
  it('sesiones: la caja termina a 63 a la derecha y 33 abajo de la moneda, y el número tiene 90', () => {
    const layout = layoutOf(SESSIONS())
    const { coin, mark } = parts(layout)
    expect(mark).toBeDefined()
    if (mark === undefined) return
    const a = PIECE_CARD.achievement.mark
    expect(mark.x + mark.width).toBe(coin.x + coin.width + a.shift)
    expect(mark.y + mark.height).toBe(coin.y + coin.height + a.bottom)
    expect(a.shift).toBe(63)
    expect(one(layout, 'coinMark').size).toBe(90)
    expect(one(layout, 'coinMark').text).toBe('100')
  })

  it('el número queda dentro de su caja, con el relleno del sketch a los lados', () => {
    const layout = layoutOf(SESSIONS())
    const { mark } = parts(layout)
    const text = one(layout, 'coinMark')
    if (mark === undefined) throw new Error('sin contramarca')
    expect(text.x).toBeGreaterThanOrEqual(mark.x)
    expect(rightOf(text)).toBeLessThanOrEqual(mark.x + mark.width)
    expect(topOf(text)).toBeGreaterThanOrEqual(mark.y)
    expect(text.y).toBeLessThanOrEqual(mark.y + mark.height)
  })

  it('las medidas del svg de la contramarca son enteras y las de su caja', () => {
    for (const card of [SESSIONS(), TENURE(), SPECIALS()]) {
      const mark = parts(layoutOf(card)).mark
      expect(mark).toBeDefined()
      if (mark === undefined) continue
      expect(Number.isInteger(mark.width) && Number.isInteger(mark.height)).toBe(true)
      expect(mark.svg).toContain(`width="${mark.width}"`)
      expect(mark.svg).toContain(`height="${mark.height}"`)
    }
  })

  it('especiales: «×5»', () => {
    expect(one(layoutOf(SPECIALS()), 'coinMark').text).toBe('×5')
  })

  it('antigüedad: «2» grande y «años» chico, los dos dentro de una caja más ancha', () => {
    const layout = layoutOf(TENURE())
    const [value, unit] = byRole(layout, 'coinMark')
    const { mark } = parts(layout)
    const sessionsMark = parts(layoutOf(achievementCard(2000025, '2', 'X'))).mark
    if (
      mark === undefined ||
      sessionsMark === undefined ||
      value === undefined ||
      unit === undefined
    )
      throw new Error('falta la contramarca de antigüedad')
    expect(value.text).toBe('2')
    expect(unit.text).toBe('años')
    expect(unit.size).toBeLessThan(value.size)
    expect(unit.x).toBeGreaterThan(rightOf(value))
    expect(rightOf(unit)).toBeLessThanOrEqual(mark.x + mark.width)
    // El mismo dígito con la unidad es más ancho que el dígito solo.
    expect(mark.width).toBeGreaterThan(sessionsMark.width)
  })

  it('la contramarca no llega a la fila del título', () => {
    for (const card of [SESSIONS(), TENURE(), SPECIALS()]) {
      const layout = layoutOf(card)
      const mark = parts(layout).mark
      expect((mark?.y ?? 0) + (mark?.height ?? 0)).toBeLessThan(layout.dataTop)
    }
  })
})

describe('el podio', () => {
  const layout = layoutOf(PODIUM())

  it('el «º» va a la derecha del número, más chico y arriba', () => {
    const hero = one(layout, 'hero')
    const sup = one(layout, 'heroSup')
    expect(sup.text).toBe('º')
    expect(sup.x).toBeGreaterThanOrEqual(rightOf(hero))
    expect(sup.size).toBeCloseTo(hero.size * 0.42, 5)
    expect(sup.y).toBeLessThan(hero.y)
    // Arriba, pero sin salirse de la caja del número: el tope de sus mayúsculas (~.7 del tamaño)
    // está entre el tope de la caja del número y la mitad de su alto.
    const capTop = sup.y - sup.size * 0.7
    const heroTop = PIECE_CARD.achievement.hero.top
    expect(capTop).toBeGreaterThanOrEqual(heroTop)
    expect(sup.y).toBeLessThan(heroTop + (hero.y - heroTop) / 1.1)
  })

  it('el pie tiene el nombre a la izquierda y el período alineado a la derecha en 1008', () => {
    const [name, period] = byRole(layout, 'foot')
    expect(byRole(layout, 'foot')).toHaveLength(2)
    expect(name?.text).toBe('LA OLÍMPICA')
    expect(name?.x).toBe(LEFT)
    expect(name?.align).toBe('left')
    expect(period?.text).toBe('AURA SUMADA · 30 NOV AL 6 DIC')
    expect(period?.align).toBe('right')
    expect(period?.x).toBe(RIGHT)
  })

  it('el nombre y el período no se pisan, ni con un mes largo', () => {
    for (const card of [
      PODIUM(),
      achievementCard(5002609, '3', 'PODIO\nDEL MES'),
      achievementCard(5002611, '1', 'PODIO\nDEL MES'),
    ]) {
      const [name, period] = byRole(layoutOf(card), 'foot')
      if (name === undefined || period === undefined) throw new Error('falta el pie')
      expect(rightOf(name)).toBeLessThan(period.x - period.width)
    }
  })
})

describe('el número, la unidad, la regla y el pie', () => {
  const layout = layoutOf(SESSIONS())
  const a = PIECE_CARD.achievement

  it('el número mide 252 y su base queda en la caja que empieza en 966', () => {
    const hero = one(layout, 'hero')
    expect(a.hero.top).toBe(966)
    expect(hero.size).toBe(252)
    const boxBottom = a.hero.top + a.hero.size * a.hero.lineHeight
    expect(hero.y).toBeGreaterThan(a.hero.top)
    expect(hero.y).toBeLessThanOrEqual(boxBottom + 1)
    expect(hero.y).toBe(baselineIn(a.hero.top, a.hero.size * a.hero.lineHeight, 252))
    expect(hero.x).toBe(LEFT)
    expect(hero.color).toBe(YEAR_PALETTE.ink)
  })

  it('la unidad: dos renglones a la derecha del número, dentro de la columna, el último abajo con él', () => {
    const hero = one(layout, 'hero')
    const lines = byRole(layout, 'unit')
    expect(lines.map((l) => l.text)).toEqual(['SESIONES', 'EN EL TEMPLO'])
    for (const line of lines) {
      expect(line.x).toBeGreaterThanOrEqual(rightOf(hero))
      expect(rightOf(line)).toBeLessThanOrEqual(RIGHT)
      expect(line.color).toBe(YEAR_PALETTE.accent)
      expect(line.size).toBe(36)
    }
    expect(lines[0]?.y).toBeLessThan(lines[1]?.y ?? 0)
    expect(lines[1]?.y ?? 0).toBeLessThanOrEqual(hero.y)
  })

  it('un número corto no se achica y uno largo se achica sin pasar de la columna', () => {
    expect(one(layoutOf(achievementCard(1000012, '1', 'AÑO\nEN EL TEMPLO')), 'hero').size).toBe(252)
    for (const value of ['100', '150', '1000', '123456']) {
      const l = layoutOf(achievementCard(2000100, value, 'SESIONES\nEN EL TEMPLO'))
      const hero = one(l, 'hero')
      const right = Math.max(...byRole(l, 'unit').map(rightOf), rightOf(hero))
      expect(right, value).toBeLessThanOrEqual(RIGHT)
      expect(hero.size, value).toBeLessThanOrEqual(252)
      expect(hero.size, value).toBeGreaterThanOrEqual(YEAR_LAYOUT.number.minSize)
    }
    const long = one(layoutOf(achievementCard(2000100, '123456', 'SESIONES')), 'hero')
    expect(long.size).toBeLessThan(252)
  })

  it('la regla está en 1212, de 72 a 1008, de 4,5 de alto', () => {
    const rule = layout.elements.find((e) => e.kind === 'rule')
    expect(rule).toMatchObject({ x: LEFT, y: 1212, width: WIDTH, height: 4.5 })
    expect(rule && 'color' in rule ? rule.color : '').toBe('#d1b48e')
  })

  it('el pie arranca en 1242, debajo de la regla, y la franja debajo del pie', () => {
    const foot = one(layoutOf(SESSIONS()), 'foot')
    expect(a.foot.top).toBe(1242)
    expect(foot.y).toBe(baselineIn(1242, a.foot.size * a.foot.lineHeight, foot.size))
    expect(foot.text).toBe('LA TENAZ')
    expect(foot.color).toBe(YEAR_PALETTE.accent)
    expect(topOf(foot)).toBeGreaterThan(1212 + 4.5)
    expect(layout.dataBottom).toBeLessThanOrEqual(YEAR_LAYOUT.band.top)
    expect(foot.y).toBeLessThan(YEAR_LAYOUT.band.top)
  })

  it('de arriba hacia abajo no se pisan: moneda, fila del título, número, regla, pie, franja', () => {
    const { coin } = parts(layout)
    const logo = layout.elements.find((e) => e.kind === 'logo')
    const title = one(layout, 'title')
    const hero = one(layout, 'hero')
    const rule = layout.elements.find((e) => e.kind === 'rule')
    const foot = one(layout, 'foot')
    if (logo === undefined || rule === undefined) throw new Error('faltan el logo o la regla')
    expect(coin.y + coin.height).toBeLessThan(logo.y)
    expect(logo).toMatchObject({ x: LEFT, y: 864, width: 312, height: 69 })
    expect(title.x).toBe(LEFT + 312 + 36)
    expect(title.text).toBe('MI HAZAÑA')
    expect(title.color).toBe(YEAR_PALETTE.accent)
    expect(title.size).toBe(30)
    expect(title.y).toBeLessThanOrEqual(logo.y + 69)
    expect(logo.y + 69).toBeLessThan(topOf(hero) + hero.size * 0.2)
    expect(hero.y).toBeLessThan(rule.y)
    expect(rule.y).toBeLessThan(topOf(foot))
    expect(foot.y).toBeLessThan(YEAR_LAYOUT.band.top)
  })

  it('el logo es el de las tarjetas, de 312 por 69 y de tinta', () => {
    const logo = layout.elements.find((e) => e.kind === 'logo')
    expect(logo).toMatchObject({
      src: YEAR_LAYOUT.logo.src,
      color: YEAR_PALETTE.ink,
      shadow: false,
    })
  })

  it('ningún texto lleva sombra (la hazaña no lleva foto)', () => {
    for (const card of [SESSIONS(), TENURE(), SPECIALS(), PODIUM()]) {
      expect(texts(layoutOf(card)).every((t) => !t.shadow)).toBe(true)
    }
  })
})

describe('la franja del código', () => {
  it('arranca en 1347 y es la misma que da layoutCodeBand', () => {
    const layout = layoutOf(SESSIONS())
    const band = layoutCodeBand(INVITE, measure)
    expect(band).not.toBeNull()
    expect(layout.band).toEqual({ top: band?.top, bottom: band?.bottom })
    expect(layout.band?.top).toBe(1347)
    const inLayout = layout.elements.slice(-(band?.elements.length ?? 0))
    expect(inLayout).toEqual(
      (band?.elements ?? []).map((e) => ({
        ...e,
        ...(e.kind === 'text' ? { shadow: false } : {}),
      })),
    )
  })

  it('sin código ni cuenta no hay franja y el resto sale igual', () => {
    const layout = layoutOf(SESSIONS(), NOTHING)
    expect(layout.band).toBeNull()
    expect(layout.elements.some((e) => e.kind === 'band')).toBe(false)
    expect(one(layout, 'hero').y).toBe(one(layoutOf(SESSIONS()), 'hero').y)
  })

  it('con un código largo la franja sigue debajo del pie', () => {
    const layout = layoutOf(SESSIONS(), { ...INVITE, code: 'FRAN-7K2Q', compact: true })
    expect(layout.band?.top).toBeGreaterThan(one(layout, 'foot').y)
  })
})

describe('las fuentes que espera el compositor', () => {
  const BEFORE = [
    "900 336px 'Montserrat', sans-serif",
    "900 216px 'Montserrat', sans-serif",
    "900 180px 'Montserrat', sans-serif",
    "900 174px 'Montserrat', sans-serif",
    "800 30px 'Montserrat', sans-serif",
    "800 36px 'Montserrat', sans-serif",
    "800 31.5px 'Montserrat', sans-serif",
    "800 28.5px 'Montserrat', sans-serif",
    "800 39px 'Montserrat', sans-serif",
    "800 34.5px 'Montserrat', sans-serif",
    "800 21px 'Montserrat', sans-serif",
    "900 81px 'Montserrat', sans-serif",
    "800 23.4px 'Montserrat', sans-serif",
    "800 25.5px 'Montserrat', sans-serif",
    "500 31.5px 'Geologica', sans-serif",
  ]

  it('conserva todas las de antes y suma las de la hazaña', () => {
    const specs = pieceCardFontSpecs()
    for (const font of BEFORE) expect(specs, font).toContain(font)
    expect(new Set(specs).size).toBe(specs.length)
    const sizeOf = (font: string): number => Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1])
    // Las de la hazaña: el número de la contramarca, el número grande y su «º».
    expect(specs.some((f) => f.startsWith('900 90px'))).toBe(true)
    expect(specs.some((f) => f.startsWith('900 252px'))).toBe(true)
    expect(specs.some((f) => f.startsWith('900') && Math.abs(sizeOf(f) - 252 * 0.42) < 0.01)).toBe(
      true,
    )
  })

  it('cada texto de la pieza de hazaña usa una fuente que se espera', () => {
    const specs = new Set(pieceCardFontSpecs())
    for (const card of [SESSIONS(), TENURE(), SPECIALS(), PODIUM()]) {
      for (const t of texts(layoutOf(card))) {
        // Un número que se achicó (otro tamaño) no entra a la lista: solo los nominales.
        if (t.role === 'hero' && t.size !== 252) continue
        expect(specs.has(t.font), `${t.role} ${t.font}`).toBe(true)
      }
    }
  })
})

describe('las otras piezas no se mueven', () => {
  it('semana, mes e invitación no llevan svg ni los roles nuevos', () => {
    const roles = new Set(['coinMark', 'heroSup', 'foot'])
    const others: PieceElement[] = []
    for (const kind of ['week', 'month', 'invite'] as const) {
      const spec: PieceSpec = {
        key: { kind, ref: 1 },
        content: {
          kicker: 'TE INVITO A EL TEMPLO',
          hero: { value: '4', unit: 'sesiones gratis\nde prueba' },
          exercises: [],
          messageLead: 'Mirá',
        },
        invite: INVITE,
        auraOffer: null,
      }
      others.push(...layoutOf(pieceCardOf(spec)).elements)
    }
    expect(others.some((e) => e.kind === 'svg')).toBe(false)
    expect(others.some((e) => e.kind === 'text' && roles.has(e.role))).toBe(false)
  })
})

describe('un texto que no sea el del propio alumno no entra a los svg', () => {
  it('lo que llega como número o unidad se escribe con el lienzo y nunca dentro de un svg', () => {
    const layout = layoutOf(achievementCard(2000100, '<script>', '"><b>\nX'))
    for (const el of svgs(layout)) {
      expect(el.svg).not.toContain('script')
      expect(el.svg).not.toContain('<b>')
    }
  })
})
