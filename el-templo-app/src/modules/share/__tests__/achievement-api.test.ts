import { describe, it, expect, beforeEach, vi } from 'vitest'

// Fase 226, plan 10: el cliente de las hazañas. Fija la ruta pedida, que devuelve la forma tal
// cual la manda el servidor (elegible o no) y que los errores no se atrapan.

vi.mock('src/boot/axios', () => ({
  api: { get: vi.fn() },
}))

import { api } from 'src/boot/axios'
import { fetchAchievements } from '../achievement-api'
import type { AchievementsData } from '../achievement-types'

const ELIGIBLE: AchievementsData = {
  eligible: true,
  canShare: true,
  podiumsEnabled: true,
  auraPerShare: 2,
  today: '2026-12-10',
  medals: {
    tenure: {
      step: 6,
      nextStep: 12,
      missing: 6,
      shareRef: 1000006,
      shared: false,
      isNew: false,
      months: 6,
    },
    sessions: {
      step: null,
      nextStep: 25,
      missing: 18,
      shareRef: null,
      shared: false,
      isNew: false,
      count: 7,
    },
    specials: {
      step: null,
      nextStep: 1,
      missing: 1,
      shareRef: null,
      shared: false,
      isNew: false,
      count: 0,
    },
    podium: { count: 0, recent: [] },
  },
}

describe('fetchAchievements', () => {
  beforeEach(() => {
    vi.mocked(api.get).mockReset()
  })

  it('pide /members/share/achievements sin parámetros', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: ELIGIBLE })
    await fetchAchievements()
    expect(api.get).toHaveBeenCalledTimes(1)
    expect(vi.mocked(api.get).mock.calls[0]).toEqual(['/members/share/achievements'])
  })

  it('devuelve tal cual las hazañas de un alumno elegible', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: ELIGIBLE })
    expect(await fetchAchievements()).toEqual(ELIGIBLE)
  })

  it('devuelve tal cual el caso no elegible', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { eligible: false } })
    expect(await fetchAchievements()).toEqual({ eligible: false })
  })

  it('no atrapa los errores: decide quien llama', async () => {
    vi.mocked(api.get).mockRejectedValue(new Error('Network Error'))
    await expect(fetchAchievements()).rejects.toThrow('Network Error')
  })
})
