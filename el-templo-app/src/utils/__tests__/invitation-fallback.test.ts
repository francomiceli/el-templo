import { describe, it, expect } from 'vitest'
import { fallbackView, isFallbackReason, FALLBACK_REASONS } from '../invitation-fallback'

describe('isFallbackReason', () => {
  it('reconoce los dos motivos del invitador', () => {
    expect(isFallbackReason('inviter_quota_exhausted')).toBe(true)
    expect(isFallbackReason('inviter_not_member')).toBe(true)
    expect(FALLBACK_REASONS).toHaveLength(2)
  })

  it('no confunde otros motivos ni vacíos', () => {
    expect(isFallbackReason('self_invite')).toBe(false)
    expect(isFallbackReason('phone_taken')).toBe(false)
    expect(isFallbackReason(null)).toBe(false)
    expect(isFallbackReason(undefined)).toBe(false)
    expect(isFallbackReason('')).toBe(false)
  })
})

describe('fallbackView', () => {
  const eligible = { eligible: true, alreadyBooked: false }

  it('prueba elegible y sin reservar: ofrece la primera sesión gratis', () => {
    const v = fallbackView({ inviterFirstName: 'Ana', trial: eligible })
    expect(v.headline).toBe('Tu primera sesión es gratis')
    expect(v.note).toBe(
      'Ana te invitó a entrenar en El Templo. Esta invitación no tiene lugar por ahora, pero podés venir igual a tu primera sesión gratis.',
    )
    expect(v.primary).toEqual({ label: 'Reservar mi primera sesión gratis', to: '/reservas' })
  })

  it('prueba ya reservada: manda a ver la reserva', () => {
    const v = fallbackView({
      inviterFirstName: 'Ana',
      trial: { eligible: true, alreadyBooked: true },
    })
    expect(v.headline).toBe('Ya tenés tu primera sesión gratis reservada')
    expect(v.note).toBe('Ana te invitó a entrenar en El Templo. La ves en Reservas.')
    expect(v.primary).toEqual({ label: 'Ver mi reserva', to: '/reservas' })
  })

  it('ya reservada gana aunque eligible sea false', () => {
    const v = fallbackView({
      inviterFirstName: null,
      trial: { eligible: false, alreadyBooked: true },
    })
    expect(v.primary.label).toBe('Ver mi reserva')
  })

  it('sin prueba (ex alumno o ya la usó): ofrece planes sin prometer nada gratis', () => {
    const v = fallbackView({
      inviterFirstName: 'Ana',
      trial: { eligible: false, alreadyBooked: false },
    })
    expect(v.headline).toBe('Esta invitación no tiene lugar por ahora')
    expect(v.note).toBe(
      'Ana te invitó a entrenar en El Templo. Podés empezar a entrenar en El Templo con alguno de los planes.',
    )
    expect(v.primary).toEqual({ label: 'Ver planes', to: '/planes' })
    expect(JSON.stringify(v).toLowerCase()).not.toContain('gratis')
  })

  it('si falló la consulta de la prueba: planes, sin "gratis"', () => {
    const v = fallbackView({ inviterFirstName: 'Ana', trial: null })
    expect(v.primary.to).toBe('/planes')
    expect(JSON.stringify(v).toLowerCase()).not.toContain('gratis')
  })

  it('sin nombre: "Te invitaron a entrenar en El Templo."', () => {
    expect(fallbackView({ inviterFirstName: null, trial: eligible }).note).toMatch(
      /^Te invitaron a entrenar en El Templo\. /,
    )
    expect(fallbackView({ inviterFirstName: '   ', trial: null }).note).toMatch(
      /^Te invitaron a entrenar en El Templo\. /,
    )
  })

  it('ningún texto dice "clase" ni "no disponible" (ME-03)', () => {
    const casos = [
      fallbackView({ inviterFirstName: 'Ana', trial: eligible }),
      fallbackView({ inviterFirstName: null, trial: { eligible: true, alreadyBooked: true } }),
      fallbackView({ inviterFirstName: 'Ana', trial: { eligible: false, alreadyBooked: false } }),
      fallbackView({ inviterFirstName: 'Ana', trial: null }),
    ]
    for (const v of casos) {
      const text = JSON.stringify(v).toLowerCase()
      expect(text).not.toContain('clase')
      expect(text).not.toContain('no disponible')
    }
  })
})
