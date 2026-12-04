import { describe, it, expect } from 'vitest'
import {
  COMIENZO_CARD_SKELETON_PX,
  buildComienzoCardView,
  comienzoCardVisible,
  type ComienzoColumnState,
} from 'src/utils/comienzo-view'
import { COMIENZO_CARD_COPY, COMIENZO_STEP_TEXTS } from 'src/modules/guia/comienzo-content'
import type { ComienzoState } from 'src/types/comienzo'

// Fase 222.1 (plan 08, D-02, D-03, D-10, DP-9): el modelo de vista de la tarjeta "El comienzo". Los estados
// se arman a mano, como las capturas de la variante D del sketch 052.

function state(overrides: Partial<ComienzoState> = {}): ComienzoState {
  return {
    eligible: true,
    readCount: 0,
    current: 1,
    currentReady: true,
    completed: false,
    closed: false,
    auraAmount: 20,
    ...overrides,
  }
}

const RECIEN_PAGO = state()
const PASO_IV = state({ readCount: 3, current: 4 })
const ESPERANDO = state({ readCount: 4, current: 5, currentReady: false })
const TERMINADO = state({
  readCount: 7,
  current: null,
  currentReady: false,
  completed: true,
})

function columnStates(s: ComienzoState): ComienzoColumnState[] {
  return buildComienzoCardView(s)!.columns.map((c) => c.state)
}

describe('comienzoCardVisible y null', () => {
  it('null o no elegible: no se dibuja', () => {
    expect(buildComienzoCardView(null)).toBeNull()
    expect(comienzoCardVisible(null)).toBe(false)
    const noElegible = state({ eligible: false })
    expect(buildComienzoCardView(noElegible)).toBeNull()
    expect(comienzoCardVisible(noElegible)).toBe(false)
  })

  it('elegible con el cierre ya visto: no se dibuja', () => {
    const cerrado = { ...TERMINADO, closed: true }
    expect(buildComienzoCardView(cerrado)).toBeNull()
    expect(comienzoCardVisible(cerrado)).toBe(false)
  })

  it('elegible sin cerrar: se dibuja', () => {
    expect(comienzoCardVisible(RECIEN_PAGO)).toBe(true)
    expect(comienzoCardVisible(TERMINADO)).toBe(true)
  })
})

describe('buildComienzoCardView: recién pagó (paso I listo)', () => {
  const view = buildComienzoCardView(RECIEN_PAGO)!

  it('la columna I es "hoy" y las demás faltan', () => {
    expect(columnStates(RECIEN_PAGO)).toEqual([
      'hoy',
      'falta',
      'falta',
      'falta',
      'falta',
      'falta',
      'falta',
    ])
  })

  it('el panel está listo con el paso I y la línea de la tabla', () => {
    expect(view.panel).toEqual({
      kind: 'listo',
      section: 1,
      step: 'PASO I · DE VII',
      stepAria: 'Paso 1 de 7',
      title: 'Tu app',
      line: COMIENZO_STEP_TEXTS[1].line,
      action: 'Leer',
    })
  })

  it('encabezado y subtítulo (D-01)', () => {
    expect(view.header).toBe('Tu camino empieza acá')
    expect(view.subtitle).toBe('Conceptos para entrenar en El Templo')
  })
})

describe('buildComienzoCardView: paso IV listo', () => {
  it('1 a 3 leídas, la 4 hoy, 5 a 7 faltan', () => {
    expect(columnStates(PASO_IV)).toEqual([
      'leida',
      'leida',
      'leida',
      'hoy',
      'falta',
      'falta',
      'falta',
    ])
  })

  it('el panel dice PASO IV y Niveles y rutas', () => {
    const panel = buildComienzoCardView(PASO_IV)!.panel
    expect(panel.kind).toBe('listo')
    if (panel.kind !== 'listo') return
    expect(panel.step).toBe('PASO IV · DE VII')
    expect(panel.stepAria).toBe('Paso 4 de 7')
    expect(panel.title).toBe('Niveles y rutas')
    expect(panel.line).toBe(COMIENZO_STEP_TEXTS[4].line)
  })
})

describe('buildComienzoCardView: esperando la próxima clase', () => {
  it('1 a 4 leídas y ninguna "hoy": la pendiente espera', () => {
    expect(columnStates(ESPERANDO)).toEqual([
      'leida',
      'leida',
      'leida',
      'leida',
      'falta',
      'falta',
      'falta',
    ])
  })

  it('el panel espera con el título y la línea de la apertura', () => {
    expect(buildComienzoCardView(ESPERANDO)!.panel).toEqual({
      kind: 'esperando',
      section: 5,
      step: 'PASO V · DE VII',
      stepAria: 'Paso 5 de 7',
      title: 'Los formatos',
      line: 'Se abre después de tu próxima clase.',
    })
  })
})

describe('buildComienzoCardView: terminado', () => {
  const view = buildComienzoCardView(TERMINADO)!

  it('las siete leídas', () => {
    expect(columnStates(TERMINADO)).toEqual(Array(7).fill('leida'))
  })

  it('el panel de cierre con el Aura del servidor', () => {
    expect(view.panel).toEqual({
      kind: 'terminado',
      kicker: 'EL TEMPLO ESTÁ EN PIE',
      title: 'Ya sabés lo básico',
      aura: 'Sumaste +20 de Aura.',
      tail: 'Todo queda en el Oráculo para volver a leer.',
    })
  })

  it('la etiqueta lleva la marca de hecho', () => {
    expect(view.tag?.done).toBe(true)
  })

  it('la etiqueta no está marcada antes de terminar', () => {
    expect(buildComienzoCardView(PASO_IV)!.tag?.done).toBe(false)
  })
})

describe('buildComienzoCardView: la etiqueta del Aura (D-10)', () => {
  it('222.1-12: +20 con el símbolo del Aura (✦, no la palabra) y su texto para el lector de pantalla', () => {
    expect(buildComienzoCardView(RECIEN_PAGO)!.tag).toEqual({
      text: '+20',
      spark: '✦',
      done: false,
      ariaLabel: '+20 de Aura al terminar',
    })
  })

  it('ya terminada, el lector de pantalla no dice "al terminar" (IN-01)', () => {
    const tag = buildComienzoCardView(TERMINADO)!.tag
    expect(tag?.ariaLabel).toBe('Sumaste +20 de Aura')
    expect(tag?.ariaLabel).not.toContain('al terminar')
  })

  it('el número sale del servidor: auraAmount 25 da +25 en la etiqueta y en el cierre', () => {
    const tag = buildComienzoCardView(state({ auraAmount: 25 }))!.tag
    expect(tag?.text).toBe('+25')
    expect(tag?.ariaLabel).toBe('+25 de Aura al terminar')
    const fin = buildComienzoCardView({ ...TERMINADO, auraAmount: 25 })!.panel
    expect(fin.kind === 'terminado' && fin.aura).toBe('Sumaste +25 de Aura.')
  })

  it('auraAmount null: sin etiqueta y, al terminar, sin línea de Aura', () => {
    expect(buildComienzoCardView(state({ auraAmount: null }))!.tag).toBeNull()
    const fin = buildComienzoCardView({ ...TERMINADO, auraAmount: null })!
    expect(fin.tag).toBeNull()
    expect(fin.panel.kind === 'terminado' && fin.panel.aura).toBeNull()
    expect(fin.panel.kind === 'terminado' && fin.panel.tail).toBe(COMIENZO_CARD_COPY.finaleTail)
  })
})

describe('buildComienzoCardView: las siete columnas (DP-9)', () => {
  it('siempre 7, con su romano', () => {
    for (const s of [RECIEN_PAGO, PASO_IV, ESPERANDO, TERMINADO]) {
      const cols = buildComienzoCardView(s)!.columns
      expect(cols).toHaveLength(7)
      expect(cols.map((c) => c.roman)).toEqual(['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'])
      expect(cols.map((c) => c.number)).toEqual([1, 2, 3, 4, 5, 6, 7])
    }
  })

  it('cada columna se lee "Paso N de 7, estado"', () => {
    const cols = buildComienzoCardView(PASO_IV)!.columns
    expect(cols[1].ariaLabel).toBe('Paso 2 de 7, leído')
    expect(cols[3].ariaLabel).toBe('Paso 4 de 7, disponible')
    expect(cols[5].ariaLabel).toBe('Paso 6 de 7, bloqueado')
  })

  it('la pendiente que espera se lee "bloqueado"', () => {
    expect(buildComienzoCardView(ESPERANDO)!.columns[4].ariaLabel).toBe('Paso 5 de 7, bloqueado')
  })

  it('ninguna etiqueta de lector de pantalla nombra una posición de tabla', () => {
    const text = JSON.stringify(buildComienzoCardView(TERMINADO))
    expect(text).not.toContain(['ran', 'king'].join(''))
  })
})

describe('buildComienzoCardView: estados defensivos', () => {
  it('sin completar y sin sección pendiente: no se dibuja (no se inventa un paso)', () => {
    expect(buildComienzoCardView(state({ readCount: 2, current: null }))).toBeNull()
  })
})

describe('COMIENZO_CARD_SKELETON_PX', () => {
  it('274 px: lo medido en el sketch 054 a 390 px (273,5 con el paso listo, 274,5 con el cierre); el +23 de la 222.1-11 se deshizo (222.1-12)', () => {
    expect(COMIENZO_CARD_SKELETON_PX).toBe(274)
  })
})
