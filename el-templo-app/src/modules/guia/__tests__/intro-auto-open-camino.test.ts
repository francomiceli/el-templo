import { describe, expect, it } from 'vitest'
import { decideIntroAutoOpen, type IntroAutoOpenInput } from '../intro-auto-open'

// Fase 228 (P-15): la Guía no se abre sola para el alumno del camino nuevo. Para todos los demás queda
// exactamente como hoy. `intro-auto-open.test.ts` (34 casos) no se toca.

const NOW = new Date('2026-12-15T12:00:00Z')
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 24 * 60 * 60 * 1000).toISOString()

const profile = {
  role: 'member',
  onboardingCompleted: true,
  introStoriesSeenAt: null,
  memberSince: daysAgo(10),
}

/** El caso que hoy da 'open': alumno nuevo con historias pendientes y el pop-up resuelto. */
const base: IntroAutoOpenInput = {
  profile,
  gate: 'clear',
  alreadyChecked: false,
  routeName: 'mi-templo',
  now: NOW,
  comienzo: 'none',
}

describe('decideIntroAutoOpen con el modo del camino (P-15)', () => {
  it('línea base: sin el campo da open (el caso de hoy)', () => {
    expect(decideIntroAutoOpen(base)).toBe('open')
  })

  it("caminoMode 'nuevo' da skip donde hoy abriría", () => {
    expect(decideIntroAutoOpen({ ...base, caminoMode: 'nuevo' })).toBe('skip')
  })

  it("caminoMode 'viejo' deja todo como hoy (open)", () => {
    expect(decideIntroAutoOpen({ ...base, caminoMode: 'viejo' })).toBe('open')
  })

  it("caminoMode 'desconocido' deja todo como hoy (open)", () => {
    expect(decideIntroAutoOpen({ ...base, caminoMode: 'desconocido' })).toBe('open')
  })

  it("con el gate unknown sigue en wait aunque sea 'nuevo' (no se marca el intento antes de tiempo)", () => {
    expect(decideIntroAutoOpen({ ...base, gate: 'unknown', caminoMode: 'nuevo' })).toBe('wait')
  })

  it("con el gate pending sigue en wait aunque sea 'nuevo' (se espera al pop-up)", () => {
    expect(decideIntroAutoOpen({ ...base, gate: 'pending', caminoMode: 'nuevo' })).toBe('wait')
  })

  it("sin perfil o ya chequeado sigue en wait aunque sea 'nuevo'", () => {
    expect(decideIntroAutoOpen({ ...base, profile: null, caminoMode: 'nuevo' })).toBe('wait')
    expect(decideIntroAutoOpen({ ...base, alreadyChecked: true, caminoMode: 'nuevo' })).toBe('wait')
  })

  it("con el gate handled da skip, con o sin 'nuevo'", () => {
    expect(decideIntroAutoOpen({ ...base, gate: 'handled', caminoMode: 'nuevo' })).toBe('skip')
    expect(decideIntroAutoOpen({ ...base, gate: 'handled' })).toBe('skip')
  })

  it("'nuevo' con la tarjeta de El comienzo, o esperándola, también da skip (nunca abre)", () => {
    expect(decideIntroAutoOpen({ ...base, comienzo: 'card', caminoMode: 'nuevo' })).toBe('skip')
    expect(decideIntroAutoOpen({ ...base, comienzo: 'unknown', caminoMode: 'nuevo' })).toBe('skip')
  })

  it("'nuevo' con historias ya vistas da skip como cualquiera", () => {
    expect(
      decideIntroAutoOpen({
        ...base,
        profile: { ...profile, introStoriesSeenAt: daysAgo(1) },
        caminoMode: 'nuevo',
      }),
    ).toBe('skip')
  })

  it("los alumnos de hoy no cambian: 'viejo' y 'desconocido' dan lo mismo que sin campo en cada gate y comienzo", () => {
    for (const gate of ['unknown', 'pending', 'handled', 'clear'] as const) {
      for (const comienzo of ['unknown', 'card', 'none'] as const) {
        const expected = decideIntroAutoOpen({ ...base, gate, comienzo })
        for (const caminoMode of ['viejo', 'desconocido'] as const) {
          expect(decideIntroAutoOpen({ ...base, gate, comienzo, caminoMode })).toBe(expected)
        }
      }
    }
  })
})
