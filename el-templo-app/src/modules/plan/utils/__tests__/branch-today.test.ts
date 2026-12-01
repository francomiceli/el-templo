import { describe, it, expect } from 'vitest'
import { branchToday } from '../branch-today'
import { DEFAULT_BRANCH_TZ, todayInTz } from 'src/utils/tz'

// 23:30 UTC: en Madrid ya es el día siguiente (+1 o +2 h), en Buenos Aires (-3 h) sigue siendo el mismo.
const NOW = new Date(Date.UTC(2026, 5, 15, 23, 30, 0))

describe('branchToday', () => {
  it('sin perfil devuelve null (null y undefined)', () => {
    expect(branchToday(null, NOW)).toBeNull()
    expect(branchToday(undefined, NOW)).toBeNull()
  })

  it('perfil sin branchTimezone usa la zona por defecto de la sede', () => {
    expect(branchToday({}, NOW)).toBe(todayInTz(DEFAULT_BRANCH_TZ, NOW))
    expect(branchToday({}, NOW)).toBe('2026-06-15')
  })

  it('perfil con zona propia usa esa zona, no la de Buenos Aires', () => {
    const profile = { branchTimezone: 'Europe/Madrid' }
    expect(branchToday(profile, NOW)).toBe(todayInTz('Europe/Madrid', NOW))
    expect(branchToday(profile, NOW)).toBe('2026-06-16')
    expect(branchToday(profile, NOW)).not.toBe(todayInTz(DEFAULT_BRANCH_TZ, NOW))
  })
})
