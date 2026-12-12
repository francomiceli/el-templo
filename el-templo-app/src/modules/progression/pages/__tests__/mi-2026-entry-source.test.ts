import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { YEAR_SCREEN_COPY } from 'src/modules/share/year-copy'

// Fase 225, plan 10 (D-13, D-25, T-225-22, T-225-23): la entrada «Mi 2026 en El Templo» de Mi Templo.
// No hay @vue/test-utils, así que los componentes se leen como texto (mismo método que
// mi-templo-gift-source).

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
}

function stripComments(text: string): string {
  return text
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
}

const ENTRY = read('../../components/Mi2026Entry.vue')
const ENTRY_TEMPLATE = stripComments(ENTRY.slice(0, ENTRY.indexOf('<script'))).replace(/\s+/g, ' ')
const ENTRY_SCRIPT = stripComments(ENTRY.slice(ENTRY.indexOf('<script'), ENTRY.indexOf('<style')))

const PAGE = read('../MiTemplo.vue')
const PAGE_TEMPLATE = stripComments(PAGE.slice(0, PAGE.indexOf('<script')))
const PAGE_SCRIPT = stripComments(PAGE.slice(PAGE.indexOf('<script'), PAGE.indexOf('<style')))

describe('Mi2026Entry.vue (fuente)', () => {
  it('pide el resumen al montarse con el cliente de la 225', () => {
    expect(ENTRY_SCRIPT).toContain("from 'src/modules/share/year-api'")
    expect(ENTRY_SCRIPT).toContain('await fetchYearSummary()')
    expect(ENTRY_SCRIPT).toMatch(/onMounted\(\(\) => \{\s*void load\(\)/)
  })

  it('maneja los tres estados: oculta, presentación y bienvenida', () => {
    expect(ENTRY_SCRIPT).toContain("kind: 'hidden'")
    expect(ENTRY_SCRIPT).toContain("kind: 'presentation'")
    expect(ENTRY_SCRIPT).toContain("kind: 'welcome'")
    // eligible:false (menores y no alumnos) no pinta nada.
    expect(ENTRY_SCRIPT).toMatch(/if \(!summary\.eligible\) \{\s*state\.value = \{ kind: 'hidden' \}/)
    expect(ENTRY_SCRIPT).toContain("summary.entry === 'welcome'")
    expect(ENTRY_TEMPLATE).toContain('v-if="view"')
  })

  it('un error del pedido se atrapa, se registra y deja la entrada oculta', () => {
    const catchBlock = ENTRY_SCRIPT.slice(ENTRY_SCRIPT.indexOf('catch (err: unknown)'))
    expect(catchBlock).toContain("state.value = { kind: 'hidden' }")
    expect(catchBlock).toContain('log.warn(')
    expect(ENTRY_SCRIPT).toContain("createLogger('mi-2026-entry')")
    expect(ENTRY_SCRIPT).not.toMatch(/console\./)
  })

  it('los textos salen de YEAR_SCREEN_COPY (título, renglón y bienvenida)', () => {
    expect(ENTRY_SCRIPT).toContain('YEAR_SCREEN_COPY.barTitle')
    expect(ENTRY_SCRIPT).toContain('YEAR_SCREEN_COPY.entry.line(')
    expect(ENTRY_SCRIPT).toContain('YEAR_SCREEN_COPY.welcome.entryTitle')
    expect(ENTRY_SCRIPT).toContain('YEAR_SCREEN_COPY.welcome.notice')
    // Ningún texto del resumen escrito a mano en el componente.
    const written = ENTRY_TEMPLATE + ENTRY_SCRIPT
    expect(written).not.toContain(YEAR_SCREEN_COPY.barTitle)
    expect(written).not.toContain(YEAR_SCREEN_COPY.welcome.entryTitle)
    expect(written).not.toContain('para compartir')
  })

  it('el título de la bienvenida es el pedido: «Tu camino en El Templo recién empieza»', () => {
    expect(YEAR_SCREEN_COPY.welcome.entryTitle).toBe('Tu camino en El Templo recién empieza')
    expect(YEAR_SCREEN_COPY.barTitle).toBe('Mi 2026 en El Templo')
  })

  it('al tocarla abre /mi-2026 sin ?paso (entra por la presentación)', () => {
    expect(ENTRY_TEMPLATE).toContain('@click="openYear"')
    const open = ENTRY_SCRIPT.slice(ENTRY_SCRIPT.indexOf('function openYear'))
    expect(open).toContain("name: 'mi-2026'")
    expect(open.slice(0, open.indexOf('\n}'))).not.toContain('paso')
  })

  it('no deja nada vivo: sin onUnmounted, escribe estado solo si sigue montada', () => {
    expect(ENTRY_SCRIPT).not.toContain('onUnmounted')
    expect(ENTRY_SCRIPT).toContain('onBeforeUnmount(')
    expect(ENTRY_SCRIPT).toContain('disposed = true')
    expect(ENTRY_SCRIPT.match(/if \(disposed\) return/g) ?? []).toHaveLength(2)
  })

  it('es un botón accesible, sin v-html y sin palabras prohibidas', () => {
    expect(ENTRY_TEMPLATE).toMatch(/<button[^>]*type="button"/)
    expect(ENTRY_TEMPLATE).not.toContain('v-html')
    expect(ENTRY).not.toMatch(/wrapped|ranking|promo/i)
    expect(ENTRY_TEMPLATE).not.toMatch(/\bclase/i)
    // Paleta cálida: sin azules ni la paleta fría de Quasar.
    expect(ENTRY.slice(ENTRY.indexOf('<style'))).not.toMatch(/#(?:00|1[0-9a-f])[0-9a-f]{2}f|blue/i)
  })
})

describe('MiTemplo.vue incluye la entrada (fuente)', () => {
  it('la importa y la pinta una sola vez', () => {
    expect(PAGE_SCRIPT).toContain("import Mi2026Entry from '../components/Mi2026Entry.vue'")
    expect(PAGE_TEMPLATE.match(/<Mi2026Entry\s*\/>/g) ?? []).toHaveLength(1)
  })

  it('va justo debajo de la card de hoy, antes del comienzo y de todo lo demás (Franco, 2026-12-12)', () => {
    const at = PAGE_TEMPLATE.indexOf('<Mi2026Entry')
    // La card de hoy sigue siendo lo primero que se ve.
    expect(PAGE_TEMPLATE.indexOf('<PermissionBanner')).toBeLessThan(
      PAGE_TEMPLATE.indexOf('<TodayCard'),
    )
    expect(PAGE_TEMPLATE.indexOf('<TodayCard')).toBeLessThan(at)
    expect(PAGE_TEMPLATE.indexOf('<InvitationCodeDialog')).toBeLessThan(at)
    for (const below of ['<ComienzoCard', '<EncuentroCard', '<NovedadesCard', '<CheckInPanel', '<GeneralContent']) {
      expect(PAGE_TEMPLATE.indexOf(below)).toBeGreaterThan(at)
    }
  })
})
