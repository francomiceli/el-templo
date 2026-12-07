import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// 2026-12-03: el botón del enlace externo ocupa el lugar de "Quiero ir" cuando el alumno ya está anotado, igual
// en la tarjeta y en la página (`EncuentroAttend.vue` + `EncuentroLinkButton.vue`). No hay @vue/test-utils
// (y no se instala): se lee el .vue como texto, igual que `encuentro-cta-source.test.ts`. La regla de
// cuándo se muestra tiene su tabla en `encuentro-view.test.ts`.

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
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
    template: source
      .slice(0, scriptStart)
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/\s+/g, ' '),
    script: source.slice(scriptStart, styleStart).replace(/^\s*\/\/.*$/gm, ''),
    style: source.slice(styleStart).replace(/^\s*\/\/.*$/gm, ''),
  }
}

/** Texto entre la llave que abre después de `selector` y su llave de cierre. */
function block(style: string, selector: string): string {
  const at = style.indexOf(selector)
  expect(at, `no se encontró ${selector}`).toBeGreaterThanOrEqual(0)
  const start = style.indexOf('{', at)
  let depth = 0
  for (let i = start; i < style.length; i += 1) {
    if (style[i] === '{') depth += 1
    if (style[i] === '}') {
      depth -= 1
      if (depth === 0) return style.slice(start + 1, i)
    }
  }
  throw new Error('llave sin cerrar')
}

function tagOf(template: string, name: string): string {
  const at = template.indexOf(`<${name}`)
  expect(at, `no se encontró <${name}`).toBeGreaterThanOrEqual(0)
  return template.slice(at, template.indexOf('>', at) + 1)
}

const ATTEND = split(read('../EncuentroAttend.vue'))
const LINK = split(read('../EncuentroLinkButton.vue'))
const BAR = split(read('../EncuentroActionBar.vue'))
const PAGE = split(read('../../pages/EncuentroPage.vue'))

describe('EncuentroAttend: el botón del enlace en el lugar de "Quiero ir" (lectura del .vue)', () => {
  it('un solo lugar: o el botón del enlace o el de anotarse, dentro de una transición "out-in"', () => {
    expect(tagOf(ATTEND.template, 'Transition')).toBe(
      '<Transition name="enc-attend" mode="out-in">',
    )
    const link = tagOf(ATTEND.template, 'EncuentroLinkButton')
    expect(link).toContain('v-if="showLink && link"')
    expect(link).toContain('key="link"')
    const cta = tagOf(ATTEND.template, 'EncuentroCta')
    expect(cta).toContain('v-else')
    expect(cta).toContain('key="cta"')
    // Sin `appear`: abrir la pantalla ya anotado no anima nada.
    expect(ATTEND.template).not.toContain('appear')
  })

  it('el botón del enlace recibe texto, destino, aspecto y ancho', () => {
    const link = tagOf(ATTEND.template, 'EncuentroLinkButton')
    expect(link).toContain(':label="link.label"')
    expect(link).toContain(':url="link.url"')
    expect(link).toContain(':premium="link.premium"')
    expect(link).toContain(':wide="wide"')
  })

  it('el botón de anotarse recibe todo lo suyo, sin cambios, y avisa la fase', () => {
    const cta = tagOf(ATTEND.template, 'EncuentroCta')
    for (const attr of [
      ':label="replacesLink?.label ?? label"',
      ':link="replacesLink"',
      ':ariaLabel="ariaLabel"',
      ':aura="aura"',
      ':earned="earned"',
      ':going="going"',
      ':busy="busy"',
      ':wide="wide"',
      ':invite="invite"',
      ':encuentro-id="encuentroId"',
      '@attend="emit(\'attend\')"',
      '@phase="onPhase"',
    ]) {
      expect(cta, attr).toContain(attr)
    }
  })

  it('`replacesLink` (null por defecto) viste al botón de anotarse con el texto del enlace; `link` sigue siendo el de ya anotado', () => {
    expect(ATTEND.script).toContain('replacesLink?: EncuentroLink | null')
    expect(ATTEND.script).toMatch(/withDefaults\([\s\S]*?replacesLink: null[\s\S]*?\)/)
    const cta = tagOf(ATTEND.template, 'EncuentroCta')
    expect(cta).toContain(':label="replacesLink?.label ?? label"')
    expect(cta).toContain(':link="replacesLink"')
    // El botón del enlace de ya anotado no cambia: sale de `link`, no de `replacesLink`.
    expect(ATTEND.template).toContain('v-if="showLink && link"')
    expect(ATTEND.script).toContain('showsLinkButton(props.link, props.going, celebrating.value)')
  })

  it('la regla sale de las funciones puras y la espera de LINK_REVEAL_HOLD_MS', () => {
    expect(ATTEND.script).toContain('celebratingAfterPhase(phase, celebrating.value)')
    expect(ATTEND.script).toContain('showsLinkButton(props.link, props.going, celebrating.value)')
    expect(ATTEND.script).toMatch(/setTimeout\(\(\) => \{[\s\S]*?\}, LINK_REVEAL_HOLD_MS\)/)
    // El temporizador se limpia en cada cambio de fase y al desmontar.
    expect(ATTEND.script).toContain('onBeforeUnmount(clearTimer)')
    const onPhase = ATTEND.script.slice(ATTEND.script.indexOf('function onPhase('))
    expect(onPhase.indexOf('clearTimer()')).toBeLessThan(onPhase.indexOf('setTimeout'))
  })

  it('no habla con la API ni mide el layout', () => {
    expect(ATTEND.script).not.toMatch(/\bapi\b|useEncuentros|fetch\(/)
    expect(ATTEND.script).not.toMatch(/getBoundingClientRect|offsetWidth|offsetHeight|clientWidth/)
  })

  it('todo el movimiento vive bajo prefers-reduced-motion: no-preference y solo toca transform y opacity', () => {
    const motion = block(ATTEND.style, '@media (prefers-reduced-motion: no-preference)')
    expect(ATTEND.style.replace(motion, '')).not.toMatch(/\b(transition|animation)\s*:/)
    const transitions = motion.match(/transition:[^;]+;/g) ?? []
    expect(transitions).toHaveLength(2)
    for (const t of transitions) {
      const props = t.replace(/cubic-bezier\([^)]*\)/g, '').match(/[a-z-]+(?=\s+\d+ms)/g) ?? []
      expect(props.sort(), t).toEqual(['opacity', 'transform'])
    }
  })

  it('"Sumaste" se va hacia arriba desvaneciéndose (360 ms) y el enlace entra subiendo (300 ms)', () => {
    const leave = block(ATTEND.style, '> .enc-attend-leave-active')
    expect(leave).toContain('transform 360ms')
    expect(leave).toContain('opacity 360ms')
    const leaveTo = block(ATTEND.style, '> .enc-attend-leave-to')
    expect(leaveTo).toContain('transform: translateY(-18px)')
    expect(leaveTo).toContain('opacity: 0')
    const enter = block(ATTEND.style, '> .enc-attend-enter-active')
    expect(enter).toContain('transform 300ms')
    const enterFrom = block(ATTEND.style, '> .enc-attend-enter-from')
    expect(enterFrom).toContain('transform: translateY(8px)')
    expect(enterFrom).toContain('opacity: 0')
  })

  it('en la barra de la página ocupa todo el ancho', () => {
    expect(tagOf(ATTEND.template, 'span')).toContain(`:class="{ 'enc-attend--wide': wide }"`)
    expect(block(ATTEND.style, '&--wide')).toContain('width: 100%')
  })
})

describe('EncuentroLinkButton: claro o destacado, el mismo en la tarjeta y en la página (lectura del .vue)', () => {
  it('es un <button type="button"> que abre el enlace con openExternal y no deja pasar el toque', () => {
    const tag = tagOf(LINK.template, 'button')
    expect(tag).toContain('type="button"')
    expect(tag).toContain('@click.stop="openExternal(url)"')
    expect(LINK.script).toMatch(/import \{ openExternal \} from 'src\/utils\/open-external'/)
    expect(LINK.script).not.toContain('window.open')
    expect(LINK.template).toContain('{{ label }}')
    expect(LINK.template).toContain('name="open_in_new"')
  })

  it('el aspecto sale de `premium`: destacado u claro, nunca los dos', () => {
    expect(LINK.template).toContain(`premium ? 'enc-linkbtn--premium' : 'enc-linkbtn--light'`)
    expect(block(LINK.style, '&--light')).toContain('@include pd-cta-secondary-light')
    const premium = block(LINK.style, '&--premium')
    expect(premium).toContain('@include pd-cta-dark')
    expect(premium).not.toContain('pd-cta-secondary-light')
  })

  it('44 px en la tarjeta y 48 px a lo ancho en la barra; el texto largo se corta con puntos suspensivos', () => {
    const root = block(LINK.style, '.enc-linkbtn {')
    expect(root).toContain('@include pd-cta(44px)')
    expect(root).toContain('max-width: 100%')
    const wide = block(LINK.style, '&--wide')
    expect(wide).toContain('width: 100%')
    expect(wide).toContain('min-height: 48px')
    const label = block(LINK.style, '&__lbl')
    expect(label).toContain('text-overflow: ellipsis')
    expect(label).toContain('white-space: nowrap')
  })

  it('sin azul ni dorado (el dorado es solo del Aura)', () => {
    expect(LINK.style).not.toMatch(/blue|azul|gold|aura/i)
  })
})

describe('página del encuentro: el enlace se revela al anotarse, en la barra (lectura del .vue)', () => {
  it('el cuerpo de la página ya no dibuja el botón del enlace', () => {
    expect(PAGE.template).not.toContain('enc-link-btn')
    expect(PAGE.template).not.toContain('externalLink')
    expect(PAGE.script).not.toContain('externalLink')
    expect(PAGE.style).not.toContain('.enc-link-btn')
  })

  it('la barra arma el enlace con goingLinkButton y se lo pasa a EncuentroAttend', () => {
    expect(BAR.script).toContain('goingLinkButton(props.encuentro, props.state)')
    expect(tagOf(BAR.template, 'EncuentroAttend')).toContain(':link="goingLink"')
  })

  it('reservado con enlace: el botón del enlace, ancho, en el lugar de la pastilla', () => {
    const tag = tagOf(BAR.template, 'EncuentroLinkButton')
    expect(tag).toContain('v-if="goingLink"')
    expect(tag).toMatch(/\bwide\b/)
    expect(tag).toContain(':premium="goingLink.premium"')
    expect(BAR.template).toContain('<span v-else class="enc-bar__pill enc-bar__pill--done">')
  })
})
