import { describe, expect, it } from 'vitest'
import {
  HEADER_NAME_FALLBACK,
  HEADER_NAME_MAX_PX,
  HEADER_NAME_MIN_PX,
  PHOTO_CTA_TEXT,
  headerFirstName,
  headerNameFit,
  headerSubline,
} from '../mi-templo-header'

const base = {
  hasShownPhoto: false,
  hasPendingPhoto: false,
  auraVisible: true,
}

describe('headerSubline (#17)', () => {
  it('sin foto de ninguna clase y con Aura: invita a subirla', () => {
    expect(headerSubline(base)).toEqual({ kind: 'cta', text: 'Subí tu foto y sumá Aura' })
    expect(PHOTO_CTA_TEXT).toBe('Subí tu foto y sumá Aura')
  })

  it('con foto (propia aprobada o de la ficha): nada, la antigüedad la dice la moneda (D-13)', () => {
    expect(headerSubline({ ...base, hasShownPhoto: true })).toBeNull()
  })

  it('con la foto en revisión: nada', () => {
    expect(headerSubline({ ...base, hasPendingPhoto: true })).toBeNull()
  })

  it('con el módulo de Aura apagado y sin foto no promete Aura: nada', () => {
    expect(headerSubline({ ...base, auraVisible: false })).toBeNull()
  })

  it('sin foto y sin Aura: nada', () => {
    expect(headerSubline({ ...base, auraVisible: false })).toBeNull()
  })
})

describe('headerSubline con el Aura de la foto (fase 220.1; sin renglón desde 2026-12-12)', () => {
  it('sin el dato `photoAura`, el texto es el de hoy', () => {
    expect(headerSubline(base)).toEqual({ kind: 'cta', text: 'Subí tu foto y sumá Aura' })
  })

  it('con `photoAura: null` explícito, el texto es el de hoy', () => {
    expect(headerSubline({ ...base, photoAura: null })).toEqual({
      kind: 'cta',
      text: 'Subí tu foto y sumá Aura',
    })
  })

  it('con `photoAura: 5` y sin foto: nada, el +5 del círculo alcanza (Franco, 2026-12-12)', () => {
    expect(headerSubline({ ...base, photoAura: 5 })).toBeNull()
  })

  it('con `photoAura: 5` pero con foto a la vista: nada', () => {
    expect(headerSubline({ ...base, hasShownPhoto: true, photoAura: 5 })).toBeNull()
  })

  it('con `photoAura: 0` también hay número en el círculo: nada', () => {
    expect(headerSubline({ ...base, photoAura: 0 })).toBeNull()
  })
})

describe('headerFirstName (2026-12-14: solo el nombre en la barra, sin apellido)', () => {
  it('devuelve el nombre tal cual', () => {
    expect(headerFirstName('Franco')).toBe('Franco')
  })

  it('un nombre compuesto va entero: la letra se achica, la frase no se corta', () => {
    expect(headerFirstName('María de los Ángeles')).toBe('María de los Ángeles')
  })

  it('limpia los espacios de los costados y los repetidos del medio', () => {
    expect(headerFirstName('  Ana   María ')).toBe('Ana María')
  })

  it('sin nombre (null, undefined, vacío o solo espacios): "Atleta"', () => {
    expect(HEADER_NAME_FALLBACK).toBe('Atleta')
    expect(headerFirstName(null)).toBe('Atleta')
    expect(headerFirstName(undefined)).toBe('Atleta')
    expect(headerFirstName('')).toBe('Atleta')
    expect(headerFirstName('   ')).toBe('Atleta')
  })
})

describe('headerNameFit (2026-12-14: los nombres largos achican la letra)', () => {
  // Ancho de la columna del nombre en un teléfono de 390 px con Aura de tres cifras.
  const COLUMN_390 = 206
  const sizeAt = (name: string, column: number): number =>
    Math.max(HEADER_NAME_MIN_PX, Math.min(HEADER_NAME_MAX_PX, column / headerNameFit(name).widthEm))

  it('los tamaños: 22 px lo normal, 13 px el piso', () => {
    expect(HEADER_NAME_MAX_PX).toBe(22)
    expect(HEADER_NAME_MIN_PX).toBe(13)
  })

  it('un nombre corto va al tamaño normal, también en la pantalla más angosta', () => {
    expect(sizeAt('Franco', COLUMN_390)).toBe(22)
    expect(sizeAt('Franco', 148)).toBe(22)
    expect(headerNameFit('Franco').fallbackPx).toBe(22)
  })

  it('"Maximiliano" entra entero achicando poco', () => {
    const size = sizeAt('Maximiliano', COLUMN_390)
    expect(size).toBeGreaterThanOrEqual(20)
  })

  it('"María de los Ángeles" entra entero a 390 px con letra más chica, por encima del piso', () => {
    const size = sizeAt('María de los Ángeles', COLUMN_390)
    expect(size).toBeLessThan(22)
    expect(size).toBeGreaterThan(HEADER_NAME_MIN_PX)
  })

  it('cuanto más largo el nombre, más ancho estimado', () => {
    const short = headerNameFit('Ana').widthEm
    const medium = headerNameFit('Maximiliano').widthEm
    const long = headerNameFit('María de los Ángeles').widthEm
    expect(short).toBeLessThan(medium)
    expect(medium).toBeLessThan(long)
  })

  it('las letras angostas piden menos lugar que las anchas', () => {
    expect(headerNameFit('illi').widthEm).toBeLessThan(headerNameFit('mmmm').widthEm)
  })

  it('el tamaño fijo para navegadores viejos baja en dos escalones', () => {
    expect(headerNameFit('Maximiliano').fallbackPx).toBe(18)
    expect(headerNameFit('María de los Ángeles').fallbackPx).toBe(15)
  })

  it('un nombre vacío no rompe la cuenta', () => {
    expect(headerNameFit('')).toEqual({ widthEm: 0, fallbackPx: 22 })
  })
})
