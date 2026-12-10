import { describe, expect, it } from 'vitest'
import type { TodayCardKind } from 'src/modules/progression/utils/today-card'
import {
  CODE_ENTRY_ERROR,
  activationRouteFor,
  codeEntryState,
  showInvitationCodeEntry,
} from '../invitation-code-entry'

describe('codeEntryState', () => {
  it('pasa a mayúsculas un código bien escrito', () => {
    expect(codeEntryState('fran-7k2q')).toEqual({ code: 'FRAN-7K2Q', error: null })
  })

  it('quita los espacios de adentro y de los costados', () => {
    expect(codeEntryState(' FRAN 7K2Q ')).toEqual({ code: 'FRAN7K2Q', error: null })
  })

  it('vacío o solo espacios: sin código y sin mensaje', () => {
    expect(codeEntryState('')).toEqual({ code: null, error: null })
    expect(codeEntryState('    ')).toEqual({ code: null, error: null })
  })

  it('un texto sin ningún carácter válido queda vacío, sin mensaje', () => {
    expect(codeEntryState('¿?!_')).toEqual({ code: null, error: null })
  })

  it('quita los caracteres que no son parte de un código', () => {
    expect(codeEntryState('FRAN_7K2Q')).toEqual({ code: 'FRAN7K2Q', error: null })
    expect(codeEntryState('fran-7k2q?&x=1')).toEqual({ code: 'FRAN-7K2QX1', error: null })
  })

  it('más de 24 caracteres válidos: avisa y no deja seguir', () => {
    const state = codeEntryState('A'.repeat(30))
    expect(state.code).toBeNull()
    expect(state.error).toBe(CODE_ENTRY_ERROR)
  })

  it('24 caracteres justos es válido, 25 no', () => {
    expect(codeEntryState('B'.repeat(24)).code).toBe('B'.repeat(24))
    expect(codeEntryState('B'.repeat(25)).error).toBe(CODE_ENTRY_ERROR)
  })

  it('el aviso trae el ejemplo de la forma correcta', () => {
    expect(CODE_ENTRY_ERROR).toBe(
      'Revisá el código: son letras, números y un guion, por ejemplo FRAN-7K2Q',
    )
  })
})

describe('activationRouteFor', () => {
  it('lleva a activar con el código en la query', () => {
    expect(activationRouteFor('FRAN-7K2Q')).toEqual({
      name: 'activar-invitacion',
      query: { code: 'FRAN-7K2Q' },
    })
  })
})

describe('showInvitationCodeEntry', () => {
  it('se ofrece solo en los dos estados sin membresía', () => {
    expect(showInvitationCodeEntry('sin-plan-nunca')).toBe(true)
    expect(showInvitationCodeEntry('sin-plan-vencio')).toBe(true)
  })

  it('no se ofrece en ningún otro estado', () => {
    const others: TodayCardKind[] = [
      'cargando',
      'presencial-turno',
      'presencial-sin-turno',
      'presencial-proxima',
      'completada',
      'online-programa',
      'online-libre',
      'neutral',
    ]
    for (const kind of others) expect(showInvitationCodeEntry(kind)).toBe(false)
  })
})
