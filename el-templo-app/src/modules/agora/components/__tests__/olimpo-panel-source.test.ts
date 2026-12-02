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
const PANEL = split(read('../OlimpoPanel.vue'))
const PAGE = split(read('../../pages/AgoraPage.vue'))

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

  it('la fila propia es un <p> con su aria, fuera de la lista, solo con me y si no está ya en la lista', () => {
    const tag = openingTag(BOARD.template, 'class="olimpo-me"')
    expect(tag.startsWith('<p')).toBe(true)
    expect(tag).toContain(
      "v-if=\"me && showOwnRow(me, rows) && (state === 'board' || state === 'empty')\"",
    )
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

describe('OlimpoPanel: el panel conectado al store (D-28, D-29)', () => {
  it('el título es un h2 con id y tabindex -1 para llevar el foco', () => {
    const h2 = openingTag(PANEL.template, '<h2')
    expect(h2).toContain('id="agora-olimpo"')
    expect(h2).toContain('tabindex="-1"')
    expect(PANEL.template).toContain('{{ AGORA_COPY.olimpoTitle }}')
    expect(PANEL.script).toContain('defineExpose({ focusTitle })')
  })

  it('al montar reinicia y pide con lo que trae `initial` (o lo que elige el servidor sin él)', () => {
    const mounted = PANEL.script.slice(PANEL.script.indexOf('onMounted('))
    const reset = mounted.indexOf('store.resetOlimpo()')
    const load = mounted.indexOf('store.loadOlimpo(props.initial ?? undefined)')
    expect(reset).toBeGreaterThanOrEqual(0)
    expect(load).toBeGreaterThan(reset)
  })

  it('declara la prop `initial` opcional, por defecto null (el aviso del lunes, plan 20)', () => {
    expect(PANEL.script).toContain('initial?: Partial<OlimpoSelection> | null')
    expect(PANEL.script).toMatch(/withDefaults\([\s\S]*initial: null/)
  })

  it('hay UNA sola llamada de carga inicial al montar', () => {
    const mounted = PANEL.script.slice(PANEL.script.indexOf('onMounted('))
    const body = mounted.slice(0, mounted.indexOf('\n})'))
    expect(body.match(/store\.loadOlimpo\(/g) ?? []).toHaveLength(1)
  })

  it('el foco al título no desplaza la pantalla (el desplazamiento lo hace la página)', () => {
    expect(PANEL.script).toContain('focus({ preventScroll: true })')
  })

  it('cada manejador pide solo la parte que cambió', () => {
    expect(PANEL.script).toContain('store.loadOlimpo({ period })')
    expect(PANEL.script).toContain('store.loadOlimpo({ table: key })')
    expect(PANEL.script).toContain('store.loadOlimpo({ scope: key })')
    expect(PANEL.script).toContain("store.loadOlimpo({ period: 'pasada' })")
    expect(PANEL.template).toContain('@select="onPeriod"')
    expect(PANEL.template).toContain('@select="onTable"')
    expect(PANEL.template).toContain('@select="onScope"')
  })

  it('el cartel y los controles están en ramas distintas del mismo v-if', () => {
    const gate = openingTag(PANEL.template, '<OlimpoGate')
    expect(gate).toContain('v-if="gateView"')
    expect(PANEL.template).toContain('<template v-else>')
    const gateAt = PANEL.template.indexOf('<OlimpoGate')
    const elseAt = PANEL.template.indexOf('<template v-else>')
    expect(gateAt).toBeLessThan(elseAt)
    for (const control of [
      '<OlimpoPeriodBar',
      '<OlimpoTables',
      '<OlimpoScopes',
      '<OlimpoRuleTip',
      '<OlimpoBoard',
    ]) {
      expect(PANEL.template.indexOf(control), control).toBeGreaterThan(elseAt)
    }
  })

  it('el motivo sale de access.reason y no se deduce del perfil', () => {
    expect(PANEL.script).toContain('access.canSee')
    expect(PANEL.script).toContain('olimpoGateView(')
    expect(PANEL.script).toContain('access.reason')
    for (const forbidden of ['communityConsent', 'communityAllowed', 'planStatus']) {
      expect(PANEL.script, forbidden).not.toContain(forbidden)
      expect(PANEL.template, forbidden).not.toContain(forbidden)
    }
  })

  it('el cartel lleva a Perfil o a Planes', () => {
    expect(PANEL.script).toContain("{ path: '/profile', hash: '#comunidad' }")
    expect(PANEL.script).toContain("{ name: 'planes' }")
  })

  it('el bloque de abajo es un tabpanel nombrado por la tabla elegida', () => {
    const panel = openingTag(PANEL.template, 'role="tabpanel"')
    expect(panel).toContain(':id="PANEL_ID"')
    expect(panel).toContain(':aria-labelledby="`olimpo-tab-${table.key}`"')
    expect(PANEL.template).toContain(':panel-id="PANEL_ID"')
  })

  it('anuncia la combinación con un status solo para lector de pantalla', () => {
    const status = openingTag(PANEL.template, 'olimpo-panel__sr')
    expect(status).toContain('role="status"')
    expect(PANEL.script).toContain('boardAnnounceText(')
    expect(PANEL.template).toContain('{{ announce }}')
  })

  it('el globo de la regla se cierra con la combinación elegida', () => {
    const tip = openingTag(PANEL.template, '<OlimpoRuleTip')
    expect(tip).toContain(':close-key="comboKey"')
    expect(PANEL.script).toContain('olimpoComboKey(')
    expect(tip).toContain(':period-kind="table.period"')
  })

  it('el enlace del vacío pide el período pasado y Reintentar vuelve a pedir la combinación actual', () => {
    expect(PANEL.template).toContain('@see-last-week="onSeeLast"')
    expect(PANEL.template).toContain('@retry="onRetry"')
    expect(PANEL.script).toContain('store.loadOlimpo()')
  })

  it('D-29: el tipo de período sale de la tabla elegida y solo se pasa', () => {
    expect(PANEL.script).toContain('store.olimpoMeta')
    expect(PANEL.template).toContain(':kind="table.period"')
    expect(PANEL.script).toContain('olimpoMeView(data.me, current.period, sel.period)')
    expect(PANEL.template).toContain(':periods="periods"')
    expect(PANEL.script).toContain('store.olimpoPeriods[')
    for (const forbidden of ["'semana'", "'recibida'", "'mes'", "'week'", "'month'"]) {
      expect(PANEL.script, forbidden).not.toContain(forbidden)
      expect(PANEL.template, forbidden).not.toContain(forbidden)
    }
  })

  it('no mide, no se mueve, no ordena ni compara Aura', () => {
    expectNoMeasuring(PANEL)
    expectNoMotion(PANEL)
    expect(PANEL.script).not.toContain('sort(')
    for (const forbidden of ['.aura >', '.aura <', '.aura ===']) {
      expect(PANEL.script, forbidden).not.toContain(forbidden)
    }
  })

  it('la página monta el panel entre la fila de encuentros y los pasados', () => {
    expect(PAGE.template).toContain('<OlimpoPanel ref="olimpoPanel" :initial="olimpoInitial" />')
    const rail = PAGE.template.indexOf('<AgoraEncuentrosRail')
    const panel = PAGE.template.indexOf('<OlimpoPanel')
    const past = PAGE.template.indexOf('<AgoraPastEncuentros')
    expect(rail).toBeGreaterThanOrEqual(0)
    expect(rail).toBeLessThan(panel)
    expect(panel).toBeLessThan(past)
  })
})
