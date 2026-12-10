import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Measure } from '../piece-layout'
import type { PieceInvite } from '../types'
import { YEAR_LAYOUT, YEAR_PALETTE, layoutYearCard, yearFontSpecs } from '../year-layout'
import type { YearElement, YearTextElement } from '../year-layout'
import { welcomeCardSpec, yearCardSpec } from '../year-copy'
import type { YearCard, YearCardSpec, YearListRow } from '../year-types'

/**
 * Medida falsa y determinista, con anchos por tipo de carácter parecidos a los de Montserrat
 * (mayúsculas y dígitos anchos, minúsculas más angostas) y Geologica, en em.
 */
function charEm(ch: string, geologica: boolean): number {
  if (ch === ' ') return geologica ? 0.26 : 0.28
  if (/[A-ZÁÉÍÓÚÑ0-9✦]/.test(ch)) return geologica ? 0.62 : 0.72
  if (/[a-zñáéíóú]/.test(ch)) return geologica ? 0.53 : 0.58
  return geologica ? 0.3 : 0.35
}

const measure: Measure = (text, font, letterSpacingEm) => {
  const size = Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1])
  const geologica = font.includes('Geologica')
  return [...text].reduce((sum, ch) => sum + size * (charEm(ch, geologica) + letterSpacingEm), 0)
}

const INVITE: PieceInvite = {
  code: 'FRAN-7K2Q',
  handle: 'eltemplomdp',
  accesses: 3,
  compact: false,
}

const { x: LEFT, width: WIDTH } = YEAR_LAYOUT.content
const RIGHT = LEFT + WIDTH

function specOf(card: YearCard): YearCardSpec {
  const spec = yearCardSpec(card)
  if (spec === null) throw new Error(`la tarjeta ${card.n} no se pudo dibujar`)
  return spec
}

/**
 * Las tarjetas con número grande de un alumno del medio (sketch 057: 36 sesiones, 23 semanas, récord
 * 4): 1, 2, 5 y 6. La 3 (porcentaje, con `lead`) y la 4 (lista de ejercicios) las prueba el plan 18.
 */
const MEDIO: YearCard[] = [
  { n: 1, ref: 20261, sessions: 36, weeks: 23, recordWeek: 4 },
  {
    n: 2,
    ref: 20262,
    hour: '07:00',
    band: null,
    atHeroCount: 14,
    weekday: 2,
    earlyLate: { kind: 'early', count: 22 },
  },
  {
    n: 5,
    ref: 20265,
    aura: 229,
    activities: 3,
    checkIns: 14,
    auraGiven: 12,
    auraReceived: 18,
  },
  {
    n: 6,
    ref: 20266,
    sessions: 36,
    weeks: 23,
    hour: '07:00',
    aura: 229,
  },
]

const texts = (elements: YearElement[]): YearTextElement[] =>
  elements.filter((e): e is YearTextElement => e.kind === 'text')

function card1(sessions: number): YearCardSpec {
  return specOf({ n: 1, ref: 20261, sessions, weeks: 23, recordWeek: 4 })
}

function card2With(over: Partial<Extract<YearCard, { n: 2 }>>): YearCardSpec {
  return specOf({
    n: 2,
    ref: 20262,
    hour: '19:00',
    band: null,
    atHeroCount: 14,
    weekday: null,
    earlyLate: null,
    ...over,
  })
}

/** Spec LITERAL en modo línea («7 MESES» al tamaño del número): el modo línea sigue en uso. */
function lineSpec(value: string): YearCardSpec {
  return {
    ref: 20263,
    n: 3,
    kicker: 'MI 2026 EN EL TEMPLO',
    title: 'Mi camino',
    hero: { value, unit: 'en El Templo', mode: 'line' },
    facts: [{ value: 'Mayo 2026', label: 'cuando empecé', wide: true }],
  }
}

/** Todos los textos dentro de la columna de contenido (72 a 1008). */
function expectInsideColumn(elements: YearElement[]): void {
  for (const t of texts(elements)) {
    if (t.align === 'right') {
      expect(t.x, t.text).toBeLessThanOrEqual(RIGHT + 0.001)
      expect(t.x - t.width, t.text).toBeGreaterThanOrEqual(LEFT - 0.001)
    } else {
      expect(t.x, t.text).toBeGreaterThanOrEqual(LEFT - 0.001)
      expect(t.x + t.width, t.text).toBeLessThanOrEqual(RIGHT + 0.001)
    }
  }
}

function heroText(elements: YearElement[]): YearTextElement {
  const hero = texts(elements).find((t) => t.role === 'hero')
  if (!hero) throw new Error('la tarjeta no tiene número grande')
  return hero
}

describe('paleta', () => {
  it('trae los cinco colores del sketch y ninguno es azul (D-21)', () => {
    const palette = Object.values(YEAR_PALETTE)
    for (const hex of ['#f2ede5', '#3d3732', '#96593a', '#c9a57c', '#b08a35']) {
      expect(palette).toContain(hex)
    }
    for (const value of palette) {
      const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/.exec(value)
      if (!m) continue
      const [r, g, b] = [m[1], m[2], m[3]].map((h) => parseInt(h ?? '0', 16))
      expect(b, value).toBeLessThanOrEqual(Math.max(r ?? 0, g ?? 0))
    }
  })
})

describe('layoutYearCard: el alumno del medio', () => {
  const specs = MEDIO.map(specOf)

  it('ubica logo, sobretítulo, título, número, unidad, datos y franja de las tarjetas con número grande', () => {
    for (const spec of specs) {
      const { elements } = layoutYearCard(spec, INVITE, measure)
      const kinds = new Set(elements.map((e) => e.kind))
      for (const kind of ['relief', 'logo', 'text', 'rule', 'band'] as const) {
        expect(kinds.has(kind), `${spec.title}: ${kind}`).toBe(true)
      }
      const roles = new Set(texts(elements).map((t) => t.role))
      for (const role of ['title', 'hero', 'unit', 'factValue', 'factLabel', 'bandLabel']) {
        expect(roles.has(role as YearTextElement['role']), `${spec.title}: ${role}`).toBe(true)
      }
    }
  })

  it('ningún texto se sale de x 72..1008 ni pasa de 1080 de ancho', () => {
    for (const spec of specs) {
      const { elements } = layoutYearCard(spec, INVITE, measure)
      expectInsideColumn(elements)
      for (const t of texts(elements)) expect(t.width).toBeLessThanOrEqual(1080)
    }
  })

  it('ninguna línea base cae en la franja de Instagram (y < 250 o y > 1580)', () => {
    for (const spec of specs) {
      const { elements } = layoutYearCard(spec, INVITE, measure)
      for (const t of texts(elements)) {
        expect(t.y, t.text).toBeGreaterThanOrEqual(YEAR_LAYOUT.safeTop)
        expect(t.y, t.text).toBeLessThanOrEqual(YEAR_LAYOUT.safeBottom)
      }
    }
  })

  it('el contenido termina antes de que empiece la franja del código', () => {
    for (const spec of specs) {
      const layout = layoutYearCard(spec, INVITE, measure)
      expect(layout.contentBottom, spec.title).toBeLessThanOrEqual(YEAR_LAYOUT.band.top)
    }
  })

  it('el fondo es crema y la franja es tinta de y 1347 a 1920', () => {
    const layout = layoutYearCard(specs[0] as YearCardSpec, INVITE, measure)
    expect(layout.background).toBe(YEAR_PALETTE.cream)
    const band = layout.elements.find((e) => e.kind === 'band')
    expect(band).toMatchObject({ x: 0, y: 1347, width: 1080, height: 573, color: YEAR_PALETTE.ink })
  })

  it('el relieve mide 600 de alto, 1836 de ancho y se funde desde el 66%', () => {
    const layout = layoutYearCard(specs[0] as YearCardSpec, INVITE, measure)
    const relief = layout.elements.find((e) => e.kind === 'relief')
    expect(relief).toMatchObject({ y: 0, width: 1836, clipHeight: 600, fadeFrom: 0.66 })
    expect(relief && relief.kind === 'relief' ? relief.x : 0).toBeCloseTo(-30.24, 2)
  })

  it('el logo mide 330 x 75 en x 72 y y 486', () => {
    const layout = layoutYearCard(specs[0] as YearCardSpec, INVITE, measure)
    const logo = layout.elements.find((e) => e.kind === 'logo')
    expect(logo).toMatchObject({ x: 72, y: 486, width: 330, height: 75, color: YEAR_PALETTE.ink })
  })
})

describe('layoutYearCard: el número grande', () => {
  it('de 1, 2 y 3 caracteres va a 336 px', () => {
    for (const sessions of [1, 36, 184]) {
      const hero = heroText(layoutYearCard(card1(sessions), INVITE, measure).elements)
      expect(hero.size, String(sessions)).toBe(336)
      expect(hero.width).toBeLessThanOrEqual(WIDTH)
    }
  })

  it('de 5 caracteres («19:00», «12345») achica a 276 o menos y entra en 936', () => {
    for (const spec of [card2With({ hour: '19:00' }), card1(12345)]) {
      const { elements } = layoutYearCard(spec, INVITE, measure)
      const hero = heroText(elements)
      expect(hero.size, hero.text).toBeLessThanOrEqual(276)
      expect(hero.width, hero.text).toBeLessThanOrEqual(WIDTH)
      expectInsideColumn(elements)
    }
  })

  it('achica más cuando 276 todavía no entra', () => {
    const hero = heroText(layoutYearCard(card1(1234567), INVITE, measure).elements)
    expect(hero.size).toBeLessThan(276)
    expect(hero.width).toBeLessThanOrEqual(WIDTH)
  })

  it('«7 MESES», «11 MESES», «3 AÑOS» y «MAÑANA» en modo línea usan 216/198/168 y entran en 936', () => {
    const cases: Array<[YearCardSpec, string, number]> = [
      [lineSpec('7 MESES'), '7 MESES', 198],
      [lineSpec('11 MESES'), '11 MESES', 168],
      [lineSpec('3 AÑOS'), '3 AÑOS', 216],
      [card2With({ hour: null, band: 'manana' }), 'MAÑANA', 216],
    ]
    for (const [spec, expected, size] of cases) {
      const { elements } = layoutYearCard(spec, INVITE, measure)
      const hero = heroText(elements)
      expect(hero.text).toBe(expected)
      expect(hero.size, expected).toBe(size)
      expect(hero.width, expected).toBeLessThanOrEqual(WIDTH)
      expectInsideColumn(elements)
    }
  })

  it('la unidad va en mayúsculas, en acento y debajo del número', () => {
    const { elements } = layoutYearCard(card1(36), INVITE, measure)
    const hero = heroText(elements)
    const unit = texts(elements).find((t) => t.role === 'unit')
    expect(unit?.text).toBe('SESIONES')
    expect(unit?.color).toBe(YEAR_PALETTE.accent)
    expect(unit?.size).toBe(39)
    expect(unit?.y ?? 0).toBeGreaterThan(hero.y)
  })

  it('el Aura de tres cifras lleva «✦» a la mitad del tamaño, en color Aura, y entra', () => {
    const spec = MEDIO[2] ? specOf(MEDIO[2]) : card1(0)
    const { elements } = layoutYearCard(spec, INVITE, measure)
    const hero = heroText(elements)
    const star = texts(elements).find((t) => t.text === '✦' && t.role === 'heroStar')
    expect(hero.text).toBe('229')
    expect(star).toBeDefined()
    expect(star?.color).toBe(YEAR_PALETTE.aura)
    expect(star?.size).toBeCloseTo(hero.size / 2, 5)
    expect(star?.x ?? 0).toBeLessThan(hero.x)
    expect(star?.y ?? 0).toBeLessThan(hero.y)
    expectInsideColumn(elements)
  })
})

describe('layoutYearCard: los datos chicos', () => {
  it('la tarjeta 5 con cuatro datos entra: valor a 66 px y etiquetas en renglones cortos', () => {
    const spec = specOf({
      n: 5,
      ref: 20265,
      aura: 229,
      activities: 3,
      checkIns: 14,
      auraGiven: 12,
      auraReceived: 18,
    })
    expect(spec.facts).toHaveLength(4)
    const layout = layoutYearCard(spec, INVITE, measure)
    expectInsideColumn(layout.elements)
    const values = texts(layout.elements).filter((t) => t.role === 'factValue')
    expect(values).toHaveLength(4)
    for (const v of values) expect(v.size).toBe(66)
    // Con 4 datos las etiquetas se parten: hay más renglones de etiqueta que datos.
    const labels = texts(layout.elements).filter((t) => t.role === 'factLabel')
    expect(labels.length).toBeGreaterThan(4)
    for (const l of labels) expect(l.size).toBe(33)
    expect(layout.contentBottom).toBeLessThanOrEqual(YEAR_LAYOUT.band.top)
  })

  it('D-28: la tarjeta 2 con 1 dato (solo las sesiones a esa hora) entra', () => {
    const spec = card2With({ hour: '19:00', atHeroCount: 14, weekday: null, earlyLate: null })
    expect(spec.facts).toHaveLength(1)
    const layout = layoutYearCard(spec, INVITE, measure)
    expectInsideColumn(layout.elements)
    const values = texts(layout.elements).filter((t) => t.role === 'factValue')
    expect(values.map((v) => v.text)).toEqual(['14'])
    expect(values[0]?.x).toBe(LEFT)
    expect(values[0]?.size).toBe(78)
  })

  it('D-28: la tarjeta 2 con 3 datos (sesiones, día y madrugador) entra y separa de a 48', () => {
    const spec = card2With({
      hour: '07:00',
      atHeroCount: 14,
      weekday: 2,
      earlyLate: { kind: 'early', count: 22 },
    })
    expect(spec.facts).toHaveLength(3)
    const layout = layoutYearCard(spec, INVITE, measure)
    expectInsideColumn(layout.elements)
    const values = texts(layout.elements).filter((t) => t.role === 'factValue')
    expect(values.map((v) => v.text)).toEqual(['14', 'Miércoles', '22'])
    // «Miércoles» es un valor ancho: 57 px. Los otros dos, 78.
    expect(values.map((v) => v.size)).toEqual([78, 57, 78])
    const labels = texts(layout.elements).filter((t) => t.role === 'factLabel')
    for (const l of labels) expect(l.size).toBe(33)
    // Separación de 48 entre el borde derecho de un dato (el más ancho entre valor y etiquetas) y el
    // inicio del siguiente.
    const first = values[0]
    const second = values[1]
    if (!first || !second) throw new Error('faltan datos')
    const firstWidth = Math.max(
      first.width,
      ...labels.filter((l) => l.x === first.x).map((l) => l.width),
    )
    expect(second.x - (first.x + firstWidth)).toBeCloseTo(48, 5)
    expect(layout.contentBottom).toBeLessThanOrEqual(YEAR_LAYOUT.band.top)
  })

  it('con 3 datos de la franja (sin hora) también entra', () => {
    const spec = card2With({
      hour: null,
      band: 'noche',
      atHeroCount: 12,
      weekday: 4,
      earlyLate: { kind: 'late', count: 9 },
    })
    const layout = layoutYearCard(spec, INVITE, measure)
    expectInsideColumn(layout.elements)
    expect(layout.contentBottom).toBeLessThanOrEqual(YEAR_LAYOUT.band.top)
  })

  it('el dato con Aura lleva «✦» delante del valor', () => {
    const spec = specOf({
      n: 6,
      ref: 20266,
      sessions: 36,
      weeks: 23,
      hour: '07:00',
      aura: 229,
    })
    const layout = layoutYearCard(spec, INVITE, measure)
    const stars = texts(layout.elements).filter((t) => t.role === 'factStar')
    expect(stars).toHaveLength(1)
    expect(stars[0]?.color).toBe(YEAR_PALETTE.aura)
    expectInsideColumn(layout.elements)
  })

  it('sin sobretítulo (tarjeta 6) no dibuja el sobretítulo y el título entra', () => {
    const spec = specOf(MEDIO[3] as YearCard)
    expect(spec.kicker).toBe('')
    const { elements } = layoutYearCard(spec, INVITE, measure)
    expect(texts(elements).some((t) => t.role === 'kicker')).toBe(false)
    expect(texts(elements).filter((t) => t.role === 'title').length).toBeGreaterThanOrEqual(1)
    expectInsideColumn(elements)
  })
})

describe('layoutYearCard: la franja del código', () => {
  const band = (invite: PieceInvite): YearTextElement[] =>
    texts(layoutYearCard(card1(36), invite, measure).elements).filter((t) =>
      t.role.startsWith('band'),
    )

  it('con código: «USÁ EL CÓDIGO», el código a 81 px y «3 SESIONES GRATIS / DE PRUEBA» a la derecha', () => {
    const lines = band({ ...INVITE, code: 'ANA-7K2Q' })
    expect(lines.find((t) => t.role === 'bandLabel')?.text).toBe('USÁ EL CÓDIGO')
    const code = lines.find((t) => t.role === 'bandMain')
    expect(code?.text).toBe('ANA-7K2Q')
    expect(code?.size).toBe(81)
    expect(code?.color).toBe(YEAR_PALETTE.cream)
    const right = lines.filter((t) => t.role === 'bandRight')
    expect(right.map((t) => t.text)).toEqual(['3 SESIONES GRATIS', 'DE PRUEBA'])
    for (const t of right) expect(t.align).toBe('right')
    expect(lines.find((t) => t.role === 'bandFoot')?.text).toBe(
      'En la app, o envialo a @eltemplomdp',
    )
  })

  it('sin código (D-20): «ESCRIBÍ A», la cuenta a 57 px y «1 SESIÓN GRATIS / DE PRUEBA»', () => {
    const lines = band({ ...INVITE, code: null })
    expect(lines.find((t) => t.role === 'bandLabel')?.text).toBe('ESCRIBÍ A')
    const main = lines.find((t) => t.role === 'bandMain')
    expect(main?.text).toBe('@eltemplomdp')
    expect(main?.size).toBe(57)
    expect(lines.filter((t) => t.role === 'bandRight').map((t) => t.text)).toEqual([
      '1 SESIÓN GRATIS',
      'DE PRUEBA',
    ])
    expect(lines.find((t) => t.role === 'bandFoot')?.text).toBe('Y vení a probar El Templo')
  })

  it('el número de sesiones sale de `accesses` y nunca dice 0', () => {
    const one = band({ ...INVITE, accesses: 1 }).filter((t) => t.role === 'bandRight')
    expect(one[0]?.text).toBe('1 SESIÓN GRATIS')
    const none = band({ ...INVITE, accesses: null }).filter((t) => t.role === 'bandRight')
    expect(none[0]?.text).toBe('SESIONES GRATIS')
    const zero = band({ ...INVITE, accesses: 0 }).filter((t) => t.role === 'bandRight')
    expect(zero[0]?.text).toBe('SESIONES GRATIS')
  })

  it('un código largo achica hasta no pisar el texto de la derecha (y entra en 936)', () => {
    const invite = { ...INVITE, code: 'ALEJANDRA-7K2Q' }
    const lines = band(invite)
    const code = lines.find((t) => t.role === 'bandMain')
    const right = lines.filter((t) => t.role === 'bandRight')
    const widest = Math.max(...right.map((t) => t.width))
    expect(code?.size ?? 0).toBeLessThan(81)
    expect((code?.width ?? 0) + widest).toBeLessThanOrEqual(WIDTH)
  })

  it('todo el texto de la franja tiene su línea base entre 1347 y 1580', () => {
    for (const invite of [INVITE, { ...INVITE, code: null }, { ...INVITE, handle: null }]) {
      for (const t of band(invite)) {
        expect(t.y, t.text).toBeGreaterThan(YEAR_LAYOUT.band.top)
        expect(t.y, t.text).toBeLessThanOrEqual(YEAR_LAYOUT.safeBottom)
      }
    }
  })

  it('con código y sin cuenta el pie dice solo «En la app»', () => {
    const foot = band({ ...INVITE, handle: null }).find((t) => t.role === 'bandFoot')
    expect(foot?.text).toBe('En la app')
  })

  it('sin código ni cuenta no hay franja ni texto de franja', () => {
    const layout = layoutYearCard(card1(36), { ...INVITE, code: null, handle: null }, measure)
    expect(layout.elements.some((e) => e.kind === 'band')).toBe(false)
    expect(texts(layout.elements).some((t) => t.role.startsWith('band'))).toBe(false)
  })

  it('acepta la cuenta con arroba y espacios', () => {
    const lines = band({ ...INVITE, code: null, handle: '  @@eltemplomdp ' })
    expect(lines.find((t) => t.role === 'bandMain')?.text).toBe('@eltemplomdp')
  })
})

describe('layoutYearCard: la bienvenida', () => {
  it('no tiene número grande: título a 111 px en varios renglones, dentro de 936', () => {
    const spec = welcomeCardSpec({ months: 0, weeks: 3 })
    const layout = layoutYearCard(spec, INVITE, measure)
    expectInsideColumn(layout.elements)
    const title = texts(layout.elements).filter((t) => t.role === 'title')
    expect(title.length).toBeGreaterThanOrEqual(2)
    for (const line of title) {
      expect(line.size).toBe(111)
      expect(line.width).toBeLessThanOrEqual(WIDTH)
    }
    expect(title.map((t) => t.text).join(' ')).toBe('Mi camino recién empieza')
    expect(texts(layout.elements).some((t) => t.role === 'hero' || t.role === 'unit')).toBe(false)
    expect(layout.contentBottom).toBeLessThanOrEqual(YEAR_LAYOUT.band.top)
  })

  it('lleva su único dato debajo del título', () => {
    const spec = welcomeCardSpec({ months: 0, weeks: 3 })
    const { elements } = layoutYearCard(spec, INVITE, measure)
    const values = texts(elements).filter((t) => t.role === 'factValue')
    expect(values.map((v) => v.text)).toEqual(['3'])
    const lastTitle = texts(elements)
      .filter((t) => t.role === 'title')
      .reduce((max, t) => Math.max(max, t.y), 0)
    expect(values[0]?.y ?? 0).toBeGreaterThan(lastTitle)
  })

  it('sin dato (antigüedad 0) no dibuja la raya de datos', () => {
    const spec = welcomeCardSpec({ months: 0, weeks: 0 })
    const { elements } = layoutYearCard(spec, INVITE, measure)
    expect(elements.some((e) => e.kind === 'rule')).toBe(false)
    expect(texts(elements).some((t) => t.role === 'factValue')).toBe(false)
    expectInsideColumn(elements)
  })

  it('tampoco pisa la franja de Instagram', () => {
    const spec = welcomeCardSpec({ months: 3, weeks: 13 })
    const { elements } = layoutYearCard(spec, INVITE, measure)
    for (const t of texts(elements)) {
      expect(t.y).toBeGreaterThanOrEqual(YEAR_LAYOUT.safeTop)
      expect(t.y).toBeLessThanOrEqual(YEAR_LAYOUT.safeBottom)
    }
  })
})

describe('grilla de ejercicios (D-36)', () => {
  const CELLS = {
    dominadas: { prefix: '+ de', value: '200', label: 'dominadas' },
    vertical: { prefix: '+ de', value: '120', label: 'minutos de vertical' },
    plancha: { prefix: '+ de', value: '120', label: 'minutos de plancha' },
    sentadillas: { prefix: '+ de', value: '5000', label: 'sentadillas' },
  }
  const gridSpec = (cells: YearListRow[], title = 'Lo que entrené'): YearCardSpec => ({
    ref: 20264,
    n: 4,
    kicker: 'MI 2026 EN EL TEMPLO',
    title,
    hero: null,
    facts: [],
    list: cells,
  })
  const ALL_CELLS = [CELLS.sentadillas, CELLS.vertical, CELLS.plancha, CELLS.dominadas]
  const cellsOf = (n: number): YearListRow[] => ALL_CELLS.slice(0, n)
  const byRole = (elements: YearElement[], role: YearTextElement['role']): YearTextElement[] =>
    texts(elements).filter((t) => t.role === role)
  const limit = YEAR_LAYOUT.band.top - 24

  it('con 1, 2, 3 y 4 celdas: todo dentro de 72..1008, línea base entre 250 y 1580 y fin 24 px antes de la franja', () => {
    for (const count of [1, 2, 3, 4]) {
      const layout = layoutYearCard(gridSpec(cellsOf(count)), INVITE, measure)
      expectInsideColumn(layout.elements)
      for (const t of texts(layout.elements)) {
        expect(t.y, `${count}: ${t.text}`).toBeGreaterThanOrEqual(YEAR_LAYOUT.safeTop)
        expect(t.y, `${count}: ${t.text}`).toBeLessThanOrEqual(YEAR_LAYOUT.safeBottom)
      }
      expect(layout.contentBottom, String(count)).toBeLessThanOrEqual(limit)
      expect(byRole(layout.elements, 'gridValue')).toHaveLength(count)
      expect(byRole(layout.elements, 'gridPrefix')).toHaveLength(count)
    }
  })

  it('con 4 celdas: dos arriba y dos abajo, en dos columnas que no se pisan', () => {
    const { elements } = layoutYearCard(gridSpec(cellsOf(4)), INVITE, measure)
    const values = byRole(elements, 'gridValue')
    expect(values.map((v) => v.text)).toEqual(['5000', '120', '120', '200'])
    expect(values[0]?.y).toBe(values[1]?.y)
    expect(values[2]?.y).toBe(values[3]?.y)
    expect(values[2]?.y ?? 0).toBeGreaterThan(values[0]?.y ?? 0)
    expect(values[0]?.x).toBe(values[2]?.x)
    expect(values[1]?.x).toBe(values[3]?.x)
    const left = values[0]
    const right = values[1]
    expect((left?.x ?? 0) + (left?.width ?? 0)).toBeLessThan(right?.x ?? 0)
    const half = (WIDTH - YEAR_LAYOUT.grid.columnGap) / 2
    for (const l of byRole(elements, 'gridLabel')) {
      const rightColumn = l.x > LEFT
      expect(l.x + l.width).toBeLessThanOrEqual(rightColumn ? RIGHT : LEFT + half)
    }
  })

  it('con 2 celdas hay una sola fila de dos', () => {
    const { elements } = layoutYearCard(gridSpec(cellsOf(2)), INVITE, measure)
    const values = byRole(elements, 'gridValue')
    expect(values).toHaveLength(2)
    expect(values[0]?.y).toBe(values[1]?.y)
    expect(values[0]?.x).toBe(LEFT)
    expect(values[1]?.x ?? 0).toBeGreaterThan(LEFT + WIDTH / 2 - 1)
  })

  it('con 3 celdas la tercera queda abajo a la izquierda, alineada con la primera', () => {
    const { elements } = layoutYearCard(gridSpec(cellsOf(3)), INVITE, measure)
    const values = byRole(elements, 'gridValue')
    expect(values).toHaveLength(3)
    expect(values[0]?.y).toBe(values[1]?.y)
    expect(values[2]?.x).toBe(values[0]?.x)
    expect(values[2]?.y ?? 0).toBeGreaterThan(values[0]?.y ?? 0)
  })

  it('cada celda lleva «+ DE» chico en acento arriba, el número en tinta y la etiqueta en acento debajo', () => {
    const { elements } = layoutYearCard(gridSpec(cellsOf(4)), INVITE, measure)
    const prefixes = byRole(elements, 'gridPrefix')
    const values = byRole(elements, 'gridValue')
    const labels = byRole(elements, 'gridLabel')
    expect(prefixes).toHaveLength(4)
    prefixes.forEach((p, i) => {
      const v = values[i]
      expect(p.text).toBe('+ DE')
      expect(p.color).toBe(YEAR_PALETTE.accent)
      expect(p.size).toBeLessThan(v?.size ?? 0)
      expect(p.x).toBe(v?.x)
      expect(p.y).toBeLessThan((v?.y ?? 0) - (v?.size ?? 0) * 0.7)
    })
    for (const v of values) expect(v.color).toBe(YEAR_PALETTE.ink)
    for (const l of labels) {
      expect(l.text).toBe(l.text.toUpperCase())
      expect(l.color).toBe(YEAR_PALETTE.accent)
      const cellValue = values.find((v) => v.x === l.x && v.y < l.y)
      expect(cellValue, l.text).toBeDefined()
    }
    expect(labels.map((l) => l.text).join(' ')).toContain('SENTADILLAS')
  })

  it('con etiquetas largas en 4 celdas: 1 o 2 renglones por etiqueta, números enteros dentro de su media columna', () => {
    const long = [
      { prefix: '+ de', value: '5000', label: 'minutos de vertical' },
      { prefix: '+ de', value: '1500', label: 'minutos de plancha' },
      { prefix: '+ de', value: '5000', label: 'sentadillas' },
      { prefix: '+ de', value: '120', label: 'minutos de vertical' },
    ]
    const layout = layoutYearCard(gridSpec(long), INVITE, measure)
    expectInsideColumn(layout.elements)
    expect(layout.contentBottom).toBeLessThanOrEqual(limit)
    const half = (WIDTH - YEAR_LAYOUT.grid.columnGap) / 2
    for (const v of byRole(layout.elements, 'gridValue')) expect(v.width).toBeLessThanOrEqual(half)
    const labels = byRole(layout.elements, 'gridLabel')
    expect(labels.length).toBeGreaterThanOrEqual(4)
    expect(labels.length).toBeLessThanOrEqual(8)
    for (const l of labels) expect(l.width).toBeLessThanOrEqual(half)
  })

  it('los números de las celdas son del mismo tamaño y bajan con la cantidad de celdas', () => {
    const size = (n: number): number => {
      const sizes = byRole(
        layoutYearCard(gridSpec(cellsOf(n)), INVITE, measure).elements,
        'gridValue',
      ).map((v) => v.size)
      expect(new Set(sizes).size).toBe(1)
      return sizes[0] ?? 0
    }
    expect(size(2)).toBeGreaterThan(size(4))
    expect(size(1)).toBeGreaterThanOrEqual(size(2))
  })

  it('no tiene número grande, unidad ni datos, y su título usa 72 (no los 111 de la bienvenida)', () => {
    const { elements } = layoutYearCard(gridSpec(cellsOf(3)), INVITE, measure)
    const roles = new Set(texts(elements).map((t) => t.role))
    for (const role of ['hero', 'unit', 'factValue', 'heroLead'] as const) {
      expect(roles.has(role), role).toBe(false)
    }
    const titles = byRole(elements, 'title')
    expect(titles.length).toBeGreaterThanOrEqual(1)
    for (const t of titles) expect(t.size).toBe(72)
    expect(elements.some((e) => e.kind === 'rule')).toBe(false)
  })

  it('con el título partido en dos renglones y 4 celdas igual termina antes de la franja', () => {
    const title = 'Todo lo que entrené este año en El Templo'
    const layout = layoutYearCard(gridSpec(cellsOf(4), title), INVITE, measure)
    expect(byRole(layout.elements, 'title').length).toBeGreaterThanOrEqual(2)
    expect(layout.contentBottom).toBeLessThanOrEqual(limit)
    expectInsideColumn(layout.elements)
    const alone = byRole(layoutYearCard(gridSpec(cellsOf(4)), INVITE, measure).elements, 'gridValue')
    const squeezed = byRole(layout.elements, 'gridValue')
    expect(squeezed[0]?.size ?? 0).toBeLessThan(alone[0]?.size ?? 0)
  })

  it('una etiqueta larga achica la etiqueta, pero nunca se sale de su columna', () => {
    const cells = [
      { prefix: '+ de', value: '5000', label: 'minutos de vertical con anillas' },
      CELLS.dominadas,
    ]
    const { elements } = layoutYearCard(gridSpec(cells), INVITE, measure)
    const labels = byRole(elements, 'gridLabel')
    const half = (WIDTH - YEAR_LAYOUT.grid.columnGap) / 2
    for (const l of labels) {
      expect(l.size).toBeGreaterThanOrEqual(YEAR_LAYOUT.grid.labelMinSize)
      expect(l.size).toBeLessThan(YEAR_LAYOUT.grid.labelSize)
      expect(l.width).toBeLessThanOrEqual(half)
    }
  })

  it('un número más ancho que su media columna se achica hasta entrar', () => {
    const cells = [
      { prefix: '+ de', value: '1500000', label: 'sentadillas' },
      CELLS.dominadas,
    ]
    const { elements } = layoutYearCard(gridSpec(cells), INVITE, measure)
    const half = (WIDTH - YEAR_LAYOUT.grid.columnGap) / 2
    const values = byRole(elements, 'gridValue')
    expect(values[0]?.size ?? 0).toBeLessThan(YEAR_LAYOUT.grid.startSize[2])
    for (const v of values) expect(v.width).toBeLessThanOrEqual(half)
  })

  it('una tarjeta con celdas no se confunde con la bienvenida', () => {
    const grid = layoutYearCard(gridSpec(cellsOf(2)), INVITE, measure)
    for (const t of byRole(grid.elements, 'title')) {
      expect(t.size).not.toBe(YEAR_LAYOUT.welcomeTitle.size)
    }
    expect(byRole(grid.elements, 'gridValue').length).toBeGreaterThan(0)
  })
})

describe('tarjeta del porcentaje (D-30, D-37)', () => {
  const percentSpec = (name: string | null, percent = 50, all: number | null = null) =>
    specOf({
      n: 3,
      ref: 20263,
      branch: name === null ? null : { percent, name },
      all,
    })
  const unitLines = (elements: YearElement[]): YearTextElement[] =>
    texts(elements).filter((t) => t.role === 'unit')

  it('se lee «DENTRO DEL» arriba, el número y la unidad abajo, sin título', () => {
    const { elements } = layoutYearCard(percentSpec('Juan B. Justo'), INVITE, measure)
    const lead = texts(elements).find((t) => t.role === 'heroLead')
    const hero = heroText(elements)
    expect(lead?.text).toBe('DENTRO DEL')
    expect(lead?.color).toBe(YEAR_PALETTE.accent)
    expect(lead?.size ?? 0).toBeGreaterThanOrEqual(YEAR_LAYOUT.unit.wrapMinSize)
    expect(lead?.y ?? 0).toBeLessThan(hero.y - hero.size * 0.8 + 1)
    expect(hero.text).toBe('50%')
    expect(hero.size).toBe(336)
    expect(unitLines(elements)[0]?.y ?? 0).toBeGreaterThan(hero.y)
    expect(texts(elements).filter((t) => t.role === 'title')).toEqual([])
    expect(texts(elements).find((t) => t.role === 'kicker')?.text).toBe('MI 2026 EN EL TEMPLO')
    expectInsideColumn(elements)
  })

  it('la unidad dice «QUE MÁS ENTRENÓ EN SU SEDE» sea cual sea la calle y entra en un renglón', () => {
    const cases = ['Juan B. Justo', 'Constitución', 'Av. Libertad y San Lorenzo del Sur']
    for (const name of cases) {
      const { elements } = layoutYearCard(percentSpec(name), INVITE, measure)
      const unit = unitLines(elements)
      expect(unit.map((u) => u.text), name).toEqual(['QUE MÁS ENTRENÓ EN SU SEDE'])
      expect(unit[0]?.size, name).toBeGreaterThanOrEqual(33)
      expect(unit[0]?.width, name).toBeLessThanOrEqual(WIDTH)
    }
  })

  it('«todas las sedes» (sin sede) sale en 2 renglones sin bajar de 33', () => {
    const { elements } = layoutYearCard(percentSpec(null, 0, 25), INVITE, measure)
    const unit = unitLines(elements)
    expect(unit).toHaveLength(2)
    for (const line of unit) {
      expect(line.size).toBeGreaterThanOrEqual(33)
      expect(line.width).toBeLessThanOrEqual(WIDTH)
    }
  })

  it('con el dato «2% / DE TODAS LAS SEDES» termina 24 px o más antes de la franja y entra en 936', () => {
    for (const name of ['Juan B. Justo', 'Constitución', 'Moreno']) {
      const spec = percentSpec(name, 2, 2)
      expect(spec.facts).toHaveLength(1)
      const layout = layoutYearCard(spec, INVITE, measure)
      expect(layout.contentBottom, name).toBeLessThanOrEqual(YEAR_LAYOUT.band.top - 24)
      expectInsideColumn(layout.elements)
      for (const t of texts(layout.elements)) {
        expect(t.y, `${name}: ${t.text}`).toBeGreaterThanOrEqual(YEAR_LAYOUT.safeTop)
        expect(t.y, `${name}: ${t.text}`).toBeLessThanOrEqual(YEAR_LAYOUT.safeBottom)
      }
    }
  })

  it('sin dato, el número queda a 336 y la unidad nunca baja de 33', () => {
    const { elements } = layoutYearCard(percentSpec('Moreno'), INVITE, measure)
    expect(heroText(elements).size).toBe(336)
    for (const line of unitLines(elements)) expect(line.size).toBeGreaterThanOrEqual(33)
  })

  it('una unidad de otra tarjeta que entra en un renglón sigue igual (39 px, un renglón)', () => {
    const { elements } = layoutYearCard(card1(36), INVITE, measure)
    expect(unitLines(elements)).toHaveLength(1)
    expect(unitLines(elements)[0]?.size).toBe(39)
    expect(texts(elements).some((t) => t.role === 'heroLead')).toBe(false)
  })
})

describe('yearFontSpecs y pureza', () => {
  it('pide Montserrat 900 y 800 y Geologica 600 y 500 para esperar las fuentes', () => {
    const specs = yearFontSpecs()
    expect(specs.some((s) => s.startsWith('900 ') && s.includes('Montserrat'))).toBe(true)
    expect(specs.some((s) => s.startsWith('800 ') && s.includes('Montserrat'))).toBe(true)
    expect(specs.some((s) => s.startsWith('600 ') && s.includes('Geologica'))).toBe(true)
    expect(specs.some((s) => s.startsWith('500 ') && s.includes('Geologica'))).toBe(true)
    expect(new Set(specs).size).toBe(specs.length)
  })

  it('el archivo no toca el DOM ni el canvas', () => {
    const source = readFileSync(new URL('../year-layout.ts', import.meta.url), 'utf8')
    expect(source).not.toMatch(/\bdocument\b|\bwindow\b|getContext/)
  })
})
