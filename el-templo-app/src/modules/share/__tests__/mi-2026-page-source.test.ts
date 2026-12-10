import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 225, plan 09: la pantalla /mi-2026 no se puede montar en un test (no hay @vue/test-utils y
// no se instala), así que se lee como texto, igual que `share-page-source.test.ts`. Lo que fija:
// la salida es solo `year.share()` (que pasa por `runShare`), la página suelta todo al salir con
// `cleanup()`, los textos vienen de las constantes, la vista de tarjeta muestra fichas, contador,
// chip del Aura e interruptor del código, y no hay atajos a redes sociales ni colores azules.

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
}

const SOURCE = read('../../../pages/Mi2026Page.vue')
const ROUTES = read('../../../router/routes.ts')

function stripScriptComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')
}

const TEMPLATE = SOURCE.slice(0, SOURCE.indexOf('<script')).replace(/<!--[\s\S]*?-->/g, '')
const SCRIPT = stripScriptComments(
  SOURCE.slice(SOURCE.indexOf('<script'), SOURCE.indexOf('</script>')),
)
const STYLE = SOURCE.slice(SOURCE.indexOf('<style'))

describe('Mi2026Page.vue (fuente): ciclo de vida', () => {
  it('llama cleanup() al salir y no usa onUnmounted', () => {
    expect(SCRIPT).toMatch(/onBeforeUnmount\(\(\) => \{[\s\S]*year\.cleanup\(\)[\s\S]*\}\)/)
    expect(SCRIPT).not.toContain('onUnmounted')
  })

  it('descarta lo que llega tarde después de desmontar', () => {
    expect(SCRIPT).toContain('disposed')
  })

  it('pide el resumen al montar y deja reintentar si falla', () => {
    expect(SCRIPT).toMatch(/onMounted\(\(\) => \{[\s\S]*year\.load\(\)[\s\S]*\}\)/)
    expect(TEMPLATE).toContain('data-testid="m26-reload"')
  })

  it('entra directo a la primera tarjeta con ?paso=1 y sale de a uno', () => {
    expect(SCRIPT).toContain('route.query.paso')
    expect(SCRIPT).toContain('startAt:')
  })
})

describe('Mi2026Page.vue (fuente): compartir', () => {
  it('la única salida es year.share() y el botón la llama', () => {
    expect(SCRIPT.match(/year\.share\(/g)).toHaveLength(1)
    expect(TEMPLATE).toContain('@click="onShare"')
    expect(SCRIPT).not.toContain('runShare(')
  })

  it('el link no se pierde: el resultado downloaded lo copia', () => {
    expect(SCRIPT).toContain('copyWithFallback(')
    expect(SCRIPT).toContain("outcome.kind === 'downloaded'")
    expect(SCRIPT).toContain("outcome.kind === 'failed'")
  })

  it('refresca el perfil solo cuando el servidor acreditó Aura', () => {
    expect(SCRIPT).toMatch(/auraAwarded > 0\) void userStore\.refreshProfile\(\)/)
  })

  it('no abre redes sociales ni llama al menú del teléfono por su cuenta', () => {
    expect(SOURCE).not.toMatch(/instagram:\/\/|whatsapp:\/\/|Share\.share|navigator\.share/)
    expect(SOURCE).not.toContain('@capacitor/share')
    expect(TEMPLATE).not.toMatch(/Instagram|WhatsApp/i)
  })

  it('no abre tarjetas en blanco: el error de composición ofrece reintentar', () => {
    expect(TEMPLATE).toContain("current.status === 'error'")
    expect(TEMPLATE).toContain('SHARE_COPY.composeError')
    expect(TEMPLATE).toContain('data-testid="m26-retry"')
  })
})

describe('Mi2026Page.vue (fuente): la vista de tarjeta', () => {
  it('muestra las fichas, el contador, el chip del Aura, el interruptor y el pie', () => {
    expect(TEMPLATE).toContain('data-testid="m26-ficha"')
    expect(TEMPLATE).toContain('data-testid="m26-total"')
    expect(TEMPLATE).toContain('<AuraPickup')
    expect(TEMPLATE).toContain('data-testid="m26-code-switch"')
    expect(TEMPLATE).toContain('data-testid="m26-footer"')
    expect(TEMPLATE).toContain('data-testid="m26-name"')
  })

  it('la ficha dice «+2» o «✓» según esté hecha, y la actual va marcada', () => {
    expect(TEMPLATE).toContain('+{{ YEAR_CARD_AURA }}')
    expect(TEMPLATE).toContain('✓')
    expect(TEMPLATE).toContain("'m26__ficha--cur': i === currentIndex")
  })

  it('el interruptor del código es un switch accesible que recompone para todas', () => {
    expect(TEMPLATE).toContain('role="switch"')
    expect(TEMPLATE).toContain(':aria-checked="withCode"')
    expect(TEMPLATE).toContain('setWithCode(!withCode)')
  })

  it('se pasa de tarjeta con flechas y con las fichas, sin gesto de deslizar', () => {
    expect(TEMPLATE).toContain('data-testid="m26-prev"')
    expect(TEMPLATE).toContain('data-testid="m26-next"')
    expect(SOURCE).not.toMatch(/touchstart|touchend|@swipe|v-touch|pointerdown/)
  })

  it('la imagen se arma con el generador de tarjetas del año (vía el composable) y no mide el layout', () => {
    expect(SOURCE).not.toMatch(
      /getBoundingClientRect|offsetHeight|offsetWidth|clientHeight|ResizeObserver/,
    )
    expect(SCRIPT).not.toContain('composeYearCard(')
  })
})

describe('Mi2026Page.vue (fuente): textos y estilo', () => {
  it('usa YEAR_SCREEN_COPY y SHARE_COPY en vez de textos sueltos', () => {
    expect(SOURCE).toContain('YEAR_SCREEN_COPY')
    expect(SOURCE).toContain('SHARE_COPY')
    expect(TEMPLATE).toContain('YEAR_SCREEN_COPY.nav.prev')
    expect(SCRIPT).toContain('YEAR_SCREEN_COPY.buttons.earned')
    expect(SCRIPT).toContain('YEAR_SCREEN_COPY.buttons.shareAgain')
  })

  it('no repite los textos de la presentación, el cierre ni la bienvenida', () => {
    expect(SOURCE).not.toContain('Que el 2027')
    expect(SOURCE).not.toContain('Este 2026 lograste')
    expect(SOURCE).not.toContain('Clase a clase')
    expect(SOURCE).not.toContain('Compartir mi 2026')
  })

  it('no usa palabras prohibidas en textos para alumnos', () => {
    expect(SOURCE).not.toMatch(/wrapped|ranking|promo/i)
    expect(TEMPLATE).not.toMatch(/\bclase/i)
  })

  it('paleta cálida: sin azules', () => {
    expect(STYLE).not.toMatch(/#22304a|navy|blue|\bazul/i)
    // Ningún hexadecimal donde el azul domine sobre el rojo y el verde.
    for (const match of STYLE.matchAll(/#([0-9a-f]{6})\b/gi)) {
      const hex = match[1] ?? ''
      const r = parseInt(hex.slice(0, 2), 16)
      const g = parseInt(hex.slice(2, 4), 16)
      const b = parseInt(hex.slice(4, 6), 16)
      expect(b > r + 20 && b >= g, `color azul: #${hex}`).toBe(false)
    }
  })

  it('respeta las áreas seguras del teléfono', () => {
    expect(SOURCE).toContain('env(safe-area-inset-top')
    expect(SOURCE).toContain('env(safe-area-inset-bottom')
  })

  it('no usa console ni toasts ni menús flotantes (quedarían detrás de esta pantalla)', () => {
    expect(SOURCE).not.toMatch(/console\./)
    expect(SCRIPT).not.toContain('$q.notify')
    expect(TEMPLATE).not.toContain('<q-menu')
  })
})

describe('ruta mi-2026', () => {
  it('está registrada con nombre, junto a compartir, y apunta a Mi2026Page', () => {
    expect(ROUTES).toContain("name: 'mi-2026'")
    expect(ROUTES).toContain("path: 'mi-2026'")
    expect(ROUTES).toContain('pages/Mi2026Page.vue')
    expect(ROUTES.indexOf("path: 'mi-2026'")).toBeGreaterThan(ROUTES.indexOf("path: 'compartir'"))
  })
})
