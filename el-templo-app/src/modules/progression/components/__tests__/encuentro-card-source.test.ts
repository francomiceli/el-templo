import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { ENCUENTRO_CARD_SKELETON_PX } from 'src/utils/encuentro-view'

// Fase 220.1 (plan 04, D-09 a D-11, UI-SPEC §1, DP-11): el pie de la tarjeta del encuentro muestra de fondo
// el Aura real que suma "Asisto". No hay @vue/test-utils (y no se instala), así que se lee el .vue como
// texto (mismo método que oraculo-plan-card-source). La plantilla se compara con los espacios colapsados y
// sin comentarios.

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

const CARD = split(read('../EncuentroCard.vue'))

/** Etiqueta de apertura (hasta su `>`) que contiene `marker`. */
function openingTag(text: string, marker: string): string {
  const at = text.indexOf(marker)
  expect(at, `no se encontró ${marker}`).toBeGreaterThanOrEqual(0)
  return text.slice(text.lastIndexOf('<', at), text.indexOf('>', at) + 1)
}

/** Tramo de estilos del Aura de fondo: desde `&__foot--aura` hasta `&__cta {` (sin tocar el resto). */
function auraStyles(): string {
  const from = CARD.style.indexOf('&__foot--aura')
  const to = CARD.style.indexOf('&__cta {')
  expect(from, 'no se encontró &__foot--aura').toBeGreaterThanOrEqual(0)
  expect(to, 'no se encontró &__cta {').toBeGreaterThan(from)
  return CARD.style.slice(from, to)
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

describe('EncuentroCard: el Aura de fondo en Asisto (lectura del .vue)', () => {
  it('la condición sale de la función pura y no se mide el layout desde JavaScript', () => {
    expect(CARD.script).toContain('asistoAuraBackdrop(props.encuentro)')
    expect(CARD.script).toMatch(
      /import \{[^}]*\basistoAuraBackdrop\b[^}]*\} from 'src\/utils\/encuentro-view'/,
    )
    for (const forbidden of [
      'getBoundingClientRect',
      'offsetWidth',
      'offsetHeight',
      'ResizeObserver',
    ]) {
      expect(CARD.script, forbidden).not.toContain(forbidden)
      expect(CARD.template, forbidden).not.toContain(forbidden)
    }
  })

  it('las caras siguen saliendo de cardFaceCount (la regla de las 2 caras no se evita desde la plantilla)', () => {
    expect(CARD.script).toContain('cardFaceCount(')
  })

  it('la caja del número solo está con fondo y es decorativa (aria-hidden)', () => {
    const tag = openingTag(CARD.template, 'class="enc-card__aura"')
    expect(tag).toContain('v-if="auraBackdrop !== null"')
    expect(tag).toContain('aria-hidden="true"')
  })

  it('el número sale de auraBackdrop: ningún "+" con un dígito escrito a mano', () => {
    expect(CARD.template).toContain('+{{ auraBackdrop }}')
    expect(CARD.template).not.toMatch(/\+\s*\d/)
  })

  it('el pie lleva la clase enc-card__foot--aura atada a auraBackdrop', () => {
    const tag = openingTag(CARD.template, 'class="enc-card__foot"')
    expect(tag).toMatch(/:class="\{[^}]*'enc-card__foot--aura': auraBackdrop !== null[^}]*\}"/)
  })

  it('solo el botón Asisto suma el Aura a su nombre accesible', () => {
    const buttons = CARD.template.match(/<q-btn\b[^>]*>/g) ?? []
    expect(buttons).toHaveLength(3)
    const withAura = buttons.filter((tag) => tag.includes('attendWithAura('))
    expect(withAura).toHaveLength(1)
    const asisto = openingTag(CARD.template, `v-if="state === 'asisto'"`)
    expect(asisto).toContain(':aria-label=')
    expect(asisto).toContain('attendWithAura(auraBackdrop)')
    expect(CARD.script).toMatch(
      /import \{[^}]*\battendWithAura\b[^}]*\} from 'src\/constants\/encuentros-copy'/,
    )
  })

  it('la caja del número va después del contador y antes del botón Asisto', () => {
    expect(
      inOrder(CARD.template, [
        'class="enc-card__counter"',
        'class="enc-card__aura"',
        `v-if="state === 'asisto'"`,
      ]),
    ).toBe(true)
  })
})

describe('EncuentroCard: estilos del Aura de fondo (lectura del .vue)', () => {
  it('usa solo los tokens de Aura y ningún color nuevo', () => {
    const styles = auraStyles()
    expect(styles).toContain('$pd-gold-tint')
    expect(styles).toContain('$pd-aura-spark')
    const hexes = styles.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []
    expect(hexes.every((hex) => hex === '#fff')).toBe(true)
    expect(styles).not.toMatch(/blue|azul/i)
  })

  it('no se mueve: sin animation, transition ni keyframes', () => {
    const styles = auraStyles()
    expect(styles).not.toContain('animation')
    expect(styles).not.toContain('transition')
    expect(styles).not.toContain('@keyframes')
  })

  it('si el número no entra salta a un segundo renglón recortado: sin position absolute', () => {
    const styles = auraStyles()
    expect(styles).not.toContain('position: absolute')
    expect(styles).toContain('flex-wrap: wrap')
    expect(styles).toContain('overflow: hidden')
  })

  it('el tamaño del número depende del ancho: 40, 48 y 60 px (cortes en 375 y 430)', () => {
    const styles = auraStyles()
    expect(
      inOrder(styles, [
        'font-size: 40px',
        'min-width: 375px',
        'font-size: 48px',
        'min-width: 430px',
        'font-size: 60px',
      ]),
    ).toBe(true)
  })

  it('la chispa escala con el número: 14, 18 y 22 px', () => {
    expect(inOrder(auraStyles(), ['font-size: 14px', 'font-size: 18px', 'font-size: 22px'])).toBe(
      true,
    )
  })

  it('no queda el viejo corte de 359.98 px (dejaba afuera los 360 px) ni un max-width', () => {
    const styles = auraStyles()
    expect(styles).not.toContain('359')
    expect(styles).not.toContain('max-width')
  })

  it('no toca el alto ni el relleno del pie (la tarjeta no crece)', () => {
    const foot = CARD.style.slice(CARD.style.indexOf('&__foot {'), CARD.style.indexOf('&__faces'))
    expect(foot).toContain('min-height: 64px')
    expect(foot).toContain('padding: 8px 12px 12px 16px')
    expect(foot).toContain('gap: 12px')
  })
})

// Fase 221 (plan 15, D-21, Propuesta 7, UI-SPEC Pantalla 2): la tarjeta sirve en Ágora. Dos props nuevas con
// valor por defecto (Mi Templo no las pasa y se ve igual), la distancia como rótulo, la marca "Nuevo" y la
// raíz que se estira para que una fila de tarjetas mida lo mismo.

/** Texto de la cabecera de la plantilla (desde `enc-card__head` hasta el cuerpo). */
function headTemplate(): string {
  const from = CARD.template.indexOf('class="enc-card__head"')
  const to = CARD.template.indexOf('class="enc-card__body"')
  expect(from, 'no se encontró enc-card__head').toBeGreaterThanOrEqual(0)
  expect(to, 'no se encontró enc-card__body').toBeGreaterThan(from)
  return CARD.template.slice(from, to)
}

/** Lo que hay entre una etiqueta `<template ...>` que contiene `marker` y su cierre. */
function templateBlock(text: string, marker: string): string {
  const tag = openingTag(text, marker)
  expect(tag.startsWith('<template'), `${marker} no está en un <template>`).toBe(true)
  const from = text.indexOf(tag)
  const to = text.indexOf('</template>', from)
  expect(to, 'el <template> no se cierra').toBeGreaterThan(from)
  return text.slice(from + tag.length, to)
}

describe('EncuentroCard: contexto Ágora (lectura del .vue)', () => {
  it('declara context (por defecto mi-templo) e isNew (por defecto false)', () => {
    expect(CARD.script).toContain("context?: 'mi-templo' | 'agora'")
    expect(CARD.script).toContain('isNew?: boolean')
    expect(CARD.script).toContain('withDefaults(')
    expect(CARD.script).toMatch(/withDefaults\([\s\S]*context: 'mi-templo'[\s\S]*isNew: false/)
  })

  it('las cuatro props de siempre siguen como estaban (Mi Templo no pasa las nuevas)', () => {
    for (const prop of [
      'encuentro: MemberEncuentro',
      'kicker: string',
      'now: Date',
      'busy: boolean',
    ]) {
      expect(CARD.script, prop).toContain(prop)
    }
  })

  it('la parte derecha de la cabecera (N fechas y la distancia) sale cuando el contexto es agora', () => {
    const block = templateBlock(headTemplate(), `v-if="context === 'mi-templo'"`)
    expect(block).toContain('datesCountLabel(encuentro.groupSize)')
    expect(block).toContain('{{ distance }}')
    // Nada de la parte derecha queda fuera de la condición.
    const outside = headTemplate().replace(block, '')
    expect(outside).not.toContain('datesCountLabel(')
    expect(outside).not.toContain('{{ distance }}')
  })

  it('el rótulo sigue saliendo de kicker (en Ágora la página le pasa la distancia)', () => {
    expect(headTemplate()).toContain('{{ kicker }}')
  })

  it('"Nuevo": NoveltyDot y la palabra, solo con isNew, y la palabra visible va aria-hidden', () => {
    const block = templateBlock(headTemplate(), 'v-if="isNew"')
    expect(block).toContain('<NoveltyDot />')
    expect(block).toContain('{{ AGORA_COPY.newLabel }}')
    const word = openingTag(block, 'class="enc-card__new"')
    expect(word).toContain('aria-hidden="true"')
    expect(headTemplate().match(/<NoveltyDot\b/g) ?? []).toHaveLength(1)
    expect(CARD.script).toMatch(/import NoveltyDot from 'src\/components\/NoveltyDot\.vue'/)
    expect(CARD.script).toMatch(
      /import \{[^}]*\bAGORA_COPY\b[^}]*\} from 'src\/constants\/agora-copy'/,
    )
  })

  it('la primera línea no lleva Aura (Ajuste 1 del orquestador: el Aura va de fondo en Asisto)', () => {
    const head = headTemplate()
    expect(head).not.toMatch(/\+\s*\{\{/)
    expect(head).not.toContain('auraBackdrop')
    expect(head).not.toMatch(/aura/i)
    expect(CARD.style).not.toContain('aura-tag')
  })

  it('el Aura de fondo del pie sigue usando asistoAuraBackdrop (Ágora la hereda sin tocarla)', () => {
    expect(CARD.script).toContain('asistoAuraBackdrop(props.encuentro)')
  })

  it('no mide el layout desde JavaScript', () => {
    for (const forbidden of [
      'getBoundingClientRect',
      'offsetWidth',
      'offsetHeight',
      'ResizeObserver',
    ]) {
      expect(CARD.script, forbidden).not.toContain(forbidden)
    }
  })

  it('no suma animaciones ni transiciones en el encabezado', () => {
    const head = CARD.style.slice(CARD.style.indexOf('&__head {'), CARD.style.indexOf('&__body {'))
    expect(head.length).toBeGreaterThan(0)
    expect(head).not.toContain('animation')
    expect(head).not.toContain('transition')
  })
})

describe('EncuentroCard: estilos para una fila de tarjetas (lectura del .vue)', () => {
  it('la raíz es una columna flex y el cuerpo se estira (todas miden la más alta)', () => {
    const root = CARD.style.slice(
      CARD.style.indexOf('.enc-card {'),
      CARD.style.indexOf('&:focus-visible'),
    )
    expect(root).toContain('display: flex')
    expect(root).toContain('flex-direction: column')
    const body = CARD.style.slice(CARD.style.indexOf('&__body {'), CARD.style.indexOf('&__thumb {'))
    expect(body).toMatch(/flex: 1;/)
  })

  it('usa los tokens $pd-sand y $pd-light-line-soft y no las variables locales viejas', () => {
    expect(CARD.style).toContain('$pd-sand')
    expect(CARD.style).toContain('$pd-light-line-soft')
    const oldWaitBg = ['$wait', 'bg'].join('-')
    const oldFootLine = ['$foot', 'line'].join('-')
    expect(CARD.style).not.toContain(oldWaitBg)
    expect(CARD.style).not.toContain(oldFootLine)
  })

  it('la palabra "Nuevo" usa Montserrat 13/700 en $pd-ink', () => {
    const at = CARD.style.indexOf('&__new {')
    expect(at, 'no se encontró &__new').toBeGreaterThanOrEqual(0)
    const block = CARD.style.slice(at, CARD.style.indexOf('}', at))
    expect(block).toContain("font-family: 'Montserrat', sans-serif")
    expect(block).toContain('font-size: 13px')
    expect(block).toContain('font-weight: 700')
    expect(block).toContain('color: $pd-ink')
    expect(block).toContain('margin-left: 4px')
  })

  it('el estilo no usa azul ni dorado nuevo (el dorado es solo del Aura de fondo)', () => {
    const at = CARD.style.indexOf('&__new {')
    const block = CARD.style.slice(at, CARD.style.indexOf('}', at))
    expect(block).not.toMatch(/blue|azul|gold|aura/i)
  })
})

describe('EncuentroCard: alto del esqueleto compartido con Mi Templo', () => {
  it('la constante vive en encuentro-view y Mi Templo la importa en vez de tener la suya', () => {
    expect(ENCUENTRO_CARD_SKELETON_PX).toBe(194)
    const page = split(read('../../pages/MiTemplo.vue'))
    expect(page.script).toMatch(
      /import \{[^}]*\bENCUENTRO_CARD_SKELETON_PX\b[^}]*\} from 'src\/utils\/encuentro-view'/,
    )
    expect(page.script).not.toMatch(/const ENCUENTRO_SKELETON_PX\b/)
    expect(page.template).toContain(':height="ENCUENTRO_CARD_SKELETON_PX"')
  })
})
