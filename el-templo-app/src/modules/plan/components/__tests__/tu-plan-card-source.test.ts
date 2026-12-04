import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 220 (plan 08, D-21): "Tu plan" acepta el tono terracota, un punto junto al rótulo y acciones
// propias, SIN cambiar lo que muestra Planes. No hay @vue/test-utils (y no se instala): se lee el .vue
// como texto. La plantilla se compara con los espacios colapsados: el formato no cambia el contenido.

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

/** Cuerpo de una llave `{ ... }` que abre después de `head`. */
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

const CARD = split(read('../TuPlanCard.vue'))
const SKELETON = split(read('../TuPlanCardSkeleton.vue'))
const PLANES_PAGE = split(read('../../pages/PlanesPage.vue'))

describe('TuPlanCard: props nuevas con el comportamiento de hoy por defecto (lectura del .vue)', () => {
  it('withDefaults deja tone en "dark" y showCta en true', () => {
    expect(CARD.script).toContain('withDefaults(')
    expect(CARD.script).toMatch(/tone\?:\s*'dark'\s*\|\s*'terracota'/)
    expect(CARD.script).toMatch(/showCta\?:\s*boolean/)
    expect(CARD.script).toMatch(/\{\s*tone:\s*'dark',\s*showCta:\s*true\s*\}/)
  })

  it('la clase tp-frame--terracota depende de tone === "terracota" y de nada más', () => {
    expect(CARD.template).toContain(":class=\"{ 'tp-frame--terracota': tone === 'terracota' }\"")
  })

  it('el botón de WhatsApp solo se dibuja con showCta', () => {
    const at = CARD.template.indexOf('class="tp-cta"')
    expect(at).toBeGreaterThanOrEqual(0)
    const tag = CARD.template.slice(CARD.template.lastIndexOf('<button', at), at)
    expect(tag).toContain('v-if="showCta"')
  })

  it('"sin plan" sin botón no deja el espacio del botón: la clase solo sale con showCta en false', () => {
    expect(CARD.template).toContain(':class="{ \'tp-top--no-cta\': !showCta }"')
  })
})

describe('TuPlanCard: huecos para quien la usa (lectura del .vue)', () => {
  it('los DOS rótulos (línea de tiempo y sin plan / bienvenida) llevan el hueco kicker-extra', () => {
    const kickers = CARD.template.match(/<p class="tp-kicker[^>]*>.*?<\/p>/g) ?? []
    expect(kickers).toHaveLength(2)
    for (const kicker of kickers) {
      expect(kicker).toContain('<slot name="kicker-extra"')
      // El hueco va pegado al texto del rótulo, no en otra línea.
      expect(kicker).toMatch(/\}\}<slot name="kicker-extra"/)
    }
  })

  it('tp-actions solo existe si viene el hueco actions, y lo contiene', () => {
    const at = CARD.template.indexOf('class="tp-actions"')
    expect(at).toBeGreaterThanOrEqual(0)
    const open = CARD.template.slice(
      CARD.template.lastIndexOf('<div', at),
      CARD.template.indexOf('>', at),
    )
    expect(open).toContain('v-if="$slots.actions"')
    const close = CARD.template.indexOf('</div>', at)
    expect(CARD.template.slice(at, close)).toContain('<slot name="actions"')
  })

  it('tp-actions va al final de la card, después de la línea de tiempo y del bloque sin plan', () => {
    const actions = CARD.template.indexOf('class="tp-actions"')
    expect(actions).toBeGreaterThan(CARD.template.indexOf('class="tp-tl"'))
    expect(actions).toBeGreaterThan(CARD.template.indexOf('class="tp-top"'))
    expect(actions).toBeGreaterThan(CARD.template.indexOf('class="tp-cta"'))
  })
})

describe('TuPlanCard: el tono terracota cambia solo colores (lectura del .vue)', () => {
  const TERRA = bodyAfter(CARD.style, '.tp-frame--terracota {')

  it('el marco, la superficie y la línea salen de los mixins del sketch 042 D', () => {
    expect(TERRA).toContain('@include pd-frame-terracota')
    expect(TERRA).toContain('@include pd-card-terracota')
    expect(TERRA).toContain('@include pd-line-terracota')
  })

  it('los textos van en #f2ede5 y #fff, nunca en los cremas de la tarjeta oscura (no llegan a AA)', () => {
    expect(TERRA).toContain('$pd-terra-text')
    expect(TERRA).toContain('$pd-terra-text-strong')
    for (const forbidden of ['$pd-cream-2', '$pd-cream-3', '#f0e6d6', '#e3c9a8']) {
      expect(TERRA, forbidden).not.toContain(forbidden)
    }
    // El `$pd-cream` pelado solo puede aparecer una vez: el fondo del marcador de "confirmada".
    expect(TERRA.match(/\$pd-cream(?![\w-])/g) ?? []).toHaveLength(1)
  })

  it('sin dorado ni azul, y sin movimiento nuevo', () => {
    for (const forbidden of ['#c9a24a', 'gold', 'blue', 'animation', 'transition', '@keyframes']) {
      expect(TERRA, forbidden).not.toContain(forbidden)
    }
  })

  it('no hay movimiento nuevo en ningún estilo de la tarjeta: el único @keyframes es el de siempre', () => {
    expect(CARD.style).not.toContain('transition')
    expect(CARD.style).toContain('@include pd-sheen-keyframes')
    expect(CARD.style.match(/@keyframes/g) ?? []).toHaveLength(0)
  })
})

describe('TuPlanCardSkeleton: mismo tono (lectura del .vue)', () => {
  it('tone por defecto "dark"', () => {
    expect(SKELETON.script).toMatch(/tone\?:\s*'dark'\s*\|\s*'terracota'/)
    expect(SKELETON.script).toMatch(/\{\s*tone:\s*'dark'\s*\}/)
  })

  it('la clase terracota depende de tone y el marco usa los mismos mixins', () => {
    expect(SKELETON.template).toContain(
      ":class=\"{ 'tps-frame--terracota': tone === 'terracota' }\"",
    )
    const terra = bodyAfter(SKELETON.style, '.tps-frame--terracota {')
    expect(terra).toContain('@include pd-frame-terracota')
    expect(terra).toContain('@include pd-card-terracota')
    expect(terra).toContain('@include pd-line-terracota')
  })
})

describe('PlanesPage: la tarjeta de Planes es terracota, como la de Oráculo (222.1-12)', () => {
  it('usa la tarjeta con tone="terracota", con el botón de WhatsApp (sin show-cta)', () => {
    expect(PLANES_PAGE.template).toContain(
      '<TuPlanCard :model="timeline" tone="terracota" @cta="openPlanWhatsApp" />',
    )
    const tags = PLANES_PAGE.template.match(/<TuPlanCard\b[^>]*>/g) ?? []
    expect(tags).toHaveLength(1)
    expect(tags[0]).toContain('tone="terracota"')
    expect(tags[0]).not.toContain('tone="dark"')
    expect(tags[0]).not.toContain('show-cta')
    expect(tags[0]).not.toContain('showCta')
  })

  it('el esqueleto lleva el mismo tono: al cargar y al llegar el dato la tarjeta no cambia de color', () => {
    expect(PLANES_PAGE.template).toContain('<TuPlanCardSkeleton v-else tone="terracota" />')
    const tags = PLANES_PAGE.template.match(/<TuPlanCardSkeleton\b[^>]*>/g) ?? []
    expect(tags).toHaveLength(1)
    expect(tags[0]).not.toContain('dark')
  })
})

function channel(c: number): number {
  const v = c / 255
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}

function contrast(a: string, b: string): number {
  const lum = (hex: string): number => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(bl)
  }
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

describe('TuPlanCard: el botón de WhatsApp sobre la terracota (222.1-12)', () => {
  const TERRA = bodyAfter(CARD.style, '.tp-frame--terracota {')
  const CTA = bodyAfter(TERRA, '.tp-cta {')
  const PREMIUM = read('../../../../css/_premium-card.scss')
  const token = (name: string): string =>
    new RegExp(`\\$${name}:\\s*(#[0-9a-fA-F]{6})`).exec(PREMIUM)?.[1] ?? ''

  it('usa el estilo del botón claro "Ver planes" de Oráculo: $pd-terra-btn-bg con texto $pd-btn-b', () => {
    expect(CTA).toMatch(/background:\s*\$pd-terra-btn-bg;/)
    expect(CTA).toMatch(/color:\s*\$pd-btn-b;/)
    // Mismos colores que el botón de Oráculo (no un valor propio).
    const oraculo = read('../OraculoPlanCard.vue')
    expect(oraculo).toMatch(/background:\s*\$pd-terra-btn-bg;/)
    expect(oraculo).toMatch(/color:\s*\$pd-btn-b;/)
  })

  it('sin el destello del botón terracota de antes', () => {
    expect(bodyAfter(CTA, '&::after {')).toMatch(/content:\s*none;/)
  })

  it('el ícono de WhatsApp conserva su verde (sin el filtro que lo pasaba a blanco)', () => {
    expect(bodyAfter(TERRA, '.tp-cta__icon {')).toMatch(/filter:\s*none;/)
    // El filtro blanco sigue en el tono oscuro (fuera del bloque terracota).
    expect(CARD.style.replace(TERRA, '')).toContain('filter: brightness(0) invert(1);')
  })

  it('el foco se ve sobre el crema', () => {
    expect(bodyAfter(CTA, '&:focus-visible {')).toMatch(
      /outline:\s*2px solid \$pd-terra-text-strong;/,
    )
  })

  it('contraste AA: el texto del botón (4,5:1) y el ícono de WhatsApp (3:1) sobre su fondo', () => {
    const bg = token('pd-terra-btn-bg')
    const ink = token('pd-btn-b')
    expect(bg).not.toBe('')
    expect(ink).not.toBe('')
    expect(contrast(ink, bg)).toBeGreaterThanOrEqual(4.5)
    const svg = readFileSync(
      fileURLToPath(new URL('../../../../../public/icons/whatsapp.svg', import.meta.url)),
      'utf8',
    )
    const fill = /fill="(#[0-9a-fA-F]{6})"/.exec(svg)?.[1] ?? ''
    expect(fill).not.toBe('')
    expect(contrast(fill, bg)).toBeGreaterThanOrEqual(3)
  })
})
