import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

const { warn } = vi.hoisted(() => ({ warn: vi.fn() }))
vi.mock('src/utils/logger', () => ({
  createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn, error: vi.fn() }),
}))

vi.mock('src/modules/share/year-api', () => ({ fetchYearSummary: vi.fn() }))

import { fetchYearSummary } from 'src/modules/share/year-api'
import type { YearSummaryResponse } from 'src/modules/share/year-types'
import { useYearEntryStore } from '../useYearEntryStore'

// Entrada «Tu 2026» de Mi Templo: el store que le da a la página `loaded`, `lastLoadOk` y el modelo.

const SUMMARY: YearSummaryResponse = {
  eligible: true,
  year: 2026,
  sessions: 125,
  reachedFloor: true,
  entry: 'presentation',
  tenure: null,
  cards: [{ n: 1, ref: 20261, sessions: 125, weeks: 45, recordWeek: 5, shared: false }],
}

const SHARED: YearSummaryResponse = {
  ...SUMMARY,
  cards: [{ n: 1, ref: 20261, sessions: 125, weeks: 45, recordWeek: 5, shared: true }],
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('useYearEntryStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(fetchYearSummary).mockReset()
    warn.mockClear()
  })

  it('arranca sin dato: ni cargado ni con entrada', () => {
    const store = useYearEntryStore()
    expect(store.loaded).toBe(false)
    expect(store.lastLoadOk).toBeNull()
    expect(store.model).toBeNull()
    expect(store.hasEntry).toBe(false)
  })

  it('una carga buena deja el modelo listo y marca la respuesta como buena', async () => {
    vi.mocked(fetchYearSummary).mockResolvedValue(SUMMARY)
    const store = useYearEntryStore()
    await store.load()
    expect(store.loaded).toBe(true)
    expect(store.lastLoadOk).toBe(true)
    expect(store.hasEntry).toBe(true)
    expect(store.model).toMatchObject({ kind: 'presentation', aura: '✦ +2' })
  })

  it('quien no es elegible: cargado, respuesta buena y sin entrada', async () => {
    vi.mocked(fetchYearSummary).mockResolvedValue({ eligible: false })
    const store = useYearEntryStore()
    await store.load()
    expect(store.loaded).toBe(true)
    expect(store.lastLoadOk).toBe(true)
    expect(store.hasEntry).toBe(false)
  })

  it('una falla en la primera carga no rompe nada: cargado, sin entrada y con aviso en el log', async () => {
    vi.mocked(fetchYearSummary).mockRejectedValue(new Error('sin red'))
    const store = useYearEntryStore()
    await expect(store.load()).resolves.toBeUndefined()
    expect(store.loaded).toBe(true)
    expect(store.lastLoadOk).toBe(false)
    expect(store.hasEntry).toBe(false)
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0]?.[1]).toEqual({ error: 'sin red' })
  })

  it('un refresco fallido conserva lo que ya estaba a la vista', async () => {
    const store = useYearEntryStore()
    vi.mocked(fetchYearSummary).mockResolvedValueOnce(SUMMARY)
    await store.load()
    vi.mocked(fetchYearSummary).mockRejectedValueOnce('caída')
    await store.load()
    expect(store.lastLoadOk).toBe(false)
    expect(store.hasEntry).toBe(true)
    expect(warn.mock.calls[0]?.[1]).toEqual({ error: 'caída' })
  })

  it('al volver a cargar refleja lo recién compartido (dorada y ficha nueva)', async () => {
    const store = useYearEntryStore()
    vi.mocked(fetchYearSummary).mockResolvedValueOnce(SUMMARY)
    await store.load()
    vi.mocked(fetchYearSummary).mockResolvedValueOnce(SHARED)
    await store.load()
    expect(store.model).toMatchObject({ aura: '✦ 2 de 2' })
    expect(store.model?.minis[0]?.shared).toBe(true)
  })

  it('dos cargas seguidas comparten un solo pedido', async () => {
    const pending = deferred<YearSummaryResponse>()
    vi.mocked(fetchYearSummary).mockReturnValue(pending.promise)
    const store = useYearEntryStore()
    const first = store.load()
    const second = store.load()
    expect(fetchYearSummary).toHaveBeenCalledTimes(1)
    pending.resolve(SUMMARY)
    await Promise.all([first, second])
    expect(store.hasEntry).toBe(true)
    // Terminado el pedido, la siguiente carga sí vuelve a pedir.
    await store.load()
    expect(fetchYearSummary).toHaveBeenCalledTimes(2)
  })

  it('reset borra todo y descarta la respuesta que llega tarde (logout a mitad de pedido)', async () => {
    const pending = deferred<YearSummaryResponse>()
    vi.mocked(fetchYearSummary).mockReturnValue(pending.promise)
    const store = useYearEntryStore()
    const inFlight = store.load()
    store.reset()
    pending.resolve(SUMMARY)
    await inFlight
    expect(store.loaded).toBe(false)
    expect(store.lastLoadOk).toBeNull()
    expect(store.summary).toBeNull()
    expect(store.hasEntry).toBe(false)
  })

  it('una falla que llega después del reset tampoco deja marca ni aviso', async () => {
    const pending = deferred<YearSummaryResponse>()
    vi.mocked(fetchYearSummary).mockReturnValue(pending.promise)
    const store = useYearEntryStore()
    const inFlight = store.load()
    store.reset()
    pending.reject(new Error('tarde'))
    await inFlight
    expect(store.loaded).toBe(false)
    expect(store.lastLoadOk).toBeNull()
    expect(warn).not.toHaveBeenCalled()
  })

  it('después de un reset, el pedido viejo no le quita el lugar al nuevo', async () => {
    const old = deferred<YearSummaryResponse>()
    const fresh = deferred<YearSummaryResponse>()
    vi.mocked(fetchYearSummary).mockReturnValueOnce(old.promise).mockReturnValueOnce(fresh.promise)
    const store = useYearEntryStore()
    const first = store.load()
    store.reset()
    const second = store.load()
    old.resolve(SUMMARY)
    await first
    // El viejo terminó, pero el nuevo sigue en vuelo: otra llamada no dispara un tercer pedido.
    void store.load()
    expect(fetchYearSummary).toHaveBeenCalledTimes(2)
    fresh.resolve(SHARED)
    await second
    expect(store.model?.minis[0]?.shared).toBe(true)
  })

  it('cleanup hace lo mismo que reset', async () => {
    vi.mocked(fetchYearSummary).mockResolvedValue(SUMMARY)
    const store = useYearEntryStore()
    await store.load()
    store.cleanup()
    expect(store.loaded).toBe(false)
    expect(store.lastLoadOk).toBeNull()
    expect(store.hasEntry).toBe(false)
  })
})
