import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 221 (plan 17, D-09 a D-12, D-16, D-18, D-29): los cuatro controles del Olimpo (período, tablas, sedes y
// la regla). No hay @vue/test-utils: se leen los .vue como texto (mismo método que agora-encuentros-source).
// La plantilla se compara con los espacios colapsados y sin comentarios.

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

const BAR = split(read('../OlimpoPeriodBar.vue'))
const TABLES = split(read('../OlimpoTables.vue'))
const SCOPES = split(read('../OlimpoScopes.vue'))
const TIP = split(read('../OlimpoRuleTip.vue'))

/** Etiqueta de apertura (hasta su `>`) que contiene `marker`. */
function openingTag(text: string, marker: string): string {
  const at = text.indexOf(marker)
  expect(at, `no se encontró ${marker}`).toBeGreaterThanOrEqual(0)
  return text.slice(text.lastIndexOf('<', at), text.indexOf('>', at) + 1)
}

/** Bloque de estilos de un selector: desde `selector {` hasta la primera llave que cierra. */
function styleBlock(style: string, selector: string): string {
  const at = style.indexOf(`${selector} {`)
  expect(at, `no se encontró ${selector}`).toBeGreaterThanOrEqual(0)
  return style.slice(at, style.indexOf('}', at))
}

const MEASURING = ['getBoundingClientRect', 'offsetWidth', 'offsetHeight', 'ResizeObserver']

function expectNoMeasuring(sfc: Sfc): void {
  for (const forbidden of MEASURING) {
    expect(sfc.script, forbidden).not.toContain(forbidden)
    expect(sfc.template, forbidden).not.toContain(forbidden)
  }
}

function expectNoMotion(sfc: Sfc): void {
  for (const forbidden of ['transition', 'animation', '@keyframes']) {
    expect(sfc.script, forbidden).not.toContain(forbidden)
    expect(sfc.style, forbidden).not.toContain(forbidden)
  }
}

const ALL = [
  ['OlimpoPeriodBar', BAR],
  ['OlimpoTables', TABLES],
  ['OlimpoScopes', SCOPES],
  ['OlimpoRuleTip', TIP],
] as const

describe('controles del Olimpo: lo que comparten los cuatro', () => {
  for (const [name, sfc] of ALL) {
    describe(name, () => {
      it('no mide el layout ni se mueve', () => {
        expectNoMeasuring(sfc)
        expectNoMotion(sfc)
      })

      it('no habla con la API ni con el store, ni usa componentes de Quasar que no son de teclado', () => {
        for (const forbidden of ['useAgoraStore', 'api.', 'q-tooltip', 'q-tabs', 'q-btn-toggle']) {
          expect(sfc.script, forbidden).not.toContain(forbidden)
          expect(sfc.template, forbidden).not.toContain(forbidden)
        }
        expect(sfc.template).not.toContain('v-html')
      })

      it('foco visible con el aro de la fase y sin azul', () => {
        expect(sfc.style).toContain(':focus-visible')
        expect(sfc.style).toContain('outline: 2px solid $pd-terra-ink')
        for (const blue of ['#1976d2', 'blue', '$info', '$primary']) {
          expect(sfc.style, blue).not.toContain(blue)
        }
        expect(sfc.style).toContain("@import 'src/css/premium-card'")
      })
    })
  }
})

describe('OlimpoPeriodBar: selector de período (D-16, D-29)', () => {
  it('es un grupo con el nombre que arma el modelo de vista', () => {
    const tag = openingTag(BAR.template, 'role="group"')
    expect(tag).toContain(':aria-label="view.groupAria"')
    expect(BAR.template).not.toContain('Semana del Olimpo')
    expect(BAR.template).not.toContain('Mes del Olimpo')
  })

  it('tiene dos flechas nativas con su nombre y su disabled', () => {
    expect(BAR.template.match(/<button/g)?.length).toBe(2)
    const prev = openingTag(BAR.template, ':aria-label="view.prevAria"')
    const next = openingTag(BAR.template, ':aria-label="view.nextAria"')
    expect(prev).toContain('type="button"')
    expect(next).toContain('type="button"')
    expect(prev).toContain(':disabled="view.prev === null"')
    expect(next).toContain(':disabled="view.next === null"')
  })

  it('el centro se anuncia con aria-live', () => {
    const tag = openingTag(BAR.template, 'aria-live="polite"')
    expect(tag).toContain('aria-live="polite"')
    const live = BAR.template.indexOf('aria-live="polite"')
    expect(BAR.template.indexOf('{{ view.title }}')).toBeGreaterThan(live)
    expect(BAR.template.indexOf('{{ view.dates }}')).toBeGreaterThan(live)
  })

  it('el script usa periodBarView, emite select y no calcula fechas', () => {
    expect(BAR.script).toContain('periodBarView(')
    expect(BAR.script).toContain('select: [key: OlimpoPeriodKey]')
    expect(BAR.script).not.toContain('new Date')
    for (const prop of [
      'kind: OlimpoPeriodKind',
      'periods: OlimpoPeriod[] | null',
      'selected: OlimpoPeriodKey',
    ]) {
      expect(BAR.script, prop).toContain(prop)
    }
  })

  it('las flechas miden 44 por 44', () => {
    const block = styleBlock(BAR.style, '&__arrow')
    expect(block).toContain('width: 44px')
    expect(block).toContain('height: 44px')
  })
})

describe('OlimpoTables: control de tablas (D-09, D-10)', () => {
  it('es un tablist con el nombre del texto fijo y tabs con un solo punto de tabulación', () => {
    const list = openingTag(TABLES.template, 'role="tablist"')
    expect(list).toContain(':aria-label="AGORA_COPY.tablesAria"')
    const tab = openingTag(TABLES.template, 'role="tab"')
    expect(tab).toContain(':aria-selected="table.key === selected"')
    expect(tab).toContain(':aria-controls="panelId"')
    expect(tab).toContain(':tabindex="table.key === selected ? 0 : -1"')
    expect(tab).toContain(':id="`olimpo-tab-${table.key}`"')
  })

  it('los botones salen de la lista y ningún nombre de tabla está escrito', () => {
    expect(TABLES.template).toContain('v-for="table in tables"')
    expect(TABLES.template).toContain('{{ table.name }}')
    for (const name of ['Aura de la semana', 'Aura recibida', 'Aura del mes']) {
      expect(TABLES.template, name).not.toContain(name)
      expect(TABLES.script, name).not.toContain(name)
    }
  })

  it('el modo sale de la cantidad, el teclado de rovingIndex y no se dibuja con una sola tabla', () => {
    expect(TABLES.script).toContain('olimpoTablesMode(')
    expect(TABLES.script).toContain('rovingIndex(')
    expect(TABLES.template).toContain('@keydown=')
    expect(openingTag(TABLES.template, 'role="tablist"')).toContain('v-if="mode !== \'none\'"')
    expect(TABLES.template).toContain("'olimpo-tables--scroll': mode === 'scroll'")
  })

  it('al elegir en modo scroll se trae el botón a la vista sin medir', () => {
    expect(TABLES.script).toContain("scrollIntoView({ inline: 'nearest', block: 'nearest' })")
  })

  it('estilos: 44 de alto, aro del elegido y modo scroll', () => {
    expect(styleBlock(TABLES.style, '&__tab')).toContain('min-height: 44px')
    const on = styleBlock(TABLES.style, '&__tab--on').replace(/\s+/g, ' ')
    expect(on).toContain('box-shadow: 0 0 0 1.5px $pd-kicker-ink')
    expect(on).toContain('color: $pd-kicker-ink')
    const scroll = TABLES.style.slice(TABLES.style.indexOf('&--scroll'))
    expect(scroll).toContain('overflow-x: auto')
    expect(scroll).toContain('min-width: 120px')
    expect(TABLES.style).toContain('$pd-seg-track')
  })
})

describe('OlimpoScopes: fila de sedes (D-11, D-12)', () => {
  it('es un radiogroup con radios de un solo punto de tabulación', () => {
    const group = openingTag(SCOPES.template, 'role="radiogroup"')
    expect(group).toContain(':aria-label="AGORA_COPY.scopesAria"')
    const radio = openingTag(SCOPES.template, 'role="radio"')
    expect(radio).toContain(':aria-checked="scope.key === selected"')
    expect(radio).toContain(':tabindex="scope.key === selected ? 0 : -1"')
  })

  it('dibuja lo que manda el servidor: ni "Todas las sedes" ni una calle escrita', () => {
    expect(SCOPES.template).toContain('v-for="scope in scopes"')
    expect(SCOPES.template).toContain('{{ scope.name }}')
    expect(SCOPES.template).not.toContain('Todas las sedes')
    expect(SCOPES.script).not.toContain('Todas las sedes')
    expect(SCOPES.template).not.toContain('Mario Bravo')
  })

  it('la raíz se dibuja solo con más de una opción y el teclado usa rovingIndex', () => {
    expect(openingTag(SCOPES.template, 'role="radiogroup"')).toContain('v-if="scopes.length > 1"')
    expect(SCOPES.script).toContain('rovingIndex(')
  })

  it('estilos: elegido oscuro, 36 de alto con área de toque de 44', () => {
    const on = styleBlock(SCOPES.style, '&__scope--on')
    expect(on).toContain('background: $pd-surface')
    expect(on).toContain('color: $pd-cream')
    const base = styleBlock(SCOPES.style, '&__scope')
    expect(base).toContain('height: 36px')
    expect(base).toContain('@include pd-hit-44')
  })
})

describe('OlimpoRuleTip: la regla en un tooltip accesible (D-18, COM-04)', () => {
  it('el botón es nativo, con nombre, aria-expanded y aria-controls al globo', () => {
    expect(TIP.template.match(/<button/g)?.length).toBe(1)
    const button = openingTag(TIP.template, '<button')
    expect(button).toContain('type="button"')
    expect(button).toContain(':aria-label="AGORA_COPY.ruleButtonAria"')
    expect(button).toContain(':aria-expanded="open"')
    expect(button).toContain(':aria-controls="tipId"')
  })

  it('el globo es un status SIEMPRE en la plantilla: lo condicional es su contenido', () => {
    const tip = openingTag(TIP.template, 'role="status"')
    expect(tip).toContain(':id="tipId"')
    expect(tip).not.toContain('v-if')
    expect(tip).not.toContain('v-show')
    const after = TIP.template.slice(TIP.template.indexOf('role="status"'))
    expect(after).toContain('<p v-if="open"')
  })

  it('el contenido lleva el encabezado y las cuatro frases según el tipo de período', () => {
    expect(TIP.template).toContain('{{ AGORA_COPY.ruleLead }}')
    expect(TIP.template).toContain('v-for="sentence in sentences"')
    expect(TIP.script).toContain('ruleSentences(props.rule, props.periodKind)')
    expect(TIP.script).toContain('periodKind: OlimpoPeriodKind')
  })

  it('adentro es solo texto: sin enlaces ni otros botones', () => {
    const inside = TIP.template.slice(TIP.template.indexOf('role="status"'))
    expect(inside).not.toContain('<button')
    expect(inside).not.toContain('<a ')
    expect(TIP.template).not.toContain('<a ')
  })

  it('Escape y toque afuera, con un removeEventListener por cada addEventListener', () => {
    expect(TIP.script).toContain("'Escape'")
    expect(TIP.script).toContain("addEventListener('keydown'")
    expect(TIP.script).toContain("addEventListener('pointerdown'")
    const adds = TIP.script.match(/addEventListener\(/g)?.length ?? 0
    const removes = TIP.script.match(/removeEventListener\(/g)?.length ?? 0
    expect(adds).toBe(2)
    expect(removes).toBe(adds)
    expect(TIP.script).toContain('onBeforeUnmount')
    expect(TIP.script).toContain('contains(')
    expect(TIP.template).toContain('@focusout=')
  })

  it('se cierra cuando cambia la combinación (closeKey)', () => {
    expect(TIP.script).toMatch(/watch\(\s*\(\) => props\.closeKey/)
    expect(TIP.script).toContain('closeKey: string')
  })

  it('la bajada llega por prop y el nombre de la tabla (una sola tabla) va adelante', () => {
    expect(TIP.template).toContain('{{ blurb }}')
    expect(TIP.template).toMatch(/<strong v-if="tableName"[^>]*>\{\{ tableName \}\}<\/strong>/)
    expect(TIP.script).toContain('tableName?: string | null')
  })

  it('estilos: botón de 44 por 44 y globo pegado a la derecha, oscuro', () => {
    const button = styleBlock(TIP.style, '&__button')
    expect(button).toContain('width: 44px')
    expect(button).toContain('height: 44px')
    const tip = TIP.style.replace(/\s+/g, ' ')
    for (const rule of [
      'position: absolute',
      'top: 100%',
      'right: 0',
      'width: min(320px, 100%)',
      'background: $pd-surface',
      'color: $pd-cream',
    ]) {
      expect(tip, rule).toContain(rule)
    }
  })
})
