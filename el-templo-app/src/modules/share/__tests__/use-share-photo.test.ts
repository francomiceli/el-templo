import { describe, it, expect, beforeEach, vi } from 'vitest'

// Fase 223, plan 11 (D-12, D-13, D-33): comportamiento de la elección de foto en nativo, con el
// plugin de cámara simulado. Lo que fija: cancelar no es un error, el permiso negado deja un
// mensaje que dice cómo habilitarlo, la foto queda solo como data URL en memoria y `cleanup()` la
// suelta (incluida una foto que llega después de salir de la pantalla).

const camera = vi.hoisted(() => ({
  checkPermissions: vi.fn(),
  requestPermissions: vi.fn(),
  getPhoto: vi.fn(),
}))

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }))
vi.mock('@capacitor/camera', () => ({
  Camera: camera,
  CameraResultType: { Base64: 'base64' },
  CameraSource: { Camera: 'CAMERA', Photos: 'PHOTOS', Prompt: 'PROMPT' },
}))
vi.mock('src/utils/logger', () => ({
  createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}))

import { useSharePhoto, fitWithin } from '../useSharePhoto'

describe('useSharePhoto (nativo)', () => {
  beforeEach(() => {
    camera.checkPermissions.mockReset().mockResolvedValue({ camera: 'granted' })
    camera.requestPermissions.mockReset()
    camera.getPhoto.mockReset()
  })

  it('arranca sin foto, sin error y sin estar eligiendo', () => {
    const p = useSharePhoto()
    expect(p.photo.value).toBeNull()
    expect(p.error.value).toBeNull()
    expect(p.picking.value).toBe(false)
    expect(p.isNative).toBe(true)
  })

  it('la cámara deja la foto como data URL JPEG y pide una imagen acotada sin guardarla', async () => {
    camera.getPhoto.mockResolvedValue({ base64String: 'QUJD', format: 'jpeg' })
    const p = useSharePhoto()
    expect(await p.pickFromCamera()).toBe(true)
    expect(p.photo.value).toBe('data:image/jpeg;base64,QUJD')
    expect(p.picking.value).toBe(false)
    const args = camera.getPhoto.mock.calls[0][0]
    expect(args).toMatchObject({
      source: 'CAMERA',
      resultType: 'base64',
      width: 1920,
      height: 1920,
      correctOrientation: true,
      saveToGallery: false,
    })
  })

  it('la galería no pide permiso de cámara y usa la fuente de fotos', async () => {
    camera.getPhoto.mockResolvedValue({ base64String: 'QUJD', format: 'jpeg' })
    const p = useSharePhoto()
    expect(await p.pickFromGallery()).toBe(true)
    expect(camera.checkPermissions).not.toHaveBeenCalled()
    expect(camera.getPhoto.mock.calls[0][0].source).toBe('PHOTOS')
  })

  it('nunca usa el selector Prompt', async () => {
    camera.getPhoto.mockResolvedValue({ base64String: 'QUJD', format: 'jpeg' })
    const p = useSharePhoto()
    await p.pickFromCamera()
    await p.pickFromGallery()
    for (const call of camera.getPhoto.mock.calls) expect(call[0].source).not.toBe('PROMPT')
  })

  it('cancelar no es un error y deja la foto como estaba', async () => {
    camera.getPhoto.mockResolvedValueOnce({ base64String: 'QUJD', format: 'jpeg' })
    const p = useSharePhoto()
    await p.pickFromCamera()
    camera.getPhoto.mockRejectedValueOnce(new Error('User cancelled photos app'))
    expect(await p.pickFromCamera()).toBe(false)
    expect(p.error.value).toBeNull()
    expect(p.photo.value).toBe('data:image/jpeg;base64,QUJD')
  })

  it('permiso de cámara negado: mensaje que dice cómo habilitarlo y sin foto', async () => {
    camera.checkPermissions.mockResolvedValue({ camera: 'denied' })
    const p = useSharePhoto()
    expect(await p.pickFromCamera()).toBe(false)
    expect(p.error.value).toMatch(/ajustes/i)
    expect(p.photo.value).toBeNull()
    expect(camera.getPhoto).not.toHaveBeenCalled()
  })

  it('permiso pedido y concedido en el momento: saca la foto', async () => {
    camera.checkPermissions.mockResolvedValue({ camera: 'prompt' })
    camera.requestPermissions.mockResolvedValue({ camera: 'granted' })
    camera.getPhoto.mockResolvedValue({ base64String: 'QUJD', format: 'jpeg' })
    const p = useSharePhoto()
    expect(await p.pickFromCamera()).toBe(true)
  })

  it('permiso negado que avisa el plugin al sacar la foto: mismo mensaje', async () => {
    camera.getPhoto.mockRejectedValue(new Error('User denied access to photos'))
    const p = useSharePhoto()
    expect(await p.pickFromGallery()).toBe(false)
    expect(p.error.value).toMatch(/ajustes/i)
  })

  it('otro fallo: error con mensaje y la foto anterior intacta', async () => {
    camera.getPhoto.mockResolvedValueOnce({ base64String: 'QUJD', format: 'jpeg' })
    const p = useSharePhoto()
    await p.pickFromGallery()
    camera.getPhoto.mockRejectedValueOnce(new Error('Error loading image'))
    expect(await p.pickFromGallery()).toBe(false)
    expect(p.error.value).toBeTruthy()
    expect(p.photo.value).toBe('data:image/jpeg;base64,QUJD')
  })

  it('un resultado sin imagen es un error y no cambia la foto', async () => {
    camera.getPhoto.mockResolvedValue({ format: 'jpeg' })
    const p = useSharePhoto()
    expect(await p.pickFromGallery()).toBe(false)
    expect(p.error.value).toBeTruthy()
    expect(p.photo.value).toBeNull()
  })

  it('clear() saca la foto y cleanup() la suelta', async () => {
    camera.getPhoto.mockResolvedValue({ base64String: 'QUJD', format: 'jpeg' })
    const p = useSharePhoto()
    await p.pickFromGallery()
    p.clear()
    expect(p.photo.value).toBeNull()
    await p.pickFromGallery()
    p.cleanup()
    expect(p.photo.value).toBeNull()
    expect(p.picking.value).toBe(false)
  })

  it('una foto que llega después de cleanup() se descarta', async () => {
    let resolvePhoto: (v: { base64String: string; format: string }) => void = () => {}
    camera.getPhoto.mockReturnValue(
      new Promise((resolve) => {
        resolvePhoto = resolve
      }),
    )
    const p = useSharePhoto()
    const pending = p.pickFromGallery()
    await vi.waitFor(() => expect(camera.getPhoto).toHaveBeenCalled())
    p.cleanup()
    resolvePhoto({ base64String: 'QUJD', format: 'jpeg' })
    expect(await pending).toBe(false)
    expect(p.photo.value).toBeNull()
  })

  it('mientras elige, un segundo pedido no abre otra cámara', async () => {
    let resolvePhoto: (v: { base64String: string; format: string }) => void = () => {}
    camera.getPhoto.mockReturnValue(
      new Promise((resolve) => {
        resolvePhoto = resolve
      }),
    )
    const p = useSharePhoto()
    const first = p.pickFromGallery()
    await vi.waitFor(() => expect(camera.getPhoto).toHaveBeenCalled())
    expect(await p.pickFromGallery()).toBe(false)
    expect(camera.getPhoto).toHaveBeenCalledTimes(1)
    resolvePhoto({ base64String: 'QUJD', format: 'jpeg' })
    expect(await first).toBe(true)
  })

  it('adopt(): la foto que el teléfono devolvió tras reiniciar la app queda como cualquier otra', () => {
    const p = useSharePhoto()
    p.error.value = 'un error viejo'
    p.adopt({ kind: 'photo', dataUrl: 'data:image/jpeg;base64,QUJD' })
    expect(p.photo.value).toBe('data:image/jpeg;base64,QUJD')
    expect(p.error.value).toBeNull()
    p.cleanup()
    expect(p.photo.value).toBeNull()
  })

  it('adopt(): si el alumno había cancelado, no cambia nada', () => {
    const p = useSharePhoto()
    p.adopt({ kind: 'canceled' })
    expect(p.photo.value).toBeNull()
    expect(p.error.value).toBeNull()
  })

  it('adopt(): si la foto se perdió, queda el aviso para elegirla de nuevo y ninguna foto', () => {
    const p = useSharePhoto()
    p.adopt({ kind: 'lost' })
    expect(p.photo.value).toBeNull()
    expect(p.error.value).toBe('No pudimos traer tu foto. Elegila de nuevo.')
    // Elegir otra foto limpia el aviso.
    p.clear()
    expect(p.error.value).toBeNull()
  })
})

describe('fitWithin', () => {
  it('no agranda una foto chica', () => {
    expect(fitWithin(800, 600, 1920)).toEqual({ width: 800, height: 600 })
  })

  it('achica una foto grande al lado mayor, sin deformar', () => {
    expect(fitWithin(4000, 3000, 1920)).toEqual({ width: 1920, height: 1440 })
    expect(fitWithin(3000, 4000, 1920)).toEqual({ width: 1440, height: 1920 })
  })

  it('rechaza medidas que no sirven', () => {
    expect(() => fitWithin(0, 100, 1920)).toThrow()
    expect(() => fitWithin(Number.NaN, 100, 1920)).toThrow()
  })
})
