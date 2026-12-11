import { describe, expect, it } from 'vitest'
import { wrapSegments } from '../text-wrap'
import type { Measure, WrapStyle } from '../text-wrap'

// Fase 225.1, plan 07: los casos de `wrapSegments` que antes vivían en el test del layout de la
// 223 (que se borra). El reparto en renglones lo usan las tarjetas del año y la pieza nueva.

/** Medida falsa: cada carácter ocupa `perChar` píxeles, sea cual sea la fuente. */
function measureAt(perChar: number): Measure {
  return (text) => text.length * perChar
}

interface Segment {
  text: string
  strong: boolean
}

const STYLE: WrapStyle = {
  font: '400 30px Geologica',
  letterSpacingEm: 0,
  strongFont: '800 30px Geologica',
  strongLetterSpacingEm: 0.05,
}

const text = (t: string): Segment => ({ text: t, strong: false })
const strong = (t: string): Segment => ({ text: t, strong: true })
const flat = (lines: ReturnType<typeof wrapSegments>): string[] =>
  lines.map((line) => line.map((s) => s.text).join(''))

describe('wrapSegments', () => {
  it('con un ancho enorme devuelve un solo renglón', () => {
    const lines = wrapSegments(
      [text('Usá el código '), strong('A-B'), text(' en la app')],
      100000,
      measureAt(10),
      STYLE,
    )
    expect(flat(lines)).toEqual(['Usá el código A-B en la app'])
  })

  it('con un ancho chico corta entre palabras y conserva todo el texto', () => {
    const lines = wrapSegments([text('uno dos tres cuatro cinco')], 90, measureAt(10), STYLE)
    expect(flat(lines)).toEqual(['uno dos', 'tres', 'cuatro', 'cinco'])
    for (const line of lines) {
      expect(line.reduce((sum, s) => sum + s.width, 0)).toBeLessThanOrEqual(90)
    }
  })

  it('nunca parte un tramo destacado', () => {
    const lines = wrapSegments(
      [text('Usá el código '), strong('FRAN-7K2Q'), text(' en la app')],
      150,
      measureAt(10),
      STYLE,
    )
    const pieces = lines.flat().filter((s) => s.strong)
    expect(pieces.map((s) => s.text)).toEqual(['FRAN-7K2Q'])
  })

  it('un destacado más ancho que el renglón queda solo y no entra en bucle', () => {
    const lines = wrapSegments(
      [text('Usá el código '), strong('UN-CODIGO-LARGUISIMO'), text(' en la app')],
      100,
      measureAt(10),
      STYLE,
    )
    const own = lines.find((line) => line.some((s) => s.strong))
    expect(own).toBeDefined()
    expect(own?.map((s) => s.text).join('')).toBe('UN-CODIGO-LARGUISIMO')
    expect(flat(lines).join(' ')).toBe('Usá el código UN-CODIGO-LARGUISIMO en la app')
  })

  it('no deja espacios al principio ni al final de un renglón', () => {
    const lines = wrapSegments([text('uno dos tres cuatro cinco seis')], 100, measureAt(10), STYLE)
    for (const line of flat(lines)) {
      expect(line).toBe(line.trim())
    }
  })

  it('sin tramos devuelve sin renglones', () => {
    expect(wrapSegments([], 960, measureAt(10), STYLE)).toEqual([])
  })

  it('mide cada tramo con la fuente y el espaciado de su clase', () => {
    const asked: [string, string, number][] = []
    const spy: Measure = (t, font, spacing) => {
      asked.push([t, font, spacing])
      return t.length * 10
    }
    wrapSegments([text('Usá '), strong('AB-7K2Q')], 100000, spy, STYLE)
    expect(asked).toContainEqual(['AB-7K2Q', STYLE.strongFont, STYLE.strongLetterSpacingEm])
    expect(asked).toContainEqual(['Usá', STYLE.font, STYLE.letterSpacingEm])
  })

  it('el ancho de cada tramo del renglón sale de la medida inyectada', () => {
    const lines = wrapSegments(
      [text('Usá el código '), strong('AB-7K2Q')],
      100000,
      measureAt(10),
      STYLE,
    )
    const only = lines[0] ?? []
    expect(only.map((s) => s.width)).toEqual(only.map((s) => s.text.length * 10))
  })

  it('un tramo destacado pegado a una coma no se separa de ella', () => {
    const lines = wrapSegments(
      [strong('FRAN-7K2Q'), text(', y listo')],
      100000,
      measureAt(10),
      STYLE,
    )
    expect(flat(lines)).toEqual(['FRAN-7K2Q, y listo'])
  })
})
