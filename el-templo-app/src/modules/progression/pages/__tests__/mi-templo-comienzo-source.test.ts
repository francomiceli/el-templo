import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 222.1 (plan 09, D-01, D-03, D-04, D-05, DP-6, DP-9): el cableado de la tarjeta "El comienzo" en Mi
// Templo. No hay @vue/test-utils, así que se lee MiTemplo.vue como texto (mismo método que
// mi-templo-gift-source).

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
}

function stripHtmlComments(text: string): string {
  return text.replace(/<!--[\s\S]*?-->/g, '')
}

function stripCodeComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
}

const SOURCE = read('../MiTemplo.vue')
const SCRIPT_START = SOURCE.indexOf('<script')
const STYLE_START = SOURCE.indexOf('\n<style')
const TEMPLATE = stripHtmlComments(SOURCE.slice(0, SCRIPT_START)).replace(/\s+/g, ' ')
const SCRIPT = stripCodeComments(SOURCE.slice(SCRIPT_START, STYLE_START))

/** El cuerpo de `function <name>(...) { ... }`: hasta la primera llave de cierre en columna 0. */
function functionBody(name: string): string {
  const start = SCRIPT.indexOf(`function ${name}`)
  expect(start, `MiTemplo.vue define function ${name}`).toBeGreaterThan(-1)
  const end = SCRIPT.indexOf('\n}', start)
  expect(end).toBeGreaterThan(start)
  return SCRIPT.slice(start, end + 2)
}

/** El cuerpo del callback de `onMounted(() => { ... })` / `onUnmounted(() => { ... })`. */
function hookBody(hook: 'onMounted' | 'onUnmounted'): string {
  const start = SCRIPT.indexOf(`${hook}(() => {`)
  expect(start, `MiTemplo.vue llama a ${hook}`).toBeGreaterThan(-1)
  const end = SCRIPT.indexOf('\n})', start)
  expect(end).toBeGreaterThan(start)
  return SCRIPT.slice(start, end + 3)
}

describe('MiTemplo: El comienzo, lugar en la pila (D-01, DP-9)', () => {
  it('la tarjeta va después de la card de hoy y antes del próximo encuentro', () => {
    const today = TEMPLATE.indexOf('<TodayCard')
    const card = TEMPLATE.indexOf('<ComienzoCard')
    const encuentro = TEMPLATE.indexOf('<EncuentroCard')
    expect(today).toBeGreaterThan(-1)
    expect(card).toBeGreaterThan(today)
    expect(encuentro).toBeGreaterThan(card)
  })

  it('el esqueleto del comienzo va antes del esqueleto del encuentro', () => {
    const comienzo = TEMPLATE.indexOf(`slots.comienzo === 'skeleton'`)
    const encuentro = TEMPLATE.indexOf(`slots.encuentro === 'skeleton'`)
    expect(comienzo).toBeGreaterThan(-1)
    expect(encuentro).toBeGreaterThan(comienzo)
  })

  it('la tarjeta recibe el modelo y escucha read; el esqueleto lleva el alto y el radio de la tarjeta', () => {
    const tag = TEMPLATE.match(/<ComienzoCard[^>]*>/)?.[0] ?? ''
    expect(tag).not.toBe('')
    expect(tag).toContain(':model="comienzoView"')
    expect(tag).toContain('@read="onReadComienzo"')
    expect(tag).toContain(`slots.comienzo === 'content'`)
    const skeleton = TEMPLATE.match(/<CardSkeleton[^>]*slots\.comienzo[^>]*>/)?.[0] ?? ''
    expect(skeleton).toContain(':height="COMIENZO_CARD_SKELETON_PX"')
    expect(skeleton).toContain(':radius="20"')
    expect(skeleton).toContain(':label="COMIENZO_CARD_COPY.loadingCard"')
  })

  it('la entrada del slot usa lo que cargó el store y el conteo de la tarjeta visible', () => {
    expect(SCRIPT).toContain('loaded: comienzoStore.loaded')
    expect(SCRIPT).toContain('ok: comienzoStore.lastLoadOk')
    expect(SCRIPT).toContain('comienzoCardVisible(comienzoStore.state)')
  })

  it('la plantilla no escribe textos sueltos de la tarjeta', () => {
    const noTags = TEMPLATE.replace(/<[^>]*>/g, ' ').replace(/{{[\s\S]*?}}/g, ' ')
    expect(noTags).not.toMatch(/Leer/)
    expect(noTags).not.toMatch(/El comienzo/)
  })
})

describe('MiTemplo: "Leer" abre la sección pendiente (D-04, D-05, DP-6)', () => {
  const body = functionBody('onReadComienzo')

  it('decide con comienzoReadAction y el flag de la anatomía', () => {
    expect(body).toContain('comienzoReadAction(')
    expect(body).toContain('ANATOMIA_ALUMNOS_ENABLED')
  })

  it('el visor va a la Guía con la clave de la sección, la VI a Tu cuerpo y la marca la hace el store', () => {
    expect(body).toContain(`name: 'guia'`)
    expect(body).toContain('seccion:')
    expect(body).toContain(`name: 'tu-cuerpo'`)
    expect(body).toContain('comienzoStore.markReadIfCurrent(')
  })

  it('no hace nada sin estado, sin elegibilidad o sin sección pendiente', () => {
    expect(body).toContain('!state')
    expect(body).toContain('!state.eligible')
    expect(body).toContain('state.current === null')
  })

  it('no escribe un literal true en vez del flag de la anatomía', () => {
    expect(body).not.toMatch(/comienzoReadAction\([^)]*,\s*true\s*\)/)
  })
})

describe('MiTemplo: carga y cierre (DP-8, DP-9)', () => {
  it('onMounted carga el estado sin await y sin dejar la promesa suelta', () => {
    const mounted = hookBody('onMounted')
    expect(mounted).toContain('void comienzoStore.load()')
    expect(mounted).not.toContain('await comienzoStore')
    expect(SCRIPT).not.toContain('await comienzoStore')
  })

  it('onUnmounted marca cerrado solo si el terminado se vio', () => {
    const unmounted = hookBody('onUnmounted')
    expect(unmounted).toMatch(/if \(comienzoFinaleShown\) void comienzoStore\.markClosed\(\)/)
  })

  it('el flag del terminado se prende al dibujar el panel terminado y nunca se reinicia', () => {
    expect(SCRIPT.match(/comienzoFinaleShown = false/g)?.length).toBe(1)
    expect(SCRIPT).toContain('let comienzoFinaleShown = false')
    const trues = SCRIPT.match(/comienzoFinaleShown = true/g) ?? []
    expect(trues.length).toBe(1)
    expect(SCRIPT).toContain(`slot === 'content' && panel === 'terminado'`)
  })

  it('los flags "tuvo contenido" recorren las cards del módulo de slots (incluye comienzo)', () => {
    expect(SCRIPT).toContain('MI_TEMPLO_CARD_KEYS')
  })
})
