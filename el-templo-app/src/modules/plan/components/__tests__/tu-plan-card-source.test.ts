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

describe('PlanesPage: no cambia lo que muestra Planes (lectura del .vue)', () => {
  it('usa la tarjeta sin tono y sin show-cta', () => {
    expect(PLANES_PAGE.template).toContain(
      '<TuPlanCard :model="timeline" @cta="openPlanWhatsApp" />',
    )
    const tags = PLANES_PAGE.template.match(/<TuPlanCard\b[^>]*>/g) ?? []
    expect(tags).toHaveLength(1)
    expect(tags[0]).not.toContain('tone')
    expect(tags[0]).not.toContain('show-cta')
    expect(tags[0]).not.toContain('showCta')
  })

  it('usa el esqueleto sin tono', () => {
    expect(PLANES_PAGE.template).toContain('<TuPlanCardSkeleton v-else />')
  })
})
