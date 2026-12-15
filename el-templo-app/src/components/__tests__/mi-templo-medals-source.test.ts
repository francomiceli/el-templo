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
const CHIP = split(read('../AuraChip.vue'))
const LAYOUT = split(read('../../layouts/MainLayout.vue'))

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

  it('la moneda sale de una variable --coin calculada del ancho del contenedor, entre un mínimo y 32 px', () => {
    expect(style).toMatch(/--coin: clamp\(25px, calc\(\(100cqw - 9px\) \/ 4\.9412\), 32px\)/)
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

  it('usa 4 px de la separación con la ficha, nunca más: siempre quedan al menos 6 px libres', () => {
    expect(style).toMatch(/\.medals \{[^}]*margin-right: -4px/)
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
    // 2026-12-13: la contramarca va al ras de la moneda, sin relleno de abajo (la fila mide la moneda).
    expect(/\.coin--fluid \{[\s\S]*?\n\}/.exec(COIN.style)?.[0]).not.toContain('padding-bottom')
    expect(css).toMatch(/\.coin__img \{ width: var\(--coin\); height: var\(--coin\)/)
    expect(css).toContain('font-size: max(8px, calc(var(--coin) * 10 / 34))')
  })

  it('fluid no pone medidas en línea que pisarían a las del CSS', () => {
    expect(COIN.script).toContain('props.face && !props.fluid')
    expect(COIN.script).toContain('props.fluid ? {} :')
  })
})

// 2026-12-13 (pedido de Franco): la foto con su aro, el nombre con las monedas y la ficha de Aura con
// el MISMO alto. 2026-12-14: solo el nombre (sin apellido), barra de 56 px y logo alineado con la foto. No hay layout en vitest: se afirma sobre el código; las medidas
// reales se tomaron en Chrome a 320, 360, 390 y 430 px.
describe('MiTemploHeader: los tres bloques miden lo mismo de alto (lectura del .vue)', () => {
  const style = HEADER.style.replace(/\s+/g, ' ')
  const bar = Number(/--mth-bar: (\d+)px/.exec(style)?.[1])
  const photo = Number(/const PHOTO_SIZE = (\d+)/.exec(HEADER.script)?.[1])

  it('un solo alto para la barra, y la ficha de Aura lo toma de ahí', () => {
    expect(bar).toBeGreaterThanOrEqual(56)
    expect(style).toContain('--aura-chip-height: var(--mth-bar)')
    expect(style.match(/--mth-bar: \d+px/g)).toHaveLength(1)
  })

  it('la foto mide 8 px menos que la barra: su aro de 4 px por lado llega justo al borde', () => {
    expect(photo + 8).toBe(bar)
    expect(HEADER.template).toContain(':size="PHOTO_SIZE"')
    expect(HEADER.template).not.toMatch(/:size="\d+"/)
  })

  it('el botón de la foto mide el alto de la barra y centra la foto', () => {
    const rule = /&__photo \{[^}]*/.exec(style)?.[0] ?? ''
    expect(rule).toContain('width: var(--mth-bar)')
    expect(rule).toContain('height: var(--mth-bar)')
    expect(rule).toContain('place-items: center')
    expect(style).not.toMatch(/(?<!-)(width|height): 52px/)
  })

  it('la columna del nombre mide al menos la barra, con el nombre arriba y las monedas abajo', () => {
    const rule = /&__text \{[^}]*/.exec(style)?.[0] ?? ''
    expect(rule).toContain('min-height: var(--mth-bar)')
    expect(rule).toContain('flex-direction: column')
    expect(rule).toContain('justify-content: space-between')
    // Alto mínimo y no fijo: con la invitación de la foto la columna crece un renglón.
    expect(rule).not.toMatch(/(?<!-)height:/)
  })

  // 2026-12-14 (noche, Franco): poco aire entre el nombre y las monedas. La barra creció de 56 a 62 px
  // y el renglón del nombre y la moneda no: lo que sobra queda de aire entre los dos.
  it('el renglón del nombre más la moneda más grande dejan aire en la barra (6 px)', () => {
    const line = Number(/&__name \{[^}]*line-height: (\d+)px/.exec(style)?.[1])
    const coin = Number(
      /--coin: clamp\(25px, calc\(\(100cqw - 9px\) \/ 4\.9412\), (\d+)px\)/.exec(
        MEDALS.style.replace(/\s+/g, ' '),
      )?.[1],
    )
    expect(line).toBeGreaterThan(0)
    expect(coin).toBeGreaterThan(0)
    expect(bar - (line + coin)).toBe(6)
  })

  it('los esqueletos de la foto y de la ficha miden el mismo alto: nada salta al cargar', () => {
    expect(style).toMatch(/&__sk-photo \{[^}]*width: var\(--mth-bar\)[^}]*height: var\(--mth-bar\)/)
    expect(style).toMatch(/&__sk-chip \{[^}]*height: var\(--mth-bar\)/)
    expect(HEADER.template).not.toMatch(/size="52px"|height="56px"/)
  })

  it('muestra solo el nombre, sin apellido', () => {
    expect(HEADER.template).toContain(
      '<span class="mth__name-text" :style="nameStyle">{{ firstName }}</span>',
    )
    expect(HEADER.script).toContain('headerFirstName(profile.value?.firstName)')
    expect(HEADER.script).not.toContain('headerFullName')
    expect(HEADER_UTIL).not.toContain('headerFullName')
    // El apellido solo se usa para la inicial de la foto.
    expect(HEADER.script.match(/lastName/g)).toHaveLength(1)
  })

  it('un nombre largo achica la letra con el ancho de la columna, sin medir desde JavaScript', () => {
    expect(HEADER.script).toContain('headerNameFit(firstName.value)')
    expect(HEADER.script).toContain("'--name-em': String(fit.widthEm)")
    expect(style).toMatch(/&__name \{[^}]*container-type: inline-size/)
    const rule = /&__name-text \{.*?\} \}/.exec(style)?.[0] ?? ''
    expect(rule).toContain('font-size: clamp(13px, calc(100cqw / (var(--name-em, 4) + 0.1)), 22px)')
    expect(rule).toContain('@supports (width: 1cqw)')
    expect(rule).toContain('font-size: var(--name-fallback, 22px)')
    expect(HEADER.script).not.toMatch(
      /ResizeObserver|offsetWidth|clientWidth|getBoundingClientRect/,
    )
  })

  it('la caja del nombre deja aire a la derecha: no le recorta el borde a la última letra', () => {
    const rule = /&__name-text \{[^}]*/.exec(style)?.[0] ?? ''
    expect(rule).toContain('padding-right: 0.1em')
    // La cuenta de la letra descuenta ese aire, así un nombre largo no corta antes.
    expect(style).toContain('calc(100cqw / (var(--name-em, 4) + 0.1))')
  })

  it('si ni con la letra más chica entra, corta con puntos suspensivos', () => {
    const rule = /&__name-text \{[^}]*/.exec(style)?.[0] ?? ''
    expect(rule).toContain('text-overflow: ellipsis')
    expect(rule).toContain('white-space: nowrap')
    expect(rule).toContain('min-width: 0')
  })

  it('en pantallas angostas achica las separaciones, no saca nada', () => {
    expect(style).toMatch(/@media \(max-width: 359px\) \{ gap: 10px;/)
  })

  it('el logo de la barra de arriba arranca donde arranca la foto: mismo relleno izquierdo', () => {
    const layout = LAYOUT.style.replace(/\s+/g, ' ')
    // La barra de Mi Templo: 16 px, y 12 por debajo de 360.
    expect(style).toMatch(/\.mth \{[^}]*padding: 8px 16px 16px/)
    expect(style).toMatch(/@media \(max-width: 359px\) \{[^}]*padding-left: 12px/)
    // La barra del logo: lo mismo.
    expect(layout).toMatch(/\.main-header :deep\(\.q-toolbar\) \{ padding-left: 16px; \}/)
    expect(layout).toMatch(
      /@media \(max-width: 359px\) \{ \.main-header :deep\(\.q-toolbar\) \{ padding-left: 12px; \} \}/,
    )
    expect(layout).not.toMatch(/\.q-toolbar\) \{[^}]*padding-left: 8px/)
  })
})

describe('AuraChip: el alto lo puede fijar quien la contiene (lectura del .vue)', () => {
  const style = CHIP.style.replace(/\s+/g, ' ')

  it('toma el alto de --aura-chip-height y sin la variable mide su contenido', () => {
    expect(style).toMatch(/\.aura-chip \{[^}]*height: var\(--aura-chip-height, auto\)/)
    expect(style).toMatch(/\.aura-chip \{[^}]*min-height: 44px/)
  })

  it('el interior llena la ficha y centra el número con su rótulo', () => {
    const rule = /&__inner \{[^}]*/.exec(style)?.[0] ?? ''
    expect(rule).toContain('height: 100%')
    expect(rule).toContain('box-sizing: border-box')
    expect(rule).toContain('justify-content: center')
  })
})

describe('AuraChip: ficha más chica (Franco, 2026-12-14) (lectura del .vue)', () => {
  const style = CHIP.style.replace(/\s+/g, ' ')

  it('el número y el rótulo bajaron de tamaño y el ancho mínimo también', () => {
    expect(style).toMatch(/&__num \{[^}]*font-size: 20px/)
    expect(style).toMatch(/&__label \{[^}]*font-size: 10px/)
    expect(style).toMatch(/&__inner \{[^}]*min-width: 72px/)
    expect(style).toMatch(/&__inner \{[^}]*padding: 6px 12px/)
  })

  it('con cinco cifras o más el número baja un escalón', () => {
    expect(CHIP.script).toContain('Math.abs(props.value) >= 10000')
    expect(CHIP.template).toContain("'aura-chip__num--long': isLong")
    expect(style).toMatch(/&--long \{ font-size: 17px/)
  })
})

describe('AchievementMedals: la fila mide lo que mide la moneda (lectura del .vue)', () => {
  const style = MEDALS.style.replace(/\s+/g, ' ')

  it('el botón de 44 px sobresale por igual arriba y abajo con margen negativo', () => {
    const rule = /\.medals__btn, \.medals__sk \{[^}]*/.exec(style)?.[0] ?? ''
    expect(rule).toContain('height: 44px')
    expect(rule).toContain('margin: calc((var(--coin) - 44px) / 2) 0')
  })

  it('la moneda va centrada en el botón, sin relleno vertical que la corra', () => {
    const rule = /\.medals__btn, \.medals__sk \{[^}]*/.exec(style)?.[0] ?? ''
    expect(rule).toContain('display: flex')
    expect(rule).toContain('align-items: center')
    expect(rule).toContain('padding: 0;')
  })
})
