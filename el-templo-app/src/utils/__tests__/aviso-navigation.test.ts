import { describe, it, expect, vi } from 'vitest'
import type { Router } from 'vue-router'
import { navigateToAvisoDestination } from '../aviso-navigation'
import type { PromptDestination } from 'src/stores/useAvisosStore'

function fakeRouter(): Router {
  return { push: vi.fn() } as unknown as Router
}

describe('navigateToAvisoDestination (D-01/D-03 — plan 193-15)', () => {
  it('whatsapp_sales navega a /contacto-ventas con el texto codificado', () => {
    const router = fakeRouter()
    const destination: PromptDestination = {
      type: 'whatsapp_sales',
      section: null,
      route: '/contacto-ventas',
      whatsappText: 'Hola, me interesa entrenar de forma presencial',
    }

    navigateToAvisoDestination(router, destination)

    expect(router.push).toHaveBeenCalledWith(
      '/contacto-ventas?text=Hola%2C%20me%20interesa%20entrenar%20de%20forma%20presencial',
    )
  })

  it('whatsapp_sales sin whatsappText navega con texto vacío', () => {
    const router = fakeRouter()
    const destination: PromptDestination = {
      type: 'whatsapp_sales',
      section: null,
      route: '/contacto-ventas',
      whatsappText: null,
    }

    navigateToAvisoDestination(router, destination)

    expect(router.push).toHaveBeenCalledWith('/contacto-ventas?text=')
  })

  it('app_section conocida navega a la ruta de la sección', () => {
    const router = fakeRouter()
    const destination: PromptDestination = {
      type: 'app_section',
      section: 'referidos',
      route: '/mis-referidos',
      whatsappText: null,
    }

    navigateToAvisoDestination(router, destination)

    expect(router.push).toHaveBeenCalledWith('/mis-referidos')
  })

  // 2026-12-13: para las secciones nuevas el servidor manda en `route` la ruta de respaldo de los
  // builds viejos (Mi Templo). Este build conoce la sección y va a su pantalla.
  it.each([
    ['mi_2026', '/mi-2026'],
    ['mis_hazanas', '/mis-hazanas'],
    ['agora', '/agora'],
    ['olimpo', '/agora/olimpo'],
    ['encuentros', '/agora/encuentros'],
    ['oraculo', '/training/guia/inicio'],
  ])(
    'la sección nueva %s gana sobre la ruta de respaldo que manda el servidor',
    (section, route) => {
      const router = fakeRouter()
      navigateToAvisoDestination(router, {
        type: 'app_section',
        section,
        route: '/mi-templo',
        whatsappText: null,
      })
      expect(router.push).toHaveBeenCalledWith(route)
    },
  )

  it('una sección que este build no conoce cae a la ruta que mandó el servidor', () => {
    const router = fakeRouter()
    navigateToAvisoDestination(router, {
      type: 'app_section',
      section: 'una_seccion_del_futuro',
      route: '/mi-templo',
      whatsappText: null,
    })
    expect(router.push).toHaveBeenCalledWith('/mi-templo')
  })

  it('sin sección (dato viejo) usa la ruta del servidor, y sin ruta, Mi Templo', () => {
    const router = fakeRouter()
    navigateToAvisoDestination(router, {
      type: 'app_section',
      section: null,
      route: '/reservas',
      whatsappText: null,
    })
    expect(router.push).toHaveBeenLastCalledWith('/reservas')

    navigateToAvisoDestination(router, {
      type: 'app_section',
      section: null,
      route: '  ',
      whatsappText: null,
    })
    expect(router.push).toHaveBeenLastCalledWith('/mi-templo')
  })
})
