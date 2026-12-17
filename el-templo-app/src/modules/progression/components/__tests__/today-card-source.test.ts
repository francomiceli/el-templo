import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Sketch 070 (2026-12-17): el título de la card de hoy ya no reserva 2 renglones. Con un título de
// 1 renglón («Remos») quedaba un hueco antes de la pill. El esqueleto de carga sí sigue reservando
// 2. No hay @vue/test-utils, así que se lee el .vue como texto (mismo método que comienzo-card-source).

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
}

function stripCodeComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
}

const SOURCE = read('../TodayCard.vue')
const STYLE = stripCodeComments(SOURCE.slice(SOURCE.indexOf('\n<style')))

/** El bloque de un selector anidado hasta su primera llave de cierre (sin bloques internos). */
function styleBlock(selector: string): string {
  const at = STYLE.indexOf(selector)
  expect(at, `no se encontró ${selector}`).toBeGreaterThanOrEqual(0)
  return STYLE.slice(at, STYLE.indexOf('}', at) + 1)
}

describe('TodayCard: alto del título (sketch 070)', () => {
  it('el título no reserva alto: 1 renglón ocupa 1', () => {
    const title = styleBlock('&__title {')
    expect(title).not.toMatch(/min-height/)
    expect(title).not.toMatch(/(^|[^-])height:/m)
  })

  it('el título sigue cortando en 2 renglones y respeta los saltos del modelo', () => {
    const title = styleBlock('&__title {')
    expect(title).toMatch(/-webkit-line-clamp:\s*2;/)
    expect(title).toMatch(/white-space:\s*pre-line;/)
    expect(title).toMatch(/line-height:\s*1\.15;/)
    expect(title).toMatch(/font-size:\s*28px;/)
  })

  it('el esqueleto de carga reserva 2 renglones de título', () => {
    expect(styleBlock('&--title {')).toMatch(/height:\s*calc\(28px \* 1\.15 \* 2\);/)
  })

  it('la línea de estado conserva su alto fijo', () => {
    expect(styleBlock('&__status {')).toMatch(/height:\s*28px;/)
  })
})
