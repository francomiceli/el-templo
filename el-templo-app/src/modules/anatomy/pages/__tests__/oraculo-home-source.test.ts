import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 220 (D-07, D-08, D-12, D-13, D-19, DP-6, DP-7, DP-11): la portada de Oráculo, leída como texto
// (no hay @vue/test-utils y no se instala). Este test NO fija el estilo del título ni nada de la
// variante de la tarjeta de planes (condición 4 del UI-SPEC).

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
  it('D-08: título, tarjeta de planes, "Empezá acá", "Tus músculos", en ese orden', () => {
    const pos = [
      TEMPLATE.indexOf('oraculo__title'),
      TEMPLATE.indexOf('<OraculoPlanCard'),
      TEMPLATE.indexOf('guia-home__card--guia'),
      TEMPLATE.indexOf('guia-home__card--cuerpo'),
    ]
    for (const p of pos) expect(p).toBeGreaterThanOrEqual(0)
    expect(pos).toEqual([...pos].sort((a, b) => a - b))
    expect(new Set(pos).size).toBe(4)
  })

  it('D-19: un solo <h1>, dentro del <header class="oraculo__title">, con el texto de la constante', () => {
    expect(TEMPLATE.match(/<h1\b/g) ?? []).toHaveLength(1)
    const headerStart = TEMPLATE.indexOf('<header class="oraculo__title"')
    const headerEnd = TEMPLATE.indexOf('</header>')
    expect(headerStart).toBeGreaterThanOrEqual(0)
    const h1 = TEMPLATE.indexOf('<h1')
    expect(h1).toBeGreaterThan(headerStart)
    expect(h1).toBeLessThan(headerEnd)
    expect(TEMPLATE).toContain('ORACULO_TAB_LABEL')
    expect(TEMPLATE).not.toContain('Guía')
    expect(TEMPLATE).not.toContain('Oráculo')
  })

  it('D-07: las dos tarjetas de hoy conservan sus textos', () => {
    for (const text of [
      'Empezá acá',
      'Cómo es entrenar en El Templo',
      'Tu semana, las clases, los niveles. 7 historias cortas.',
      'Ver la guía',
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
    // D-03: "Ver la guía" abre las historias, no la portada.
    expect(bodyAfter(SCRIPT, 'function abrirHistorias')).toContain("router.push({ name: 'guia' })")
  })

  it('DP-7: la página no conoce el aspecto de la tarjeta de planes', () => {
    expect(TEMPLATE).not.toContain('oraculo-plan')
    expect(STYLE).not.toContain('oraculo-plan')
    expect(STYLE).not.toContain('176px')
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
