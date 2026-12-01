import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 220 (plan 01): no hay @vue/test-utils (y no se instala), así que se lee PlanesPage.vue como
// texto, como `community-consent-dialog-source.test.ts`. Fija de dónde pide el resumen la pantalla
// de Planes y que sigue siendo ella (y solo ella) la que marca "visto" (D-13).

const SOURCE = readFileSync(fileURLToPath(new URL('../PlanesPage.vue', import.meta.url)), 'utf8')

function stripComments(text: string): string {
  return text
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
}

const scriptStart = SOURCE.indexOf('<script')
const scriptEnd = SOURCE.indexOf('</script>')
const SCRIPT = stripComments(SOURCE.slice(scriptStart, scriptEnd))

describe('PlanesPage: de dónde sale el resumen del plan (lectura del .vue)', () => {
  it('el script se separó bien de la plantilla y de los estilos', () => {
    expect(scriptStart).toBeGreaterThan(0)
    expect(scriptEnd).toBeGreaterThan(scriptStart)
    expect(SCRIPT.length).toBeGreaterThan(500)
  })

  it('pide el resumen por el store compartido y no por la API directa', () => {
    expect(SCRIPT).toContain('planSummaryStore.load(')
    expect(SCRIPT).not.toContain('fetchPlanSummary')
  })

  it('D-13: Planes es quien marca "visto" y apaga la pelotita local', () => {
    expect(SCRIPT).toContain('markPlanSummarySeen(')
    expect(SCRIPT).toContain('clearPlanUpdateUnseen(')
  })

  it('"hoy" sale de branchToday y no de todayInTz directo', () => {
    expect(SCRIPT).toContain('branchToday(')
    expect(SCRIPT).not.toContain('todayInTz(')
  })

  it('una falla se sigue reportando como error con el mismo mensaje', () => {
    expect(SCRIPT).toContain("log.error('Failed to load plan summary'")
  })

  it('la vista sigue saliendo de resolvePlanesView', () => {
    expect(SCRIPT).toContain('resolvePlanesView(')
  })
})
