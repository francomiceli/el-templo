import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { COMIENZO_CARD_SKELETON_PX } from 'src/utils/comienzo-view'

// Fase 222.1 (plan 08, D-01, D-02, DP-9): la tarjeta "El comienzo" es presentacional y todo su texto sale del
// modelo. No hay @vue/test-utils (y no se instala), así que se lee el .vue como texto (mismo método que
// encuentro-card-source). La plantilla se compara con los espacios colapsados y sin comentarios.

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

const SOURCE = read('../ComienzoCard.vue')
const CARD = split(SOURCE)

/** Etiqueta de apertura (hasta su `>`) que contiene `marker`. */
function openingTag(text: string, marker: string): string {
  const at = text.indexOf(marker)
  expect(at, `no se encontró ${marker}`).toBeGreaterThanOrEqual(0)
  return text.slice(text.lastIndexOf('<', at), text.indexOf('>', at) + 1)
}

/** El bloque `selector { ... }` (sin llaves anidadas) de los estilos. */
function styleBlock(style: string, selector: string): string {
  const at = style.indexOf(selector)
  expect(at, `no se encontró ${selector}`).toBeGreaterThanOrEqual(0)
  return style.slice(at, style.indexOf('}', at) + 1)
}

/** El texto de la plantilla sin las interpolaciones `{{ ... }}` ni las etiquetas. */
function looseText(template: string): string {
  return template
    .replace(/\{\{[\s\S]*?\}\}/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

describe('ComienzoCard: todo el texto sale del modelo (D-01, DP-1)', () => {
  it('la plantilla no tiene ningún texto suelto: solo interpolaciones', () => {
    expect(looseText(CARD.template)).toBe('')
  })

  it('no escribe a mano ninguna de las palabras de la tarjeta', () => {
    for (const word of [
      'Leer',
      'El comienzo',
      'Tu camino empieza',
      'PASO',
      '+20',
      'Aura',
      'Sumaste',
      'Paso ',
    ]) {
      expect(CARD.template, word).not.toContain(word)
    }
  })

  it('el título, el subtítulo, la etiqueta y el panel vienen del modelo', () => {
    for (const expr of [
      '{{ model.header }}',
      '{{ model.subtitle }}',
      '{{ model.tag.text }}',
      '{{ model.tag.spark }}',
      '{{ model.panel.action }}',
      '{{ model.panel.step }}',
      '{{ model.panel.title }}',
      '{{ model.panel.line }}',
      '{{ model.panel.kicker }}',
      '{{ model.panel.aura }}',
      '{{ model.panel.tail }}',
      '{{ col.roman }}',
    ]) {
      expect(CARD.template, expr).toContain(expr)
    }
  })

  it('el alto del esqueleto (276) vive en el util, no escrito en el .vue', () => {
    expect(COMIENZO_CARD_SKELETON_PX).toBe(276)
    expect(SOURCE).not.toContain('276')
    expect(CARD.script).not.toContain('COMIENZO_CARD_SKELETON_PX')
  })
})

describe('ComienzoCard: accesibilidad (DP-9)', () => {
  it('cada columna es un <li> con su "Paso N de 7, estado"', () => {
    const li = openingTag(CARD.template, 'class="comienzo-card__col"')
    expect(li.startsWith('<li')).toBe(true)
    expect(li).toContain('v-for="col in model.columns"')
    // WR-04: el `aria-label` de un <li> no interactivo se ignora: va como texto solo para lector de pantalla.
    expect(li).not.toContain('aria-label')
    expect(CARD.template).toMatch(/<span class="sr-only">\{\{ col\.ariaLabel \}\}<\/span>/)
  })

  it('el romano del fuste es decorativo', () => {
    const roman = openingTag(CARD.template, '{{ col.roman }}')
    // `openingTag` busca el `<` anterior al marcador: la etiqueta que abre el romano.
    expect(roman).toContain('aria-hidden="true"')
    expect(CARD.template).toMatch(/<b aria-hidden="true">\s*\{\{ col\.roman \}\}\s*<\/b>/)
  })

  it('la etiqueta del Aura se lee entera (role img y "+20 de Aura al terminar" del modelo)', () => {
    const tag = openingTag(CARD.template, 'class="comienzo-card__tag"')
    expect(tag).toContain('role="img"')
    expect(tag).toContain(':aria-label="model.tag.ariaLabel"')
  })

  it('el paso se lee "Paso N de 7" con texto oculto, sin aria-label en <p>, y los adornos no se leen', () => {
    const tpl = CARD.template.replace(/\s+/g, ' ')
    // Un `aria-label` en un <p> (rol paragraph) lo ignoran VoiceOver y TalkBack: se lee el texto visible.
    expect(CARD.template).not.toMatch(/<p[^>]*aria-label/)
    expect(CARD.template).not.toContain('model.panel.stepAria"')
    expect(
      tpl.match(/<span class="sr-only">\{\{ model\.panel\.stepAria \}\}<\/span>/g),
    ).toHaveLength(2)
    // El paso visible (romano en Cinzel) no se lee: lo dice el texto oculto.
    expect(
      tpl.match(/<span aria-hidden="true">\{\{ model\.panel\.step \}\}<\/span>/g),
    ).toHaveLength(2)
    expect(SOURCE).toMatch(/\.sr-only \{[^}]*clip: rect\(0, 0, 0, 0\)/)
    for (const marker of [
      'class="comienzo-card__arch"',
      'class="comienzo-card__floor"',
      'class="comienzo-card__cap"',
      'class="comienzo-card__base"',
    ]) {
      expect(openingTag(CARD.template, marker), marker).toContain('aria-hidden="true"')
    }
    expect(openingTag(CARD.template, 'name="lock"')).toContain('aria-hidden="true"')
  })

  it('la sección se nombra con su título y no es un enlace', () => {
    const root = openingTag(CARD.template, 'class="comienzo-card"')
    expect(root.startsWith('<section')).toBe(true)
    expect(root).toContain('aria-labelledby="comienzo-card-title"')
    expect(CARD.template).toContain('id="comienzo-card-title"')
    expect(SOURCE).not.toContain('role="link"')
  })
})

// WR-05: contraste WCAG del texto chico (subtítulo 12,5 px y encabezado 15 px) sobre el terracota de arriba.
function channel(c: number): number {
  const v = c / 255
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}

function luminance([r, g, b]: number[]): number {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

function contrast(a: number[], b: number[]): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

function hex(value: string): number[] {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(value)
  expect(m, `no es un #rrggbb: ${value}`).not.toBeNull()
  return [parseInt(m![1], 16), parseInt(m![2], 16), parseInt(m![3], 16)]
}

describe('ComienzoCard: contraste del texto chico (WR-05)', () => {
  const PREMIUM = read('../../../../css/_premium-card.scss')
  const cream = hex(/\$pd-cream:\s*(#[0-9a-f]{6})/i.exec(PREMIUM)![1])
  const top = /\$terra-top:\s*rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)/.exec(CARD.style)!
  const alpha = Number(top[4])
  // Peor caso: la foto de fondo es blanca. El velo terracota se mezcla con ella por su opacidad.
  const worst = [1, 2, 3].map((i) => Number(top[i]) * alpha + 255 * (1 - alpha))

  it('222.1-12: el encabezado mide 15 px (a 16 no entra con la tilde a 360 px) y ya no baja 20 px', () => {
    const kick = styleBlock(CARD.style, '&__kick')
    expect(kick).toMatch(/font-size:\s*15px;/)
    expect(kick).not.toMatch(/margin:\s*20px/)
    // UAT visual 2026-12-04: a 7 px del borde quedaba pegado; va a 14 px (el relleno de la tarjeta).
    expect(kick).toMatch(/margin:\s*14px 0 0/)
    expect(kick).not.toMatch(/font-size:\s*16px/)
    // El tracking baja de 0,1em pero no por debajo de 0,04em (límite del pedido).
    const tracking = Number(/letter-spacing:\s*([\d.]+)em;/.exec(kick)?.[1])
    expect(tracking).toBeGreaterThanOrEqual(0.04)
    expect(tracking).toBeLessThan(0.1)
    // El subtítulo no cambia de tamaño.
    expect(styleBlock(CARD.style, '&__subt')).toMatch(/font-size:\s*12\.5px;/)
  })

  it('el subtítulo y el encabezado van en la crema clara, no en la crema 2', () => {
    expect(styleBlock(CARD.style, '&__subt')).toMatch(/color:\s*\$pd-cream;/)
    expect(styleBlock(CARD.style, '&__kick')).toMatch(/color:\s*\$pd-cream;/)
  })

  it('la crema sobre el terracota llega a 4,5:1 incluso con la foto más clara', () => {
    expect(contrast(cream, worst)).toBeGreaterThanOrEqual(4.5)
  })
})

describe('ComienzoCard: el encabezado y la etiqueta del Aura comparten fila (222.1-12)', () => {
  const TOP_START = CARD.template.indexOf('class="comienzo-card__top"')
  const TOP = CARD.template.slice(
    TOP_START,
    CARD.template.indexOf('<p class="comienzo-card__subt"'),
  )

  it('el encabezado y la etiqueta van DENTRO de la misma fila, el encabezado primero', () => {
    expect(TOP_START).toBeGreaterThanOrEqual(0)
    expect(TOP).toContain('class="comienzo-card__kick"')
    expect(TOP).toContain('class="comienzo-card__tag"')
    expect(TOP.indexOf('comienzo-card__kick')).toBeLessThan(TOP.indexOf('comienzo-card__tag'))
    // La fila es lo primero de la tarjeta: la etiqueta ya no cuelga suelta antes del encabezado.
    const root = CARD.template.indexOf('class="comienzo-card"')
    expect(CARD.template.indexOf('comienzo-card__tag')).toBeGreaterThan(
      CARD.template.indexOf('comienzo-card__top', root),
    )
  })

  it('la fila es un flex y la etiqueta ocupa su lugar en el flujo (nunca se pisan): sin position absolute', () => {
    const top = styleBlock(CARD.style, '&__top')
    expect(top).toMatch(/display:\s*flex;/)
    const kick = styleBlock(CARD.style, '&__kick')
    expect(kick).toMatch(/flex:\s*1 1 auto;/)
    expect(kick).toMatch(/min-width:\s*0;/)
    expect(kick).toMatch(/padding-right:\s*\d+px;/)
    const tag = styleBlock(CARD.style, '&__tag')
    expect(tag).toMatch(/flex:\s*none;/)
    expect(tag).not.toMatch(/position:\s*absolute/)
  })

  it('el alto de la fila (27 px) es el del encabezado de antes: la tarjeta no crece', () => {
    expect(styleBlock(CARD.style, '&__top')).toMatch(/min-height:\s*27px;/)
  })

  it('la etiqueta muestra "+N" y el símbolo del Aura (✦) decorativo, sin la palabra "Aura"', () => {
    const tag = CARD.template.slice(
      CARD.template.indexOf('class="comienzo-card__tag"'),
      CARD.template.indexOf('</span> </div>', CARD.template.indexOf('class="comienzo-card__tag"')),
    )
    expect(tag).toContain('{{ model.tag.text }}')
    const spark = openingTag(CARD.template, 'comienzo-card__spark')
    expect(spark).toContain('aria-hidden="true"')
    expect(CARD.template).toContain('{{ model.tag.spark }}')
    expect(CARD.template).not.toContain('model.tag.word')
    expect(CARD.template).not.toContain('<small')
    expect(SOURCE).not.toMatch(/\.comienzo-card__tag[^}]*small/)
    expect(styleBlock(CARD.style, '&__spark')).toMatch(/font-size:\s*13px;/)
  })

  it('el lector de pantalla sigue leyendo la etiqueta entera por su aria-label', () => {
    const tag = openingTag(CARD.template, 'class="comienzo-card__tag"')
    expect(tag).toContain('role="img"')
    expect(tag).toContain(':aria-label="model.tag.ariaLabel"')
  })
})

describe('ComienzoCard: el botón "Leer"', () => {
  it('emite `read` por un handler del script (sin flechas en la plantilla)', () => {
    const button = openingTag(CARD.template, 'class="comienzo-card__cta"')
    expect(button).toContain('type="button"')
    expect(button).toContain('@click="onRead"')
    expect(button).not.toContain('=>')
    expect(CARD.script).toContain('defineEmits<{ read: [] }>()')
    expect(CARD.script).toMatch(/function onRead\(\): void \{\s*emit\('read'\)\s*\}/)
  })

  it('solo el estado "listo" lo dibuja', () => {
    const at = CARD.template.indexOf('class="comienzo-card__cta"')
    const ready = CARD.template.indexOf("model.panel.kind === 'listo'")
    const waiting = CARD.template.indexOf("model.panel.kind === 'esperando'")
    expect(ready).toBeGreaterThanOrEqual(0)
    expect(at).toBeGreaterThan(ready)
    expect(at).toBeLessThan(waiting)
  })
})

describe('ComienzoCard: presentacional', () => {
  it('el script no importa stores, axios ni el router', () => {
    expect(CARD.script).not.toMatch(/from 'pinia'/)
    expect(CARD.script).not.toMatch(/stores\//)
    expect(CARD.script).not.toMatch(/boot\/axios/)
    expect(CARD.script).not.toMatch(/vue-router/)
    expect(CARD.script).not.toMatch(/\buse[A-Z]\w+Store\b/)
  })

  it('no mide el layout desde JavaScript (WebKit)', () => {
    expect(SOURCE).not.toMatch(
      /getBoundingClientRect|offsetWidth|offsetHeight|clientWidth|clientHeight|ResizeObserver/,
    )
  })

  it('su única prop es el modelo', () => {
    expect(CARD.script).toContain('defineProps<{ model: ComienzoCardView }>()')
  })
})

describe('ComienzoCard: estilos', () => {
  it('importa los tokens de la tarjeta premium', () => {
    expect(CARD.style).toContain("@import 'src/css/premium-card'")
  })

  it('usa Cinzel para el título, el paso y los romanos', () => {
    expect(CARD.style.match(/'Cinzel'/g)?.length ?? 0).toBeGreaterThanOrEqual(3)
  })

  it('sin animaciones ni transiciones propias', () => {
    expect(CARD.style).not.toMatch(/\btransition\s*:|\banimation\s*:|@keyframes/)
  })

  it('sin azul: ni la palabra ni un hex de azul dominante', () => {
    expect(CARD.style).not.toMatch(/#00f\b|\bblue\b|\bnavy\b|\bcyan\b/i)
    const hexes = new Set(CARD.style.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) ?? [])
    expect(hexes.size).toBeGreaterThan(0)
    for (const hex of hexes) {
      const full = hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join('')}` : hex
      const r = parseInt(full.slice(1, 3), 16)
      const g = parseInt(full.slice(3, 5), 16)
      const b = parseInt(full.slice(5, 7), 16)
      expect(b > r && b > g, `${hex} tiene azul dominante`).toBe(false)
    }
    for (const match of CARD.style.matchAll(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/g)) {
      const [r, g, b] = [Number(match[1]), Number(match[2]), Number(match[3])]
      expect(b > r && b > g, `${match[0]} tiene azul dominante`).toBe(false)
    }
  })

  it('el fondo usa la foto local, sin CDN', () => {
    expect(CARD.style).toContain("url('/bars-open.webp')")
    expect(SOURCE).not.toMatch(/https?:\/\//)
  })

  it('el botón mide 44 px de alto', () => {
    expect(CARD.style).toContain('@include pd-cta(44px)')
  })

  it('nunca la palabra "ranking"', () => {
    expect(SOURCE.toLowerCase()).not.toContain(['ran', 'king'].join(''))
  })
})
