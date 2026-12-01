import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 220 (plan 05, propuesta 11, NAV-04): la fila "Tu plan" de Perfil sigue yendo directo a
// Planes (no a la portada) y su enlace dice "Ver planes", como el botón de la tarjeta de Oráculo.
// No hay @vue/test-utils (y no se instala): se lee ProfilePage.vue como texto.

const SOURCE = readFileSync(fileURLToPath(new URL('../ProfilePage.vue', import.meta.url)), 'utf8')

function stripComments(text: string): string {
  return text
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
}

const CODE = stripComments(SOURCE)
const SCRIPT = CODE.slice(CODE.indexOf('<script'), CODE.indexOf('</script>'))
const PLAN_ROW =
  CODE.match(/<router-link\b[^>]*to="\/planes"[^>]*>[\s\S]*?<\/router-link>/)?.[0] ?? ''

describe('ProfilePage: fila "Tu plan" (lectura del .vue)', () => {
  it('se encontró la fila y el script', () => {
    expect(PLAN_ROW.length).toBeGreaterThan(100)
    expect(SCRIPT.length).toBeGreaterThan(500)
  })

  it('sigue siendo un router-link directo a /planes (NAV-04)', () => {
    expect(PLAN_ROW).toMatch(/^<router-link\b[^>]*\bto="\/planes"/)
    expect(PLAN_ROW).not.toContain('guia-inicio')
  })

  it('el enlace sale de PLAN_CARD_COPY.ctaView y no dice "Ver en Planes"', () => {
    expect(CODE).not.toContain('Ver en Planes')
    expect(PLAN_ROW).toContain('{{ PLAN_CARD_COPY.ctaView }}')
    expect(SCRIPT).toContain("from 'src/constants/oraculo-copy'")
  })
})
