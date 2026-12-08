import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 220 (D-07, D-08, D-12, D-13, D-22, DP-6, DP-7, DP-11): la portada de Oráculo, leída como texto
// (no hay @vue/test-utils y no se instala). Este test NO fija nada del aspecto de la tarjeta de planes:
// eso vive en OraculoPlanCard.vue y en su propio test.

const SOURCE = readFileSync(fileURLToPath(new URL('../GuiaHomePage.vue', import.meta.url)), 'utf8')

function stripCodeComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
}

const SCRIPT_START = SOURCE.indexOf('<script')
const STYLE_START = SOURCE.indexOf('<style')
const TEMPLATE = SOURCE.slice(0, SCRIPT_START).replace(/<!--[\s\S]*?-->/g, '')
const SCRIPT = stripCodeComments(SOURCE.slice(SCRIPT_START, STYLE_START))
const STYLE = stripCodeComments(SOURCE.slice(STYLE_START))
// Plantilla con los espacios y saltos de línea colapsados: el formato no cambia los textos.
const FLAT = TEMPLATE.replace(/\s+/g, ' ')

/** Etiqueta de apertura (hasta su `>`) que contiene `marker`. */
function openingTag(text: string, marker: string): string {
  const at = text.indexOf(marker)
  expect(at, `no se encontró ${marker}`).toBeGreaterThanOrEqual(0)
  const start = Math.max(text.lastIndexOf('<', at), 0)
  return text.slice(start, text.indexOf('>', at) + 1)
}

/** Cuerpo de una llave `{ ... }` que abre justo después de `head`. */
function bodyAfter(text: string, head: string): string {
  const at = text.indexOf(head)
  expect(at, `no se encontró ${head}`).toBeGreaterThanOrEqual(0)
  const open = text.indexOf('{', at + head.length - 1)
  let depth = 0
  for (let i = open; i < text.length; i++) {
    if (text[i] === '{') depth++
    if (text[i] === '}') {
      depth--
      if (depth === 0) return text.slice(open + 1, i)
    }
  }
  throw new Error(`llave sin cerrar después de ${head}`)
}

describe('GuiaHomePage: portada de Oráculo (lectura del .vue)', () => {
  it('D-08 y 222.1-11: tarjeta de planes, "El método" y "Tus músculos", en ese orden, y ninguna cuarta tarjeta (el h1 va primero, para lector de pantalla)', () => {
    const pos = [
      TEMPLATE.indexOf('<h1'),
      TEMPLATE.indexOf('<OraculoPlanCard'),
      TEMPLATE.indexOf('guia-home__card--guia'),
      TEMPLATE.indexOf('guia-home__card--cuerpo'),
    ]
    for (const p of pos) expect(p).toBeGreaterThanOrEqual(0)
    expect(pos).toEqual([...pos].sort((a, b) => a - b))
    expect(new Set(pos).size).toBe(4)
    // La tarjeta suelta de "El comienzo" se eliminó: la guía es una sola.
    expect(TEMPLATE).not.toContain('guia-home__card--comienzo')
    expect(STYLE).not.toContain('guia-home__card--comienzo')
    expect(TEMPLATE.match(/guia-home__card /g) ?? []).toHaveLength(2)
  })

  it('D-22: la pantalla no muestra título: un solo <h1>, solo para lector de pantalla, con la constante', () => {
    expect(TEMPLATE.match(/<h1\b/g) ?? []).toHaveLength(1)
    const h1 = openingTag(TEMPLATE, '<h1')
    expect(h1).toContain('class="guia-home__sr"')
    expect(FLAT).toContain('<h1 class="guia-home__sr">{{ ORACULO_TAB_LABEL }}</h1>')
    expect(TEMPLATE).not.toContain('Guía')
    expect(TEMPLATE).not.toContain('Oráculo')
    // Sin título visible: ni encabezado propio, ni bajada, ni los estilos que los dibujaban.
    for (const gone of [
      'oraculo__title',
      'oraculo__h1',
      'oraculo__sub',
      '<header',
      // El nombre se arma por partes para que ESTE archivo no lo repita como valor esperado.
      ['ORACULO', 'SUBTITLE'].join('_'),
    ]) {
      expect(TEMPLATE, gone).not.toContain(gone)
      expect(SCRIPT, gone).not.toContain(gone)
      expect(STYLE, gone).not.toContain(gone)
    }
  })

  it('D-22: la clase guia-home__sr oculta el h1 sin sacarlo del árbol de accesibilidad', () => {
    const sr = bodyAfter(STYLE, '.guia-home__sr {')
    expect(sr).toContain('position: absolute')
    expect(sr).toContain('clip: rect(0, 0, 0, 0)')
    expect(sr).toContain('width: 1px')
    expect(sr).not.toContain('display: none')
    expect(sr).not.toContain('visibility: hidden')
  })

  it('D-07: "Tus músculos" conserva sus textos', () => {
    for (const text of [
      'Tus músculos',
      'Qué trabaja cada ejercicio',
      'Tocá un músculo: qué hace y en qué ejercicios lo usás.',
      'Explorar',
    ]) {
      expect(FLAT, text).toContain(text)
    }
  })

  it('DP-6: solo "Tus músculos" depende del interruptor de anatomía', () => {
    expect(openingTag(TEMPLATE, 'guia-home__card--cuerpo')).toContain('v-if="showTusMusculos"')
    expect(openingTag(TEMPLATE, 'guia-home__card--guia')).not.toContain('v-if')
    expect(openingTag(TEMPLATE, '<OraculoPlanCard')).not.toContain('v-if')
    expect(SCRIPT).toMatch(/const showTusMusculos\s*=\s*ANATOMIA_ALUMNOS_ENABLED\b/)
  })

  it('D-12: el punto va dentro del rótulo de "Empezá acá", con notices.intro, y nunca en "Tus músculos"', () => {
    expect(TEMPLATE).toContain('<NoveltyDot')
    expect(openingTag(TEMPLATE, '<NoveltyDot')).toContain('v-if="notices.intro"')
    const kickerAt = TEMPLATE.indexOf('guia-home__kicker--dark')
    const dotAt = TEMPLATE.indexOf('<NoveltyDot')
    const kickerEnd = TEMPLATE.indexOf('</span>', kickerAt)
    expect(dotAt).toBeGreaterThan(kickerAt)
    expect(dotAt).toBeLessThan(kickerEnd)
    // Dentro del botón de "Tus músculos" no hay punto.
    const cuerpoStart = TEMPLATE.indexOf('guia-home__card--cuerpo')
    const cuerpoEnd = TEMPLATE.indexOf('</button>', cuerpoStart)
    expect(TEMPLATE.slice(cuerpoStart, cuerpoEnd)).not.toContain('NoveltyDot')
  })

  it('222.1-11: "El método" es una <section> (no un botón entero) y sus textos salen del archivo de datos', () => {
    const card = openingTag(TEMPLATE, 'guia-home__card--guia')
    expect(card).toContain('<section')
    expect(card).not.toContain('<button')
    expect(card).not.toContain('v-if')
    expect(card).not.toContain('@click')
    // Los textos salen de COMIENZO_METODO_COPY, no de la plantilla.
    for (const key of ['kicker', 'titleLine1', 'titleLine2', 'txt', 'cta']) {
      expect(FLAT, key).toContain(`{{ COMIENZO_METODO_COPY.${key} }}`)
    }
    for (const literal of [
      'El método',
      'Siete capítulos cortos',
      'Conceptos para entrenar',
      'Ver la guía completa',
      'Cómo es entrenar',
      'Empezá acá',
      'El comienzo',
    ]) {
      expect(TEMPLATE, literal).not.toContain(literal)
    }
    expect(SCRIPT).toMatch(
      /import \{ COMIENZO_METODO_COPY \} from 'src\/modules\/guia\/comienzo-content'/,
    )
    expect(SCRIPT).not.toContain('COMIENZO_ORACULO_COPY')
  })

  it('222.1-12: el título se parte en dos renglones con un <br> y "El Templo" queda solo en el segundo', () => {
    const at = TEMPLATE.indexOf('<h2 class="guia-home__ttl">')
    expect(at).toBeGreaterThanOrEqual(0)
    const h2 = FLAT.slice(
      FLAT.indexOf('<h2 class="guia-home__ttl">'),
      FLAT.indexOf('</h2>', FLAT.indexOf('<h2 class="guia-home__ttl">')),
    )
    // Primer renglón, espacio para el lector de pantalla, salto de línea, segundo renglón.
    expect(h2).toMatch(
      /\{\{ COMIENZO_METODO_COPY\.titleLine1 \}\}\{\{ ' ' \}\}<br \/>\{\{ COMIENZO_METODO_COPY\.titleLine2 \}\}/,
    )
    expect(TEMPLATE).not.toContain('v-html')
    expect(SCRIPT).not.toContain('v-html')
  })

  it('222.1-11: el índice vive DENTRO de la tarjeta oscura y sin botones anidados', () => {
    const start = TEMPLATE.indexOf('<section')
    const end = TEMPLATE.indexOf('</section>', start)
    expect(start).toBeGreaterThanOrEqual(0)
    const card = TEMPLATE.slice(start, end)
    expect(card).toContain('guia-home__card--guia')
    expect(card).toContain('guia-home__list')
    expect(card).toContain('v-for="section in comienzoSections"')
    // El botón final abre la guía completa, y es el único que lo hace.
    const cta = openingTag(card, 'guia-home__cta')
    expect(cta).toContain('<button')
    expect(cta).toContain('type="button"')
    expect(cta).toContain('@click="abrirHistorias"')
    // Ningún <button> contiene a otro: cada apertura se cierra antes de que abra la siguiente.
    const tags = [...TEMPLATE.matchAll(/<(\/?)button\b/g)].map((m) => (m[1] ? -1 : 1))
    let depth = 0
    for (const t of tags) {
      depth += t
      expect(depth).toBeGreaterThanOrEqual(0)
      expect(depth).toBeLessThanOrEqual(1)
    }
  })

  it('222.1-11: las filas del índice abren su capítulo y la VI solo está con el interruptor de anatomía', () => {
    expect(SCRIPT).toMatch(
      /const comienzoSections\s*=\s*comienzoOraculoSections\(ANATOMIA_ALUMNOS_ENABLED\)/,
    )
    // Una fila por sección, con el romano oculto al lector de pantalla y el título como etiqueta.
    expect(FLAT).toContain('v-for="section in comienzoSections"')
    const row = openingTag(TEMPLATE, 'guia-home__row"')
    expect(row).toContain('type="button"')
    expect(row).toContain(':aria-label="section.title"')
    expect(row).toContain('@click="abrirSeccion(section)"')
    expect(openingTag(TEMPLATE, 'guia-home__roman')).toContain('aria-hidden="true"')
    expect(FLAT).toContain('{{ section.roman }}')
    expect(FLAT).toContain('{{ section.title }}')
  })

  it('DP-7: cada fila abre su sección en el visor (seccion) y la VI abre Tus músculos', () => {
    const body = bodyAfter(SCRIPT, 'function abrirSeccion').replace(/\s+/g, ' ')
    expect(body).toContain("section.target.kind === 'slides'")
    expect(body).toContain("router.push({ name: 'guia', query: { seccion: section.key } })")
    expect(body).toContain('router.push({ name: section.target.name })')
  })

  it('DP-7: las filas miden al menos 44 px y el texto no lleva los títulos escritos a mano', () => {
    const row = bodyAfter(STYLE, '.guia-home__row {')
    expect(row).toMatch(/min-height:\s*(4[4-9]|[5-9]\d)px/)
    for (const title of ['Tu app', 'Niveles y rutas', 'Los formatos', 'El Aura']) {
      expect(TEMPLATE, title).not.toContain(title)
    }
  })

  it('DP-7: la portada sigue sin marcar nada: no conoce el store de El comienzo', () => {
    expect(SCRIPT).not.toContain('useComienzoStore')
    expect(SCRIPT).not.toContain('markReadIfCurrent')
    expect(SCRIPT).not.toContain('markClosed')
  })

  it('D-13: la portada nunca marca el plan como visto ni manda nada al servidor', () => {
    expect(SCRIPT).not.toContain('markPlanSummarySeen')
    expect(SCRIPT).not.toContain('plan-summary/seen')
    expect(SCRIPT).not.toContain('api.post')
  })

  it('datos: carga con el store, arma el modelo con los avisos y limpia el aviso viejo en memoria', () => {
    for (const piece of [
      'planSummaryStore.load(',
      'buildPlanCard(',
      'oraculoNotices(',
      'branchToday(',
      'clearPlanUpdateUnseen(',
      "name: 'planes'",
    ]) {
      expect(SCRIPT, piece).toContain(piece)
    }
    // El punto de la tarjeta sale de los avisos (misma fuente que el botón), no del resumen.
    expect(SCRIPT).toMatch(/hasUnseenPlan:\s*notices\.value\.plan/)
  })

  it('cableado: la tarjeta carga, se dibuja y navega', () => {
    const tag = openingTag(TEMPLATE, '<OraculoPlanCard')
    expect(tag).toContain(':model="planCard"')
    expect(tag).toContain('@open="abrirPlanes"')

    const mounted = bodyAfter(SCRIPT, 'onMounted(')
    expect(mounted).toContain('cargarPlan()')
    expect(mounted).toContain('ensureMemberState(')

    expect(bodyAfter(SCRIPT, 'function abrirPlanes')).toContain("router.push({ name: 'planes' })")
    // D-03 y 222.1-11: "Ver la guía completa" abre la guía entera desde la portada (sin `?seccion=` ni `?slide=`).
    const historias = bodyAfter(SCRIPT, 'function abrirHistorias')
    expect(historias).toContain("router.push({ name: 'guia' })")
    expect(historias).not.toContain('query')
  })

  it('DP-7: la página no conoce el aspecto de la tarjeta de planes', () => {
    expect(TEMPLATE).not.toContain('oraculo-plan')
    expect(STYLE).not.toContain('oraculo-plan')
    expect(STYLE).not.toContain('176px')
  })

  it('el hub separa las tarjetas de los bordes (14 px) y entre sí (12 px), en columna que llena la pantalla', () => {
    // Regresión de la 1.10.0: 222.1-11 borró la regla del hub y las tarjetas quedaron pegadas a los bordes.
    expect(openingTag(TEMPLATE, 'class="guia-home__hub"')).toContain('<div')
    const hub = bodyAfter(STYLE, '.guia-home__hub {')
    expect(hub).toContain('display: flex')
    expect(hub).toContain('flex-direction: column')
    expect(hub).toContain('flex: 1 0 auto')
    expect(hub).toContain('gap: 12px')
    expect(hub).toContain('padding: 14px')
  })

  it('DP-11: las tarjetas de hoy miden al menos 248 y el reparto no se mide desde JavaScript', () => {
    expect(STYLE).toContain('min-height: 248px')
    for (const forbidden of [
      'getBoundingClientRect',
      'offsetHeight',
      'clientHeight',
      'ResizeObserver',
    ]) {
      expect(SCRIPT, forbidden).not.toContain(forbidden)
    }
  })
})
