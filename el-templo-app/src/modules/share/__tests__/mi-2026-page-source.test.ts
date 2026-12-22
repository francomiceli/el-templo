import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 225, plan 09: la pantalla /mi-2026 no se puede montar en un test (no hay @vue/test-utils y
// no se instala), así que se lee como texto, igual que `share-page-source.test.ts`. Lo que fija:
// la salida es solo `year.share()` (que pasa por `runShare`), la página suelta todo al salir con
// `cleanup()`, los textos vienen de las constantes y no hay atajos a redes sociales ni colores azules.
//
// 2026-12-14 (sketch 061, dirección B · La mesa, elegida por Franco): la vista de tarjeta ya no es una
// vista previa de compartir. La tarjeta va grande sobre fondo terracota con las vecinas asomando, se
// pasa deslizando, y al compartir se achica y se aleja. Sin fichas «+2», sin contador ni pie del Aura.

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

describe('Mi2026Page.vue (fuente): la vista de tarjeta (sketch 061 B · La mesa)', () => {
  it('arriba va el nombre de la tarjeta y su lugar («2 de 6»), no el título de la pantalla', () => {
    expect(TEMPLATE).toContain('data-testid="m26-name"')
    expect(TEMPLATE).toContain('data-testid="m26-count"')
    expect(SCRIPT).toContain('current.value.spec.title')
    expect(SCRIPT).toContain('YEAR_SCREEN_COPY.position(')
  })

  it('ya no hay vista previa de compartir: sin fichas «+2», sin contador de Aura, sin pie del Aura', () => {
    expect(TEMPLATE).not.toContain('m26-ficha')
    expect(TEMPLATE).not.toContain('m26-total')
    expect(TEMPLATE).not.toContain('m26-footer')
    expect(SCRIPT).not.toMatch(/\bauraTotal\b|\bauraMax\b|\bfooter\b/)
  })

  it('la mesa tiene un lugar por paso y la actual es la tarjeta con su imagen', () => {
    expect(TEMPLATE).toContain('v-for="slot in slots"')
    expect(TEMPLATE).toContain("'m26__slot--cur': slot.current")
    expect(SCRIPT).toContain('steps.value.map(')
    expect(TEMPLATE).toMatch(/v-if="slot\.current"[\s\S]*?:src="current\.url"/)
  })

  it('las vecinas asoman y se tocan: la de antes y la de después, con nombre accesible', () => {
    expect(TEMPLATE).toContain('v-else-if="slot.near"')
    expect(TEMPLATE).toContain(":data-testid=\"slot.before ? 'm26-prev' : 'm26-next'\"")
    expect(TEMPLATE).toContain(':aria-label="slot.label"')
    expect(TEMPLATE).toContain('@click="onPeek(slot.step, $event)"')
    expect(SCRIPT).toContain('YEAR_SCREEN_COPY.nav.prev')
    expect(SCRIPT).toContain('YEAR_SCREEN_COPY.nav.next')
    expect(SCRIPT).toContain('YEAR_SCREEN_COPY.edges.presentation')
    expect(SCRIPT).toContain('YEAR_SCREEN_COPY.edges.closing')
  })

  it('se pasa deslizando: el gesto lo decide swipe.ts y la página no mide nada', () => {
    expect(SCRIPT).toContain("import { resolveSwipe, swipeIntent } from 'src/modules/share/swipe'")
    expect(TEMPLATE).toContain('@pointerdown="onPointerDown"')
    expect(TEMPLATE).toContain('@pointermove="onPointerMove"')
    expect(TEMPLATE).toContain('@pointerup="onPointerUp"')
    expect(TEMPLATE).toContain('@pointercancel="endDrag"')
    expect(SCRIPT).toMatch(
      /if \(result === 'next'\) next\(\)\s*else if \(result === 'prev'\) prev\(\)/,
    )
    expect(STYLE).toContain('touch-action: pan-y')
    expect(SOURCE).not.toMatch(/touchstart|touchend|@swipe|v-touch/)
  })

  it('con el menú del teléfono abierto, o en la bienvenida, no se pasa de tarjeta', () => {
    expect(SCRIPT).toMatch(
      /function onPointerDown\(event: PointerEvent\): void \{\s*if \(isWelcome\.value \|\| sharing\.value\) return/,
    )
    expect(SCRIPT).toMatch(/function onPeek\([^)]*\): void \{\s*if \(sharing\.value\) return/)
  })

  it('el final de un arrastre no cuenta como toque en la vecina', () => {
    expect(SCRIPT).toContain('if (event.timeStamp - lastDragEnd < 350) return')
  })

  it('tocar el costado pasa de pantalla: derecho en la presentación, izquierdo en el cierre', () => {
    const edge = (testid: string): string => {
      const at = TEMPLATE.indexOf(`data-testid="${testid}"`)
      expect(at, testid).toBeGreaterThan(-1)
      return TEMPLATE.slice(TEMPLATE.lastIndexOf('<button', at), TEMPLATE.indexOf('</button>', at))
    }
    const next = edge('m26-edge-next')
    expect(next).toContain('v-if="step.kind === \'presentation\'"')
    expect(next).toContain('@click="onPeek(stepIndex + 1, $event)"')
    expect(next).toContain(':aria-label="YEAR_SCREEN_COPY.nav.next"')
    const prev = edge('m26-edge-prev')
    // Su propio v-if: un v-else suelto acá ya rompió la pantalla una vez.
    expect(prev).toContain('v-if="step.kind === \'closing\'"')
    expect(prev).not.toMatch(/v-else/)
    expect(prev).toContain('@click="onPeek(stepIndex - 1, $event)"')
    expect(prev).toContain(':aria-label="YEAR_SCREEN_COPY.nav.prev"')
  })

  it('los costados van por encima de la pantalla completa, debajo de la X, y no tapan el pie del cierre', () => {
    const edgeStyle = STYLE.slice(STYLE.indexOf('&__edge {'), STYLE.indexOf('&__head {'))
    expect(edgeStyle).toMatch(/z-index: 4/)
    expect(STYLE).toMatch(/&__x--over \{[^}]*z-index: 5/)
    expect(edgeStyle).toMatch(/&--next \{[^}]*right: 0/)
    expect(edgeStyle).toMatch(
      /&--prev \{[^}]*left: 0;[^}]*bottom: calc\(136px \+ env\(safe-area-inset-bottom, 0px\)\)/,
    )
  })

  it('también se pasa con las flechas del teclado, y el oyente se saca al salir', () => {
    expect(SCRIPT).toContain("window.addEventListener('keydown', onKeydown)")
    expect(SCRIPT).toContain("window.removeEventListener('keydown', onKeydown)")
    expect(SCRIPT).toContain("event.key === 'ArrowRight'")
    expect(SCRIPT).toContain("event.key === 'ArrowLeft'")
  })

  it('un punto por tarjeta: el actual marcado, los ya compartidos en dorado, todos tocables', () => {
    expect(TEMPLATE).toContain('data-testid="m26-dot"')
    expect(TEMPLATE).toContain("'m26__dot--on': i === currentIndex")
    expect(TEMPLATE).toContain("'m26__dot--ok': isDone(i)")
    expect(TEMPLATE).toContain('@click="goTo(i + 1)"')
    expect(TEMPLATE).toContain(':aria-current="i === currentIndex ? \'step\' : undefined"')
  })

  it('la ficha «✦ +2» va adentro del botón y solo mientras la tarjeta no sumó', () => {
    const button = TEMPLATE.slice(TEMPLATE.indexOf('class="m26__go"'))
    expect(button.slice(0, button.indexOf('</button>'))).toContain(
      '<AuraPickup v-if="showPickup" :amount="pickupAmount" :got="false" />',
    )
    expect(SCRIPT).toMatch(/const showPickup = computed\(\(\) => \{[\s\S]*?return !isDone\(idx\)/)
  })

  it('al compartir la tarjeta se achica, se inclina y se aleja, y lo demás se apaga', () => {
    expect(TEMPLATE).toContain(':class="{ \'m26__mesa--sharing\': sharing }"')
    expect(STYLE).toMatch(
      /&__mesa--sharing &__slot--cur \{[^}]*transform: translateY\(-36px\) scale\(0\.66\) rotate\(-4deg\)/,
    )
    expect(STYLE).toMatch(/&__mesa--sharing &__fade \{[^}]*opacity: 0/)
    // Título, puntos y pie son los que se apagan.
    expect(TEMPLATE.match(/m26__fade/g)).toHaveLength(3)
  })

  it('con movimiento reducido nada se desliza ni se aleja', () => {
    const reduced = STYLE.slice(STYLE.indexOf('@media (prefers-reduced-motion: reduce)'))
    expect(reduced).toContain('transition: none')
    expect(reduced).toMatch(/\.m26__mesa--sharing \.m26__slot--cur \{\s*transform: none/)
  })

  it('el código es un renglón: interruptor accesible que recompone para todas', () => {
    expect(TEMPLATE).toContain('data-testid="m26-code-switch"')
    expect(TEMPLATE).toContain('role="switch"')
    expect(TEMPLATE).toContain(':aria-checked="withCode"')
    expect(TEMPLATE).toContain('setWithCode(!withCode)')
    expect(TEMPLATE).toContain('YEAR_SCREEN_COPY.codeLine.on')
    expect(TEMPLATE).toContain('YEAR_SCREEN_COPY.codeLine.off')
  })

  it('el tamaño de la tarjeta sale de CSS (contenedor), sin medir el layout', () => {
    expect(STYLE).toMatch(/&__stage \{[^}]*container-type: size/)
    expect(STYLE).toContain('@supports (width: 1cqw)')
    expect(SOURCE).not.toMatch(
      /getBoundingClientRect|offsetHeight|offsetWidth|clientHeight|clientWidth|ResizeObserver|scrollLeft/,
    )
    expect(SCRIPT).not.toContain('composeYearCard(')
  })
})

describe('Mi2026Page.vue (fuente): textos y estilo', () => {
  it('usa YEAR_SCREEN_COPY y SHARE_COPY en vez de textos sueltos', () => {
    expect(SOURCE).toContain('YEAR_SCREEN_COPY')
    expect(SOURCE).toContain('SHARE_COPY')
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

describe('Mi2026Page.vue (fuente): franja de etiquetar (sketch 062)', () => {
  it('muestra «Etiquetá o mencioná» con la cuenta de la sede de la tarjeta, arriba de Compartir', () => {
    expect(SCRIPT).toContain('tagHandle(current.value?.context?.instagramHandle ?? null)')
    expect(TEMPLATE).toContain('<ShareTagBand v-if="tagHandleOf" :handle="tagHandleOf"')
    expect(TEMPLATE.indexOf('<ShareTagBand')).toBeLessThan(
      TEMPLATE.indexOf('data-testid="m26-share"'),
    )
  })

  it('usa la forma ancha de la franja: la angosta es solo de Compartir (fase 232)', () => {
    const tag = TEMPLATE.slice(TEMPLATE.indexOf('<ShareTagBand'))
    expect(tag.slice(0, tag.indexOf('/>'))).not.toContain('compact')
  })

  it('no agrega ningún diálogo antes del menú de compartir', () => {
    expect(TEMPLATE).not.toContain('q-dialog')
  })
})
