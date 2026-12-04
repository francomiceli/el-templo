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

// Fase 220 (plan 05, D-10, propuesta 15, T-220-18): el enlace de vuelta a Oráculo es lo único que
// se suma a la plantilla de Planes.
const TEMPLATE = stripComments(SOURCE.slice(0, scriptStart))
const BACK_LINK = TEMPLATE.match(/<router-link\b[\s\S]*?<\/router-link>/)?.[0] ?? ''

describe('PlanesPage: enlace de vuelta a Oráculo (lectura del .vue)', () => {
  it('el enlace existe, es un router-link y va ANTES de "Tu plan"', () => {
    expect(BACK_LINK).toContain('planes-back')
    const backAt = TEMPLATE.indexOf('planes-back')
    const tuPlanAt = TEMPLATE.indexOf('view.tuPlan')
    expect(backAt).toBeGreaterThan(-1)
    expect(tuPlanAt).toBeGreaterThan(backAt)
  })

  it('no depende de ningún v-if: se ve también mientras carga y en escritorio', () => {
    expect(BACK_LINK).not.toContain('v-if')
    expect(BACK_LINK).not.toContain('v-show')
  })

  it('lleva a la ruta de la portada por nombre, nunca con router.back()', () => {
    expect(BACK_LINK).toContain('ORACULO_HOME_ROUTE_NAME')
    expect(SCRIPT).not.toContain('router.back(')
    expect(TEMPLATE).not.toContain('$router.back')
  })

  it('la palabra "Oráculo" sale de la constante, no de la plantilla', () => {
    expect(BACK_LINK).toContain('ORACULO_TAB_LABEL')
    expect(TEMPLATE).not.toContain('Oráculo')
  })

  it('222.1-12: "Tu plan" y su esqueleto van en terracota, como en Oráculo', () => {
    const card = TEMPLATE.match(/<TuPlanCard\b[^>]*>/)?.[0] ?? ''
    expect(card).toContain('tone="terracota"')
    const skeleton = TEMPLATE.match(/<TuPlanCardSkeleton\b[^>]*>/)?.[0] ?? ''
    expect(skeleton).toContain('tone="terracota"')
    // Mismo tono que usa Oráculo para su tarjeta.
    const oraculo = readFileSync(
      fileURLToPath(new URL('../../components/OraculoPlanCard.vue', import.meta.url)),
      'utf8',
    )
    expect(oraculo).toContain('tone="terracota"')
  })

  it('el resto de Planes sigue igual', () => {
    expect(TEMPLATE).toContain('Planes por objetivos')
    expect(TEMPLATE).toContain('Planes regulares')
    expect(TEMPLATE).toContain('No pudimos cargar tu plan.')
    expect(TEMPLATE).toContain('<TuPlanCard')
  })
})
