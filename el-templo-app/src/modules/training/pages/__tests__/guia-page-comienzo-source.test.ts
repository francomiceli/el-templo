import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 222.1 (plan 07, D-07, DP-6): el visor de la Guía abre una sola sección de "El comienzo" con
// `?seccion=`, la marca leída al llegar a su última lámina y no toca "Empezá acá". No hay @vue/test-utils
// (y no se instala), así que se lee el .vue como texto (mismo método que encuentro-card-source). La
// plantilla se compara con los espacios colapsados y sin comentarios.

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
  const styleStart = source.indexOf('\n<style')
  return {
    template: stripHtmlComments(source.slice(0, scriptStart)).replace(/\s+/g, ' '),
    script: stripCodeComments(source.slice(scriptStart, styleStart)),
    style: stripCodeComments(source.slice(styleStart)),
  }
}

const PAGE = split(read('../GuiaPage.vue'))

/** Etiqueta de apertura (hasta su `>`) que contiene `marker`. */
function openingTag(text: string, marker: string): string {
  const at = text.indexOf(marker)
  expect(at, `no se encontró ${marker}`).toBeGreaterThanOrEqual(0)
  return text.slice(text.lastIndexOf('<', at), text.indexOf('>', at) + 1)
}

/** Cuerpo de una función del script: desde su declaración hasta la llave que la cierra en columna 0. */
function functionBody(text: string, name: string): string {
  const at = text.indexOf(`function ${name}(`)
  expect(at, `no se encontró function ${name}`).toBeGreaterThanOrEqual(0)
  const end = text.indexOf('\n}', at)
  expect(end).toBeGreaterThan(at)
  return text.slice(at, end + 2)
}

/** Bloque `watch(` que contiene `marker`: desde el `watch(` anterior hasta el `{ immediate` o el cierre. */
function watchBlock(text: string, marker: string): string {
  const at = text.indexOf(marker)
  expect(at, `no se encontró ${marker}`).toBeGreaterThanOrEqual(0)
  const start = text.lastIndexOf('watch(', at)
  expect(start).toBeGreaterThanOrEqual(0)
  const end = text.indexOf('\n)', at)
  expect(end).toBeGreaterThan(at)
  return text.slice(start, end + 2)
}

describe('GuiaPage: modo sección de El comienzo (lectura del .vue)', () => {
  it('(a) importa comienzoSectionFromQuery y useComienzoStore', () => {
    expect(PAGE.script).toMatch(/import \{[^}]*comienzoSectionFromQuery[^}]*\} from/)
    expect(PAGE.script).toMatch(/import \{ useComienzoStore \} from/)
    expect(PAGE.script).toContain('comienzoSectionFromQuery(route.query.seccion)')
  })

  it('(b) reportSeen solo se llama fuera del modo sección', () => {
    const ifAt = PAGE.script.indexOf('if (!sectionMode.value)')
    const seenAt = PAGE.script.indexOf('introStoriesApi.reportSeen(')
    expect(ifAt).toBeGreaterThanOrEqual(0)
    expect(seenAt).toBeGreaterThan(ifAt)
    // Una sola llamada a reportSeen, y entre el `if` y ella no hay otra sentencia que cierre el bloque.
    expect(PAGE.script.match(/reportSeen\(/g)).toHaveLength(1)
    expect(PAGE.script.slice(ifAt, seenAt)).not.toContain('}')
  })

  it('(c) reportCompletion arranca con el guard del modo sección', () => {
    const body = functionBody(PAGE.script, 'reportCompletion').replace(/\s+/g, ' ')
    expect(body).toMatch(/^function reportCompletion\(\) \{ if \(sectionMode\.value\) return /)
  })

  it('(d) markReadIfCurrent se llama una sola vez, en el watch del índice, no en onMounted', () => {
    expect(PAGE.script.match(/markReadIfCurrent\(/g)).toHaveLength(1)
    const block = watchBlock(PAGE.script, 'markReadIfCurrent(')
    expect(block).toContain('storyNav.currentIndex.value')
    expect(block).toContain('comienzoSection')
    expect(block).toContain('slides.value.length - 1')
    expect(block).toContain('immediate: true')
    // Una sola vez por apertura: recuerda el número ya pedido.
    expect(block).toContain('requestedSection')
    // WR-02: si el store no pudo marcarla, el pedido se libera para reintentar.
    expect(block.replace(/\s+/g, ' ')).toContain(
      'if (!ok && requestedSection === requested) requestedSection = null',
    )
    // Y nada de eso vive en un onMounted.
    const mounted = PAGE.script.slice(PAGE.script.indexOf('onMounted(() => {'))
    const firstMountedEnd = mounted.indexOf('\n})')
    expect(mounted.slice(0, firstMountedEnd)).not.toContain('markReadIfCurrent')
  })

  it('(e) el watch de la lámina inicial observa route.query.seccion', () => {
    const block = watchBlock(PAGE.script, 'resolveSlideIndexFromQuery())')
    expect(block).toContain('route.query.slide')
    expect(block).toContain('route.query.seccion')
  })

  it('(f) sin `?seccion=` se muestra la guía completa (GUIA_COMPLETA), ya no la lista de Empezá acá (222.1-11)', () => {
    expect(PAGE.script).not.toContain('const slides = EMPEZA_ACA_SLIDES')
    expect(PAGE.script).toMatch(/const slides = computed</)
    expect(PAGE.script).not.toContain('EMPEZA_ACA_SLIDES')
    expect(PAGE.script).toMatch(
      /import \{[^}]*GUIA_COMPLETA[^}]*\} from '..\/..\/guia\/comienzo-sections'/,
    )
    expect(PAGE.script).toContain(': GUIA_COMPLETA')
    expect(PAGE.script).toContain("target?.kind === 'slides' ? target.slides")
  })

  it('(g) sectionEnd y canTapAdvance salen de las reglas puras de guia-tap; la pista las respeta', () => {
    expect(PAGE.script).toMatch(/import \{[^}]*isSectionEnd[^}]*\} from '..\/..\/guia\/guia-tap'/)
    const input = PAGE.script
      .slice(PAGE.script.indexOf('const tapInput = computed('))
      .split('\n}))')[0]
      .replace(/\s+/g, ' ')
    expect(input).toContain('sectionMode: sectionMode.value')
    expect(input).toContain('isLast: storyNav.isLast.value')
    expect(input).toContain('type: currentSlide.value.type')
    expect(PAGE.script).toContain('const sectionEnd = computed(() => isSectionEnd(tapInput.value))')
    expect(PAGE.script).toContain(
      'const canTapAdvance = computed(() => canTapAdvanceRule(tapInput.value))',
    )
    const hint = openingTag(PAGE.template, 'guia-page__tap-hint')
    expect(hint).toContain('v-if="currentSlide.tapHint && canTapAdvance"')
  })

  it('(h) el botón sr-only "Siguiente" se dibuja cuando se puede pasar tocando (una cta del medio incluida)', () => {
    const next = openingTag(PAGE.template, 'aria-label="Siguiente"')
    expect(next).toContain('v-if="canTapAdvance"')
  })

  it('(h2) los botones de una cta se dibujan siempre, también cuando la cta no es la última', () => {
    const at = PAGE.template.indexOf(':label="currentSlide.cta.label"')
    const wrapper = PAGE.template.slice(PAGE.template.lastIndexOf('<div ', at), at)
    expect(wrapper).toContain(
      '<div v-if="currentSlide.type === \'cta\'" class="guia-page__bottom">',
    )
  })

  it('(i) el "Volver" sale de COMIENZO_VIEWER_COPY y solo se dibuja al final de una sección', () => {
    const btn = openingTag(PAGE.template, ':label="COMIENZO_VIEWER_COPY.back"')
    expect(btn).toContain('<q-btn')
    expect(btn).toContain('@click="onSectionBack"')
    expect(btn).toContain('class="story-cta"')
    // El q-btn vive dentro de un contenedor condicionado por sectionEnd.
    const at = PAGE.template.indexOf(':label="COMIENZO_VIEWER_COPY.back"')
    const wrapper = PAGE.template.slice(PAGE.template.lastIndexOf('<div v-if="sectionEnd"', at), at)
    expect(wrapper).toContain('<div v-if="sectionEnd"')
    expect(wrapper).not.toContain('</div>')
    // Ningún "Volver" escrito a mano en la plantilla ni en el script.
    expect(PAGE.template).not.toMatch(/Volver/)
    expect(PAGE.script).not.toMatch(/'Volver'|"Volver"/)
  })

  it('(j) onSectionBack vuelve con router.back() si hay pantalla anterior y si no va a guia-inicio', () => {
    const body = functionBody(PAGE.script, 'onSectionBack').replace(/\s+/g, ' ')
    expect(body).toContain('history.state')
    // IN-03: sin `any` implícito: `history.state` se toma como `unknown` y se acota.
    expect(body).toContain('const st: unknown = window.history.state')
    expect(body).toContain("'back' in st && typeof st.back === 'string'")
    expect(body).not.toContain('history.state?.back')
    expect(body).toContain('router.back()')
    expect(body).toContain("name: 'guia-inicio'")
    expect(body.indexOf('router.back()')).toBeLessThan(body.indexOf("name: 'guia-inicio'"))
  })

  it('(k) tocar la escena avanza salvo en el fin de capítulo y en una cta última; ArrowRight no avanza al final de una sección; ArrowLeft sí retrocede', () => {
    const tap = functionBody(PAGE.script, 'onSceneTap').replace(/\s+/g, ' ')
    expect(tap).toMatch(/else if \(canTapAdvance\.value\) \{ goNext\(\)/)
    expect(tap).not.toContain("type !== 'cta'")
    expect(tap).toContain('goPrev()')
    const keys = functionBody(PAGE.script, 'onKeydown').replace(/\s+/g, ' ')
    expect(keys).toMatch(/'ArrowRight'\) \{ if \(!sectionEnd\.value\) goNext\(\)/)
    expect(keys).toMatch(/'ArrowLeft'\) goPrev\(\)/)
  })

  it('no mide el layout para escribir estado más allá del toque que ya existía', () => {
    expect(PAGE.script.match(/getBoundingClientRect|offsetWidth|ResizeObserver/g)).toHaveLength(1)
  })
})
