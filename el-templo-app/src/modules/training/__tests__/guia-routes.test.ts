import { describe, expect, it } from 'vitest'
import type { RouteRecordRaw } from 'vue-router'
import trainingRoutes from '../routes'
import planRoutes from 'src/modules/plan/routes'
import { INTRO_AUTO_OPEN_ROUTE } from 'src/modules/guia/intro-auto-open'
import {
  GUIA_PATH,
  ORACULO_HOME_PATH,
  ORACULO_HOME_ROUTE_NAME,
  PLANES_PATH,
  pathIsUnder,
} from 'src/utils/nav-tabs'

// Fase 220 (DP-2, DP-6): las direcciones de Oráculo no se renombran y la portada existe siempre.
// Con el interruptor de anatomía apagado se prueba en `guia-routes-flag-off.test.ts`.

function find(routes: RouteRecordRaw[], name: string): RouteRecordRaw | undefined {
  return routes.find((r) => r.name === name)
}

describe('rutas de Oráculo (interruptor de anatomía prendido)', () => {
  it('la portada tiene el nombre y la dirección de la barra', () => {
    const route = find(trainingRoutes, ORACULO_HOME_ROUTE_NAME)
    expect(route).toBeDefined()
    expect('/' + route?.path).toBe(ORACULO_HOME_PATH)
  })

  it('las historias (guia) existen y son la ruta de la apertura automática', () => {
    const route = find(trainingRoutes, 'guia')
    expect(route).toBeDefined()
    expect('/' + route?.path).toBe(GUIA_PATH)
    expect(route?.name).toBe(INTRO_AUTO_OPEN_ROUTE.name)
  })

  it('Tus músculos y su ficha existen y caen bajo la guía', () => {
    const cuerpo = find(trainingRoutes, 'tu-cuerpo')
    const ficha = find(trainingRoutes, 'tu-cuerpo-ficha')
    expect(cuerpo).toBeDefined()
    expect(ficha).toBeDefined()
    expect(pathIsUnder('/' + cuerpo?.path, GUIA_PATH)).toBe(true)
    expect(pathIsUnder('/' + ficha?.path, GUIA_PATH)).toBe(true)
  })

  it('Planes existe y es la dirección que la barra marca como de Oráculo', () => {
    const route = find(planRoutes, 'planes')
    expect(route).toBeDefined()
    expect('/' + route?.path).toBe(PLANES_PATH)
  })

  it('ninguna de las direcciones de DP-2 cambió', () => {
    expect(find(trainingRoutes, 'guia')?.path).toBe('training/guia')
    expect(find(trainingRoutes, 'guia-inicio')?.path).toBe('training/guia/inicio')
    expect(find(trainingRoutes, 'tu-cuerpo')?.path).toBe('training/guia/cuerpo')
    expect(find(trainingRoutes, 'tu-cuerpo-ficha')?.path).toBe('training/guia/cuerpo/:slug')
    expect(find(planRoutes, 'planes')?.path).toBe('planes')
  })

  it('todas las rutas de la guía exigen sesión', () => {
    for (const name of ['guia', 'guia-inicio', 'tu-cuerpo', 'tu-cuerpo-ficha']) {
      expect(find(trainingRoutes, name)?.meta?.requiresAuth).toBe(true)
    }
  })
})
