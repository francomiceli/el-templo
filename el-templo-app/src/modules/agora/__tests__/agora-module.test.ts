import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { AGORA_TAB_LABEL } from 'src/constants/oraculo-copy'
import {
  AGORA_ENCUENTROS_PATH,
  AGORA_ENCUENTROS_ROUTE_NAME,
  AGORA_OLIMPO_PATH,
  AGORA_OLIMPO_ROUTE_NAME,
  AGORA_PATH,
  AGORA_ROUTE_NAME,
  NAV_TABS,
  isNavTabActive,
  navTabIcon,
} from 'src/utils/nav-tabs'
import routes from '../routes'
import { manifest } from '../index'

// Fase 220 (plan 05, D-16, DP-20): Ágora existe antes de que la barra cambie. No hay
// @vue/test-utils (y no se instala): la pantalla y el registro se leen como texto. Fase 221 (plan 16): la
// pantalla provisoria se reemplazó por la real; lo que dibuja se prueba en `agora-encuentros-source.test.ts`.

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
}

function stripComments(text: string): string {
  return text
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
}

const PAGE = stripComments(read('../pages/AgoraPage.vue'))
const TEMPLATE = PAGE.slice(0, PAGE.indexOf('<script'))
const SCRIPT = PAGE.slice(PAGE.indexOf('<script'), PAGE.indexOf('</script>'))
const MODULES_BOOT = stripComments(read('../../../boot/modules.ts'))

describe('Ágora: ruta (D-16)', () => {
  it('hay tres rutas (sketch 048): la portada, el detalle del Olimpo y la lista de encuentros', () => {
    expect(routes.map((r) => r.name)).toEqual([
      AGORA_ROUTE_NAME,
      AGORA_OLIMPO_ROUTE_NAME,
      AGORA_ENCUENTROS_ROUTE_NAME,
    ])
  })

  it('el path de la portada (sin barra, cuelga del layout) es la dirección de la barra', () => {
    expect('/' + String(routes[0]?.path)).toBe(AGORA_PATH)
  })

  it('el detalle y la lista cuelgan de /agora', () => {
    expect('/' + String(routes[1]?.path)).toBe(AGORA_OLIMPO_PATH)
    expect('/' + String(routes[2]?.path)).toBe(AGORA_ENCUENTROS_PATH)
    for (const path of [AGORA_OLIMPO_PATH, AGORA_ENCUENTROS_PATH]) {
      expect(path.startsWith(AGORA_PATH + '/')).toBe(true)
    }
  })

  it('exigen sesión como las demás rutas del layout (T-220-16)', () => {
    for (const route of routes) expect(route.meta?.requiresAuth).toBe(true)
  })

  it('las tres dejan marcado el botón Ágora de la barra', () => {
    const tab = NAV_TABS.find((t) => t.key === 'agora')
    expect(tab).toBeDefined()
    if (!tab) return
    for (const path of [AGORA_PATH, AGORA_OLIMPO_PATH, AGORA_ENCUENTROS_PATH]) {
      expect(isNavTabActive(tab, path), path).toBe(true)
    }
  })

  describe('el aviso del lunes entra por la portada y abre directo el detalle del Olimpo (221 D-20)', () => {
    type Guard = (to: { query: Record<string, string> }) => unknown
    const guard = routes[0]?.beforeEnter as Guard

    it('con la dirección exacta del aviso redirige al Olimpo y conserva la query', () => {
      const query = { semana: 'pasada', sedes: 'todas' }
      expect(guard({ query })).toEqual({ name: AGORA_OLIMPO_ROUTE_NAME, query, replace: true })
    })

    it('sin query, o con cualquier otra cosa, entra a la portada de siempre', () => {
      expect(guard({ query: {} })).toBe(true)
      expect(guard({ query: { semana: 'pasada' } })).toBe(true)
      expect(guard({ query: { semana: 'otra', sedes: 'todas' } })).toBe(true)
      expect(guard({ query: { semana: 'esta', sedes: '3' } })).toBe(true)
    })
  })

  it('el botón Ágora de la barra apunta a esa dirección y la marca', () => {
    const tab = NAV_TABS.find((t) => t.key === 'agora')
    expect(tab).toBeDefined()
    if (!tab) return
    expect(tab.to).toBe(AGORA_PATH)
    expect(isNavTabActive(tab, AGORA_PATH)).toBe(true)
  })
})

describe('Ágora: manifiesto', () => {
  it('toma etiqueta, ícono y dirección de la barra', () => {
    expect(manifest.name).toBe('agora')
    expect(manifest.label).toBe(AGORA_TAB_LABEL)
    expect(manifest.icon).toBe(navTabIcon('agora'))
    expect(manifest.basePath).toBe(AGORA_PATH)
    expect(manifest.routes).toBe(routes)
  })
})

describe('Ágora: la página (lectura del .vue)', () => {
  it('el archivo se separó bien en plantilla y script', () => {
    expect(TEMPLATE.length).toBeGreaterThan(100)
    expect(SCRIPT.length).toBeGreaterThan(50)
  })

  it('un solo <h1>', () => {
    expect(TEMPLATE.match(/<h1\b/g) ?? []).toHaveLength(1)
  })

  it('usa el store de Ágora (fase 221): ya no es la pantalla provisoria sin datos', () => {
    expect(SCRIPT).toContain('useAgoraStore')
  })

  it('no importa los textos de la pantalla provisoria (se borraron)', () => {
    expect(PAGE).not.toContain(['AGORA', 'PLACEHOLDER', 'COPY'].join('_'))
    expect(TEMPLATE).toContain('AGORA_TAB_LABEL')
  })
})

describe('Ágora: registro en boot/modules.ts', () => {
  it('se registra en el router y entra en la lista de manifiestos', () => {
    expect(MODULES_BOOT).toContain('registerAgora(router)')
    const list = MODULES_BOOT.slice(MODULES_BOOT.indexOf('export const modules = ['))
    expect(list.slice(0, list.indexOf(']'))).toContain('agoraManifest')
  })
})
