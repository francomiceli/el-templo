import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { applySentryUserContext, type SentryContextSink } from 'src/utils/sentry-context'
import type { CaminoAuthInfo, CaminoCardKind } from 'src/types/camino'

// Fase 228 (228-21, T-17, R-07): el contexto de Sentry. Lo que fija: usuario con SOLO el id, versión como
// etiqueta, `camino` y `primer_mes` según el perfil y la tarjeta, y que Sentry nunca rompe la app.

function fakeSink() {
  const users: Array<{ id: string } | null> = []
  const tags: Record<string, string> = {}
  const tagCalls: Array<[string, string]> = []
  const sink: SentryContextSink = {
    setUser: (u) => {
      users.push(u)
    },
    setTag: (k, v) => {
      tags[k] = v
      tagCalls.push([k, v])
    },
  }
  return { sink, users, tags, tagCalls }
}

const NUEVO: CaminoAuthInfo = { mode: 'nuevo', splashPending: false, on: true }
const VIEJO: CaminoAuthInfo = { mode: 'viejo', splashPending: false, on: true }

function run(
  profile: { id: number; camino?: CaminoAuthInfo } | null,
  appVersion: string | null,
  card: CaminoCardKind | null,
) {
  const f = fakeSink()
  applySentryUserContext(profile, { sentry: f.sink, appVersion, card })
  return f
}

describe('applySentryUserContext', () => {
  it('modo nuevo: usuario con id como texto, versión, camino=nuevo, primer_mes=si', () => {
    const f = run({ id: 42, camino: NUEVO }, '1.11.0', null)
    expect(f.users).toEqual([{ id: '42' }])
    expect(f.tags).toEqual({ app_version: '1.11.0', camino: 'nuevo', primer_mes: 'si' })
  })

  it('sin camino y tarjeta pingpong: camino=viejo, primer_mes=si', () => {
    const f = run({ id: 7 }, '1.11.0', 'pingpong')
    expect(f.tags).toMatchObject({ camino: 'viejo', primer_mes: 'si' })
  })

  it.each<[CaminoCardKind | null]>([['viejo'], ['none'], [null]])(
    'sin camino y tarjeta %s: camino=viejo, primer_mes=no',
    (card) => {
      const f = run({ id: 7 }, '1.11.0', card)
      expect(f.tags).toMatchObject({ camino: 'viejo', primer_mes: 'no' })
    },
  )

  it('modo viejo del servidor con tarjeta viejo: camino=viejo, primer_mes=no', () => {
    const f = run({ id: 7, camino: VIEJO }, '1.11.0', 'viejo')
    expect(f.tags).toMatchObject({ camino: 'viejo', primer_mes: 'no' })
  })

  it('perfil null: setUser(null), camino=viejo, primer_mes=no y la versión igual se pone', () => {
    const f = run(null, '1.11.0', null)
    expect(f.users).toEqual([null])
    expect(f.tags).toEqual({ app_version: '1.11.0', camino: 'viejo', primer_mes: 'no' })
  })

  it('perfil null aunque la tarjeta del alumno anterior siga en memoria: primer_mes=no', () => {
    const f = run(null, null, 'pingpong')
    expect(f.tags.primer_mes).toBe('no')
  })

  it('versión todavía no resuelta: no se pone app_version', () => {
    const f = run({ id: 1, camino: NUEVO }, null, null)
    expect(f.tagCalls.map(([k]) => k)).not.toContain('app_version')
    expect(f.tags).toMatchObject({ camino: 'nuevo', primer_mes: 'si' })
  })

  it('privacidad: setUser lleva exactamente la clave id aunque el perfil traiga datos personales', () => {
    const conDatos = {
      id: 42,
      camino: NUEVO,
      email: 'alumna@example.com',
      firstName: 'Ana',
      lastName: 'Pérez',
      phone: '+54 223 000 0000',
    }
    const f = run(conDatos, '1.11.0', 'pingpong')
    const user = f.users[0]
    expect(user).not.toBeNull()
    expect(Object.keys(user as object)).toEqual(['id'])
    const todo = JSON.stringify([f.users, f.tagCalls])
    expect(todo).not.toContain('alumna@example.com')
    expect(todo).not.toContain('Ana')
    expect(todo).not.toContain('Pérez')
    expect(todo).not.toContain('+54')
  })

  it('solo se ponen tres etiquetas conocidas (nada de más)', () => {
    const f = run({ id: 42, camino: NUEVO }, '1.11.0', 'pingpong')
    expect(Object.keys(f.tags).sort()).toEqual(['app_version', 'camino', 'primer_mes'])
  })

  it('un sink que lanza no hace lanzar a la función', () => {
    const sink: SentryContextSink = {
      setUser: vi.fn(() => {
        throw new Error('sentry roto')
      }),
      setTag: vi.fn(() => {
        throw new Error('sentry roto')
      }),
    }
    expect(() =>
      applySentryUserContext(
        { id: 1, camino: NUEVO },
        { sentry: sink, appVersion: '1', card: null },
      ),
    ).not.toThrow()
  })

  it('un sink que lanza solo en setTag tampoco propaga', () => {
    const sink: SentryContextSink = {
      setUser: vi.fn(),
      setTag: vi.fn(() => {
        throw new Error('sentry roto')
      }),
    }
    expect(() =>
      applySentryUserContext(null, { sentry: sink, appVersion: null, card: null }),
    ).not.toThrow()
  })
})

describe('fuente', () => {
  const bootSrc = readFileSync(
    fileURLToPath(new URL('../../src/boot/sentry.ts', import.meta.url)),
    'utf8',
  )
  const ctxSrc = readFileSync(
    fileURLToPath(new URL('../../src/utils/sentry-context.ts', import.meta.url)),
    'utf8',
  )

  it('el boot usa applySentryUserContext y getAppVersion', () => {
    expect(bootSrc).toContain('applySentryUserContext(')
    expect(bootSrc).toContain('getAppVersion(')
  })

  it('sin DSN el boot sale antes de Sentry.init', () => {
    const guard = bootSrc.indexOf('if (!dsn) return')
    const init = bootSrc.indexOf('Sentry.init(')
    expect(guard).toBeGreaterThan(-1)
    expect(init).toBeGreaterThan(guard)
  })

  it('la versión viaja como etiqueta y no se fija `release`', () => {
    expect(bootSrc).not.toMatch(/release\s*:/)
    expect(ctxSrc).toContain("'app_version'")
  })

  it('el archivo puro no importa Sentry ni nombra campos personales', () => {
    expect(ctxSrc).not.toMatch(/from '@sentry/)
    expect(ctxSrc).not.toMatch(/email|firstName|lastName|phone/)
  })
})
