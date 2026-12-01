import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { ORACULO_DOT_LABELS, PLAN_CARD_COPY } from 'src/constants/oraculo-copy'

// Fase 220 (DP-7, DP-16, D-13): la tarjeta de planes solo dibuja. No hay @vue/test-utils (y no se
// instala), así que se lee el .vue como texto (mismo método que community-consent-dialog-source).
// Este test NO fija la variante: ni los colores de la B, ni las medidas del reloj, ni el 66 %. Solo
// el alto mínimo, que el UI-SPEC pide que viva en el componente.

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
    template: stripHtmlComments(source.slice(0, scriptStart)),
    script: stripCodeComments(source.slice(scriptStart, styleStart)),
    style: stripCodeComments(source.slice(styleStart)),
  }
}

const CARD = split(read('../OraculoPlanCard.vue'))
const CARD_RAW = read('../OraculoPlanCard.vue')
const DOT = split(read('../../../../components/NoveltyDot.vue'))

describe('OraculoPlanCard: un solo botón que solo dibuja (lectura del .vue)', () => {
  it('la plantilla tiene exactamente UNA etiqueta <button>, con type="button" y sin aria-label', () => {
    const tags = CARD.template.match(/<button\b[^>]*>/g) ?? []
    expect(tags).toHaveLength(1)
    expect(tags[0]).toContain('type="button"')
    expect(tags[0]).not.toContain('aria-label')
  })

  it('no hay otros controles adentro: ni enlaces, ni router-link, ni q-btn, ni formularios', () => {
    expect(CARD.template).not.toMatch(/<a[\s>]/)
    expect(CARD.template).not.toContain('router-link')
    expect(CARD.template).not.toContain('q-btn')
    expect(CARD.template).not.toContain('<form')
    expect(CARD.template).not.toContain('v-html')
  })

  it('el script no pide datos, no navega y no marca "visto" (D-13, DP-16)', () => {
    for (const forbidden of [
      'useRouter',
      'useUserStore',
      'usePlanSummaryStore',
      'fetchPlanSummary',
      'markPlanSummarySeen',
      'boot/axios',
    ]) {
      expect(CARD.script, forbidden).not.toContain(forbidden)
    }
    expect(CARD.script).toContain('defineEmits')
    expect(CARD.script).toContain('PlanCardModel')
  })

  it('la plantilla no escribe ningún texto de la tarjeta: salen del modelo o de las constantes', () => {
    const texts = [
      PLAN_CARD_COPY.ctaView,
      PLAN_CARD_COPY.ctaRenew,
      PLAN_CARD_COPY.label,
      PLAN_CARD_COPY.newPlan,
    ]
    for (const text of texts) {
      expect(CARD.template, text).not.toContain(text)
    }
  })

  it('el reloj es decorativo (aria-hidden) y el arco está condicionado', () => {
    expect(CARD.template).toMatch(/<span[^>]*class="oraculo-plan__dial"[^>]*aria-hidden="true"/)
    const arcTag = (CARD.template.match(/<circle[^>]*oraculo-plan__arc[^>]*>/) ?? [])[0]
    expect(arcTag).toBeDefined()
    expect(arcTag).toContain('v-if=')
  })

  it('el punto de novedad se muestra solo con model.dot', () => {
    expect(CARD.template).toMatch(/<NoveltyDot[^>]*v-if="model\.dot"/)
  })

  it('los estilos conservan el alto mínimo y no tienen movimiento, botón con destello, dorado ni azul', () => {
    expect(CARD.style).toContain('min-height: 176px')
    for (const forbidden of [
      'animation',
      'transition',
      '@keyframes',
      'pd-cta',
      '#a9653f',
      'gold',
      'dorado',
      'blue',
    ]) {
      expect(CARD.style, forbidden).not.toContain(forbidden)
    }
  })

  it('el nombre de ningún ícono de la barra aparece en la tarjeta (viven solo en nav-tabs)', () => {
    // El nombre se arma por partes para que ESTE archivo no lo repita como valor esperado.
    const barIcon = ['auto', 'stories'].join('_')
    expect(CARD_RAW).not.toContain(barIcon)
  })
})

describe('NoveltyDot: punto decorativo con palabra para el lector de pantalla (lectura del .vue)', () => {
  it('el punto tiene aria-hidden', () => {
    expect(DOT.template).toMatch(/<span[^>]*class="novelty-dot"[^>]*aria-hidden="true"/)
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
