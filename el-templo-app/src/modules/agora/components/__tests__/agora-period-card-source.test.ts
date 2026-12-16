import { describe, expect, it } from 'vitest'
import { AGORA_COPY } from 'src/constants/agora-copy'
import { expectNoMeasuring, openingTag, read, split, styleBlock } from './sfc-source'

// Fase 227 (plan 16; D-09, D-10; UI-SPEC B): la tarjeta «Tu resumen» de Ágora es presentacional. No hay
// @vue/test-utils: se lee el .vue como texto. Lo que dice cada pestaña se prueba en `agora-period-card.test.ts`.

const CARD = split(read(import.meta.url, '../AgoraPeriodCard.vue'))

describe('AgoraPeriodCard: contrato', () => {
  it('props y eventos: tabs, selected, view y relief; emite select y share', () => {
    expect(CARD.script).toContain('tabs: PeriodKind[]')
    expect(CARD.script).toContain('selected: PeriodKind')
    expect(CARD.script).toContain('view: PeriodCardView')
    expect(CARD.script).toContain('relief: PieceRelief')
    expect(CARD.script).toContain('select: [kind: PeriodKind]')
    expect(CARD.script).toContain('share: []')
  })

  it('es presentacional: sin stores, router, red ni logger', () => {
    for (const forbidden of [
      'useRouter',
      'useRoute',
      'Store(',
      'stores/',
      'axios',
      'fetch(',
      'createLogger',
    ]) {
      expect(CARD.script, forbidden).not.toContain(forbidden)
    }
  })

  it('interpola número, unidad, período y ejercicios; los ejercicios solo si hay', () => {
    for (const text of ['{{ view.value }}', '{{ view.unit }}', '{{ view.range }}']) {
      expect(CARD.template, text).toContain(text)
    }
    expect(CARD.template).toContain('v-if="view.exercises !== \'\'"')
    expect(CARD.template).toContain('{{ view.label }}')
    // Cada ejercicio va entero en su elemento (sin corte adentro); el corte cae en el separador.
    expect(CARD.template).toContain('v-for="(item, i) in exerciseItems"')
    expect(CARD.template).toContain('<span class="apc__ex">{{ item }}</span>')
    expect(CARD.script).toContain('splitExerciseLine(props.view.exercises)')
    expect(styleBlock(CARD.style, '.apc__ex')).toContain('white-space: nowrap')
  })
})

describe('AgoraPeriodCard: el control SEMANA | MES', () => {
  it('solo con dos pestañas: radiogroup con su nombre accesible y dos radios con aria-checked', () => {
    const group = openingTag(CARD.template, 'role="radiogroup"')
    expect(group).toContain('v-if="tabs.length === 2"')
    expect(group).toContain(':aria-label="AGORA_COPY.periodTabsAria"')
    expect(AGORA_COPY.periodTabsAria).toBe('Elegí semana o mes')
    const radio = openingTag(CARD.template, 'role="radio"')
    expect(radio).toContain(':aria-checked="kind === selected"')
    expect(radio).toContain(':tabindex="kind === selected ? 0 : -1"')
    expect(radio).toContain('@click="emit(\'select\', kind)"')
    expect(CARD.script).toContain("week: 'SEMANA'")
    expect(CARD.script).toContain("month: 'MES'")
  })

  it('las flechas del teclado cambian de opción y llevan el foco', () => {
    expect(CARD.script).toContain("'ArrowLeft'")
    expect(CARD.script).toContain("'ArrowRight'")
    expect(CARD.script).toContain('event.preventDefault()')
    expect(CARD.script).toContain('.focus()')
  })

  it('32 px visibles, 44 tocables, elegida en terracota con texto blanco', () => {
    const tab = styleBlock(CARD.style, '.apc__tab')
    expect(tab).toContain('min-height: 32px')
    expect(tab).toContain('padding: 0 12px')
    expect(CARD.style).toContain('height: 44px')
    expect(CARD.style).toMatch(/&--on \{[^}]*background: \$pd-terra-ink;[^}]*color: #fff;/)
    expect(styleBlock(CARD.style, '.apc__tabs')).toContain('background: rgba(251, 248, 243, 0.88)')
    expect(styleBlock(CARD.style, '.apc__tabs')).toContain('border-radius: 11px')
  })
})

describe('AgoraPeriodCard: el relieve, el botón y el estado compartido', () => {
  it('franja de 64 px decorativa con el encuadre de PIECE_RELIEFS y el tratamiento exacto', () => {
    expect(openingTag(CARD.template, 'class="apc__relief"')).toContain('aria-hidden="true"')
    expect(CARD.script).toContain('PIECE_RELIEFS[props.relief]')
    expect(CARD.script).toContain('backgroundSize')
    expect(CARD.script).toContain('backgroundPosition')
    expect(styleBlock(CARD.style, '.apc__strip')).toContain('height: 46px')
    expect(CARD.style).toContain(
      'filter: grayscale(0.6) sepia(0.28) brightness(1.06) contrast(0.96)',
    )
    expect(CARD.style).toContain('mask-image: linear-gradient(')
  })

  it('un velo del color de la tarjeta entre el relieve y los textos, para que se lean (2026-12-16)', () => {
    const relief = CARD.template.indexOf('class="apc__relief"')
    const veil = CARD.template.indexOf('class="apc__veil"')
    const label = CARD.template.indexOf('class="apc__label"')
    expect(relief).toBeGreaterThan(-1)
    expect(veil).toBeGreaterThan(relief)
    expect(label).toBeGreaterThan(veil)
    expect(openingTag(CARD.template, 'class="apc__veil"')).toContain('aria-hidden="true"')
    const block = styleBlock(CARD.style, '.apc__veil')
    expect(block).toContain('position: absolute')
    expect(block).toContain('bottom: 56px')
    expect(block).toContain('rgba($pd-light-surface, 0.92) 0%')
    expect(block).toContain('pointer-events: none')
  })

  it('el rótulo va a 16 px del borde, 12/800 en terracota', () => {
    const label = styleBlock(CARD.style, '.apc__label')
    expect(label).toContain('left: 16px')
    expect(label).toContain('font-size: 12px')
    expect(label).toContain('font-weight: 800')
    expect(label).toContain('color: $pd-terra-ink')
  })

  it('el rótulo va en la misma fila que el control de semana y mes (2026-12-14)', () => {
    const label = styleBlock(CARD.style, '.apc__label')
    const tabs = styleBlock(CARD.style, '.apc__tabs')
    expect(label).toContain('top: 8px')
    expect(tabs).toContain('top: 8px')
    expect(label).toContain('line-height: 38px')
    expect(label).not.toContain('bottom:')
  })

  it('«Compartir» con ícono ios_share y pd-cta de 44 px; avisa con `share`', () => {
    expect(CARD.template).toContain('name="ios_share"')
    expect(CARD.template).toContain('size="20px"')
    expect(CARD.template).toContain('{{ AGORA_COPY.periodShare }}')
    expect(AGORA_COPY.periodShare).toBe('Compartir')
    expect(openingTag(CARD.template, 'data-testid="agora-period-share"')).toContain(
      '@click="emit(\'share\')"',
    )
    expect(CARD.style).toContain('@include pd-cta(44px);')
  })

  it('la ficha de Aura solo si hay aura y no se compartió, sin llegar a «sumado»', () => {
    const tag = openingTag(CARD.template, '<AuraPickup')
    expect(tag).toContain('v-if="view.aura !== null && !view.shared"')
    expect(tag).toContain(':amount="view.aura"')
    expect(tag).toContain(':got="false"')
  })

  it('compartida: botón secundario claro y la nota debajo solo si hay', () => {
    expect(CARD.template).toContain("'apc__cta--shared': view.shared")
    expect(CARD.style).toContain('@include pd-cta-secondary-light;')
    expect(CARD.template).toContain('v-if="view.shared && view.sharedNote"')
    expect(CARD.template).toContain('{{ view.sharedNote }}')
  })
})

describe('AgoraPeriodCard: seguridad y paleta', () => {
  it('sin v-html, sin medir el layout, sin console, sin «clase» ni la palabra prohibida', () => {
    expect(CARD.template).not.toContain('v-html')
    expect(CARD.script).not.toContain('v-html')
    expectNoMeasuring(CARD)
    expect(CARD.script).not.toContain('console.')
    expect(CARD.script).not.toContain('clientWidth')
    const word = ['ran', 'king'].join('')
    for (const part of [CARD.template, CARD.script]) {
      expect(part.toLowerCase()).not.toContain(word)
      expect(part.toLowerCase()).not.toMatch(/\bclase/)
    }
  })

  it('marco claro y paleta cálida: sin azul y sin dorado fuera del Aura', () => {
    expect(CARD.style).toContain('@include pd-frame-light;')
    expect(CARD.style).toContain('background: $pd-light-surface')
    expect(CARD.style.toLowerCase()).not.toMatch(/blue|navy|#00[0-9a-f]{2}ff/)
    expect(CARD.style).not.toContain('gold')
  })
})
