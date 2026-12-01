import { describe, expect, it, vi } from 'vitest'
import type { RouteRecordRaw } from 'vue-router'

// Fase 220 (DP-6): con el interruptor de anatomía apagado la portada de Oráculo sigue existiendo (lleva
// la tarjeta de planes) y solo desaparecen las dos rutas de Tus músculos. Archivo aparte porque
// `vi.mock` vale para todo el archivo.
vi.mock('src/config/featureFlags', async (importOriginal) => {
  const original = await importOriginal<typeof import('src/config/featureFlags')>()
  return { ...original, ANATOMIA_ALUMNOS_ENABLED: false }
})

import trainingRoutes from '../routes'

function has(routes: RouteRecordRaw[], name: string): boolean {
  return routes.some((r) => r.name === name)
}

describe('rutas de Oráculo (interruptor de anatomía apagado)', () => {
  it('la portada guia-inicio sigue registrada', () => {
    expect(has(trainingRoutes, 'guia-inicio')).toBe(true)
  })

  it('las historias (guia) siguen registradas', () => {
    expect(has(trainingRoutes, 'guia')).toBe(true)
  })

  it('tu-cuerpo y tu-cuerpo-ficha no existen', () => {
    expect(has(trainingRoutes, 'tu-cuerpo')).toBe(false)
    expect(has(trainingRoutes, 'tu-cuerpo-ficha')).toBe(false)
  })
})
