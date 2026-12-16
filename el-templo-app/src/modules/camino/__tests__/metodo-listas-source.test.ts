import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { METODO_COPY } from '../camino-content'

// Fase 228, plan 28 (F-03, P-14). El vitest de la app corre en `node` y no monta componentes: las dos listas de
// El método, sus entradas en la portada y los links del cierre se prueban leyendo el código como texto.

const here = dirname(fileURLToPath(import.meta.url))
const camino = join(here, '..')
const anatomy = join(camino, '..', 'anatomy', 'pages')

function read(...parts: string[]): string {
  return readFileSync(join(...parts), 'utf8')
}
function stripComments(text: string): string {
  return text
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
}
function templateOf(source: string): string {
  return stripComments(source).slice(0, source.indexOf('<script'))
}
function styleOf(source: string): string {
  return stripComments(source.slice(source.indexOf('<style')))
}
/** El bloque de una regla CSS: desde `selector {` hasta la llave que la cierra. */
function ruleOf(style: string, selector: string): string {
  const at = style.indexOf(`${selector} {`)
  expect(at, selector).toBeGreaterThanOrEqual(0)
  return style.slice(at, style.indexOf('}', at) + 1)
}

const RUTAS = read(camino, 'pages', 'MetodoRutasPage.vue')
const FORMATOS = read(camino, 'pages', 'MetodoFormatosPage.vue')
const LISTA = read(camino, 'components', 'MetodoLista.vue')
const LOADER = read(camino, 'metodo-lista-loader.ts')
const NAV = stripComments(read(camino, 'metodo-nav.ts'))
const ROUTES = stripComments(read(camino, 'routes.ts'))
const PORTADA = read(anatomy, 'GuiaHomePage.vue')
const PLAYER = stripComments(read(camino, 'pages', 'CaminoPlayerPage.vue'))
const VIEW = read(camino, 'components', 'CaminoScreenView.vue')

describe('las dos páginas: catálogo, vista pura y estados', () => {
  it.each([
    ['rutas', RUTAS, 'buildMetodoRutasView'],
    ['formatos', FORMATOS, 'buildMetodoFormatosView'],
  ])('la de %s arma su vista con %s y pide el catálogo con el cargador', (_n, page, build) => {
    expect(page).toContain(`import { ${build} } from '../metodo-listas'`)
    expect(page).toContain(`createMetodoListaLoader(${build})`)
    expect(page).toContain("import MetodoLista from '../components/MetodoLista.vue'")
    expect(page).toContain('void loader.load()')
    expect(page).toContain('onBeforeUnmount(loader.cleanup)')
    // Cada una usa SU vista, no la de la otra.
    const other =
      build === 'buildMetodoRutasView' ? 'buildMetodoFormatosView' : 'buildMetodoRutasView'
    expect(page).not.toContain(other)
  })

  it('el cargador pide el catálogo con fetchCaminoCatalog y la vista es null mientras carga', () => {
    expect(LOADER).toContain("import { fetchCaminoCatalog } from './camino-api'")
    expect(LOADER).toContain(
      'fetchCatalog: () => Promise<CaminoCatalog | null> = fetchCaminoCatalog',
    )
  })

  it('los textos de cada página salen de METODO_COPY, ninguno escrito en la página', () => {
    for (const [name, page] of [
      ['rutas', RUTAS],
      ['formatos', FORMATOS],
    ] as const) {
      for (const key of ['Kicker', 'Title', 'Lead'] as const) {
        expect(page, `${name}${key}`).toContain(`METODO_COPY.${name}${key}`)
      }
      expect(templateOf(page)).not.toMatch(/>[^<>{]*[A-Za-zÁ-ú][^<>{]*</)
    }
  })

  it('la pantalla muestra error con «Reintentar», vacío y cargando, todo desde METODO_COPY', () => {
    for (const key of ['listaError', 'listaReintentar', 'listaVacia', 'listaCargando'] as const) {
      expect(LISTA, key).toContain(`METODO_COPY.${key}`)
    }
    expect(LISTA).toContain("view.state === 'error'")
    expect(LISTA).toContain("view.state === 'vacio'")
    expect(LISTA).toContain('v-if="view === null"')
    expect(LISTA).toContain('@click="emit(\'retry\')"')
    expect(templateOf(LISTA)).not.toMatch(/>[^<>{]*[A-Za-zÁ-ú][^<>{]*</)
  })

  it('los textos de los estados no llevan mínimos ni reglas internas ni números', () => {
    for (const key of [
      'rutasEntry',
      'rutasEntryTxt',
      'rutasLead',
      'formatosEntry',
      'formatosEntryTxt',
      'formatosLead',
      'listaError',
      'listaVacia',
      'listaCargando',
      'linksTitle',
    ] as const) {
      expect(METODO_COPY[key], key).not.toMatch(/\d|m[ií]nimo|umbral|sesiones/i)
    }
  })

  it('T-228-28-01: los textos del catálogo se interpolan con {{ }}, nunca con v-html', () => {
    for (const source of [RUTAS, FORMATOS, LISTA]) {
      expect(stripComments(source)).not.toContain('v-html')
    }
    expect(LISTA).toContain('{{ row.name }}')
    expect(LISTA).toContain('{{ row.line }}')
  })
})

describe('filas sin cajas (regla de los sketches 065, 067 y 069)', () => {
  it('ni q-card, ni q-item, ni q-list en las páginas ni en la pantalla', () => {
    for (const source of [RUTAS, FORMATOS, LISTA]) {
      const template = templateOf(source)
      expect(template).not.toContain('q-card')
      expect(template).not.toContain('q-item')
      expect(template).not.toContain('q-list')
    }
  })

  it('la regla de la fila no tiene fondo, borde ni sombra; solo el separador entre filas lleva una línea', () => {
    const style = styleOf(LISTA)
    const row = ruleOf(style, '.metodo-lista__row')
    expect(row).not.toMatch(/background|border|box-shadow/)
    const between = ruleOf(style, '.metodo-lista__row + .metodo-lista__row')
    expect(between).toContain('border-top: 1px solid rgba(240, 230, 214, 0.12)')
    expect(between).not.toMatch(/background|box-shadow/)
  })

  it('sin azul: la paleta es la cálida de los siete HTML', () => {
    const style = styleOf(LISTA)
    for (const hex of style.match(/#[0-9a-fA-F]{3,6}\b/g) ?? []) {
      const h = hex.slice(1).padEnd(6, '0')
      const [r, g, b] = [h.slice(0, 2), h.slice(2, 4), h.slice(4, 6)].map((v) => parseInt(v, 16))
      expect(b ?? 0, hex).toBeLessThanOrEqual(Math.max(r ?? 0, g ?? 0))
    }
  })

  it('no mide el layout desde JS', () => {
    for (const source of [RUTAS, FORMATOS, LISTA, LOADER]) {
      expect(source).not.toMatch(/getBoundingClientRect|offsetHeight|scrollHeight|ResizeObserver/)
    }
  })
})

describe('rutas del router', () => {
  it('metodo-rutas y metodo-formatos están en metodoRoutes, con sesión, ANTES de metodo-capitulo', () => {
    const rutas = ROUTES.indexOf("name: 'metodo-rutas'")
    const formatos = ROUTES.indexOf("name: 'metodo-formatos'")
    const capitulo = ROUTES.indexOf("name: 'metodo-capitulo'")
    expect(rutas).toBeGreaterThan(ROUTES.indexOf('export const metodoRoutes'))
    expect(formatos).toBeGreaterThan(rutas)
    expect(capitulo).toBeGreaterThan(formatos)
    expect(ROUTES).toContain("path: 'training/guia/metodo/rutas'")
    expect(ROUTES).toContain("path: 'training/guia/metodo/formatos'")
    expect(ROUTES).toContain("component: () => import('./pages/MetodoRutasPage.vue')")
    expect(ROUTES).toContain("component: () => import('./pages/MetodoFormatosPage.vue')")
    for (const name of ['metodo-rutas', 'metodo-formatos']) {
      const at = ROUTES.indexOf(`name: '${name}'`)
      expect(ROUTES.slice(at, ROUTES.indexOf('},', at))).toContain('requiresAuth: true')
    }
  })

  it('las rutas existentes no cambian: el capítulo y las del reproductor siguen igual', () => {
    expect(ROUTES).toContain("path: 'training/guia/metodo/:step(\\\\d)'")
    expect(ROUTES).toContain("path: '/bienvenida'")
    expect(ROUTES).toContain("path: '/tu-camino/:step(\\\\d)'")
  })
})

describe('la portada de El método', () => {
  const template = stripComments(PORTADA.slice(0, PORTADA.indexOf('<script')))
  const newStart = template.indexOf('<section\n        v-if="metodoNuevo"')
  const NEW_SECTION = template.slice(newStart, template.indexOf('</section>', newStart))
  const OLD_BLOCK = template.slice(template.indexOf('<template v-if="!metodoNuevo">'), newStart)
  const script = stripComments(PORTADA.slice(PORTADA.indexOf('<script'), PORTADA.indexOf('<style')))

  it('las dos entradas viven solo en la sección nueva y llaman a su ruta por nombre', () => {
    expect(NEW_SECTION).toContain('@click="abrirRutas"')
    expect(NEW_SECTION).toContain('@click="abrirFormatos"')
    expect(NEW_SECTION).toContain('METODO_COPY.rutasEntry')
    expect(NEW_SECTION).toContain('METODO_COPY.formatosEntry')
    expect(OLD_BLOCK).not.toMatch(/abrirRutas|abrirFormatos|rutasEntry|formatosEntry/)
    expect(script).toContain("router.push({ name: 'metodo-rutas' })")
    expect(script).toContain("router.push({ name: 'metodo-formatos' })")
    expect(script.match(/name: 'metodo-rutas'/g)).toHaveLength(1)
    expect(script.match(/name: 'metodo-formatos'/g)).toHaveLength(1)
    expect(template).not.toContain("name: 'metodo-")
  })

  it('las entradas usan el mismo estilo de fila que los capítulos y van después de ellos', () => {
    expect(NEW_SECTION.indexOf('@click="abrirCapitulo(ch.step)"')).toBeLessThan(
      NEW_SECTION.indexOf('@click="abrirRutas"'),
    )
    expect(NEW_SECTION.indexOf('@click="abrirRutas"')).toBeLessThan(
      NEW_SECTION.indexOf('@click="abrirFormatos"'),
    )
    const rows = NEW_SECTION.match(/class="guia-home__row"/g) ?? []
    expect(rows).toHaveLength(3)
    // Las dos entradas reservan la columna del número romano (vacía) para que su texto quede alineado con los capítulos.
    expect(NEW_SECTION.match(/class="guia-home__roman"/g)).toHaveLength(3)
    expect(NEW_SECTION).toContain('<span class="guia-home__roman" aria-hidden="true" />')
  })
})

describe('links del cierre de cada capítulo', () => {
  it('metodoLinksFor se llama una sola vez y solo con la condición del modo método', () => {
    expect(PLAYER.match(/metodoLinksFor\(/g)).toHaveLength(1)
    const at = PLAYER.indexOf('const metodoLinks = computed(')
    expect(at).toBeGreaterThanOrEqual(0)
    const block = PLAYER.slice(at, PLAYER.indexOf('\n)', at))
    expect(block).toContain('isMetodo &&')
    expect(block).toContain("screen.value?.kind === 'cierre'")
    expect(block).toContain('metodoLinksFor(chapter.value.step, ANATOMIA_ALUMNOS_ENABLED)')
    expect(block).toContain(': []')
  })

  it('el título de los links solo viaja en El método', () => {
    expect(PLAYER).toContain(':links-title="isMetodo ? METODO_COPY.linksTitle : null"')
  })

  it('onLink solo actúa en El método y deja la navegación en metodo-nav (la página no nombra router.push)', () => {
    const at = PLAYER.indexOf('function onLink(')
    expect(at).toBeGreaterThanOrEqual(0)
    const body = PLAYER.slice(at, PLAYER.indexOf('\nfunction onSkip', at))
    expect(body).toContain('if (isMetodo) openMetodoLink(router, routeName, log)')
    expect(PLAYER).not.toContain('router.push')
  })

  it('openMetodoLink va por nombre de ruta, comprueba que exista y no escribe nada', () => {
    const at = NAV.indexOf('export function openMetodoLink(')
    expect(at).toBeGreaterThanOrEqual(0)
    const body = NAV.slice(at)
    expect(body).toContain('router.hasRoute(routeName)')
    expect(body).toContain('router.push({ name: routeName })')
    expect(body).not.toMatch(/window\.location|path:|http|completeStep|skipStep|track|Store/)
  })

  it('la pantalla del cierre dibuja los links solo si hay, y los avisa con el evento link', () => {
    expect(VIEW).toContain('v-if="links.length > 0"')
    expect(VIEW).toContain('@click.stop="emit(\'link\', link.routeName)"')
    expect(VIEW).toContain('links: () => []')
    expect(stripComments(VIEW)).not.toMatch(/useRouter|router\.push/)
  })
})
