import { describe, expect, it } from 'vitest'
import type { Measure } from '../text-wrap'
import type { PieceInvite } from '../types'
import {
  RELIEF_IMAGE_ASPECT,
  YEAR_LAYOUT,
  YEAR_PALETTE,
  baselineIn,
  layoutCodeBand,
  layoutYearCard,
} from '../year-layout'
import type { YearElement, YearTextElement } from '../year-layout'
import { yearCardSpec } from '../year-copy'
import type { YearCardSpec } from '../year-types'

/**
 * La franja del código con opciones (fase 225.1, plan 03): una sola implementación para las
 * tarjetas del año (superficie sólida, con el beneficio) y para la pieza nueva (sin el beneficio,
 * o sobre un fundido con una línea fina arriba).
 */

// Misma medida falsa y determinista de `year-layout.test.ts`.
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

const B = YEAR_LAYOUT.band
const { x: LEFT, width: WIDTH } = YEAR_LAYOUT.content
const LONG_CODE = 'ALEJANDRA-MARIANELA-7K2Q'
/** Con la medida falsa, un código corto entra en la media columna y se queda en el tamaño de partida. */
const SHORT_CODE = 'AB-7K2Q'

function invite(over: Partial<PieceInvite> = {}): PieceInvite {
  return { code: 'FRAN-7K2Q', handle: 'eltemplomdp', accesses: 3, compact: false, ...over }
}

const texts = (elements: readonly YearElement[]): YearTextElement[] =>
  elements.filter((e): e is YearTextElement => e.kind === 'text')

const byRole = (elements: readonly YearElement[], role: YearTextElement['role']) =>
  texts(elements).filter((t) => t.role === role)

function bandElementsOf(elements: readonly YearElement[]): YearElement[] {
  return elements.filter(
    (e) => e.kind === 'band' || (e.kind === 'text' && e.role.startsWith('band')),
  )
}

function card1(): YearCardSpec {
  const spec = yearCardSpec({ n: 1, ref: 20261, sessions: 36, weeks: 23, recordWeek: 4 })
  if (spec === null) throw new Error('la tarjeta 1 no se pudo dibujar')
  return spec
}

function band(i: PieceInvite, options?: Parameters<typeof layoutCodeBand>[2]) {
  const result = layoutCodeBand(i, measure, options)
  if (result === null) throw new Error('la franja no debería ser null')
  return result
}

const rowHeights = {
  label: B.labelSize * YEAR_LAYOUT.lineNormal,
  foot: B.footSize * YEAR_LAYOUT.lineNormal,
}
const leftRow = rowHeights.label + B.mainMargin + B.mainSize
const footBlock = B.footMargin + rowHeights.foot

describe('layoutCodeBand: por defecto es la franja de las tarjetas del año', () => {
  it('sin código ni cuenta no hay franja', () => {
    expect(layoutCodeBand(invite({ code: null, handle: null }), measure)).toBeNull()
    expect(layoutCodeBand(invite({ code: '  ', handle: '@@ ' }), measure)).toBeNull()
  })

  const casos: [string, PieceInvite][] = [
    ['código normal', invite()],
    ['código largo', invite({ code: 'ALEJANDRA-7K2Q' })],
    ['sin código, con cuenta', invite({ code: null })],
    ['código sin cuenta', invite({ handle: null })],
  ]
  for (const [nombre, i] of casos) {
    it(`sus elementos son los mismos que la franja de layoutYearCard (${nombre})`, () => {
      const fromCard = bandElementsOf(layoutYearCard(card1(), i, measure).elements)
      expect(fromCard.length).toBeGreaterThan(3)
      expect(band(i).elements).toEqual(fromCard)
    })
  }

  it('arranca en 1347 y su pie queda sobre la zona segura de abajo', () => {
    const result = band(invite({ code: SHORT_CODE }))
    expect(result.top).toBe(1347)
    expect(result.bottom).toBeLessThan(YEAR_LAYOUT.safeBottom)
    expect(result.bottom).toBeCloseTo(1347 + 30 + leftRow + footBlock, 2)
    expect(result.bottom).toBeGreaterThan(1550)
  })

  it('el rectángulo sigue en tinta, de 1347 hasta abajo', () => {
    const rect = band(invite()).elements.find((e) => e.kind === 'band')
    expect(rect).toMatchObject({ x: 0, y: 1347, width: 1080, height: 573, color: YEAR_PALETTE.ink })
  })

  it('el beneficio va a la derecha en dos renglones', () => {
    const right = byRole(band(invite()).elements, 'bandRight')
    expect(right.map((t) => t.text)).toEqual(['3 SESIONES GRATIS', 'DE PRUEBA'])
    expect(right.every((t) => t.align === 'right')).toBe(true)
  })

  it('la superficie sólida es la de siempre: `bottom` se ignora', () => {
    expect(band(invite(), { surface: 'solid', bottom: 1665 })).toEqual(band(invite()))
    expect(band(invite(), { bottom: 1500 })).toEqual(band(invite()))
  })
})

describe('layoutCodeBand: la franja sólida más baja (fase 232, D-06)', () => {
  const shifted = (i: PieceInvite) => band(i, { top: 1488 })

  it('con `top` 1488 es la misma franja, 141 px más abajo, y el rectángulo llega a 1920', () => {
    for (const i of [invite(), invite({ code: null }), invite({ compact: true })]) {
      const base = band(i)
      const moved = shifted(i)
      expect(moved.top).toBe(1488)
      expect(moved.bottom).toBeCloseTo(base.bottom + 141, 6)
      expect(moved.elements).toHaveLength(base.elements.length)
      moved.elements.forEach((el, index) => {
        const ref = base.elements[index]
        if (el.kind === 'band') {
          expect(el).toEqual({ ...ref, y: 1488, height: 1920 - 1488 })
          return
        }
        if (el.kind !== 'text' || ref?.kind !== 'text') throw new Error(`inesperado: ${el.kind}`)
        expect({ ...el, y: 0 }).toEqual({ ...ref, y: 0 })
        expect(el.y).toBeCloseTo(ref.y + 141, 6)
      })
    }
  })

  it('sin `top` es la de siempre, y `top` con el valor de siempre no cambia nada', () => {
    expect(band(invite(), { top: B.top })).toEqual(band(invite()))
    expect(band(invite()).top).toBe(1347)
  })

  it('en `fade` `top` se ignora: manda `bottom`', () => {
    expect(band(invite(), { surface: 'fade', bottom: 1665, top: 1488 })).toEqual(
      band(invite(), { surface: 'fade', bottom: 1665 }),
    )
  })
})

describe('layoutCodeBand: invite.compact omite el beneficio (D-20)', () => {
  it('no dibuja la columna derecha', () => {
    const result = band(invite({ compact: true }))
    expect(byRole(result.elements, 'bandRight')).toEqual([])
    expect(result.elements.some((e) => e.kind === 'band')).toBe(true)
  })

  it('rótulo, código y pie no cambian con un código corto', () => {
    const full = band(invite({ code: SHORT_CODE })).elements
    const compact = band(invite({ code: SHORT_CODE, compact: true })).elements
    for (const role of ['bandLabel', 'bandMain', 'bandFoot'] as const) {
      const a = byRole(full, role)
      const b = byRole(compact, role)
      expect(b, role).toHaveLength(1)
      expect(b[0]?.text, role).toBe(a[0]?.text)
      expect(b[0]?.size, role).toBe(a[0]?.size)
      expect(b[0]?.x, role).toBe(a[0]?.x)
      expect(b[0]?.y, role).toBeCloseTo(a[0]?.y ?? 0, 6)
    }
  })

  it('un código largo (24 caracteres) tiene todo el ancho: más grande que con el beneficio', () => {
    const full = byRole(band(invite({ code: LONG_CODE })).elements, 'bandMain')[0]
    const compact = byRole(band(invite({ code: LONG_CODE, compact: true })).elements, 'bandMain')[0]
    expect(compact?.size).toBeGreaterThan(full?.size ?? Infinity)
    expect(compact?.width).toBeLessThanOrEqual(WIDTH)
    expect(compact?.size).toBeGreaterThanOrEqual(B.mainMinSize)
  })

  it('sin código y con cuenta: «ESCRIBÍ A» y la cuenta, sin beneficio', () => {
    const result = band(invite({ code: null, compact: true }))
    expect(byRole(result.elements, 'bandLabel')[0]?.text).toBe('ESCRIBÍ A')
    expect(byRole(result.elements, 'bandMain')[0]?.text).toBe('@eltemplomdp')
    expect(byRole(result.elements, 'bandRight')).toEqual([])
  })

  it('layoutYearCard también lo respeta (la franja es la misma)', () => {
    const { elements } = layoutYearCard(card1(), invite({ compact: true }), measure)
    expect(byRole(elements, 'bandRight')).toEqual([])
    expect(byRole(elements, 'bandMain')).toHaveLength(1)
  })
})

describe('layoutCodeBand: superficie sobre fundido (D-07)', () => {
  const fade = (over: Partial<PieceInvite> = {}, bottom = 1665) =>
    band(invite(over), { surface: 'fade', bottom })

  it('sin `bottom` lanza un error', () => {
    expect(() => layoutCodeBand(invite(), measure, { surface: 'fade' })).toThrow(Error)
  })

  it('sin código ni cuenta tampoco hay franja', () => {
    expect(
      layoutCodeBand(invite({ code: null, handle: null }), measure, {
        surface: 'fade',
        bottom: 1665,
      }),
    ).toBeNull()
  })

  it('no hay rectángulo: el primer elemento es la línea fina de arriba', () => {
    const result = fade()
    expect(result.elements.some((e) => e.kind === 'band')).toBe(false)
    const first = result.elements[0]
    expect(first).toMatchObject({
      kind: 'rule',
      x: LEFT,
      width: WIDTH,
      height: YEAR_LAYOUT.facts.ruleHeight,
      color: YEAR_PALETTE.photoRule,
    })
    expect(first?.kind === 'rule' ? first.y : null).toBe(result.top)
  })

  it('el pie termina en `bottom` y la franja arranca unos 1456 con un código que no se achica', () => {
    const result = fade({ code: SHORT_CODE })
    expect(result.bottom).toBeCloseTo(1665, 2)
    const foot = byRole(result.elements, 'bandFoot')[0]
    expect(foot?.y).toBeCloseTo(baselineIn(1665 - rowHeights.foot, rowHeights.foot, B.footSize), 2)
    const expectedTop = 1665 - footBlock - leftRow - B.fadePadTop - YEAR_LAYOUT.facts.ruleHeight
    expect(result.top).toBeCloseTo(expectedTop, 2)
    expect(Math.abs(result.top - 1456)).toBeLessThan(1)
  })

  it('la fila de textos queda a `fadePadTop` bajo la línea fina', () => {
    const result = fade()
    const rowTop = result.top + YEAR_LAYOUT.facts.ruleHeight + B.fadePadTop
    const label = byRole(result.elements, 'bandLabel')[0]
    expect(label?.y).toBeCloseTo(baselineIn(rowTop, rowHeights.label, B.labelSize), 2)
    expect(B.fadePadTop).toBe(27)
  })

  it('colores: rótulo y beneficio en durazno, código en crema de la foto, pie en crema suave', () => {
    const { elements } = fade()
    expect(byRole(elements, 'bandLabel')[0]?.color).toBe(YEAR_PALETTE.peach)
    expect(byRole(elements, 'bandMain')[0]?.color).toBe(YEAR_PALETTE.photoCream)
    expect(byRole(elements, 'bandFoot')[0]?.color).toBe(YEAR_PALETTE.photoCreamSoft)
    const right = byRole(elements, 'bandRight')
    expect(right).toHaveLength(2)
    for (const t of right) expect(t.color).toBe(YEAR_PALETTE.peach)
    const used = texts(elements).map((t) => t.color)
    for (const color of [YEAR_PALETTE.tan, YEAR_PALETTE.cream, YEAR_PALETTE.creamSoft]) {
      expect(used).not.toContain(color)
    }
  })

  it('mismos tamaños de letra que la franja sólida: una sola implementación', () => {
    const solid = band(invite({ code: SHORT_CODE })).elements
    const { elements } = fade({ code: SHORT_CODE })
    for (const role of ['bandLabel', 'bandMain', 'bandRight', 'bandFoot'] as const) {
      expect(byRole(elements, role).map((t) => [t.text, t.size, t.font])).toEqual(
        byRole(solid, role).map((t) => [t.text, t.size, t.font]),
      )
    }
    expect(byRole(elements, 'bandMain')[0]?.size).toBe(81)
    expect(byRole(elements, 'bandLabel')[0]?.size).toBe(25.5)
    expect(byRole(elements, 'bandRight')[0]?.size).toBe(36)
    expect(byRole(elements, 'bandFoot')[0]?.size).toBe(31.5)
  })

  it('con compact tampoco lleva el beneficio, y el pie sigue terminando en `bottom`', () => {
    const result = fade({ compact: true })
    expect(byRole(result.elements, 'bandRight')).toEqual([])
    expect(result.bottom).toBeCloseTo(1665, 2)
  })

  it('un solo valor mueve todo: con `bottom` 1600 todo sube exactamente 65 px', () => {
    const base = fade({}, 1665)
    const moved = fade({}, 1600)
    expect(moved.elements).toHaveLength(base.elements.length)
    expect(moved.top).toBeCloseTo(base.top - 65, 6)
    expect(moved.bottom).toBeCloseTo(base.bottom - 65, 6)
    moved.elements.forEach((el, index) => {
      const ref = base.elements[index]
      if (!ref || el.kind === 'logo' || el.kind === 'relief' || ref.kind === 'logo') return
      expect(el.kind).toBe(ref.kind)
      expect(el.y).toBeCloseTo(ref.y - 65, 6)
      expect(el.x).toBe(ref.x)
    })
  })

  it('un código largo se achica hasta no pisar el beneficio, sin bajar del mínimo', () => {
    const { elements } = fade({ code: 'ALEJANDRA-7K2Q' })
    const main = byRole(elements, 'bandMain')[0]
    const right = byRole(elements, 'bandRight')
    const rightWidth = Math.max(...right.map((t) => t.width))
    expect(main?.size).toBeLessThan(B.mainSize)
    expect(main?.size).toBeGreaterThanOrEqual(B.mainMinSize)
    expect((main?.width ?? Infinity) + B.gap).toBeLessThanOrEqual(WIDTH - rightWidth + 0.01)
  })

  it('sin código y con cuenta: «ESCRIBÍ A» y la cuenta, con el tamaño de cuenta', () => {
    const { elements } = fade({ code: null })
    expect(byRole(elements, 'bandLabel')[0]?.text).toBe('ESCRIBÍ A')
    expect(byRole(elements, 'bandMain')[0]?.text).toBe('@eltemplomdp')
    expect(byRole(elements, 'bandMain')[0]?.size).toBe(B.mainSizeNoCode)
    expect(byRole(elements, 'bandFoot')[0]?.text).toBe('Y vení a probar El Templo')
  })
})

describe('paleta ampliada (D-06) y constantes del relieve', () => {
  it('suma el durazno y el crema de la foto', () => {
    expect(YEAR_PALETTE.peach).toBe('#f3cfa8')
    expect(YEAR_PALETTE.photoCream).toBe('#f6f1e8')
    expect(YEAR_PALETTE.photoCreamSoft).toBe('rgba(246, 241, 232, .92)')
    expect(YEAR_PALETTE.photoRule).toBe('rgba(246, 241, 232, .6)')
  })

  it('las ocho entradas anteriores conservan su valor exacto', () => {
    expect(YEAR_PALETTE).toMatchObject({
      cream: '#f2ede5',
      ink: '#3d3732',
      dark: '#2e2a26',
      accent: '#96593a',
      tan: '#c9a57c',
      label: '#4d463f',
      aura: '#b08a35',
      creamSoft: 'rgba(242, 237, 229, .92)',
    })
  })

  it('ninguna entrada es azul (el canal azul no domina)', () => {
    for (const value of Object.values(YEAR_PALETTE)) {
      const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/.exec(value)
      const rgba = /^rgba\((\d+), (\d+), (\d+),/.exec(value)
      const parts = hex
        ? [hex[1], hex[2], hex[3]].map((h) => parseInt(h ?? '0', 16))
        : [rgba?.[1], rgba?.[2], rgba?.[3]].map((n) => Number(n))
      const [r = 0, g = 0, b = 0] = parts
      expect(b, value).toBeLessThanOrEqual(Math.max(r, g))
    }
  })

  it('las imágenes de relieve miden 1536 x 1024', () => {
    expect(RELIEF_IMAGE_ASPECT).toBeCloseTo(1024 / 1536, 10)
  })
})
