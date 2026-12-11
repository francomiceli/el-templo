import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  ACHIEVEMENT_FAMILY,
  ACHIEVEMENT_REF_BASE,
  MEDAL_ORDER,
  SESSION_STEPS,
  SPECIAL_STEPS,
  achievementDatoOf,
  achievementFamilyOf,
  medalKeyOfFamily,
  podiumPeriodOfRef,
} from '../achievement-types'

// Fase 226, plan 09: contrato de `GET /members/share/achievements` en la app. La app no importa de
// el paquete de la API: espeja sus constantes y este test lee el archivo de reglas del servidor para
// que un desalineo (T-226-23) rompa acá y no en silencio.

const API_RULES = readFileSync(
  fileURLToPath(
    new URL('../../../../../el-templo-api/src/modules/share/achievement-rules.ts', import.meta.url),
  ),
  'utf8',
)

/** Lista de enteros de `export const <name> = [ ... ]` en el archivo de la API. */
function apiList(name: string): number[] {
  const match = new RegExp(`export const ${name} = \\[([^\\]]+)\\]`).exec(API_RULES)
  if (match === null) throw new Error(`no encontré ${name} en la API`)
  return (match[1] ?? '').split(',').map((part) => Number(part.trim().replace(/_/g, '')))
}

/** Valor de una propiedad numérica del objeto `ACHIEVEMENT_FAMILY` de la API. */
function apiFamily(key: string): number {
  const block = /export const ACHIEVEMENT_FAMILY = \{([^}]+)\}/.exec(API_RULES)
  if (block === null) throw new Error('no encontré ACHIEVEMENT_FAMILY en la API')
  const match = new RegExp(`${key}:\\s*(\\d+)`).exec(block[1] ?? '')
  if (match === null) throw new Error(`no encontré la familia ${key} en la API`)
  return Number(match[1])
}

describe('orden de las medallitas (D-01)', () => {
  it('son cuatro, en este orden, y no hay medallita de Aura (D-02)', () => {
    expect(MEDAL_ORDER).toEqual(['tenure', 'sessions', 'specials', 'podium'])
    expect(MEDAL_ORDER).toHaveLength(4)
  })
})

describe('familia y dato de un ref', () => {
  it('lee la familia de cada ref', () => {
    expect(achievementFamilyOf(1000012)).toBe(1)
    expect(achievementFamilyOf(2000100)).toBe(2)
    expect(achievementFamilyOf(3000005)).toBe(3)
    expect(achievementFamilyOf(4261207)).toBe(4)
    expect(achievementFamilyOf(5002612)).toBe(5)
  })

  it('refs rotos no tienen familia', () => {
    expect(achievementFamilyOf(0)).toBeNull()
    expect(achievementFamilyOf(999999)).toBeNull()
    expect(achievementFamilyOf(6000001)).toBeNull()
    expect(achievementFamilyOf(1.5)).toBeNull()
    expect(achievementFamilyOf(Number.NaN)).toBeNull()
    expect(achievementFamilyOf(-2000100)).toBeNull()
  })

  it('lee el dato', () => {
    expect(achievementDatoOf(2000100)).toBe(100)
    expect(achievementDatoOf(4261207)).toBe(261207)
    expect(achievementDatoOf(6000001)).toBeNull()
    expect(achievementDatoOf(2000000)).toBeNull()
  })
})

describe('medalKeyOfFamily', () => {
  it('cada familia a su medallita; semana y mes comparten el podio', () => {
    expect(medalKeyOfFamily(1)).toBe('tenure')
    expect(medalKeyOfFamily(2)).toBe('sessions')
    expect(medalKeyOfFamily(3)).toBe('specials')
    expect(medalKeyOfFamily(4)).toBe('podium')
    expect(medalKeyOfFamily(5)).toBe('podium')
  })
})

describe('podiumPeriodOfRef', () => {
  it('semana: el lunes con su fecha completa', () => {
    expect(podiumPeriodOfRef(4261207)).toEqual({ kind: 'week', start: '2026-12-07' })
  })

  it('mes: el día 1', () => {
    expect(podiumPeriodOfRef(5002612)).toEqual({ kind: 'month', start: '2026-12-01' })
  })

  it('un martes, una fecha que no existe o un mes 13 dan null', () => {
    expect(podiumPeriodOfRef(4261208)).toBeNull()
    expect(podiumPeriodOfRef(4260230)).toBeNull()
    expect(podiumPeriodOfRef(5002613)).toBeNull()
  })

  it('refs de otra familia dan null', () => {
    expect(podiumPeriodOfRef(2000100)).toBeNull()
    expect(podiumPeriodOfRef(1000012)).toBeNull()
    expect(podiumPeriodOfRef(0)).toBeNull()
  })
})

describe('espejo del servidor (T-226-23)', () => {
  it('la base del ref es la misma', () => {
    const match = /export const ACHIEVEMENT_REF_BASE = ([\d_]+)/.exec(API_RULES)
    expect(match).not.toBeNull()
    expect(ACHIEVEMENT_REF_BASE).toBe(Number((match?.[1] ?? '').replace(/_/g, '')))
  })

  it('las cinco familias tienen los mismos números', () => {
    expect(ACHIEVEMENT_FAMILY.tenure).toBe(apiFamily('tenure'))
    expect(ACHIEVEMENT_FAMILY.sessions).toBe(apiFamily('sessions'))
    expect(ACHIEVEMENT_FAMILY.specials).toBe(apiFamily('specials'))
    expect(ACHIEVEMENT_FAMILY.podiumWeek).toBe(apiFamily('podiumWeek'))
    expect(ACHIEVEMENT_FAMILY.podiumMonth).toBe(apiFamily('podiumMonth'))
    expect(Object.keys(ACHIEVEMENT_FAMILY)).toHaveLength(5)
  })

  it('los escalones de sesiones y de especiales son los mismos', () => {
    expect([...SESSION_STEPS]).toEqual(apiList('SESSION_STEPS'))
    expect([...SPECIAL_STEPS]).toEqual(apiList('SPECIAL_STEPS'))
  })

  it('el orden de las medallitas es el mismo', () => {
    expect([...MEDAL_ORDER]).toEqual(
      (/export const MEDAL_ORDER = \[([^\]]+)\]/.exec(API_RULES)?.[1] ?? '')
        .split(',')
        .map((part) => part.trim().replace(/"/g, ''))
        .filter((part) => part !== ''),
    )
  })
})
