import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { ORACULO_DOT_LABELS, PLAN_CARD_COPY } from 'src/constants/oraculo-copy'

// Fase 220 (plan 08, D-21, D-13): la tarjeta de planes de Oráculo envuelve a "Tu plan" en terracota y solo
// dibuja. No hay @vue/test-utils (y no se instala), así que se lee el .vue como texto (mismo método que
// community-consent-dialog-source). La plantilla se compara con los espacios colapsados.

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

const CARD = split(read('../OraculoPlanCard.vue'))
const CARD_RAW = read('../OraculoPlanCard.vue')
const DOT = split(read('../../../../components/NoveltyDot.vue'))

/** Etiqueta de apertura (hasta su `>`) que contiene `marker`. */
function openingTag(text: string, marker: string): string {
  const at = text.indexOf(marker)
  expect(at, `no se encontró ${marker}`).toBeGreaterThanOrEqual(0)
  return text.slice(text.lastIndexOf('<', at), text.indexOf('>', at) + 1)
}

/** Texto de la plantilla desde `marker` hasta el cierre `</button>` que sigue. */
function buttonAfter(marker: string): string {
  const at = CARD.template.indexOf(marker)
  expect(at, `no se encontró ${marker}`).toBeGreaterThanOrEqual(0)
  const start = CARD.template.indexOf('<button', at)
  expect(start).toBeGreaterThanOrEqual(0)
  return CARD.template.slice(start, CARD.template.indexOf('</button>', start) + '</button>'.length)
}

describe('OraculoPlanCard: envuelve a Tu plan en terracota (lectura del .vue)', () => {
  it('con el plan listo usa TuPlanCard en terracota y sin el botón de WhatsApp', () => {
    const tag = openingTag(CARD.template, '<TuPlanCard')
    expect(tag).toContain(':model="model.timeline"')
    expect(tag).toContain('tone="terracota"')
    expect(tag).toContain(':show-cta="false"')
    expect(CARD.script).toMatch(/import TuPlanCard from '[^']*TuPlanCard\.vue'/)
  })

  it('cargando usa el esqueleto de Tu plan en terracota', () => {
    const tag = openingTag(CARD.template, '<TuPlanCardSkeleton')
    expect(tag).toContain('tone="terracota"')
    expect(CARD.script).toMatch(/import TuPlanCardSkeleton from '[^']*TuPlanCardSkeleton\.vue'/)
  })

  it('cada estado del modelo tiene su rama: lista, cargando y error', () => {
    expect(CARD.template).toContain(`model.state === 'ready'`)
    expect(CARD.template).toContain(`model.state === 'loading'`)
    // El error es el que queda sin condición propia (v-else): la última rama.
    expect(CARD.template).toMatch(/<section v-else[^>]*oraculo-plan__error/)
  })

  it('la raíz es la que emite open al tocar cualquier parte de la tarjeta (D-10)', () => {
    const root = CARD.template.match(/^\s*<template>\s*(<div\b[^>]*>)/)?.[1] ?? ''
    expect(root).toContain('class="oraculo-plan"')
    expect(root).toContain(`@click="emit('open')"`)
  })
})

describe('OraculoPlanCard: el botón "Ver planes" (lectura del .vue)', () => {
  it('hay un botón por rama (lista y error), y solo esos dos', () => {
    const tags = CARD.template.match(/<button\b[^>]*>/g) ?? []
    expect(tags).toHaveLength(2)
    for (const tag of tags) {
      expect(tag).toContain('type="button"')
      expect(tag).toContain('class="oraculo-plan__btn"')
      expect(tag).not.toContain('aria-label')
    }
  })

  it('el botón de la tarjeta lista va en el hueco actions de Tu plan', () => {
    const at = CARD.template.indexOf('<template #actions>')
    expect(at).toBeGreaterThanOrEqual(0)
    expect(CARD.template.indexOf('<button', at)).toBeGreaterThan(at)
    expect(CARD.template.indexOf('<button', at)).toBeLessThan(
      CARD.template.indexOf('</TuPlanCard>'),
    )
  })

  it('cada botón emite open con @click.stop (un toque en el botón no emite dos veces)', () => {
    for (const button of [buttonAfter('<template #actions>'), buttonAfter('oraculo-plan__error')]) {
      expect(button).toContain(`@click.stop="emit('open')"`)
    }
  })

  it('el texto del botón sale de PLAN_CARD_COPY.ctaView y no está escrito a mano', () => {
    for (const button of [buttonAfter('<template #actions>'), buttonAfter('oraculo-plan__error')]) {
      expect(button).toContain('PLAN_CARD_COPY.ctaView')
    }
    expect(CARD.template).not.toContain(PLAN_CARD_COPY.ctaView)
  })

  it('no hay otros controles adentro: ni enlaces, ni router-link, ni q-btn, ni formularios', () => {
    expect(CARD.template).not.toMatch(/<a[\s>]/)
    expect(CARD.template).not.toContain('router-link')
    expect(CARD.template).not.toContain('q-btn')
    expect(CARD.template).not.toContain('<form')
    expect(CARD.template).not.toContain('v-html')
  })
})

describe('OraculoPlanCard: el punto de novedad (lectura del .vue)', () => {
  it('el punto va en el hueco kicker-extra de Tu plan y solo con model.hasNotice', () => {
    const at = CARD.template.indexOf('<template #kicker-extra>')
    expect(at).toBeGreaterThanOrEqual(0)
    const dot = openingTag(CARD.template.slice(at), '<NoveltyDot')
    expect(dot).toContain('v-if="model.hasNotice"')
  })

  it('el error lleva el mismo punto junto a su rótulo, con la misma condición', () => {
    const at = CARD.template.indexOf('oraculo-plan__error')
    const dot = openingTag(CARD.template.slice(at), '<NoveltyDot')
    expect(dot).toContain('v-if="model.hasNotice"')
  })

  it('hay exactamente dos puntos, uno por rama con rótulo (lista y error)', () => {
    expect(CARD.template.match(/<NoveltyDot\b/g) ?? []).toHaveLength(2)
  })
})

describe('OraculoPlanCard: solo dibuja (lectura del .vue)', () => {
  it('el script no pide datos, no navega, no arma el modelo y no marca "visto" (D-13)', () => {
    for (const forbidden of [
      'useRouter',
      'Store',
      'axios',
      'fetchPlanSummary',
      'markPlanSummarySeen',
      'buildPlanTimeline',
      'buildPlanCard',
      'boot/axios',
    ]) {
      expect(CARD.script, forbidden).not.toContain(forbidden)
      expect(CARD.template, forbidden).not.toContain(forbidden)
    }
    expect(CARD.script).toContain('defineEmits')
    expect(CARD.script).toContain('OraculoPlanCardModel')
  })

  it('la plantilla no escribe ningún texto de la tarjeta: salen del modelo o de las constantes', () => {
    for (const text of [
      PLAN_CARD_COPY.ctaView,
      PLAN_CARD_COPY.label,
      PLAN_CARD_COPY.errorTitle,
      PLAN_CARD_COPY.errorHint,
    ]) {
      expect(CARD.template, text).not.toContain(text)
    }
    expect(CARD.template).toContain('PLAN_CARD_COPY.label')
    expect(CARD.template).toContain('PLAN_CARD_COPY.errorTitle')
    expect(CARD.template).toContain('PLAN_CARD_COPY.errorHint')
  })

  it('el CSS del botón sigue el contrato: cremoso, 46 de alto, radio 10, sin movimiento', () => {
    for (const piece of [
      'min-height: 46px',
      'border-radius: 10px',
      'margin: 4px 18px 12px',
      'rgba(60, 28, 12, 0.3)',
      'focus-visible',
    ]) {
      expect(CARD.style, piece).toContain(piece)
    }
  })

  it('el botón mide como los de las otras dos tarjetas: ancho según el texto, no todo el ancho', () => {
    const rule = /\.oraculo-plan__btn \{([\s\S]*?)\n {2}&:focus-visible/.exec(CARD.style)?.[1] ?? ''
    for (const piece of [
      'display: inline-flex',
      'align-self: flex-start',
      'width: auto',
      'padding: 0 20px',
    ]) {
      expect(rule, piece).toContain(piece)
    }
    expect(rule).not.toContain('stretch')
    expect(rule).not.toContain('width: 100%')
  })

  it('los estilos no tienen movimiento, botón con destello, dorado ni azul', () => {
    for (const forbidden of [
      'animation',
      'transition',
      '@keyframes',
      'pd-cta',
      'gold',
      'dorado',
      'blue',
    ]) {
      expect(CARD.style, forbidden).not.toContain(forbidden)
    }
  })

  it('el error reusa el marco y la superficie terracota de los mixins, sin copiar el CSS de Tu plan', () => {
    for (const piece of [
      '@include pd-frame',
      '@include pd-frame-terracota',
      '@include pd-card-terracota',
      '@include pd-line-terracota',
    ]) {
      expect(CARD.style, piece).toContain(piece)
    }
    expect(CARD.style).not.toContain('.tp-')
    expect(CARD.style).not.toContain('linear-gradient(115deg')
  })

  it('el nombre de ningún ícono de la barra aparece en la tarjeta (viven solo en nav-tabs)', () => {
    // El nombre se arma por partes para que ESTE archivo no lo repita como valor esperado.
    const barIcon = ['auto', 'stories'].join('_')
    expect(CARD_RAW).not.toContain(barIcon)
  })
})

describe('NoveltyDot: punto decorativo con palabra para el lector de pantalla (lectura del .vue)', () => {
  it('el punto tiene aria-hidden', () => {
    expect(DOT.template).toMatch(/<span class="novelty-dot" aria-hidden="true"/)
  })

  it('el texto sale de ORACULO_DOT_LABELS.card y no está escrito a mano', () => {
    expect(DOT.template).toContain('ORACULO_DOT_LABELS.card')
    expect(DOT.template).not.toContain(ORACULO_DOT_LABELS.card)
  })

  it('el aspecto sale del mixin compartido y no tiene movimiento', () => {
    expect(DOT.style).toContain('pd-novelty-dot')
    expect(DOT.style).not.toContain('animation')
    expect(DOT.style).not.toContain('transition')
  })
})
