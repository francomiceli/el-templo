import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 226, plan 14 (D-16, D-18): la pantalla de compartir de la hazaña no ofrece foto. La página
// no se monta en un test (no hay @vue/test-utils), así que se lee como texto, igual que
// `share-page-source.test.ts`, que sigue fijando lo común a todas las piezas (el interruptor del
// código, el grupo de relieves, el orden foto -> relieves -> selector).

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
}

const SOURCE = read('../../../pages/SharePage.vue')

function stripScriptComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')
}

// La plantilla y el script se separan ANTES de pelar comentarios (`accept="image/*"` parece un
// comentario de bloque).
const TEMPLATE = SOURCE.slice(0, SOURCE.indexOf('<script')).replace(/<!--[\s\S]*?-->/g, '')
const SCRIPT = stripScriptComments(
  SOURCE.slice(SOURCE.indexOf('<script'), SOURCE.indexOf('</script>')),
)

/** La etiqueta de apertura (hasta su `>`) del elemento que contiene `needle`. */
function openingTagOf(needle: string): string {
  const at = TEMPLATE.indexOf(needle)
  expect(at, `no se encontró ${needle}`).toBeGreaterThan(-1)
  const start = Math.max(
    TEMPLATE.lastIndexOf('<button', at),
    TEMPLATE.lastIndexOf('<div', at),
    TEMPLATE.lastIndexOf('<input', at),
  )
  return TEMPLATE.slice(start, TEMPLATE.indexOf('>', at))
}

describe('SharePage.vue: la hazaña no lleva foto', () => {
  it('allowsPhoto sale de la pieza pendiente: es falso solo para la hazaña', () => {
    expect(SCRIPT).toMatch(
      /const allowsPhoto = computed\(\(\) => piece\?\.key\.kind !== 'achievement'\)/,
    )
  })

  it('el chip de agregar o cambiar la foto va bajo allowsPhoto', () => {
    expect(openingTagOf('data-testid="share-photo"')).toContain('v-if="allowsPhoto"')
  })

  it('el chip de quitar la foto va bajo allowsPhoto y sigue pidiendo que haya foto', () => {
    expect(openingTagOf('data-testid="share-remove-photo"')).toContain(
      'v-if="allowsPhoto && photoState.photo.value"',
    )
  })

  it('el selector de cámara o galería y el input de archivos van bajo allowsPhoto', () => {
    expect(TEMPLATE).toContain('v-if="allowsPhoto && pickerOpen && photoState.isNative"')
    expect(openingTagOf('ref="fileInput"')).toContain('allowsPhoto && !photoState.isNative')
  })

  it('allowsPhoto se usa en exactamente esos cuatro lugares de la plantilla', () => {
    expect(TEMPLATE.match(/allowsPhoto/g)).toHaveLength(4)
  })

  it('el interruptor del código y el grupo de relieves NO dependen de allowsPhoto', () => {
    const codeSwitch = openingTagOf('data-testid="share-code-switch"')
    expect(codeSwitch).toContain('v-if="context?.code"')
    expect(codeSwitch).not.toContain('allowsPhoto')
    const reliefStart = TEMPLATE.indexOf('SHARE_COPY.reliefGroup')
    const reliefGroup = TEMPLATE.slice(
      TEMPLATE.lastIndexOf('<div', reliefStart),
      TEMPLATE.indexOf('@click="chooseRelief(id)"'),
    )
    expect(reliefGroup).toContain('v-if="!photoState.photo.value"')
    expect(reliefGroup).not.toContain('allowsPhoto')
  })

  it('el layout y el compositor siguen recibiendo la foto: la hazaña la ignora ahí, no en la página', () => {
    expect(SCRIPT).toContain('photo: photoState.photo.value')
    expect(SCRIPT).toMatch(/watch\(\s*\[\s*photoState\.photo\s*,\s*withCode\s*,\s*relief\s*\]/)
  })
})

describe('SharePage.vue: el Aura de compartir sale del servidor (D-18)', () => {
  it('el +N sale del contexto (auraOffer), sin números escritos en la página', () => {
    expect(SCRIPT).toContain('context.value?.auraOffer')
    expect(SCRIPT).toMatch(/const pickupAmount = computed\(\(\) => offer\.value \?\? 0\)/)
    expect(TEMPLATE).toContain(':amount="pickupAmount"')
    expect(TEMPLATE).not.toMatch(/\+\s*\d/)
    expect(SCRIPT).not.toMatch(/['"`]\+\s*\d/)
    expect(SCRIPT).not.toMatch(/auraPerShare|SHARE_PIECE_AURA/)
  })

  it('la oferta no depende de la clase de pieza: el mismo cálculo para la hazaña y las demás', () => {
    const offerLine = SCRIPT.slice(
      SCRIPT.indexOf('const offer ='),
      SCRIPT.indexOf('const showPickup'),
    )
    expect(offerLine).not.toMatch(/achievement|allowsPhoto|key\.kind/)
  })
})
