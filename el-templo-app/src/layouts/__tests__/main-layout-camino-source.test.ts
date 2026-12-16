import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 228 (plan 17, P-15): lo que `MainLayout.vue` hace por Tu camino. El layout no se puede montar en un
// test (no hay @vue/test-utils), así que se lee como texto, igual que `main-layout-source.test.ts`.

const SOURCE = readFileSync(fileURLToPath(new URL('../MainLayout.vue', import.meta.url)), 'utf8')

function stripLineAndBlockComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')
}

const SCRIPT = stripLineAndBlockComments(
  SOURCE.slice(SOURCE.indexOf('<script'), SOURCE.indexOf('</script>')),
)

describe('MainLayout: la Guía no se abre sola para el camino nuevo (P-15)', () => {
  const FROM = SCRIPT.indexOf('decideIntroAutoOpen(')

  it('el modo de entrada sale del perfil y va dentro del objeto de decideIntroAutoOpen', () => {
    expect(FROM).toBeGreaterThanOrEqual(0)
    const call = SCRIPT.slice(FROM, SCRIPT.indexOf("if (decision === 'wait')", FROM))
    expect(call).toContain('caminoMode: resolveCaminoEntryMode(profile)')
    // Antes de `comienzo:` (el test de 222.1 corta el objeto en el primer `})`).
    expect(call.indexOf('caminoMode:')).toBeLessThan(
      call.indexOf('comienzo: comienzoAutoOpenStatus('),
    )
  })

  it('la regla vive en la función pura: el layout no compara el modo por su cuenta', () => {
    expect(SCRIPT.match(/caminoMode:\s*resolveCaminoEntryMode\(/g) ?? []).toHaveLength(1)
    expect(SCRIPT).not.toContain("=== 'nuevo'")
    expect(SCRIPT).not.toContain("!== 'viejo'")
  })

  it('el camino se pasa en un solo lugar', () => {
    expect(SCRIPT.match(/resolveCaminoEntryMode\(/g) ?? []).toHaveLength(1)
  })
})

describe('MainLayout: cierre de sesión limpia el camino nuevo', () => {
  const comienzo = SCRIPT.indexOf('comienzoStore.reset()')
  const caminoReset = SCRIPT.indexOf('caminoStore.reset()')
  const eventsReset = SCRIPT.indexOf('resetCaminoEvents()', SCRIPT.indexOf('caminoStore.reset()'))
  const plan = SCRIPT.indexOf('planSummaryStore.reset()')

  it('caminoStore.reset() y resetCaminoEvents() aparecen una vez cada uno en el cuerpo', () => {
    expect(SCRIPT.match(/caminoStore\.reset\(\)/g) ?? []).toHaveLength(1)
    expect(SCRIPT.match(/resetCaminoEvents\(\)/g) ?? []).toHaveLength(1)
  })

  it('van en la rama de logout, después de comienzoStore.reset() y antes de planSummaryStore.reset()', () => {
    expect(comienzo).toBeGreaterThanOrEqual(0)
    expect(caminoReset).toBeGreaterThan(comienzo)
    expect(eventsReset).toBeGreaterThan(caminoReset)
    expect(plan).toBeGreaterThan(eventsReset)
  })

  it('están en la rama else del watch de isAuthenticated, sin cerrar ninguna llave de por medio', () => {
    const branch = SCRIPT.lastIndexOf('} else {', caminoReset)
    expect(branch).toBeGreaterThanOrEqual(0)
    expect(SCRIPT.slice(branch, caminoReset)).toContain('avisosStore.reset()')
    expect(SCRIPT.slice(branch + 1, eventsReset)).not.toContain('}')
  })

  it('el layout instancia el store pero no lo carga (lo hace la tarjeta)', () => {
    expect(SCRIPT).toContain('const caminoStore = useCaminoStore()')
    expect(SCRIPT).not.toContain('caminoStore.load(')
  })
})
