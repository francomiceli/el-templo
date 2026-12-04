import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 222.1 (plan 07, D-07, DP-6): abrir la ficha de un ejercicio en "Tus músculos" cuenta como leer la
// sección VI. No hay @vue/test-utils (y no se instala): se lee el .vue como texto.

const SOURCE = readFileSync(
  fileURLToPath(new URL('../TuCuerpoFichaPage.vue', import.meta.url)),
  'utf8',
)

function stripCodeComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
}

const SCRIPT_START = SOURCE.indexOf('<script')
const STYLE_START = SOURCE.indexOf('\n<style')
const SCRIPT = stripCodeComments(SOURCE.slice(SCRIPT_START, STYLE_START))

/** Cuerpo de la llamada `head( ... )` con paréntesis balanceados. */
function callAfter(text: string, head: string): string {
  const at = text.indexOf(head)
  expect(at, `no se encontró ${head}`).toBeGreaterThanOrEqual(0)
  const open = at + head.length - 1
  let depth = 0
  for (let i = open; i < text.length; i++) {
    if (text[i] === '(') depth++
    if (text[i] === ')') {
      depth--
      if (depth === 0) return text.slice(open + 1, i)
    }
  }
  throw new Error(`paréntesis sin cerrar después de ${head}`)
}

describe('TuCuerpoFichaPage: abrir una ficha cuenta como leer Tus músculos (lectura del .vue)', () => {
  it('importa useComienzoStore y la constante de la sección VI', () => {
    expect(SCRIPT).toMatch(/import \{ useComienzoStore \} from 'src\/stores\/useComienzoStore'/)
    expect(SCRIPT).toMatch(
      /import \{ COMIENZO_MUSCULOS_SECTION \} from 'src\/modules\/guia\/comienzo-sections'/,
    )
  })

  it('llama markReadIfCurrent una sola vez, con la sección VI', () => {
    expect(SCRIPT.match(/markReadIfCurrent\(/g)).toHaveLength(1)
    expect(SCRIPT).toContain('markReadIfCurrent(COMIENZO_MUSCULOS_SECTION)')
  })

  it('la llamada vive en un watch de ruta (con la ficha cargada), no en onMounted', () => {
    const watchBody = callAfter(SCRIPT, 'watch(').replace(/\s+/g, ' ').trim()
    expect(watchBody).toMatch(/^ruta, \(r\) => \{ if \(r\) void comienzoStore\.markReadIfCurrent\(/)
    expect(watchBody).toContain('immediate: true')
    const mountedBody = callAfter(SCRIPT, 'onMounted(')
    expect(mountedBody).not.toContain('markReadIfCurrent')
    expect(mountedBody).toContain('store.cargar()')
  })
})
