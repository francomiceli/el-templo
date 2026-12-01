import { describe, expect, it } from 'vitest'
import type { MemberPhotoState } from 'src/types/community'
import { photoAuraHint, photoButtonAria, type PhotoAuraHintInput } from 'src/utils/photo-aura-hint'

// Fase 220.1 (D-12, D-13, DP-13 a DP-16): cuándo se muestra el "+5" de la foto y cómo se llama el botón.

const NO_PHOTO: MemberPhotoState = {
  url: null,
  status: 'none',
  pendingUrl: null,
  rejectionReason: null,
}

const base: PhotoAuraHintInput = {
  photo: NO_PHOTO,
  auraVisible: true,
  auraAvailable: true,
  communityAllowed: true,
  amount: 5,
}

function withPhoto(overrides: Partial<MemberPhotoState>): PhotoAuraHintInput {
  return { ...base, photo: { ...NO_PHOTO, ...overrides } }
}

describe('photoAuraHint (D-12, D-13)', () => {
  const rows: Array<{ name: string; input: PhotoAuraHintInput; expected: number | null }> = [
    { name: 'sin foto, con Aura y sin cobrar: el número', input: base, expected: 5 },
    { name: 'el número es el que llega, no uno fijo', input: { ...base, amount: 7 }, expected: 7 },
    {
      name: 'perfil sin el dato de la foto (null): nada',
      input: { ...base, photo: null },
      expected: null,
    },
    {
      name: 'perfil sin el dato de la foto (API vieja): nada',
      input: { ...base, photo: undefined },
      expected: null,
    },
    {
      name: 'módulo de Aura apagado: nada',
      input: { ...base, auraVisible: false },
      expected: null,
    },
    {
      name: 'ya cobró el Aura de la foto: nada',
      input: { ...base, auraAvailable: false },
      expected: null,
    },
    {
      name: 'API vieja que no manda el dato: no se promete',
      input: { ...base, auraAvailable: undefined },
      expected: null,
    },
    { name: 'menor de 18: nada', input: { ...base, communityAllowed: false }, expected: null },
    {
      name: 'communityAllowed sin dato (API vieja): se muestra',
      input: { ...base, communityAllowed: undefined },
      expected: 5,
    },
    {
      name: 'foto propia aprobada a la vista: nada',
      input: withPhoto({ url: 'https://x/a.jpg', status: 'aprobada', source: 'propia' }),
      expected: null,
    },
    {
      name: 'foto de la ficha a la vista (DP-14): nada',
      input: withPhoto({ url: 'https://x/f.jpg', status: 'none', source: 'ficha' }),
      expected: null,
    },
    {
      name: 'foto en revisión con URL: nada',
      input: withPhoto({ status: 'pendiente', pendingUrl: 'https://x/p.jpg' }),
      expected: null,
    },
    {
      name: 'foto en revisión sin URL firmada: nada',
      input: withPhoto({ status: 'pendiente', pendingUrl: null }),
      expected: null,
    },
    {
      name: 'aprobada pero sin URL (el storage no firmó): nada',
      input: withPhoto({ status: 'aprobada', url: null }),
      expected: null,
    },
    {
      name: 'rechazada y sin fotos: puede subir otra, se muestra',
      input: withPhoto({ status: 'rechazada', rejectionReason: 'sin_cara' }),
      expected: 5,
    },
    { name: 'monto 0: nada', input: { ...base, amount: 0 }, expected: null },
    { name: 'monto negativo: nada', input: { ...base, amount: -5 }, expected: null },
    { name: 'monto NaN: nada', input: { ...base, amount: Number.NaN }, expected: null },
  ]

  it('la tabla tiene al menos 16 filas', () => {
    expect(rows.length).toBeGreaterThanOrEqual(16)
  })

  it.each(rows)('$name', ({ input, expected }) => {
    expect(photoAuraHint(input)).toBe(expected)
  })
})

describe('photoButtonAria (UI-SPEC §2.1)', () => {
  const rows: Array<{
    name: string
    photo: MemberPhotoState | null | undefined
    photoAura: number | null
    expected: string
  }> = [
    {
      name: 'foto a la vista y una en revisión',
      photo: { ...NO_PHOTO, url: 'https://x/a.jpg', pendingUrl: 'https://x/p.jpg' },
      photoAura: null,
      expected: 'Tu foto de perfil. Tenés una foto nueva en revisión',
    },
    {
      name: 'solo foto a la vista',
      photo: { ...NO_PHOTO, url: 'https://x/a.jpg' },
      photoAura: null,
      expected: 'Tu foto de perfil',
    },
    {
      name: 'solo en revisión',
      photo: { ...NO_PHOTO, pendingUrl: 'https://x/p.jpg' },
      photoAura: null,
      expected: 'Tu foto está en revisión',
    },
    {
      name: 'sin foto y con Aura que sumar',
      photo: NO_PHOTO,
      photoAura: 5,
      expected: 'Subí tu foto de perfil. Sumás 5 de Aura',
    },
    {
      name: 'sin foto y sin Aura que sumar',
      photo: NO_PHOTO,
      photoAura: null,
      expected: 'Subí tu foto de perfil',
    },
    {
      name: 'sin el dato de la foto (null)',
      photo: null,
      photoAura: null,
      expected: 'Subí tu foto de perfil',
    },
    {
      name: 'sin el dato de la foto (undefined) y con Aura',
      photo: undefined,
      photoAura: 5,
      expected: 'Subí tu foto de perfil. Sumás 5 de Aura',
    },
  ]

  it('la tabla tiene al menos 6 filas', () => {
    expect(rows.length).toBeGreaterThanOrEqual(6)
  })

  it.each(rows)('$name', ({ photo, photoAura, expected }) => {
    expect(photoButtonAria({ photo, photoAura })).toBe(expected)
  })

  it('con foto a la vista, el Aura no se nombra aunque llegue un número', () => {
    expect(photoButtonAria({ photo: { ...NO_PHOTO, url: 'https://x/a.jpg' }, photoAura: 5 })).toBe(
      'Tu foto de perfil',
    )
  })
})
