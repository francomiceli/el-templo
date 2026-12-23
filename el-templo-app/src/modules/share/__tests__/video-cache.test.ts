import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearVideoCache,
  normalizeFileUri,
  writeSticker,
  writeStickerForPhotos,
} from '../video-cache'

const env = vi.hoisted(() => ({ native: true }))
const fs = vi.hoisted(() => ({
  writeFile: vi.fn(),
  deleteFile: vi.fn(),
  readFile: vi.fn(),
  clearCache: vi.fn(),
}))

vi.mock('src/utils/logger', () => ({
  createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}))
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => env.native } }))
vi.mock('@capacitor/filesystem', () => ({
  Filesystem: { writeFile: fs.writeFile, deleteFile: fs.deleteFile, readFile: fs.readFile },
  Directory: { Cache: 'CACHE' },
}))
vi.mock('src/utils/blob-io', () => ({ blobToBase64: () => Promise.resolve('UE5H') }))
vi.mock('../video-plugin', () => ({ TemploVideo: { clearCache: fs.clearCache } }))

beforeEach(() => {
  env.native = true
  fs.writeFile
    .mockReset()
    .mockImplementation(({ path }: { path: string }) =>
      Promise.resolve({ uri: `file:///cache/${path}` }),
    )
  fs.deleteFile.mockReset().mockResolvedValue(undefined)
  fs.clearCache.mockReset().mockResolvedValue(undefined)
})

describe('normalizeFileUri', () => {
  it('con file:// pasa la ruta tal cual', () => {
    expect(normalizeFileUri('file:///data/cache/cuadro.jpg')).toBe('file:///data/cache/cuadro.jpg')
  })
  it('con ruta suelta le antepone file://', () => {
    expect(normalizeFileUri('/data/cache/cuadro.jpg')).toBe('file:///data/cache/cuadro.jpg')
  })
})

describe('los dos stickers en la caché (fase 232)', () => {
  const deleted = () => fs.deleteFile.mock.calls.map((call) => (call[0] as { path: string }).path)

  it('el de las fotos se escribe en su propia ruta y devuelve la uri', async () => {
    await expect(writeStickerForPhotos(new Blob(['x']))).resolves.toBe(
      'file:///cache/share/sticker-fotos.png',
    )
    expect(fs.writeFile).toHaveBeenCalledExactlyOnceWith({
      path: 'share/sticker-fotos.png',
      data: 'UE5H',
      directory: 'CACHE',
      recursive: true,
    })
  })

  it('el del video sigue en la suya', async () => {
    await expect(writeSticker(new Blob(['x']))).resolves.toBe('file:///cache/share/sticker.png')
  })

  it('al limpiar se borran los dos y la carpeta del plugin', async () => {
    await clearVideoCache()
    expect(deleted()).toEqual(['share/sticker.png', 'share/sticker-fotos.png'])
    expect(fs.clearCache).toHaveBeenCalledTimes(1)
  })

  it('que falte uno no impide borrar el otro', async () => {
    fs.deleteFile.mockRejectedValueOnce(new Error('no existe'))
    await expect(clearVideoCache()).resolves.toBeUndefined()
    expect(deleted()).toEqual(['share/sticker.png', 'share/sticker-fotos.png'])
    fs.deleteFile.mockReset().mockResolvedValueOnce(undefined).mockRejectedValue(new Error('no'))
    await expect(clearVideoCache()).resolves.toBeUndefined()
    expect(fs.clearCache).toHaveBeenCalledTimes(2)
  })

  it('en web no hace nada', async () => {
    env.native = false
    await clearVideoCache()
    expect(fs.deleteFile).not.toHaveBeenCalled()
    expect(fs.clearCache).not.toHaveBeenCalled()
  })
})
