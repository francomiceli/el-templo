import { describe, it, expect } from 'vitest'
import { createHash } from 'node:crypto'
import {
  COMMUNITY_CONSENT_ACCEPT,
  COMMUNITY_CONSENT_DECLINE,
  COMMUNITY_CONSENT_PARAGRAPH_1,
  COMMUNITY_CONSENT_PARAGRAPH_2,
  COMMUNITY_CONSENT_TEXT_VERSION,
  COMMUNITY_CONSENT_TITLE,
  PRIVACY_POLICY_URL,
  consentPlainText,
} from 'src/constants/community-consent-copy'

/**
 * Misma huella que fija `el-templo-api/test/unit/community-consent-text.test.ts`. Si cambia una
 * palabra hay que pasar a v2 (D-04); nunca actualizar este valor solo.
 */
const KNOWN_HASH_BY_VERSION: Record<string, string> = {
  v1: '38f42a440e65c1ba025254595ca8f7899eb4e3bdeefc0fa77279377534de1e27',
  v2: '7b91138dfe7dd9b6957aeb5b86ece187b325f028e955cdcd46fc787d12eeea8b',
}

describe('texto del pop-up de consentimiento (D-04)', () => {
  it('la versión actual es v2 y su huella sha256 coincide con la del servidor', () => {
    expect(COMMUNITY_CONSENT_TEXT_VERSION).toBe('v2')
    const hash = createHash('sha256')
      .update(consentPlainText().normalize('NFC'), 'utf8')
      .digest('hex')
    expect(hash).toBe(KNOWN_HASH_BY_VERSION[COMMUNITY_CONSENT_TEXT_VERSION])
  })

  it('el texto plano tiene 5 líneas y 335 caracteres', () => {
    const text = consentPlainText()
    expect(text.split('\n')).toEqual([
      COMMUNITY_CONSENT_TITLE,
      'Al participar de la comunidad, los demás alumnos ven tu nombre de pila, la inicial de tu apellido, tu foto y tu Aura en quiénes van, en los encuentros y en el Olimpo.',
      COMMUNITY_CONSENT_PARAGRAPH_2,
      'Acepto',
      'No acepto',
    ])
    expect(text.normalize('NFC')).toHaveLength(335)
    expect(text.endsWith('\n')).toBe(false)
  })

  it('no dice que el Aura se suma igual (D-07) ni "ranking"', () => {
    const text = consentPlainText()
    expect(text).not.toMatch(/se suma igual/i)
    expect(text).not.toMatch(/ranking/i)
  })

  it('confirma que es mayor de 18 (D-26)', () => {
    expect(COMMUNITY_CONSENT_PARAGRAPH_2).toContain('Al aceptar confirmás que sos mayor de 18.')
  })

  it('las negritas del párrafo 1 son exactamente las cuatro cosas de D-05', () => {
    const strong = COMMUNITY_CONSENT_PARAGRAPH_1.filter((span) => span.strong).map(
      (span) => span.text,
    )
    expect(strong).toEqual(['nombre de pila', 'inicial de tu apellido', 'foto', 'Aura'])
  })

  it('los botones y la política', () => {
    expect(COMMUNITY_CONSENT_ACCEPT).toBe('Acepto')
    expect(COMMUNITY_CONSENT_DECLINE).toBe('No acepto')
    expect(PRIVACY_POLICY_URL).toBe('https://eltemplo.org/privacidad')
  })
})
