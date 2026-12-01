import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 221 (plan 18, COM-01 a COM-05, D-06 a D-18): la lista del Olimpo, la fila propia, los carteles y el panel
// que los conecta con el store. No hay @vue/test-utils: se leen los .vue como texto. La plantilla se compara
// con los espacios colapsados y sin comentarios.

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
}

function stripHtmlComments(text: string): string {
  return text.replace(/<!--[\s\S]*?-->/g, '')
}

function stripCodeComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
}

interface Sfc {
  template: string
  script: string
  style: string
}

function split(source: string): Sfc {
  const scriptStart = source.indexOf('<script')
  const styleStart = source.indexOf('<style')
  return {
    template: stripHtmlComments(source.slice(0, scriptStart)).replace(/\s+/g, ' '),
    script: stripCodeComments(source.slice(scriptStart, styleStart)),
    style: stripCodeComments(source.slice(styleStart)),
  }
}

const BOARD = split(read('../OlimpoBoard.vue'))
const GATE = split(read('../OlimpoGate.vue'))

/** Etiqueta de apertura (hasta su `>`) que contiene `marker`. */
function openingTag(text: string, marker: string): string {
  const at = text.indexOf(marker)
  expect(at, `no se encontró ${marker}`).toBeGreaterThanOrEqual(0)
  return text.slice(text.lastIndexOf('<', at), text.indexOf('>', at) + 1)
}

/** Bloque de estilos de un selector: desde `selector {` hasta la primera llave que cierra, con espacios colapsados. */
function styleBlock(style: string, selector: string): string {
  const at = style.indexOf(`${selector} {`)
  expect(at, `no se encontró ${selector}`).toBeGreaterThanOrEqual(0)
  return style.slice(at, style.indexOf('}', at)).replace(/\s+/g, ' ')
}

const MEASURING = ['getBoundingClientRect', 'offsetWidth', 'offsetHeight', 'ResizeObserver']

function expectNoMeasuring(sfc: Sfc): void {
  for (const forbidden of MEASURING) {
    expect(sfc.script, forbidden).not.toContain(forbidden)
    expect(sfc.template, forbidden).not.toContain(forbidden)
  }
}

function expectNoMotion(sfc: Sfc): void {
  for (const forbidden of ['transition:', 'animation:', '@keyframes']) {
    expect(sfc.style, forbidden).not.toContain(forbidden)
  }
}

describe('OlimpoBoard: la lista (D-06 a D-08, D-14, D-15)', () => {
  it('es una lista no numerada con nombre y filas con su aria, lo visible oculto', () => {
    expect(BOARD.template).not.toContain('<ol')
    const ul = openingTag(BOARD.template, '<ul')
    expect(ul).toContain('role="list"')
    expect(ul).toContain(':aria-label="listLabel"')
    const li = openingTag(BOARD.template, 'v-for="(row, index) in rows"')
    expect(li.startsWith('<li')).toBe(true)
    expect(li).toContain(':aria-label="row.aria"')
    expect(BOARD.template).toContain('<span class="olimpo-row__inner" aria-hidden="true">')
  })

  it('las filas salen de un v-for sobre rows y usan MemberAvatar de 40', () => {
    expect(BOARD.template).toContain('<MemberAvatar')
    expect(BOARD.template.match(/:size="40"/g)?.length).toBeGreaterThanOrEqual(2)
    expect(BOARD.template).toContain('{{ row.rankLabel }}')
    expect(BOARD.template).toContain('{{ row.name }}')
    expect(BOARD.template).toContain('{{ row.auraText }}')
  })

  it('las filas no se tocan: sin click, rol de botón o enlace, ni tabindex', () => {
    const rows = BOARD.template.slice(
      BOARD.template.indexOf('<ul'),
      BOARD.template.indexOf('</ul>'),
    )
    for (const forbidden of ['@click', 'role="button"', 'role="link"', 'tabindex']) {
      expect(rows, forbidden).not.toContain(forbidden)
    }
  })

  it('la línea del corte va una sola vez y solo si hay cutLine', () => {
    expect(BOARD.template.match(/\{\{ cutLine \}\}/g)?.length).toBe(1)
    const tag = openingTag(BOARD.template, 'class="olimpo-cut"')
    expect(tag).toContain('v-if="cutLine"')
  })

  it('la fila propia es un <p> con su aria, fuera de la lista y solo con me', () => {
    const tag = openingTag(BOARD.template, 'class="olimpo-me"')
    expect(tag.startsWith('<p')).toBe(true)
    expect(tag).toContain("v-if=\"me && (state === 'board' || state === 'empty')\"")
    expect(tag).toContain(':aria-label="me.aria"')
    expect(BOARD.template.indexOf('</ul>')).toBeLessThan(
      BOARD.template.indexOf('class="olimpo-me"'),
    )
  })

  it('los cuatro estados están en la plantilla', () => {
    expect(BOARD.template).toContain('animation="none"')
    expect(BOARD.template).toContain('aria-busy="true"')
    expect(BOARD.template).toContain('{{ AGORA_COPY.olimpoLoading }}')
    const alert = openingTag(BOARD.template, 'role="alert"')
    expect(alert).toContain('olimpo-board__state')
    expect(BOARD.template).toContain('{{ AGORA_COPY.olimpoLoadError }}')
    expect(BOARD.template).toContain('{{ ENCUENTROS_COPY.retry }}')
    expect(BOARD.script).toContain('retry: []')
    expect(BOARD.script).toContain("'see-last-week': []")
    const link = openingTag(BOARD.template, '@click="emit(\'see-last-week\')"')
    expect(link).toContain('type="button"')
    expect(link).toContain('empty.link')
    expect(BOARD.template).toContain("state === 'empty'")
    expect(BOARD.template).toContain("state === 'board'")
  })

  it('con la lista vacía la fila propia se sigue dibujando', () => {
    expect(BOARD.template).toContain("(state === 'board' || state === 'empty')")
  })

  it('estilos: fila propia con arena y filete, atenuado, primero, chispa y alto de fila', () => {
    const me = styleBlock(BOARD.style, '.olimpo-me')
    expect(me).toContain('background: $pd-sand')
    expect(me).toContain('box-shadow: inset 3px 0 0 $pd-terra-ink')
    expect(BOARD.style).toContain('$info')
    const first = styleBlock(BOARD.style, '&--first .olimpo-row__rank')
    expect(first).toContain('color: $pd-terra-ink')
    expect(first).toContain('font-size: 18px')
    expect(BOARD.style).toContain('$pd-aura-spark')
    expect(styleBlock(BOARD.style, '.olimpo-row')).toContain('min-height: 56px')
  })

  it('el dorado es solo la chispa, sin azul', () => {
    expect(BOARD.style).not.toContain('$pd-gold')
    expect(BOARD.style.replace('$pd-aura-spark', '')).not.toMatch(/gold/i)
    for (const blue of ['#1976d2', 'blue', '$primary'])
      expect(BOARD.style, blue).not.toContain(blue)
  })

  it('no mide, no se mueve, no ordena y no habla con el store ni la API', () => {
    expectNoMeasuring(BOARD)
    expectNoMotion(BOARD)
    for (const forbidden of ['sort(', 'useAgoraStore', 'api.']) {
      expect(BOARD.script, forbidden).not.toContain(forbidden)
      expect(BOARD.template, forbidden).not.toContain(forbidden)
    }
  })
})

describe('OlimpoGate: los carteles (D-17)', () => {
  it('es una sección con su título h3', () => {
    const section = openingTag(GATE.template, '<section')
    expect(section).toContain(':aria-labelledby="titleId"')
    const h3 = openingTag(GATE.template, '<h3')
    expect(h3).toContain(':id="titleId"')
    expect(GATE.template).toContain('{{ view.title }}')
    expect(GATE.template).toContain('{{ view.body }}')
  })

  it('el botón solo existe con una acción y la emite', () => {
    const button = openingTag(GATE.template, '<button')
    expect(button).toContain('v-if="view.action"')
    expect(button).toContain('type="button"')
    expect(GATE.script).toContain("go: [action: 'perfil' | 'planes']")
    expect(GATE.template).toContain('onGo')
  })

  it('no tiene interruptor ni frases que señalen a quien no participa', () => {
    expect(GATE.template).not.toContain('q-toggle')
    for (const phrase of ['eligieron aparecer', 'te ocultaste', 'ocult']) {
      expect(GATE.template.toLowerCase(), phrase).not.toContain(phrase)
      expect(GATE.script.toLowerCase(), phrase).not.toContain(phrase)
    }
    expectNoMeasuring(GATE)
    expectNoMotion(GATE)
    expect(GATE.script).not.toContain('useAgoraStore')
  })
})
