import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { AGORA_TAB_LABEL } from 'src/constants/oraculo-copy'

// Fase 221 (plan 16, COM-07, D-21 a D-25, D-28): la fila de próximos encuentros, la lista de los que ya pasaron
// y la página de Ágora. No hay @vue/test-utils (y no se instala): se leen los .vue como texto (mismo método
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
const PAGE = split(read('../../pages/AgoraPage.vue'))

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
    for (const sfc of [RAIL, PAST, PAGE]) {
      expect(sfc.template.toLowerCase()).not.toContain(forbidden)
      expect(sfc.script.toLowerCase()).not.toContain(forbidden)
    }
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

describe('AgoraPage: la página (lectura del .vue)', () => {
  it('un <h1> con AGORA_TAB_LABEL, solo para lector de pantalla', () => {
    expect(PAGE.template.match(/<h1\b/g) ?? []).toHaveLength(1)
    const h1 = openingTag(PAGE.template, '<h1')
    expect(h1).toContain('class="agora-page__sr"')
    expect(PAGE.template).toContain('{{ AGORA_TAB_LABEL }}')
    expect(AGORA_TAB_LABEL).toBe('Ágora')
    const sr = styleBlock(PAGE.style, '.agora-page__sr')
    for (const rule of ['position: absolute', 'width: 1px', 'height: 1px', 'overflow: hidden']) {
      expect(sr, rule).toContain(rule)
    }
  })

  it('arma la fila y los pasados, en ese orden (el Olimpo entra en el medio en el plan 18)', () => {
    expect(PAGE.template).toContain('<AgoraEncuentrosRail')
    expect(PAGE.template).toContain('<OlimpoPanel')
    expect(PAGE.template).toContain('<AgoraPastEncuentros')
    expect(
      inOrder(PAGE.template, ['<AgoraEncuentrosRail', '<OlimpoPanel', '<AgoraPastEncuentros']),
    ).toBe(true)
  })

  it('al montar pide próximos y pasados', () => {
    expect(PAGE.script).toContain('onMounted(')
    expect(PAGE.script).toContain('store.loadUpcoming()')
    expect(PAGE.script).toContain('store.loadPast()')
  })

  it('una sola instancia de las acciones y su cleanup() al desmontar', () => {
    expect(PAGE.script.match(/useEncuentroActions\(\)/g) ?? []).toHaveLength(1)
    expect(PAGE.script).toMatch(/onBeforeUnmount\(\(\) => \{?\s*actions\.cleanup\(\)/)
  })

  it('después de anotarse refresca ESA tarjeta y no recarga la fila entera', () => {
    const at = PAGE.script.indexOf('async function onAttend(')
    expect(at, 'no se encontró onAttend').toBeGreaterThanOrEqual(0)
    const body = PAGE.script.slice(at, PAGE.script.indexOf('\n}', at))
    expect(body).toContain('actions.attend(')
    expect(body).toContain('store.refreshEncuentro(')
    expect(body).not.toContain('loadUpcoming(')
    expect(body).toMatch(/'ok'/)
    expect(body).toMatch(/'lleno'/)
  })

  it('reservar y abrir van por el composable; reintentar vuelve a pedir la fila', () => {
    expect(PAGE.script).toContain('actions.goToReservas(')
    expect(PAGE.script).toContain('actions.openEncuentro(')
    const at = PAGE.script.indexOf('function onRetry(')
    expect(at, 'no se encontró onRetry').toBeGreaterThanOrEqual(0)
    expect(PAGE.script.slice(at, PAGE.script.indexOf('\n}', at))).toContain('store.loadUpcoming()')
  })

  it('los eventos de la fila se atan a funciones del script', () => {
    const rail = openingTag(PAGE.template, '<AgoraEncuentrosRail')
    for (const handler of [
      '@attend="onAttend"',
      '@reserve="onReserve"',
      '@open="onOpen"',
      '@retry="onRetry"',
    ]) {
      expect(rail, handler).toContain(handler)
    }
    // Sketch 047: ocupado también mientras se refresca la tarjeta tras anotarse (si no, el botón creería que falló).
    expect(rail).toContain(':busy-id="busyId"')
    expect(PAGE.script).toContain(
      'const busyId = computed(() => actions.busyId.value ?? refreshingId.value)',
    )
    expect(rail).toContain(':now="todayBookingStore.now"')
    expect(PAGE.template).not.toContain('=>')
  })

  it('ya no es la pantalla provisoria: sin su texto ni la fuente Cinzel', () => {
    const placeholder = ['AGORA', 'PLACEHOLDER', 'COPY'].join('_')
    expect(PAGE.script).not.toContain(placeholder)
    expect(PAGE.template).not.toContain(placeholder)
    expect(PAGE.style).not.toContain('Cinzel')
    expect(PAGE.template).not.toContain('agora-page__soon')
  })

  it('q-page transparente con el relleno del UI-SPEC y los pasados a 24 px de lo de arriba', () => {
    const page = styleBlock(PAGE.style, '.agora-page')
    expect(page).toContain('background-color: transparent')
    expect(page).toContain('padding: 16px 0 24px')
    const past = styleBlock(PAGE.style, '.agora-page__past')
    expect(past).toContain('padding: 24px 16px 0')
  })

  it('marca visto solo cuando shouldMarkAgoraSeen lo permite, y una sola vez en el script (221 D-24)', () => {
    expect(PAGE.script).toContain('shouldMarkAgoraSeen(')
    expect(PAGE.script.match(/markSeen\(/g) ?? []).toHaveLength(1)
    const cond = PAGE.script.search(/if \(\s*shouldMarkAgoraSeen\(/)
    const flag = PAGE.script.indexOf('marked.value = true')
    const mark = PAGE.script.indexOf('store.markSeen()')
    expect(cond).toBeGreaterThanOrEqual(0)
    expect(flag).toBeGreaterThan(cond)
    expect(mark).toBeGreaterThan(flag)
    expect(PAGE.script.slice(flag, mark)).not.toContain('}')
  })

  it('un watch mira el estado de la lista y el consentimiento, no solo el montaje', () => {
    expect(PAGE.script).toContain('useCommunityConsentStore()')
    const at = PAGE.script.indexOf('shouldMarkAgoraSeen(')
    const start = PAGE.script.lastIndexOf('watch(', at)
    expect(start).toBeGreaterThanOrEqual(0)
    const head = PAGE.script.slice(start, at)
    expect(head).toContain('() => store.upcomingStatus')
    expect(head).toContain('() => consentStore.gate')
    expect(PAGE.script.slice(at)).toContain('{ immediate: true }')
  })

  it('no marca antes de que llegue la lista de ESTA entrada (el store guarda la de la visita anterior)', () => {
    expect(PAGE.script).toContain('const listFresh = ref(false)')
    expect(PAGE.script).toMatch(
      /store\.loadUpcoming\(\)\.then\(\(result\) => \{\s*if \(result === 'ok'\) listFresh\.value = true/,
    )
    expect(PAGE.script).toContain("upcomingStatus: fresh ? upcomingStatus : 'loading'")
  })

  it('la página no pide el conteo del punto: lo pide el layout', () => {
    expect(PAGE.script).not.toContain('refreshUnseenCount(')
  })

  it('lee la dirección del aviso con parseAgoraDeepLink(route.query) y se la pasa al panel con :initial (221 D-20)', () => {
    expect(PAGE.script).toContain('parseAgoraDeepLink(route.query)')
    expect(PAGE.script).toContain('const olimpoInitial')
    expect(PAGE.template).toMatch(/<OlimpoPanel[^>]*:initial="olimpoInitial"/)
  })

  it('limpia la dirección con router.replace y query: {} solo si la query traía algo (T-221-78)', () => {
    expect(PAGE.script).toMatch(
      /if \(Object\.keys\(route\.query\)\.length > 0\)\s*\{?\s*void router\.replace\(\{ name: AGORA_ROUTE_NAME, query: \{\} \}\)/,
    )
  })

  it('un watch sobre route.query vuelve a parsear y pide el Olimpo del aviso, con la tabla semanal', () => {
    const start = PAGE.script.indexOf('watch(\n  () => route.query')
    expect(start).toBeGreaterThanOrEqual(0)
    const body = PAGE.script.slice(start, PAGE.script.indexOf('\n)\n', start))
    expect(body).toContain('parseAgoraDeepLink(query)')
    expect(body).toContain(
      'store.loadOlimpo({ table: link.table, period: link.period, scope: link.scope })',
    )
    expect(body).toContain('applyDeepLinkLanding()')
    expect(body).toContain('router.replace(')
  })

  it('la carga del aviso va después de que el panel monte: se aplica desde el onMounted de la página', () => {
    const mounted = PAGE.script.slice(PAGE.script.indexOf('onMounted('))
    expect(mounted.slice(0, mounted.indexOf('\n})'))).toContain('applyDeepLinkLanding()')
  })

  it('baja con scrollIntoView (block start, behavior según prefersReducedMotion) y después lleva el foco', () => {
    const fn = PAGE.script.slice(PAGE.script.indexOf('async function applyDeepLinkLanding'))
    expect(fn).toContain('scrollIntoView(')
    expect(fn).toContain("block: 'start'")
    expect(fn).toContain("behavior: prefersReducedMotion() ? 'auto' : 'smooth'")
    expect(fn.indexOf('scrollIntoView(')).toBeLessThan(fn.indexOf('focusTitle()'))
    expect(PAGE.script).toContain("const OLIMPO_TITLE_ID = 'agora-olimpo'")
    expect(fn).toContain('getElementById(OLIMPO_TITLE_ID)')
  })

  it('espera a que el Olimpo termine de cargar y el próximo ciclo de dibujo antes de bajar', () => {
    const fn = PAGE.script.slice(PAGE.script.indexOf('async function applyDeepLinkLanding'))
    expect(fn.indexOf('await olimpoSettled()')).toBeGreaterThanOrEqual(0)
    expect(fn.indexOf('await nextTick()')).toBeGreaterThan(fn.indexOf('await olimpoSettled()'))
  })

  it('no calcula posiciones: sin offsetTop, scrollTop = ni window.scrollTo (T-221-80)', () => {
    for (const word of ['getBoundingClientRect', 'offsetTop', 'scrollTop =', 'window.scrollTo(']) {
      expect(PAGE.script, word).not.toContain(word)
    }
  })

  it('no mide el layout, no se mueve y no habla de a quiénes se convocó', () => {
    expectNoMeasuring(PAGE)
    expectNoMotion(PAGE)
    expectNoTargeting(PAGE)
  })
})
