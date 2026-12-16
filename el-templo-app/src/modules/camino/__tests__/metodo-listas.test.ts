import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

const { warn } = vi.hoisted(() => ({ warn: vi.fn() }))

vi.mock('src/utils/logger', () => ({
  createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn, error: vi.fn() }),
}))
vi.mock('src/boot/axios', () => ({ api: { get: vi.fn(), post: vi.fn() } }))

import { api } from 'src/boot/axios'
import { CAMINO_REQUEST_TIMEOUT_MS, fetchCaminoCatalog, parseCaminoCatalog } from '../camino-api'
import { buildMetodoFormatosView, buildMetodoRutasView } from '../metodo-listas'
import type { CaminoCatalog } from 'src/types/camino'

// Fase 228, plan 28 (F-03, P-14): la llamada del catálogo de El método y las vistas puras de las dos listas.

const get = vi.mocked(api.get)

function catalog(over: Partial<CaminoCatalog> = {}): CaminoCatalog {
  return {
    routes: [
      { code: 'PL', displayName: 'Planche', description: 'Empuje y balance.' },
      { code: 'HT', displayName: null, description: 'Glúteos y cadena posterior.' },
    ],
    formats: [
      { id: 7, name: 'AMRAP', description: 'Tantas rondas como puedas.' },
      { id: 3, name: 'For Time', description: null },
    ],
    ...over,
  }
}

function httpError(status: number): Error {
  return Object.assign(new Error(`Request failed with status code ${status}`), {
    response: { status },
  })
}

beforeEach(() => {
  get.mockReset()
  warn.mockClear()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('fetchCaminoCatalog: nunca lanza', () => {
  it('200: devuelve el catálogo, pidiendo /members/camino/catalog', async () => {
    get.mockResolvedValue({ data: catalog() })
    await expect(fetchCaminoCatalog()).resolves.toEqual(catalog())
    expect(get).toHaveBeenCalledTimes(1)
    expect(get.mock.calls[0]?.[0]).toBe('/members/camino/catalog')
    expect(warn).not.toHaveBeenCalled()
  })

  it.each([500, 401, 404])('un %i da null y deja un aviso en el log', async (status) => {
    get.mockRejectedValue(httpError(status))
    await expect(fetchCaminoCatalog()).resolves.toBeNull()
    expect(warn).toHaveBeenCalledTimes(1)
  })

  it('red caída: null', async () => {
    get.mockRejectedValue(new Error('Network Error'))
    await expect(fetchCaminoCatalog()).resolves.toBeNull()
    expect(warn).toHaveBeenCalledTimes(1)
  })

  it('un rechazo que no es un Error también da null', async () => {
    get.mockRejectedValue('boom')
    await expect(fetchCaminoCatalog()).resolves.toBeNull()
  })

  it('más de 8 s: null, sin esperar a la red', async () => {
    vi.useFakeTimers()
    get.mockReturnValue(new Promise(() => undefined))
    const pending = fetchCaminoCatalog()
    expect(CAMINO_REQUEST_TIMEOUT_MS).toBe(8000)
    await vi.advanceTimersByTimeAsync(CAMINO_REQUEST_TIMEOUT_MS - 1)
    let settled = false
    void pending.then(() => {
      settled = true
    })
    await vi.advanceTimersByTimeAsync(0)
    expect(settled).toBe(false)
    await vi.advanceTimersByTimeAsync(2)
    await expect(pending).resolves.toBeNull()
    expect(warn).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['null', null],
    ['HTML de un proxy', '<html>502</html>'],
    ['una lista', []],
    ['sin formats', { routes: [] }],
    ['routes que no es una lista', { routes: 'x', formats: [] }],
  ])('forma rara (%s): null con aviso', async (_name, data) => {
    get.mockResolvedValue({ data })
    await expect(fetchCaminoCatalog()).resolves.toBeNull()
    expect(warn).toHaveBeenCalledTimes(1)
  })
})

describe('parseCaminoCatalog: filas con forma rara', () => {
  it('descarta las filas rotas sin tirar el resto y pone null en los textos que no son texto', () => {
    const parsed = parseCaminoCatalog({
      routes: [
        { code: 'PL', displayName: 5, description: { x: 1 } },
        null,
        'x',
        { displayName: 'Sin código' },
        { code: 7 },
        { code: 'HT' },
      ],
      formats: [
        { id: 1, name: 'AMRAP' },
        { id: '2', name: 'Con id de texto' },
        { id: 3 },
        undefined,
      ],
    })
    expect(parsed).toEqual({
      routes: [
        { code: 'PL', displayName: null, description: null },
        { code: 'HT', displayName: null, description: null },
      ],
      formats: [{ id: 1, name: 'AMRAP', description: null }],
    })
  })
})

describe('buildMetodoRutasView', () => {
  it('sin catálogo (falló o tardó): error', () => {
    expect(buildMetodoRutasView(null)).toEqual({ state: 'error' })
  })

  it('lista vacía: vacio', () => {
    expect(buildMetodoRutasView(catalog({ routes: [] }))).toEqual({ state: 'vacio' })
  })

  it('filas { key, name, line } en el orden del servidor', () => {
    const view = buildMetodoRutasView(
      catalog({
        routes: [
          { code: 'ZZ', displayName: 'Zeta', description: 'Última por código, primera acá.' },
          { code: 'AA', displayName: 'Alfa', description: 'Segunda.' },
        ],
      }),
    )
    expect(view).toEqual({
      state: 'ok',
      rows: [
        { key: 'ZZ', name: 'Zeta', line: 'Última por código, primera acá.' },
        { key: 'AA', name: 'Alfa', line: 'Segunda.' },
      ],
    })
  })

  it('A5: HT, NC y QC sin nombre en la base salen con el nombre de la app', () => {
    const view = buildMetodoRutasView(
      catalog({
        routes: [
          { code: 'HT', displayName: null, description: null },
          { code: 'NC', displayName: null, description: null },
          { code: 'QC', displayName: null, description: null },
        ],
      }),
    )
    expect(view.state === 'ok' && view.rows.map((r) => r.name)).toEqual([
      'Hip Thrust',
      'Nordic Curl',
      'Quad Curl',
    ])
  })

  it('A5: un displayName de la base no se pisa con la etiqueta de la app', () => {
    const view = buildMetodoRutasView(
      catalog({ routes: [{ code: 'HT', displayName: 'Back Lever', description: null }] }),
    )
    expect(view.state === 'ok' && view.rows[0]?.name).toBe('Back Lever')
  })

  it('un displayName en blanco cuenta como sin nombre', () => {
    const view = buildMetodoRutasView(
      catalog({ routes: [{ code: 'NC', displayName: '   ', description: null }] }),
    )
    expect(view.state === 'ok' && view.rows[0]?.name).toBe('Nordic Curl')
  })

  it('un código sin etiqueta ni nombre muestra el código: nunca un renglón vacío', () => {
    const view = buildMetodoRutasView(
      catalog({ routes: [{ code: 'XYZ', displayName: null, description: null }] }),
    )
    expect(view.state === 'ok' && view.rows[0]?.name).toBe('XYZ')
  })

  it('una description nula o en blanco no rompe la fila: la línea queda null, sin texto inventado', () => {
    const view = buildMetodoRutasView(
      catalog({
        routes: [
          { code: 'PL', displayName: 'Planche', description: null },
          { code: 'PS', displayName: 'Pistol', description: '   ' },
        ],
      }),
    )
    expect(view).toEqual({
      state: 'ok',
      rows: [
        { key: 'PL', name: 'Planche', line: null },
        { key: 'PS', name: 'Pistol', line: null },
      ],
    })
  })

  it('descarta filas sin nombre posible y claves repetidas; si no queda nada, vacio', () => {
    const view = buildMetodoRutasView(
      catalog({
        routes: [
          { code: '', displayName: null, description: 'Sin código' },
          { code: '   ', displayName: '  ', description: null },
          { code: 'PL', displayName: 'Planche', description: 'Primera.' },
          { code: 'PL', displayName: 'Planche otra vez', description: 'Repetida.' },
        ],
      }),
    )
    expect(view).toEqual({
      state: 'ok',
      rows: [{ key: 'PL', name: 'Planche', line: 'Primera.' }],
    })
    expect(
      buildMetodoRutasView(
        catalog({ routes: [{ code: '', displayName: null, description: 'x' }] }),
      ),
    ).toEqual({ state: 'vacio' })
  })

  it('no mira los formatos: un catálogo sin formatos igual muestra las rutas', () => {
    expect(buildMetodoRutasView(catalog({ formats: [] })).state).toBe('ok')
  })
})

describe('buildMetodoFormatosView', () => {
  it('sin catálogo: error', () => {
    expect(buildMetodoFormatosView(null)).toEqual({ state: 'error' })
  })

  it('lista vacía: vacio', () => {
    expect(buildMetodoFormatosView(catalog({ formats: [] }))).toEqual({ state: 'vacio' })
  })

  it('filas { key: String(id), name, line } en el orden del servidor', () => {
    expect(buildMetodoFormatosView(catalog())).toEqual({
      state: 'ok',
      rows: [
        { key: '7', name: 'AMRAP', line: 'Tantas rondas como puedas.' },
        { key: '3', name: 'For Time', line: null },
      ],
    })
  })

  it('descarta nombres en blanco y ids repetidos', () => {
    const view = buildMetodoFormatosView(
      catalog({
        formats: [
          { id: 1, name: '  ', description: 'Sin nombre' },
          { id: 2, name: 'EMOM', description: 'Cada minuto.' },
          { id: 2, name: 'EMOM bis', description: 'Repetido.' },
        ],
      }),
    )
    expect(view).toEqual({
      state: 'ok',
      rows: [{ key: '2', name: 'EMOM', line: 'Cada minuto.' }],
    })
  })

  it('no mira las rutas: un catálogo sin rutas igual muestra los formatos', () => {
    expect(buildMetodoFormatosView(catalog({ routes: [] })).state).toBe('ok')
  })
})
