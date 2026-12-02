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

describe('EncuentroCard: el botón de anotarse con ficha de Aura (sketch 047, lectura del .vue)', () => {
  it('ya no queda el Aura de fondo de la 220.1: ni la caja, ni la clase del pie, ni sus estilos', () => {
    for (const gone of ['enc-card__aura', 'enc-card__foot--aura']) {
      expect(CARD.template, gone).not.toContain(gone)
      expect(CARD.style, gone).not.toContain(gone)
    }
    for (const gone of ['&__aura', '&__foot--aura', '$pd-gold-tint', '$pd-aura-spark']) {
      expect(CARD.style, gone).not.toContain(gone)
    }
  })

  it('asisto y vas son UN solo EncuentroCta (no se desmonta al confirmar)', () => {
    const tag = openingTag(CARD.template, '<EncuentroCta')
    expect(tag).toContain(`v-if="state === 'asisto' || state === 'vas'"`)
    expect(CARD.template.match(/<EncuentroCta\b/g) ?? []).toHaveLength(1)
    expect(CARD.script).toMatch(/import EncuentroCta from 'src\/components\/EncuentroCta\.vue'/)
    // La pastilla vieja de "Vas" ya no existe.
    expect(CARD.template).not.toContain('ENCUENTROS_COPY.going')
    expect(CARD.template).not.toContain(`state === 'vas'" class="enc-card__pill`)
  })

  it('la palabra sale de attendLabel(…, "card") y el número de la ficha de asistoAuraBackdrop', () => {
    expect(CARD.script).toContain(`attendLabel(props.encuentro, 'card')`)
    expect(CARD.script).toContain('asistoAuraBackdrop(props.encuentro)')
    expect(CARD.script).toMatch(
      /import \{[^}]*\basistoAuraBackdrop\b[^}]*\} from 'src\/utils\/encuentro-view'/,
    )
    const tag = openingTag(CARD.template, '<EncuentroCta')
    expect(tag).toContain(':label="attendWord"')
    expect(tag).toContain(':aura="auraBackdrop"')
    expect(tag).toContain(':earned="encuentro.viewer.auraEarned"')
    expect(tag).toContain(`:going="state === 'vas'"`)
    expect(tag).toContain(':busy="busy"')
    expect(tag).toMatch(/\binvite\b/)
    expect(tag).toContain(':encuentro-id="encuentro.id"')
  })

  it('el nombre accesible dice la palabra y el Aura (attendWithAura con la palabra) y, anotado, goingWithAura', () => {
    expect(CARD.script).toContain('attendWithAura(attendWord.value, auraBackdrop.value)')
    expect(CARD.script).toContain('goingWithAura(props.encuentro.viewer.auraEarned)')
    expect(openingTag(CARD.template, '<EncuentroCta')).toContain(':ariaLabel="ctaAriaLabel"')
  })

  it('no hay :loading en ese botón: solo "Lista de espera" lo conserva', () => {
    const cta = openingTag(CARD.template, '<EncuentroCta')
    expect(cta).not.toContain('loading')
    const buttons = CARD.template.match(/<q-btn\b[^>]*>/g) ?? []
    expect(buttons).toHaveLength(2)
    const loading = buttons.filter((tag) => tag.includes(':loading="busy"'))
    expect(loading).toHaveLength(1)
    expect(loading[0]).toContain('ENCUENTROS_COPY.waitlistCard')
  })

  it('"Lista de espera", "Reservar", "Reservado" y "En espera" quedan como estaban', () => {
    expect(CARD.template).toContain(`v-else-if="state === 'lleno'"`)
    expect(CARD.template).toContain(`v-else-if="state === 'reservar'"`)
    expect(CARD.template).toContain(`v-else-if="state === 'reservado'"`)
    expect(CARD.template).toContain(`v-else-if="state === 'espera'"`)
    expect(CARD.template).toContain('@click.stop="emit(\'attend\', true)"')
  })

  it('el botón va después del contador', () => {
    expect(inOrder(CARD.template, ['class="enc-card__counter"', '<EncuentroCta'])).toBe(true)
  })

  it('no mide el layout desde JavaScript', () => {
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

  it('las caras siguen saliendo de cardFaceCount', () => {
    expect(CARD.script).toContain('cardFaceCount(')
  })
})

describe('EncuentroCard: el pie con el botón nuevo (lectura del .vue)', () => {
  const foot = CARD.style.slice(CARD.style.indexOf('&__foot {'), CARD.style.indexOf('&__faces'))

  it('el pie baja el botón a un renglón propio en teléfonos chicos: wrap y alto de siempre', () => {
    expect(foot).toContain('flex-wrap: wrap')
    expect(foot).toContain('min-height: 64px')
    expect(foot).toContain('padding: 8px 12px 12px 16px')
    expect(foot).toContain('gap: 8px 12px')
  })

  it('el contador no baja de 4,6 em y el botón se pega a la derecha', () => {
    const at = CARD.style.indexOf('&__counter {')
    const counter = CARD.style.slice(at, CARD.style.indexOf('}', at))
    expect(counter).toContain('min-width: 4.6em')
    const attendAt = CARD.style.indexOf('&__attend {')
    expect(attendAt, 'no se encontró &__attend').toBeGreaterThanOrEqual(0)
    expect(CARD.style.slice(attendAt, CARD.style.indexOf('}', attendAt))).toContain(
      'margin-left: auto',
    )
  })

  it('el pie no tiene fondo dorado ni degradé', () => {
    expect(foot).not.toMatch(/gradient|gold|aura/i)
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
    const block = templateBlock(headTemplate(), `v-if="isNew && context === 'agora'"`)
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

  it('el encabezado termina en un chevron decorativo a la derecha de "En N días", en los dos contextos', () => {
    const head = headTemplate()
    const chev = openingTag(head, 'class="enc-card__chev"')
    expect(chev).toContain('name="chevron_right"')
    expect(chev).toContain('size="18px"')
    expect(chev).toContain('aria-hidden="true"')
    // Fuera de la condición del contexto (sale en Mi Templo y en Ágora) y después de la distancia.
    expect(head.indexOf('class="enc-card__chev"')).toBeGreaterThan(head.indexOf('{{ distance }}'))
    expect(head.replace(templateBlock(head, `v-if="context === 'mi-templo'"`), '')).toContain(
      'enc-card__chev',
    )
    const at = CARD.style.indexOf('&__chev {')
    expect(at).toBeGreaterThanOrEqual(0)
    expect(CARD.style.slice(at, CARD.style.indexOf('}', at))).toContain('color: $pd-terra-ink')
  })

  it('sketch 048: en el aspecto de Mi Templo la marca "Nuevo" va al lado del título, no en la cabecera', () => {
    const at = CARD.template.indexOf('class="enc-card__headline"')
    expect(at).toBeGreaterThanOrEqual(0)
    const headline = CARD.template.slice(at, CARD.template.indexOf('class="enc-card__date"'))
    expect(headline).toContain('<h3 class="enc-card__title">{{ encuentro.title }}</h3>')
    const tag = openingTag(headline, 'class="enc-card__tag"')
    expect(tag).toContain(`v-if="isNew && context === 'mi-templo'"`)
    expect(headline).toContain('<NoveltyDot />')
    expect(headline).toContain('{{ AGORA_COPY.newLabel }}')
    // Con la marca en un solo lugar a la vez: la cabecera la dibuja solo en Ágora.
    expect(headTemplate()).toContain(`isNew && context === 'agora'`)
    expect(CARD.template.match(/<NoveltyDot\b/g) ?? []).toHaveLength(2)
  })

  it('la primera línea no lleva Aura (Ajuste 1 del orquestador: el Aura va de fondo en Asisto)', () => {
    const head = headTemplate()
    expect(head).not.toMatch(/\+\s*\{\{/)
    expect(head).not.toContain('auraBackdrop')
    expect(head).not.toMatch(/aura/i)
    expect(CARD.style).not.toContain('aura-tag')
  })

  it('la ficha del botón sigue usando asistoAuraBackdrop (Ágora la hereda sin tocarla)', () => {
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

  it('el estilo no usa azul ni dorado nuevo (el dorado es solo de la ficha de Aura)', () => {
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
