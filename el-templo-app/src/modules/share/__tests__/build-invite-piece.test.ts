import { describe, it, expect } from 'vitest'
import { buildInvitePiece, inviteAccesses, INVITE_PIECE_KEY } from '../build-invite-piece'
import { shareMessageLead } from 'src/utils/invitation-view'

// Fase 223, plan 13 (D-08, T-223-58): la pieza de invitación simple.

describe('inviteAccesses (D-20: quién ve la pieza)', () => {
  it('un adulto con código y sesiones configuradas ve la pieza', () => {
    expect(inviteAccesses({ eligible: true, code: 'ANA-2X9L', accessesPerInvitation: 3 })).toBe(3)
  })

  it('un menor (eligible false) sigue con el link de texto', () => {
    expect(inviteAccesses({ eligible: false, code: 'ANA-2X9L', accessesPerInvitation: 3 })).toBe(
      null,
    )
    expect(inviteAccesses({ eligible: false, code: null, accessesPerInvitation: null })).toBe(null)
  })

  it('sin código o sin sesiones configuradas, link de texto', () => {
    expect(inviteAccesses({ eligible: true, code: null, accessesPerInvitation: 3 })).toBe(null)
    expect(inviteAccesses({ eligible: true, code: 'X', accessesPerInvitation: null })).toBe(null)
    expect(inviteAccesses({ eligible: true, code: 'X', accessesPerInvitation: 0 })).toBe(null)
    expect(inviteAccesses({ eligible: true, code: 'X', accessesPerInvitation: -1 })).toBe(null)
    expect(inviteAccesses({ eligible: true, code: 'X', accessesPerInvitation: Number.NaN })).toBe(
      null,
    )
  })
})

describe('buildInvitePiece', () => {
  it('arma la pieza de invitación con la clave del servidor, sin líneas de ejercicios y compacta', () => {
    const piece = buildInvitePiece('Franco', 3)
    expect(piece.key).toEqual({ kind: 'invite', ref: 0 })
    expect(piece.content.kicker).toBe('TE INVITO A EL TEMPLO')
    expect(piece.content.hero).toEqual({ value: '3', unit: 'sesiones gratis\nde prueba' })
    expect(piece.content.exercises).toEqual([])
    expect(piece.compact).toBe(true)
  })

  it('el texto que acompaña es el de siempre, con el nombre de pila', () => {
    const piece = buildInvitePiece('Franco', 3)
    expect(piece.content.messageLead).toBe(shareMessageLead('Franco'))
    expect(piece.content.messageLead).toBe(
      'Soy Franco y te invito a entrenar en El Templo. Activá tu invitación y probá gratis:',
    )
  })

  it('sin nombre, el texto empieza con "Te invito a entrenar"', () => {
    const piece = buildInvitePiece(null, 2)
    expect(piece.content.messageLead.startsWith('Te invito a entrenar')).toBe(true)
    expect(piece.content.messageLead).not.toContain('null')
  })

  it('con una sola sesión usa el singular', () => {
    const piece = buildInvitePiece(null, 1)
    expect(piece.content.hero).toEqual({ value: '1', unit: 'sesión gratis\nde prueba' })
  })

  it('el nombre no aparece en nada de lo que se dibuja (T-223-58)', () => {
    const piece = buildInvitePiece('Franco', 3)
    const drawn = [
      piece.content.kicker,
      piece.content.hero.value,
      piece.content.hero.unit,
      JSON.stringify(piece.content.exercises),
    ].join(' ')
    expect(drawn).not.toContain('Franco')
  })

  it('INVITE_PIECE_KEY es invite con ref 0 y la pieza no lo comparte por referencia', () => {
    expect(INVITE_PIECE_KEY).toEqual({ kind: 'invite', ref: 0 })
    const piece = buildInvitePiece(null, 1)
    expect(piece.key).not.toBe(INVITE_PIECE_KEY)
  })

  it('la pieza no trae ningún dato de Aura (la invitación simple no da Aura)', () => {
    const piece = buildInvitePiece('Franco', 3)
    expect(JSON.stringify(piece)).not.toMatch(/aura|\+2/i)
  })
})
