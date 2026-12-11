import { describe, it, expect } from 'vitest'
import { buildPieceSpec } from '../piece-spec'
import type { PendingPiece } from '../piece-spec'
import type { PieceContent, ShareContext } from '../types'

// Fase 223, plan 11 (D-14, T-223-49): el armado del contrato de la pieza con el interruptor del
// código y el contexto del servidor.

function content(): PieceContent {
  return {
    kicker: 'Mi semana de entrenamiento',
    hero: { value: '12', unit: 'sesiones' },
    exercises: [
      { family: 'pullUps', unit: 'reps', atLeast: 15 },
      { family: 'plank', unit: 'minutes', atLeast: 1 },
    ],
    messageLead: 'Mi semana',
  }
}

function piece(overrides: Partial<PendingPiece> = {}): PendingPiece {
  return {
    key: { kind: 'week', ref: 20261130 },
    content: content(),
    compact: false,
    ...overrides,
  }
}

function context(overrides: Partial<ShareContext> = {}): ShareContext {
  return {
    eligible: true,
    code: 'FRAN-7K2Q',
    shareUrl: 'https://example.test/invitacion/FRAN-7K2Q',
    instagramHandle: 'eltemplomdp',
    accessesPerInvitation: 3,
    auraOffer: 2,
    ...overrides,
  }
}

describe('buildPieceSpec', () => {
  it('con el interruptor prendido copia código, cuenta y accesos a invite', () => {
    const spec = buildPieceSpec(piece(), context(), true)
    expect(spec.invite).toEqual({
      code: 'FRAN-7K2Q',
      handle: 'eltemplomdp',
      accesses: 3,
      compact: false,
    })
  })

  it('con el interruptor apagado deja el código en null y conserva cuenta y accesos (D-14)', () => {
    const spec = buildPieceSpec(piece(), context(), false)
    expect(spec.invite.code).toBeNull()
    expect(spec.invite.handle).toBe('eltemplomdp')
    expect(spec.invite.accesses).toBe(3)
  })

  it('invitación con el código oculto: el número grande dice 1 sesión, no 3 (D-20)', () => {
    const invitation = piece({
      key: { kind: 'invite', ref: 0 },
      content: {
        kicker: 'TE INVITO A EL TEMPLO',
        hero: { value: '3', unit: 'sesiones gratis\nde prueba' },
        exercises: [],
        messageLead: 'Mirá',
      },
      compact: true,
    })
    const spec = buildPieceSpec(invitation, context(), false)
    expect(spec.content.hero).toEqual({ value: '1', unit: 'sesión gratis\nde prueba' })
    expect(spec.content.kicker).toBe('TE INVITO A EL TEMPLO')
  })

  it('invitación con el código visible: el número grande sigue siendo el de la configuración', () => {
    const invitation = piece({
      key: { kind: 'invite', ref: 0 },
      content: {
        kicker: 'TE INVITO A EL TEMPLO',
        hero: { value: '3', unit: 'sesiones gratis\nde prueba' },
        exercises: [],
        messageLead: 'Mirá',
      },
      compact: true,
    })
    const spec = buildPieceSpec(invitation, context(), true)
    expect(spec.content.hero).toEqual({ value: '3', unit: 'sesiones gratis\nde prueba' })
  })

  it('otras piezas con el código oculto no tocan su número grande', () => {
    const spec = buildPieceSpec(piece(), context(), false)
    expect(spec.content.hero).toEqual({ value: '12', unit: 'sesiones' })
  })

  it('con un contexto sin cuenta deja invite.handle en null', () => {
    const spec = buildPieceSpec(piece(), context({ instagramHandle: null }), true)
    expect(spec.invite.handle).toBeNull()
    expect(spec.invite.code).toBe('FRAN-7K2Q')
  })

  it('con un contexto sin accesos deja invite.accesses en null (sin número inventado)', () => {
    const spec = buildPieceSpec(piece(), context({ accessesPerInvitation: null }), true)
    expect(spec.invite.accesses).toBeNull()
  })

  it('pasa compact tal como llega', () => {
    expect(buildPieceSpec(piece({ compact: true }), context(), true).invite.compact).toBe(true)
    expect(buildPieceSpec(piece({ compact: false }), context(), true).invite.compact).toBe(false)
  })

  it('pasa auraOffer del contexto, incluido null', () => {
    expect(buildPieceSpec(piece(), context({ auraOffer: 2 }), true).auraOffer).toBe(2)
    expect(buildPieceSpec(piece(), context({ auraOffer: null }), true).auraOffer).toBeNull()
  })

  it('conserva la clave y el contenido de la pieza', () => {
    const spec = buildPieceSpec(piece(), context(), true)
    expect(spec.key).toEqual({ kind: 'week', ref: 20261130 })
    expect(spec.content.kicker).toBe('Mi semana de entrenamiento')
    expect(spec.content.hero).toEqual({ value: '12', unit: 'sesiones' })
    expect(spec.content.messageLead).toBe('Mi semana')
  })

  it('conserva exercises tal cual, en el mismo orden', () => {
    const spec = buildPieceSpec(piece(), context(), true)
    expect(spec.content.exercises).toEqual([
      { family: 'pullUps', unit: 'reps', atLeast: 15 },
      { family: 'plank', unit: 'minutes', atLeast: 1 },
    ])
  })

  it('no toca el contenido original de la pieza pendiente', () => {
    const original = piece({ content: content() })
    const before = JSON.stringify(original)
    buildPieceSpec(original, context(), false)
    expect(JSON.stringify(original)).toBe(before)
  })

  it('con un contexto no elegible lanza: nunca se arma una pieza para quien no puede compartir', () => {
    const noContext = context({
      eligible: false,
      code: null,
      shareUrl: null,
      instagramHandle: null,
      accessesPerInvitation: null,
      auraOffer: null,
    })
    expect(() => buildPieceSpec(piece(), noContext, true)).toThrow()
    expect(() => buildPieceSpec(piece(), noContext, false)).toThrow()
  })

  it('el contrato no lleva ningún campo de foto ni de nombre del alumno', () => {
    const spec = buildPieceSpec(piece(), context(), true)
    const text = JSON.stringify(spec)
    expect(text).not.toMatch(/photo|foto|firstName|lastName/i)
  })
})
