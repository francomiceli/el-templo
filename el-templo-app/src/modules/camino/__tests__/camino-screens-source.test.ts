import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

// Fase 228, plan 13. El vitest de la app corre en `node`, sin montar componentes: estos tests leen los
// archivos como texto y fijan lo que no debe cambiar (la ruta de desarrollo no entra a producción, ningún
// texto del alumno vive en un .vue, nada mide el layout desde JS, el modo dev no usa la red).

const here = dirname(fileURLToPath(import.meta.url))
const camino = join(here, '..')
const srcRoot = join(here, '..', '..', '..')

const read = (dir: string, file: string): string => readFileSync(join(dir, file), 'utf8')
const vueFiles = (sub: string): { name: string; source: string }[] =>
  readdirSync(join(camino, sub))
    .filter((f) => f.endsWith('.vue'))
    .map((name) => ({ name: `${sub}/${name}`, source: read(join(camino, sub), name) }))

const COMPONENTS = vueFiles('components')
const PAGES = vueFiles('pages')
const ALL_VUE = [...COMPONENTS, ...PAGES]

const ROUTES = read(camino, 'routes.ts')
const INDEX = read(camino, 'index.ts')
const BOOT = read(srcRoot, 'boot/modules.ts')
const GLOBAL_ROUTES = read(srcRoot, 'router/routes.ts')
const PAGE = read(join(camino, 'pages'), 'CaminoPlayerPage.vue')
const VIEW = read(join(camino, 'components'), 'CaminoScreenView.vue')
const APERTURA = read(join(camino, 'components'), 'CaminoApertura.vue')

describe('ruta de desarrollo camino-dev', () => {
  it('está detrás de import.meta.env.DEV y solo ahí', () => {
    expect(ROUTES).toContain('import.meta.env.DEV')
    const dev = ROUTES.indexOf('import.meta.env.DEV')
    const first = ROUTES.indexOf("'camino-dev'")
    const last = ROUTES.lastIndexOf("'camino-dev'")
    expect(first).toBeGreaterThan(dev)
    expect(last).toBe(first)
    // La ruta de desarrollo es el spread condicionado; las del alumno (228-17) van después, fuera del bloque DEV.
    const body = ROUTES.slice(ROUTES.indexOf('export const caminoRoutes'))
    expect(body).toMatch(/\[\s*\.\.\.\(import\.meta\.env\.DEV\s*\?\s*\[[\s\S]*?\]\s*:\s*\[\]\),/)
    expect(body.slice(0, body.indexOf(': []),'))).not.toContain('camino-splash')
  })

  it('el path acota el capítulo a un dígito y la ruta de desarrollo no pide sesión ni layout', () => {
    expect(ROUTES).toContain("path: '/dev/camino/:step(\\\\d)'")
    // Solo las rutas del alumno (228-17) piden sesión: la de desarrollo, no.
    const dev = ROUTES.slice(0, ROUTES.indexOf(': []),'))
    expect(dev).not.toContain('requiresAuth')
    expect(ROUTES).not.toMatch(/name:\s*'layout'/)
  })

  it('las rutas del splash y de los ping pongs viven en este archivo (228-17)', () => {
    expect(ROUTES).toContain("name: 'camino-splash'")
    expect(ROUTES).toContain("name: 'camino-ping-pong'")
  })

  it('el módulo se registra en el boot justo después del onboarding', () => {
    expect(BOOT).toContain('registerCamino(router)')
    expect(BOOT.indexOf('registerCamino(router)')).toBeGreaterThan(
      BOOT.indexOf('registerOnboarding(router)'),
    )
    expect(BOOT).toContain("from 'src/modules/camino'")
    expect(INDEX).toContain('router.addRoute(route)')
  })

  it('el router global no nombra la página ni el módulo', () => {
    expect(GLOBAL_ROUTES).not.toMatch(/CaminoPlayerPage|modules\/camino|camino-dev/)
  })
})

describe('los .vue del reproductor', () => {
  it('hay tres componentes de pantalla, uno de texto con marcas, la tarjeta de Mi Templo (228-19), la lista de El método (228-28) y la página', () => {
    expect(COMPONENTS.map((c) => c.name).sort()).toEqual([
      'components/CaminoApertura.vue',
      'components/CaminoBackdrop.vue',
      'components/CaminoCard.vue',
      'components/CaminoRich.vue',
      'components/CaminoScreenView.vue',
      'components/MetodoLista.vue',
    ])
    expect(PAGES.map((p) => p.name).sort()).toEqual([
      'pages/CaminoPlayerPage.vue',
      'pages/MetodoFormatosPage.vue',
      'pages/MetodoRutasPage.vue',
    ])
  })

  it('ninguno escribe un texto del alumno', () => {
    for (const { name, source } of ALL_VUE) {
      for (const literal of ['Saltear', 'Tocá para', '¡Correcto!', 'Casi.', 'Seguir', 'Listo']) {
        expect(source, `${name}: «${literal}»`).not.toContain(literal)
      }
    }
  })

  it('ninguno mide el layout desde JS, usa almacenamiento, console ni recursos externos', () => {
    for (const { name, source } of ALL_VUE) {
      for (const banned of [
        'getBoundingClientRect',
        'offsetWidth',
        'offsetHeight',
        'ResizeObserver',
        'requestAnimationFrame',
        'localStorage',
        'sessionStorage',
        'console.',
        'https://',
        'http://',
        ': any',
        'as any',
      ]) {
        expect(source, `${name}: ${banned}`).not.toContain(banned)
      }
    }
  })

  it('la página no usa la red y atrapa los errores de dibujo', () => {
    expect(PAGE).toContain('onErrorCaptured')
    expect(PAGE).not.toMatch(/\bapi\b|axios|fetch\(|XMLHttpRequest/)
    expect(PAGE).toContain("createLogger('Camino')")
  })

  it('la vista dibuja desde el contenido (estados, figuras, moneda) y no tiene su propia tabla', () => {
    expect(VIEW).toContain('caminoOptionView')
    expect(VIEW).toContain('caminoRomanClass')
    expect(VIEW).toContain('caminoVisualFor')
    expect(VIEW).toContain('romanStates')
    expect(VIEW).toContain('figure')
    expect(VIEW).toContain('coin')
    expect(VIEW).not.toContain('caminoRomanStates')
  })

  it('la vista usa la paleta de la marca de los sketches', () => {
    expect(VIEW).toContain('#2e2a26')
    expect(VIEW).toContain('rgba(44, 35, 24, 0.78)')
    expect(VIEW).toContain('#96593a')
  })

  it('la vista no escribe los datos de las imágenes ni de las figuras', () => {
    for (const name of ['barra.webp', 'reservas-corta.webp', 'entrenar-cuerpo.webp']) {
      expect(VIEW, name).not.toContain(name)
    }
  })

  it('el saltear es un botón siempre visible: va en .top y no depende del teclado', () => {
    for (const source of [VIEW, APERTURA]) {
      expect(source).toMatch(/<button[^>]*class="skip"/)
      expect(source).toContain('env(safe-area-inset-top')
      expect(source).toContain('z-index: 6')
    }
    expect(VIEW).toContain('env(safe-area-inset-bottom')
  })
})

describe('la apertura de 063', () => {
  it('tiene los tiempos del sketch', () => {
    // Prettier escribe 8.0s como 8s: es el mismo valor.
    for (const time of [/\b0\.4s/, /\b4\.2s/, /\b8(\.0)?s/, /\b11\.8s/, /\b14\.3s/]) {
      expect(APERTURA, String(time)).toMatch(time)
    }
  })

  it('un toque pasa a la siguiente y el saltear no deja pasar el toque', () => {
    expect(APERTURA).toContain('@click="emit(\'next\')"')
    expect(APERTURA).toContain('@click.stop="emit(\'skip\')"')
  })
})

// Fase 228, plan 14. Ajustes que salieron de comparar las capturas de la app con las aprobadas (Quasar
// no está en los sketches y pisa cosas que el sketch no pisa).
describe('ajustes contra las capturas aprobadas (228-14)', () => {
  const RICH = read(join(camino, 'components'), 'CaminoRich.vue')

  it('el título de las láminas no hereda el letter-spacing que Quasar le pone a los h2', () => {
    const block = /\.q-title \{[^}]*\}/.exec(VIEW)?.[0] ?? ''
    expect(block).toContain('letter-spacing: normal')
  })

  it('el último cierre separa la moneda de la línea de arriba con 24px, no con los 30px del cierre común', () => {
    expect(VIEW).toMatch(/\.final \.coin \+ \.frame-line \{[^}]*margin-top: 24px/)
  })

  it('el ícono dentro de un paso conserva su separación del sketch (6px con los espacios del texto)', () => {
    expect(RICH).toMatch(/\.mi \{[^}]*margin: 0 1\.5px/)
    expect(RICH).toMatch(/\.mi \{[^}]*vertical-align: middle/)
  })
})
