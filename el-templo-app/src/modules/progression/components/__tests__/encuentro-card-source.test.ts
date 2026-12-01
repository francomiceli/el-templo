import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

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
