import { describe, expect, it } from 'vitest'
import { NEW_MEMBER_DAYS } from '../new-member'
import {
  comienzoAutoOpenStatus,
  decideIntroAutoOpen,
  INTRO_AUTO_OPEN_ROUTE,
  type IntroAutoOpenInput,
} from '../intro-auto-open'
import type { ComienzoState } from 'src/types/comienzo'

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
  comienzo: 'none',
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

describe('El comienzo en la apertura de Empezá acá (fase 222.1, DP-8)', () => {
  it("con la tarjeta ('card') no se abre: skip", () => {
    expect(decideIntroAutoOpen({ ...base, comienzo: 'card' })).toBe('skip')
  })
  it("sin tarjeta ('none') abre como siempre", () => {
    expect(decideIntroAutoOpen({ ...base, comienzo: 'none' })).toBe('open')
  })
  it("mientras no se sabe ('unknown') espera: wait", () => {
    expect(decideIntroAutoOpen({ ...base, comienzo: 'unknown' })).toBe('wait')
  })

  describe("con 'unknown', lo que hoy es skip sigue siendo skip (no espera de más)", () => {
    const casos: Array<[string, IntroAutoOpenInput]> = [
      ['rol coach', { ...withProfile({ role: 'coach' }), comienzo: 'unknown' }],
      [
        'onboarding sin completar',
        { ...withProfile({ onboardingCompleted: false }), comienzo: 'unknown' },
      ],
      [
        'historias ya vistas',
        { ...withProfile({ introStoriesSeenAt: daysAgo(2) }), comienzo: 'unknown' },
      ],
      [
        'veterano',
        { ...withProfile({ memberSince: daysAgo(NEW_MEMBER_DAYS) }), comienzo: 'unknown' },
      ],
      ['gate handled', { ...base, gate: 'handled', comienzo: 'unknown' }],
      ['ya está en las historias', { ...base, routeName: 'guia', comienzo: 'unknown' }],
    ]
    it.each(casos)('%s → skip', (_nombre, input) => {
      expect(decideIntroAutoOpen(input)).toBe('skip')
    })
  })

  describe("con 'unknown', lo que hoy es wait sigue siendo wait", () => {
    it('sin perfil', () => {
      expect(decideIntroAutoOpen({ ...base, profile: null, comienzo: 'unknown' })).toBe('wait')
    })
    it('ya chequeado', () => {
      expect(decideIntroAutoOpen({ ...base, alreadyChecked: true, comienzo: 'unknown' })).toBe(
        'wait',
      )
    })
    it('gate pending', () => {
      expect(decideIntroAutoOpen({ ...base, gate: 'pending', comienzo: 'unknown' })).toBe('wait')
    })
  })

  it("con 'card' y el gate pendiente, el consentimiento manda primero: wait", () => {
    expect(decideIntroAutoOpen({ ...base, gate: 'pending', comienzo: 'card' })).toBe('wait')
  })
  it("con 'card' y sin perfil o ya chequeado sigue en wait", () => {
    expect(decideIntroAutoOpen({ ...base, profile: null, comienzo: 'card' })).toBe('wait')
    expect(decideIntroAutoOpen({ ...base, alreadyChecked: true, comienzo: 'card' })).toBe('wait')
  })
})

describe('comienzoAutoOpenStatus', () => {
  const elegible: ComienzoState = {
    eligible: true,
    readCount: 0,
    current: 1,
    currentReady: true,
    completed: false,
    closed: false,
    auraAmount: 20,
  }
  const noElegible: ComienzoState = {
    ...elegible,
    eligible: false,
    current: null,
    currentReady: false,
    auraAmount: null,
  }

  it('no cargó → unknown, aunque ok y state traigan algo', () => {
    expect(comienzoAutoOpenStatus({ loaded: false, ok: null, state: null })).toBe('unknown')
    expect(comienzoAutoOpenStatus({ loaded: false, ok: true, state: elegible })).toBe('unknown')
    expect(comienzoAutoOpenStatus({ loaded: false, ok: false, state: null })).toBe('unknown')
  })
  it('cargó con falla → none (todo sigue como antes)', () => {
    expect(comienzoAutoOpenStatus({ loaded: true, ok: false, state: null })).toBe('none')
  })
  it('cargó con falla y un estado viejo a mano → none igual', () => {
    expect(comienzoAutoOpenStatus({ loaded: true, ok: false, state: elegible })).toBe('none')
  })
  it('cargó bien y es elegible → card', () => {
    expect(comienzoAutoOpenStatus({ loaded: true, ok: true, state: elegible })).toBe('card')
  })
  it('elegible que ya terminó también es card (el cierre la reemplaza)', () => {
    expect(
      comienzoAutoOpenStatus({
        loaded: true,
        ok: true,
        state: { ...elegible, readCount: 7, current: null, currentReady: false, completed: true },
      }),
    ).toBe('card')
  })
  it('cargó bien y no es elegible → none', () => {
    expect(comienzoAutoOpenStatus({ loaded: true, ok: true, state: noElegible })).toBe('none')
  })
  it('cargó bien y el estado es null → none', () => {
    expect(comienzoAutoOpenStatus({ loaded: true, ok: true, state: null })).toBe('none')
  })
})
