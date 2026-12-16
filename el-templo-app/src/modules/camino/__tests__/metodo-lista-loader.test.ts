import { describe, it, expect, vi } from 'vitest'
import type { Router } from 'vue-router'

const { warn } = vi.hoisted(() => ({ warn: vi.fn() }))

vi.mock('src/utils/logger', () => ({
  createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn, error: vi.fn() }),
}))
vi.mock('src/boot/axios', () => ({ api: { get: vi.fn(), post: vi.fn() } }))

import { createMetodoListaLoader } from '../metodo-lista-loader'
import { buildMetodoFormatosView, buildMetodoRutasView } from '../metodo-listas'
import { leaveMetodoLista, openMetodoLink } from '../metodo-nav'
import type { CaminoCatalog } from 'src/types/camino'

// Fase 228, plan 28: el cargador de las listas (cargando, ok, error, reintento, respuestas viejas) y la
// navegación de El método fuera del reproductor.

const CATALOG: CaminoCatalog = {
  routes: [{ code: 'PL', displayName: 'Planche', description: 'Empuje.' }],
  formats: [{ id: 1, name: 'AMRAP', description: null }],
}

/** Una promesa que se resuelve a mano, para ordenar las respuestas. */
function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve: (value: T) => void = () => undefined
  const promise = new Promise<T>((r) => {
    resolve = r
  })
  return { promise, resolve }
}

describe('createMetodoListaLoader', () => {
  it('arranca sin vista (cargando), y con el catálogo queda ok', async () => {
    const loader = createMetodoListaLoader(buildMetodoRutasView, () => Promise.resolve(CATALOG))
    expect(loader.view.value).toBeNull()
    const pending = loader.load()
    expect(loader.view.value).toBeNull()
    await pending
    expect(loader.view.value).toEqual({
      state: 'ok',
      rows: [{ key: 'PL', name: 'Planche', line: 'Empuje.' }],
    })
  })

  it('la misma carga alimenta a la lista de formatos', async () => {
    const loader = createMetodoListaLoader(buildMetodoFormatosView, () => Promise.resolve(CATALOG))
    await loader.load()
    expect(loader.view.value).toEqual({
      state: 'ok',
      rows: [{ key: '1', name: 'AMRAP', line: null }],
    })
  })

  it('catálogo caído (null): error, y «Reintentar» vuelve a cargando y después a ok', async () => {
    const answers: (CaminoCatalog | null)[] = [null, CATALOG]
    const fetchCatalog = vi.fn(() => Promise.resolve(answers.shift() ?? null))
    const loader = createMetodoListaLoader(buildMetodoRutasView, fetchCatalog)
    await loader.load()
    expect(loader.view.value).toEqual({ state: 'error' })
    const retry = loader.load()
    expect(loader.view.value).toBeNull()
    await retry
    expect(loader.view.value?.state).toBe('ok')
    expect(fetchCatalog).toHaveBeenCalledTimes(2)
  })

  it('catálogo con listas vacías: vacio', async () => {
    const loader = createMetodoListaLoader(buildMetodoRutasView, () =>
      Promise.resolve({ routes: [], formats: [] }),
    )
    await loader.load()
    expect(loader.view.value).toEqual({ state: 'vacio' })
  })

  it('si el pedido lanza igual (no debería), es error y no se rompe nada', async () => {
    const loader = createMetodoListaLoader(buildMetodoRutasView, () =>
      Promise.reject(new Error('x')),
    )
    await expect(loader.load()).resolves.toBeUndefined()
    expect(loader.view.value).toEqual({ state: 'error' })
  })

  it('si armar la vista lanza (catálogo con forma imposible), es error y no se rompe nada', async () => {
    const loader = createMetodoListaLoader(
      () => {
        throw new Error('forma rara')
      },
      () => Promise.resolve(CATALOG),
    )
    await expect(loader.load()).resolves.toBeUndefined()
    expect(loader.view.value).toEqual({ state: 'error' })
  })

  it('una respuesta vieja no pisa a la nueva (reintento mientras la primera sigue en camino)', async () => {
    const first = deferred<CaminoCatalog | null>()
    const second = deferred<CaminoCatalog | null>()
    const queue = [first, second]
    const loader = createMetodoListaLoader(buildMetodoRutasView, () => {
      const next = queue.shift()
      return next === undefined ? Promise.resolve(null) : next.promise
    })
    const a = loader.load()
    const b = loader.load()
    second.resolve(CATALOG)
    await b
    expect(loader.view.value?.state).toBe('ok')
    first.resolve(null)
    await a
    expect(loader.view.value?.state).toBe('ok')
  })

  it('cleanup: lo que llega después de salir de la página se descarta', async () => {
    const late = deferred<CaminoCatalog | null>()
    const loader = createMetodoListaLoader(buildMetodoRutasView, () => late.promise)
    const pending = loader.load()
    loader.cleanup()
    late.resolve(CATALOG)
    await pending
    expect(loader.view.value).toBeNull()
  })
})

/** Un router de mentira con lo único que usa `metodo-nav`. */
function fakeRouter(over: {
  back?: unknown
  hasRoute?: boolean
  push?: () => Promise<unknown>
  replace?: () => Promise<unknown>
  routerBack?: () => void
}): {
  router: Router
  push: ReturnType<typeof vi.fn>
  replace: ReturnType<typeof vi.fn>
  back: ReturnType<typeof vi.fn>
} {
  const push = vi.fn(over.push ?? (() => Promise.resolve()))
  const replace = vi.fn(over.replace ?? (() => Promise.resolve()))
  const back = vi.fn(over.routerBack ?? (() => undefined))
  const router = {
    options: { history: { state: { back: over.back ?? null } } },
    hasRoute: () => over.hasRoute ?? true,
    push,
    replace,
    back,
  } as unknown as Router
  return { router, push, replace, back }
}

const log = { warn }

describe('leaveMetodoLista', () => {
  it('si se vino de la portada, vuelve un paso (no la apila dos veces)', () => {
    const { router, back, replace } = fakeRouter({ back: '/training/guia/inicio' })
    leaveMetodoLista(router, log)
    expect(back).toHaveBeenCalledTimes(1)
    expect(replace).not.toHaveBeenCalled()
  })

  it('con un deep link o sin historial, replace a la portada', () => {
    const { router, back, replace } = fakeRouter({ back: null })
    leaveMetodoLista(router, log)
    expect(replace).toHaveBeenCalledWith({ name: 'guia-inicio' })
    expect(back).not.toHaveBeenCalled()
  })

  it('si el router rechaza, avisa en el log y como último recurso navega completo a la portada', async () => {
    warn.mockClear()
    const fakeWindow = { location: { href: '' } }
    vi.stubGlobal('window', fakeWindow)
    try {
      const { router } = fakeRouter({ replace: () => Promise.reject(new Error('chunk')) })
      expect(() => leaveMetodoLista(router, log)).not.toThrow()
      await Promise.resolve()
      await Promise.resolve()
      expect(warn).toHaveBeenCalledTimes(1)
      expect(fakeWindow.location.href).toBe('/training/guia/inicio')
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe('openMetodoLink', () => {
  it('una ruta que existe: push por nombre', () => {
    const { router, push } = fakeRouter({})
    expect(openMetodoLink(router, 'reservas', log)).toBe(true)
    expect(push).toHaveBeenCalledWith({ name: 'reservas' })
  })

  it('una ruta que no existe (p. ej. Tus músculos sin el interruptor): no navega y avisa', () => {
    warn.mockClear()
    const { router, push } = fakeRouter({ hasRoute: false })
    expect(openMetodoLink(router, 'tu-cuerpo', log)).toBe(false)
    expect(push).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledTimes(1)
  })

  it('si el router rechaza o lanza, avisa y no rompe el cierre', async () => {
    warn.mockClear()
    const rejecting = fakeRouter({ push: () => Promise.reject(new Error('cancelada')) })
    expect(openMetodoLink(rejecting.router, 'training', log)).toBe(true)
    await Promise.resolve()
    await Promise.resolve()
    expect(warn).toHaveBeenCalledTimes(1)

    warn.mockClear()
    const throwing = fakeRouter({
      push: () => {
        throw new Error('sin router')
      },
    })
    expect(openMetodoLink(throwing.router, 'training', log)).toBe(false)
    expect(warn).toHaveBeenCalledTimes(1)
  })
})
