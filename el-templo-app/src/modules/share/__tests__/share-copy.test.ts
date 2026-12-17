import { describe, expect, it } from 'vitest'
import { SHARE_COPY, shareText, tagClipboardText, tagCopiedNotice, tagHandle } from '../share-copy'

const HANDLE = 'eltemplomdp'

describe('shareText', () => {
  it('frase + cierre con el código a la vista + link (2026-12-17)', () => {
    expect(
      shareText('Mirá mi semana en El Templo.', 'https://x/invitacion/FRANCO-7K2P', 'FRANCO-7K2P'),
    ).toBe(
      'Mirá mi semana en El Templo. Tocá este link para entrenar gratis con mi código de invitación FRANCO-7K2P: https://x/invitacion/FRANCO-7K2P',
    )
  })

  it('sin código, el cierre va sin él', () => {
    expect(shareText('Mirá mi hazaña en El Templo.', 'https://x/invitacion/A-B', null)).toBe(
      'Mirá mi hazaña en El Templo. Tocá este link para entrenar gratis con mi invitación: https://x/invitacion/A-B',
    )
  })

  it('sin link devuelve solo la frase (sin cierre: no hay nada que tocar)', () => {
    expect(shareText('Mirá mi semana en El Templo.', null, 'FRANCO-7K2P')).toBe(
      'Mirá mi semana en El Templo.',
    )
  })
})

describe('tagHandle (sketch 062)', () => {
  it('devuelve la cuenta de la sede sin arroba ni espacios', () => {
    expect(tagHandle(HANDLE)).toBe('eltemplomdp')
    expect(tagHandle('  @@eltemplobcn ')).toBe('eltemplobcn')
  })

  it('sin cuenta no hay franja', () => {
    expect(tagHandle(null)).toBeNull()
    expect(tagHandle('')).toBeNull()
    expect(tagHandle('   ')).toBeNull()
    expect(tagHandle('@')).toBeNull()
  })
})

describe('tagClipboardText y tagCopiedNotice', () => {
  it('«Copiar» deja la cuenta con arroba, lista para pegar en Instagram', () => {
    expect(tagClipboardText(HANDLE)).toBe('@eltemplomdp')
  })

  it('el aviso de éxito nombra la cuenta copiada', () => {
    expect(tagCopiedNotice('eltemplobcn')).toBe('@eltemplobcn copiado en el portapapeles')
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

  it('la franja de etiquetar dice «Etiquetá o mencioná» (Franco, 2026-12-15)', () => {
    expect(SHARE_COPY.tagLead).toBe('Etiquetá o mencioná a')
    expect(SHARE_COPY.tagSub).toBe('y compartimos tu historia')
    expect(SHARE_COPY.tagCopy).toBe('Copiar')
    expect(SHARE_COPY.tagCopied).toBe('Copiado')
  })
})
