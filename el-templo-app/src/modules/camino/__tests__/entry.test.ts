import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

vi.mock('src/utils/logger', () => ({
  createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}))

import {
  CAMINO_ENTRY_FROM,
  CAMINO_SPLASH_TARGETS,
  caminoNavigationFallback,
  isCaminoEntryNavigation,
  readCaminoAuthInfo,
  resolveCaminoEntryMode,
  resolveCaminoGuardFields,
  shouldOfferCaminoSplash,
} from '../entry'
import {
  hasLocalSplashMark,
  hasSplashMark,
  splashMarkKey,
  writeLocalSplashMark,
  writeSplashMark,
  type SplashMarkStorage,
} from '../splash-mark'

const NUEVO = { mode: 'nuevo', splashPending: true, on: true } as const
const VIEJO = { mode: 'viejo', splashPending: false, on: false } as const

describe('readCaminoAuthInfo', () => {
  it('acepta la forma exacta del servidor', () => {
    expect(readCaminoAuthInfo(NUEVO)).toEqual(NUEVO)
    expect(readCaminoAuthInfo(VIEJO)).toEqual(VIEJO)
  })

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['un string', '2'],
    ['un número', 2],
    ['una lista', [NUEVO]],
    ['objeto vacío', {}],
    ['mode desconocido', { mode: 'x', splashPending: true, on: true }],
    ['mode en mayúsculas', { mode: 'NUEVO', splashPending: true, on: true }],
    ['sin splashPending', { mode: 'nuevo', on: true }],
    ['sin on', { mode: 'nuevo', splashPending: true }],
    ['splashPending como string', { mode: 'nuevo', splashPending: 'true', on: true }],
    ['on como número', { mode: 'nuevo', splashPending: true, on: 1 }],
  ])('forma rara (%s) → undefined', (_name, value) => {
    expect(readCaminoAuthInfo(value)).toBeUndefined()
  })

  it('descarta las claves de más', () => {
    expect(readCaminoAuthInfo({ ...NUEVO, extra: 1 })).toEqual(NUEVO)
  })
})

describe('resolveCaminoEntryMode (REQ-01, REQ-06)', () => {
  it('F1: null → desconocido', () => {
    expect(resolveCaminoEntryMode(null)).toBe('desconocido')
  })
  it('F1: undefined → desconocido', () => {
    expect(resolveCaminoEntryMode(undefined)).toBe('desconocido')
  })
  it('REQ-06: perfil sin camino (API vieja) → desconocido', () => {
    expect(resolveCaminoEntryMode({})).toBe('desconocido')
  })
  it.each([
    ['{ mode: "x" }', { mode: 'x' }],
    ['{}', {}],
    ['"2"', '2'],
    ['null', null],
    ['mode válido pero sin los booleanos', { mode: 'nuevo' }],
  ])('F1: camino con forma inválida (%s) → desconocido', (_name, camino) => {
    expect(resolveCaminoEntryMode({ camino })).toBe('desconocido')
  })
  it('mode nuevo → nuevo', () => {
    expect(resolveCaminoEntryMode({ camino: NUEVO })).toBe('nuevo')
  })
  it('mode viejo → viejo', () => {
    expect(resolveCaminoEntryMode({ camino: VIEJO })).toBe('viejo')
  })
})

describe('shouldOfferCaminoSplash', () => {
  const ALL_TRUE = {
    mode: 'nuevo',
    splashPending: true,
    on: true,
    localShown: false,
    profileFresh: true,
    targetName: 'home',
  } as const

  it('true con todo en regla, hacia home y hacia mi-templo', () => {
    expect(shouldOfferCaminoSplash(ALL_TRUE)).toBe(true)
    expect(shouldOfferCaminoSplash({ ...ALL_TRUE, targetName: 'mi-templo' })).toBe(true)
  })

  it.each([
    ['mode viejo', { mode: 'viejo' }],
    ['mode desconocido', { mode: 'desconocido' }],
    ['splashPending falso', { splashPending: false }],
    ['módulo apagado (on falso)', { on: false }],
    ['marca local presente', { localShown: true }],
    ['perfil no fresco', { profileFresh: false }],
  ] as const)('una condición en falso (%s) → false', (_name, patch) => {
    expect(shouldOfferCaminoSplash({ ...ALL_TRUE, ...patch })).toBe(false)
  })

  it.each(['reservas', 'volver', 'guia', 'camino-splash', 'onboarding'])(
    'F10: el destino %s nunca se desvía al splash',
    (targetName) => {
      expect(shouldOfferCaminoSplash({ ...ALL_TRUE, targetName })).toBe(false)
    },
  )

  it('F10: sin destino (null) → false', () => {
    expect(shouldOfferCaminoSplash({ ...ALL_TRUE, targetName: null })).toBe(false)
  })

  it('los destinos del splash son solo home y mi-templo', () => {
    expect([...CAMINO_SPLASH_TARGETS].sort()).toEqual(['home', 'mi-templo'])
  })
})

describe('isCaminoEntryNavigation', () => {
  it.each([undefined, 'login', 'register', 'activar-invitacion', 'onboarding'])(
    'F2: %s es una entrada',
    (from) => {
      expect(isCaminoEntryNavigation(from)).toBe(true)
    },
  )
  it.each(['reservas', 'mi-templo', 'training', 'home', 'magic-link'])(
    'F2: desde %s no es una entrada (el splash no salta en medio de la sesión)',
    (from) => {
      expect(isCaminoEntryNavigation(from)).toBe(false)
    },
  )
  it('las entradas son exactamente las cuatro del plan', () => {
    expect([...CAMINO_ENTRY_FROM].sort()).toEqual([
      'activar-invitacion',
      'login',
      'onboarding',
      'register',
    ])
  })
})

describe('resolveCaminoGuardFields', () => {
  const base = {
    profile: { camino: NUEVO },
    profileStale: false,
    toName: 'home',
    fromName: 'login',
    localShown: false,
    splashRouteExists: true,
  }

  it('alumno nuevo, perfil fresco, entrando por login a home → nuevo y splash', () => {
    expect(resolveCaminoGuardFields(base)).toEqual({ caminoMode: 'nuevo', caminoSplash: true })
  })

  it('arranque en frío (sin ruta anterior) hacia mi-templo → splash', () => {
    expect(resolveCaminoGuardFields({ ...base, fromName: undefined, toName: 'mi-templo' })).toEqual(
      { caminoMode: 'nuevo', caminoSplash: true },
    )
  })

  it('F1: perfil null → desconocido y sin splash', () => {
    expect(resolveCaminoGuardFields({ ...base, profile: null })).toEqual({
      caminoMode: 'desconocido',
      caminoSplash: false,
    })
  })

  it('F1: perfil null y stale → desconocido y sin splash', () => {
    expect(resolveCaminoGuardFields({ ...base, profile: null, profileStale: true })).toEqual({
      caminoMode: 'desconocido',
      caminoSplash: false,
    })
  })

  it('F1: perfil sin camino → desconocido y sin splash', () => {
    expect(resolveCaminoGuardFields({ ...base, profile: {} })).toEqual({
      caminoMode: 'desconocido',
      caminoSplash: false,
    })
  })

  it('F1: camino con forma rara → desconocido y sin splash', () => {
    expect(resolveCaminoGuardFields({ ...base, profile: { camino: { mode: 'x' } } })).toEqual({
      caminoMode: 'desconocido',
      caminoSplash: false,
    })
  })

  it('A15 / F2: perfil stale gana aunque traiga camino nuevo → desconocido y sin splash', () => {
    expect(resolveCaminoGuardFields({ ...base, profileStale: true })).toEqual({
      caminoMode: 'desconocido',
      caminoSplash: false,
    })
  })

  it('A15: perfil stale con camino viejo tampoco decide (desconocido, no viejo)', () => {
    expect(
      resolveCaminoGuardFields({ ...base, profile: { camino: VIEJO }, profileStale: true })
        .caminoMode,
    ).toBe('desconocido')
  })

  it('F10: la ruta camino-splash no existe → Mi Templo, sin splash, aun con todo en verdadero', () => {
    expect(resolveCaminoGuardFields({ ...base, splashRouteExists: false })).toEqual({
      caminoMode: 'nuevo',
      caminoSplash: false,
    })
  })

  it('splash una sola vez: con la marca local → sin splash', () => {
    expect(resolveCaminoGuardFields({ ...base, localShown: true })).toEqual({
      caminoMode: 'nuevo',
      caminoSplash: false,
    })
  })

  it('F2: el perfil llega tarde, ya adentro de la app (desde reservas) → sin splash', () => {
    expect(resolveCaminoGuardFields({ ...base, fromName: 'reservas' }).caminoSplash).toBe(false)
  })

  it('F10: un deep link (destino reservas) con splash pendiente → sin splash', () => {
    expect(
      resolveCaminoGuardFields({ ...base, fromName: undefined, toName: 'reservas' }).caminoSplash,
    ).toBe(false)
  })

  it('apagado (modo viejo, on falso) → viejo y sin splash', () => {
    expect(resolveCaminoGuardFields({ ...base, profile: { camino: VIEJO } })).toEqual({
      caminoMode: 'viejo',
      caminoSplash: false,
    })
  })

  it('REQ-08: ya entró por el camino nuevo y el módulo se apagó (nuevo, on falso) → nuevo sin splash', () => {
    expect(
      resolveCaminoGuardFields({
        ...base,
        profile: { camino: { mode: 'nuevo', splashPending: true, on: false } },
      }),
    ).toEqual({ caminoMode: 'nuevo', caminoSplash: false })
  })

  it('sin destino con nombre (toName undefined) → sin splash', () => {
    expect(resolveCaminoGuardFields({ ...base, toName: undefined }).caminoSplash).toBe(false)
  })
})

describe('caminoNavigationFallback (F10)', () => {
  it('camino-splash y camino-ping-pong caen a /mi-templo', () => {
    expect(caminoNavigationFallback('camino-splash')).toBe('/mi-templo')
    expect(caminoNavigationFallback('camino-ping-pong')).toBe('/mi-templo')
  })
  it.each(['mi-templo', 'home', 'reservas', 'camino-dev', '', null, undefined])(
    'cualquier otro nombre (%s) → null',
    (name) => {
      expect(caminoNavigationFallback(name)).toBeNull()
    },
  )
})

describe('entry.ts es puro', () => {
  const source = readFileSync(fileURLToPath(new URL('../entry.ts', import.meta.url)), 'utf8')
  it('no importa vue, pinia ni vue-router', () => {
    expect(source).not.toMatch(/from 'vue'|from 'pinia'|from 'vue-router'/)
  })
})

// ---------------------------------------------------------------------------
// splash-mark.ts
// ---------------------------------------------------------------------------

function memoryStorage(): SplashMarkStorage & { map: Map<string, string> } {
  const map = new Map<string, string>()
  return {
    map,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value)
    },
  }
}

describe('splash-mark', () => {
  it('la clave es camino.splashShown.<userId>', () => {
    expect(splashMarkKey(7)).toBe('camino.splashShown.7')
  })

  it('escribe el ISO del momento y después la marca existe', () => {
    const storage = memoryStorage()
    expect(hasSplashMark(storage, 7)).toBe(false)
    const now = new Date()
    writeSplashMark(storage, 7, now)
    expect(storage.map.get('camino.splashShown.7')).toBe(now.toISOString())
    expect(hasSplashMark(storage, 7)).toBe(true)
  })

  it('la marca es por usuario: otro alumno en el mismo teléfono no la hereda', () => {
    const storage = memoryStorage()
    writeSplashMark(storage, 7)
    expect(hasSplashMark(storage, 8)).toBe(false)
  })
})

describe('splash-mark en runtime: nunca lanza', () => {
  function withStorage<T>(storage: unknown, action: () => T): T {
    const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
    Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true })
    try {
      return action()
    } finally {
      if (previous) Object.defineProperty(globalThis, 'localStorage', previous)
      else delete (globalThis as { localStorage?: unknown }).localStorage
    }
  }

  const throwing = {
    getItem: () => {
      throw new Error('bloqueado')
    },
    setItem: () => {
      throw new Error('bloqueado')
    },
  }

  it('storage que lanza en getItem → hasLocalSplashMark false', () => {
    expect(withStorage(throwing, () => hasLocalSplashMark(1))).toBe(false)
  })

  it('storage que lanza en setItem → writeLocalSplashMark no lanza', () => {
    expect(() => withStorage(throwing, () => writeLocalSplashMark(1))).not.toThrow()
  })

  it('userId undefined → false y no toca el storage', () => {
    let touched = 0
    const spy = {
      getItem: () => {
        touched++
        return 'x'
      },
      setItem: () => {
        touched++
      },
    }
    expect(withStorage(spy, () => hasLocalSplashMark(undefined))).toBe(false)
    withStorage(spy, () => writeLocalSplashMark(undefined))
    expect(touched).toBe(0)
  })

  it('sin localStorage (node) → false y no lanza', () => {
    expect(hasLocalSplashMark(1)).toBe(false)
    expect(() => writeLocalSplashMark(1)).not.toThrow()
  })

  it('con storage sano, escribir y leer', () => {
    const storage = memoryStorage()
    withStorage(storage, () => {
      writeLocalSplashMark(5)
      expect(hasLocalSplashMark(5)).toBe(true)
      expect(hasLocalSplashMark(6)).toBe(false)
    })
  })
})
