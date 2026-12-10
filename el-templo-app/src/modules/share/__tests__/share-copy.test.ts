import { describe, expect, it } from 'vitest'
import { SHARE_COPY, inviteLineSegments, shareText, tagHint } from '../share-copy'
import type { PieceInvite } from '../types'

const CODE = 'FRAN-7K2Q'
const HANDLE = 'eltemplomdp'

function invite(over: Partial<PieceInvite> = {}): PieceInvite {
  return { code: CODE, handle: HANDLE, accesses: 3, compact: false, ...over }
}

function joined(over: Partial<PieceInvite> = {}): string {
  return inviteLineSegments(invite(over))
    .map((s) => s.text)
    .join('')
}

describe('inviteLineSegments', () => {
  it('con código, cuenta y 3 accesos arma el texto exacto del dueño', () => {
    expect(joined()).toBe(
      'Usá el código FRAN-7K2Q en la app o envialo a @eltemplomdp para tener 3 sesiones gratis de prueba',
    )
  })

  it('solo el código y la cuenta son tramos destacados', () => {
    const strong = inviteLineSegments(invite())
      .filter((s) => s.strong)
      .map((s) => s.text)
    expect(strong).toEqual([CODE, `@${HANDLE}`])
  })

  it('con 1 acceso usa el singular', () => {
    expect(joined({ accesses: 1 })).toContain('para tener 1 sesión gratis de prueba')
    expect(joined({ accesses: 1 })).not.toContain('sesiones')
  })

  it('con accesos null no inventa un número', () => {
    const text = joined({ accesses: null })
    expect(text).toContain('para tener sesiones gratis de prueba')
    expect(text).not.toMatch(/null|undefined|NaN/)
  })

  it('el número sale del dato del servidor, no de uno fijo', () => {
    expect(joined({ accesses: 5 })).toContain('para tener 5 sesiones gratis de prueba')
  })

  it('compactado no lleva la cola "para tener ..."', () => {
    expect(joined({ compact: true })).toBe(
      'Usá el código FRAN-7K2Q en la app o envialo a @eltemplomdp',
    )
  })

  it('con código y sin cuenta no deja un "@" vacío ni "undefined"', () => {
    const text = joined({ handle: null })
    expect(text).toBe(
      'Usá el código FRAN-7K2Q en la app para tener 3 sesiones gratis de prueba',
    )
    expect(text).not.toContain('@')
    expect(text).not.toContain('undefined')
  })

  it('con código y sin cuenta, compactado, queda sin cola', () => {
    expect(joined({ handle: null, compact: true })).toBe('Usá el código FRAN-7K2Q en la app')
  })

  it('sin código y con cuenta: Escribí a @cuenta + 1 sesión gratis de prueba (D-20)', () => {
    expect(joined({ code: null })).toBe(
      'Escribí a @eltemplomdp para tener 1 sesión gratis de prueba',
    )
  })

  it('sin código el 1 es fijo: no depende de los accesos de la configuración (D-20)', () => {
    for (const accesses of [3, 5, 1, null]) {
      expect(joined({ code: null, accesses })).toBe(
        'Escribí a @eltemplomdp para tener 1 sesión gratis de prueba',
      )
    }
  })

  it('sin código y con cuenta, compactado: vení a probar', () => {
    expect(joined({ code: null, compact: true })).toBe('Escribí a @eltemplomdp y vení a probar')
  })

  it('sin código solo la cuenta es tramo destacado', () => {
    const strong = inviteLineSegments(invite({ code: null }))
      .filter((s) => s.strong)
      .map((s) => s.text)
    expect(strong).toEqual([`@${HANDLE}`])
  })

  it('ninguna variante dice "Escribile"', () => {
    for (const v of [{}, { compact: true }, { code: null }, { code: null, compact: true }]) {
      expect(joined(v)).not.toContain('Escribile')
    }
  })

  it('con código no cambia nada: sigue el número de la configuración (no regresión)', () => {
    expect(joined({ accesses: 3 })).toContain('para tener 3 sesiones gratis de prueba')
    expect(joined({ accesses: 1 })).toContain('para tener 1 sesión gratis de prueba')
  })

  it('sin código y sin cuenta no hay línea', () => {
    expect(inviteLineSegments(invite({ code: null, handle: null }))).toEqual([])
    expect(inviteLineSegments(invite({ code: null, handle: null, compact: true }))).toEqual([])
  })

  it('una cuenta que ya viene con "@" no lo duplica', () => {
    expect(joined({ handle: '@eltemplomdp' })).toContain('a @eltemplomdp para')
    expect(joined({ handle: '@eltemplomdp' })).not.toContain('@@')
  })

  it('cuenta o código en blanco se tratan como ausentes', () => {
    expect(inviteLineSegments(invite({ code: '  ', handle: '' }))).toEqual([])
  })

  it('ningún texto lleva direcciones web ni palabras prohibidas', () => {
    const variants: Partial<PieceInvite>[] = [
      {},
      { compact: true },
      { handle: null },
      { code: null },
      { code: null, compact: true },
      { accesses: 1 },
      { accesses: null },
    ]
    for (const v of variants) {
      expect(joined(v)).not.toMatch(/http|www|wrapped|ranking|\bclase|promo/i)
    }
  })
})

describe('shareText', () => {
  it('une la frase y el link con un espacio', () => {
    expect(shareText('Mirá mi semana en El Templo.', 'https://x/invitacion/A-B')).toBe(
      'Mirá mi semana en El Templo. https://x/invitacion/A-B',
    )
  })

  it('sin link devuelve solo la frase', () => {
    expect(shareText('Mirá mi semana en El Templo.', null)).toBe('Mirá mi semana en El Templo.')
  })
})

describe('tagHint', () => {
  it('nombra la cuenta de la sede', () => {
    expect(tagHint(HANDLE)).toBe(
      'Etiquetá a @eltemplomdp. Si nos etiquetás, la compartimos en la cuenta de El Templo.',
    )
  })

  it('sin cuenta no hay aviso', () => {
    expect(tagHint(null)).toBeNull()
    expect(tagHint('')).toBeNull()
  })
})

describe('SHARE_COPY', () => {
  it('no usa palabras prohibidas', () => {
    const all = Object.values(SHARE_COPY).join(' ')
    expect(all).not.toMatch(/wrapped|ranking|\bclase|promo/i)
  })

  it('los textos clave son los acordados', () => {
    expect(SHARE_COPY.button).toBe('Compartir')
    expect(SHARE_COPY.splashDismiss).toBe('Ahora no')
    expect(SHARE_COPY.withCode).toBe('Con mi código')
    expect(SHARE_COPY.withoutCode).toBe('Sin mi código')
    expect(SHARE_COPY.addPhoto).toBe('Poné tu foto')
    expect(SHARE_COPY.changePhoto).toBe('Cambiar foto')
    expect(SHARE_COPY.showCode).toBe('Mostrar mi código')
  })
})
