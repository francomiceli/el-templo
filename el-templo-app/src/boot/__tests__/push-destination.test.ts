import { describe, it, expect, vi } from 'vitest'

// resolveTapRoute es una función pura (sin Capacitor); se importa junto al
// resto del boot file, así que mockeamos los plugins nativos con no-ops
// para que el import no falle en el entorno de test (mismo criterio que
// axios-refresh-lock.test.ts mockea '@capacitor/core').
vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => false,
    getPlatform: () => 'web',
  },
}))
vi.mock('@capacitor/push-notifications', () => ({
  PushNotifications: { addListener: vi.fn(), checkPermissions: vi.fn(), register: vi.fn() },
}))
vi.mock('@capacitor-firebase/messaging', () => ({
  FirebaseMessaging: { addListener: vi.fn(), checkPermissions: vi.fn() },
}))
vi.mock('src/utils/logger', () => ({
  createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}))
// El boot importa el store de auth (plan 213-12) y este test solo ejercita la función pura.
vi.mock('src/stores/useAuthStore', () => ({
  useAuthStore: () => ({ isAuthenticated: false }),
}))

import { resolveTapRoute } from '../push-notifications'

describe('resolveTapRoute (D-03/D-04 — destino nuevo con fallback, nunca 404)', () => {
  it('payload viejo con route → esa ruta (compat app vieja)', () => {
    expect(resolveTapRoute({ route: '/reservas' })).toBe('/reservas')
  })

  it('payload viejo vacío → /mi-templo', () => {
    expect(resolveTapRoute({})).toBe('/mi-templo')
    expect(resolveTapRoute(undefined)).toBe('/mi-templo')
  })

  it('destination app_section con sección curada conocida → su ruta', () => {
    expect(resolveTapRoute({ destination: 'app_section', destinationSection: 'referidos' })).toBe(
      '/mis-referidos',
    )
  })

  it('destination app_section con sección inventada cae al route (nunca 404)', () => {
    expect(
      resolveTapRoute({
        destination: 'app_section',
        destinationSection: 'inventada',
        route: '/reservas',
      }),
    ).toBe('/reservas')
  })

  it('destination app_section con la sección estirar → el player de estiramiento (Fase 213 D-12)', () => {
    expect(resolveTapRoute({ destination: 'app_section', destinationSection: 'estirar' })).toBe(
      '/training/estirar?from=push',
    )
  })

  // 2026-12-13: los destinos que faltaban en el selector del admin. El servidor manda en `route` la
  // ruta de respaldo de los builds viejos (Mi Templo); este build resuelve por la clave.
  it.each([
    ['mi_2026', '/mi-templo', '/mi-2026'],
    ['mis_hazanas', '/mi-templo', '/mis-hazanas'],
    ['agora', '/mi-templo', '/agora'],
    ['olimpo', '/mi-templo', '/agora/olimpo'],
    ['encuentros', '/mi-templo', '/agora/encuentros'],
    ['oraculo', '/mi-templo', '/training/guia/inicio'],
    ['entrenar', '/training', '/training'],
    ['perfil', '/profile', '/profile'],
  ])('la sección %s (route del servidor %s) abre %s', (destinationSection, route, expected) => {
    expect(resolveTapRoute({ destination: 'app_section', destinationSection, route })).toBe(
      expected,
    )
  })

  it('un build que no conoce «Tu 2026» abre la ruta de respaldo que manda el servidor, no un 404', () => {
    // Así ve el payload un build anterior a la 1.11.0: la clave no está en su lista.
    expect(
      resolveTapRoute({
        destination: 'app_section',
        destinationSection: 'clave_que_este_build_no_conoce',
        route: '/mi-templo',
      }),
    ).toBe('/mi-templo')
  })

  it('un envío manual a un encuentro puntual abre la página del encuentro', () => {
    expect(
      resolveTapRoute({
        destination: 'app_section',
        destinationSection: 'mi_templo',
        route: '/encuentros/42',
      }),
    ).toBe('/encuentros/42')
  })

  it('un build viejo que no conoce estirar cae al route de la plantilla (Fase 213 D-12)', () => {
    expect(
      resolveTapRoute({
        destination: 'app_section',
        destinationSection: 'seccion_que_no_existe',
        route: '/training/estirar?from=push',
      }),
    ).toBe('/training/estirar?from=push')
  })

  it('destination whatsapp_sales → /contacto-ventas con el texto escapado', () => {
    const route = resolveTapRoute({ destination: 'whatsapp_sales', whatsappText: 'hola mundo' })
    expect(route.startsWith('/contacto-ventas?text=')).toBe(true)
    expect(route).toBe(`/contacto-ventas?text=${encodeURIComponent('hola mundo')}`)
  })

  it('destination whatsapp_sales sin texto → /contacto-ventas sin query', () => {
    expect(resolveTapRoute({ destination: 'whatsapp_sales' })).toBe('/contacto-ventas')
  })

  it('destination app_section sin destinationSection cae al route', () => {
    expect(resolveTapRoute({ destination: 'app_section', route: '/planes' })).toBe('/planes')
  })

  it('el aviso del lunes con destino mi_templo y la ruta de Ágora → la ruta (la app nueva abre Ágora)', () => {
    expect(
      resolveTapRoute({
        destination: 'app_section',
        destinationSection: 'mi_templo',
        route: '/agora?semana=pasada&sedes=todas',
      }),
    ).toBe('/agora?semana=pasada&sedes=todas')
  })

  it('una ruta de Ágora con un parámetro de más cae a la sección (/mi-templo)', () => {
    expect(
      resolveTapRoute({
        destination: 'app_section',
        destinationSection: 'mi_templo',
        route: '/agora?semana=pasada&sedes=todas&x=1',
      }),
    ).toBe('/mi-templo')
  })

  it('una ruta que sale de Ágora con ".." cae a la sección (/mi-templo)', () => {
    expect(
      resolveTapRoute({
        destination: 'app_section',
        destinationSection: 'mi_templo',
        route: '/agora/../profile',
      }),
    ).toBe('/mi-templo')
  })

  it('la ruta de un encuentro y el WhatsApp de ventas siguen dando lo mismo', () => {
    expect(
      resolveTapRoute({
        destination: 'app_section',
        destinationSection: 'mi_templo',
        route: '/encuentros/12',
      }),
    ).toBe('/encuentros/12')
    expect(resolveTapRoute({ destination: 'whatsapp_sales' })).toBe('/contacto-ventas')
  })
})
