import { describe, expect, it } from 'vitest'
import { photoErrorMessage } from '../photo-messages'
import {
  LOCKED_HIDDEN_UPLOAD_ERROR,
  LOCKED_MINOR_TEXT,
  PHOTO_COMMUNITY_MINOR_CODE,
  PHOTO_COMMUNITY_OFF_CODE,
  photoUploadLock,
  photoUploadLockFromError,
} from '../photo-upload-lock'

/** Forma de un error de axios con respuesta HTTP y cuerpo. */
function httpError(status: number, data?: unknown): unknown {
  return { isAxiosError: true, response: { status, data } }
}

describe('photoUploadLock (hotfix 2026-12-07)', () => {
  it('aparece en la comunidad: puede subir', () => {
    expect(photoUploadLock({ general: true, allowed: true })).toBe('open')
  })

  it('general apagado (dijo "No acepto" o lo apagó en el Perfil): bloqueado como oculto', () => {
    expect(photoUploadLock({ general: false, allowed: true })).toBe('hidden')
  })

  it('menor de 18: bloqueado como menor, gane lo que gane el general', () => {
    expect(photoUploadLock({ general: false, allowed: false })).toBe('minor')
    expect(photoUploadLock({ general: true, allowed: false })).toBe('minor')
  })

  it('API vieja sin los datos: no se bloquea a ciegas', () => {
    expect(photoUploadLock({ general: undefined, allowed: undefined })).toBe('open')
  })

  it('solo falta `allowed` (API de la 218): decide el general', () => {
    expect(photoUploadLock({ general: false, allowed: undefined })).toBe('hidden')
    expect(photoUploadLock({ general: true, allowed: undefined })).toBe('open')
  })
})

describe('photoUploadLockFromError', () => {
  it('403 con FOTO_PERFIL_SIN_COMUNIDAD: oculto', () => {
    expect(photoUploadLockFromError(httpError(403, { code: PHOTO_COMMUNITY_OFF_CODE }))).toBe(
      'hidden',
    )
  })

  it('403 con FOTO_PERFIL_MENOR: menor', () => {
    expect(photoUploadLockFromError(httpError(403, { code: PHOTO_COMMUNITY_MINOR_CODE }))).toBe(
      'minor',
    )
  })

  it('403 con otro código o sin cuerpo: no es un bloqueo de la comunidad', () => {
    expect(photoUploadLockFromError(httpError(403, { code: 'OTRA_COSA' }))).toBeNull()
    expect(photoUploadLockFromError(httpError(403))).toBeNull()
  })

  it('el mismo código con otro status no cuenta', () => {
    expect(photoUploadLockFromError(httpError(400, { code: PHOTO_COMMUNITY_OFF_CODE }))).toBeNull()
  })

  it('errores sin respuesta (red, plugin, valores sueltos): null', () => {
    expect(photoUploadLockFromError({ isAxiosError: true, response: undefined })).toBeNull()
    expect(photoUploadLockFromError(new Error('boom'))).toBeNull()
    expect(photoUploadLockFromError(null)).toBeNull()
    expect(photoUploadLockFromError('x')).toBeNull()
  })
})

describe('photoErrorMessage con el bloqueo de la comunidad', () => {
  it('403 oculto: pide aparecer en la comunidad', () => {
    expect(photoErrorMessage(httpError(403, { code: PHOTO_COMMUNITY_OFF_CODE }))).toBe(
      LOCKED_HIDDEN_UPLOAD_ERROR,
    )
  })

  it('403 menor: explica que la comunidad es para mayores', () => {
    expect(photoErrorMessage(httpError(403, { code: PHOTO_COMMUNITY_MINOR_CODE }))).toBe(
      LOCKED_MINOR_TEXT,
    )
  })

  it('un 403 cualquiera sigue cayendo en el texto genérico de subida', () => {
    expect(photoErrorMessage(httpError(403, { code: 'OTRA_COSA' }))).toBe(
      'No pudimos subir la foto. Revisá tu conexión y probá de nuevo.',
    )
  })
})
