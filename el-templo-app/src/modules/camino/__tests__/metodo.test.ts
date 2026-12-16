import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { metodoRoutes } from '../routes'
import {
  isMetodoNuevo,
  METODO_BACK_PATH_PREFIX,
  metodoChapterStep,
  metodoExitMode,
} from '../metodo'

// Fase 228, plan 27 (P-14, T-24): las decisiones puras de El método nuevo.

describe('isMetodoNuevo (T-24)', () => {
  it('T-24 encendido: el alumno del camino nuevo ve El método nuevo', () => {
    expect(isMetodoNuevo({ camino: { mode: 'nuevo', splashPending: false, on: true } })).toBe(true)
  })

  it('T-24 encendido: un alumno actual (camino viejo) con la app nueva también lo ve', () => {
    expect(isMetodoNuevo({ camino: { mode: 'viejo', splashPending: false, on: true } })).toBe(true)
  })

  it('T-24 encendido: con el splash pendiente igual se decide solo por el encendido', () => {
    expect(isMetodoNuevo({ camino: { mode: 'nuevo', splashPending: true, on: true } })).toBe(true)
  })

  it('T-24 apagado: El método de hoy, aunque haya entrado por el camino nuevo', () => {
    expect(isMetodoNuevo({ camino: { mode: 'nuevo', splashPending: false, on: false } })).toBe(
      false,
    )
  })

  it('T-24 apagado: El método de hoy también para el camino viejo', () => {
    expect(isMetodoNuevo({ camino: { mode: 'viejo', splashPending: false, on: false } })).toBe(
      false,
    )
  })

  it('API vieja sin camino: El método de hoy', () => {
    expect(isMetodoNuevo({})).toBe(false)
  })

  it('sin perfil (null o undefined): El método de hoy', () => {
    expect(isMetodoNuevo(null)).toBe(false)
    expect(isMetodoNuevo(undefined)).toBe(false)
  })

  it('un perfil con camino en undefined: El método de hoy', () => {
    expect(isMetodoNuevo({ camino: undefined })).toBe(false)
  })
})

describe('metodoChapterStep (T-228-27-01)', () => {
  it.each(['1', '2', '3', '4', '5', '6', '7'])('el capítulo %s es válido', (raw) => {
    expect(metodoChapterStep(raw)).toBe(Number(raw))
  })

  it.each(['0', '8', '9', '10', '01', '-1', '1.5', 'x', '', ' 3', '3 ', '１'])(
    'el texto «%s» no es un capítulo',
    (raw) => {
      expect(metodoChapterStep(raw)).toBeNull()
    },
  )

  it('lo que no es un texto no es un capítulo (lista, número, vacío)', () => {
    expect(metodoChapterStep(undefined)).toBeNull()
    expect(metodoChapterStep(null)).toBeNull()
    expect(metodoChapterStep(['1'])).toBeNull()
    expect(metodoChapterStep(3)).toBeNull()
    expect(metodoChapterStep({})).toBeNull()
  })
})

describe('metodoExitMode', () => {
  it('si la pantalla anterior es la portada de la Guía, vuelve con back', () => {
    expect(metodoExitMode(METODO_BACK_PATH_PREFIX)).toBe('back')
    expect(metodoExitMode('/training/guia/inicio?x=1')).toBe('back')
  })

  it('con un deep link o sin historial, replace a la portada', () => {
    expect(metodoExitMode(null)).toBe('replace')
    expect(metodoExitMode(undefined)).toBe('replace')
    expect(metodoExitMode('/mi-templo')).toBe('replace')
    expect(metodoExitMode(42)).toBe('replace')
  })
})

describe('ruta metodo-capitulo (hija del layout, bajo la Guía)', () => {
  const here = dirname(fileURLToPath(import.meta.url))
  const INDEX = readFileSync(join(here, '..', 'index.ts'), 'utf8')

  it('el capítulo es una sola ruta, con el prefijo de la Guía y el capítulo de un dígito, y pide sesión', () => {
    // 228-28 suma las dos listas (rutas y formatos) en el mismo grupo: el capítulo sigue siendo uno.
    expect(metodoRoutes.map((r) => r.name)).toEqual([
      'metodo-rutas',
      'metodo-formatos',
      'metodo-capitulo',
    ])
    const route = metodoRoutes.find((r) => r.name === 'metodo-capitulo')
    expect(route?.name).toBe('metodo-capitulo')
    expect(route?.path).toBe('training/guia/metodo/:step(\\d)')
    expect(route?.meta).toEqual({ requiresAuth: true })
  })

  it('el path relativo cuelga de la Guía (la pestaña Oráculo se marca por prefijo)', () => {
    for (const route of metodoRoutes) {
      expect(`/${route.path}`.startsWith('/training/guia/'), String(route.name)).toBe(true)
    }
  })

  it('se registra como hija del layout, igual que las rutas de training', () => {
    expect(INDEX).toContain("router.addRoute('layout', route)")
    expect(INDEX).toContain('metodoRoutes.forEach')
  })

  it('las rutas de nivel raíz del camino no se tocan: solo splash y ping pong (y dev en desarrollo)', () => {
    expect(INDEX).toContain('routes.forEach((route) => {\n    router.addRoute(route)')
  })
})
