import { describe, expect, it } from 'vitest'
import { SHARE_COPY, shareText, tagHint } from '../share-copy'

const HANDLE = 'eltemplomdp'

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
    expect(SHARE_COPY.periodClosedWeek).toBe('Esa semana ya cerró: se compartió sin sumar Aura.')
    expect(SHARE_COPY.periodClosedMonth).toBe('Ese mes ya cerró: se compartió sin sumar Aura.')
    expect(SHARE_COPY.withCode).toBe('Con mi código')
    expect(SHARE_COPY.withoutCode).toBe('Sin mi código')
    expect(SHARE_COPY.addPhoto).toBe('Poné tu foto')
    expect(SHARE_COPY.changePhoto).toBe('Cambiar foto')
    expect(SHARE_COPY.showCode).toBe('Mostrar mi código')
    expect(SHARE_COPY.reliefGroup).toBe('Fondo de la pieza')
  })
})
