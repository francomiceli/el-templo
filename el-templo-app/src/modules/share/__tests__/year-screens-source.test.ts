import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { YEAR_SCREEN_COPY } from '../year-copy'

// Fase 225, plan 09 (D-13, D-25, D-27): las pantallas de presentación, cierre y bienvenida. Los
// componentes no se pueden montar en un test (no hay @vue/test-utils y no se instala), así que se
// leen como texto. Lo que fija: los textos de D-27 salen de `YEAR_SCREEN_COPY` (ninguno escrito a
// mano en los `.vue`), las dos variantes existen, la barra de avance tiene el contraste del sketch
// (tinta sobre la crema, crema sobre el cierre oscuro), no hay azules, y la página maneja la
// bienvenida sin fichas ni contador de Aura.

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
}

const INTRO = read('../components/YearIntroScreen.vue')
const PAGE = read('../../../pages/Mi2026Page.vue')

function templateOf(source: string): string {
  return source.slice(0, source.indexOf('<script')).replace(/<!--[\s\S]*?-->/g, '')
}
function scriptOf(source: string): string {
  return source.slice(source.indexOf('<script'), source.indexOf('</script>'))
}
function styleOf(source: string): string {
  return source.slice(source.indexOf('<style'))
}

const INTRO_TEMPLATE = templateOf(INTRO)
const INTRO_STYLE = styleOf(INTRO)
const PAGE_TEMPLATE = templateOf(PAGE)
const PAGE_SCRIPT = scriptOf(PAGE)

describe('YearIntroScreen.vue (fuente)', () => {
  it('usa YEAR_SCREEN_COPY para todos los textos', () => {
    expect(INTRO).toContain('YEAR_SCREEN_COPY')
    expect(INTRO_TEMPLATE).toContain('copy.kicker')
    expect(INTRO_TEMPLATE).toContain('copy.title')
    expect(INTRO_TEMPLATE).toContain('copy.body')
    expect(INTRO_TEMPLATE).toContain('copy.button')
    // 2026-12-14 (Franco): el renglón «6 tarjetas · compartí la que más te guste…» se fue.
    expect(INTRO_TEMPLATE).not.toContain('presentation.sub')
    expect(INTRO_TEMPLATE).not.toContain('year-intro-sub')
    expect(INTRO_TEMPLATE).toContain('YEAR_SCREEN_COPY.closing.back')
  })

  it('no tiene escritos a mano los textos de D-27 ni los botones', () => {
    const texts = [
      YEAR_SCREEN_COPY.presentation.kicker,
      YEAR_SCREEN_COPY.presentation.title,
      YEAR_SCREEN_COPY.presentation.body,
      YEAR_SCREEN_COPY.presentation.button,
      YEAR_SCREEN_COPY.closing.kicker,
      YEAR_SCREEN_COPY.closing.title,
      YEAR_SCREEN_COPY.closing.body,
      YEAR_SCREEN_COPY.closing.button,
      YEAR_SCREEN_COPY.closing.back,
    ]
    for (const text of texts) expect(INTRO).not.toContain(text)
    expect(INTRO).not.toContain('Que el 2027')
    expect(INTRO).not.toContain('Este 2026 lograste')
    expect(INTRO).not.toContain('Clase a clase')
  })

  it('tiene las dos variantes y emite primary y secondary', () => {
    expect(INTRO).toContain("variant: 'presentation' | 'closing'")
    expect(INTRO).toContain("'yi--closing'")
    expect(INTRO).toContain("(e: 'primary'): void")
    expect(INTRO).toContain("(e: 'secondary'): void")
    // La variante se decide en el script (el renglón que la miraba en la plantilla se fue el 2026-12-14).
    expect(INTRO).toContain("props.variant === 'closing'")
    // «Volver a Mi Templo» va solo en el cierre, con su propio v-if (un v-else suelto no compila).
    expect(INTRO_TEMPLATE).toContain('v-if="isClosing"')
    expect(INTRO_TEMPLATE).not.toMatch(/v-else/)
  })

  it('la presentación es crema y el cierre es oscuro #2e2a26', () => {
    expect(INTRO_STYLE).toContain('$cream: #f2ede5')
    expect(INTRO_STYLE).toContain('$dark: #2e2a26')
    expect(INTRO_STYLE).toMatch(/&--closing\s*\{[\s\S]*--yi-bg: #\{\$dark\}/)
  })

  it('las barras de avance tienen el contraste del sketch: tinta sobre la crema, crema sobre el oscuro', () => {
    // Sobre la crema (relieve claro): tinta al 22% y la activa a tinta plena.
    expect(INTRO_STYLE).toMatch(/--yi-step: rgba\(61, 55, 50, 0\.22\)/)
    expect(INTRO_STYLE).toMatch(/--yi-step-on: #\{\$ink\}/)
    expect(INTRO_STYLE).toContain('$ink: #3d3732')
    // Sobre el cierre oscuro: crema al 35% y la activa crema plena.
    expect(INTRO_STYLE).toMatch(/--yi-step: rgba\(242, 237, 229, 0\.35\)/)
    expect(INTRO_STYLE).toMatch(/&--closing\s*\{[\s\S]*--yi-step-on: #\{\$cream\}/)
    // Nunca las barras blancas del sketch viejo (no se ven sobre el relieve claro).
    expect(INTRO_STYLE).not.toMatch(/--yi-step[^;]*rgba\(255, 255, 255/)
  })

  it('dibuja tantas barras como pasos y marca las que ya pasaron', () => {
    expect(INTRO_TEMPLATE).toContain('v-for="n in steps"')
    expect(INTRO_TEMPLATE).toContain("'yi__step--on': n - 1 <= current")
    expect(INTRO_TEMPLATE).toContain('role="progressbar"')
  })

  it('el relieve y el logo salen del repo (sin CDN) y el relieve se funde con una máscara', () => {
    expect(INTRO_STYLE).toContain("url('/bars-open.webp')")
    expect(INTRO_STYLE).toContain("url('/desafio-aura/el-templo.png')")
    expect(INTRO_STYLE).toContain('mask-image: linear-gradient')
    expect(INTRO).not.toMatch(/https?:\/\//)
  })

  it('paleta cálida: sin azules y sin console', () => {
    const rules = INTRO_STYLE.replace(/^\s*\/\/.*$/gm, '')
    expect(rules).not.toMatch(/#22304a|navy|blue|\bazul/i)
    for (const match of rules.matchAll(/#([0-9a-f]{6})\b/gi)) {
      const hex = match[1] ?? ''
      const r = parseInt(hex.slice(0, 2), 16)
      const g = parseInt(hex.slice(2, 4), 16)
      const b = parseInt(hex.slice(4, 6), 16)
      expect(b > r + 20 && b >= g, `color azul: #${hex}`).toBe(false)
    }
    expect(INTRO).not.toMatch(/console\./)
    expect(INTRO).not.toMatch(/wrapped|ranking|promo/i)
  })

  it('respeta las áreas seguras del teléfono', () => {
    expect(INTRO).toContain('env(safe-area-inset-top')
    expect(INTRO).toContain('env(safe-area-inset-bottom')
  })
})

describe('Mi2026Page.vue (fuente): presentación, cierre y bienvenida', () => {
  it('usa YearIntroScreen en sus dos variantes con la cantidad de pasos y de tarjetas', () => {
    expect(PAGE_SCRIPT).toContain(
      "import YearIntroScreen from 'src/modules/share/components/YearIntroScreen.vue'",
    )
    expect(PAGE_TEMPLATE).toContain('variant="presentation"')
    expect(PAGE_TEMPLATE).toContain('variant="closing"')
    expect(PAGE_TEMPLATE.match(/:steps="steps\.length"/g)).toHaveLength(2)
    expect(PAGE_TEMPLATE.match(/:card-count="cards\.length"/g)).toHaveLength(2)
  })

  it('«Ver mi 2026» pasa a la primera tarjeta y «Compartir mi 2026» va a la tarjeta general', () => {
    expect(PAGE_TEMPLATE).toMatch(/variant="presentation"[\s\S]*?@primary="next"/)
    expect(PAGE_TEMPLATE).toMatch(/variant="closing"[\s\S]*?@primary="goToGeneral"/)
  })

  it('«Volver a Mi Templo» navega a Mi Templo', () => {
    expect(PAGE_TEMPLATE).toMatch(/variant="closing"[\s\S]*?@secondary="goToMiTemplo"/)
    expect(PAGE_SCRIPT).toMatch(
      /function goToMiTemplo\(\): void \{\s*void router\.replace\('\/mi-templo'\)/,
    )
  })

  it('la bienvenida usa su aviso, su botón y su pie de YEAR_SCREEN_COPY', () => {
    expect(PAGE_TEMPLATE).toContain("step.kind === 'welcome'")
    expect(PAGE_TEMPLATE).toContain('YEAR_SCREEN_COPY.welcome.notice')
    expect(PAGE_TEMPLATE).toContain('YEAR_SCREEN_COPY.welcome.footer')
    expect(PAGE_SCRIPT).toContain('YEAR_SCREEN_COPY.welcome.button')
  })

  it('la bienvenida no tiene puntos, ficha del Aura ni vecinas, y no se desliza', () => {
    // La ficha cuelga de `showAura` (falso en la bienvenida) y los puntos de `!isWelcome`. La
    // bienvenida es un solo paso: la mesa tiene un solo lugar, sin vecinas.
    expect(PAGE_TEMPLATE).toMatch(/v-if="!isWelcome"\s+class="m26__dots m26__fade"/)
    expect(PAGE_SCRIPT).toMatch(/if \(!showAura\.value \|\| idx === null\) return false/)
    expect(PAGE_SCRIPT).toMatch(/if \(isWelcome\.value \|\| sharing\.value\) return/)
    expect(PAGE_TEMPLATE.match(/v-if="!isWelcome"/g)).toHaveLength(1)
  })

  it('la bienvenida comparte la tarjeta con el mismo flujo (sin pantalla aparte)', () => {
    expect(PAGE_SCRIPT.match(/year\.share\(/g)).toHaveLength(1)
  })

  it('tiene cómo cerrar las pantallas completas', () => {
    expect(PAGE_TEMPLATE).toContain('data-testid="m26-close-intro"')
  })
})
