import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 232, plan 04 (D-02): la pieza que se desliza. No hay @vue/test-utils (no se instala): se lee
// la fuente como texto, igual que `share-tag-band-source.test.ts`.

const SOURCE = readFileSync(
  fileURLToPath(new URL('../components/PieceRail.vue', import.meta.url)),
  'utf8',
)

function stripScriptComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')
}

const TEMPLATE = SOURCE.slice(0, SOURCE.indexOf('<script')).replace(/<!--[\s\S]*?-->/g, '')
const SCRIPT = stripScriptComments(
  SOURCE.slice(SOURCE.indexOf('<script'), SOURCE.indexOf('</script>')),
)
const STYLE = SOURCE.slice(SOURCE.indexOf('<style'))

/** La etiqueta de apertura del `<button>` que contiene `needle`. */
function buttonWith(needle: string): string {
  const at = TEMPLATE.indexOf(needle)
  expect(at, `no se encontró ${needle}`).toBeGreaterThan(-1)
  const start = TEMPLATE.lastIndexOf('<button', at)
  return TEMPLATE.slice(start, TEMPLATE.indexOf('</button>', start))
}

function body(name: string): string {
  const at = SCRIPT.indexOf(`function ${name}(`)
  expect(at, `no se encontró ${name}`).toBeGreaterThan(-1)
  return SCRIPT.slice(at, SCRIPT.indexOf('\n}', at))
}

describe('PieceRail.vue (fuente): el gesto', () => {
  it('decide con swipeIntent y resuelve con resolveSwipe', () => {
    expect(SCRIPT).toContain("from '../swipe'")
    expect(body('onPointerMove')).toContain('swipeIntent(dx, dy)')
    expect(body('onPointerUp')).toContain('resolveSwipe(')
  })

  it('trata pointercancel y sigue al dedo con --drag', () => {
    expect(TEMPLATE).toContain('@pointercancel="endDrag"')
    expect(TEMPLATE).toContain("'--drag'")
    expect(TEMPLATE).toContain("'--i'")
  })

  it('no mide el layout: solo CSS y las coordenadas del puntero', () => {
    expect(SOURCE).not.toMatch(
      /getBoundingClientRect|offset(Left|Top|Width|Height|Parent)|client(Width|Height)|scroll(Left|Top|Width|Into)|ResizeObserver/,
    )
  })

  it('el navegador se queda con el desplazamiento vertical', () => {
    expect(STYLE).toContain('touch-action: pan-y')
  })

  it('el tamaño sale de unidades de contenedor, con respaldo para iOS 15', () => {
    expect(STYLE).toContain('container-type: size')
    expect(STYLE).toContain('--w: min(100vw, (100vh - 200px) * 9 / 16)')
    const supports = STYLE.slice(STYLE.indexOf('@supports (width: 1cqw)'))
    expect(supports).toContain('--w: min(100cqw, 100cqh * 9 / 16)')
  })

  it('sin transición con el dedo apoyado ni con movimiento reducido', () => {
    const drag = STYLE.slice(STYLE.indexOf('&--drag'))
    expect(drag.slice(0, drag.indexOf('}'))).toContain('transition: none')
    const reduced = STYLE.slice(STYLE.indexOf('prefers-reduced-motion: reduce'))
    expect(reduced).toContain('.rail__track')
    expect(reduced).toContain('transition: none')
  })
})

describe('PieceRail.vue (fuente): sin deslizar', () => {
  it('responde a la flecha izquierda y a la derecha, y suelta la escucha al salir', () => {
    const keys = body('onKeydown')
    expect(keys).toContain("'ArrowLeft'")
    expect(keys).toContain("'ArrowRight'")
    expect(SCRIPT).toContain("addEventListener('keydown', onKeydown)")
    expect(SCRIPT).toContain("removeEventListener('keydown', onKeydown)")
    expect(SCRIPT).not.toContain('onUnmounted')
  })

  it('tiene «Fondo anterior» y «Fondo siguiente» con texto, que se ven al recibir foco', () => {
    expect(TEMPLATE).toContain('{{ SHARE_COPY.slidePrev }}')
    expect(TEMPLATE).toContain('{{ SHARE_COPY.slideNext }}')
    const nav = STYLE.slice(STYLE.indexOf('&__nav'))
    expect(nav).toContain('clip-path: inset(50%)')
    const focus = nav.slice(nav.indexOf('&:focus'))
    expect(focus).toContain('clip-path: none')
    expect(focus).toContain('height: 48px')
  })

  it('dice el nombre del fondo con aria-live', () => {
    expect(TEMPLATE).toMatch(/aria-live="polite">\s*\{\{ slides\[index\]\?\.name \}\}/)
  })

  it('locked corta los gestos, las teclas, los botones y el código', () => {
    expect(body('onPointerDown')).toContain('props.locked')
    expect(body('onKeydown')).toContain('props.locked')
    expect(body('go')).toContain('props.locked')
    expect(buttonWith('SHARE_COPY.slidePrev')).toContain(':disabled="locked || index <= 0"')
    expect(buttonWith('SHARE_COPY.slideNext')).toContain(
      ':disabled="locked || index >= slides.length - 1"',
    )
    expect(buttonWith('role="switch"')).toContain(':disabled="locked"')
  })

  it('tocar una vecina pasa a esa', () => {
    const peek = buttonWith('class="rail__peek"')
    expect(peek).toContain('Math.abs(i - index) === 1')
    expect(peek).toContain('tabindex="-1"')
    expect(peek).toContain('go(i > index ? 1 : -1, $event)')
  })
})

describe('PieceRail.vue (fuente): lo que va sobre la pieza', () => {
  it('el botón del código es un switch accesible, solo en la pieza que se ve', () => {
    const code = buttonWith('role="switch"')
    expect(code).toContain('v-if="codeToggle && i === index"')
    expect(code).toContain(':aria-checked="codeVisible"')
    expect(code).toContain(':aria-label="SHARE_COPY.showCode"')
    expect(code).toContain('@click="onCode"')
  })

  it('un arrastre no abre nada: el toque que llega pegado no cuenta', () => {
    for (const name of ['onCode', 'go']) expect(body(name)).toContain('endedByDrag(')
  })

  it('la marca de video va solo en la pieza propia, a 68 px de arriba', () => {
    expect(TEMPLATE).toContain('v-if="duration && slide.id === \'own\'"')
    expect(TEMPLATE).toContain('data-testid="share-video-badge"')
    const badge = STYLE.slice(STYLE.indexOf('&__dur'))
    expect(badge.slice(0, badge.indexOf('}'))).toContain('top: 68px')
  })

  it('dim oscurece la mitad de arriba solo en pantalla', () => {
    expect(TEMPLATE).toContain('v-if="dim"')
    expect(STYLE).toContain('linear-gradient(#14100d8c 55%, #14100d00)')
  })

  it('mientras falta la imagen hay un spinner', () => {
    expect(TEMPLATE).toContain('<q-spinner')
  })

  it('lo que va encima entra por el slot, sin textos escritos a mano ni v-html', () => {
    expect(TEMPLATE).toContain('<slot />')
    expect(TEMPLATE).not.toContain('v-html')
    expect(TEMPLATE).not.toMatch(/Fondo (anterior|siguiente)|Mostrar mi código/)
  })
})
