import { describe, it, expect } from 'vitest'
import {
  CONSENT_BUTTONS,
  CONSENT_BUTTON_CLASS,
  CONSENT_WAIT_ROUTES,
  canSkipConsent,
  consentErrorText,
  consentFailureOf,
  consentGate,
  shouldOpenConsent,
  type ConsentGateInput,
} from 'src/utils/community-consent-view'
import {
  COMMUNITY_CONSENT_ERROR_OFFLINE,
  COMMUNITY_CONSENT_ERROR_SERVER,
} from 'src/constants/community-consent-copy'

const base: ConsentGateInput = {
  isAuthenticated: true,
  checked: true,
  profilePresent: true,
  profileStale: false,
  role: 'member',
  required: true,
  handledThisOpening: false,
  opening: 2,
}

describe('consentGate', () => {
  it('sin sesión es clear', () => {
    expect(consentGate({ ...base, isAuthenticated: false, checked: false })).toBe('clear')
  })

  it('con sesión y sin perfil confirmado es unknown', () => {
    expect(consentGate({ ...base, checked: false })).toBe('unknown')
  })

  it('con perfil viejo o sin perfil es clear (nunca encierra sin conexión)', () => {
    expect(consentGate({ ...base, profileStale: true })).toBe('clear')
    expect(consentGate({ ...base, profilePresent: false })).toBe('clear')
  })

  it('el staff es clear', () => {
    for (const role of ['coach', 'admin', 'superadmin', null]) {
      expect(consentGate({ ...base, role })).toBe('clear')
    }
  })

  it('required true es pending; false o undefined es clear', () => {
    expect(consentGate(base)).toBe('pending')
    expect(consentGate({ ...base, required: false })).toBe('clear')
    expect(consentGate({ ...base, required: undefined })).toBe('clear')
  })

  it('en la primera entrada no se pregunta; desde la segunda sí (2026-12-16)', () => {
    expect(consentGate({ ...base, opening: 0 })).toBe('clear')
    expect(consentGate({ ...base, opening: 1 })).toBe('clear')
    expect(consentGate({ ...base, opening: 2 })).toBe('pending')
    expect(consentGate({ ...base, opening: 9 })).toBe('pending')
  })

  it('ya manejado en esta apertura es handled, aunque required sea false', () => {
    expect(consentGate({ ...base, handledThisOpening: true })).toBe('handled')
    expect(consentGate({ ...base, handledThisOpening: true, required: false })).toBe('handled')
  })
})

describe('shouldOpenConsent', () => {
  it('abre con pending en una ruta común', () => {
    expect(shouldOpenConsent('pending', 'mi-templo')).toBe(true)
    expect(shouldOpenConsent('pending', null)).toBe(true)
    expect(shouldOpenConsent('pending', undefined)).toBe(true)
  })

  it('espera en onboarding, check-in y sesiones en curso', () => {
    expect(CONSENT_WAIT_ROUTES).toEqual([
      'onboarding',
      'check-in',
      'day-player',
      'free-block-player',
      'stretch-player',
      'desafio-barra-timer',
      'camino-splash',
      'camino-ping-pong',
    ])
    for (const name of CONSENT_WAIT_ROUTES) {
      expect(shouldOpenConsent('pending', name)).toBe(false)
    }
  })

  it('espera en el splash y en el ping pong (228)', () => {
    for (const name of ['camino-splash', 'camino-ping-pong']) {
      expect(CONSENT_WAIT_ROUTES).toContain(name)
      expect(shouldOpenConsent('pending', name)).toBe(false)
    }
    // Y apenas el alumno sale a Mi Templo, el pop-up pendiente se abre.
    expect(shouldOpenConsent('pending', 'mi-templo')).toBe(true)
  })

  it('con cualquier gate distinto de pending no abre', () => {
    for (const gate of ['unknown', 'handled', 'clear'] as const) {
      expect(shouldOpenConsent(gate, 'mi-templo')).toBe(false)
    }
  })
})

describe('consentFailureOf / consentErrorText', () => {
  it('error con respuesta del servidor', () => {
    expect(consentFailureOf({ isAxiosError: true, response: { status: 500 } })).toBe('server')
  })

  it('error de axios sin respuesta es sin conexión', () => {
    expect(consentFailureOf({ isAxiosError: true })).toBe('offline')
  })

  it('cualquier otro error es del servidor', () => {
    expect(consentFailureOf(new Error('x'))).toBe('server')
    expect(consentFailureOf(null)).toBe('server')
    expect(consentFailureOf('boom')).toBe('server')
  })

  it('los textos salen del copy', () => {
    expect(consentErrorText('server')).toBe(COMMUNITY_CONSENT_ERROR_SERVER)
    expect(consentErrorText('offline')).toBe(COMMUNITY_CONSENT_ERROR_OFFLINE)
  })
})

describe('canSkipConsent (D-30)', () => {
  it('solo con 2 o más fallas y sin guardado en curso', () => {
    expect(canSkipConsent({ failedAttempts: 0, saving: false })).toBe(false)
    expect(canSkipConsent({ failedAttempts: 1, saving: false })).toBe(false)
    expect(canSkipConsent({ failedAttempts: 2, saving: false })).toBe(true)
    expect(canSkipConsent({ failedAttempts: 5, saving: false })).toBe(true)
    expect(canSkipConsent({ failedAttempts: 3, saving: true })).toBe(false)
  })
})

describe('CONSENT_BUTTONS (D-08)', () => {
  it('Acepto y No acepto, en ese orden fijo, con una sola clase', () => {
    expect(CONSENT_BUTTONS).toEqual([
      { answer: 'acepto', label: 'Acepto' },
      { answer: 'no_acepto', label: 'No acepto' },
    ])
    expect(CONSENT_BUTTON_CLASS).toBe('consent-btn')
  })
})
