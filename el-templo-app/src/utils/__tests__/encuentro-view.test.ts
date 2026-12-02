import { describe, it, expect } from 'vitest'
import {
  allDateChips,
  attendeesSubtitle,
  asistoAuraBackdrop,
  attendLabel,
  auraPill,
  cardDateLine,
  cardFaceCount,
  changeNotice,
  dateBadge,
  encuentroCtaState,
  errorMessageForCode,
  goingCounter,
  inviteTimes,
  isGoingCountHidden,
  isHttpsUrl,
  linkButton,
  longDateLine,
  mapsUrl,
  mapsUrlFor,
  namesLine,
  nextCtaPhase,
  otherDateChip,
  pageKicker,
  relativeFutureLabel,
  whoLabel,
  type CtaEvent,
  type CtaPhase,
} from 'src/utils/encuentro-view'
import {
  ENCUENTROS_COPY,
  attendSuccess,
  attendWithAura,
  auraNoteLabel,
  capacityLabel,
  changeDetail,
  datesCountLabel,
  goingLabel,
  goingWithAura,
  hiddenSheetNotice,
  leaveConfirm,
  leaveSuccess,
  noPlanNotice,
  pageWaitLabel,
  waitPositionLabel,
  waitlistCountLabel,
} from 'src/constants/encuentros-copy'
import type {
  EncuentroAttendeesView,
  MemberEncuentro,
  MemberEncuentroFace,
} from 'src/types/encuentros'

function face(firstName: string, isMe = false): MemberEncuentroFace {
  return { firstName, lastInitial: 'X', photoUrl: null, photoId: null, isMe }
}

function make(
  overrides: Partial<Omit<MemberEncuentro, 'viewer'>> = {},
  viewer = {},
): MemberEncuentro {
  return {
    id: 10,
    groupId: 1,
    groupSize: 1,
    title: 'Fiesta de fin de año',
    description: 'Una noche para festejar.',
    whatToBring: null,
    linkUrl: null,
    linkLabel: null,
    showGoingCount: true,
    cover: { kind: 'dibujo', key: 'arena', url: null },
    date: '2026-12-19',
    startTime: '21:00',
    arrivalTime: null,
    timezone: 'America/Argentina/Buenos_Aires',
    place: { branchId: null, name: 'Salón Arenas', address: null, previousName: null },
    mode: 'asisto',
    scheduleId: null,
    auraAmount: 1,
    whoCanJoin: 'todos',
    capacity: null,
    goingCount: 132,
    waitlistCount: 0,
    status: 'activo',
    started: false,
    change: null,
    viewer: {
      state: 'none',
      waitlistPosition: null,
      eligible: true,
      auraEarned: 0,
      visible: true,
      canSeeList: true,
      listReason: 'ok',
      ...viewer,
    },
    faces: [
      face('Martina'),
      face('Lucas'),
      face('Sofía'),
      face('Mora'),
      face('Tomás'),
      face('Ana'),
    ],
    listAvailable: true,
    otherDates: [],
    ...overrides,
  }
}

// Hoy (hora local, sin 'Z'): 10 de diciembre de 2026.
const NOW = new Date(2026, 11, 10, 15, 30)

function plus(days: number): string {
  const d = new Date(2026, 11, 10 + days)
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${mm}-${dd}`
}

describe('encuentroCtaState (D-12)', () => {
  it('asisto: propio, hay lugar y no se anotó', () => {
    expect(encuentroCtaState(make())).toBe('asisto')
  })

  it('asisto: con cupo y lugar libre', () => {
    expect(encuentroCtaState(make({ capacity: 20, goingCount: 14 }))).toBe('asisto')
  })

  it('lleno: cupo completo sin anotarse', () => {
    expect(encuentroCtaState(make({ capacity: 20, goingCount: 20, waitlistCount: 3 }))).toBe(
      'lleno',
    )
  })

  it('vas: viewer.state asiste', () => {
    expect(encuentroCtaState(make({}, { state: 'asiste' }))).toBe('vas')
  })

  it('espera: viewer.state espera', () => {
    expect(encuentroCtaState(make({}, { state: 'espera', waitlistPosition: 2 }))).toBe('espera')
  })

  it('reservar: reservable sin reserva', () => {
    expect(encuentroCtaState(make({ mode: 'reservable', scheduleId: 7 }))).toBe('reservar')
  })

  it('reservado: reservable con reserva en esa fecha', () => {
    expect(
      encuentroCtaState(make({ mode: 'reservable', scheduleId: 7 }, { state: 'reservado' })),
    ).toBe('reservado')
  })

  it('cancelado: gana sobre todo lo demás', () => {
    expect(
      encuentroCtaState(make({ status: 'cancelado', started: true }, { state: 'asiste' })),
    ).toBe('cancelado')
  })

  it('vas gana sobre empezado: el que se anotó sigue viendo "Vas"', () => {
    expect(encuentroCtaState(make({ started: true }, { state: 'asiste' }))).toBe('vas')
  })

  it('empezado: ya arrancó y no se había anotado', () => {
    expect(encuentroCtaState(make({ started: true }))).toBe('empezado')
  })

  it('no_habilitado: no cumple "quién puede anotarse"', () => {
    expect(encuentroCtaState(make({ whoCanJoin: 'activos' }, { eligible: false }))).toBe(
      'no_habilitado',
    )
  })

  it('no_habilitado gana sobre lleno y reservar', () => {
    expect(encuentroCtaState(make({ capacity: 5, goingCount: 5 }, { eligible: false }))).toBe(
      'no_habilitado',
    )
    expect(
      encuentroCtaState(make({ mode: 'reservable', scheduleId: 7 }, { eligible: false })),
    ).toBe('no_habilitado')
  })

  it('un cupo de 0 anotados con capacidad no está lleno', () => {
    expect(encuentroCtaState(make({ capacity: 10, goingCount: 0 }))).toBe('asisto')
  })
})

describe('goingCounter (D-20)', () => {
  it('sin cupo: "132 van"', () => {
    expect(goingCounter(make())).toEqual({ main: '132', suffix: 'van', waitLine: null })
  })

  it('con cupo: "14 de 20 lugares"', () => {
    expect(goingCounter(make({ capacity: 20, goingCount: 14 }))).toEqual({
      main: '14',
      suffix: 'de 20 lugares',
      waitLine: null,
    })
  })

  it('nadie anotado: el contador queda vacío (UAT 2026-12-02, sin "Sé el primero")', () => {
    expect(goingCounter(make({ goingCount: 0 }))).toEqual({
      main: '',
      suffix: '',
      waitLine: null,
    })
    expect(goingCounter(make({ goingCount: 0, capacity: 20 }))).toEqual({
      main: '',
      suffix: '',
      waitLine: null,
    })
  })

  it('lleno con espera: segundo renglón "4 en lista de espera"', () => {
    expect(goingCounter(make({ capacity: 20, goingCount: 20, waitlistCount: 4 }))).toEqual({
      main: '20',
      suffix: 'de 20 lugares',
      waitLine: '4 en lista de espera',
    })
  })

  it('un solo anotado: concordancia en singular', () => {
    expect(goingCounter(make({ goingCount: 1 })).suffix).toBe('va')
    expect(goingCounter(make({ goingCount: 1, capacity: 1 })).suffix).toBe('de 1 lugar')
  })
})

describe('cardFaceCount', () => {
  it('3 caras sin cupo y sin Aura de fondo', () => {
    expect(cardFaceCount(make({ auraAmount: 0 }), 'asisto')).toBe(3)
  })

  it('2 caras con cupo', () => {
    expect(cardFaceCount(make({ capacity: 20, goingCount: 14 }), 'asisto')).toBe(2)
  })

  it('anotado también muestra caras', () => {
    expect(cardFaceCount(make({}, { state: 'asiste' }), 'vas')).toBe(3)
  })

  it('0 si quien mira no puede ver la lista', () => {
    expect(cardFaceCount(make({}, { canSeeList: false, listReason: 'oculto' }), 'asisto')).toBe(0)
  })

  it('0 en espera y en lleno', () => {
    expect(cardFaceCount(make({}, { state: 'espera' }), 'espera')).toBe(0)
    expect(cardFaceCount(make({ capacity: 20, goingCount: 20 }), 'lleno')).toBe(0)
  })

  it('0 si la lista todavía no está disponible', () => {
    expect(cardFaceCount(make({ listAvailable: false, faces: [] }), 'reservar')).toBe(0)
  })

  it('no pasa de las caras que mandó el servidor', () => {
    expect(cardFaceCount(make({ faces: [face('Martina')] }), 'asisto')).toBe(1)
  })

  // Fase 220.1 (UI-SPEC §1): con el Aura de fondo el pie dibuja como máximo 2 caras.
  describe('con el Aura de fondo (fase 220.1)', () => {
    const rows: Array<{
      name: string
      e: MemberEncuentro
      state: Parameters<typeof cardFaceCount>[1]
      expected: number
    }> = [
      {
        name: 'sin cupo, Aura 1, botón Asisto: 2 (antes 3)',
        e: make(),
        state: 'asisto',
        expected: 2,
      },
      {
        name: 'sin cupo, Aura 3, botón Asisto: 2',
        e: make({ auraAmount: 3 }),
        state: 'asisto',
        expected: 2,
      },
      {
        name: 'sin cupo, Aura 0: 3 (no hay fondo)',
        e: make({ auraAmount: 0 }),
        state: 'asisto',
        expected: 3,
      },
      {
        name: 'sin cupo, Aura NaN: 3 (no hay fondo)',
        e: make({ auraAmount: Number.NaN }),
        state: 'asisto',
        expected: 3,
      },
      {
        name: 'anotado (botón Vas) con Aura 3: 3 (no hay fondo, no se achica)',
        e: make({ auraAmount: 3 }, { state: 'asiste' }),
        state: 'vas',
        expected: 3,
      },
      {
        name: 'cancelado con Aura 3: 3 (no hay fondo)',
        e: make({ auraAmount: 3, status: 'cancelado' }),
        state: 'cancelado',
        expected: 3,
      },
      {
        name: 'reservable con Aura 3: 3 (no hay fondo)',
        e: make({ mode: 'reservable', scheduleId: 7, auraAmount: 3 }),
        state: 'reservar',
        expected: 3,
      },
      {
        name: 'con cupo y Aura: 2',
        e: make({ capacity: 20, goingCount: 14, auraAmount: 3 }),
        state: 'asisto',
        expected: 2,
      },
      {
        name: 'con cupo y sin Aura: 2 (la regla no agrega caras)',
        e: make({ capacity: 20, goingCount: 14, auraAmount: 0 }),
        state: 'asisto',
        expected: 2,
      },
      {
        name: 'con fondo y una sola cara del servidor: 1',
        e: make({ faces: [face('Martina')] }),
        state: 'asisto',
        expected: 1,
      },
      {
        name: 'con fondo, sin permiso para ver la lista: 0',
        e: make({}, { canSeeList: false, listReason: 'oculto' }),
        state: 'asisto',
        expected: 0,
      },
      {
        name: 'con fondo, lista no disponible: 0',
        e: make({ listAvailable: false, faces: [] }),
        state: 'asisto',
        expected: 0,
      },
      {
        name: 'en lista de espera con Aura: 0',
        e: make({ auraAmount: 3 }, { state: 'espera' }),
        state: 'espera',
        expected: 0,
      },
      {
        name: 'lleno con Aura: 0',
        e: make({ capacity: 20, goingCount: 20, auraAmount: 3 }),
        state: 'lleno',
        expected: 0,
      },
    ]

    it.each(rows)('$name', ({ e, state, expected }) => {
      expect(cardFaceCount(e, state)).toBe(expected)
    })

    it('coherencia: si hay Aura de fondo, el pie dibuja 2 caras o menos', () => {
      for (const row of rows) {
        if (asistoAuraBackdrop(row.e) !== null) {
          expect(cardFaceCount(row.e, encuentroCtaState(row.e))).toBeLessThanOrEqual(2)
        }
      }
    })
  })
})

describe('relativeFutureLabel', () => {
  it('mismo día: "hoy"', () => {
    expect(relativeFutureLabel(plus(0), NOW)).toBe('hoy')
  })

  it('+1: "mañana"', () => {
    expect(relativeFutureLabel(plus(1), NOW)).toBe('mañana')
  })

  it('+5: "en 5 días"', () => {
    expect(relativeFutureLabel(plus(5), NOW)).toBe('en 5 días')
  })

  it('+13: "en 13 días"', () => {
    expect(relativeFutureLabel(plus(13), NOW)).toBe('en 13 días')
  })

  it('+14: "en 2 semanas"', () => {
    expect(relativeFutureLabel(plus(14), NOW)).toBe('en 2 semanas')
  })

  it('+23: "en 3 semanas" (semanas hacia abajo)', () => {
    expect(relativeFutureLabel(plus(23), NOW)).toBe('en 3 semanas')
  })

  it('una fecha pasada se trata como "hoy"', () => {
    expect(relativeFutureLabel(plus(-2), NOW)).toBe('hoy')
  })

  it('con zona de la sede, el día sale de esa zona y no del teléfono', () => {
    // 11 dic 02:30 UTC es todavía 10 dic en Buenos Aires.
    const lateUtc = new Date(Date.UTC(2026, 11, 11, 2, 30))
    expect(relativeFutureLabel('2026-12-11', lateUtc, 'America/Argentina/Buenos_Aires')).toBe(
      'mañana',
    )
  })
})

describe('fechas en español', () => {
  it('cardDateLine con día en mayúscula y hora sin cero inicial', () => {
    expect(cardDateLine('2026-12-19', '21:00')).toBe('Sábado 19 de diciembre · 21:00')
    expect(cardDateLine('2026-12-19', '09:00')).toBe('Sábado 19 de diciembre · 9:00')
  })

  it('longDateLine para la página', () => {
    expect(longDateLine('2026-12-19', '21:00')).toBe('Sábado 19 de diciembre, 21:00 hs')
    expect(longDateLine('2027-01-03', '09:30')).toBe('Domingo 3 de enero, 9:30 hs')
  })

  it('dateBadge: mes en mayúsculas y día', () => {
    expect(dateBadge('2026-12-19')).toEqual({ month: 'DIC', day: 19 })
    expect(dateBadge('2027-03-02')).toEqual({ month: 'MAR', day: 2 })
  })

  it('pageKicker de la portada', () => {
    expect(pageKicker('2026-12-19', '21:00')).toBe('SÁBADO · 21:00 HS')
  })
})

describe('namesLine', () => {
  it('quien mira, una cara más y el resto', () => {
    expect(namesLine([face('Vos', true), face('Martina')], 132)).toBe('Vos, Martina y 130 más')
  })

  it('sin quien mira: dos nombres y el resto', () => {
    expect(namesLine([face('Martina'), face('Lucas')], 132)).toBe('Martina, Lucas y 130 más')
  })

  it('dos caras y dos anotados: "Martina y Lucas"', () => {
    expect(namesLine([face('Martina'), face('Lucas')], 2)).toBe('Martina y Lucas')
  })

  it('una cara y un anotado: "Martina"', () => {
    expect(namesLine([face('Martina')], 1)).toBe('Martina')
  })

  it('una cara y más anotados ocultos: "Martina y 4 más"', () => {
    expect(namesLine([face('Martina')], 5)).toBe('Martina y 4 más')
  })

  it('sin caras: vacío', () => {
    expect(namesLine([], 0)).toBe('')
  })

  it('usa solo el nombre de pila, nunca la inicial', () => {
    expect(namesLine([face('Martina'), face('Lucas')], 2)).not.toContain('X')
  })
})

describe('changeNotice', () => {
  const going = { state: 'asiste' } as const

  it('cambió el lugar', () => {
    const e = make(
      {
        place: { branchId: null, name: 'Parque Sur', address: null, previousName: 'Salón Arenas' },
        change: { fields: ['lugar'], at: '2026-12-01T10:00:00.000Z' },
      },
      going,
    )
    expect(changeNotice(e)).toEqual({
      kind: 'cambio',
      icon: 'edit_location_alt',
      title: 'Cambió el lugar',
      detail: 'Ahora es en Parque Sur.',
    })
  })

  it('cambió la hora', () => {
    const e = make({ change: { fields: ['hora'], at: '2026-12-01T10:00:00.000Z' } }, going)
    expect(changeNotice(e)).toEqual({
      kind: 'cambio',
      icon: 'schedule',
      title: 'Cambió la hora',
      detail: 'Ahora empieza a las 21:00.',
    })
  })

  it('cambió la fecha', () => {
    const e = make({ change: { fields: ['fecha'], at: '2026-12-01T10:00:00.000Z' } }, going)
    expect(changeNotice(e)).toEqual({
      kind: 'cambio',
      icon: 'schedule',
      title: 'Cambió la fecha',
      detail: 'Ahora es el sábado 19 de diciembre.',
    })
  })

  it('dos campos: "Cambiaron los datos"', () => {
    const e = make({ change: { fields: ['hora', 'lugar'], at: '2026-12-01T10:00:00.000Z' } }, going)
    expect(changeNotice(e)).toEqual({
      kind: 'cambio',
      icon: 'schedule',
      title: 'Cambiaron los datos',
      detail: 'Revisá la fecha, la hora y el lugar.',
    })
  })

  it('cancelado con inscripción', () => {
    const e = make({ status: 'cancelado' }, going)
    expect(changeNotice(e)).toEqual({
      kind: 'cancelado',
      icon: 'event_busy',
      title: 'Se canceló este encuentro',
      detail: 'Te avisamos porque habías puesto "Asisto".',
    })
  })

  it('cancelado también avisa a quien estaba en la espera', () => {
    expect(changeNotice(make({ status: 'cancelado' }, { state: 'espera' }))?.kind).toBe('cancelado')
  })

  it('sin inscripción: null', () => {
    expect(changeNotice(make({ status: 'cancelado' }))).toBeNull()
    expect(
      changeNotice(make({ change: { fields: ['lugar'], at: '2026-12-01T10:00:00.000Z' } })),
    ).toBeNull()
  })

  it('anotado sin cambios: null', () => {
    expect(changeNotice(make({}, going))).toBeNull()
  })

  it('cambio de lugar sin nombre de lugar: detalle genérico', () => {
    const e = make(
      {
        place: { branchId: null, name: '', address: null, previousName: null },
        change: { fields: ['lugar'], at: '2026-12-01T10:00:00.000Z' },
      },
      going,
    )
    expect(changeNotice(e)?.detail).toBe('Revisá la fecha, la hora y el lugar.')
  })
})

describe('auraPill (D-16, D-18)', () => {
  it('Aura 0: no se muestra', () => {
    expect(auraPill(make({ auraAmount: 0 }))).toBeNull()
  })

  it('reservable: no se muestra', () => {
    expect(auraPill(make({ mode: 'reservable', scheduleId: 7, auraAmount: 0 }))).toBeNull()
    expect(auraPill(make({ mode: 'reservable', scheduleId: 7, auraAmount: 1 }))).toBeNull()
  })

  it('antes de anotarse', () => {
    expect(auraPill(make())).toBe('+1 de Aura por anotarte')
    expect(auraPill(make({ auraAmount: 3 }))).toBe('+3 de Aura por anotarte')
  })

  it('anotado: lo que sumó', () => {
    expect(auraPill(make({ auraAmount: 2 }, { state: 'asiste', auraEarned: 2 }))).toBe(
      'Sumaste 2 de Aura por anotarte',
    )
  })

  it('anotado sin Aura vigente (módulo apagado): no se muestra', () => {
    expect(auraPill(make({}, { state: 'asiste', auraEarned: 0 }))).toBeNull()
  })

  it('en espera, lleno, cancelado o empezado: no se muestra', () => {
    expect(auraPill(make({}, { state: 'espera' }))).toBeNull()
    expect(auraPill(make({ capacity: 5, goingCount: 5 }))).toBeNull()
    expect(auraPill(make({ status: 'cancelado' }))).toBeNull()
    expect(auraPill(make({ started: true }))).toBeNull()
  })
})

describe('asistoAuraBackdrop (fase 220.1, D-09 y D-10)', () => {
  const rows: Array<{ name: string; e: MemberEncuentro; expected: number | null }> = [
    { name: 'Aura 1, botón Asisto: 1', e: make({ auraAmount: 1 }), expected: 1 },
    { name: 'Aura 3, botón Asisto: 3 (el Aura real)', e: make({ auraAmount: 3 }), expected: 3 },
    { name: 'Aura 5, botón Asisto: 5', e: make({ auraAmount: 5 }), expected: 5 },
    {
      name: 'con cupo y lugar libre: se muestra',
      e: make({ capacity: 20, goingCount: 14, auraAmount: 2 }),
      expected: 2,
    },
    { name: 'Aura 0: nada', e: make({ auraAmount: 0 }), expected: null },
    { name: 'Aura negativa: nada (nunca "+-1")', e: make({ auraAmount: -1 }), expected: null },
    { name: 'Aura NaN: nada (nunca "+NaN")', e: make({ auraAmount: Number.NaN }), expected: null },
    {
      name: 'ya anotado: nada',
      e: make({ auraAmount: 3 }, { state: 'asiste' }),
      expected: null,
    },
    {
      name: 'en lista de espera: nada',
      e: make({ auraAmount: 3 }, { state: 'espera' }),
      expected: null,
    },
    {
      name: 'cupo lleno (el botón es Lista de espera): nada',
      e: make({ capacity: 20, goingCount: 20, auraAmount: 3 }),
      expected: null,
    },
    { name: 'cancelado: nada', e: make({ auraAmount: 3, status: 'cancelado' }), expected: null },
    { name: 'ya empezó: nada', e: make({ auraAmount: 3, started: true }), expected: null },
    {
      name: 'alumno no habilitado: nada',
      e: make({ auraAmount: 3 }, { eligible: false }),
      expected: null,
    },
    {
      name: 'reservable con Aura 0: nada',
      e: make({ mode: 'reservable', scheduleId: 7, auraAmount: 0 }),
      expected: null,
    },
    {
      name: 'reservable con Aura 3 (dato que el servidor no manda hoy): nada',
      e: make({ mode: 'reservable', scheduleId: 7, auraAmount: 3 }),
      expected: null,
    },
  ]

  it('la tabla tiene al menos 13 filas', () => {
    expect(rows.length).toBeGreaterThanOrEqual(13)
  })

  it.each(rows)('$name', ({ e, expected }) => {
    expect(asistoAuraBackdrop(e)).toBe(expected)
  })

  it('coherencia con el botón: si hay fondo, el botón que se ve es Asisto', () => {
    for (const row of rows) {
      if (asistoAuraBackdrop(row.e) !== null) {
        expect(encuentroCtaState(row.e)).toBe('asisto')
      }
    }
  })
})

describe('attendWithAura (nombre accesible del botón de anotarse)', () => {
  it('con "Asisto" dice cuánta Aura suma', () => {
    expect(attendWithAura(ENCUENTROS_COPY.attend, 3)).toBe('Asisto. Sumás 3 de Aura')
    expect(attendWithAura(ENCUENTROS_COPY.attend, 1)).toBe('Asisto. Sumás 1 de Aura')
  })

  it('con "Yo también" lo dice como frase: "Yo también voy. Sumás 3 de Aura"', () => {
    expect(attendWithAura(ENCUENTROS_COPY.attendToo, 3)).toBe('Yo también voy. Sumás 3 de Aura')
  })

  it('arranca con lo que se ve escrito en el botón', () => {
    expect(attendWithAura(ENCUENTROS_COPY.attend, 2).startsWith(ENCUENTROS_COPY.attend)).toBe(true)
    expect(attendWithAura(ENCUENTROS_COPY.attendToo, 2).startsWith(ENCUENTROS_COPY.attendToo)).toBe(
      true,
    )
  })
})

describe('goingWithAura (nombre accesible del botón ya anotado)', () => {
  it('con Aura ganada la dice; sin Aura queda "Vas"', () => {
    expect(goingWithAura(5)).toBe('Vas. Sumaste 5 de Aura')
    expect(goingWithAura(0)).toBe('Vas')
  })
})

describe('attendLabel (sketch 047: la palabra del botón)', () => {
  it('tarjeta con anotados: "Yo también"', () => {
    expect(attendLabel(make({ goingCount: 12 }), 'card')).toBe('Yo también')
  })

  it('tarjeta con cupo y anotados: "Yo también" (el contador dice "de 20 lugares")', () => {
    expect(attendLabel(make({ capacity: 20, goingCount: 14 }), 'card')).toBe('Yo también')
  })

  it('tarjeta con la cantidad oculta: el contador dice "van", así que "Yo también"', () => {
    const e = make({ showGoingCount: false, capacity: null, goingCount: 12 })
    expect(goingCounter(e)).toMatchObject({ main: '', suffix: 'van' })
    expect(attendLabel(e, 'card')).toBe('Yo también')
  })

  it('tarjeta sin anotados: "Asisto"', () => {
    expect(attendLabel(make({ goingCount: 0 }), 'card')).toBe('Asisto')
  })

  it('tarjeta sin anotados y con la cantidad oculta: "Asisto" (el contador queda vacío)', () => {
    expect(attendLabel(make({ showGoingCount: false, goingCount: 0 }), 'card')).toBe('Asisto')
  })

  it('tarjeta con el contador vacío (solo la espera, sin anotados): "Asisto"', () => {
    const e = make({ goingCount: 0, waitlistCount: 3 })
    const c = goingCounter(e)
    expect(c.main === '' && c.suffix === '' && c.waitLine !== null).toBe(true)
    expect(attendLabel(e, 'card')).toBe('Asisto')
  })

  it('página con anotados: "Asisto"', () => {
    expect(attendLabel(make({ goingCount: 12 }), 'page')).toBe('Asisto')
  })

  it('página sin anotados: "Asisto"', () => {
    expect(attendLabel(make({ goingCount: 0 }), 'page')).toBe('Asisto')
  })
})

describe('inviteTimes (cuántas veces invita la ficha)', () => {
  it.each([
    [0, 0],
    [1, 1],
    [2, 2],
    [3, 2],
    [4, 3],
    [5, 3],
    [8, 3],
    [-1, 0],
    [-7, 0],
    [Number.NaN, 0],
    [Number.POSITIVE_INFINITY, 3],
  ])('Aura %s: %s', (aura, expected) => {
    expect(inviteTimes(aura)).toBe(expected)
  })
})

describe('nextCtaPhase (máquina de fases del botón)', () => {
  const rows: Array<{
    name: string
    phase: CtaPhase
    event: CtaEvent
    going: boolean
    expected: CtaPhase
  }> = [
    {
      name: 'reposo + toque: recompensa',
      phase: 'rest',
      event: 'tap',
      going: false,
      expected: 'reward',
    },
    {
      name: 'reposo + llegó anotado de otro lado: anotado, sin animación',
      phase: 'rest',
      event: 'going-on',
      going: true,
      expected: 'going',
    },
    {
      name: 'recompensa + fin de animación con anotado: anotado',
      phase: 'reward',
      event: 'anim-end',
      going: true,
      expected: 'going',
    },
    {
      name: 'recompensa + fin de animación sin anotado: sigue esperando al servidor',
      phase: 'reward',
      event: 'anim-end',
      going: false,
      expected: 'reward',
    },
    {
      name: 'recompensa + el servidor confirmó con la animación en curso: sigue en recompensa',
      phase: 'reward',
      event: 'going-on',
      going: true,
      expected: 'reward',
    },
    {
      name: 'recompensa + terminó el pedido sin anotado (falló): baja',
      phase: 'reward',
      event: 'request-ended',
      going: false,
      expected: 'leave',
    },
    {
      name: 'recompensa + terminó el pedido con anotado (salió bien): sigue',
      phase: 'reward',
      event: 'request-ended',
      going: true,
      expected: 'reward',
    },
    {
      name: 'anotado + el encuentro dejó de ser "vas": baja',
      phase: 'going',
      event: 'going-off',
      going: false,
      expected: 'leave',
    },
    {
      name: 'baja + fin de animación: reposo',
      phase: 'leave',
      event: 'anim-end',
      going: false,
      expected: 'rest',
    },
    // Un segundo toque o cualquier otra combinación no cambia nada.
    {
      name: 'un segundo toque en recompensa no cambia nada',
      phase: 'reward',
      event: 'tap',
      going: false,
      expected: 'reward',
    },
    {
      name: 'un toque ya anotado no cambia nada',
      phase: 'going',
      event: 'tap',
      going: true,
      expected: 'going',
    },
    {
      name: 'un toque durante la baja no cambia nada',
      phase: 'leave',
      event: 'tap',
      going: false,
      expected: 'leave',
    },
    {
      name: 'reposo + terminó un pedido ajeno: reposo',
      phase: 'rest',
      event: 'request-ended',
      going: false,
      expected: 'rest',
    },
    {
      name: 'reposo + fin de animación: reposo',
      phase: 'rest',
      event: 'anim-end',
      going: false,
      expected: 'rest',
    },
    {
      name: 'reposo + going-off: reposo',
      phase: 'rest',
      event: 'going-off',
      going: false,
      expected: 'rest',
    },
    {
      name: 'recompensa + going-off: sigue',
      phase: 'reward',
      event: 'going-off',
      going: false,
      expected: 'reward',
    },
    {
      name: 'anotado + fin de animación: anotado',
      phase: 'going',
      event: 'anim-end',
      going: true,
      expected: 'going',
    },
    {
      name: 'anotado + going-on repetido: anotado',
      phase: 'going',
      event: 'going-on',
      going: true,
      expected: 'going',
    },
    {
      name: 'anotado + terminó un pedido: anotado',
      phase: 'going',
      event: 'request-ended',
      going: true,
      expected: 'going',
    },
    {
      name: 'baja + going-on: sigue la baja',
      phase: 'leave',
      event: 'going-on',
      going: true,
      expected: 'leave',
    },
    {
      name: 'baja + going-off: sigue la baja',
      phase: 'leave',
      event: 'going-off',
      going: false,
      expected: 'leave',
    },
    {
      name: 'baja + terminó un pedido: sigue la baja',
      phase: 'leave',
      event: 'request-ended',
      going: false,
      expected: 'leave',
    },
  ]

  it.each(rows)('$name', ({ phase, event, going, expected }) => {
    expect(nextCtaPhase(phase, event, going)).toBe(expected)
  })

  it('recorrido completo: toque, confirma, termina la animación, baja y vuelve al reposo', () => {
    let phase: CtaPhase = 'rest'
    phase = nextCtaPhase(phase, 'tap', false)
    phase = nextCtaPhase(phase, 'going-on', true)
    expect(phase).toBe('reward')
    phase = nextCtaPhase(phase, 'anim-end', true)
    expect(phase).toBe('going')
    phase = nextCtaPhase(phase, 'going-off', false)
    expect(phase).toBe('leave')
    phase = nextCtaPhase(phase, 'anim-end', false)
    expect(phase).toBe('rest')
  })

  it('recorrido de la falla: toque, el pedido termina sin anotar, baja y vuelve al reposo', () => {
    let phase: CtaPhase = 'rest'
    phase = nextCtaPhase(phase, 'tap', false)
    phase = nextCtaPhase(phase, 'request-ended', false)
    expect(phase).toBe('leave')
    expect(nextCtaPhase(phase, 'anim-end', false)).toBe('rest')
  })

  it('abrir la pantalla ya anotado no festeja: la fase inicial es "going" y nada la manda a "reward"', () => {
    // La fase inicial es `going ? 'going' : 'rest'`; con el encuentro ya anotado, el único camino a
    // "reward" es un toque, que en "going" no hace nada.
    const initial: CtaPhase = 'going'
    for (const event of ['tap', 'going-on', 'request-ended', 'anim-end'] as const) {
      expect(nextCtaPhase(initial, event, true)).toBe('going')
    }
  })
})

describe('textos con parámetros', () => {
  it('waitPositionLabel y pageWaitLabel', () => {
    expect(waitPositionLabel(5)).toBe('Sos el 5.º en espera')
    expect(pageWaitLabel(5)).toBe('En lista de espera · sos el 5.º')
  })

  it('goingLabel, capacityLabel y waitlistCountLabel', () => {
    expect(goingLabel(132)).toBe('van')
    expect(goingLabel(1)).toBe('va')
    expect(capacityLabel(20)).toBe('de 20 lugares')
    expect(capacityLabel(1)).toBe('de 1 lugar')
    expect(waitlistCountLabel(4)).toBe('4 en lista de espera')
  })

  it('auraNoteLabel y datesCountLabel', () => {
    expect(auraNoteLabel(1)).toBe('Sumás ✦ 1 de Aura al anotarte')
    expect(datesCountLabel(3)).toBe('3 fechas')
  })

  it('whoLabel', () => {
    expect(whoLabel(make({ whoCanJoin: 'todos' }))).toBe('Abierto a toda la comunidad')
    expect(whoLabel(make({ whoCanJoin: 'activos' }))).toBe('Solo alumnos activos')
    expect(whoLabel(make({ mode: 'reservable', scheduleId: 7 }))).toBe('Con tu plan o con un pase')
  })

  it('leaveConfirm: Aura 1, más de 1 y 0', () => {
    const one = leaveConfirm(1)
    expect(one.title).toBe('¿Te das de baja?')
    expect(one.message).toBe(
      'Tu lugar queda libre y se retira el punto de Aura que sumaste por anotarte. Si volvés a anotarte, lo recuperás.',
    )
    expect(one.ok).toBe('Darme de baja')
    expect(one.cancel).toBe('Sigo yendo')
    expect(leaveConfirm(3).message).toBe(
      'Tu lugar queda libre y se retiran los 3 puntos de Aura que sumaste por anotarte. Si volvés a anotarte, los recuperás.',
    )
    expect(leaveConfirm(0).message).toBe('Tu lugar queda libre.')
  })

  it('el diálogo de salir de la lista de espera', () => {
    expect(ENCUENTROS_COPY.leaveWaitlistConfirm).toEqual({
      title: '¿Salís de la lista de espera?',
      message: 'Perdés tu lugar en la fila.',
      ok: 'Salir de la lista',
      cancel: 'Me quedo',
    })
  })

  it('attendSuccess con y sin Aura', () => {
    expect(attendSuccess('Fiesta', 1)).toBe('Vas a Fiesta. Sumaste 1 de Aura.')
    expect(attendSuccess('Fiesta', 0)).toBe('Vas a Fiesta.')
  })

  it('leaveSuccess con y sin Aura', () => {
    expect(leaveSuccess(1)).toBe('Te diste de baja. Se retiró 1 de Aura.')
    expect(leaveSuccess(0)).toBe('Te diste de baja.')
  })

  it('changeDetail', () => {
    expect(changeDetail.lugar('Parque Sur')).toBe('Ahora es en Parque Sur.')
    expect(changeDetail.hora('9:00')).toBe('Ahora empieza a las 9:00.')
    expect(changeDetail.fecha('sábado 19 de diciembre')).toBe('Ahora es el sábado 19 de diciembre.')
    expect(changeDetail.varios).toBe('Revisá la fecha, la hora y el lugar.')
  })

  it('hiddenSheetNotice y noPlanNotice', () => {
    expect(hiddenSheetNotice(12)).toBe(
      'Estás oculto en las listas, por eso ves solo el número: van 12.',
    )
    expect(noPlanNotice(12)).toBe(
      'Van 12. La lista con nombres la ven los alumnos con plan vigente.',
    )
  })
})

describe('otherDateChip', () => {
  const base = {
    id: 11,
    date: '2026-12-05',
    startTime: '21:00',
    status: 'activo' as const,
    viewerState: 'none' as const,
    full: false,
  }

  it('la actual: "Esta"', () => {
    expect(otherDateChip({ ...base, id: 10 }, 10)).toMatchObject({
      label: 'Esta',
      current: true,
      struck: false,
      dateLabel: 'sáb 5 dic',
    })
  })

  it('anotado: "Vas"', () => {
    expect(otherDateChip({ ...base, viewerState: 'asiste' }, 10)).toMatchObject({
      label: 'Vas',
      current: false,
    })
  })

  it('en espera: "En espera"', () => {
    expect(otherDateChip({ ...base, viewerState: 'espera' }, 10).label).toBe('En espera')
  })

  it('lleno: "Lleno"', () => {
    expect(otherDateChip({ ...base, full: true }, 10).label).toBe('Lleno')
  })

  it('cancelado: "Se canceló" y tachado', () => {
    expect(otherDateChip({ ...base, status: 'cancelado' }, 10)).toMatchObject({
      label: 'Se canceló',
      struck: true,
    })
  })

  it('el resto: "Sin anotarte"', () => {
    expect(otherDateChip(base, 10).label).toBe('Sin anotarte')
  })

  it('anotado gana sobre lleno', () => {
    expect(otherDateChip({ ...base, viewerState: 'asiste', full: true }, 10).label).toBe('Vas')
  })
})

describe('allDateChips', () => {
  it('suma la fecha actual y ordena por fecha y hora', () => {
    const e = make({
      id: 10,
      date: '2026-12-19',
      otherDates: [
        {
          id: 12,
          date: '2026-12-26',
          startTime: '21:00',
          status: 'activo',
          viewerState: 'none',
          full: false,
        },
        {
          id: 11,
          date: '2026-12-12',
          startTime: '21:00',
          status: 'activo',
          viewerState: 'asiste',
          full: false,
        },
      ],
    })
    const chips = allDateChips(e)
    expect(chips.map((c) => c.id)).toEqual([11, 10, 12])
    expect(chips.map((c) => c.label)).toEqual(['Vas', 'Esta', 'Sin anotarte'])
  })

  it('sin otras fechas: lista vacía (no hay grupo)', () => {
    expect(allDateChips(make())).toEqual([])
  })
})

describe('mapsUrl (T-219-39)', () => {
  it('arma siempre la URL de Google Maps con la consulta codificada', () => {
    expect(mapsUrl('Av. Constitución 5800')).toBe(
      'https://www.google.com/maps/search/?api=1&query=Av.%20Constituci%C3%B3n%205800',
    )
  })

  it('sin consulta: null', () => {
    expect(mapsUrl(null)).toBeNull()
    expect(mapsUrl('   ')).toBeNull()
  })

  it('una URL escrita en la dirección queda codificada, nunca se abre tal cual', () => {
    const url = mapsUrl('https://evil.example/x?a=1&b=2')
    expect(url?.startsWith('https://www.google.com/maps/search/?api=1&query=')).toBe(true)
    expect(url).not.toContain('&b=2')
  })

  it('mapsUrlFor: la dirección escrita manda', () => {
    const e = make({
      place: {
        branchId: null,
        name: 'Salón Arenas',
        address: 'Av. Constitución 5800',
        previousName: null,
      },
    })
    expect(mapsUrlFor(e)).toContain('Constituci%C3%B3n')
  })

  it('mapsUrlFor: sin dirección, el nombre de la sede', () => {
    const e = make({
      place: { branchId: 4, name: 'Sede Mario Bravo', address: null, previousName: null },
    })
    expect(mapsUrlFor(e)).toContain('Sede%20Mario%20Bravo')
  })

  it('mapsUrlFor: sin dirección ni sede, null', () => {
    expect(mapsUrlFor(make())).toBeNull()
  })
})

describe('errorMessageForCode', () => {
  it('lleno al anotarse', () => {
    expect(errorMessageForCode('ENCUENTRO_LLENO', 'attend')).toBe(
      'Se llenó justo. Podés anotarte en la lista de espera.',
    )
  })

  it('empezado al darse de baja', () => {
    expect(errorMessageForCode('ENCUENTRO_EMPEZADO', 'leave')).toBe(
      'El encuentro ya empezó: no podés darte de baja.',
    )
  })

  it('empezado al anotarse', () => {
    expect(errorMessageForCode('ENCUENTRO_EMPEZADO', 'attend')).toBe('Este encuentro ya empezó.')
  })

  it('no habilitado', () => {
    expect(errorMessageForCode('ENCUENTRO_NO_HABILITADO', 'attend')).toBe(
      'Este encuentro es solo para alumnos activos.',
    )
  })

  it('cancelado y no encontrado', () => {
    expect(errorMessageForCode('ENCUENTRO_CANCELADO', 'attend')).toBe('Este encuentro se canceló.')
    expect(errorMessageForCode('ENCUENTRO_NO_ENCONTRADO', 'leave')).toBe(
      'Este encuentro ya no está disponible.',
    )
  })

  it('desconocido o sin código', () => {
    expect(errorMessageForCode('OTRO', 'attend')).toBe('No pudimos anotarte. Probá de nuevo.')
    expect(errorMessageForCode(null, 'attend')).toBe('No pudimos anotarte. Probá de nuevo.')
    expect(errorMessageForCode(null, 'leave')).toBe('No pudimos darte de baja. Probá de nuevo.')
  })
})

describe('attendeesSubtitle (hoja "Quiénes van")', () => {
  function view(overrides: Partial<EncuentroAttendeesView>): EncuentroAttendeesView {
    return {
      total: 132,
      canSeeList: true,
      reason: 'ok',
      attendees: [],
      hiddenCount: 0,
      viewer: { visible: true, noticeSeen: true },
      capacity: null,
      waitlistCount: 0,
      title: 'Fiesta',
      date: '2026-12-19',
      ...overrides,
    }
  }

  it('sin cupo: cantidad y fecha', () => {
    expect(attendeesSubtitle(view({}))).toBe('132 van · sábado 19 de diciembre')
  })

  it('con cupo y espera', () => {
    expect(attendeesSubtitle(view({ total: 30, capacity: 30, waitlistCount: 4 }))).toBe(
      '30 de 30 lugares · 4 en lista de espera',
    )
  })

  it('con cupo y sin espera', () => {
    expect(attendeesSubtitle(view({ total: 14, capacity: 20 }))).toBe('14 de 20 lugares')
  })
})

describe('textos: D-15 (nunca "evento" ni "ranking")', () => {
  function strings(value: unknown): string[] {
    if (typeof value === 'string') return [value]
    if (typeof value === 'function') return []
    if (value && typeof value === 'object') return Object.values(value).flatMap(strings)
    return []
  }

  it('ningún valor de ENCUENTROS_COPY los dice', () => {
    const all = strings(ENCUENTROS_COPY)
    expect(all.length).toBeGreaterThan(40)
    for (const s of all) {
      expect(s.toLowerCase()).not.toContain('evento')
      expect(s.toLowerCase()).not.toContain('ranking')
    }
  })

  it('tampoco las funciones de texto con valores de ejemplo', () => {
    const samples = [
      goingLabel(3),
      capacityLabel(20),
      waitlistCountLabel(2),
      waitPositionLabel(2),
      pageWaitLabel(2),
      auraNoteLabel(2),
      datesCountLabel(2),
      attendSuccess('Fiesta', 2),
      leaveSuccess(2),
      leaveConfirm(2).message,
      hiddenSheetNotice(3),
      noPlanNotice(3),
    ]
    for (const s of samples) {
      expect(s.toLowerCase()).not.toContain('evento')
      expect(s.toLowerCase()).not.toContain('ranking')
    }
  })
})

describe('"Mostrar cuántos van" apagado (sin número)', () => {
  const hidden = { showGoingCount: false, capacity: null }

  it('isGoingCountHidden: solo sin cupo y con el interruptor apagado', () => {
    expect(isGoingCountHidden(hidden)).toBe(true)
    expect(isGoingCountHidden({ showGoingCount: true, capacity: null })).toBe(false)
    // Con cupo el número se ve siempre, aunque el servidor mande false.
    expect(isGoingCountHidden({ showGoingCount: false, capacity: 20 })).toBe(false)
  })

  it('goingCounter: solo "van", sin número', () => {
    expect(goingCounter(make(hidden))).toEqual({ main: '', suffix: 'van', waitLine: null })
  })

  it('goingCounter: sin número también con un solo anotado ("van")', () => {
    expect(goingCounter(make({ ...hidden, goingCount: 1 }))).toEqual({
      main: '',
      suffix: 'van',
      waitLine: null,
    })
  })

  it('goingCounter: con 0 anotados no cambia nada', () => {
    expect(goingCounter(make({ ...hidden, goingCount: 0 }))).toEqual({
      main: '',
      suffix: '',
      waitLine: null,
    })
  })

  it('goingCounter: con cupo se ve el número aunque el servidor mande false', () => {
    expect(goingCounter(make({ showGoingCount: false, capacity: 20, goingCount: 14 }))).toEqual({
      main: '14',
      suffix: 'de 20 lugares',
      waitLine: null,
    })
  })

  it('namesLine: "Vos, Martina y otros" en vez de "y 130 más"', () => {
    expect(namesLine([face('Vos', true), face('Martina')], 132, false)).toBe('Vos, Martina y otros')
    expect(namesLine([face('Martina'), face('Lucas')], 132, false)).toBe('Martina, Lucas y otros')
  })

  it('namesLine: con 1 o 2 anotados quedan los nombres, como hoy', () => {
    expect(namesLine([face('Martina'), face('Lucas')], 2, false)).toBe('Martina y Lucas')
    expect(namesLine([face('Martina')], 1, false)).toBe('Martina')
    expect(namesLine([], 0, false)).toBe('')
  })

  it('namesLine: sin el tercer argumento sigue diciendo el número', () => {
    expect(namesLine([face('Martina'), face('Lucas')], 132)).toBe('Martina, Lucas y 130 más')
  })

  it('attendeesSubtitle: "van · fecha" sin número, y con cupo el número siempre', () => {
    const view = { capacity: null, total: 132, waitlistCount: 0, date: '2026-12-19' }
    expect(attendeesSubtitle(view, false)).toBe('van · sábado 19 de diciembre')
    expect(attendeesSubtitle(view, true)).toBe('132 van · sábado 19 de diciembre')
    expect(attendeesSubtitle({ ...view, capacity: 20, total: 14 }, false)).toBe('14 de 20 lugares')
  })
})

describe('enlace externo de la página', () => {
  it('isHttpsUrl: solo https', () => {
    expect(isHttpsUrl('https://venti.com.ar/x')).toBe(true)
    expect(isHttpsUrl('  https://venti.com.ar/x ')).toBe(true)
    expect(isHttpsUrl('http://venti.com.ar/x')).toBe(false)
    expect(isHttpsUrl('javascript:alert(1)')).toBe(false)
    expect(isHttpsUrl('//venti.com.ar')).toBe(false)
    expect(isHttpsUrl('')).toBe(false)
    expect(isHttpsUrl(null)).toBe(false)
    expect(isHttpsUrl(undefined)).toBe(false)
  })

  it('linkButton: sin enlace no hay botón', () => {
    expect(linkButton(make())).toBeNull()
  })

  it('linkButton: con enlace y sin texto dice "Comprar entradas"', () => {
    expect(linkButton(make({ linkUrl: 'https://venti.com.ar/x', linkLabel: null }))).toEqual({
      url: 'https://venti.com.ar/x',
      label: 'Comprar entradas',
    })
    expect(linkButton(make({ linkUrl: 'https://venti.com.ar/x', linkLabel: '   ' }))?.label).toBe(
      'Comprar entradas',
    )
  })

  it('linkButton: usa el texto del admin', () => {
    expect(linkButton(make({ linkUrl: 'https://venti.com.ar/x', linkLabel: 'Entradas' }))).toEqual({
      url: 'https://venti.com.ar/x',
      label: 'Entradas',
    })
  })

  it('linkButton: un enlace que no es https no dibuja el botón (segundo control)', () => {
    expect(linkButton(make({ linkUrl: 'http://venti.com.ar/x', linkLabel: 'Entradas' }))).toBeNull()
    expect(linkButton(make({ linkUrl: 'javascript:alert(1)' }))).toBeNull()
  })
})
