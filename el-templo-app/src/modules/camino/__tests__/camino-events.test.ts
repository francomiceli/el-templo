import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

const { warn } = vi.hoisted(() => ({ warn: vi.fn() }))

vi.mock('src/utils/logger', () => ({
  createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn, error: vi.fn() }),
}))
vi.mock('src/modules/camino/camino-api', () => ({ postCaminoEvents: vi.fn() }))
vi.mock('src/utils/app-version', () => ({ getAppVersion: vi.fn() }))
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => 'android' } }))

import { postCaminoEvents } from 'src/modules/camino/camino-api'
import { getAppVersion } from 'src/utils/app-version'
import { TimeoutError } from 'src/utils/with-timeout'
import {
  CAMINO_EVENTS_BATCH,
  CAMINO_EVENTS_DELAY_MS,
  CAMINO_EVENTS_FLUSH_AT,
  CAMINO_EVENTS_MAX_QUEUE,
  flushCaminoEvents,
  resetCaminoEvents,
  trackCaminoEvent,
} from '../camino-events'
import type { CaminoEventInput } from 'src/types/camino'

const post = vi.mocked(postCaminoEvents)

function httpError(status: number): Error {
  return Object.assign(new Error(`Request failed with status code ${status}`), {
    response: { status },
  })
}

/** Las pantallas de los lotes que se mandaron, en orden. */
function sentScreens(): number[] {
  return post.mock.calls.flatMap(([events]) => events.map((e) => e.screen ?? -1))
}

function batchSizes(): number[] {
  return post.mock.calls.map(([events]) => events.length)
}

function track(screen: number): void {
  trackCaminoEvent({ event: 'shown', step: 1, screen })
}

function trackMany(from: number, count: number): void {
  for (let i = 0; i < count; i++) track(from + i)
}

/** Deja correr los `await` internos de un envío sin mover los relojes. */
async function settle(): Promise<void> {
  await vi.advanceTimersByTimeAsync(0)
}

beforeEach(() => {
  vi.useFakeTimers()
  resetCaminoEvents()
  post.mockReset()
  post.mockResolvedValue(undefined)
  vi.mocked(getAppVersion).mockReset()
  vi.mocked(getAppVersion).mockResolvedValue('1.10.2')
  warn.mockClear()
})

afterEach(() => {
  resetCaminoEvents()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('trackCaminoEvent', () => {
  it('devuelve undefined (no una promesa) y no llama a la red en el momento', () => {
    const result: unknown = trackCaminoEvent({ event: 'shown', step: 1, screen: 1 })
    expect(result).toBeUndefined()
    expect(post).not.toHaveBeenCalled()
    expect(getAppVersion).not.toHaveBeenCalled()
  })

  it('a los 2000 ms manda un lote con lo acumulado (no antes)', async () => {
    trackMany(1, 3)
    await vi.advanceTimersByTimeAsync(CAMINO_EVENTS_DELAY_MS - 1)
    expect(post).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(post).toHaveBeenCalledTimes(1)
    expect(sentScreens()).toEqual([1, 2, 3])
  })

  it('el temporizador es uno solo: sale a los 2 s del primer evento, no se reinicia con cada uno', async () => {
    track(1)
    await vi.advanceTimersByTimeAsync(1500)
    track(2)
    await vi.advanceTimersByTimeAsync(CAMINO_EVENTS_DELAY_MS - 1500)
    expect(batchSizes()).toEqual([2])
    // Y no queda un temporizador viejo suelto que mande de más.
    await vi.advanceTimersByTimeAsync(CAMINO_EVENTS_DELAY_MS * 2)
    expect(post).toHaveBeenCalledTimes(1)
  })

  it('un temporizador de antes del cierre de sesión no adelanta los eventos de la sesión nueva', async () => {
    track(1)
    await vi.advanceTimersByTimeAsync(500)
    track(2)
    resetCaminoEvents()
    await vi.advanceTimersByTimeAsync(200)
    track(3)
    await vi.advanceTimersByTimeAsync(CAMINO_EVENTS_DELAY_MS - 700)
    expect(post).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(700)
    expect(sentScreens()).toEqual([3])
  })

  it('al llegar a 10 eventos manda sin esperar los 2 s', async () => {
    trackMany(1, CAMINO_EVENTS_FLUSH_AT - 1)
    await settle()
    expect(post).not.toHaveBeenCalled()
    track(CAMINO_EVENTS_FLUSH_AT)
    await settle()
    expect(post).toHaveBeenCalledTimes(1)
    expect(batchSizes()).toEqual([10])
  })

  it('25 eventos seguidos: ningún POST pasa de 20 y salen los 25, en orden', async () => {
    trackMany(1, 25)
    await vi.advanceTimersByTimeAsync(CAMINO_EVENTS_DELAY_MS)
    expect(Math.max(...batchSizes())).toBeLessThanOrEqual(CAMINO_EVENTS_BATCH)
    expect(sentScreens()).toEqual(Array.from({ length: 25 }, (_, i) => i + 1))
    // El primer lote sale a los 10 (sin esperar); el resto, en lotes de hasta 20.
    expect(batchSizes()[0]).toBe(10)
  })

  it('mientras un envío está en vuelo no se abre otro pedido: lo demás espera su turno', async () => {
    let release: () => void = () => undefined
    post.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          release = resolve
        }),
    )
    trackMany(1, 10)
    await settle()
    trackMany(11, 12)
    await settle()
    expect(post).toHaveBeenCalledTimes(1)
    release()
    await vi.advanceTimersByTimeAsync(CAMINO_EVENTS_DELAY_MS)
    expect(sentScreens()).toEqual(Array.from({ length: 22 }, (_, i) => i + 1))
    expect(Math.max(...batchSizes())).toBeLessThanOrEqual(CAMINO_EVENTS_BATCH)
  })

  it('70 eventos con la red colgada: la cola no pasa de 50 y descarta los más viejos', async () => {
    let release: () => void = () => undefined
    post.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          release = resolve
        }),
    )
    trackMany(1, 70)
    await settle()
    // Los primeros 10 ya iban en el pedido colgado; de los 60 restantes quedan solo los 50 más nuevos.
    expect(post).toHaveBeenCalledTimes(1)
    expect(batchSizes()).toEqual([10])
    release()
    await vi.advanceTimersByTimeAsync(CAMINO_EVENTS_DELAY_MS)
    const rest = sentScreens().slice(10)
    expect(rest).toHaveLength(CAMINO_EVENTS_MAX_QUEUE)
    expect(rest[0]).toBe(21)
    expect(rest[rest.length - 1]).toBe(70)
    expect(Math.max(...batchSizes())).toBeLessThanOrEqual(CAMINO_EVENTS_BATCH)
  })

  it('cada evento enviado lleva appVersion (recortada a 20) y platform', async () => {
    vi.mocked(getAppVersion).mockResolvedValue('v'.repeat(40))
    trackCaminoEvent({ event: 'answered', step: 2, screen: 3, choice: 'a', correct: true })
    await vi.advanceTimersByTimeAsync(CAMINO_EVENTS_DELAY_MS)
    const [events] = post.mock.calls[0] ?? [[]]
    expect(events).toHaveLength(1)
    expect(events[0]).toEqual({
      event: 'answered',
      step: 2,
      screen: 3,
      choice: 'a',
      correct: true,
      appVersion: 'v'.repeat(20),
      platform: 'android',
    })
  })

  it('si no se puede leer la versión, el evento sale igual sin appVersion', async () => {
    vi.mocked(getAppVersion).mockRejectedValue(new Error('sin plugin'))
    track(1)
    await vi.advanceTimersByTimeAsync(CAMINO_EVENTS_DELAY_MS)
    expect(post).toHaveBeenCalledTimes(1)
    const [events] = post.mock.calls[0] ?? [[]]
    expect(events[0]?.appVersion).toBeUndefined()
    expect(events[0]?.platform).toBe('android')
  })

  it('un evento enviado nunca lleva claves de identidad', async () => {
    track(1)
    await vi.advanceTimersByTimeAsync(CAMINO_EVENTS_DELAY_MS)
    const [events] = post.mock.calls[0] ?? [[]]
    const allowed: ReadonlyArray<keyof CaminoEventInput> = [
      'event',
      'step',
      'screen',
      'choice',
      'correct',
      'errorCode',
      'appVersion',
      'platform',
    ]
    for (const key of Object.keys(events[0] ?? {})) {
      expect(allowed).toContain(key)
    }
  })

  it('no toca localStorage (ni siquiera si está roto)', async () => {
    const boom = vi.fn(() => {
      throw new Error('QuotaExceededError')
    })
    vi.stubGlobal('localStorage', { getItem: boom, setItem: boom, removeItem: boom })
    trackMany(1, 12)
    await vi.advanceTimersByTimeAsync(CAMINO_EVENTS_DELAY_MS)
    expect(boom).not.toHaveBeenCalled()
    expect(sentScreens()).toHaveLength(12)
  })
})

describe('envío que falla', () => {
  const FAILURES: ReadonlyArray<{ causa: string; make: () => Error }> = [
    { causa: 'red caída', make: () => new Error('Network Error') },
    { causa: '500', make: () => httpError(500) },
    { causa: '400', make: () => httpError(400) },
    { causa: '429', make: () => httpError(429) },
    { causa: 'tope 5 s', make: () => new TimeoutError(5000) },
  ]

  it.each(FAILURES)(
    'F7: envío falla por $causa → el lote se descarta, log.warn, el siguiente evento funciona igual',
    async ({ make }) => {
      post.mockRejectedValueOnce(make())
      trackMany(1, 3)
      await vi.advanceTimersByTimeAsync(CAMINO_EVENTS_DELAY_MS)
      expect(post).toHaveBeenCalledTimes(1)
      expect(warn).toHaveBeenCalledTimes(1)

      track(99)
      await vi.advanceTimersByTimeAsync(CAMINO_EVENTS_DELAY_MS)
      expect(post).toHaveBeenCalledTimes(2)
      // Sin reintentos: el segundo pedido lleva solo el evento nuevo.
      expect(sentScreens()).toEqual([1, 2, 3, 99])
      expect(batchSizes()).toEqual([3, 1])
    },
  )

  it('F7: el log.warn no lleva el cuerpo de los eventos', async () => {
    post.mockRejectedValueOnce(httpError(500))
    trackCaminoEvent({ event: 'answered', step: 1, screen: 2, choice: 'respuesta-secreta' })
    await vi.advanceTimersByTimeAsync(CAMINO_EVENTS_DELAY_MS)
    expect(warn).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(warn.mock.calls)).not.toContain('respuesta-secreta')
  })

  it('F7: si un lote falla, los eventos que esperaban atrás se mandan igual', async () => {
    post.mockRejectedValueOnce(new Error('Network Error'))
    trackMany(1, 25)
    await vi.advanceTimersByTimeAsync(CAMINO_EVENTS_DELAY_MS)
    // El primer lote (10) se pierde; los otros 15 salen.
    expect(sentScreens().slice(10)).toEqual(Array.from({ length: 15 }, (_, i) => i + 11))
  })
})

describe('flushCaminoEvents y resetCaminoEvents', () => {
  it('flushCaminoEvents manda ya lo pendiente y cancela el temporizador', async () => {
    trackMany(1, 3)
    await flushCaminoEvents()
    expect(sentScreens()).toEqual([1, 2, 3])
    await vi.advanceTimersByTimeAsync(CAMINO_EVENTS_DELAY_MS * 2)
    expect(post).toHaveBeenCalledTimes(1)
  })

  it('flushCaminoEvents con la cola vacía no hace pedidos', async () => {
    await flushCaminoEvents()
    expect(post).not.toHaveBeenCalled()
  })

  it('flushCaminoEvents nunca rechaza, aunque el envío falle', async () => {
    post.mockRejectedValue(new Error('Network Error'))
    trackMany(1, 3)
    await expect(flushCaminoEvents()).resolves.toBeUndefined()
    expect(warn).toHaveBeenCalledTimes(1)
  })

  it('resetCaminoEvents vacía la cola y cancela el temporizador', async () => {
    trackMany(1, 3)
    resetCaminoEvents()
    await vi.advanceTimersByTimeAsync(CAMINO_EVENTS_DELAY_MS * 3)
    expect(post).not.toHaveBeenCalled()
    // Y el módulo queda usable: un evento nuevo sale solo.
    track(7)
    await vi.advanceTimersByTimeAsync(CAMINO_EVENTS_DELAY_MS)
    expect(sentScreens()).toEqual([7])
  })

  it('resetCaminoEvents en pleno envío: lo que esperaba atrás no se manda con la sesión nueva', async () => {
    let release: () => void = () => undefined
    post.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          release = resolve
        }),
    )
    trackMany(1, 10)
    await settle()
    trackMany(11, 5)
    resetCaminoEvents()
    release()
    await vi.advanceTimersByTimeAsync(CAMINO_EVENTS_DELAY_MS * 2)
    expect(sentScreens()).toEqual(Array.from({ length: 10 }, (_, i) => i + 1))
  })
})
