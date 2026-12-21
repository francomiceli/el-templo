import { describe, expect, it, vi } from 'vitest'
import { normalizeFileUri } from '../video-cache'

vi.mock('src/utils/logger', () => ({
  createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}))

describe('normalizeFileUri', () => {
  it('con file:// pasa la ruta tal cual', () => {
    expect(normalizeFileUri('file:///data/cache/cuadro.jpg')).toBe('file:///data/cache/cuadro.jpg')
  })
  it('con ruta suelta le antepone file://', () => {
    expect(normalizeFileUri('/data/cache/cuadro.jpg')).toBe('file:///data/cache/cuadro.jpg')
  })
})
