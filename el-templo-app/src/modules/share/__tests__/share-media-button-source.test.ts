import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 232, plan 04 (D-01, D-09): «Poné tu foto o video», la cámara y «Cambiar». No hay
// @vue/test-utils (no se instala): se lee la fuente como texto.

const SOURCE = readFileSync(
  fileURLToPath(new URL('../components/ShareMediaButton.vue', import.meta.url)),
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

/** El bloque entre llaves que empieza en `needle`, con sus llaves anidadas. */
function blockAt(code: string, needle: string): string {
  const at = code.indexOf(needle)
  expect(at, `no se encontró ${needle}`).toBeGreaterThan(-1)
  let depth = 0
  for (let i = code.indexOf('{', at); i < code.length; i++) {
    if (code[i] === '{') depth++
    if (code[i] === '}' && --depth === 0) return code.slice(at, i + 1)
  }
  return code.slice(at)
}

/** El contenido del menú de ese tipo (desde su `v-if` hasta el cierre del div). */
function menu(kind: 'camera' | 'old'): string {
  const at = TEMPLATE.indexOf(`v-if="menu === '${kind}'"`)
  expect(at, `no se encontró el menú ${kind}`).toBeGreaterThan(-1)
  return TEMPLATE.slice(at, TEMPLATE.indexOf('</div>', at))
}

describe('ShareMediaButton.vue (fuente): textos', () => {
  it('no hay textos escritos a mano', () => {
    expect(TEMPLATE).not.toMatch(/Poné|Sacar|Grabar|Elegir|Cambiar|Hasta 30|Abrir la cámara/)
    expect(TEMPLATE).not.toContain('v-html')
  })

  it('con mode="photo" dice «Poné tu foto», y si no «Poné tu foto o video»', () => {
    expect(TEMPLATE).toContain("mode === 'photo' ? SHARE_COPY.addPhoto : SHARE_COPY.addMedia")
  })

  it('sin cámara no hay mitad de cámara', () => {
    const cam = TEMPLATE.slice(TEMPLATE.lastIndexOf('<button', TEMPLATE.indexOf('media__cam')))
    expect(cam.slice(0, cam.indexOf('>'))).toContain('v-if="camera"')
    expect(cam.slice(0, cam.indexOf('</button>'))).toContain(':aria-label="SHARE_COPY.openCamera"')
  })
})

describe('ShareMediaButton.vue (fuente): los menús', () => {
  it('la cámara ofrece «Sacar una foto» y, solo con video, «Grabar un video / Hasta 30 segundos»', () => {
    const camera = menu('camera')
    expect(camera).toContain('SHARE_COPY.fromCamera')
    expect(camera).toContain("choose('take-photo')")
    const record = camera.slice(camera.indexOf('v-if="video"'))
    expect(record).toContain('SHARE_COPY.recordVideo')
    expect(record).toContain('SHARE_COPY.videoHint')
    expect(record).toContain("choose('record')")
    expect(camera.indexOf('SHARE_COPY.fromCamera')).toBeLessThan(camera.indexOf('v-if="video"'))
  })

  it('en una app vieja se elige entre los dos caminos de antes', () => {
    const old = menu('old')
    expect(old).toContain('SHARE_COPY.pickPhotoOld')
    expect(old).toContain('SHARE_COPY.pickVideoOld')
    expect(old).toContain("choose('old-photo')")
    expect(old).toContain("choose('old-video')")
  })

  it('tocar el botón: con legacy abre ese menú, sin legacy pide la galería única', () => {
    const main = blockAt(SCRIPT, 'function onMain(')
    expect(main).toContain('props.legacy')
    expect(main).toContain('openOld()')
    expect(main).toContain("emit('library')")
    const old = blockAt(SCRIPT, 'function openOld(')
    expect(old).toContain("toggle('old')")
    // Sin video no hay nada que elegir: va derecho a la galería de fotos.
    expect(old).toContain("emit('old-photo')")
    expect(SCRIPT).toContain('defineExpose({ openOld })')
  })

  it('se cierran al elegir, al tocar afuera y con Escape, y se sueltan las escuchas', () => {
    expect(blockAt(SCRIPT, 'function choose(')).toContain('menu.value = null')
    expect(TEMPLATE).toMatch(/class="media__veil"[^>]*@click="menu = null"/)
    expect(SCRIPT).toContain("event.key === 'Escape'")
    for (const name of ['keydown', 'pointerdown']) {
      expect(SCRIPT).toContain(`addEventListener('${name}'`)
      expect(SCRIPT).toContain(`removeEventListener('${name}'`)
    }
    expect(SCRIPT).not.toContain('onUnmounted')
  })

  it('el botón que abre un menú lleva aria-expanded', () => {
    expect(TEMPLATE.match(/:aria-expanded=/g)).toHaveLength(3)
  })

  it('sin q-menu ni diálogos: quedarían detrás de Compartir', () => {
    expect(TEMPLATE).not.toMatch(/q-menu|q-dialog|q-popup/)
  })
})

describe('ShareMediaButton.vue (fuente): «Cambiar»', () => {
  it('es el mismo botón en su otra forma, así el menú de la app vieja es uno solo', () => {
    expect(TEMPLATE).toContain('v-if="change"')
    expect(TEMPLATE).toContain('SHARE_COPY.changeMedia')
    expect(TEMPLATE.match(/menu === 'old'"/g)).toHaveLength(1)
  })
})

describe('ShareMediaButton.vue (fuente): medidas y movimiento', () => {
  it('las animaciones viven dentro de prefers-reduced-motion: no-preference', () => {
    const motion = blockAt(STYLE, '@media (prefers-reduced-motion: no-preference)')
    const outside = STYLE.replace(motion, '')
    expect(outside).not.toMatch(/animation|@keyframes|transition/)
    expect(motion).toContain('0.42s')
    expect(motion).toMatch(/animation: media-pulse 1\.5s 0\.7s ease-out 3/)
    expect(motion).toContain('.media--intro')
  })

  it('70 px de alto, borde blanco de 3 px y en una app chica letra y cámara más chicas', () => {
    expect(STYLE).toContain('height: 70px')
    expect(STYLE).toContain('border: 3px solid #fff')
    expect(STYLE).toContain('top: max(112px, 25%)')
    const small = blockAt(STYLE, '@media (max-width: 374px)')
    expect(small).toContain('font-size: 15.5px')
    expect(small).toContain('width: 58px')
  })

  it('en una hazaña va arriba de todo, corrido para no pisar «Cerrar»', () => {
    const top = blockAt(STYLE, '.media--top')
    expect(top).toContain('top: 8px')
    expect(top).toContain('left: calc(50% + 30px)')
    expect(top).toContain('height: 58px')
  })

  it('paleta cálida, sin azules', () => {
    expect(STYLE).toContain('#a8481f')
    expect(STYLE).toContain('#7c3214')
    expect(STYLE).not.toMatch(/blue/i)
  })
})
