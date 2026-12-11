import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 226 (plan 12, D-01, D-02, D-12, D-13, D-14): las monedas en la barra de Mi Templo en el lugar
// del sello de veterano y de la línea de antigüedad. No hay @vue/test-utils: se leen los .vue como
// texto, con la plantilla sin comentarios y el código sin comentarios.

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

const HEADER = split(read('../MiTemploHeader.vue'))
const MEDALS = split(read('../../modules/share/components/AchievementMedals.vue'))
const COIN = split(read('../../modules/share/components/AchievementCoin.vue'))
const HEADER_UTIL = stripCodeComments(read('../../utils/mi-templo-header.ts'))

describe('MiTemploHeader: monedas en lugar del sello y de la antigüedad (lectura del .vue)', () => {
  it('la barra usa AchievementMedals con los datos y la carga del store', () => {
    expect(HEADER.script).toContain(
      "import AchievementMedals from 'src/modules/share/components/AchievementMedals.vue'",
    )
    expect(HEADER.template).toContain(
      '<AchievementMedals :data="achievementsStore.data" :loading="achievementsStore.loading" />',
    )
  })

  it('las monedas van debajo del nombre y antes de la invitación de la foto', () => {
    const nameEnd = HEADER.template.indexOf('</h1>')
    const medals = HEADER.template.indexOf('<AchievementMedals :data="achievementsStore.data"')
    const cta = HEADER.template.indexOf('class="mth__cta"')
    expect(nameEnd).toBeGreaterThan(0)
    expect(medals).toBeGreaterThan(nameEnd)
    expect(cta).toBeGreaterThan(medals)
  })

  it('el nombre queda solo: sin sello ni antigüedad, en la plantilla, el script ni los estilos', () => {
    const everything = `${HEADER.template} ${HEADER.script} ${HEADER.style}`
    expect(everything).not.toContain('VeteranSeal')
    expect(everything).not.toContain('formatTenure')
    expect(everything).not.toContain('mth__seal')
    expect(everything).not.toContain('mth__tenure')
    expect(everything).not.toContain('mth__sk-tenure')
    expect(HEADER.script).not.toContain('memberSince')
  })

  it('el esqueleto repite la fila de monedas, para que la barra no crezca al llegar los datos', () => {
    const skeleton = HEADER.template.slice(0, HEADER.template.indexOf('<template v-else>'))
    expect(skeleton).toContain('<AchievementMedals :data="null" :loading="true" />')
  })

  it('pide las hazañas dentro de un watch de route.name cada vez que se entra a Mi Templo', () => {
    const at = HEADER.script.indexOf('watch(\n  () => route.name,')
    expect(at).toBeGreaterThanOrEqual(0)
    const block = HEADER.script.slice(at, HEADER.script.indexOf('\n)\n', at))
    expect(block).toContain("if (name === 'mi-templo') void achievementsStore.load()")
    expect(block).toContain('immediate: true')
  })

  it('la línea de abajo ya no lleva la antigüedad', () => {
    expect(HEADER_UTIL).not.toContain('tenure')
    expect(HEADER.script).not.toContain('tenure:')
  })
})

describe('AchievementMedals (lectura del .vue)', () => {
  it('muestra una moneda por hazaña visible, con la moneda única de la app', () => {
    expect(MEDALS.script).toContain('visibleMedals(')
    expect(MEDALS.script).toContain("import AchievementCoin from './AchievementCoin.vue'")
    expect(MEDALS.template).toContain('<AchievementCoin')
    expect(MEDALS.template).toContain('v-for="item in items"')
  })

  it('cada moneda es un botón con aria-label «nombre: estado» que abre Mis hazañas con ?hazana=', () => {
    expect(MEDALS.template).toContain('<button')
    expect(MEDALS.template).toContain('type="button"')
    expect(MEDALS.template).toContain(':aria-label="item.label"')
    expect(MEDALS.script).toContain('`${ACHIEVEMENT_NAMES[key]}: ${medalStatus(key, data.medals)}`')
    expect(MEDALS.script).toContain("router.push({ name: 'mis-hazanas', query: { hazana: key } })")
  })

  it('no hay moneda de Aura: las monedas salen de las cuatro hazañas', () => {
    expect(MEDALS.script).toContain('MEDAL_ORDER')
    expect(MEDALS.template.toLowerCase()).not.toContain('aura')
  })

  it('sin datos: esqueleto solo con la carga, sin botones; sin datos y sin carga, nada', () => {
    expect(MEDALS.template).toContain('v-if="data"')
    expect(MEDALS.template).toContain('v-else-if="loading"')
    const skeleton = MEDALS.template.slice(MEDALS.template.indexOf('v-else-if="loading"'))
    expect(skeleton).not.toContain('<button')
    expect(skeleton).not.toContain('<AchievementCoin')
    expect(MEDALS.script).toContain("metal: 'gris'")
  })

  it('el botón y el esqueleto miden lo mismo y el área tocable llega a 44 px', () => {
    const rule = MEDALS.style.slice(MEDALS.style.indexOf('.medals__btn,'))
    expect(rule).toContain('.medals__sk')
    const height = /height:\s*(\d+)px/.exec(rule)
    expect(height).not.toBeNull()
    expect(Number(height?.[1])).toBeGreaterThanOrEqual(44)
  })

  it('sin marcado crudo, sin medir el layout y sin console', () => {
    const everything = `${MEDALS.template} ${MEDALS.script}`
    expect(everything).not.toContain('v-html')
    expect(everything).not.toContain('getBoundingClientRect')
    expect(everything).not.toContain('console')
  })
})

// Plan 226-16b: la fila de monedas se adapta al ancho que deja la columna del nombre y no pisa nunca la
// ficha de Aura. No hay layout en vitest: se afirma sobre el código (las medidas reales se tomaron en
// Chrome, ver el SUMMARY del plan).
describe('AchievementMedals: la fila se adapta al lugar de la columna (lectura del .vue)', () => {
  const style = MEDALS.style.replace(/\s+/g, ' ')

  it('el ancho de la columna se mide con CSS: contenedor de tamaño en línea, sin JavaScript', () => {
    expect(style).toMatch(/\.medals \{[^}]*container-type: inline-size/)
    expect(MEDALS.script).not.toMatch(/ResizeObserver|offsetWidth|clientWidth|matchMedia/)
  })

  it('la moneda sale de una variable --coin calculada del ancho del contenedor, entre un mínimo y 34 px', () => {
    expect(style).toMatch(/--coin: clamp\(25px, calc\(\(100cqw - 9px\) \/ 4\.9412\), 34px\)/)
    expect(style).toContain('@supports (width: 1cqw)')
  })

  it('la fila no tiene ancho fijo ni es flex: none; solo los ítems no encogen su propio contenido', () => {
    const rule = /\.medals__row \{[^}]*\}/.exec(style)
    expect(rule).not.toBeNull()
    expect(rule?.[0]).not.toMatch(/(?<!-)width:|flex: none/)
    expect(MEDALS.style).not.toMatch(/\b(width|height):\s*(34|38|42|177)px/)
  })

  it('sin base con ancho: la fila baja de línea si no entra, y con el ancho justo pasa a dos por línea', () => {
    expect(style).toMatch(/\.medals__row \{[^}]*flex-wrap: wrap/)
    expect(style).toMatch(
      /@container \(max-width: 132\.5px\) \{ \.medals__row \{[^}]*grid-template-columns: repeat\(2, max-content\)/,
    )
  })

  it('usa 8 px de la separación con la ficha, nunca más: el contenedor y la fila quedan a 8 px de ella', () => {
    expect(style).toMatch(/\.medals \{[^}]*margin-right: -8px/)
  })

  it('las monedas y el esqueleto crecen y se achican juntos con --coin; el alto del botón es fijo', () => {
    expect(MEDALS.template).toMatch(/<AchievementCoin[^>]*\sfluid\s*\/>/)
    expect(style).toMatch(/\.medals__sk-img \{[^}]*width: var\(--coin\)[^}]*height: var\(--coin\)/)
    expect(style).toMatch(/\.medals__sk \{[^}]*padding-right: calc\(var\(--coin\) \* 8 \/ 34\)/)
  })

  it('AchievementCoin fluid: tamaño, corrimiento y letra salen de --coin con las proporciones de 34 px', () => {
    expect(COIN.script).toContain('fluid?: boolean')
    expect(COIN.template).toContain("'coin--fluid': fluid")
    const css = COIN.style.replace(/\s+/g, ' ')
    expect(css).toContain('padding-right: calc(var(--coin) * 8 / 34)')
    expect(css).toContain('padding-bottom: calc(var(--coin) * 4 / 34)')
    expect(css).toMatch(/\.coin__img \{ width: var\(--coin\); height: var\(--coin\)/)
    expect(css).toContain('font-size: max(8px, calc(var(--coin) * 10 / 34))')
  })

  it('fluid no pone medidas en línea que pisarían a las del CSS', () => {
    expect(COIN.script).toContain('props.face && !props.fluid')
    expect(COIN.script).toContain('props.fluid ? {} :')
  })
})
