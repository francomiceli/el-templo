import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { CAMINO_CHAPTERS, METODO_COPY } from 'src/modules/camino/camino-content'
import { isMetodoNuevo } from 'src/modules/camino/metodo'

// Fase 228, plan 27 (P-14, T-24): la portada nueva de El método dentro de la portada de Oráculo, leída como texto
// (el vitest corre en `node`, sin montar componentes). Encendido: los siete capítulos de Tu camino. Apagado o API
// vieja: El método de hoy, SIN tocar (`oraculo-home-source.test.ts` sigue siendo su prueba).

const SOURCE = readFileSync(fileURLToPath(new URL('../GuiaHomePage.vue', import.meta.url)), 'utf8')

function stripCodeComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
}

const SCRIPT_START = SOURCE.indexOf('<script')
const STYLE_START = SOURCE.indexOf('<style')
const TEMPLATE = SOURCE.slice(0, SCRIPT_START).replace(/<!--[\s\S]*?-->/g, '')
const SCRIPT = stripCodeComments(SOURCE.slice(SCRIPT_START, STYLE_START))
const STYLE = stripCodeComments(SOURCE.slice(STYLE_START))

/** La sección nueva: desde su `<section v-if="metodoNuevo"` hasta el `</section>` que la cierra. */
const NEW_START = TEMPLATE.indexOf('<section\n        v-if="metodoNuevo"')
const NEW_SECTION = TEMPLATE.slice(NEW_START, TEMPLATE.indexOf('</section>', NEW_START))
/** La de hoy: dentro de `<template v-if="!metodoNuevo">`, hasta su `</template>`. */
const OLD_START = TEMPLATE.indexOf('<template v-if="!metodoNuevo">')
const OLD_BLOCK = TEMPLATE.slice(OLD_START, TEMPLATE.indexOf('</template>', OLD_START))

describe('portada de El método: encendido y apagado (T-24)', () => {
  it('el script decide con isMetodoNuevo(userStore.profile)', () => {
    expect(SCRIPT).toContain("import { isMetodoNuevo } from 'src/modules/camino/metodo'")
    expect(SCRIPT).toContain('const metodoNuevo = computed(() => isMetodoNuevo(userStore.profile))')
  })

  it('hay una sola etiqueta con v-if="metodoNuevo" y una sola con v-if="!metodoNuevo": nunca se ven las dos', () => {
    expect(TEMPLATE.match(/v-if="metodoNuevo"/g) ?? []).toHaveLength(1)
    expect(TEMPLATE.match(/v-if="!metodoNuevo"/g) ?? []).toHaveLength(1)
    expect(NEW_START).toBeGreaterThan(OLD_START)
  })

  it('El método de hoy es la sección de siempre (la que lleva COMIENZO_METODO_COPY) y va dentro del bloque de apagado', () => {
    expect(OLD_START).toBeGreaterThanOrEqual(0)
    expect(OLD_BLOCK).toContain('<section class="guia-home__card guia-home__card--guia"')
    expect(OLD_BLOCK).toContain('COMIENZO_METODO_COPY.kicker')
    expect(OLD_BLOCK).toContain('comienzoSections')
    expect(OLD_BLOCK).toContain('<NoveltyDot v-if="notices.intro"')
    expect(OLD_BLOCK).toContain('@click="abrirHistorias"')
  })

  it('la portada nueva no usa nada de la de hoy, y la de hoy no usa nada de la nueva', () => {
    for (const mine of [
      'COMIENZO_METODO_COPY',
      'comienzoSections',
      'abrirSeccion',
      'abrirHistorias',
    ]) {
      expect(NEW_SECTION, mine).not.toContain(mine)
    }
    for (const theirs of ['METODO_COPY', 'CAMINO_CHAPTERS', 'abrirCapitulo']) {
      expect(OLD_BLOCK.replace(/COMIENZO_METODO_COPY/g, ''), theirs).not.toContain(theirs)
    }
    // Sin botón de «guía completa» en la portada nueva y sin la marca de novedad (es de la de hoy).
    expect(NEW_SECTION).not.toContain('guia-home__cta')
    expect(NEW_SECTION).not.toContain('NoveltyDot')
  })

  it('la portada nueva reusa el aspecto de la de hoy (mismas clases y misma foto)', () => {
    expect(NEW_SECTION).toContain('guia-home__card--metodo')
    expect(NEW_SECTION).toContain(':style="fotoStyle"')
    expect(NEW_SECTION).toContain('guia-home__in--guia')
    expect(STYLE).toMatch(/\.guia-home__card--guia,\s*\.guia-home__card--metodo \{/)
  })
})

describe('portada de El método: los siete capítulos', () => {
  it('recorre CAMINO_CHAPTERS y cada fila abre el capítulo con abrirCapitulo', () => {
    expect(NEW_SECTION).toContain('v-for="ch in CAMINO_CHAPTERS"')
    expect(NEW_SECTION).toContain('@click="abrirCapitulo(ch.step)"')
    expect(NEW_SECTION).toContain('{{ ch.roman }}')
    expect(NEW_SECTION).toContain('{{ ch.title }}')
    expect(NEW_SECTION).toContain('METODO_COPY.chapterAria')
  })

  it('abrirCapitulo navega a metodo-capitulo con el número como texto, con push', () => {
    expect(SCRIPT).toContain("name: 'metodo-capitulo'")
    expect(SCRIPT).toContain('params: { step: String(step) }')
    const at = SCRIPT.indexOf('function abrirCapitulo(')
    expect(at).toBeGreaterThanOrEqual(0)
    const body = SCRIPT.slice(at, SCRIPT.indexOf('\n}', at))
    expect(body).toContain('router.push(')
    // La portada solo navega: no completa, no saltea, no registra.
    for (const banned of ['completeStep', 'skipStep', 'trackCaminoEvent', 'useCaminoStore']) {
      expect(SCRIPT, banned).not.toContain(banned)
    }
  })

  it('los títulos de los siete son los de P-10, en orden', () => {
    expect(CAMINO_CHAPTERS.map((c) => c.title)).toEqual([
      'Tu app',
      'Cómo es una clase',
      'Tu semana',
      'Los ejercicios',
      'Los formatos',
      'Tus músculos',
      'El Aura y la comunidad',
    ])
    expect(CAMINO_CHAPTERS.map((c) => c.step)).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(CAMINO_CHAPTERS.map((c) => c.roman)).toEqual(['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'])
  })

  it('los textos de la portada salen de METODO_COPY y ninguno está escrito en la página', () => {
    for (const key of ['kicker', 'titleLine1', 'titleLine2', 'txt', 'chapterAria'] as const) {
      expect(NEW_SECTION, key).toContain(`METODO_COPY.${key}`)
      expect(TEMPLATE, key).not.toContain(METODO_COPY[key])
    }
  })

  it('los textos de la portada no llevan mínimos ni reglas internas', () => {
    for (const text of Object.values(METODO_COPY)) {
      expect(text).not.toMatch(/\d/)
      expect(text.toLowerCase()).not.toMatch(/m[ií]nimo|umbral|sesiones/)
    }
  })
})

describe('el estado del perfil decide qué portada (T-24, los dos casos)', () => {
  it('encendido: alumno nuevo y alumno actual ven la nueva', () => {
    expect(isMetodoNuevo({ camino: { mode: 'nuevo', splashPending: false, on: true } })).toBe(true)
    expect(isMetodoNuevo({ camino: { mode: 'viejo', splashPending: false, on: true } })).toBe(true)
  })

  it('apagado, API vieja o sin perfil: la de hoy', () => {
    expect(isMetodoNuevo({ camino: { mode: 'nuevo', splashPending: false, on: false } })).toBe(
      false,
    )
    expect(isMetodoNuevo({ camino: { mode: 'viejo', splashPending: false, on: false } })).toBe(
      false,
    )
    expect(isMetodoNuevo({})).toBe(false)
    expect(isMetodoNuevo(null)).toBe(false)
  })
})
