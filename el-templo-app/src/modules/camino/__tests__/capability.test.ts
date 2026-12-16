import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

const { warn } = vi.hoisted(() => ({ warn: vi.fn() }))

vi.mock('src/utils/logger', () => ({
  createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn, error: vi.fn() }),
}))
vi.mock('src/utils/app-version', () => ({ getAppVersion: vi.fn() }))
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: vi.fn(() => 'android') } }))

import { Capacitor } from '@capacitor/core'
import { getAppVersion } from 'src/utils/app-version'
import {
  CAMINO_CAPABILITY,
  CAMINO_CAPABILITY_INFO_TIMEOUT_MS,
  applyCaminoCapability,
  isCaminoCapabilityTarget,
  readCapabilityInfo,
  readCapabilityInfoWithin,
  type CapabilityInfo,
} from '../capability'

const INFO: CapabilityInfo = { appVersion: '1.10.2', platform: 'android' }

beforeEach(() => {
  warn.mockReset()
  vi.mocked(getAppVersion).mockReset()
  vi.mocked(Capacitor.getPlatform).mockReset()
  vi.mocked(Capacitor.getPlatform).mockReturnValue('android')
})

afterEach(() => {
  vi.useRealTimers()
})

describe('applyCaminoCapability: las tres llamadas de entrada', () => {
  it('GET /auth/me → params camino, appVersion y platform', () => {
    const out = applyCaminoCapability({ method: 'get', url: '/auth/me' }, INFO)
    expect(out.params).toEqual({ camino: '2', appVersion: '1.10.2', platform: 'android' })
  })

  it('GET /auth/me conserva los params previos', () => {
    const out = applyCaminoCapability(
      { method: 'get', url: '/auth/me', params: { level: 'kairos' } },
      INFO,
    )
    expect(out.params).toEqual({
      level: 'kairos',
      camino: '2',
      appVersion: '1.10.2',
      platform: 'android',
    })
  })

  it('POST /auth/login → el cuerpo suma camino y conserva email y password', () => {
    const out = applyCaminoCapability(
      { method: 'post', url: '/auth/login', data: { email: 'a@b.c', password: 'x' } },
      INFO,
    )
    expect(out.data).toEqual({ email: 'a@b.c', password: 'x', camino: '2' })
  })

  it('POST /campaigns/exchange → el cuerpo suma camino y conserva el token', () => {
    const out = applyCaminoCapability(
      { method: 'post', url: '/campaigns/exchange', data: { token: 't' } },
      INFO,
    )
    expect(out.data).toEqual({ token: 't', camino: '2' })
  })

  it('es pura: no muta la config recibida ni sus params o cuerpo', () => {
    const params = { a: 1 }
    const data = { token: 't' }
    const getConfig = { method: 'get', url: '/auth/me', params }
    const postConfig = { method: 'post', url: '/campaigns/exchange', data }
    applyCaminoCapability(getConfig, INFO)
    applyCaminoCapability(postConfig, INFO)
    expect(getConfig.params).toBe(params)
    expect(params).toEqual({ a: 1 })
    expect(postConfig.data).toBe(data)
    expect(data).toEqual({ token: 't' })
  })

  it('la capacidad vale la cadena "2"', () => {
    expect(CAMINO_CAPABILITY).toBe('2')
  })
})

describe('applyCaminoCapability: no toca ningún otro pedido (T-228-16-03)', () => {
  it.each([
    ['GET /auth/me/address', { method: 'get', url: '/auth/me/address' }],
    ['GET /auth/me?x=1', { method: 'get', url: '/auth/me?x=1' }],
    ['GET /auth/me/ (barra final)', { method: 'get', url: '/auth/me/' }],
    ['POST /auth/me (método de otra llamada)', { method: 'post', url: '/auth/me', data: {} }],
    ['GET /auth/login', { method: 'get', url: '/auth/login' }],
    ['POST /auth/register', { method: 'post', url: '/auth/register', data: { email: 'a' } }],
    ['POST /auth/refresh', { method: 'post', url: '/auth/refresh', data: { refreshToken: 'r' } }],
    ['GET /members/camino/state', { method: 'get', url: '/members/camino/state' }],
    ['sin url', { method: 'get' }],
    ['sin método', { url: '/auth/me' }],
  ])('%s → igual', (_name, config) => {
    const out = applyCaminoCapability(config, INFO)
    expect(out).toBe(config)
    expect(isCaminoCapabilityTarget(config)).toBe(false)
  })

  it('POST con cuerpo FormData o string → igual', () => {
    const form = new FormData()
    const withForm = { method: 'post', url: '/auth/login', data: form }
    const withString = { method: 'post', url: '/auth/login', data: '{"email":"a"}' }
    expect(applyCaminoCapability(withForm, INFO)).toBe(withForm)
    expect(applyCaminoCapability(withString, INFO)).toBe(withString)
  })

  it('POST sin cuerpo (undefined) → igual', () => {
    const config = { method: 'post', url: '/auth/login' }
    expect(applyCaminoCapability(config, INFO)).toBe(config)
  })

  it('el método se compara sin importar mayúsculas', () => {
    expect(isCaminoCapabilityTarget({ method: 'GET', url: '/auth/me' })).toBe(true)
    expect(isCaminoCapabilityTarget({ method: 'POST', url: '/campaigns/exchange' })).toBe(true)
    expect(isCaminoCapabilityTarget({ method: 'get', url: '/auth/login' })).toBe(false)
  })
})

describe('applyCaminoCapability: versión y plataforma', () => {
  it('una versión de 32 caracteres se recorta a 20', () => {
    const long = 'a'.repeat(32)
    const out = applyCaminoCapability(
      { method: 'get', url: '/auth/me' },
      { appVersion: long, platform: 'web' },
    )
    expect(out.params).toEqual({ camino: '2', appVersion: 'a'.repeat(20), platform: 'web' })
  })

  it('A17: con info null (la versión no llegó) manda solo camino=2', () => {
    const out = applyCaminoCapability({ method: 'get', url: '/auth/me' }, null)
    expect(out.params).toEqual({ camino: '2' })
    expect(out.params).not.toHaveProperty('appVersion')
    expect(out.params).not.toHaveProperty('platform')
  })

  it('con info null, el login igual lleva camino=2', () => {
    const out = applyCaminoCapability(
      { method: 'post', url: '/auth/login', data: { email: 'a', password: 'b' } },
      null,
    )
    expect(out.data).toEqual({ email: 'a', password: 'b', camino: '2' })
  })
})

describe('readCapabilityInfo', () => {
  it('lee la versión (recortada a 20) y la plataforma de Capacitor', async () => {
    vi.mocked(getAppVersion).mockResolvedValue('x'.repeat(30))
    vi.mocked(Capacitor.getPlatform).mockReturnValue('ios')
    expect(await readCapabilityInfo()).toEqual({ appVersion: 'x'.repeat(20), platform: 'ios' })
  })

  it('una plataforma que no se conoce es web', async () => {
    vi.mocked(getAppVersion).mockResolvedValue('web')
    vi.mocked(Capacitor.getPlatform).mockReturnValue('electron')
    expect((await readCapabilityInfo()).platform).toBe('web')
  })
})

describe('readCapabilityInfoWithin (A17, R-01)', () => {
  it('el tope es de 1,5 s', () => {
    expect(CAMINO_CAPABILITY_INFO_TIMEOUT_MS).toBe(1500)
  })

  it('read que resuelve → su valor', async () => {
    await expect(readCapabilityInfoWithin(async () => INFO)).resolves.toEqual(INFO)
  })

  it('A17: versión que nunca llega → null a los 1500 ms, sin colgar la entrada', async () => {
    vi.useFakeTimers()
    const never = (): Promise<CapabilityInfo> => new Promise(() => {})
    let settled: CapabilityInfo | null | 'pendiente' = 'pendiente'
    void readCapabilityInfoWithin(never).then((value) => {
      settled = value
    })
    await vi.advanceTimersByTimeAsync(CAMINO_CAPABILITY_INFO_TIMEOUT_MS - 1)
    expect(settled).toBe('pendiente')
    await vi.advanceTimersByTimeAsync(1)
    expect(settled).toBeNull()
  })

  it('A17: con la versión que nunca llega, el pedido sale solo con camino=2', async () => {
    vi.useFakeTimers()
    const pending = readCapabilityInfoWithin(() => new Promise<CapabilityInfo>(() => {}))
    await vi.advanceTimersByTimeAsync(CAMINO_CAPABILITY_INFO_TIMEOUT_MS)
    const info = await pending
    const out = applyCaminoCapability({ method: 'get', url: '/auth/me' }, info)
    expect(out.params).toEqual({ camino: '2' })
  })

  it('el tope se puede pasar de afuera', async () => {
    vi.useFakeTimers()
    let settled: CapabilityInfo | null | 'pendiente' = 'pendiente'
    void readCapabilityInfoWithin(
      () => new Promise<CapabilityInfo>(() => {}),
      200,
    ).then((value) => {
      settled = value
    })
    await vi.advanceTimersByTimeAsync(200)
    expect(settled).toBeNull()
  })

  it('read que rechaza → null (nunca lanza) y lo anota', async () => {
    await expect(
      readCapabilityInfoWithin(async () => {
        throw new Error('sin plugin')
      }),
    ).resolves.toBeNull()
    expect(warn).toHaveBeenCalledTimes(1)
  })

  it('read que lanza de forma síncrona → null (nunca lanza)', async () => {
    await expect(
      readCapabilityInfoWithin(() => {
        throw new Error('sync')
      }),
    ).resolves.toBeNull()
  })
})
