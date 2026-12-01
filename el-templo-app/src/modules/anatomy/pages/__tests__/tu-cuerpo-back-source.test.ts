import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 220 (plan 05, D-10): la flecha de Tus músculos sigue yendo a la portada, que ahora es
// Oráculo. No hay @vue/test-utils (y no se instala): se lee TuCuerpoPage.vue como texto.

const SOURCE = readFileSync(fileURLToPath(new URL('../TuCuerpoPage.vue', import.meta.url)), 'utf8')

function stripComments(text: string): string {
  return text
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
}

const CODE = stripComments(SOURCE)
const SCRIPT = CODE.slice(CODE.indexOf('<script'), CODE.indexOf('</script>'))
const BACK_TAG = CODE.match(/<button\b[^>]*\btu-cuerpo__back\b[^>]*>[\s\S]*?<\/button>/)?.[0] ?? ''

describe('TuCuerpoPage: volver a Oráculo (lectura del .vue)', () => {
  it('se encontró el botón de volver y el script', () => {
    expect(BACK_TAG).toContain('tu-cuerpo__back')
    expect(SCRIPT.length).toBeGreaterThan(200)
  })

  it('no quedan el texto ni la función viejos', () => {
    expect(CODE).not.toContain('Volver a la Guía')
    expect(CODE).not.toContain('volverALaGuia')
  })

  it('el texto accesible sale de ORACULO_BACK_ARIA y el clic llama a volverAOraculo', () => {
    expect(BACK_TAG).toContain(':aria-label="ORACULO_BACK_ARIA"')
    expect(BACK_TAG).toContain('@click="volverAOraculo"')
    expect(BACK_TAG).not.toMatch(/\saria-label="/)
  })

  it('navega a la portada por el nombre de ruta de la barra', () => {
    const fn = SCRIPT.match(/function volverAOraculo\(\)[\s\S]*?\n}/)?.[0] ?? ''
    expect(fn).toContain('router.push({ name: ORACULO_HOME_ROUTE_NAME })')
    expect(SCRIPT).toContain("from 'src/utils/nav-tabs'")
    expect(SCRIPT).toContain("from 'src/constants/oraculo-copy'")
  })

  it('el ícono sigue siendo la flecha', () => {
    expect(BACK_TAG).toContain('name="arrow_back"')
  })
})
