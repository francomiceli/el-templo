import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { ENCUENTRO_CARD_SKELETON_PX } from 'src/utils/encuentro-view'

// Fase 220.1 (plan 04, D-09 a D-11, UI-SPEC §1, DP-11): el pie de la tarjeta del encuentro muestra de fondo
// el Aura real que suma "Voy". No hay @vue/test-utils (y no se instala), así que se lee el .vue como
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

  it('la palabra es siempre ENCUENTROS_COPY.attend ("Voy") y el número de la ficha sale de asistoAuraBackdrop', () => {
    expect(CARD.script).not.toContain('attendLabel')
    expect(CARD.script).not.toContain('attendToo')
    expect(CARD.script).toContain('asistoAuraBackdrop(props.encuentro)')
    expect(CARD.script).toMatch(
      /import \{[^}]*\basistoAuraBackdrop\b[^}]*\} from 'src\/utils\/encuentro-view'/,
    )
    const tag = openingTag(CARD.template, '<EncuentroCta')
    expect(tag).toContain(':label="ENCUENTROS_COPY.attend"')
    expect(tag).toContain(':aura="auraBackdrop"')
    expect(tag).toContain(':earned="encuentro.viewer.auraEarned"')
    expect(tag).toContain(`:going="state === 'vas'"`)
    expect(tag).toContain(':busy="busy"')
    expect(tag).toMatch(/\binvite\b/)
    expect(tag).toContain(':encuentro-id="encuentro.id"')
  })

  it('el nombre accesible dice la palabra y el Aura (attendWithAura con "Voy") y, anotado, goingWithAura', () => {
    expect(CARD.script).toContain('attendWithAura(ENCUENTROS_COPY.attend, auraBackdrop.value)')
    expect(CARD.script).toContain('goingWithAura(props.encuentro.viewer.auraEarned)')
    expect(openingTag(CARD.template, '<EncuentroCta')).toContain(':ariaLabel="ctaAriaLabel"')
  })

  it('no hay :loading en ese botón: solo "Lista de espera" lo conserva', () => {
    const cta = openingTag(CARD.template, '<EncuentroCta')
    expect(cta).not.toContain('loading')
    const buttons = CARD.template.match(/<q-btn\b[^>]*>/g) ?? []
    // "Lista de espera", "Reservar" y el botón del enlace externo.
    expect(buttons).toHaveLength(3)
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

  it('el pie conserva el wrap como red (con "Voy" el botón entra en un renglón a 360): alto de siempre', () => {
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

  it('las cuatro props de siempre siguen como estaban (Mi Templo no pasa las nuevas); kicker acepta null', () => {
    for (const prop of [
      'encuentro: MemberEncuentro',
      'kicker: string | null',
      'now: Date',
      'busy: boolean',
    ]) {
      expect(CARD.script, prop).toContain(prop)
    }
  })

  it('la cabecera ya no dice "En N días" (UAT 2026-12-02); "N fechas" sale solo en Mi Templo', () => {
    const block = templateBlock(headTemplate(), `v-if="context === 'mi-templo'"`)
    expect(block).toContain('datesCountLabel(encuentro.groupSize)')
    expect(CARD.template).not.toContain('{{ distance }}')
    expect(CARD.script).not.toContain('relativeFutureLabel')
    const outside = headTemplate().replace(block, '')
    expect(outside).not.toContain('datesCountLabel(')
  })

  it('el rótulo sigue saliendo de kicker (en Ágora la página le pasa la distancia)', () => {
    expect(headTemplate()).toContain('{{ kicker }}')
  })

  it('la novedad es solo el punto: NoveltyDot con isNew, sin la palabra "Nuevo" (sketch 050)', () => {
    expect(CARD.template).not.toContain('AGORA_COPY.newLabel')
    expect(CARD.template).not.toContain('enc-card__new')
    expect(CARD.style).not.toContain('&__new')
    expect(CARD.script).not.toMatch(/from 'src\/constants\/agora-copy'/)
    expect(CARD.template).toContain(`<NoveltyDot v-if="isNew && context === 'agora'" />`)
    expect(headTemplate().match(/<NoveltyDot\b/g) ?? []).toHaveLength(1)
    expect(CARD.script).toMatch(/import NoveltyDot from 'src\/components\/NoveltyDot\.vue'/)
  })

  it('Mi Templo sigue pasando su rótulo (la fila del rótulo se queda)', () => {
    const miTemplo = split(read('../../pages/MiTemplo.vue'))
    expect(openingTag(miTemplo.template, '<EncuentroCard')).toContain(
      ':kicker="ENCUENTROS_COPY.kicker"',
    )
  })

  it('sin rótulo (kicker null) no hay fila de encabezado, y el cuerpo recupera el aire de arriba', () => {
    const head = openingTag(CARD.template, 'class="enc-card__head"')
    expect(head).toContain('v-if="kicker !== null"')
    expect(openingTag(CARD.template, '<article')).toContain("'enc-card--bare': kicker === null")
    const at = CARD.style.indexOf('&--bare &__body {')
    expect(at, 'no se encontró &--bare &__body').toBeGreaterThanOrEqual(0)
    const bare = CARD.style.slice(at, CARD.style.indexOf('}', at)).replace(/\s+/g, ' ')
    expect(bare).toContain('padding-top: 12px')
    // Solo cambia el `padding-top` del cuerpo.
    expect(bare.match(/:/g) ?? []).toHaveLength(1)
  })

  it('2026-12-03: el encabezado ya no lleva flecha (ni en la plantilla ni en los estilos)', () => {
    expect(CARD.template).not.toContain('chevron_right')
    expect(CARD.template).not.toContain('enc-card__chev')
    expect(CARD.style).not.toContain('&__chev')
  })

  it('sketch 048 y 050: en el aspecto de Mi Templo el punto de novedad va al lado del título, no en la cabecera', () => {
    const at = CARD.template.indexOf('class="enc-card__headline"')
    expect(at).toBeGreaterThanOrEqual(0)
    const headline = CARD.template.slice(at, CARD.template.indexOf('class="enc-card__date"'))
    expect(headline).toContain('<h3 class="enc-card__title">{{ encuentro.title }}</h3>')
    const tag = openingTag(headline, 'class="enc-card__tag"')
    expect(tag).toContain(`v-if="isNew && context === 'mi-templo'"`)
    expect(headline).toContain('<NoveltyDot />')
    expect(headline).not.toContain('newLabel')
    // Con la marca en un solo lugar a la vez: la cabecera la dibuja solo en Ágora.
    expect(headTemplate()).toContain(`isNew && context === 'agora'`)
    expect(CARD.template.match(/<NoveltyDot\b/g) ?? []).toHaveLength(2)
  })

  it('la primera línea no lleva Aura (Ajuste 1 del orquestador: el Aura va en la ficha de "Voy")', () => {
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

// 2026-12-03 (pedido de Franco): la flecha del encabezado se reemplaza por un texto subrayado bajo los datos, y
// quien ya está anotado tiene en la tarjeta el botón del enlace externo que cargó el admin.

/** Bloque de estilos que empieza en `selector` (hasta su primera llave de cierre). */
function styleBlock(selector: string): string {
  const at = CARD.style.indexOf(selector)
  expect(at, `no se encontró ${selector}`).toBeGreaterThanOrEqual(0)
  return CARD.style.slice(at, CARD.style.indexOf('}', at))
}

describe('EncuentroCard: "Ver toda la información" (lectura del .vue)', () => {
  it('va dentro de los datos, después de la fecha y el lugar, con el texto de ENCUENTROS_COPY', () => {
    const from = CARD.template.indexOf('class="enc-card__info"')
    const to = CARD.template.indexOf('class="enc-card__foot"')
    expect(from).toBeGreaterThanOrEqual(0)
    const info = CARD.template.slice(from, to)
    expect(
      inOrder(info, [
        'class="enc-card__date"',
        'class="enc-card__place"',
        '<p class="enc-card__more">{{ ENCUENTROS_COPY.seeAllInfo }}</p>',
      ]),
    ).toBe(true)
    expect(CARD.template.match(/enc-card__more/g) ?? []).toHaveLength(1)
  })

  it('sale siempre (sin condición) y no es un botón: el toque sube a la tarjeta, que emite `open`', () => {
    const tag = openingTag(CARD.template, 'class="enc-card__more"')
    expect(tag).toBe('<p class="enc-card__more">')
    expect(openingTag(CARD.template, '<article')).toContain(`@click="emit('open')"`)
  })

  it('está subrayado, en terracota y con la letra de los datos', () => {
    const block = styleBlock('&__more {')
    expect(block).toContain('text-decoration: underline')
    expect(block).toContain('color: $pd-terra-ink')
    expect(block).toContain('font-size: 13px')
    expect(block).toContain('line-height: 18px')
    expect(block).not.toMatch(/blue|azul|gold|aura/i)
  })
})

describe('EncuentroCard: botón del enlace externo para quien ya está anotado (lectura del .vue)', () => {
  it('el botón sale solo con `goingLink`, que arma cardLinkButton con el estado del botón', () => {
    expect(openingTag(CARD.template, 'class="enc-card__link"')).toContain('v-if="goingLink"')
    expect(CARD.script).toContain('cardLinkButton(props.encuentro, state.value)')
    expect(CARD.script).toMatch(
      /import \{[^}]*\bcardLinkButton\b[^}]*\} from 'src\/utils\/encuentro-view'/,
    )
  })

  it('lleva el texto del enlace, abre en el navegador con openExternal y no abre la tarjeta', () => {
    const tag = openingTag(CARD.template, 'class="enc-card__link-btn"')
    expect(tag.startsWith('<q-btn')).toBe(true)
    expect(tag).toContain(':label="goingLink.label"')
    expect(tag).toContain('icon-right="open_in_new"')
    expect(tag).toContain('@click.stop="openExternal(goingLink.url)"')
    expect(tag).not.toContain('loading')
    expect(CARD.script).toMatch(/import \{ openExternal \} from 'src\/utils\/open-external'/)
    // La URL nunca se arma ni se abre a mano en la tarjeta.
    expect(CARD.script).not.toContain('window.open')
    expect(CARD.template).not.toContain('window.open')
  })

  it('va en un renglón propio después del pie (no aprieta las caras ni el contador)', () => {
    expect(inOrder(CARD.template, ['class="enc-card__foot"', 'class="enc-card__link"'])).toBe(true)
    // El pie se cierra antes de que empiece el renglón del enlace: el botón no vive adentro del pie.
    const from = CARD.template.indexOf('class="enc-card__foot"')
    const row = CARD.template.indexOf('<div v-if="goingLink" class="enc-card__link">')
    expect(row).toBeGreaterThan(from)
    const foot = CARD.template.slice(from, row)
    expect(foot.trimEnd().endsWith('</div>')).toBe(true)
    expect(foot).not.toContain('goingLink')
    expect(foot).not.toContain('open_in_new')
  })

  it('es un botón oscuro de 44 px a lo ancho (el look de la card de hoy), sin dorado', () => {
    const btn = styleBlock('&__link-btn {')
    expect(btn).toContain('@include pd-cta(44px)')
    expect(btn).toContain('@include pd-cta-dark')
    expect(btn).not.toContain('pd-cta-secondary-light')
    expect(btn).not.toContain('width')
    expect(styleBlock('&__link {')).toContain('padding: 0 16px 12px')
    expect(btn).not.toMatch(/blue|azul|gold|aura/i)
  })

  it('pd-cta-dark: superficie oscura, texto crema, borde degradé y la línea luminosa quieta (sin destello)', () => {
    const css = read('../../../../css/_premium-card.scss')
    const at = css.indexOf('@mixin pd-cta-dark {')
    expect(at, 'no se encontró pd-cta-dark').toBeGreaterThanOrEqual(0)
    const mixin = css.slice(at, css.indexOf('// Variante destructiva', at))
    expect(mixin).toContain('linear-gradient($pd-surface, $pd-surface) padding-box')
    expect(mixin).toContain('border-box')
    expect(mixin).toContain('border: 1.5px solid transparent')
    expect(mixin).toContain('color: $pd-cream')
    expect(mixin).toContain('animation: none')
    expect(mixin).not.toMatch(/blue|azul|gold|aura/i)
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

  it('el punto solo (sin palabra) baja 6 px para quedar a la altura del primer renglón del título', () => {
    const at = CARD.style.indexOf('&__tag {')
    expect(at, 'no se encontró &__tag').toBeGreaterThanOrEqual(0)
    const block = CARD.style.slice(at, CARD.style.indexOf('}', at))
    expect(block).toContain('margin: 6px 2px 0 0')
  })

  it('el estilo no usa azul ni dorado nuevo (el dorado es solo de la ficha de Aura)', () => {
    const at = CARD.style.indexOf('&__tag {')
    const block = CARD.style.slice(at, CARD.style.indexOf('}', at))
    expect(block).not.toMatch(/blue|azul|gold|aura/i)
  })
})

describe('EncuentroCard: alto del esqueleto compartido con Mi Templo', () => {
  it('la constante vive en encuentro-view y Mi Templo la importa en vez de tener la suya', () => {
    expect(ENCUENTRO_CARD_SKELETON_PX).toBe(200)
    const page = split(read('../../pages/MiTemplo.vue'))
    expect(page.script).toMatch(
      /import \{[^}]*\bENCUENTRO_CARD_SKELETON_PX\b[^}]*\} from 'src\/utils\/encuentro-view'/,
    )
    expect(page.script).not.toMatch(/const ENCUENTRO_SKELETON_PX\b/)
    expect(page.template).toContain(':height="ENCUENTRO_CARD_SKELETON_PX"')
  })
})
