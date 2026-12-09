import { afterEach, describe, it, expect, vi } from 'vitest'
import type { FiguraElegida } from 'src/components/anatomy/anatomia'
import { drawFigure, figureFit, measureFigureBox } from '../figure-canvas'
import type { FigureBox } from '../figure-canvas'
import { PIECE } from '../piece-layout'

// Fase 223, plan 09: el encaje es puro y se prueba directo. El dibujo y la medición se prueban con
// un contexto 2D simulado, una `Path2D` falsa y un `document` mínimo (no hay navegador en vitest).

describe('figureFit', () => {
  it('con una caja de 100 x 200 el punto inferior derecho cae en (1020, 1464)', () => {
    const box: FigureBox = { x: 0, y: 0, width: 100, height: 200 }
    const fit = figureFit(box, { height: 336, right: 1020, bottom: 1464 })
    expect(fit.scale).toBeCloseTo(1.68, 9)
    expect(fit.width).toBeCloseTo(168, 9)
    expect((box.x + box.width) * fit.scale + fit.dx).toBeCloseTo(1020, 9)
    expect((box.y + box.height) * fit.scale + fit.dy).toBeCloseTo(1464, 9)
  })

  it('con una caja que no empieza en el origen lo mismo', () => {
    const box: FigureBox = { x: -37.5, y: 12, width: 100, height: 200 }
    const fit = figureFit(box, { height: 336, right: 1020, bottom: 1464 })
    expect(fit.scale).toBeCloseTo(1.68, 9)
    expect((box.x + box.width) * fit.scale + fit.dx).toBeCloseTo(1020, 9)
    expect((box.y + box.height) * fit.scale + fit.dy).toBeCloseTo(1464, 9)
    expect((box.y + box.height) * fit.scale + fit.dy - 336).toBeCloseTo(1128, 9)
  })

  it('con una caja de alto 0 la escala es 0 y nada es infinito ni NaN', () => {
    const fit = figureFit(
      { x: 5, y: 5, width: 50, height: 0 },
      { height: 336, right: 1020, bottom: 1464 },
    )
    expect(fit.scale).toBe(0)
    expect(fit.width).toBe(0)
    expect(Number.isFinite(fit.dx)).toBe(true)
    expect(Number.isFinite(fit.dy)).toBe(true)
  })

  it('un alto de destino de 0 o negativo no da escala negativa', () => {
    const box: FigureBox = { x: 0, y: 0, width: 100, height: 200 }
    expect(figureFit(box, { height: 0, right: 10, bottom: 10 }).scale).toBe(0)
    expect(figureFit(box, { height: -5, right: 10, bottom: 10 }).scale).toBe(0)
  })
})

interface Call {
  op: string
  fill?: unknown
  stroke?: unknown
  lineWidth?: number
  d?: string
}

function fakeCtx(): { ctx: CanvasRenderingContext2D; calls: Call[] } {
  const calls: Call[] = []
  const state = { fillStyle: '' as unknown, strokeStyle: '' as unknown, lineWidth: 1, lineJoin: '' }
  const ctx = {
    get fillStyle() {
      return state.fillStyle
    },
    set fillStyle(v: unknown) {
      state.fillStyle = v
    },
    get strokeStyle() {
      return state.strokeStyle
    },
    set strokeStyle(v: unknown) {
      state.strokeStyle = v
    },
    get lineWidth() {
      return state.lineWidth
    },
    set lineWidth(v: number) {
      state.lineWidth = v
    },
    get lineJoin() {
      return state.lineJoin
    },
    set lineJoin(v: string) {
      state.lineJoin = v
    },
    save: () => calls.push({ op: 'save' }),
    restore: () => calls.push({ op: 'restore' }),
    translate: () => calls.push({ op: 'translate' }),
    scale: () => calls.push({ op: 'scale' }),
    fill: (p: { d: string }) =>
      calls.push({ op: 'fill', fill: state.fillStyle, d: p.d, lineWidth: state.lineWidth }),
    stroke: (p: { d: string }) =>
      calls.push({ op: 'stroke', stroke: state.strokeStyle, d: p.d, lineWidth: state.lineWidth }),
  }
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls }
}

class FakePath2D {
  constructor(public d: string) {}
}

interface FakeSvgParts {
  removed: { count: number }
  restore: () => void
}

function stubDocument(
  bbox: () => { x: number; y: number; width: number; height: number },
): FakeSvgParts {
  const removed = { count: 0 }
  const fakeDoc = {
    createElementNS: (_ns: string, tag: string) => {
      const el = {
        tag,
        style: {} as Record<string, string>,
        setAttribute: () => undefined,
        appendChild: () => undefined,
        remove: () => {
          removed.count += 1
        },
        getBBox: bbox,
      }
      return el
    },
    body: { appendChild: () => undefined },
  }
  vi.stubGlobal('document', fakeDoc)
  return { removed, restore: () => vi.unstubAllGlobals() }
}

const FIGURE: FiguraElegida = {
  front: [
    { slug: 'head', p: [['M head', 0, 0, 0, 0]] },
    {
      slug: 'chest',
      p: [
        ['M chest1', 0, 0, 0, 0],
        ['M chest2', 0, 0, 0, 0],
      ],
    },
    { slug: 'abs', p: [['M abs', 0, 0, 0, 0]] },
  ],
  back: [{ slug: 'upper-back', p: [['M BACK-NO-SE-DIBUJA', 0, 0, 0, 0]] }],
  outline: ['M front-outline', 'M back-outline'],
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('measureFigureBox', () => {
  it('suma 2 de margen por lado y quita el svg del documento', () => {
    const doc = stubDocument(() => ({ x: 10, y: 20, width: 100, height: 300 }))
    const box = measureFigureBox('M medida-1')
    expect(box).toEqual({ x: 8, y: 18, width: 104, height: 304 })
    expect(doc.removed.count).toBe(1)
  })

  it('quita el svg aunque getBBox falle', () => {
    const doc = stubDocument(() => {
      throw new Error('no renderizado')
    })
    expect(() => measureFigureBox('M medida-falla')).toThrow('no renderizado')
    expect(doc.removed.count).toBe(1)
  })

  it('no mide dos veces el mismo contorno', () => {
    const bbox = vi.fn(() => ({ x: 0, y: 0, width: 10, height: 10 }))
    const doc = stubDocument(bbox)
    const a = measureFigureBox('M medida-cache')
    const b = measureFigureBox('M medida-cache')
    expect(b).toBe(a)
    expect(bbox).toHaveBeenCalledTimes(1)
    expect(doc.removed.count).toBe(1)
  })
})

describe('drawFigure', () => {
  function draw(lit: string[]): Call[] {
    vi.stubGlobal('Path2D', FakePath2D)
    stubDocument(() => ({ x: 0, y: 0, width: 100, height: 200 }))
    const { ctx, calls } = fakeCtx()
    drawFigure(ctx, { ...FIGURE, outline: ['M draw-outline', 'M x'] }, lit, {
      height: PIECE.figure.height,
      right: PIECE.figure.right,
      bottom: 1464,
    })
    return calls
  }

  it('dibuja solo el frente: nada de la espalda', () => {
    const calls = draw(['chest'])
    expect(calls.some((c) => c.d === 'M BACK-NO-SE-DIBUJA')).toBe(false)
    expect(calls.some((c) => c.d === 'M back-outline')).toBe(false)
  })

  it('resalta solo las zonas listadas, deja el resto como músculo y la cabeza como piel', () => {
    const calls = draw(['chest'])
    const fillOf = (d: string) => calls.find((c) => c.op === 'fill' && c.d === d)?.fill
    expect(fillOf('M chest1')).toBe(PIECE.figurePalette.lit)
    expect(fillOf('M chest2')).toBe(PIECE.figurePalette.lit)
    expect(fillOf('M abs')).toBe(PIECE.figurePalette.muscle)
    expect(fillOf('M head')).toBe(PIECE.figurePalette.base)
  })

  it('sin zonas listadas no resalta nada', () => {
    const calls = draw([])
    expect(calls.filter((c) => c.op === 'fill' && c.fill === PIECE.figurePalette.lit)).toHaveLength(
      0,
    )
  })

  it('una parte que no es músculo no se resalta aunque su slug venga en la lista', () => {
    const calls = draw(['head'])
    expect(calls.find((c) => c.op === 'fill' && c.d === 'M head')?.fill).toBe(
      PIECE.figurePalette.base,
    )
  })

  it('pinta contorno relleno, músculos con trazo fino y el contorno al final con trazo de 1.4', () => {
    const calls = draw(['chest'])
    const fills = calls.filter((c) => c.op === 'fill')
    expect(fills[0]).toMatchObject({ d: 'M draw-outline', fill: PIECE.figurePalette.base })
    const strokes = calls.filter((c) => c.op === 'stroke')
    expect(strokes[0]).toMatchObject({ lineWidth: 0.7, stroke: PIECE.figurePalette.outline })
    expect(strokes[strokes.length - 1]).toMatchObject({ d: 'M draw-outline', lineWidth: 1.4 })
  })

  it('abre y cierra el estado del contexto', () => {
    const calls = draw(['chest'])
    expect(calls[0]?.op).toBe('save')
    expect(calls[calls.length - 1]?.op).toBe('restore')
  })

  it('sin contorno no dibuja nada', () => {
    vi.stubGlobal('Path2D', FakePath2D)
    const { ctx, calls } = fakeCtx()
    drawFigure(ctx, { ...FIGURE, outline: ['', ''] }, [], {
      height: 336,
      right: 1020,
      bottom: 1464,
    })
    expect(calls).toHaveLength(0)
  })
})
