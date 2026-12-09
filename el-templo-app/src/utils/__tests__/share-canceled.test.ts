import { describe, it, expect } from 'vitest'
import { isShareCanceled } from '../share-canceled'

describe('isShareCanceled', () => {
  it('iOS y Android: "Share canceled" es cancelación', () => {
    expect(isShareCanceled(new Error('Share canceled'))).toBe(true)
  })

  it('navegador: un mensaje de aborto es cancelación', () => {
    expect(isShareCanceled(new Error('AbortError: The user aborted a request'))).toBe(true)
  })

  it('navegador: un DOMException-like con name AbortError es cancelación', () => {
    const err = new Error('Share request was dismissed')
    err.name = 'AbortError'
    expect(isShareCanceled(err)).toBe(true)
  })

  it('un string "User cancelled" es cancelación', () => {
    expect(isShareCanceled('User cancelled')).toBe(true)
  })

  it('mayúsculas y minúsculas no importan', () => {
    expect(isShareCanceled(new Error('SHARE CANCELED'))).toBe(true)
  })

  it('"Unsupported url" (Android sin el plugin de archivos) NO es cancelación', () => {
    expect(isShareCanceled(new Error('Unsupported url'))).toBe(false)
  })

  it('"Share API not available" NO es cancelación', () => {
    expect(isShareCanceled(new Error('Share API not available in this browser'))).toBe(false)
  })

  it('null no es cancelación', () => {
    expect(isShareCanceled(null)).toBe(false)
  })

  it('undefined no es cancelación', () => {
    expect(isShareCanceled(undefined)).toBe(false)
  })

  it('un objeto cualquiera no es cancelación', () => {
    expect(isShareCanceled({ foo: 'bar' })).toBe(false)
  })
})
