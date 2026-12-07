import { describe, it, expect } from 'vitest'
import {
  allDateChips,
  attendeesSubtitle,
  asistoAuraBackdrop,
  attendAriaLabel,
  attendButtonLabel,
  cardDateLine,
  cardFaceCount,
  cardGoingCounter,
  celebratingAfterPhase,
  changeNotice,
  dateBadge,
  encuentroCtaState,
  errorMessageForCode,
  goingCounter,
  goingLinkButton,
  inviteTimes,
  isGoingCountHidden,
  isHttpsUrl,
  LINK_REVEAL_HOLD_MS,
  linkButton,
  replacesGoingLinkButton,
  longDateLine,
  mapsUrl,
  mapsUrlFor,
  namesLine,
  nextCtaPhase,
  otherDateChip,
  pageKicker,
  relativeFutureLabel,
  showsLinkButton,
  whoLabel,
  type CtaEvent,
  type CtaPhase,
  type EncuentroCtaState,
} from 'src/utils/encuentro-view'
import {
  ENCUENTROS_COPY,
  attendSuccess,
  attendViaLinkLabel,
  attendWithAura,
  capacityLabel,
  changeDetail,
  datesCountLabel,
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
    linkPremium: false,
    linkReplacesGoing: false,
    goingLabel: null,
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

  it('vas gana sobre empezado: el que se anotó sigue viendo "En lista"', () => {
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
  it('sin cupo: "132 en lista"', () => {
    expect(goingCounter(make())).toEqual({ main: '132', suffix: 'en lista', waitLine: null })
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

  it('un solo anotado: "1 en lista" (sin singular aparte)', () => {
    expect(goingCounter(make({ goingCount: 1 }))).toEqual({
      main: '1',
      suffix: 'en lista',
      waitLine: null,
    })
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
        name: 'sin cupo, Aura 1, botón Quiero ir: 2 (antes 3)',
        e: make(),
        state: 'asisto',
        expected: 2,
      },
      {
        name: 'sin cupo, Aura 3, botón Quiero ir: 2',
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
        name: 'anotado (botón En lista) con Aura 3: 3 (no hay fondo, no se achica)',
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
      detail: 'Te avisamos porque estabas en lista.',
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

describe('asistoAuraBackdrop (fase 220.1, D-09 y D-10)', () => {
  const rows: Array<{ name: string; e: MemberEncuentro; expected: number | null }> = [
    { name: 'Aura 1, botón Quiero ir: 1', e: make({ auraAmount: 1 }), expected: 1 },
    { name: 'Aura 3, botón Quiero ir: 3 (el Aura real)', e: make({ auraAmount: 3 }), expected: 3 },
    { name: 'Aura 5, botón Quiero ir: 5', e: make({ auraAmount: 5 }), expected: 5 },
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

  it('coherencia con el botón: si hay fondo, el botón que se ve es el de anotarse', () => {
    for (const row of rows) {
      if (asistoAuraBackdrop(row.e) !== null) {
        expect(encuentroCtaState(row.e)).toBe('asisto')
      }
    }
  })
})

describe('attendWithAura (nombre accesible del botón de anotarse)', () => {
  it('el botón dice "Quiero ir" por defecto (reemplaza a "Voy", a "Yo también" y a "Asisto")', () => {
    expect(ENCUENTROS_COPY.attend).toBe('Quiero ir')
    expect(Object.keys(ENCUENTROS_COPY)).not.toContain('attendToo')
  })

  it('con "Quiero ir" dice cuánta Aura suma', () => {
    expect(attendWithAura(ENCUENTROS_COPY.attend, 3)).toBe('Quiero ir. Sumás 3 de Aura')
    expect(attendWithAura(ENCUENTROS_COPY.attend, 1)).toBe('Quiero ir. Sumás 1 de Aura')
  })

  it('arranca con lo que se ve escrito en el botón', () => {
    expect(attendWithAura(ENCUENTROS_COPY.attend, 2).startsWith(ENCUENTROS_COPY.attend)).toBe(true)
  })
})

describe('goingWithAura (nombre accesible del botón ya anotado)', () => {
  it('con Aura ganada la dice; sin Aura queda "En lista"', () => {
    expect(goingWithAura(5)).toBe('En lista. Sumaste 5 de Aura')
    expect(goingWithAura(0)).toBe('En lista')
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

  it('"en lista" acompaña al número, capacityLabel y waitlistCountLabel', () => {
    expect(ENCUENTROS_COPY.goingNoCount).toBe('en lista')
    expect(capacityLabel(20)).toBe('de 20 lugares')
    expect(capacityLabel(1)).toBe('de 1 lugar')
    expect(waitlistCountLabel(4)).toBe('4 en lista de espera')
  })

  it('datesCountLabel', () => {
    expect(datesCountLabel(3)).toBe('3 fechas')
  })

  it('whoLabel', () => {
    expect(whoLabel(make({ whoCanJoin: 'todos' }))).toBe('Abierto a toda la comunidad')
    expect(whoLabel(make({ whoCanJoin: 'activos' }))).toBe('Solo con plan activo')
    expect(whoLabel(make({ mode: 'reservable', scheduleId: 7 }))).toBe('Con tu plan o con un pase')
  })

  it('leaveConfirm: Aura 1, más de 1 y 0', () => {
    const one = leaveConfirm(1)
    expect(one.title).toBe('¿Te das de baja?')
    expect(one.message).toBe(
      'Tu lugar queda libre y se retira el punto de Aura que sumaste por anotarte. Si volvés a anotarte, lo recuperás.',
    )
    expect(one.ok).toBe('Darme de baja')
    expect(one.cancel).toBe('Sigo en lista')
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
    expect(attendSuccess('Fiesta', 1)).toBe('Estás en lista: Fiesta. Sumaste 1 de Aura.')
    expect(attendSuccess('Fiesta', 0)).toBe('Estás en lista: Fiesta.')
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
      'Estás oculto en las listas, por eso ves solo el número: 12 en lista.',
    )
    expect(noPlanNotice(12)).toBe('12 en lista. Para ver los nombres necesitás un plan vigente.')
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

  it('anotado: "En lista"', () => {
    expect(otherDateChip({ ...base, viewerState: 'asiste' }, 10)).toMatchObject({
      label: 'En lista',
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
    expect(otherDateChip({ ...base, viewerState: 'asiste', full: true }, 10).label).toBe('En lista')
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
    expect(chips.map((c) => c.label)).toEqual(['En lista', 'Esta', 'Sin anotarte'])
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
      'Este encuentro es solo con plan activo.',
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

describe('attendButtonLabel (la palabra del botón de anotarse)', () => {
  it('sin texto propio dice "Quiero ir"', () => {
    expect(attendButtonLabel(make())).toBe('Quiero ir')
  })

  it('con un texto propio dice ese texto, sin espacios de más', () => {
    expect(attendButtonLabel(make({ goingLabel: 'Sumame a la lista' }))).toBe('Sumame a la lista')
    expect(attendButtonLabel(make({ goingLabel: '  Anotame ' }))).toBe('Anotame')
  })

  it('vacío, solo espacios, null o sin el campo (API vieja): "Quiero ir"', () => {
    expect(attendButtonLabel(make({ goingLabel: '' }))).toBe('Quiero ir')
    expect(attendButtonLabel(make({ goingLabel: '   ' }))).toBe('Quiero ir')
    expect(attendButtonLabel(make({ goingLabel: null }))).toBe('Quiero ir')
    expect(attendButtonLabel({} as Pick<MemberEncuentro, 'goingLabel'>)).toBe('Quiero ir')
  })
})

describe('attendeesSubtitle (hoja de la lista)', () => {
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
    expect(attendeesSubtitle(view({}))).toBe('132 en lista · sábado 19 de diciembre')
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

describe('textos: D-15 (nunca "evento" ni "ranking") y nunca "alumno" (sketch 051)', () => {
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
      expect(s).not.toMatch(/alumn/i)
    }
  })

  it('tampoco las funciones de texto con valores de ejemplo', () => {
    const samples = [
      capacityLabel(20),
      waitlistCountLabel(2),
      waitPositionLabel(2),
      pageWaitLabel(2),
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
      expect(s).not.toMatch(/alumn/i)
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

  it('goingCounter: solo "en lista", sin número', () => {
    expect(goingCounter(make(hidden))).toEqual({ main: '', suffix: 'en lista', waitLine: null })
  })

  it('goingCounter: sin número también con un solo anotado ("en lista")', () => {
    expect(goingCounter(make({ ...hidden, goingCount: 1 }))).toEqual({
      main: '',
      suffix: 'en lista',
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

  it('attendeesSubtitle: "en lista · fecha" sin número, y con cupo el número siempre', () => {
    const view = { capacity: null, total: 132, waitlistCount: 0, date: '2026-12-19' }
    expect(attendeesSubtitle(view, false)).toBe('en lista · sábado 19 de diciembre')
    expect(attendeesSubtitle(view, true)).toBe('132 en lista · sábado 19 de diciembre')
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
      premium: false,
    })
    expect(linkButton(make({ linkUrl: 'https://venti.com.ar/x', linkLabel: '   ' }))?.label).toBe(
      'Comprar entradas',
    )
  })

  it('linkButton: usa el texto del admin', () => {
    expect(linkButton(make({ linkUrl: 'https://venti.com.ar/x', linkLabel: 'Entradas' }))).toEqual({
      url: 'https://venti.com.ar/x',
      label: 'Entradas',
      premium: false,
    })
  })

  it('linkButton: destacado solo si el admin lo eligió (un servidor que no manda el campo = claro)', () => {
    const base = { linkUrl: 'https://venti.com.ar/x', linkLabel: 'Entradas' }
    expect(linkButton(make({ ...base, linkPremium: true }))?.premium).toBe(true)
    expect(linkButton(make({ ...base, linkPremium: false }))?.premium).toBe(false)
    const old = { ...make(base), linkPremium: undefined } as unknown as MemberEncuentro
    expect(linkButton(old)?.premium).toBe(false)
  })

  it('linkButton: un enlace que no es https no dibuja el botón (segundo control)', () => {
    expect(linkButton(make({ linkUrl: 'http://venti.com.ar/x', linkLabel: 'Entradas' }))).toBeNull()
    expect(linkButton(make({ linkUrl: 'javascript:alert(1)' }))).toBeNull()
  })

  it('goingLinkButton: ya anotado ("En lista" o "Reservado") devuelve el botón del enlace, con su aspecto', () => {
    const e = make({ linkUrl: 'https://venti.com.ar/x', linkLabel: 'Entradas', linkPremium: true })
    const button = { url: 'https://venti.com.ar/x', label: 'Entradas', premium: true }
    expect(goingLinkButton(e, 'vas')).toEqual(button)
    expect(goingLinkButton(e, 'reservado')).toEqual(button)
  })

  it('goingLinkButton: sin anotarse (o en espera, cancelado, empezado) no hay botón del enlace', () => {
    const e = make({ linkUrl: 'https://venti.com.ar/x', linkLabel: 'Entradas' })
    const states: EncuentroCtaState[] = [
      'asisto',
      'lleno',
      'espera',
      'reservar',
      'cancelado',
      'empezado',
      'no_habilitado',
    ]
    for (const state of states) {
      expect(goingLinkButton(e, state), state).toBeNull()
    }
  })

  it('goingLinkButton: anotado pero sin enlace (o con uno que no es https) no hay botón', () => {
    expect(goingLinkButton(make(), 'vas')).toBeNull()
    expect(goingLinkButton(make({ linkUrl: 'http://venti.com.ar/x' }), 'vas')).toBeNull()
    expect(goingLinkButton(make({ linkUrl: 'javascript:alert(1)' }), 'reservado')).toBeNull()
  })

  it('goingLinkButton: sale del estado real del encuentro (anotarse lo hace aparecer)', () => {
    const base = { linkUrl: 'https://venti.com.ar/x', linkLabel: null }
    const before = make(base)
    expect(goingLinkButton(before, encuentroCtaState(before))).toBeNull()
    const after = make(base, { state: 'asiste' })
    expect(goingLinkButton(after, encuentroCtaState(after))).toEqual({
      url: 'https://venti.com.ar/x',
      label: 'Comprar entradas',
      premium: false,
    })
  })
})

describe('el botón del enlace en el lugar de "Quiero ir" (replacesGoingLinkButton)', () => {
  const onLink = {
    linkUrl: 'https://venti.com.ar/x',
    linkLabel: 'Comprar entrada',
    linkReplacesGoing: true,
  }

  it('opción activa + enlace válido + "Quiero ir" libre: devuelve el botón del enlace, con su aspecto', () => {
    expect(replacesGoingLinkButton(make(onLink), 'asisto')).toEqual({
      url: 'https://venti.com.ar/x',
      label: 'Comprar entrada',
      premium: false,
    })
    expect(replacesGoingLinkButton(make({ ...onLink, linkPremium: true }), 'asisto')?.premium).toBe(
      true,
    )
  })

  it('texto vacío: el de siempre ("Comprar entradas")', () => {
    expect(replacesGoingLinkButton(make({ ...onLink, linkLabel: '  ' }), 'asisto')?.label).toBe(
      ENCUENTROS_COPY.linkButtonDefault,
    )
  })

  it('opción apagada (o una API vieja que no manda el campo): "Quiero ir" de siempre', () => {
    expect(
      replacesGoingLinkButton(make({ ...onLink, linkReplacesGoing: false }), 'asisto'),
    ).toBeNull()
    const old = { ...make(onLink), linkReplacesGoing: undefined } as unknown as MemberEncuentro
    expect(replacesGoingLinkButton(old, 'asisto')).toBeNull()
  })

  it('sin enlace, o con uno que no es https: "Quiero ir" de siempre, aunque la opción esté activa', () => {
    expect(replacesGoingLinkButton(make({ ...onLink, linkUrl: null }), 'asisto')).toBeNull()
    expect(
      replacesGoingLinkButton(make({ ...onLink, linkUrl: 'http://venti.com.ar/x' }), 'asisto'),
    ).toBeNull()
    expect(
      replacesGoingLinkButton(make({ ...onLink, linkUrl: 'javascript:alert(1)' }), 'asisto'),
    ).toBeNull()
  })

  it('cualquier estado del botón que no sea "Quiero ir" libre se comporta como hoy', () => {
    const states: EncuentroCtaState[] = [
      'lleno',
      'vas',
      'espera',
      'reservar',
      'reservado',
      'cancelado',
      'empezado',
      'no_habilitado',
    ]
    for (const state of states) {
      expect(replacesGoingLinkButton(make(onLink), state), state).toBeNull()
    }
  })

  it('sale del estado real del encuentro: libre sí; lleno, empezado, no habilitado, cancelado y anotado no', () => {
    const pick = (e: MemberEncuentro) => replacesGoingLinkButton(e, encuentroCtaState(e))
    expect(pick(make(onLink))).not.toBeNull()
    expect(pick(make({ ...onLink, capacity: 10, goingCount: 10 }))).toBeNull()
    expect(pick(make({ ...onLink, started: true }))).toBeNull()
    expect(pick(make(onLink, { eligible: false }))).toBeNull()
    expect(pick(make({ ...onLink, status: 'cancelado' }))).toBeNull()
    expect(pick(make(onLink, { state: 'asiste' }))).toBeNull()
    expect(pick(make(onLink, { state: 'espera' }))).toBeNull()
    expect(pick(make({ ...onLink, mode: 'reservable', scheduleId: 7 }))).toBeNull()
  })

  it('ya anotado, el botón del enlace de siempre (goingLinkButton) sigue saliendo', () => {
    const e = make(onLink, { state: 'asiste' })
    expect(goingLinkButton(e, encuentroCtaState(e))?.label).toBe('Comprar entrada')
  })
})

describe('attendAriaLabel (nombre accesible del botón de anotarse, tarjeta y barra)', () => {
  const onLink = {
    linkUrl: 'https://venti.com.ar/x',
    linkLabel: 'Comprar entrada',
    linkReplacesGoing: true,
  }

  it('sin la opción: "Quiero ir" con o sin Aura, y ya anotado "En lista"', () => {
    expect(attendAriaLabel(make({ auraAmount: 5 }), 'asisto')).toBe('Quiero ir. Sumás 5 de Aura')
    expect(attendAriaLabel(make({ auraAmount: 0 }), 'asisto')).toBe('Quiero ir')
    expect(attendAriaLabel(make({}, { state: 'asiste', auraEarned: 5 }), 'vas')).toBe(
      'En lista. Sumaste 5 de Aura',
    )
  })

  it('con un texto propio del admin: el botón y su nombre accesible usan ese texto', () => {
    const own = { goingLabel: 'Sumame a la lista' }
    expect(attendAriaLabel(make({ ...own, auraAmount: 5 }), 'asisto')).toBe(
      'Sumame a la lista. Sumás 5 de Aura',
    )
    expect(attendAriaLabel(make({ ...own, auraAmount: 0 }), 'asisto')).toBe('Sumame a la lista')
  })

  it('con un texto propio vacío, solo espacios o null (o una API vieja): "Quiero ir"', () => {
    for (const goingLabel of [null, '', '   ']) {
      expect(attendAriaLabel(make({ goingLabel, auraAmount: 5 }), 'asisto')).toBe(
        'Quiero ir. Sumás 5 de Aura',
      )
    }
    const old = { ...make({ auraAmount: 0 }), goingLabel: undefined } as unknown as MemberEncuentro
    expect(attendAriaLabel(old, 'asisto')).toBe('Quiero ir')
  })

  it('ya anotado: "En lista" aunque el admin haya escrito un texto propio', () => {
    const e = make({ goingLabel: 'Sumame a la lista' }, { state: 'asiste', auraEarned: 5 })
    expect(attendAriaLabel(e, 'vas')).toBe('En lista. Sumaste 5 de Aura')
  })

  it('con la opción del enlace, manda el texto del enlace y no el texto propio', () => {
    const e = make({ ...onLink, goingLabel: 'Sumame a la lista', auraAmount: 0 })
    expect(attendAriaLabel(e, 'asisto')).toBe(
      'Comprar entrada: abre el enlace y te anota al encuentro',
    )
  })

  it('con la opción: dice el texto del botón, que abre el enlace y que anota, y el Aura', () => {
    expect(attendAriaLabel(make({ ...onLink, auraAmount: 5 }), 'asisto')).toBe(
      'Comprar entrada: abre el enlace y te anota al encuentro. Sumás 5 de Aura',
    )
    expect(attendAriaLabel(make({ ...onLink, auraAmount: 0 }), 'asisto')).toBe(
      'Comprar entrada: abre el enlace y te anota al encuentro',
    )
  })

  it('con la opción pero en otro estado ("En lista", lleno) no habla del enlace', () => {
    expect(attendAriaLabel(make(onLink, { state: 'asiste', auraEarned: 5 }), 'vas')).toBe(
      'En lista. Sumaste 5 de Aura',
    )
    const full = make({ ...onLink, auraAmount: 5, capacity: 10, goingCount: 10 })
    expect(encuentroCtaState(full)).toBe('lleno')
    expect(attendAriaLabel(full, 'lleno')).toBe('Quiero ir')
  })

  it('attendViaLinkLabel: sin Aura (o con un valor inválido) no dice "Sumás"', () => {
    expect(attendViaLinkLabel('Entradas', null)).toBe(
      'Entradas: abre el enlace y te anota al encuentro',
    )
    expect(attendViaLinkLabel('Entradas', 0)).not.toContain('Sumás')
    expect(attendViaLinkLabel('Entradas', Number.NaN)).not.toContain('Sumás')
  })

  it('la ficha del botón con el enlace es la misma que la de "Quiero ir" (asistoAuraBackdrop)', () => {
    const e = make({ ...onLink, auraAmount: 5 })
    expect(asistoAuraBackdrop(e)).toBe(5)
    expect(replacesGoingLinkButton(e, encuentroCtaState(e))).not.toBeNull()
  })
})

describe('el botón del enlace ocupa el lugar de "Quiero ir" después del festejo', () => {
  const link = { url: 'https://venti.com.ar/x', label: 'Entradas', premium: false }

  it('celebratingAfterPhase: el toque ("reward") empieza el festejo', () => {
    expect(celebratingAfterPhase('reward', false)).toBe(true)
    expect(celebratingAfterPhase('reward', true)).toBe(true)
  })

  it('celebratingAfterPhase: al confirmar ("going") el festejo sigue solo si venía de un toque', () => {
    expect(celebratingAfterPhase('going', true)).toBe(true)
    // Anotado desde otra pantalla (o el dato llegó solo): no hubo festejo, el enlace sale directo.
    expect(celebratingAfterPhase('going', false)).toBe(false)
  })

  it('celebratingAfterPhase: una falla o una baja ("leave") y el reposo cortan el festejo', () => {
    for (const phase of ['leave', 'rest'] as const) {
      expect(celebratingAfterPhase(phase, true), phase).toBe(false)
      expect(celebratingAfterPhase(phase, false), phase).toBe(false)
    }
  })

  it('showsLinkButton: con enlace, anotado y sin festejo', () => {
    expect(showsLinkButton(link, true, false)).toBe(true)
  })

  it('showsLinkButton: durante el festejo todavía se ve "Sumaste"', () => {
    expect(showsLinkButton(link, true, true)).toBe(false)
  })

  it('showsLinkButton: sin anotarse o sin enlace nunca', () => {
    expect(showsLinkButton(link, false, false)).toBe(false)
    expect(showsLinkButton(null, true, false)).toBe(false)
    expect(showsLinkButton(null, false, true)).toBe(false)
  })

  it('"Sumaste" queda a la vista un momento antes de irse (ni un parpadeo ni una espera larga)', () => {
    expect(LINK_REVEAL_HOLD_MS).toBeGreaterThanOrEqual(600)
    expect(LINK_REVEAL_HOLD_MS).toBeLessThanOrEqual(1500)
  })

  it('la secuencia completa: toque, confirmación, espera y recién ahí el enlace', () => {
    let celebrating = false
    celebrating = celebratingAfterPhase('reward', celebrating)
    expect(showsLinkButton(link, false, celebrating)).toBe(false)
    // El servidor confirma en medio del festejo.
    expect(showsLinkButton(link, true, celebrating)).toBe(false)
    celebrating = celebratingAfterPhase('going', celebrating)
    expect(showsLinkButton(link, true, celebrating)).toBe(false)
    // Pasó `LINK_REVEAL_HOLD_MS`: quien envuelve al botón suelta el festejo.
    celebrating = false
    expect(showsLinkButton(link, true, celebrating)).toBe(true)
  })
})

describe('cardGoingCounter: sin número, "en lista" solo va pegado a las caras (2026-12-03)', () => {
  const hidden = { showGoingCount: false, capacity: null, goingCount: 40 }

  it('quien está oculto no ve caras: no queda un "en lista" suelto', () => {
    const e = make(hidden, { canSeeList: false, listReason: 'oculto' })
    const faces = cardFaceCount(e, encuentroCtaState(e))
    expect(faces).toBe(0)
    expect(cardGoingCounter(e, faces)).toEqual({ main: '', suffix: '', waitLine: null })
  })

  it('con caras a la vista sigue diciendo "en lista"', () => {
    const e = make(hidden)
    expect(cardGoingCounter(e, 3).suffix).toBe('en lista')
  })

  it('con el número a la vista no cambia nada aunque no haya caras', () => {
    const e = make({ goingCount: 40 }, { canSeeList: false, listReason: 'oculto' })
    expect(cardGoingCounter(e, 0)).toEqual(goingCounter(e))
    expect(cardGoingCounter(e, 0).main).toBe('40')
  })
})
