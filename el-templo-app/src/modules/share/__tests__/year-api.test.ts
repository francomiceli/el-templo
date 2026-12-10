import { describe, it, expect, beforeEach, vi } from 'vitest'

// Fase 225, plan 06: el cliente del resumen del año. Fija la ruta pedida, que devuelve la forma
// tal cual la manda el servidor (elegible o no) y que los errores no se atrapan.

vi.mock('src/boot/axios', () => ({
  api: { get: vi.fn() },
}))

import { api } from 'src/boot/axios'
import { fetchYearSummary } from '../year-api'
import { YEAR_ENTRY_REF, yearRef } from '../year-types'
import type { YearSummaryResponse } from '../year-types'

const ELIGIBLE: YearSummaryResponse = {
  eligible: true,
  year: 2026,
  sessions: 36,
  reachedFloor: true,
  entry: 'presentation',
  tenure: { months: 7, weeks: 30 },
  cards: [{ n: 1, ref: 20261, sessions: 36, weeks: 23, recordWeek: 4 }],
}

describe('fetchYearSummary', () => {
  beforeEach(() => {
    vi.mocked(api.get).mockReset()
  })

  it('pide /members/share/year sin parámetros', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: ELIGIBLE })
    await fetchYearSummary()
    expect(api.get).toHaveBeenCalledTimes(1)
    expect(vi.mocked(api.get).mock.calls[0]).toEqual(['/members/share/year'])
  })

  it('devuelve tal cual el resumen de un alumno elegible', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: ELIGIBLE })
    expect(await fetchYearSummary()).toEqual(ELIGIBLE)
  })

  it('devuelve tal cual el caso no elegible', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { eligible: false } })
    expect(await fetchYearSummary()).toEqual({ eligible: false })
  })

  it('no atrapa los errores: decide quien llama', async () => {
    vi.mocked(api.get).mockRejectedValue(new Error('Network Error'))
    await expect(fetchYearSummary()).rejects.toThrow('Network Error')
  })
})

describe('refs del resumen del año', () => {
  it('la entrada es 20260 y las tarjetas 20261 a 20266', () => {
    expect(YEAR_ENTRY_REF).toBe(20260)
    expect([1, 2, 3, 4, 5, 6].map(yearRef)).toEqual([20261, 20262, 20263, 20264, 20265, 20266])
  })
})
