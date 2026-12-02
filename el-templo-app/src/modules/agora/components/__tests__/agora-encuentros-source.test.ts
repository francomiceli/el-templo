import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 221 (plan 16, COM-07, D-21 a D-25, D-28): la fila de próximos encuentros y la lista de los que ya pasaron
// (la página de Ágora, desde el sketch 048, se prueba en `agora-portada-source.test.ts`). No hay @vue/test-utils (y no se instala): se leen los .vue como texto (mismo método
// que encuentro-card-source). La plantilla se compara con los espacios colapsados y sin comentarios.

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

const RAIL = split(read('../AgoraEncuentrosRail.vue'))
const PAST = split(read('../AgoraPastEncuentros.vue'))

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

/** Verdadero si cada texto aparece en `text`, uno después del otro (por posición). */
function inOrder(text: string, parts: string[]): boolean {
  let cursor = -1
  for (const part of parts) {
    const at = text.indexOf(part, cursor + 1)
    if (at < 0) return false
    cursor = at
  }
  return true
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

function expectNoTargeting(sfc: Sfc): void {
  // Armadas por partes: un grep de esas palabras sobre `src` no tiene que encontrarlas acá.
  for (const forbidden of [['convo', 'cad'].join(''), ['diri', 'gido'].join('')]) {
    expect(sfc.template.toLowerCase(), forbidden).not.toContain(forbidden)
    expect(sfc.script.toLowerCase(), forbidden).not.toContain(forbidden)
  }
}

describe('AgoraEncuentrosRail: la fila de próximos (lectura del .vue)', () => {
  it('el título es un <h2> con el texto de la constante y el contador sale de upcomingCountLabel', () => {
    expect(RAIL.template).toMatch(/<h2\b[^>]*>\s*\{\{ AGORA_COPY\.encuentrosTitle \}\}\s*<\/h2>/)
    expect(RAIL.script).toContain('upcomingCountLabel(')
    expect(RAIL.template).toContain('{{ countLabel }}')
    // Sin encuentros (o cargando) no hay contador: solo se pide con la lista a la vista.
    expect(RAIL.script).toMatch(/state\.value === 'list'/)
  })

  it('la fila es una lista con nombre y cada tarjeta va en un listitem', () => {
    const row = openingTag(RAIL.template, 'role="list"')
    expect(row).toContain(':aria-label="AGORA_COPY.upcomingListAria"')
    const item = openingTag(RAIL.template, 'role="listitem"')
    expect(item).toContain('v-for=')
    expect(item).toContain('agora-rail__item')
  })

  it('usa EncuentroCard con context="agora", is-new del elemento y la distancia como rótulo', () => {
    const card = openingTag(RAIL.template, '<EncuentroCard')
    expect(card).toContain('context="agora"')
    expect(card).toContain(':is-new="item.isNew"')
    expect(card).toContain(':kicker="kickerOf(item.encuentro)"')
    expect(card).toContain(':now="now"')
    expect(card).toContain(':busy="busyId === item.encuentro.id"')
    expect(RAIL.script).toMatch(/return railKicker\(e, props\.now\)/)
  })

  it('escucha @attend, @reserve y @open con funciones del script (sin flechas en la plantilla)', () => {
    const card = openingTag(RAIL.template, '<EncuentroCard')
    expect(card).toContain('@attend="onAttend(item.encuentro, $event)"')
    expect(card).toContain('@reserve="onReserve(item.encuentro)"')
    expect(card).toContain('@open="onOpen(item.encuentro)"')
    expect(RAIL.template).not.toContain('=>')
    expect(RAIL.script).toMatch(/function onAttend\(/)
    expect(RAIL.script).toMatch(/function onReserve\(/)
    expect(RAIL.script).toMatch(/function onOpen\(/)
  })

  it('la fila no hace ningún pedido de acción: avisa con eventos y la página decide', () => {
    expect(RAIL.script).toContain("emit('attend'")
    expect(RAIL.script).toContain("emit('reserve'")
    expect(RAIL.script).toContain("emit('open'")
    expect(RAIL.script).toContain("emit('retry')")
    expect(RAIL.script).not.toContain('useEncuentroActions')
    expect(RAIL.script).not.toContain('refreshEncuentro')
    expect(RAIL.script).not.toContain('loadUpcoming(')
  })

  it('el estado de la fila sale de la función pura y la fila lee el store de Ágora', () => {
    expect(RAIL.script).toContain('upcomingRailState(')
    expect(RAIL.script).toContain('useAgoraStore()')
    expect(RAIL.template).toContain('v-for="item in store.upcoming"')
    expect(RAIL.template).toContain(':key="item.encuentro.id"')
  })

  it('cargando: dos esqueletos quietos con el alto de la tarjeta y su rótulo para lector de pantalla', () => {
    // Un solo <CardSkeleton> repetido dos veces (`v-for="n in 2"`) dentro de la fila.
    expect(RAIL.template).toContain('v-for="n in 2"')
    const skeletons = RAIL.template.match(/<CardSkeleton\b[^>]*>/g) ?? []
    expect(skeletons).toHaveLength(1)
    for (const tag of skeletons) {
      expect(tag).toContain('inline')
      expect(tag).toContain(':height="ENCUENTRO_CARD_SKELETON_PX"')
      expect(tag).toContain(':radius="16"')
      expect(tag).toContain(':label="AGORA_COPY.encuentrosLoading"')
    }
    expect(RAIL.script).toMatch(
      /import \{[^}]*\bENCUENTRO_CARD_SKELETON_PX\b[^}]*\} from 'src\/utils\/encuentro-view'/,
    )
  })

  it('error: bloque con role="alert", el texto, el ícono y "Reintentar"', () => {
    const alert = openingTag(RAIL.template, 'role="alert"')
    expect(alert).toContain("state === 'error'")
    expect(RAIL.template).toContain('{{ AGORA_COPY.encuentrosLoadError }}')
    expect(RAIL.template).toContain('{{ ENCUENTROS_COPY.retry }}')
    expect(RAIL.template).toContain('name="cloud_off"')
    const retry = openingTag(RAIL.template, '@click="onRetry"')
    expect(retry).toContain('type="button"')
  })

  it('vacío: título y texto de las constantes, a todo el ancho', () => {
    expect(RAIL.template).toContain("state === 'empty'")
    expect(RAIL.template).toContain('{{ AGORA_COPY.noUpcomingTitle }}')
    expect(RAIL.template).toContain('{{ AGORA_COPY.noUpcomingBody }}')
  })

  it('los cuatro estados salen de una sola cadena v-if / v-else-if / v-else', () => {
    expect(
      inOrder(RAIL.template, [
        `v-if="state === 'loading'"`,
        `v-else-if="state === 'error'"`,
        `v-else-if="state === 'empty'"`,
        'v-else',
      ]),
    ).toBe(true)
  })

  it('un solo encuentro: la fila marca la clase y su elemento ocupa todo el ancho', () => {
    expect(RAIL.template).toContain(`'agora-rail__row--single': store.upcoming.length === 1`)
    const single = styleBlock(RAIL.style, '&__row--single &__item')
    expect(single).toContain('width: 100%')
  })

  it('estilos de la fila deslizable (UI-SPEC Pantalla 2)', () => {
    const row = styleBlock(RAIL.style, '&__row')
    for (const rule of [
      'display: flex',
      'align-items: stretch',
      'gap: 16px',
      'padding: 4px 16px 16px',
      'overflow-x: auto',
      'scroll-snap-type: x mandatory',
      'scroll-padding-left: 16px',
      'overscroll-behavior-x: contain',
      'scrollbar-width: none',
    ]) {
      expect(row, rule).toContain(rule)
    }
    expect(RAIL.style).toContain('::-webkit-scrollbar')
    const item = styleBlock(RAIL.style, '&__item')
    expect(item).toContain('flex: none')
    expect(item).toContain('width: min(340px, calc(100% - 40px))')
    expect(item).toContain('scroll-snap-align: start')
  })

  it('el elemento estira a la tarjeta (todas miden lo mismo) sin medir nada', () => {
    const item = styleBlock(RAIL.style, '&__item')
    expect(item).toContain('display: grid')
  })

  it('el cuadro vacío lleva borde punteado y el foco usa el aro del UI-SPEC', () => {
    expect(RAIL.style).toContain('1.5px dashed $pd-light-edge')
    expect(RAIL.style).toContain('outline: 2px solid $pd-terra-ink')
    expect(RAIL.style).toContain('outline-offset: 2px')
  })

  it('el botón Reintentar usa los mixins de siempre y mide 44', () => {
    expect(RAIL.style).toContain('@include pd-cta(44px)')
    expect(RAIL.style).toContain('@include pd-cta-secondary-light')
  })

  it('no mide el layout, no se mueve y no habla de a quiénes se convocó', () => {
    expectNoMeasuring(RAIL)
    expectNoMotion(RAIL)
    expectNoTargeting(RAIL)
    expect(RAIL.style).not.toMatch(/blue|azul/i)
  })

  it('sin la palabra prohibida en ningún texto del componente', () => {
    const forbidden = ['ran', 'king'].join('')
    for (const sfc of [RAIL, PAST]) {
      expect(sfc.template.toLowerCase()).not.toContain(forbidden)
      expect(sfc.script.toLowerCase()).not.toContain(forbidden)
    }
  })
})

describe('AgoraEncuentrosRail: la variante vertical (sketch 048)', () => {
  it('con `vertical` las tarjetas van una debajo de la otra, a todo el ancho y sin deslizar', () => {
    expect(RAIL.script).toContain('vertical?: boolean')
    expect(RAIL.template).toContain("'agora-rail__row--column': vertical")
    const column = styleBlock(RAIL.style, '&__row--column')
    expect(column).toContain('flex-direction: column')
    expect(column).toContain('overflow-x: visible')
    expect(column).toContain('scroll-snap-type: none')
    expect(styleBlock(RAIL.style, '&__row--column &__item')).toContain('width: 100%')
  })

  it('sin `vertical` sigue siendo la fila que se desliza (la clase solo se suma con la prop)', () => {
    expect(RAIL.style).toContain('overflow-x: auto')
    expect(RAIL.style).toContain('scroll-snap-type: x mandatory')
  })
})

describe('AgoraPastEncuentros: los que ya pasaron (lectura del .vue)', () => {
  it('el rótulo es un <h2> con la constante y cada título de fila un <h3>', () => {
    expect(PAST.template).toMatch(/<h2\b[^>]*>\s*\{\{ AGORA_COPY\.pastTitle \}\}\s*<\/h2>/)
    expect(PAST.template).toMatch(/<h3\b[^>]*>\s*\{\{ row\.item\.title \}\}\s*<\/h3>/)
    expect(PAST.template.match(/<h3\b/g) ?? []).toHaveLength(1)
  })

  it('usa EncuentroCover (decorativa), pastDateLine y pastCountView', () => {
    expect(PAST.template).toContain('<EncuentroCover :cover="row.item.cover" />')
    const thumb = openingTag(PAST.template, 'class="agora-past__thumb"')
    expect(thumb).toContain('aria-hidden="true"')
    expect(PAST.script).toContain('pastDateLine(')
    expect(PAST.script).toContain('pastCountView(')
    expect(PAST.template).toContain('{{ row.dateLine }}')
  })

  it('el número y la palabra salen de pastCountView (el número solo si lo hay)', () => {
    expect(PAST.template).toMatch(/<strong\b[^>]*v-if="row\.count\.strong"/)
    expect(PAST.template).toContain('{{ row.count.strong }}')
    expect(PAST.template).toContain('{{ row.count.text }}')
    expect(PAST.template).not.toMatch(/>\s*\d+\s*</)
  })

  it('las filas no son enlaces ni botones: sin click, role link o button, ni tabindex', () => {
    for (const forbidden of [
      '@click',
      'role="link"',
      'role="button"',
      'tabindex',
      '<button',
      '<a ',
    ]) {
      expect(PAST.template, forbidden).not.toContain(forbidden)
    }
  })

  it('la raíz se dibuja solo si hay elementos', () => {
    // El `>` de la condición corta `openingTag`: se busca la raíz entera como texto.
    expect(PAST.template).toContain(
      '<template> <section v-if="items.length > 0" class="agora-past">',
    )
  })

  it('estilos: caja clara, filas de 64, miniatura de 48 desaturada, separador suave y números tabulares', () => {
    expect(PAST.style).toContain('@include pd-surface-light')
    expect(PAST.style).toContain('@include mt-block-title')
    expect(PAST.style).toContain('color: $pd-kicker-ink')
    const row = styleBlock(PAST.style, '&__row')
    expect(row).toContain('min-height: 64px')
    expect(row).toContain('gap: 16px')
    const thumb = styleBlock(PAST.style, '&__thumb')
    expect(thumb).toContain('width: 48px')
    expect(thumb).toContain('height: 48px')
    expect(thumb).toContain('border-radius: 12px')
    expect(thumb).toContain('filter: saturate(0.55)')
    expect(PAST.style).toContain('border-top: 1px solid $pd-light-line-soft')
    expect(PAST.style).toContain('font-variant-numeric: tabular-nums')
  })

  it('no mide el layout, no se mueve y no habla de a quiénes se convocó', () => {
    expectNoMeasuring(PAST)
    expectNoMotion(PAST)
    expectNoTargeting(PAST)
  })
})
