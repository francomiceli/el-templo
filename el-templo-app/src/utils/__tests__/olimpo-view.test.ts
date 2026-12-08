import { describe, expect, it } from 'vitest'
import {
  showOwnRow,
  boardAnnounceText,
  breakdownButtonAria,
  breakdownTargetOfMe,
  breakdownTargetOfRow,
  olimpoBreakdownView,
  olimpoAxes,
  olimpoAxesTable,
  olimpoClosedKey,
  olimpoClosedView,
  olimpoNotes,
  olimpoPodium,
  olimpoWhenView,
  showClosedPiece,
  olimpoEmptyView,
  olimpoGateRoute,
  olimpoGateView,
  olimpoBoardState,
  olimpoComboKey,
  olimpoCutLine,
  olimpoMeView,
  olimpoRowViews,
  olimpoTablesMode,
  rovingIndex,
  ruleSentences,
  skeletonRowCount,
} from 'src/utils/olimpo-view'
import type {
  OlimpoBoardData,
  OlimpoBoardEntry,
  OlimpoMe,
  OlimpoPeriod,
  OlimpoRow,
  OlimpoTable,
} from 'src/types/agora'

/** Fila como la manda el servidor; lo que no se pide queda como una fila sin empate. */
function row(over: Partial<OlimpoRow> = {}): OlimpoRow {
  return {
    rank: 1,
    shared: false,
    repeat: false,
    firstName: 'Martina',
    lastInitial: 'G',
    photoUrl: null,
    aura: 8,
    isMe: false,
    ...over,
  }
}

function board(rows: OlimpoRow[], cut: OlimpoBoardData['cut'] = null): OlimpoBoardData {
  return { rows, cut, me: null }
}

/** El ejemplo del UI-SPEC ("Aura recibida", todas las sedes), tal como lo mandaría el servidor. */
const EXAMPLE_ROWS: OlimpoRow[] = [
  row({ rank: 1, firstName: 'Martina', lastInitial: 'G', aura: 8 }),
  row({ rank: 2, shared: true, firstName: 'Lucas', lastInitial: 'P', aura: 6 }),
  row({ rank: 2, shared: true, repeat: true, firstName: 'Sofía', lastInitial: 'R', aura: 6 }),
  row({ rank: 2, shared: true, repeat: true, firstName: 'Tomás', lastInitial: 'D', aura: 6 }),
  row({ rank: 5, shared: true, firstName: 'Camila', lastInitial: 'F', aura: 4 }),
  row({ rank: 5, shared: true, repeat: true, firstName: 'Nicolás', lastInitial: 'B', aura: 4 }),
  row({ rank: 5, shared: true, repeat: true, firstName: 'Julieta', lastInitial: 'S', aura: 4 }),
  row({ rank: 5, shared: true, repeat: true, firstName: 'Agustín', lastInitial: 'L', aura: 4 }),
  row({ rank: 9, shared: true, firstName: 'Rocío', lastInitial: 'M', aura: 2 }),
  row({ rank: 9, shared: true, repeat: true, firstName: 'Bruno', lastInitial: 'A', aura: 2 }),
]

describe('olimpoRowViews', () => {
  const views = olimpoRowViews(board(EXAMPLE_ROWS, { more: 15, aura: 2 }))

  it('10 filas en el mismo orden, con el puesto como "N.º"', () => {
    expect(views).toHaveLength(10)
    expect(views.map((v) => v.rankLabel)).toEqual([
      '1.º',
      '2.º',
      '2.º',
      '2.º',
      '5.º',
      '5.º',
      '5.º',
      '5.º',
      '9.º',
      '9.º',
    ])
    expect(views.map((v) => v.name)).toEqual([
      'Martina G.',
      'Lucas P.',
      'Sofía R.',
      'Tomás D.',
      'Camila F.',
      'Nicolás B.',
      'Julieta S.',
      'Agustín L.',
      'Rocío M.',
      'Bruno A.',
    ])
  })

  it('tono: primero destacado, repetidos atenuados, el resto normal (D-28)', () => {
    expect(views.map((v) => v.tone)).toEqual([
      'first',
      'normal',
      'dim',
      'dim',
      'normal',
      'dim',
      'dim',
      'dim',
      'normal',
      'dim',
    ])
  })

  it('separador: solo entre filas de distinto puesto, nunca en la primera ni entre empatados', () => {
    expect(views.map((v) => v.separator)).toEqual([
      false,
      true,
      false,
      false,
      true,
      false,
      false,
      false,
      true,
      false,
    ])
  })

  it('varios primeros: si las dos primeras filas son puesto 1, ninguna se atenúa', () => {
    const v = olimpoRowViews(
      board([
        row({ rank: 1, shared: true, firstName: 'Ana', aura: 9 }),
        row({ rank: 1, shared: true, repeat: true, firstName: 'Beto', aura: 9 }),
        row({ rank: 3, firstName: 'Carla', aura: 5 }),
      ]),
    )
    expect(v.map((x) => x.tone)).toEqual(['first', 'first', 'normal'])
    expect(v.map((x) => x.separator)).toEqual([false, false, true])
  })

  it.each([
    [{ firstName: 'Martina', lastInitial: 'G' }, 'Martina G.'],
    [{ firstName: 'Martina', lastInitial: null }, 'Martina'],
    [{ firstName: 'Martina', lastInitial: 'G', isMe: true }, 'Vos'],
  ])('nombre de %j', (over, expected) => {
    expect(olimpoRowViews(board([row(over)]))[0]?.name).toBe(expected)
  })

  it('aria: sin empate y con empate', () => {
    expect(olimpoRowViews(board([row()]))[0]?.aria).toBe('Puesto 1: Martina G., 8 de Aura')
    expect(views[1]?.aria).toBe('Puesto 2, compartido: Lucas P., 6 de Aura')
  })

  it('el Aura va con separador de miles', () => {
    expect(olimpoRowViews(board([row({ aura: 1240 })]))[0]?.auraText).toBe('1.240')
  })

  it('no reordena: conserva el orden recibido aunque no sea el de los puestos', () => {
    const rows = [
      row({ rank: 3, firstName: 'C', aura: 1 }),
      row({ rank: 1, firstName: 'A', aura: 9 }),
      row({ rank: 2, firstName: 'B', aura: 5 }),
    ]
    const v = olimpoRowViews(board(rows))
    expect(v.map((x) => x.firstName)).toEqual(['C', 'A', 'B'])
    expect(v.map((x) => x.rankLabel)).toEqual(['3.º', '1.º', '2.º'])
  })

  it('marca la propia fila y pasa la foto tal cual', () => {
    const v = olimpoRowViews(board([row({ isMe: true, photoUrl: 'https://x/f.jpg' })]))[0]
    expect(v?.isMe).toBe(true)
    expect(v?.photoUrl).toBe('https://x/f.jpg')
  })
})

describe('olimpoCutLine', () => {
  it.each([
    [{ more: 15, aura: 2 }, 'y 15 más con 2 de Aura'],
    [{ more: 1, aura: 2 }, 'y 1 más con 2 de Aura'],
    [null, null],
  ])('cut %j da %j', (cut, expected) => {
    expect(olimpoCutLine(board([row()], cut))).toBe(expected)
  })
})

describe('olimpoMeView', () => {
  function me(over: Partial<OlimpoMe>): OlimpoMe {
    return {
      kind: 'puesto',
      rank: 34,
      aura: 15,
      tiedWith: 0,
      above: null,
      branchName: null,
      ...over,
    }
  }

  it('el equipo (me nulo) no tiene fila propia', () => {
    expect(olimpoMeView(null, 'week', 'esta')).toBeNull()
  })

  it('puesto sin empate: sin detalle', () => {
    expect(olimpoMeView(me({}), 'week', 'esta')).toEqual({
      kind: 'puesto',
      rankText: '34.º',
      name: 'Vos',
      detail: null,
      gapText: null,
      auraText: '15',
      branchText: null,
      aria: 'Tu puesto: 34, 15 de Aura',
      ref: null,
    })
  })

  it('con puesto y el puesto de arriba que manda el servidor: "A 1 de Aura del puesto de arriba"', () => {
    const v = olimpoMeView(me({ aura: 9, above: { rank: 33, aura: 10 } }), 'week', 'esta')
    expect(v?.gapText).toBe('A 1 de Aura del puesto de arriba')
    expect(
      olimpoMeView(me({ aura: 9, above: { rank: 33, aura: 1240 } }), 'week', 'esta')?.gapText,
    ).toBe('A 1.231 de Aura del puesto de arriba')
  })

  it.each([
    [1, 'con 1 más', 'Tu puesto: 14, compartido con 1 más, 15 de Aura'],
    [16, 'con 16 más', 'Tu puesto: 14, compartido con 16 más, 15 de Aura'],
  ])('puesto empatado con %i más', (tiedWith, detail, aria) => {
    const v = olimpoMeView(me({ rank: 14, tiedWith }), 'week', 'esta')
    expect(v?.rankText).toBe('14.º')
    expect(v?.detail).toBe(detail)
    expect(v?.auraText).toBe('15')
    expect(v?.aria).toBe(aria)
  })

  it('sin Aura: puesto "—", sin número, y el detalle depende del tipo y de la clave', () => {
    const none = me({ kind: 'sin_aura', rank: null, aura: 0 })
    const cases: Array<['week' | 'month', 'esta' | 'pasada', string, string]> = [
      ['week', 'esta', 'sin Aura esta semana, todavía', 'Todavía no tenés puesto esta semana'],
      ['week', 'pasada', 'sin Aura esa semana', 'Todavía no tenés puesto esta semana'],
      ['month', 'esta', 'sin Aura este mes, todavía', 'Todavía no tenés puesto este mes'],
      ['month', 'pasada', 'sin Aura ese mes', 'Todavía no tenés puesto este mes'],
    ]
    for (const [kind, period, detail, aria] of cases) {
      const v = olimpoMeView(none, kind, period)
      expect(v, `${kind}/${period}`).toEqual({
        kind: 'sin_aura',
        rankText: '—',
        name: 'Vos',
        detail,
        gapText: null,
        auraText: null,
        branchText: null,
        aria,
        ref: null,
      })
    }
  })

  it('otra sede: sin puesto ni número, con el texto de la sede', () => {
    const v = olimpoMeView(
      me({ kind: 'otra_sede', rank: null, aura: 0, branchName: 'Mario Bravo' }),
      'week',
      'esta',
    )
    expect(v).toEqual({
      kind: 'otra_sede',
      rankText: null,
      name: 'Vos',
      detail: null,
      gapText: null,
      auraText: null,
      branchText: 'Tu Aura suma en Mario Bravo.',
      aria: 'Tu Aura suma en Mario Bravo.',
      ref: null,
    })
  })

  it('los casos con puesto no cambian con el tipo de período', () => {
    expect(olimpoMeView(me({}), 'month', 'pasada')).toEqual(olimpoMeView(me({}), 'week', 'esta'))
  })
})

describe('showOwnRow (UAT 2026-12-02: no verse dos veces)', () => {
  const own: OlimpoMe = {
    kind: 'puesto',
    rank: 1,
    aura: 5,
    tiedWith: 0,
    above: null,
    branchName: null,
  }
  const me = olimpoMeView(own, 'week', 'esta')
  it('si quien mira ya está en la lista, no se repite abajo', () => {
    expect(showOwnRow(me, [{ isMe: true }])).toBe(false)
    expect(showOwnRow(me, [{ isMe: false }, { isMe: true }])).toBe(false)
  })
  it('si no está en la lista (fuera del corte o sin Aura), la fila propia aparece', () => {
    expect(showOwnRow(me, [{ isMe: false }, { isMe: false }])).toBe(true)
    expect(showOwnRow(me, [])).toBe(true)
  })
  it('sin fila propia (equipo) no hay nada que mostrar', () => {
    expect(showOwnRow(null, [{ isMe: false }])).toBe(false)
  })
})

describe('olimpoTablesMode', () => {
  it.each([
    [1, 'none'],
    [2, 'pair'],
    [3, 'scroll'],
    [5, 'scroll'],
  ])('%i tablas dan %s', (count, expected) => {
    expect(olimpoTablesMode(count)).toBe(expected)
  })
})

describe('rovingIndex', () => {
  it.each([
    [0, 3, 'ArrowRight', 1],
    [2, 3, 'ArrowRight', 0],
    [1, 3, 'ArrowLeft', 0],
    [0, 3, 'ArrowLeft', 2],
    [1, 3, 'Home', 0],
    [0, 3, 'End', 2],
    [1, 3, 'Enter', null],
    [1, 3, 'a', null],
    [0, 0, 'ArrowRight', null],
  ])('índice %i de %i con %s da %s', (current, count, key, expected) => {
    expect(rovingIndex(current, count, key)).toBe(expected)
  })
})

describe('olimpoBoardState', () => {
  const withRows: OlimpoBoardEntry = {
    status: 'ok',
    data: { rows: [row()], cut: null, me: null },
  }

  it('sin entrada o cargando: loading', () => {
    expect(olimpoBoardState(undefined)).toBe('loading')
    expect(olimpoBoardState(null)).toBe('loading')
    expect(olimpoBoardState({ status: 'loading', data: null })).toBe('loading')
  })

  it('con error: error', () => {
    expect(olimpoBoardState({ status: 'error', data: null })).toBe('error')
  })

  it('con datos y sin filas: empty (aunque traiga fila propia)', () => {
    const me: OlimpoMe = {
      kind: 'sin_aura',
      rank: null,
      aura: 0,
      tiedWith: 0,
      above: null,
      branchName: null,
    }
    expect(olimpoBoardState({ status: 'ok', data: { rows: [], cut: null, me } })).toBe('empty')
  })

  it('con filas: board', () => {
    expect(olimpoBoardState(withRows)).toBe('board')
  })
})

describe('olimpoComboKey', () => {
  it('une tabla, sede y período', () => {
    expect(olimpoComboKey({ table: 'semana', scope: '12', period: 'esta' })).toBe('semana|12|esta')
  })

  it('dos tablas con la misma sede y el mismo período no comparten caché', () => {
    const a = olimpoComboKey({ table: 'semana', scope: '12', period: 'esta' })
    const b = olimpoComboKey({ table: 'mes', scope: '12', period: 'esta' })
    expect(b).toBe('mes|12|esta')
    expect(a).not.toBe(b)
  })
})

describe('ruleSentences', () => {
  it('la frase de la tabla y las tres comunes; la última depende del período', () => {
    const week = ruleSentences('frase de la tabla', 'week')
    expect(week).toHaveLength(4)
    expect(week[0]).toBe('frase de la tabla')
    expect(week[1]).toBe('Si dos tienen la misma Aura, comparten el puesto.')
    expect(week[2]).toBe(
      'La tabla muestra 10: si un empate no entra completo, aparece primero quien llegó antes a esa Aura.',
    )
    expect(week[3]).toBe('Se reinicia cada lunes.')

    const month = ruleSentences('frase de la tabla', 'month')
    expect(month.slice(0, 3)).toEqual(week.slice(0, 3))
    expect(month[3]).toBe('Se reinicia el día 1 de cada mes.')
  })
})

describe('skeletonRowCount', () => {
  it.each([
    [0, 3],
    [2, 3],
    [7, 7],
    [10, 10],
  ])('tenía %i filas: %i esqueletos', (previous, expected) => {
    expect(skeletonRowCount(previous)).toBe(expected)
  })
})

describe('olimpoGateView', () => {
  it('oculto lleva al Perfil, menor no tiene botón, sin plan lleva a Planes, ok no tiene cartel', () => {
    const oculto = olimpoGateView('oculto')
    expect(oculto?.action).toBe('perfil')
    expect(oculto?.cta).toBe('Ir a mi Perfil')
    expect(oculto?.body).toContain('participá de la comunidad de El Templo')
    expect(oculto?.body).not.toContain('eligieron aparecer')
    const menor = olimpoGateView('menor')
    expect(menor?.title).toBe('El Olimpo es para mayores de 18')
    expect(menor?.action).toBeNull()
    expect(menor?.cta).toBeNull()
    const sinPlan = olimpoGateView('sin_plan')
    expect(sinPlan?.action).toBe('planes')
    expect(sinPlan?.cta).toBe('Ver planes')
    expect(olimpoGateView('ok')).toBeNull()
  })
})

describe('olimpoGateRoute', () => {
  it('"Ir a mi Perfil" lleva al interruptor de la comunidad, y sin plan, a los planes', () => {
    expect(olimpoGateRoute('perfil')).toEqual({ path: '/profile', hash: '#comunidad' })
    expect(olimpoGateRoute('planes')).toEqual({ name: 'planes' })
  })
})

describe('olimpoEmptyView', () => {
  it('título del período en curso e invitación con el puesto que espera, sin enlace', () => {
    expect(olimpoEmptyView('week', 'Mario Bravo')).toEqual({
      title: 'Esta semana todavía no hay nadie',
      body: [
        { text: 'Tu próxima clase te deja ', kind: 'plain' },
        { text: '1.º en Mario Bravo', kind: 'strong' },
        { text: '.', kind: 'plain' },
      ],
    })
    expect(olimpoEmptyView('month', 'Av. Diagonal').title).toBe('Este mes todavía no hay nadie')
    expect(olimpoEmptyView('week', 'Mario Bravo')).not.toHaveProperty('link')
  })
})

describe('boardAnnounceText', () => {
  it('nombra la tabla, la sede y el período en curso', () => {
    expect(
      boardAnnounceText({ tableName: 'Sumada · semana', scopeName: 'Mario Bravo', kind: 'week' }),
    ).toBe('Sumada · semana, Mario Bravo, esta semana')
    expect(
      boardAnnounceText({
        tableName: 'Recibida · mes',
        scopeName: 'Todas las sedes',
        kind: 'month',
      }),
    ).toBe('Recibida · mes, Todas las sedes, este mes')
  })
})

// ── Sketch 051: los dos selectores ──────────────────────────────────────────

function table(key: string, over: Partial<OlimpoTable> = {}): OlimpoTable {
  return { key, name: key, blurb: '', rule: '', period: 'week', ...over }
}

const GRID: OlimpoTable[] = [
  table('semana', { measure: 'sumada', measureName: 'Sumada', period: 'week' }),
  table('mes', { measure: 'sumada', measureName: 'Sumada', period: 'month' }),
  table('recibida', { measure: 'recibida', measureName: 'Recibida', period: 'week' }),
  table('recibida_mes', { measure: 'recibida', measureName: 'Recibida', period: 'month' }),
]

describe('olimpoAxes', () => {
  it('grilla completa: las medidas y los períodos salen del servidor, en su orden', () => {
    const axes = olimpoAxes(GRID)
    expect(axes?.measures).toEqual([
      { key: 'sumada', name: 'Sumada' },
      { key: 'recibida', name: 'Recibida' },
    ])
    expect(axes?.kinds).toEqual([
      { kind: 'week', name: 'Semana' },
      { kind: 'month', name: 'Mes' },
    ])
  })

  it('el orden sale del servidor: si manda recibida primero, recibida va primero', () => {
    const reversed = [GRID[2], GRID[3], GRID[0], GRID[1]] as OlimpoTable[]
    expect(olimpoAxes(reversed)?.measures.map((m) => m.key)).toEqual(['recibida', 'sumada'])
  })

  it('encuentra la tabla de cada cruce', () => {
    const axes = olimpoAxes(GRID)
    if (!axes) throw new Error('sin grilla')
    expect(olimpoAxesTable(axes, 'sumada', 'week')?.key).toBe('semana')
    expect(olimpoAxesTable(axes, 'sumada', 'month')?.key).toBe('mes')
    expect(olimpoAxesTable(axes, 'recibida', 'week')?.key).toBe('recibida')
    expect(olimpoAxesTable(axes, 'recibida', 'month')?.key).toBe('recibida_mes')
  })

  it('sin grilla: falta measure, falta measureName, cruce repetido, cruce faltante o ninguna tabla', () => {
    expect(olimpoAxes([])).toBeNull()
    expect(olimpoAxes([table('semana'), ...GRID.slice(1)])).toBeNull()
    expect(
      olimpoAxes([{ ...GRID[0], measureName: undefined } as OlimpoTable, ...GRID.slice(1)]),
    ).toBeNull()
    expect(olimpoAxes([GRID[0], GRID[0], GRID[2], GRID[3]] as OlimpoTable[])).toBeNull()
    expect(olimpoAxes(GRID.slice(0, 3))).toBeNull()
  })

  it('con las tres tablas de la API vieja (sin measure) no hay grilla: se usan las pestañas', () => {
    expect(
      olimpoAxes([table('semana'), table('recibida'), table('mes', { period: 'month' })]),
    ).toBeNull()
  })
})

describe('olimpoWhenView', () => {
  const weeks: OlimpoPeriod[] = [
    { key: 'esta', start: '2026-11-30', end: '2026-12-06' },
    { key: 'pasada', start: '2026-11-23', end: '2026-11-29' },
  ]
  const months: OlimpoPeriod[] = [
    { key: 'esta', start: '2026-12-01', end: '2026-12-31' },
    { key: 'pasada', start: '2026-11-01', end: '2026-11-30' },
  ]

  it('semana: "Esta semana" y "cierra el domingo"', () => {
    expect(olimpoWhenView('week', weeks, false)).toEqual({
      label: 'Esta semana',
      closes: 'cierra el domingo',
    })
  })

  it('mes: el nombre del mes y el día de cierre que manda el servidor', () => {
    expect(olimpoWhenView('month', months, false)).toEqual({
      label: 'Diciembre',
      closes: 'cierra el 31',
    })
    expect(
      olimpoWhenView('month', [{ key: 'esta', start: '2027-02-01', end: '2027-02-28' }], false),
    ).toEqual({ label: 'Febrero', closes: 'cierra el 28' })
  })

  it('con la lista vacía dice "recién empieza"', () => {
    expect(olimpoWhenView('week', weeks, true)).toEqual({
      label: 'Esta semana',
      closes: 'recién empieza',
    })
    expect(olimpoWhenView('month', months, true)).toEqual({
      label: 'Diciembre',
      closes: 'recién empieza',
    })
  })

  it.each([
    ['null', null],
    ['vacío', [] as OlimpoPeriod[]],
    ['undefined', undefined],
  ])('sin fechas todavía (%s): la semana igual, el mes sin nombre ni cierre', (_name, periods) => {
    expect(olimpoWhenView('week', periods, false)).toEqual({
      label: 'Esta semana',
      closes: 'cierra el domingo',
    })
    expect(olimpoWhenView('month', periods, false)).toEqual({ label: 'Este mes', closes: null })
  })
})

// ── Sketch 051: el podio ────────────────────────────────────────────────────

/** Una fila con su puesto, calculado por el que arma el caso (como lo haría el servidor). */
function r(rank: number, aura: number, name: string, over: Partial<OlimpoRow> = {}): OlimpoRow {
  return row({ rank, aura, firstName: name, lastInitial: null, ...over })
}

function names(podium: ReturnType<typeof olimpoPodium>): string[] {
  return podium.seats.map((v) => v.firstName)
}

describe('olimpoPodium', () => {
  it('normal (1, 2, 3): tres lugares, uno por uno; la lista arranca en la cuarta fila', () => {
    const p = olimpoPodium(
      board([
        r(1, 31, 'Ana'),
        r(2, 28, 'Beto'),
        r(3, 27, 'Cami'),
        r(4, 24, 'Dani'),
        r(5, 22, 'Eli'),
      ]),
    )
    expect(names(p)).toEqual(['Ana', 'Beto', 'Cami'])
    expect(p.group).toBeNull()
    expect(p.emptySeats).toBe(0)
    expect(p.listFrom).toBe(3)
    expect(p.items.map((i) => [i.kind, i.rankLabel])).toEqual([
      ['seat', '1.º'],
      ['seat', '2.º'],
      ['seat', '3.º'],
    ])
  })

  it('con tres lugares la pantalla pone el 2.º a la izquierda, el 1.º al medio y el 3.º a la derecha, sin tocar el orden de lectura', () => {
    const p = olimpoPodium(board([r(1, 31, 'Ana'), r(2, 28, 'Beto'), r(3, 27, 'Cami')]))
    expect(p.items.map((i) => i.name)).toEqual(['Ana', 'Beto', 'Cami'])
    expect(p.items.map((i) => i.slot)).toEqual([1, 0, 2])
  })

  it('el 1.º es más grande (64, con laurel); el 2.º y el 3.º miden lo mismo (52)', () => {
    const p = olimpoPodium(board([r(1, 31, 'Ana'), r(2, 28, 'Beto'), r(3, 27, 'Cami')]))
    expect(p.items.map((i) => i.avatarSize)).toEqual([64, 52, 52])
    expect(p.items.map((i) => i.laurel)).toEqual([true, false, false])
    expect(p.items.map((i) => i.first)).toEqual([true, false, false])
  })

  it('empate en el 1.º (1, 1, 3): dos primeros con laurel y el 3.º; el 2.º no existe', () => {
    const p = olimpoPodium(
      board([
        r(1, 28, 'Ana', { shared: true }),
        r(1, 28, 'Beto', { shared: true, repeat: true }),
        r(3, 27, 'Cami'),
        r(4, 24, 'Dani'),
      ]),
    )
    expect(names(p)).toEqual(['Ana', 'Beto', 'Cami'])
    expect(p.items.map((i) => i.rankLabel)).toEqual(['1.º', '1.º', '3.º'])
    expect(p.items.map((i) => i.laurel)).toEqual([true, true, false])
    expect(p.listFrom).toBe(3)
  })

  it('(1, 2, 2): los dos segundos van uno por uno', () => {
    const p = olimpoPodium(
      board([
        r(1, 30, 'Ana'),
        r(2, 25, 'Beto', { shared: true }),
        r(2, 25, 'Cami', { shared: true, repeat: true }),
        r(4, 20, 'Dani'),
      ]),
    )
    expect(names(p)).toEqual(['Ana', 'Beto', 'Cami'])
    expect(p.items.map((i) => i.rankLabel)).toEqual(['1.º', '2.º', '2.º'])
    expect(p.listFrom).toBe(3)
  })

  it('tres en el 1.º: entran los tres, sin laurel y con el medallón de 56', () => {
    const p = olimpoPodium(
      board([
        r(1, 2, 'Ana', { shared: true }),
        r(1, 2, 'Beto', { shared: true, repeat: true }),
        r(1, 2, 'Cami', { shared: true, repeat: true }),
        r(4, 1, 'Dani'),
      ]),
    )
    expect(names(p)).toEqual(['Ana', 'Beto', 'Cami'])
    expect(p.items.every((i) => i.many && !i.laurel && i.avatarSize === 56)).toBe(true)
    expect(p.listFrom).toBe(3)
  })

  it('cuatro en el 1.º: el 1.º va como grupo y es todo el podio ("4 comparten el 1.º")', () => {
    const rows = [1, 2, 3, 4].map((n) => r(1, 5, `P${n}`, { shared: true, repeat: n > 1 }))
    const p = olimpoPodium(board([...rows, r(5, 4, 'Zeta')]))
    expect(p.seats).toEqual([])
    expect(p.group?.rank).toBe(1)
    expect(p.group?.total).toBe(4)
    expect(p.group?.faces.map((f) => f.firstName)).toEqual(['P1', 'P2', 'P3'])
    expect(p.listFrom).toBe(0)
    expect(p.items).toHaveLength(1)
    expect(p.items[0]).toMatchObject({
      kind: 'group',
      all: true,
      name: '4 comparten el 1.º',
      slot: 0,
    })
  })

  it('1, 2 y ocho en el 3.º con corte: el 3.º va como grupo de 14 y la lista arranca en el 3.º', () => {
    const third = Array.from({ length: 8 }, (_, i) =>
      r(3, 24, `T${i}`, { shared: true, repeat: i > 0 }),
    )
    const p = olimpoPodium(
      board([r(1, 31, 'Ana'), r(2, 28, 'Beto'), ...third], { more: 6, aura: 24 }),
    )
    expect(names(p)).toEqual(['Ana', 'Beto'])
    expect(p.group).toMatchObject({ rank: 3, total: 14, auraText: '24', hasMe: false })
    expect(p.listFrom).toBe(2)
    const group = p.items[2]
    expect(group).toMatchObject({ kind: 'group', name: 'T0 y 13 más', avatarSize: 40 })
    expect(group?.aria).toBe('Puesto 3, compartido: T0 y 13 más, 24 de Aura cada uno')
    expect(p.items.map((i) => i.slot)).toEqual([1, 0, 2])
  })

  it('1 y cuatro en el 2.º: el grupo es el 2.º y arranca la lista en el 2.º', () => {
    const second = [0, 1, 2, 3].map((i) => r(2, 20, `S${i}`, { shared: true, repeat: i > 0 }))
    const p = olimpoPodium(board([r(1, 30, 'Ana'), ...second]))
    expect(names(p)).toEqual(['Ana'])
    expect(p.group).toMatchObject({ rank: 2, total: 4 })
    expect(p.listFrom).toBe(1)
    expect(p.items[1]).toMatchObject({ kind: 'group', rankLabel: '2.º', name: 'S0 y 3 más' })
  })

  it('todos empatan con corte ("35 comparten el 1.º"): una sola pieza con las diez caras recortadas a tres', () => {
    const rows = Array.from({ length: 10 }, (_, i) =>
      r(1, 1, `P${i}`, { shared: true, repeat: i > 0 }),
    )
    const p = olimpoPodium(board(rows, { more: 25, aura: 1 }))
    expect(p.group).toMatchObject({ rank: 1, total: 35 })
    expect(p.group?.faces).toHaveLength(3)
    expect(p.items).toHaveLength(1)
    expect(p.items[0]?.name).toBe('35 comparten el 1.º')
    expect(p.listFrom).toBe(0)
  })

  it('una persona: dos lugares libres al lado', () => {
    const p = olimpoPodium(board([r(1, 2, 'Ana')]))
    expect(names(p)).toEqual(['Ana'])
    expect(p.emptySeats).toBe(2)
    expect(p.items.map((i) => [i.kind, i.rankLabel, i.name])).toEqual([
      ['seat', '1.º', 'Ana'],
      ['free', '2.º', 'Libre'],
      ['free', '3.º', 'Libre'],
    ])
    expect(p.items.map((i) => i.slot)).toEqual([1, 0, 2])
    expect(
      p.items.filter((i) => i.kind === 'free').every((i) => i.auraText === null && i.aria === ''),
    ).toBe(true)
    expect(p.listFrom).toBe(1)
  })

  it('dos personas: un lugar libre; con tres lugares el 1.º va al medio', () => {
    const p = olimpoPodium(board([r(1, 3, 'Ana'), r(2, 1, 'Beto')]))
    expect(p.emptySeats).toBe(1)
    expect(p.items.map((i) => i.kind)).toEqual(['seat', 'seat', 'free'])
    expect(p.items.map((i) => i.slot)).toEqual([1, 0, 2])
  })

  it('con dos lugares (uno y un grupo) van en el orden en que llegan, sin acomodar', () => {
    const second = [0, 1, 2, 3].map((i) => r(2, 20, `S${i}`, { shared: true, repeat: i > 0 }))
    const p = olimpoPodium(board([r(1, 30, 'Ana'), ...second]))
    expect(p.items.map((i) => i.slot)).toEqual([0, 1])
  })

  it('vacía: tres lugares libres y la lista no empieza en ningún lado', () => {
    const p = olimpoPodium(board([]))
    expect(p.seats).toEqual([])
    expect(p.emptySeats).toBe(3)
    expect(p.listFrom).toBe(0)
    expect(p.items.map((i) => i.rankLabel)).toEqual(['1.º', '2.º', '3.º'])
  })

  it('el que mira en un lugar: se dice "Vos" y el lugar lo marca', () => {
    const p = olimpoPodium(
      board([r(1, 31, 'Ana', { isMe: true }), r(2, 28, 'Beto'), r(3, 27, 'Cami')]),
    )
    expect(p.items[0]).toMatchObject({ name: 'Vos', isMe: true })
    expect(p.items[1]?.isMe).toBe(false)
  })

  it('el que mira dentro del grupo: el grupo lo sabe y lo nombra si es la primera cara', () => {
    const rows = [
      r(1, 5, 'Ana', { isMe: true, shared: true }),
      r(1, 5, 'Beto', { shared: true, repeat: true }),
      r(1, 5, 'Cami', { shared: true, repeat: true }),
      r(1, 5, 'Dani', { shared: true, repeat: true }),
    ]
    const p = olimpoPodium(board(rows))
    expect(p.group?.hasMe).toBe(true)
    const withMeFourth = olimpoPodium(
      board([
        r(1, 5, 'Ana', { shared: true }),
        r(1, 5, 'Beto', { shared: true, repeat: true }),
        r(1, 5, 'Cami', { shared: true, repeat: true }),
        r(1, 5, 'Dani', { isMe: true, shared: true, repeat: true }),
      ]),
    )
    expect(withMeFourth.group?.hasMe).toBe(true)
    expect(withMeFourth.group?.faces.some((f) => f.isMe)).toBe(false)
    const second = olimpoPodium(
      board([
        r(1, 9, 'Zeta'),
        r(2, 5, 'Ana', { isMe: true, shared: true }),
        r(2, 5, 'Beto', { shared: true, repeat: true }),
        r(2, 5, 'Cami', { shared: true, repeat: true }),
        r(2, 5, 'Dani', { shared: true, repeat: true }),
      ]),
    )
    expect(second.items[1]?.name).toBe('Vos y 3 más')
  })

  it('un corte cuyo Aura no es el del último puesto no se suma', () => {
    const p = olimpoPodium(
      board([r(1, 30, 'Ana'), r(2, 20, 'Beto'), r(3, 15, 'Cami'), r(4, 10, 'Dani')], {
        more: 20,
        aura: 10,
      }),
    )
    // El corte es del 4.º (Aura 10): no cuenta para el 3.º.
    expect(p.group).toBeNull()
    expect(names(p)).toEqual(['Ana', 'Beto', 'Cami'])
    expect(p.listFrom).toBe(3)
  })

  it('un corte del Aura del último puesto SÍ se suma', () => {
    const p = olimpoPodium(
      board(
        [
          r(1, 30, 'Ana'),
          r(2, 20, 'Beto'),
          r(3, 15, 'Cami', { shared: true }),
          r(3, 15, 'Dani', { shared: true, repeat: true }),
        ],
        { more: 5, aura: 15 },
      ),
    )
    expect(p.group).toMatchObject({ rank: 3, total: 7 })
    expect(p.listFrom).toBe(2)
  })

  it('no reordena: respeta el orden del servidor aunque el Aura no lo parezca', () => {
    const p = olimpoPodium(board([r(1, 5, 'Ana'), r(2, 9, 'Beto'), r(3, 7, 'Cami')]))
    expect(names(p)).toEqual(['Ana', 'Beto', 'Cami'])
  })
})

describe('olimpoNotes', () => {
  const podiumOf = (rows: OlimpoRow[]) => olimpoPodium(board(rows))

  it('vas primero sin empate: "Vas primero." y la diferencia con el siguiente puesto', () => {
    const rows = [r(1, 31, 'Ana', { isMe: true }), r(2, 28, 'Beto'), r(3, 27, 'Cami')]
    const notes = olimpoNotes(board(rows), podiumOf(rows), 'sumada')
    expect(notes.first).toEqual([
      { text: 'Vas primero.', kind: 'strong' },
      { text: ' Le llevás ', kind: 'plain' },
      { text: '3 de Aura', kind: 'strong' },
      { text: ' a quien te sigue.', kind: 'plain' },
    ])
    expect(notes.room).toBeNull()
  })

  it('vas primero y solo: sin la diferencia', () => {
    const rows = [r(1, 4, 'Ana', { isMe: true })]
    expect(olimpoNotes(board(rows), podiumOf(rows), 'sumada').first).toEqual([
      { text: 'Vas primero.', kind: 'strong' },
    ])
  })

  it('vas primero pero compartido: no hay frase', () => {
    const rows = [
      r(1, 4, 'Ana', { isMe: true, shared: true }),
      r(1, 4, 'Beto', { shared: true, repeat: true }),
    ]
    expect(olimpoNotes(board(rows), podiumOf(rows), 'sumada').first).toBeNull()
  })

  it('lugares libres: invita a lo que sube esa tabla', () => {
    const rows = [r(1, 3, 'Ana')]
    const p = podiumOf(rows)
    expect(
      olimpoNotes(board(rows), p, 'sumada')
        .room?.map((x) => x.text)
        .join(''),
    ).toBe('Hay lugar en el podio. Tu próxima clase te sube.')
    expect(
      olimpoNotes(board(rows), p, 'recibida')
        .room?.map((x) => x.text)
        .join(''),
    ).toBe('Hay lugar en el podio. Regalá Aura: quien la recibe sube acá.')
    expect(olimpoNotes(board(rows), p, undefined).room).toBeNull()
  })
})

// ── Sketch 051: la pieza quieta ─────────────────────────────────────────────

describe('olimpoClosedView', () => {
  const weeks: OlimpoPeriod[] = [
    { key: 'esta', start: '2026-11-30', end: '2026-12-06' },
    { key: 'pasada', start: '2026-11-23', end: '2026-11-29' },
  ]
  const months: OlimpoPeriod[] = [
    { key: 'esta', start: '2026-12-01', end: '2026-12-31' },
    { key: 'pasada', start: '2026-11-01', end: '2026-11-30' },
  ]
  const closedRows = [r(1, 33, 'Martina'), r(2, 30, 'Joaquín'), r(3, 29, 'Lucía'), r(4, 20, 'Otro')]
  const withMe = (me: OlimpoMe | null): OlimpoBoardData => ({ rows: closedRows, cut: null, me })
  const puesto = (rank: number, aura: number): OlimpoMe => ({
    kind: 'puesto',
    rank,
    aura,
    tiedWith: 0,
    above: null,
    branchName: null,
  })

  it('semana: título, fechas con la sede, los tres primeros como llegan y tu resultado', () => {
    const v = olimpoClosedView('week', weeks, 'Mario Bravo', withMe(puesto(12, 14)), false)
    expect(v.title).toBe('Así terminó la semana pasada')
    expect(v.dates).toBe('23 al 29 de noviembre · Mario Bravo')
    expect(v.top.map((t) => t.firstName)).toEqual(['Martina', 'Joaquín', 'Lucía'])
    expect(v.me).toEqual([
      { text: 'Terminaste ', kind: 'plain' },
      { text: '12.º', kind: 'strong' },
      { text: ' con ', kind: 'plain' },
      { text: '14', kind: 'aura' },
    ])
    expect(v.hero).toBe(false)
  })

  it('mes: "Así terminó noviembre"', () => {
    const v = olimpoClosedView('month', months, 'Todas las sedes', withMe(puesto(2, 100)), false)
    expect(v.title).toBe('Así terminó noviembre')
    expect(v.dates).toBe('1 al 30 de noviembre · Todas las sedes')
  })

  it('al llegar por el aviso dice lo mismo que el aviso: "Terminaste 3.º entre todas las sedes, con 29"', () => {
    const v = olimpoClosedView('week', weeks, 'Todas las sedes', withMe(puesto(3, 29)), true)
    expect(v.hero).toBe(true)
    expect(v.me?.map((p) => p.text).join('')).toBe('Terminaste 3.º entre todas las sedes, con 29')
    expect(v.me?.[0]).toEqual({ text: 'Terminaste 3.º', kind: 'strong' })
  })

  it('sin Aura ese período', () => {
    const none: OlimpoMe = {
      kind: 'sin_aura',
      rank: null,
      aura: 0,
      tiedWith: 0,
      above: null,
      branchName: null,
    }
    expect(olimpoClosedView('week', weeks, 'x', withMe(none), false).me).toEqual([
      { text: 'No sumaste Aura esa semana.', kind: 'plain' },
    ])
    expect(olimpoClosedView('month', months, 'x', withMe(none), false).me?.[0]?.text).toBe(
      'No sumaste Aura ese mes.',
    )
  })

  it('equipo (me nulo) y otra sede: sin renglón de resultado', () => {
    expect(olimpoClosedView('week', weeks, 'x', withMe(null), false).me).toBeNull()
    const other: OlimpoMe = {
      kind: 'otra_sede',
      rank: null,
      aura: 0,
      tiedWith: 0,
      above: null,
      branchName: 'Mario Bravo',
    }
    expect(olimpoClosedView('week', weeks, 'x', withMe(other), false).me).toBeNull()
  })

  it('sin fechas todavía: sin rango, solo la sede; el mes no inventa nombre', () => {
    expect(olimpoClosedView('week', null, 'Mario Bravo', withMe(null), false).dates).toBe(
      'Mario Bravo',
    )
    expect(olimpoClosedView('month', undefined, 'Mario Bravo', withMe(null), false).title).toBe(
      'Así terminó el mes pasado',
    )
  })

  it('una semana que cruza de mes: "30 de noviembre al 6 de diciembre"', () => {
    const v = olimpoClosedView(
      'week',
      [{ key: 'pasada', start: '2026-11-30', end: '2026-12-06' }],
      'x',
      withMe(null),
      false,
    )
    expect(v.dates).toBe('30 de noviembre al 6 de diciembre · x')
  })

  it('cada fila de los tres primeros trae su texto para el lector de pantalla', () => {
    const v = olimpoClosedView('week', weeks, 'Mario Bravo', withMe(puesto(12, 14)), false)
    expect(v.top[0]?.aria).toBe('Puesto 1: Martina, 33 de Aura')
  })
})

describe('showClosedPiece (una sola regla)', () => {
  it.each([
    [false, 5, 3, false],
    [true, 5, 3, true],
    [false, 0, 3, true],
    [true, 0, 3, true],
  ])(
    'closedFirst %s, ahora %i filas, cerrada %i filas: %s',
    (closedFirst, currentRows, closedRows, expected) => {
      expect(showClosedPiece({ closedFirst, currentRows, closedRows })).toBe(expected)
    },
  )

  it('la cerrada vino vacía: nunca se muestra', () => {
    expect(showClosedPiece({ closedFirst: true, currentRows: 0, closedRows: 0 })).toBe(false)
  })

  it('todavía no llegó una de las dos listas: no se muestra', () => {
    expect(showClosedPiece({ closedFirst: true, currentRows: 3, closedRows: null })).toBe(false)
    expect(showClosedPiece({ closedFirst: false, currentRows: null, closedRows: 3 })).toBe(false)
  })
})

describe('olimpoClosedKey', () => {
  it('es la clave de la misma tabla y sede en el período pasado', () => {
    expect(olimpoClosedKey({ table: 'semana', scope: 'todas', period: 'esta' })).toBe(
      'semana|todas|pasada',
    )
    expect(olimpoClosedKey({ table: 'mes', scope: '12', period: 'pasada' })).toBe(
      olimpoComboKey({ table: 'mes', scope: '12', period: 'pasada' }),
    )
  })
})

// ── Desglose de una fila (2026-12-08) ───────────────────────────────────────

describe('desglose de una fila: la clave opaca y el destino', () => {
  it('la vista de cada fila copia la clave del servidor; sin clave (API vieja) queda en null', () => {
    const views = olimpoRowViews(
      board([row({ ref: 'clave-de-martina' }), row({ rank: 2, firstName: 'Lucas' })]),
    )
    expect(views.map((v) => v.ref)).toEqual(['clave-de-martina', null])
  })

  it('la fila propia lleva su clave solo con puesto', () => {
    const base = {
      kind: 'puesto' as const,
      rank: 34,
      aura: 15,
      tiedWith: 0,
      above: null,
      branchName: null,
    }
    expect(olimpoMeView({ ...base, ref: 'mi-clave' }, 'week', 'esta')?.ref).toBe('mi-clave')
    expect(olimpoMeView(base, 'week', 'esta')?.ref).toBeNull()
    expect(
      olimpoMeView({ ...base, kind: 'sin_aura', rank: null, ref: 'x' }, 'week', 'esta')?.ref,
    ).toBeNull()
    expect(
      olimpoMeView({ ...base, kind: 'otra_sede', rank: null, ref: 'x' }, 'week', 'esta')?.ref,
    ).toBeNull()
  })

  it('una fila con clave da el destino de la hoja: su clave, "El Aura de …" y lo del avatar', () => {
    const [view] = olimpoRowViews(board([row({ ref: 'clave', photoUrl: 'https://x/y.webp' })]))
    expect(view).toBeDefined()
    if (!view) return
    expect(breakdownTargetOfRow(view)).toEqual({
      ref: 'clave',
      title: 'El Aura de Martina G.',
      firstName: 'Martina',
      lastInitial: 'G',
      photoUrl: 'https://x/y.webp',
    })
    expect(breakdownButtonAria(view)).toBe('Ver de dónde sale el Aura de Martina G.')
  })

  it('la fila de quien mira dice "Tu Aura"', () => {
    const [view] = olimpoRowViews(board([row({ ref: 'clave', isMe: true })]))
    expect(view).toBeDefined()
    if (!view) return
    expect(breakdownTargetOfRow(view)?.title).toBe('Tu Aura')
    expect(breakdownButtonAria(view)).toBe('Ver de dónde sale tu Aura')
  })

  it('sin clave no hay destino: la fila no se puede tocar', () => {
    const [view] = olimpoRowViews(board([row()]))
    expect(view).toBeDefined()
    if (!view) return
    expect(breakdownTargetOfRow(view)).toBeNull()
  })

  it('la fila propia de abajo arma su destino con la foto y el nombre del perfil; sin clave, nada', () => {
    const photo = { url: null, firstName: 'Franco', lastInitial: 'M' }
    expect(breakdownTargetOfMe({ ref: 'mi-clave' }, photo)).toEqual({
      ref: 'mi-clave',
      title: 'Tu Aura',
      firstName: 'Franco',
      lastInitial: 'M',
      photoUrl: null,
    })
    expect(breakdownTargetOfMe({ ref: null }, photo)).toBeNull()
    expect(breakdownTargetOfMe(null, photo)).toBeNull()
  })

  it('el podio conserva la clave de cada lugar (sale de la misma vista de fila)', () => {
    const p = olimpoPodium(
      board([
        row({ rank: 1, firstName: 'Ana', ref: 'a' }),
        row({ rank: 2, firstName: 'Beto', ref: 'b' }),
        row({ rank: 3, firstName: 'Cami', ref: 'c' }),
      ]),
    )
    expect(p.items.map((i) => i.faces[0]?.ref)).toEqual(['a', 'b', 'c'])
  })
})

describe('olimpoBreakdownView', () => {
  it('dibuja los renglones tal como llegan, con el signo, y el total sin signo', () => {
    const view = olimpoBreakdownView({
      total: 1241,
      lines: [
        { key: 'asistencia', label: 'Asistencia a clase', aura: 1250 },
        { key: 'recibida', label: 'Aura recibida', aura: 4 },
        { key: 'gimnasio:9', label: 'Caminata (anulada)', aura: -13 },
      ],
    })
    expect(view.totalText).toBe('1.241')
    expect(view.lines).toEqual([
      {
        key: 'asistencia',
        label: 'Asistencia a clase',
        amountText: '+1.250',
        negative: false,
        aria: 'Asistencia a clase: más 1.250 de Aura',
      },
      {
        key: 'recibida',
        label: 'Aura recibida',
        amountText: '+4',
        negative: false,
        aria: 'Aura recibida: más 4 de Aura',
      },
      {
        key: 'gimnasio:9',
        label: 'Caminata (anulada)',
        amountText: '−13',
        negative: true,
        aria: 'Caminata (anulada): menos 13 de Aura',
      },
    ])
  })

  it('no reordena ni suma: el orden y el total son los del servidor', () => {
    const view = olimpoBreakdownView({
      total: 99,
      lines: [
        { key: 'b', label: 'B', aura: 1 },
        { key: 'a', label: 'A', aura: 2 },
      ],
    })
    expect(view.lines.map((l) => l.key)).toEqual(['b', 'a'])
    expect(view.totalText).toBe('99')
  })

  it('sin renglones: lista vacía y total 0', () => {
    expect(olimpoBreakdownView({ total: 0, lines: [] })).toEqual({ lines: [], totalText: '0' })
  })
})
