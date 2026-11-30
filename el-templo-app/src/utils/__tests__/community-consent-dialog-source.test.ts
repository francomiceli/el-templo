import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { CONSENT_BUTTONS, CONSENT_BUTTON_CLASS } from 'src/utils/community-consent-view'

// Fase 219.1 (D-08, D-28, DP-27; T-219.1-31/32): "Acepto" y "No acepto" tienen que ser el MISMO
// botón. No hay @vue/test-utils en el proyecto (y no se instala), así que se lee el .vue como texto
// (mismo método que `conquer-tokens.test.ts`). Si alguien le agrega a UN botón una clase, un
// estilo, un autofocus, un ícono o un modificador en el CSS, este test falla.

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
}

const SOURCE = read('../../components/CommunityConsentDialog.vue')
const TEMPLATE = SOURCE.slice(0, SOURCE.indexOf('<script'))
// Sin comentarios: los de abajo nombran terracota y dorado justamente para prohibirlos.
const STYLE = SOURCE.slice(SOURCE.indexOf('<style'))
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '')

// Etiquetas de apertura <button ...> (ningún atributo del botón lleva `>`).
const BUTTON_TAGS = TEMPLATE.match(/<button\b[^>]*>/g) ?? []
const CONSENT_TAGS = BUTTON_TAGS.filter((tag) => /\bconsent-btn\b/.test(tag))

describe('CommunityConsentDialog: botones iguales (lectura del .vue)', () => {
  it('hay UNA sola etiqueta <button> con la clase consent-btn y es un v-for sobre CONSENT_BUTTONS', () => {
    expect(CONSENT_TAGS).toHaveLength(1)
    expect(CONSENT_TAGS[0]).toContain('v-for="btn in CONSENT_BUTTONS"')
  })

  it('la clase del botón es la constante compartida y no hay otra clase pegada', () => {
    const tag = CONSENT_TAGS[0] ?? ''
    expect(tag).toContain(`class="${CONSENT_BUTTON_CLASS}"`)
    expect(tag).not.toMatch(/class="consent-btn\s/)
    expect(tag).not.toMatch(/class="[^"]*\sconsent-btn/)
  })

  it('el botón no tiene :class, :style, style, autofocus ni disabled', () => {
    const tag = CONSENT_TAGS[0] ?? ''
    expect(tag).not.toMatch(/(^|\s):class\b/)
    expect(tag).not.toMatch(/(^|\s)v-bind:class\b/)
    expect(tag).not.toMatch(/(^|\s):style\b/)
    expect(tag).not.toMatch(/(^|\s)style=/)
    expect(tag).not.toMatch(/(^|\s)autofocus\b/)
    expect(tag).not.toMatch(/(^|\s):?disabled\b/)
    expect(tag).toContain('type="button"')
  })

  it('el contenido del botón es solo la ruedita y el texto: ningún ícono ni distinto por respuesta', () => {
    const start = TEMPLATE.indexOf(CONSENT_TAGS[0] ?? '')
    const end = TEMPLATE.indexOf('</button>', start)
    const inner = TEMPLATE.slice(start, end)
    expect(inner).not.toContain('q-icon')
    expect(inner).not.toContain('<img')
    expect(inner).not.toMatch(/v-if="btn\.answer/)
    expect(inner).not.toMatch(/'acepto'|'no_acepto'|"acepto"|"no_acepto"/)
  })

  it('no hay formulario, atajos de Enter, q-btn ni v-html en el pop-up', () => {
    expect(TEMPLATE).not.toContain('<form')
    expect(TEMPLATE).not.toMatch(/\.enter\b/)
    expect(TEMPLATE).not.toContain('q-btn')
    expect(TEMPLATE).not.toContain('v-html')
    // `data-autofocus` (foco al título) sí; `autofocus` suelto en cualquier etiqueta, no.
    expect(TEMPLATE).not.toMatch(/(^|[\s"'])autofocus\b/)
    expect(TEMPLATE).toMatch(/<h2[^>]*data-autofocus/)
  })

  it('el pop-up es persistent y no se cierra con un cambio de ruta', () => {
    expect(TEMPLATE).toMatch(/<q-dialog[^>]*\spersistent\b/)
    expect(TEMPLATE).toMatch(/<q-dialog[^>]*\sno-route-dismiss\b/)
  })

  it('el CSS no diferencia los botones ni usa terracota o dorado', () => {
    expect(STYLE).not.toMatch(/\.consent-btn--/)
    expect(STYLE).not.toMatch(/consent-btn:(nth|first|last|only)/)
    expect(STYLE).not.toMatch(/consent-btn\s*\+/)
    expect(STYLE).not.toMatch(/consent-btn\s*~/)
    expect(STYLE).not.toMatch(
      /\$brand-terracotta|\$primary|\$pd-btn-|\$pd-terra|\$pd-gold|\$pd-aura/,
    )
    expect(STYLE).not.toMatch(/gold|dorado|terracota/i)
    // Sin colores sueltos del orden de la terracota o el dorado (#a35f3c, #96593a, #d4b46a, ...).
    expect(STYLE).not.toMatch(/#(a35f3c|96593a|7e4529|d4b46a|c7aa6b|f0d58f)/i)
  })

  it('el CSS del botón no pone estilos por respuesta en ningún selector con aria o atributos de respuesta', () => {
    expect(STYLE).not.toMatch(/consent-btn\[data-answer/)
    expect(STYLE).not.toMatch(/consent-btn\[value/)
  })
})

describe('CONSENT_BUTTONS', () => {
  it('son dos, en el orden Acepto / No acepto, sin etiquetas con terminación distinta de la fuente', () => {
    expect(CONSENT_BUTTONS.map((b) => b.answer)).toEqual(['acepto', 'no_acepto'])
    expect(CONSENT_BUTTONS.map((b) => b.label)).toEqual(['Acepto', 'No acepto'])
  })

  it('los dos comparten UNA clase (el componente no recibe una por botón)', () => {
    expect(CONSENT_BUTTON_CLASS).toBe('consent-btn')
    for (const btn of CONSENT_BUTTONS) {
      expect(Object.keys(btn).sort()).toEqual(['answer', 'label'])
    }
  })
})
