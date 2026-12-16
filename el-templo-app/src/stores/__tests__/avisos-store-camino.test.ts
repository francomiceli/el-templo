import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

// Fase 228, plan 20 (T-03, T-11, F9): la cola de avisos con el `kind` `camino_step`. El mock del logger deja
// ver los avisos (`warn`) y los errores. Los casos del resto de la cola viven en `avisos-store.test.ts`.

const logMock = vi.hoisted(() => ({
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
}))

vi.mock('src/utils/logger', () => ({
  createLogger: () => logMock,
}))

vi.mock('src/boot/axios', () => ({
  api: { get: vi.fn(), post: vi.fn() },
}))

import { api } from 'src/boot/axios'
import { useAvisosStore } from '../useAvisosStore'

describe('useAvisosStore: camino_step (fase 228, T-03, T-11, F9)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(api.get).mockReset()
    vi.mocked(api.post).mockReset()
    logMock.warn.mockReset()
    logMock.error.mockReset()
  })

  it('evaluate() pide la cola con pieces = 1 y camino = 2', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { prompt: null } })
    await useAvisosStore().evaluate()
    expect(api.get).toHaveBeenCalledTimes(1)
    expect(api.get).toHaveBeenCalledWith('/communications/me/prompt', {
      params: { pieces: 1, camino: 2 },
    })
  })

  it('con { kind: "camino_step", step: 3 } el prompt queda con ese valor y NO reporta ningún evento', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { prompt: { kind: 'camino_step', step: 3 } } })
    const store = useAvisosStore()
    await expect(store.evaluate()).resolves.toBeUndefined()
    expect(store.prompt).toEqual({ kind: 'camino_step', step: 3 })
    expect(api.post).not.toHaveBeenCalled()
    expect(logMock.warn).not.toHaveBeenCalled()
  })

  it.each([2, 3, 4, 5, 6, 7])('el paso %i es válido', async (step) => {
    vi.mocked(api.get).mockResolvedValue({ data: { prompt: { kind: 'camino_step', step } } })
    const store = useAvisosStore()
    await store.evaluate()
    expect(store.prompt).toEqual({ kind: 'camino_step', step })
  })

  it('un camino_step no prende ninguno de los getters de los diálogos', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { prompt: { kind: 'camino_step', step: 4 } } })
    const store = useAvisosStore()
    await store.evaluate()
    expect(store.isPlanExpiry).toBe(false)
    expect(store.isAviso).toBe(false)
    expect(store.isRating).toBe(false)
    expect(store.isImprovement).toBe(false)
    expect(store.isSharePiece).toBe(false)
    expect(store.sharePiece).toBeNull()
    expect(store.sharePieces).toEqual([])
  })

  it.each([
    ['step 1', { kind: 'camino_step', step: 1 }],
    ['step 0', { kind: 'camino_step', step: 0 }],
    ['step 8', { kind: 'camino_step', step: 8 }],
    ['step decimal', { kind: 'camino_step', step: 2.5 }],
    ['step como texto', { kind: 'camino_step', step: '3' }],
    ['step null', { kind: 'camino_step', step: null }],
    ['step NaN', { kind: 'camino_step', step: Number.NaN }],
    ['sin step', { kind: 'camino_step' }],
  ])('%s: prompt queda en null, avisa en el log y no lanza (F9)', async (_label, received) => {
    vi.mocked(api.get).mockResolvedValue({ data: { prompt: received } })
    const store = useAvisosStore()
    await expect(store.evaluate()).resolves.toBeUndefined()
    expect(store.prompt).toBeNull()
    expect(api.post).not.toHaveBeenCalled()
    expect(logMock.warn).toHaveBeenCalledTimes(1)
    expect(logMock.warn.mock.calls[0]?.[0]).toBe('Invalid camino_step ignored')
  })

  it('un kind desconocido sigue ignorándose como hoy', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { prompt: { kind: 'algo_nuevo', step: 3 } } })
    const store = useAvisosStore()
    await expect(store.evaluate()).resolves.toBeUndefined()
    expect(store.prompt).toBeNull()
    expect(api.post).not.toHaveBeenCalled()
    expect(logMock.warn).toHaveBeenCalledTimes(1)
    expect(logMock.warn.mock.calls[0]?.[0]).toBe('Unknown prompt kind ignored')
  })

  it('una respuesta sin prompt o con prompt null no rompe', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { prompt: null } })
    const store = useAvisosStore()
    await store.evaluate()
    expect(store.prompt).toBeNull()
    expect(logMock.warn).not.toHaveBeenCalled()
  })

  it('si la cola falla (500), no hay prompt, no lanza y no hay evento (F10)', async () => {
    vi.mocked(api.get).mockRejectedValue(new Error('500'))
    const store = useAvisosStore()
    await expect(store.evaluate()).resolves.toBeUndefined()
    expect(store.prompt).toBeNull()
    expect(store.loading).toBe(false)
    expect(api.post).not.toHaveBeenCalled()
  })

  it('un aviso de siempre sigue reportando "shown" con camino = 2 en el pedido', async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: {
        prompt: {
          kind: 'aviso',
          aviso: {
            id: 9,
            code: null,
            title: 't',
            body: 'b',
            buttonText: 'ok',
            destination: {
              type: 'app_section',
              section: null,
              route: '/mi-templo',
              whatsappText: null,
            },
          },
        },
      },
    })
    vi.mocked(api.post).mockResolvedValue({ data: { success: true } })
    const store = useAvisosStore()
    await store.evaluate()
    expect(store.isAviso).toBe(true)
    expect(api.post).toHaveBeenCalledTimes(1)
    expect(api.post).toHaveBeenCalledWith('/communications/me/avisos/9/event', { type: 'shown' })
  })

  it('evaluate() sigue siendo una sola llamada por apertura con camino_step', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { prompt: { kind: 'camino_step', step: 3 } } })
    const store = useAvisosStore()
    await Promise.all([store.evaluate(), store.evaluate()])
    await store.evaluate()
    expect(api.get).toHaveBeenCalledTimes(1)
  })

  it('reset() borra el camino_step y permite evaluar de nuevo', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { prompt: { kind: 'camino_step', step: 3 } } })
    const store = useAvisosStore()
    await store.evaluate()
    store.reset()
    expect(store.prompt).toBeNull()
    await store.evaluate()
    expect(api.get).toHaveBeenCalledTimes(2)
  })
})
