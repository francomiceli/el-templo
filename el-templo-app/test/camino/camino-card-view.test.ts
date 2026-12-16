import { describe, it, expect } from 'vitest'
import {
  CAMINO_CARD_SKELETON_PX,
  buildCaminoCardView,
  pickMiTemploCaminoCard,
  type CaminoCardChoiceInput,
} from 'src/utils/camino-card-view'
import { CAMINO_CARD_COPY, caminoChapter } from 'src/modules/camino/camino-content'
import type { CaminoCardKind, CaminoState, CaminoStepStatus } from 'src/types/camino'

// Fase 228, plan 19 (T-07, P-03, P-13, F-02, F8, REQ-09, REQ-10): la vista pura de la tarjeta de Tu camino y la
// elección entre la tarjeta nueva, la vieja (El comienzo) y ninguna. Los estados se arman a mano, sin fechas.

const C = 'completado'
const S = 'salteado'
const D = 'disponible'
const B = 'bloqueado'

/** Un estado del servidor con los siete pasos en el orden dado (rellena con bloqueado hasta siete). */
function stateWith(statuses: CaminoStepStatus[], over: Partial<CaminoState> = {}): CaminoState {
  const full: CaminoStepStatus[] = [...statuses]
  while (full.length < 7) full.push(B)
  const completedCount = full.filter((s) => s === C).length
  return {
    eligible: true,
    mode: 'nuevo',
    on: true,
    card: 'pingpong',
    steps: full.map((status, i) => ({ step: i + 1, status })),
    completedCount,
    completed: completedCount === 7,
    goal: null,
    aura: { firstStep: 1, complete: 5 },
    auraAwarded: 0,
    ...over,
  }
}

function mustView(state: CaminoState) {
  const view = buildCaminoCardView(state)
  expect(view).not.toBeNull()
  return view!
}

describe('buildCaminoCardView: cuándo no se dibuja', () => {
  it('sin estado: null', () => {
    expect(buildCaminoCardView(null)).toBeNull()
  })

  it.each<CaminoCardKind>(['viejo', 'none'])('card %s: null', (card) => {
    expect(buildCaminoCardView(stateWith([D], { card }))).toBeNull()
  })

  it('los siete completos, aunque el servidor diga pingpong: null (doble defensa)', () => {
    expect(buildCaminoCardView(stateWith([C, C, C, C, C, C, C]))).toBeNull()
  })

  it('un paso de más (ocho pasos) también es forma rara: null', () => {
    const base = stateWith([S, D])
    expect(
      buildCaminoCardView({ ...base, steps: [...base.steps, { step: 8, status: 'bloqueado' }] }),
    ).toBeNull()
  })

  it('forma rara: menos de siete pasos, paso repetido, estado desconocido o pasos que no son lista: null', () => {
    const base = stateWith([S, D])
    expect(buildCaminoCardView({ ...base, steps: base.steps.slice(0, 6) })).toBeNull()
    expect(
      buildCaminoCardView({
        ...base,
        steps: base.steps.map((s) => (s.step === 7 ? { ...s, step: 6 } : s)),
      }),
    ).toBeNull()
    expect(
      buildCaminoCardView({
        ...base,
        steps: base.steps.map((s) =>
          s.step === 3 ? { ...s, status: 'quizas' as unknown as CaminoStepStatus } : s,
        ),
      }),
    ).toBeNull()
    expect(
      buildCaminoCardView({ ...base, steps: null as unknown as CaminoState['steps'] }),
    ).toBeNull()
  })
})

describe('buildCaminoCardView: las siete columnas', () => {
  it('siempre siete, con romano I a VII y el estado igual al del paso', () => {
    const view = mustView(stateWith([C, S, D, B, B, B, B]))
    expect(view.columns.map((c) => c.roman)).toEqual(['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'])
    expect(view.columns.map((c) => c.step)).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(view.columns.map((c) => c.state)).toEqual([C, S, D, B, B, B, B])
  })

  it('las columnas salen en orden de paso aunque el servidor las mande desordenadas', () => {
    const base = stateWith([C, S, D, B, B, B, B])
    const view = mustView({ ...base, steps: [...base.steps].reverse() })
    expect(view.columns.map((c) => c.state)).toEqual([C, S, D, B, B, B, B])
  })

  it('cada columna se lee «Paso N de 7, estado» con la palabra del estado', () => {
    const view = mustView(stateWith([C, S, D, B, B, B, B]))
    expect(view.columns[0]!.ariaLabel).toBe(
      CAMINO_CARD_COPY.columnAria(1, CAMINO_CARD_COPY.stateWord.completado),
    )
    expect(view.columns[1]!.ariaLabel).toBe('Paso 2 de 7, ' + CAMINO_CARD_COPY.stateWord.salteado)
    expect(view.columns[2]!.ariaLabel).toContain('Paso 3 de 7')
    expect(view.columns[3]!.ariaLabel).toContain(CAMINO_CARD_COPY.stateWord.bloqueado)
  })
})

describe('buildCaminoCardView: el panel (P-13, F-02)', () => {
  it('I salteado y II disponible: ofrece el I y lista el II', () => {
    const view = mustView(stateWith([S, D]))
    expect(view.panel.kind).toBe('listo')
    if (view.panel.kind !== 'listo') return
    expect(view.panel.step).toBe(1)
    expect(view.panel.roman).toBe('I')
    expect(view.panel.title).toBe(caminoChapter(1)!.title)
    expect(view.panel.others.map((o) => o.step)).toEqual([2])
    expect(view.panel.others[0]!.status).toBe(D)
    expect(view.panel.others[0]!.title).toBe(caminoChapter(2)!.title)
  })

  it('II salteado, III y IV disponibles: ofrece el II y lista III y IV en ese orden', () => {
    const view = mustView(stateWith([C, S, D, D]))
    if (view.panel.kind !== 'listo') throw new Error('se esperaba listo')
    expect(view.panel.step).toBe(2)
    expect(view.panel.others.map((o) => o.step)).toEqual([3, 4])
  })

  it('gana el número más bajo aunque sea disponible y el salteado sea de número mayor', () => {
    const view = mustView(stateWith([C, C, D, B, S]))
    if (view.panel.kind !== 'listo') throw new Error('se esperaba listo')
    expect(view.panel.step).toBe(3)
    expect(view.panel.others.map((o) => o.step)).toEqual([5])
    expect(view.panel.others[0]!.status).toBe(S)
  })

  it('un solo paso disponible: sin lista de otros', () => {
    const view = mustView(stateWith([C, C, D]))
    if (view.panel.kind !== 'listo') throw new Error('se esperaba listo')
    expect(view.panel.step).toBe(3)
    expect(view.panel.others).toEqual([])
    expect(view.panel.action).toBe(CAMINO_CARD_COPY.actionListo)
  })

  it('el paso ofrecido se lee «Paso N de 7»', () => {
    const view = mustView(stateWith([C, C, D]))
    if (view.panel.kind !== 'listo') throw new Error('se esperaba listo')
    expect(view.panel.stepAria).toBe(CAMINO_CARD_COPY.stepAria(3))
  })

  it('ninguno disponible ni salteado: espera con el primer bloqueado, sin número de clases', () => {
    const view = mustView(stateWith([C, C, C]))
    expect(view.panel.kind).toBe('esperando')
    if (view.panel.kind !== 'esperando') return
    expect(view.panel.step).toBe(4)
    expect(view.panel.roman).toBe('IV')
    expect(view.panel.title).toBe(caminoChapter(4)!.title)
    expect(view.panel.line).toBe(CAMINO_CARD_COPY.waitingLine)
  })

  it('el panel solo usa los pasos salteados y disponibles aunque haya bloqueados en el medio', () => {
    const view = mustView(stateWith([D, B, S, B, B, B, B]))
    if (view.panel.kind !== 'listo') throw new Error('se esperaba listo')
    expect(view.panel.step).toBe(1)
    expect(view.panel.others.map((o) => o.step)).toEqual([3])
  })
})

describe('buildCaminoCardView: encabezado y Aura', () => {
  it('encabezado y subtítulo salen del contenido', () => {
    const view = mustView(stateWith([D]))
    expect(view.header).toBe(CAMINO_CARD_COPY.header)
    expect(view.subtitle).toBe(CAMINO_CARD_COPY.subtitle)
  })

  it('con Aura al completar los siete: etiqueta con el número del servidor', () => {
    // Desde el plan 228-30 el servidor manda 1 por ping pong y 5 por los siete: la tarjeta dice +5, no +20.
    const view = mustView(stateWith([D], { aura: { firstStep: 1, complete: 5 } }))
    expect(view.tag?.text).toBe('+5')
    expect(view.tag?.ariaLabel).toBe(CAMINO_CARD_COPY.tagAura(5).ariaLabel)
    const otra = mustView(stateWith([D], { aura: { firstStep: 1, complete: 35 } }))
    expect(otra.tag?.text).toBe('+35')
  })

  it('sin Aura (null): sin etiqueta', () => {
    const view = mustView(stateWith([D], { aura: { firstStep: null, complete: null } }))
    expect(view.tag).toBeNull()
  })
})

describe('buildCaminoCardView: nada de mínimos ni reglas internas (d)', () => {
  const casos: [string, CaminoState][] = [
    ['recién llegado', stateWith([D])],
    ['con salteados', stateWith([S, D, D])],
    ['esperando', stateWith([C, C, C])],
    ['casi terminado', stateWith([C, C, C, C, C, C, D])],
  ]
  it.each(casos)('%s: ningún texto lleva «N clases»', (_nombre, state) => {
    const json = JSON.stringify(buildCaminoCardView(state))
    expect(json).not.toMatch(/\b\d+ clases?\b/)
    expect(json.toLowerCase()).not.toMatch(/te faltan|mínimo/)
  })

  it('los textos de la tarjeta tampoco hablan de cantidades de clases', () => {
    expect(JSON.stringify(CAMINO_CARD_COPY.stateWord)).not.toMatch(/\d/)
    expect(CAMINO_CARD_COPY.waitingLine).not.toMatch(/\d/)
  })
})

describe('CAMINO_CARD_SKELETON_PX', () => {
  it('es un alto positivo entero para el esqueleto', () => {
    expect(Number.isInteger(CAMINO_CARD_SKELETON_PX)).toBe(true)
    expect(CAMINO_CARD_SKELETON_PX).toBeGreaterThan(100)
  })
})

describe('pickMiTemploCaminoCard: la tabla', () => {
  function pick(over: Partial<CaminoCardChoiceInput>) {
    return pickMiTemploCaminoCard({
      caminoState: null,
      caminoLoaded: true,
      caminoOk: true,
      entryMode: 'viejo',
      comienzoVisible: false,
      ...over,
    })
  }

  it.each(['nuevo', 'viejo', 'desconocido'] as const)(
    'card pingpong con modo %s: la tarjeta nueva, haya o no tarjeta vieja',
    (entryMode) => {
      const caminoState = stateWith([D])
      expect(pick({ caminoState, entryMode, comienzoVisible: false })).toBe('camino')
      expect(pick({ caminoState, entryMode, comienzoVisible: true })).toBe('camino')
    },
  )

  it.each(['nuevo', 'viejo', 'desconocido'] as const)(
    'card none con modo %s: nada, ni siquiera la vieja',
    (entryMode) => {
      const caminoState = stateWith([D], { card: 'none' })
      expect(pick({ caminoState, entryMode, comienzoVisible: true })).toBe('none')
    },
  )

  it.each(['nuevo', 'viejo', 'desconocido'] as const)(
    'card viejo con modo %s: la tarjeta vieja si es visible, si no nada',
    (entryMode) => {
      const caminoState = stateWith([D], { card: 'viejo' })
      expect(pick({ caminoState, entryMode, comienzoVisible: true })).toBe('comienzo')
      expect(pick({ caminoState, entryMode, comienzoVisible: false })).toBe('none')
    },
  )

  it('estado null, todavía sin cargar, modo nuevo: pendiente (no se decide)', () => {
    expect(
      pick({ caminoState: null, caminoLoaded: false, caminoOk: null, entryMode: 'nuevo' }),
    ).toBe('pending')
    expect(
      pick({
        caminoState: null,
        caminoLoaded: false,
        caminoOk: null,
        entryMode: 'nuevo',
        comienzoVisible: true,
      }),
    ).toBe('pending')
  })

  it('estado null y cargado (falló o API vieja), modo nuevo: nada, nunca la vieja (F8)', () => {
    expect(
      pick({ caminoState: null, caminoOk: false, entryMode: 'nuevo', comienzoVisible: true }),
    ).toBe('none')
    expect(
      pick({ caminoState: null, caminoOk: true, entryMode: 'nuevo', comienzoVisible: true }),
    ).toBe('none')
    expect(
      pick({ caminoState: null, caminoOk: null, entryMode: 'nuevo', comienzoVisible: false }),
    ).toBe('none')
  })

  it.each(['viejo', 'desconocido'] as const)(
    'estado null con modo %s: como hoy, la tarjeta vieja si es visible (REQ-06), sin esperar al camino',
    (entryMode) => {
      for (const caminoLoaded of [true, false]) {
        for (const caminoOk of [true, false, null]) {
          expect(
            pick({ caminoState: null, caminoLoaded, caminoOk, entryMode, comienzoVisible: true }),
          ).toBe('comienzo')
          expect(
            pick({ caminoState: null, caminoLoaded, caminoOk, entryMode, comienzoVisible: false }),
          ).toBe('none')
        }
      }
    },
  )

  it('(a) T-07: card viejo + modo viejo + tarjeta vieja visible: la vieja', () => {
    expect(
      pick({
        caminoState: stateWith([D], { card: 'viejo', mode: 'viejo' }),
        entryMode: 'viejo',
        comienzoVisible: true,
      }),
    ).toBe('comienzo')
  })

  it('(b) API vieja (estado null, caminoOk false) con modo desconocido: la vieja', () => {
    expect(
      pick({ caminoState: null, caminoOk: false, entryMode: 'desconocido', comienzoVisible: true }),
    ).toBe('comienzo')
  })

  it('(c) F8: estado null + caminoOk false + modo nuevo + vieja visible: nada', () => {
    expect(
      pick({ caminoState: null, caminoOk: false, entryMode: 'nuevo', comienzoVisible: true }),
    ).toBe('none')
  })

  it('forma rara: un card que no es ninguno de los tres se trata como estado sin datos', () => {
    const raro = stateWith([D], { card: 'otra' as unknown as CaminoCardKind })
    expect(pick({ caminoState: raro, entryMode: 'nuevo', comienzoVisible: true })).toBe('none')
    expect(pick({ caminoState: raro, entryMode: 'viejo', comienzoVisible: true })).toBe('comienzo')
  })

  it('un estado que no es un objeto (null disfrazado) no rompe', () => {
    const roto = 42 as unknown as CaminoState
    expect(pick({ caminoState: roto, entryMode: 'nuevo', comienzoVisible: true })).toBe('none')
    expect(pick({ caminoState: roto, entryMode: 'viejo', comienzoVisible: true })).toBe('comienzo')
  })
})
