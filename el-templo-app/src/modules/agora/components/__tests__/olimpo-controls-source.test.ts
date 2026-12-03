import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 221 (plan 17, D-09 a D-12, D-18, D-29) y sketch 051: los controles del Olimpo (los dos selectores, las tablas
// de respaldo, el botón de sede con su hoja y la regla). Ya no hay flechas de período. No hay @vue/test-utils: se leen los .vue como texto (mismo método que agora-encuentros-source).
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

const AXES = split(read('../OlimpoAxes.vue'))
const TABLES = split(read('../OlimpoTables.vue'))
const SCOPES = split(read('../OlimpoScopes.vue'))
const SHEET = split(read('../OlimpoScopeSheet.vue'))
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
  ['OlimpoAxes', AXES],
  ['OlimpoTables', TABLES],
  ['OlimpoScopes', SCOPES],
  ['OlimpoScopeSheet', SHEET],
  ['OlimpoRuleTip', TIP],
] as const

/** Sobre el terracota el aro de foco es blanco (el de siempre, `$pd-terra-ink`, no se ve); en la hoja clara, el de siempre. */
const FOCUS_RING: Record<string, string> = {
  OlimpoAxes: 'outline: 2px solid $pd-terra-text-strong',
  OlimpoTables: 'outline: 2px solid $pd-terra-text-strong',
  OlimpoScopes: 'outline: 2px solid $pd-terra-text-strong',
  OlimpoRuleTip: 'outline: 2px solid $pd-terra-text-strong',
  OlimpoScopeSheet: 'outline: 2px solid $pd-terra-ink',
}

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

      it('foco visible con el aro que se ve sobre su fondo y sin azul', () => {
        expect(sfc.style).toContain(':focus-visible')
        expect(sfc.style).toContain(FOCUS_RING[name])
        for (const blue of ['#1976d2', 'blue', '$info', '$primary']) {
          expect(sfc.style, blue).not.toContain(blue)
        }
        expect(sfc.style).toContain("@import 'src/css/premium-card'")
      })
    })
  }
})

describe('OlimpoAxes: los dos selectores, qué × cuándo (sketch 051)', () => {
  it('son dos grupos de radio con su nombre y radios de un solo punto de tabulación', () => {
    expect(AXES.template.match(/role="radiogroup"/g)?.length).toBe(2)
    expect(AXES.template).toContain(':aria-label="AGORA_COPY.axesWhatAria"')
    expect(AXES.template).toContain(':aria-label="AGORA_COPY.axesWhenAria"')
    const radio = openingTag(AXES.template, 'role="radio"')
    expect(radio).toContain('type="button"')
    expect(radio).toContain(':aria-checked="measure.key === selectedMeasure"')
    expect(radio).toContain(':tabindex="measure.key === selectedMeasure ? 0 : -1"')
    expect(AXES.template).toContain(':aria-checked="item.kind === selectedKind"')
    expect(AXES.template).toContain(':tabindex="item.kind === selectedKind ? 0 : -1"')
  })

  it('las opciones salen de la grilla que arma el modelo de vista y ningún nombre de tabla está escrito', () => {
    expect(AXES.template).toContain('v-for="measure in axes.measures"')
    expect(AXES.template).toContain('v-for="item in axes.kinds"')
    expect(AXES.template).toContain('{{ measure.name }}')
    expect(AXES.template).toContain('{{ item.name }}')
    for (const forbidden of [
      "'semana'",
      "'recibida'",
      "'mes'",
      'Sumada',
      'Recibida',
      'Semana',
      'Aura de la semana',
    ]) {
      expect(AXES.template, forbidden).not.toContain(forbidden)
      expect(AXES.script, forbidden).not.toContain(forbidden)
    }
  })

  it('el teclado usa rovingIndex y emite cada elección', () => {
    expect(AXES.script).toContain('rovingIndex(')
    expect(AXES.script).toContain("'select-measure': [key: OlimpoMeasure]")
    expect(AXES.script).toContain("'select-kind': [kind: OlimpoPeriodKind]")
  })

  it('estilos: pista oscura, opción encendida crema y 38 de alto dentro de una pista de 44', () => {
    const group = styleBlock(AXES.style, '&__group')
    expect(group).toContain('rgba(60, 28, 12, 0.38)')
    expect(group).toContain('padding: 3px')
    const option = styleBlock(AXES.style, '&__option')
    expect(option).toContain('height: 38px')
    const on = styleBlock(AXES.style, '&--on')
    expect(on).toContain('background: $pd-terra-btn-bg')
    expect(on).toContain('color: $pd-btn-b')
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
    for (const name of ['Aura de la semana', 'Aura recibida', 'Aura del mes', 'Sumada', 'Recibida']) {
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

  it('estilos (respaldo sobre el terracota): 44 de alto, el elegido en crema y modo scroll', () => {
    expect(styleBlock(TABLES.style, '&__tab')).toContain('min-height: 44px')
    const on = styleBlock(TABLES.style, '&__tab--on').replace(/\s+/g, ' ')
    expect(on).toContain('background: $pd-terra-btn-bg')
    expect(on).toContain('color: $pd-btn-b')
    const scroll = TABLES.style.slice(TABLES.style.indexOf('&--scroll'))
    expect(scroll).toContain('overflow-x: auto')
    expect(scroll).toContain('min-width: 120px')
    expect(TABLES.style).toContain('rgba(60, 28, 12, 0.38)')
  })
})

describe('OlimpoScopes: la sede en un botón con hoja (D-11, D-12, sketch 051)', () => {
  it('es un solo botón nativo con el nombre de la sede y lo que abre', () => {
    expect(SCOPES.template.match(/<button/g)?.length).toBe(1)
    const button = openingTag(SCOPES.template, '<button')
    expect(button).toContain('type="button"')
    expect(button).toContain('aria-haspopup="dialog"')
    expect(button).toContain(':aria-expanded="open"')
    expect(button).toContain(':aria-label="scopeButtonAria(currentName)"')
    expect(SCOPES.template).toContain('{{ currentName }}')
  })

  it('dibuja lo que manda el servidor: ni "Todas las sedes" ni una calle escrita', () => {
    expect(SCOPES.template).not.toContain('Todas las sedes')
    expect(SCOPES.script).not.toContain('Todas las sedes')
    expect(SCOPES.template).not.toContain('Mario Bravo')
    expect(SCOPES.script).toContain('props.scopes.find((s) => s.key === props.selected)')
  })

  it('la raíz se dibuja solo con más de una opción y abre la hoja', () => {
    expect(openingTag(SCOPES.template, 'class="olimpo-scopes"')).toContain('v-if="scopes.length > 1"')
    expect(SCOPES.template).toContain('<OlimpoScopeSheet')
    expect(SCOPES.template).toContain('v-model="open"')
  })

  it('estilos: pastilla de 32 con borde claro y área de toque de 44', () => {
    const button = styleBlock(SCOPES.style, '&__button')
    expect(button).toContain('@include pd-hit-44')
    expect(button).toContain('min-height: 44px')
    const pill = styleBlock(SCOPES.style, '&__pill')
    expect(pill).toContain('height: 32px')
    expect(pill).toContain('rgba(246, 220, 192, 0.45)')
  })

  it('2026-12-03: el botón no corta el nombre de la sede (el margen de -6 se compensa en el ancho máximo)', () => {
    const button = styleBlock(SCOPES.style, '&__button')
    // Con `max-width: 100%` y el margen de -6 el botón quedaba 6 px más angosto que su texto ("Mor…").
    expect(button).toContain('margin: 0 -6px 0 0')
    expect(button).toContain('max-width: calc(100% + 6px)')
    expect(button).not.toMatch(/max-width: 100%;/)
    // El nombre largo de verdad se sigue cortando con puntos suspensivos.
    const name = styleBlock(SCOPES.style, '&__name')
    expect(name).toContain('min-width: 0')
    expect(name).toContain('text-overflow: ellipsis')
  })
})

describe('OlimpoScopeSheet: la hoja de sedes (sketch 051)', () => {
  it('es un q-dialog desde abajo con la lista como radiogroup, sin importar cuántas sedes haya', () => {
    expect(SHEET.template).toContain('<q-dialog')
    expect(SHEET.template).toContain('position="bottom"')
    const group = openingTag(SHEET.template, 'role="radiogroup"')
    expect(group).toContain(':aria-label="AGORA_COPY.scopesAria"')
    const radio = openingTag(SHEET.template, 'role="radio"')
    expect(radio).toContain(':aria-checked="scope.key === selected"')
    expect(radio).toContain(':tabindex="scope.key === selected ? 0 : -1"')
    expect(SHEET.template).toContain('v-for="scope in scopes"')
    expect(SHEET.template).toContain('{{ scope.name }}')
    expect(SHEET.template).toContain('{{ AGORA_COPY.scopeMine }}')
    expect(SHEET.template).toContain('{{ AGORA_COPY.scopeSheetTitle }}')
  })

  it('elegir una sede la emite y cierra la hoja; no hay ninguna calle escrita', () => {
    expect(SHEET.script).toContain("emit('select', key)")
    expect(SHEET.script).toContain('close()')
    expect(SHEET.script).not.toContain('Mario Bravo')
    expect(SHEET.template).not.toContain('Mario Bravo')
  })

  it('se cierra arrastrando, con el botón atrás de Android y al cambiar de ruta', () => {
    expect(SHEET.script).toContain('useSheetSwipeDismiss(')
    expect(SHEET.script).toContain('useBackButtonClose(')
    expect(SHEET.script).toContain('route.fullPath')
    expect(SHEET.script).toContain('swipe.cleanup()')
    expect(SHEET.script).toContain('backClose.cleanup()')
    expect(SHEET.style).toContain('@include pd-sheet-light')
    expect(SHEET.style).toContain('@include pd-sheet-grabber')
    expect(SHEET.style).toContain('@include pd-sheet-drag-handle')
  })

  it('el teclado vertical usa rovingIndex', () => {
    expect(SHEET.script).toContain('rovingIndex(')
    expect(SHEET.script).toContain("'ArrowDown'")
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

  it('el renglón del tiempo va sobre la bajada, con su cierre, y nada se calcula acá', () => {
    expect(TIP.script).toContain('whenLabel?: string | null')
    expect(TIP.script).toContain('whenCloses?: string | null')
    expect(TIP.template).toContain('{{ whenLabel }}')
    expect(TIP.template).toContain('{{ whenCloses }}')
    expect(TIP.template.indexOf('{{ whenLabel }}')).toBeLessThan(TIP.template.indexOf('{{ blurb }}'))
    expect(TIP.script).not.toContain('new Date')
    const when = styleBlock(TIP.style, '&__when')
    for (const rule of ['font-weight: 800', 'font-size: 11px', 'letter-spacing: 0.1em', 'text-transform: uppercase']) {
      expect(when, rule).toContain(rule)
    }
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
