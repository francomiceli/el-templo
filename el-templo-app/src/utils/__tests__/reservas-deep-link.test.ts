import { describe, it, expect } from 'vitest'
import { parseReservasDeepLink, deepLinkWeekAndDay } from 'src/utils/reservas-deep-link'

describe('parseReservasDeepLink', () => {
  it('lee fecha, horario y sede', () => {
    expect(parseReservasDeepLink({ fecha: '2026-12-18', horario: '57', sede: '3' })).toEqual({
      date: '2026-12-18',
      scheduleId: 57,
      branchId: 3,
    })
  })

  it('sin sede deja branchId en null', () => {
    expect(parseReservasDeepLink({ fecha: '2026-12-18', horario: '57' })).toEqual({
      date: '2026-12-18',
      scheduleId: 57,
      branchId: null,
    })
  })

  it('una sede mal formada se ignora pero el salto sigue valiendo', () => {
    expect(parseReservasDeepLink({ fecha: '2026-12-18', horario: '57', sede: 'abc' })).toEqual({
      date: '2026-12-18',
      scheduleId: 57,
      branchId: null,
    })
    expect(parseReservasDeepLink({ fecha: '2026-12-18', horario: '57', sede: '0' })?.branchId).toBe(
      null,
    )
  })

  it('fecha mal formada o inexistente da null', () => {
    expect(parseReservasDeepLink({ fecha: '18-12-2026', horario: '57' })).toBeNull()
    expect(parseReservasDeepLink({ fecha: '2026-02-31', horario: '57' })).toBeNull()
    expect(parseReservasDeepLink({ fecha: '2026-12-18T10:00', horario: '57' })).toBeNull()
  })

  it('horario no numérico, cero, negativo o decimal da null', () => {
    expect(parseReservasDeepLink({ fecha: '2026-12-18', horario: 'abc' })).toBeNull()
    expect(parseReservasDeepLink({ fecha: '2026-12-18', horario: '0' })).toBeNull()
    expect(parseReservasDeepLink({ fecha: '2026-12-18', horario: '-4' })).toBeNull()
    expect(parseReservasDeepLink({ fecha: '2026-12-18', horario: '5.5' })).toBeNull()
  })

  it('arrays de query o valores que no son string dan null', () => {
    expect(parseReservasDeepLink({ fecha: ['2026-12-18'], horario: '57' })).toBeNull()
    expect(parseReservasDeepLink({ fecha: '2026-12-18', horario: ['57', '58'] })).toBeNull()
    expect(parseReservasDeepLink({ fecha: '2026-12-18', horario: 57 })).toBeNull()
  })

  it('faltan parámetros: null', () => {
    expect(parseReservasDeepLink({})).toBeNull()
    expect(parseReservasDeepLink({ fecha: '2026-12-18' })).toBeNull()
    expect(parseReservasDeepLink({ horario: '57' })).toBeNull()
  })
})

describe('deepLinkWeekAndDay', () => {
  it('viernes 18 de diciembre: semana del lunes 14, día 5', () => {
    expect(deepLinkWeekAndDay('2026-12-18')).toEqual({ mondayIso: '2026-12-14', dayOfWeek: 5 })
  })

  it('un lunes es su propio lunes', () => {
    expect(deepLinkWeekAndDay('2026-12-14')).toEqual({ mondayIso: '2026-12-14', dayOfWeek: 1 })
  })

  it('un sábado cae en la misma semana', () => {
    expect(deepLinkWeekAndDay('2026-12-19')).toEqual({ mondayIso: '2026-12-14', dayOfWeek: 6 })
  })

  it('un domingo da null (Reservas no abre los domingos)', () => {
    expect(deepLinkWeekAndDay('2026-12-20')).toBeNull()
  })

  it('cruza el cambio de mes y de año', () => {
    expect(deepLinkWeekAndDay('2027-01-01')).toEqual({ mondayIso: '2026-12-28', dayOfWeek: 5 })
  })
})
