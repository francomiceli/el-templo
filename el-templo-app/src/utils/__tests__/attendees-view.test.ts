import { describe, it, expect } from 'vitest'
import {
  attendeeAriaLabel,
  attendeeName,
  encuentroHiddenNotice,
  encuentroSheetFooter,
  encuentroSheetSubtitle,
  sheetFooterAction,
  sheetTitle,
  type SheetFooterInput,
} from 'src/utils/attendees-view'

const person = (
  over: Partial<{ firstName: string; lastInitial: string | null; isMe: boolean }>,
) => ({
  firstName: 'Sofía',
  lastInitial: 'M' as string | null,
  isMe: false,
  ...over,
})

describe('attendeeName', () => {
  it('nombre de pila e inicial con punto', () => {
    expect(attendeeName(person({}))).toBe('Sofía M.')
  })

  it('sin inicial, solo el nombre', () => {
    expect(attendeeName(person({ lastInitial: null }))).toBe('Sofía')
  })

  it('inicial vacía se trata como ausente', () => {
    expect(attendeeName(person({ lastInitial: '' }))).toBe('Sofía')
  })

  it('uno mismo dice "Vos"', () => {
    expect(attendeeName(person({ isMe: true }))).toBe('Vos')
  })
})

describe('attendeeAriaLabel', () => {
  it('con Aura', () => {
    expect(attendeeAriaLabel({ ...person({}), aura: 320 })).toBe('Sofía M., 320 de Aura')
  })

  it('sin Aura (null) solo el nombre', () => {
    expect(attendeeAriaLabel({ ...person({}), aura: null })).toBe('Sofía M.')
  })

  it('con miles', () => {
    expect(attendeeAriaLabel({ ...person({}), aura: 1240 })).toBe('Sofía M., 1.240 de Aura')
  })

  it('uno mismo con Aura', () => {
    expect(attendeeAriaLabel({ ...person({ isMe: true }), aura: 50 })).toBe('Vos, 50 de Aura')
  })
})

describe('sheetTitle', () => {
  it('día de la semana con mayúscula, número y hora', () => {
    expect(sheetTitle('2026-11-20', '18:00')).toBe('Viernes 20 · 18:00')
  })

  it('la hora con segundos y cero a la izquierda se muestra como en la card', () => {
    expect(sheetTitle('2026-11-23', '08:30:00')).toBe('Lunes 23 · 8:30')
  })

  it('domingo y fin de mes', () => {
    expect(sheetTitle('2026-11-01', '10:00')).toBe('Domingo 1 · 10:00')
  })
})

describe('sheetFooterAction', () => {
  const base: SheetFooterInput = {
    startTime: '18:00:00',
    isBooked: false,
    isPast: false,
    isHoliday: false,
    isFull: false,
    canJoinWaitlist: true,
    specialBlocked: false,
  }

  it('reservable', () => {
    expect(sheetFooterAction(base)).toEqual({ kind: 'reserve', label: 'Reservar 18:00' })
  })

  it('completo con lista de espera', () => {
    expect(sheetFooterAction({ ...base, isFull: true })).toEqual({
      kind: 'waitlist',
      label: 'Anotarme en la lista de espera',
    })
  })

  it('completo sin lista de espera cierra', () => {
    expect(sheetFooterAction({ ...base, isFull: true, canJoinWaitlist: false })).toEqual({
      kind: 'close',
      label: 'Cerrar',
    })
  })

  it.each([
    ['reservado', { isBooked: true }],
    ['pasado', { isPast: true }],
    ['feriado', { isHoliday: true }],
    ['especial bloqueado', { specialBlocked: true }],
  ])('%s cierra', (_name, over) => {
    expect(sheetFooterAction({ ...base, ...over })).toEqual({ kind: 'close', label: 'Cerrar' })
  })

  it('reservado manda sobre completo', () => {
    expect(sheetFooterAction({ ...base, isBooked: true, isFull: true })).toEqual({
      kind: 'close',
      label: 'Cerrar',
    })
  })
})

describe('encuentroSheetSubtitle', () => {
  it('sin cupo: cuántos están en lista y la fecha larga', () => {
    expect(
      encuentroSheetSubtitle({ capacity: null, total: 132, waitlistCount: 0, date: '2026-12-19' }),
    ).toBe('132 en lista · sábado 19 de diciembre')
  })

  it('con cupo y lista de espera', () => {
    expect(
      encuentroSheetSubtitle({ capacity: 30, total: 30, waitlistCount: 4, date: '2026-12-19' }),
    ).toBe('30 de 30 lugares · 4 en lista de espera')
  })

  it('con cupo y sin lista de espera', () => {
    expect(
      encuentroSheetSubtitle({ capacity: 20, total: 14, waitlistCount: 0, date: '2026-12-19' }),
    ).toBe('14 de 20 lugares')
  })

  it('un solo anotado sin cupo dice "irá"', () => {
    expect(
      encuentroSheetSubtitle({ capacity: null, total: 1, waitlistCount: 0, date: '2026-12-19' }),
    ).toBe('1 en lista · sábado 19 de diciembre')
  })
})

describe('encuentroSheetFooter', () => {
  it('asisto: anotarse', () => {
    expect(encuentroSheetFooter('asisto')).toEqual({ kind: 'attend', label: 'Quiero ir' })
  })

  it('asisto con texto propio del admin: ese texto; vacío, espacios o null: "Quiero ir"', () => {
    expect(encuentroSheetFooter('asisto', 'Sumame a la lista')).toEqual({
      kind: 'attend',
      label: 'Sumame a la lista',
    })
    for (const empty of [null, '', '   ', undefined]) {
      expect(encuentroSheetFooter('asisto', empty)).toEqual({ kind: 'attend', label: 'Quiero ir' })
    }
  })

  it('el texto propio no cambia los otros pies (lleno, reservar)', () => {
    expect(encuentroSheetFooter('lleno', 'Sumame a la lista').label).toBe(
      'Anotarme en la lista de espera',
    )
    expect(encuentroSheetFooter('reservar', 'Sumame a la lista').label).toBe('Reservar →')
  })

  it('lleno: lista de espera', () => {
    expect(encuentroSheetFooter('lleno')).toEqual({
      kind: 'waitlist',
      label: 'Anotarme en la lista de espera',
    })
  })

  it('reservar: salto a Reservas', () => {
    expect(encuentroSheetFooter('reservar')).toEqual({ kind: 'reserve', label: 'Reservar →' })
  })

  it.each(['vas', 'espera', 'reservado', 'cancelado', 'empezado', 'no_habilitado'] as const)(
    '%s cierra',
    (state) => {
      expect(encuentroSheetFooter(state)).toEqual({ kind: 'close', label: 'Cerrar' })
    },
  )
})

describe('sin número (el admin apagó "Mostrar cuántos van")', () => {
  it('encuentroSheetSubtitle: "en lista · fecha"', () => {
    expect(
      encuentroSheetSubtitle(
        { capacity: null, total: 132, waitlistCount: 0, date: '2026-12-19' },
        false,
      ),
    ).toBe('en lista · sábado 19 de diciembre')
  })

  it('encuentroHiddenNotice: ninguna nota dice el número', () => {
    const oculto = encuentroHiddenNotice({ reason: 'oculto', total: 12 }, false)
    const sinPlan = encuentroHiddenNotice({ reason: 'sin_plan', total: 12 }, false)
    expect(oculto).toBe('Estás oculto en las listas, por eso no ves quiénes están en lista.')
    expect(sinPlan).toBe('Para ver los nombres necesitás un plan vigente.')
    expect(`${oculto} ${sinPlan}`).not.toMatch(/\d/)
  })
})

describe('encuentroHiddenNotice', () => {
  it('oculto: solo el número', () => {
    expect(encuentroHiddenNotice({ reason: 'oculto', total: 12 })).toBe(
      'Estás oculto en las listas, por eso ves solo el número: 12 en lista.',
    )
  })

  it('sin plan vigente', () => {
    expect(encuentroHiddenNotice({ reason: 'sin_plan', total: 12 })).toBe(
      '12 en lista. Para ver los nombres necesitás un plan vigente.',
    )
  })
})
