import { describe, expect, it } from 'vitest'
import { PIECE, layoutPiece, listedRoutes, litZonesOf, wrapSegments } from '../piece-layout'
import type { Measure } from '../piece-layout'
import type { CopySegment } from '../share-copy'
import type { PieceContent, PieceRoute, PieceSpec } from '../types'

/** Medida falsa: cada carácter ocupa `perChar` píxeles, sea cual sea la fuente. */
function measureAt(perChar: number): Measure {
  return (text) => text.length * perChar
}

const route = (label: string, zones: string[] = []): PieceRoute => ({ label, zones })

function content(over: Partial<PieceContent> = {}): PieceContent {
  return {
    kicker: 'Mi semana de entrenamiento',
    hero: { value: '4', unit: 'sesiones' },
    routes: [route('Fuerza', ['chest']), route('Piernas', ['quadriceps'])],
    messageLead: 'Mirá mi semana en El Templo.',
    ...over,
  }
}

function spec(
  over: { content?: Partial<PieceContent>; invite?: Partial<PieceSpec['invite']> } = {},
): PieceSpec {
  return {
    key: { kind: 'week', ref: 20261130 },
    content: content(over.content),
    invite: {
      code: 'FRANCO-MICELI',
      handle: 'eltemplomdp',
      accesses: 3,
      compact: false,
      ...over.invite,
    },
    auraOffer: null,
  }
}

const NO_LINE = { code: null, handle: null } as const

describe('listedRoutes', () => {
  it('recorta a 4 y respeta el orden recibido', () => {
    const routes = ['a', 'b', 'c', 'd', 'e', 'f'].map((l) => route(l))
    expect(listedRoutes(content({ routes })).map((r) => r.label)).toEqual(['a', 'b', 'c', 'd'])
  })

  it('con 3 rutas muestra las 3 y con 0 no muestra ninguna', () => {
    expect(listedRoutes(content({ routes: [route('a'), route('b'), route('c')] }))).toHaveLength(3)
    expect(listedRoutes(content({ routes: [] }))).toEqual([])
  })
})

describe('litZonesOf', () => {
  it('une las zonas de las rutas sin repetidos', () => {
    const routes = [route('a', ['chest', 'triceps']), route('b', ['triceps', 'abs'])]
    expect(litZonesOf(content({ routes }))).toEqual(['chest', 'triceps', 'abs'])
  })

  it('descarta lo que no es una zona conocida', () => {
    const routes = [route('a', ['chest', 'nariz', 'head', ''])]
    expect(litZonesOf(content({ routes }))).toEqual(['chest'])
  })

  it('con 6 rutas, las zonas de la quinta y la sexta no aparecen', () => {
    const routes = [
      route('a', ['chest']),
      route('b', ['biceps']),
      route('c', ['abs']),
      route('d', ['calves']),
      route('e', ['gluteal']),
      route('f', ['forearm']),
    ]
    const lit = litZonesOf(content({ routes }))
    expect(lit).toEqual(['chest', 'biceps', 'abs', 'calves'])
    expect(lit).not.toContain('gluteal')
    expect(lit).not.toContain('forearm')
  })
})

describe('wrapSegments', () => {
  const text = (t: string): CopySegment => ({ text: t, strong: false })
  const strong = (t: string): CopySegment => ({ text: t, strong: true })
  const flat = (lines: ReturnType<typeof wrapSegments>): string[] =>
    lines.map((line) => line.map((s) => s.text).join(''))

  it('con un ancho enorme devuelve un solo renglón', () => {
    const lines = wrapSegments(
      [text('Usá el código '), strong('A-B'), text(' en la app')],
      100000,
      measureAt(10),
    )
    expect(flat(lines)).toEqual(['Usá el código A-B en la app'])
  })

  it('con un ancho chico corta entre palabras y conserva todo el texto', () => {
    const lines = wrapSegments([text('uno dos tres cuatro cinco')], 90, measureAt(10))
    expect(flat(lines)).toEqual(['uno dos', 'tres', 'cuatro', 'cinco'])
    for (const line of lines) {
      expect(line.reduce((sum, s) => sum + s.width, 0)).toBeLessThanOrEqual(90)
    }
  })

  it('nunca parte un tramo destacado', () => {
    const lines = wrapSegments(
      [text('Usá el código '), strong('FRANCO-MICELI'), text(' en la app')],
      150,
      measureAt(10),
    )
    const pieces = lines.flat().filter((s) => s.strong)
    expect(pieces.map((s) => s.text)).toEqual(['FRANCO-MICELI'])
  })

  it('un destacado más ancho que el renglón queda solo y no entra en bucle', () => {
    const lines = wrapSegments(
      [text('Usá el código '), strong('UN-CODIGO-LARGUISIMO'), text(' en la app')],
      100,
      measureAt(10),
    )
    const own = lines.find((line) => line.some((s) => s.strong))
    expect(own).toBeDefined()
    expect(own?.map((s) => s.text).join('')).toBe('UN-CODIGO-LARGUISIMO')
    expect(flat(lines).join(' ')).toBe('Usá el código UN-CODIGO-LARGUISIMO en la app')
  })

  it('no deja espacios al principio ni al final de un renglón', () => {
    const lines = wrapSegments([text('uno dos tres cuatro cinco seis')], 100, measureAt(10))
    for (const line of flat(lines)) {
      expect(line).toBe(line.trim())
    }
  })

  it('sin tramos devuelve sin renglones', () => {
    expect(wrapSegments([], 960, measureAt(10))).toEqual([])
  })
})

describe('layoutPiece', () => {
  // 5 px por carácter: la línea de invitación completa entra en un renglón de 960.
  const oneLine = measureAt(5)
  // 25 px por carácter: la misma línea necesita 3 renglones.
  const threeLines = measureAt(25)

  it('con rutas y línea de un renglón: línea en 1650 y bloque de datos en 1470', () => {
    const layout = layoutPiece(spec(), oneLine)
    expect(layout.cta).not.toBeNull()
    expect(layout.cta?.lines).toHaveLength(1)
    expect(layout.cta?.bottom).toBe(1650)
    expect(layout.data.bottom).toBe(1470)
  })

  it('con una línea de 3 renglones el bloque de datos sube 51 px sobre el tope de la línea', () => {
    const layout = layoutPiece(spec(), threeLines)
    expect(layout.cta?.lines).toHaveLength(3)
    expect(layout.cta?.bottom).toBe(1650)
    expect(layout.data.bottom).toBeLessThan(1470)
    expect(layout.data.bottom).toBe((layout.cta?.top ?? 0) - 51)
    expect(layout.cta?.ruleY).toBe(layout.cta?.top)
  })

  it('sin código ni cuenta no hay línea y el bloque queda en 1470', () => {
    const layout = layoutPiece(spec({ invite: NO_LINE }), oneLine)
    expect(layout.cta).toBeNull()
    expect(layout.data.bottom).toBe(1470)
  })

  it('con código y sin cuenta la línea existe y no nombra una cuenta', () => {
    const layout = layoutPiece(spec({ invite: { handle: null } }), oneLine)
    const text =
      layout.cta?.lines
        .flat()
        .map((s) => s.text)
        .join('') ?? ''
    expect(text).toContain('FRANCO-MICELI')
    expect(text).not.toMatch(/@|undefined/)
  })

  it('sin rutas usa el número grande, sin figura y con límite derecho en 1020', () => {
    const layout = layoutPiece(
      spec({ content: { routes: [], hero: { value: '3', unit: 'sesiones\ngratis\nde prueba' } } }),
      oneLine,
    )
    expect(layout.hero.variant).toBe('big')
    expect(layout.hero.numberSize).toBe(354)
    expect(layout.hero.unitLines).toEqual(['sesiones', 'gratis', 'de prueba'])
    expect(layout.figure).toBeNull()
    expect(layout.routes).toBeNull()
    expect(layout.data.right).toBe(1020)
  })

  it('con rutas hay figura, límite derecho en 768 y base 6 px sobre el bloque', () => {
    const layout = layoutPiece(spec(), oneLine)
    expect(layout.hero.variant).toBe('compact')
    expect(layout.hero.numberSize).toBe(264)
    expect(layout.data.right).toBe(768)
    expect(layout.figure).not.toBeNull()
    expect(layout.figure?.height).toBe(336)
    expect(layout.figure?.right).toBe(1020)
    expect(layout.figure?.bottom).toBe(layout.data.bottom - 6)
  })

  it('la figura acompaña al bloque cuando este sube', () => {
    const layout = layoutPiece(spec(), threeLines)
    expect(layout.figure?.bottom).toBe(layout.data.bottom - 6)
  })

  it('las zonas resaltadas salen solo de las rutas listadas', () => {
    const routes = ['a', 'b', 'c', 'd', 'e'].map((l, i) =>
      route(l, [['chest', 'biceps', 'abs', 'calves', 'gluteal'][i] ?? 'chest']),
    )
    const layout = layoutPiece(spec({ content: { routes } }), oneLine)
    expect(layout.figure?.lit).toEqual(['chest', 'biceps', 'abs', 'calves'])
  })

  it('el rótulo de rutas es CON MAYOR INTENSIDAD y los nombres van unidos por " · "', () => {
    const layout = layoutPiece(
      spec({ content: { routes: [route('Fuerza'), route('Piernas'), route('Core')] } }),
      oneLine,
    )
    expect(layout.routes?.label).toBe('CON MAYOR INTENSIDAD')
    expect(layout.routes?.lines.join(' ')).toBe('Fuerza · Piernas · Core')
  })

  it('con más de 4 rutas lista solo las primeras 4', () => {
    const routes = ['A1', 'B2', 'C3', 'D4', 'E5'].map((l) => route(l))
    const layout = layoutPiece(spec({ content: { routes } }), oneLine)
    expect(layout.routes?.lines.join(' ')).toBe('A1 · B2 · C3 · D4')
  })

  it('los nombres de rutas se reparten en renglones dentro del bloque', () => {
    const routes = ['Fuerza total', 'Piernas y glúteos', 'Core profundo', 'Espalda alta'].map((l) =>
      route(l),
    )
    const layout = layoutPiece(spec({ content: { routes } }), measureAt(20))
    expect(layout.routes?.lines.length ?? 0).toBeGreaterThan(1)
    for (const line of layout.routes?.lines ?? []) {
      expect(line.length * 20).toBeLessThanOrEqual(768 - 60)
    }
  })

  it('el rótulo sale en mayúsculas', () => {
    expect(layoutPiece(spec(), oneLine).kicker.text).toBe('MI SEMANA DE ENTRENAMIENTO')
  })

  it('ningún elemento calculado queda fuera del lienzo', () => {
    for (const measure of [oneLine, threeLines]) {
      for (const s of [spec(), spec({ content: { routes: [] } }), spec({ invite: NO_LINE })]) {
        const layout = layoutPiece(s, measure)
        const { width, height } = PIECE.canvas
        expect(layout.data.left).toBeGreaterThanOrEqual(0)
        expect(layout.data.right).toBeLessThanOrEqual(width)
        expect(layout.data.bottom).toBeGreaterThan(0)
        expect(layout.data.bottom).toBeLessThanOrEqual(height)
        if (layout.cta) {
          expect(layout.cta.top).toBeGreaterThan(0)
          expect(layout.cta.bottom).toBeLessThanOrEqual(height)
          for (const line of layout.cta.lines) {
            const lineWidth = line.reduce((sum, seg) => sum + seg.width, 0)
            expect(PIECE.cta.left + lineWidth).toBeLessThanOrEqual(width)
          }
        }
        if (layout.figure) {
          expect(layout.figure.right).toBeLessThanOrEqual(width)
          expect(layout.figure.bottom).toBeLessThanOrEqual(height)
          expect(layout.figure.bottom - layout.figure.height).toBeGreaterThanOrEqual(0)
        }
      }
    }
  })
})

describe('PIECE', () => {
  it('guarda las medidas del sketch 055 en el lienzo de 1080 x 1920', () => {
    expect(PIECE.canvas).toEqual({ width: 1080, height: 1920 })
    expect(PIECE.logo).toMatchObject({ x: 60, y: 210, width: 336 })
    expect(PIECE.data).toMatchObject({
      left: 60,
      rightWithFigure: 768,
      rightFull: 1020,
      bottom: 1470,
    })
    expect(PIECE.cta.bottom).toBe(1650)
    expect(PIECE.figure.height).toBe(336)
    expect(PIECE.heroCompact.numberSize).toBe(264)
    expect(PIECE.heroBig.numberSize).toBe(354)
    expect(PIECE.kicker.color).toBe('#f3c9ae')
  })

  it('la paleta es cálida: ningún color tiene más azul que rojo', () => {
    const json = JSON.stringify(PIECE)
    const triples: number[][] = []
    for (const m of json.matchAll(/#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})\b/gi)) {
      triples.push([m[1], m[2], m[3]].map((h) => parseInt(h ?? '0', 16)))
    }
    for (const m of json.matchAll(/rgba?\((\d+),\s*(\d+),\s*(\d+)/g)) {
      triples.push([m[1], m[2], m[3]].map((n) => Number(n)))
    }
    expect(triples.length).toBeGreaterThan(5)
    for (const [r, , b] of triples) {
      expect(b ?? 0).toBeLessThanOrEqual(r ?? 0)
    }
  })
})
