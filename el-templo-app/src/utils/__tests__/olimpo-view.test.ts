import { describe, expect, it } from 'vitest'
import {
  showOwnRow,
  boardAnnounceText,
  olimpoEmptyView,
  olimpoGateRoute,
  olimpoGateView,
  olimpoBoardState,
  olimpoComboKey,
  olimpoCutLine,
  olimpoMeView,
  olimpoRowViews,
  olimpoTablesMode,
  periodBarView,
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
    return { kind: 'puesto', rank: 34, aura: 15, tiedWith: 0, above: null, branchName: null, ...over }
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
      auraText: '15',
      branchText: null,
      aria: 'Tu puesto: 34, 15 de Aura',
    })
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
      ['week', 'esta', 'sin Aura todavía', 'Todavía no tenés puesto esta semana'],
      ['week', 'pasada', 'sin Aura esa semana', 'Todavía no tenés puesto esta semana'],
      ['month', 'esta', 'sin Aura todavía', 'Todavía no tenés puesto este mes'],
      ['month', 'pasada', 'sin Aura ese mes', 'Todavía no tenés puesto este mes'],
    ]
    for (const [kind, period, detail, aria] of cases) {
      const v = olimpoMeView(none, kind, period)
      expect(v, `${kind}/${period}`).toEqual({
        kind: 'sin_aura',
        rankText: '—',
        name: 'Vos',
        detail,
        auraText: null,
        branchText: null,
        aria,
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
      auraText: null,
      branchText: 'Tu Aura suma en Mario Bravo.',
      aria: 'Tu Aura suma en Mario Bravo.',
    })
  })

  it('los casos con puesto no cambian con el tipo de período', () => {
    expect(olimpoMeView(me({}), 'month', 'pasada')).toEqual(olimpoMeView(me({}), 'week', 'esta'))
  })
})

describe('showOwnRow (UAT 2026-12-02: no verse dos veces)', () => {
  const own: OlimpoMe = { kind: 'puesto', rank: 1, aura: 5, tiedWith: 0, above: null, branchName: null }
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
    const me: OlimpoMe = { kind: 'sin_aura', rank: null, aura: 0, tiedWith: 0, above: null, branchName: null }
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

describe('periodBarView', () => {
  const weeks: OlimpoPeriod[] = [
    { key: 'esta', start: '2026-11-30', end: '2026-12-06' },
    { key: 'pasada', start: '2026-11-23', end: '2026-11-29' },
  ]
  const months: OlimpoPeriod[] = [
    { key: 'esta', start: '2026-12-01', end: '2026-12-31' },
    { key: 'pasada', start: '2026-11-01', end: '2026-11-30' },
  ]

  it('semana, esta: título, fechas del lunes al domingo y flechas', () => {
    expect(periodBarView('week', weeks, 'esta')).toEqual({
      title: 'Esta semana',
      dates: '30 de noviembre al 6 de diciembre',
      prev: 'pasada',
      next: null,
      groupAria: 'Semana del Olimpo',
      prevAria: 'Semana anterior',
      nextAria: 'Semana siguiente',
    })
  })

  it('semana, pasada: fechas dentro de un mismo mes y la flecha izquierda sin destino', () => {
    const v = periodBarView('week', weeks, 'pasada')
    expect(v.title).toBe('Semana pasada')
    expect(v.dates).toBe('23 al 29 de noviembre')
    expect(v.prev).toBeNull()
    expect(v.next).toBe('esta')
  })

  it('mes, esta: "Este mes" y el mes con el año', () => {
    expect(periodBarView('month', months, 'esta')).toEqual({
      title: 'Este mes',
      dates: 'diciembre de 2026',
      prev: 'pasada',
      next: null,
      groupAria: 'Mes del Olimpo',
      prevAria: 'Mes anterior',
      nextAria: 'Mes siguiente',
    })
  })

  it('mes, pasada: "Mes pasado" y el mes anterior', () => {
    const v = periodBarView('month', months, 'pasada')
    expect(v.title).toBe('Mes pasado')
    expect(v.dates).toBe('noviembre de 2026')
    expect(v.prev).toBeNull()
    expect(v.next).toBe('esta')
  })

  it('el cambio de año: el primer día de enero dice "enero de 2027"', () => {
    const v = periodBarView(
      'month',
      [{ key: 'esta', start: '2027-01-01', end: '2027-01-31' }],
      'esta',
    )
    expect(v.dates).toBe('enero de 2027')
  })

  it.each([
    ['null', null],
    ['vacío', [] as OlimpoPeriod[]],
    ['undefined', undefined],
  ])(
    'períodos sin cargar (%s): el resto sale igual y las fechas quedan vacías',
    (_name, periods) => {
      const week = periodBarView('week', periods, 'esta')
      expect(week.dates).toBe('')
      expect(week.title).toBe('Esta semana')
      expect(week.prev).toBe('pasada')
      expect(week.next).toBeNull()
      expect(week.groupAria).toBe('Semana del Olimpo')
      const month = periodBarView('month', periods, 'pasada')
      expect(month.dates).toBe('')
      expect(month.title).toBe('Mes pasado')
      expect(month.prevAria).toBe('Mes anterior')
    },
  )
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
  it('el período en curso tiene título, frase y enlace', () => {
    expect(olimpoEmptyView('week', 'esta')).toEqual({
      title: 'Esta semana todavía no hay nadie',
      body: 'Sumá Aura y subí al Olimpo.',
      link: true,
      linkText: 'Ver la semana pasada',
    })
    expect(olimpoEmptyView('month', 'esta')).toEqual({
      title: 'Este mes todavía no hay nadie',
      body: 'Sumá Aura y subí al Olimpo.',
      link: true,
      linkText: 'Ver el mes pasado',
    })
  })

  it('el período pasado solo dice la frase, sin enlace', () => {
    expect(olimpoEmptyView('week', 'pasada')).toEqual({
      title: null,
      body: 'La semana pasada no hubo nadie en esta tabla.',
      link: false,
      linkText: null,
    })
    expect(olimpoEmptyView('month', 'pasada').body).toBe(
      'El mes pasado no hubo nadie en esta tabla.',
    )
  })
})

describe('boardAnnounceText', () => {
  it('nombra la tabla, la sede y el período', () => {
    const base = { tableName: 'Aura de la semana', scopeName: 'Mario Bravo' }
    expect(boardAnnounceText({ ...base, kind: 'week', period: 'esta' })).toBe(
      'Aura de la semana, Mario Bravo, esta semana',
    )
    expect(boardAnnounceText({ ...base, kind: 'week', period: 'pasada' })).toBe(
      'Aura de la semana, Mario Bravo, semana pasada',
    )
    expect(
      boardAnnounceText({
        tableName: 'Aura del mes',
        scopeName: 'Todas las sedes',
        kind: 'month',
        period: 'esta',
      }),
    ).toBe('Aura del mes, Todas las sedes, este mes')
    expect(
      boardAnnounceText({
        tableName: 'Aura del mes',
        scopeName: 'Todas las sedes',
        kind: 'month',
        period: 'pasada',
      }),
    ).toBe('Aura del mes, Todas las sedes, mes pasado')
  })
})
