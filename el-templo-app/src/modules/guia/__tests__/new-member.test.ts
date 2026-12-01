import { describe, expect, it } from 'vitest'
import { isIntroPending, isNewMember, NEW_MEMBER_DAYS } from '../new-member'

const NOW = new Date('2026-09-24T12:00:00Z')
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 24 * 60 * 60 * 1000).toISOString()

describe('isNewMember', () => {
  it('alta de hace pocos días → nuevo', () => {
    expect(isNewMember(daysAgo(3), NOW)).toBe(true)
  })

  it(`justo antes de ${NEW_MEMBER_DAYS} días → nuevo; en el límite → veterano`, () => {
    expect(isNewMember(daysAgo(NEW_MEMBER_DAYS - 0.01), NOW)).toBe(true)
    expect(isNewMember(daysAgo(NEW_MEMBER_DAYS), NOW)).toBe(false)
  })

  it('alta de hace años → veterano', () => {
    expect(isNewMember(daysAgo(800), NOW)).toBe(false)
  })

  it('sin fecha o fecha inválida → veterano (no interrumpir)', () => {
    expect(isNewMember(undefined, NOW)).toBe(false)
    expect(isNewMember('no-es-fecha', NOW)).toBe(false)
  })
})

describe('isIntroPending', () => {
  const base = {
    role: 'member' as string | null | undefined,
    introStoriesSeenAt: null as string | null | undefined,
    memberSince: daysAgo(10) as string | undefined,
  }

  it('alumno nuevo que no abrió las historias → pendiente', () => {
    expect(isIntroPending(base, NOW)).toBe(true)
  })

  it(`alta hace ${NEW_MEMBER_DAYS - 1} días → pendiente; hace ${NEW_MEMBER_DAYS} días → ya no (D-14)`, () => {
    expect(isIntroPending({ ...base, memberSince: daysAgo(NEW_MEMBER_DAYS - 1) }, NOW)).toBe(true)
    expect(isIntroPending({ ...base, memberSince: daysAgo(NEW_MEMBER_DAYS) }, NOW)).toBe(false)
  })

  it('con historias vistas → no pendiente', () => {
    expect(isIntroPending({ ...base, introStoriesSeenAt: daysAgo(1) }, NOW)).toBe(false)
  })

  it.each(['coach', 'admin'])('rol %s → no pendiente', (role) => {
    expect(isIntroPending({ ...base, role }, NOW)).toBe(false)
  })

  it('rol null o undefined → no pendiente', () => {
    expect(isIntroPending({ ...base, role: null }, NOW)).toBe(false)
    expect(isIntroPending({ ...base, role: undefined }, NOW)).toBe(false)
  })

  it('sin memberSince → se lo trata como veterano', () => {
    expect(isIntroPending({ ...base, memberSince: undefined }, NOW)).toBe(false)
  })
})
