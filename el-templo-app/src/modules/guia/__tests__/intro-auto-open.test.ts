import { describe, expect, it } from 'vitest'
import { NEW_MEMBER_DAYS } from '../new-member'
import {
  decideIntroAutoOpen,
  INTRO_AUTO_OPEN_ROUTE,
  type IntroAutoOpenInput,
} from '../intro-auto-open'

const NOW = new Date('2026-11-30T12:00:00Z')
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 24 * 60 * 60 * 1000).toISOString()

const baseProfile = {
  role: 'member',
  onboardingCompleted: true,
  introStoriesSeenAt: null,
  memberSince: daysAgo(10),
}

/** Entrada que da 'open'; cada caso pisa UN campo. */
const base: IntroAutoOpenInput = {
  profile: baseProfile,
  gate: 'clear',
  alreadyChecked: false,
  routeName: 'mi-templo',
  now: NOW,
}

function withProfile(
  patch: Partial<NonNullable<IntroAutoOpenInput['profile']>>,
): IntroAutoOpenInput {
  return { ...base, profile: { ...baseProfile, ...patch } }
}

describe('decideIntroAutoOpen', () => {
  it('alumno nuevo, sin historias vistas, gate libre → open', () => {
    expect(decideIntroAutoOpen(base)).toBe('open')
  })

  describe('wait (no se marca el intento)', () => {
    it('sin perfil', () => {
      expect(decideIntroAutoOpen({ ...base, profile: null })).toBe('wait')
    })
    it('ya chequeado, aunque todo diga abrir', () => {
      expect(decideIntroAutoOpen({ ...base, alreadyChecked: true })).toBe('wait')
    })
    it('gate unknown (D-04)', () => {
      expect(decideIntroAutoOpen({ ...base, gate: 'unknown' })).toBe('wait')
    })
    it('gate pending: espera al pop-up de consentimiento (D-04)', () => {
      expect(decideIntroAutoOpen({ ...base, gate: 'pending' })).toBe('wait')
    })
    it('sin perfil y gate handled: sin perfil no se consume el intento', () => {
      expect(decideIntroAutoOpen({ ...base, profile: null, gate: 'handled' })).toBe('wait')
    })
    it('ya chequeado y gate pending sigue en wait', () => {
      expect(decideIntroAutoOpen({ ...base, alreadyChecked: true, gate: 'pending' })).toBe('wait')
    })
  })

  describe('skip (se marca el intento sin navegar)', () => {
    it('gate handled: se respondió el pop-up en esta apertura (D-04)', () => {
      expect(decideIntroAutoOpen({ ...base, gate: 'handled' })).toBe('skip')
    })
    it('rol coach', () => {
      expect(decideIntroAutoOpen(withProfile({ role: 'coach' }))).toBe('skip')
    })
    it('onboarding sin completar', () => {
      expect(decideIntroAutoOpen(withProfile({ onboardingCompleted: false }))).toBe('skip')
    })
    it('historias ya vistas', () => {
      expect(decideIntroAutoOpen(withProfile({ introStoriesSeenAt: daysAgo(2) }))).toBe('skip')
    })
    it(`alta hace ${NEW_MEMBER_DAYS} días (veterano)`, () => {
      expect(decideIntroAutoOpen(withProfile({ memberSince: daysAgo(NEW_MEMBER_DAYS) }))).toBe(
        'skip',
      )
    })
    it('sin memberSince', () => {
      expect(decideIntroAutoOpen(withProfile({ memberSince: undefined }))).toBe('skip')
    })
    it('ya está en las historias', () => {
      expect(decideIntroAutoOpen({ ...base, routeName: 'guia' })).toBe('skip')
    })
  })

  describe('open con ruta sin nombre', () => {
    it('routeName null', () => {
      expect(decideIntroAutoOpen({ ...base, routeName: null })).toBe('open')
    })
    it('routeName undefined', () => {
      expect(decideIntroAutoOpen({ ...base, routeName: undefined })).toBe('open')
    })
    it('estando en la portada de Oráculo se abren igual las historias', () => {
      expect(decideIntroAutoOpen({ ...base, routeName: 'guia-inicio' })).toBe('open')
    })
  })

  it('INTRO_AUTO_OPEN_ROUTE son las historias, no la portada (D-03)', () => {
    expect(INTRO_AUTO_OPEN_ROUTE).toEqual({ name: 'guia' })
  })
})
