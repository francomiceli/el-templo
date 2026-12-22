import { describe, expect, it } from 'vitest'
import { SHARE_COPY, shareText, tagClipboardText, tagCopiedNotice, tagHandle } from '../share-copy'

const HANDLE = 'eltemplomdp'

describe('shareText (2026-12-17: arranca directo con la invitación)', () => {
  const URL = 'https://x/invitacion/FRANCO-7K2P'

  it('con código y cantidad: «¡Activá N clases gratis…!» + link, sin la frase de la pieza', () => {
    expect(
      shareText('Mirá mi semana en El Templo.', URL, { code: 'FRANCO-7K2P', accesses: 3 }),
    ).toBe(`¡Activá 3 clases gratis con mi código de invitación FRANCO-7K2P! ${URL}`)
  })

  it('la cantidad sale del servidor, no está fija', () => {
    expect(shareText('x', URL, { code: 'FRANCO-7K2P', accesses: 5 })).toBe(
      `¡Activá 5 clases gratis con mi código de invitación FRANCO-7K2P! ${URL}`,
    )
  })

  it('sin código (oculto en la pieza) no promete cantidad', () => {
    expect(shareText('Mirá mi hazaña en El Templo.', URL, { code: null, accesses: 3 })).toBe(
      `¡Probá El Templo gratis con mi invitación! ${URL}`,
    )
  })

  it('sin link devuelve solo la frase de la pieza', () => {
    expect(
      shareText('Mirá mi semana en El Templo.', null, { code: 'FRANCO-7K2P', accesses: 3 }),
    ).toBe('Mirá mi semana en El Templo.')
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

  it('los textos de la fase 232 son los acordados', () => {
    expect(SHARE_COPY).toMatchObject({
      addMedia: 'Poné tu foto o video',
      openCamera: 'Abrir la cámara',
      recordVideo: 'Grabar un video',
      pickPhotoOld: 'Elegir una foto',
      pickVideoOld: 'Elegir un video',
      changeMedia: 'Cambiar',
      chooseOther: 'Elegir otro',
      hideCode: 'Ocultar mi código',
      codeShown: 'Tu código se ve',
      codeHidden: 'Tu código no se ve',
      slideHint: 'deslizá para cambiar',
      slidePrev: 'Fondo anterior',
      slideNext: 'Fondo siguiente',
      ownPhoto: 'Tu foto',
      ownVideo: 'Tu video',
      mediaLost: 'No pudimos traer lo que elegiste. Elegilo de nuevo.',
      mediaFailed: 'No pudimos leer lo que elegiste. Probá con otra foto o video.',
      buildingShort: 'Armando…',
      sticker: 'Sticker',
      stickerLabel: 'Guardar el sticker en tus fotos',
      stickerSaved: 'Guardamos tu sticker en tus fotos',
      stickerPermission:
        'Necesitamos permiso para guardar en tus fotos. Podés darlo desde los ajustes del teléfono.',
      stickerFailed: 'No pudimos guardar tu sticker. Probá de nuevo.',
    })
  })
})
