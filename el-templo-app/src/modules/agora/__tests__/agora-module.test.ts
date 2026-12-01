import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { AGORA_TAB_LABEL, AGORA_PLACEHOLDER_COPY } from 'src/constants/oraculo-copy'
import {
  AGORA_PATH,
  AGORA_ROUTE_NAME,
  NAV_TABS,
  isNavTabActive,
  navTabIcon,
} from 'src/utils/nav-tabs'
import routes from '../routes'
import { manifest } from '../index'

// Fase 220 (plan 05, D-16, DP-20): Ágora existe antes de que la barra cambie. No hay
// @vue/test-utils (y no se instala): la pantalla y el registro se leen como texto.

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
  it('hay exactamente una ruta y se llama como dice la barra', () => {
    expect(routes).toHaveLength(1)
    expect(routes[0]?.name).toBe(AGORA_ROUTE_NAME)
  })

  it('el path (sin barra, cuelga del layout) es la dirección de la barra', () => {
    expect('/' + String(routes[0]?.path)).toBe(AGORA_PATH)
  })

  it('exige sesión como las demás rutas del layout (T-220-16)', () => {
    expect(routes[0]?.meta?.requiresAuth).toBe(true)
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

describe('Ágora: pantalla provisoria (lectura del .vue)', () => {
  it('el archivo se separó bien en plantilla y script', () => {
    expect(TEMPLATE.length).toBeGreaterThan(100)
    expect(SCRIPT.length).toBeGreaterThan(50)
  })

  it('un solo <h1>', () => {
    expect(TEMPLATE.match(/<h1\b/g) ?? []).toHaveLength(1)
  })

  it('no hay nada tocable ni punto de novedad', () => {
    for (const forbidden of ['<button', '<a ', 'router-link', 'q-btn', '@click', 'NoveltyDot']) {
      expect(TEMPLATE, forbidden).not.toContain(forbidden)
    }
  })

  it('el ícono sale de la lista de botones, sin repetir su nombre', () => {
    expect(SCRIPT).toContain("navTabIcon('agora')")
    expect(PAGE).not.toContain('groups')
  })

  it('los textos salen de las constantes: la plantilla no escribe "Ágora" ni "Muy pronto"', () => {
    expect(TEMPLATE).not.toContain('Ágora')
    expect(TEMPLATE).not.toContain(AGORA_PLACEHOLDER_COPY.soon)
    expect(TEMPLATE).toContain('AGORA_TAB_LABEL')
    expect(TEMPLATE).toContain('AGORA_PLACEHOLDER_COPY.text')
    expect(TEMPLATE).toContain('AGORA_PLACEHOLDER_COPY.soon')
  })

  it('sin lógica ni datos: el script no tiene stores, axios ni fetch', () => {
    for (const forbidden of ['Store', 'axios', 'fetch']) {
      expect(SCRIPT, forbidden).not.toContain(forbidden)
    }
  })
})

describe('Ágora: registro en boot/modules.ts', () => {
  it('se registra en el router y entra en la lista de manifiestos', () => {
    expect(MODULES_BOOT).toContain('registerAgora(router)')
    const list = MODULES_BOOT.slice(MODULES_BOOT.indexOf('export const modules = ['))
    expect(list.slice(0, list.indexOf(']'))).toContain('agoraManifest')
  })
})
