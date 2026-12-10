import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

vi.mock('src/utils/logger', () => ({
  createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}))

import {
  invitationOpenMark,
  localDay,
  markOpenCounted,
  openMarkKey,
  shouldCountOpen,
  type OpenMarkStorage,
} from '../invitation-open-mark'

function memoryStorage(): OpenMarkStorage & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value)
    },
  }
}

describe('invitation-open-mark (fase 224-10, D-15)', () => {
  let storage: ReturnType<typeof memoryStorage>
  beforeEach(() => {
    storage = memoryStorage()
  })

  it('localDay usa el día local, no UTC', () => {
    expect(localDay(new Date(2026, 11, 10, 23, 59))).toBe('2026-12-10')
    expect(localDay(new Date(2026, 0, 5, 0, 1))).toBe('2026-01-05')
  })

  it('la clave incluye código, tipo y ref', () => {
    expect(openMarkKey('FRAN-7K2Q', { kind: 'week', ref: 1 })).toBe('invitation-open:FRAN-7K2Q:week:1')
  })

  it('sin pieza la clave usa none y 0', () => {
    expect(openMarkKey('FRAN-7K2Q', null)).toBe('invitation-open:FRAN-7K2Q:none:0')
  })

  it('la primera vez se cuenta', () => {
    expect(shouldCountOpen(storage, 'FRAN-7K2Q', { kind: 'week', ref: 1 }, '2026-12-10')).toBe(true)
  })

  it('después de marcar, el mismo día y la misma pieza no se cuenta', () => {
    const piece = { kind: 'week' as const, ref: 1 }
    markOpenCounted(storage, 'FRAN-7K2Q', piece, '2026-12-10')
    expect(shouldCountOpen(storage, 'FRAN-7K2Q', piece, '2026-12-10')).toBe(false)
  })

  it('otra pieza, otro código o el día siguiente se cuentan', () => {
    const piece = { kind: 'week' as const, ref: 1 }
    markOpenCounted(storage, 'FRAN-7K2Q', piece, '2026-12-10')
    expect(shouldCountOpen(storage, 'FRAN-7K2Q', { kind: 'week', ref: 2 }, '2026-12-10')).toBe(true)
    expect(shouldCountOpen(storage, 'FRAN-7K2Q', { kind: 'month', ref: 1 }, '2026-12-10')).toBe(true)
    expect(shouldCountOpen(storage, 'OTRO-1234', piece, '2026-12-10')).toBe(true)
    expect(shouldCountOpen(storage, 'FRAN-7K2Q', piece, '2026-12-11')).toBe(true)
  })

  it('sin pieza también se marca por día', () => {
    expect(shouldCountOpen(storage, 'FRAN-7K2Q', null, '2026-12-10')).toBe(true)
    markOpenCounted(storage, 'FRAN-7K2Q', null, '2026-12-10')
    expect(shouldCountOpen(storage, 'FRAN-7K2Q', null, '2026-12-10')).toBe(false)
    expect(storage.data.has('invitation-open:FRAN-7K2Q:none:0')).toBe(true)
  })

  it('la marca guarda solo el día, sin datos de la persona', () => {
    markOpenCounted(storage, 'FRAN-7K2Q', { kind: 'invite', ref: 0 }, '2026-12-10')
    expect([...storage.data.values()]).toEqual(['2026-12-10'])
  })
})

describe('invitationOpenMark (runtime sobre localStorage)', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('con un storage que lanza, shouldCount da true y mark no lanza', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('bloqueado')
      },
      setItem: () => {
        throw new Error('bloqueado')
      },
    })
    expect(invitationOpenMark.shouldCount('FRAN-7K2Q', null)).toBe(true)
    expect(() => invitationOpenMark.mark('FRAN-7K2Q', null)).not.toThrow()
  })

  it('sin localStorage, shouldCount da true y mark no hace nada', () => {
    vi.stubGlobal('localStorage', undefined)
    expect(invitationOpenMark.shouldCount('FRAN-7K2Q', null)).toBe(true)
    expect(() => invitationOpenMark.mark('FRAN-7K2Q', null)).not.toThrow()
  })

  it('con un storage que anda, marca y deja de contar', () => {
    const data = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => {
        data.set(k, v)
      },
    })
    const piece = { kind: 'achievement' as const, ref: 9 }
    expect(invitationOpenMark.shouldCount('FRAN-7K2Q', piece)).toBe(true)
    invitationOpenMark.mark('FRAN-7K2Q', piece)
    expect(invitationOpenMark.shouldCount('FRAN-7K2Q', piece)).toBe(false)
  })
})
