import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 223, plan 12 (T-223-50 a T-223-54): la pantalla de compartir no se puede montar en un test
// (no hay @vue/test-utils y no se instala), así que se lee como texto, igual que los demás tests de
// fuente de la app. Lo que fija: la única salida es `runShare`, la pieza se arma con el generador
// único, el tamaño sale solo de CSS, la foto y la URL de objeto se sueltan al salir, y no hay
// atajos a redes sociales.

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
}

const SOURCE = read('../../../pages/SharePage.vue')
const ROUTES = read('../../../router/routes.ts')

function stripScriptComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')
}

// La plantilla y el script se separan ANTES de pelar comentarios: `accept="image/*"` de la plantilla
// parece el inicio de un comentario de bloque.
const TEMPLATE = SOURCE.slice(0, SOURCE.indexOf('<script')).replace(/<!--[\s\S]*?-->/g, '')
const SCRIPT = stripScriptComments(
  SOURCE.slice(SOURCE.indexOf('<script'), SOURCE.indexOf('</script>')),
)

describe('SharePage.vue (fuente)', () => {
  it('el único manejador de Compartir pasa por runShare', () => {
    expect(SCRIPT).toContain('runShare(')
    expect(SCRIPT.match(/runShare\(/g)).toHaveLength(1)
    expect(TEMPLATE).toContain('@click="onShare"')
  })

  it('arma la pieza con composePieceCard y buildPieceSpec, y el aviso sale de tagHint', () => {
    expect(SCRIPT).toContain('composePieceCard(pieceCardOf(spec), spec.invite')
    expect(SCRIPT).toContain('buildPieceSpec(')
    expect(SCRIPT).toContain('tagHint(')
  })

  it('ya no usa el generador de la 223 ni le pasa el género del alumno (225.1)', () => {
    expect(SOURCE).not.toContain("compose-piece'")
    expect(SOURCE).not.toMatch(/gender/i)
  })

  it('el fondo sin foto es el relieve por defecto, pasado al generador', () => {
    expect(SCRIPT).toContain('relief: DEFAULT_PIECE_RELIEF')
    expect(SCRIPT).toContain("from 'src/modules/share/piece-card-layout'")
  })

  it('vuelve a armar la imagen solo al cambiar la foto o el interruptor', () => {
    expect(SCRIPT).toMatch(/watch\(\s*\[\s*photoState\.photo\s*,\s*withCode\s*\]/)
  })

  it('el interruptor del código es un switch accesible', () => {
    expect(TEMPLATE).toContain('role="switch"')
    expect(TEMPLATE).toContain(':aria-checked="withCode"')
  })

  it('suelta la URL de objeto, la foto y la pieza pendiente al salir', () => {
    expect(SCRIPT).toContain('URL.revokeObjectURL')
    expect(SCRIPT).toContain('URL.createObjectURL')
    expect(SCRIPT).toMatch(/onBeforeUnmount\(\(\) => \{[\s\S]*photoState\.cleanup\(\)[\s\S]*\}\)/)
    expect(SCRIPT).toMatch(/onBeforeUnmount\(\(\) => \{[\s\S]*releaseImageUrl\(\)[\s\S]*\}\)/)
    expect(SCRIPT).toMatch(/onBeforeUnmount\(\(\) => \{[\s\S]*pieceStore\.clear\(\)[\s\S]*\}\)/)
  })

  it('descarta lo que llega tarde: armados viejos y todo lo posterior al desmontaje', () => {
    expect(SCRIPT).toContain('myTurn !== turn')
    expect(SCRIPT).toContain('disposed')
  })

  it('un doble toque no entra dos veces: sharing se pone antes de la primera espera', () => {
    const body = SCRIPT.slice(SCRIPT.indexOf('async function onShare'))
    expect(body.indexOf('sharing.value = true')).toBeGreaterThan(-1)
    expect(body.indexOf('sharing.value = true')).toBeLessThan(body.indexOf('await '))
    expect(body).toMatch(/sharing\.value[^)]*\)\s*return/)
  })

  it('el link no se pierde: el resultado downloaded lo copia', () => {
    expect(SCRIPT).toContain('copyWithFallback(')
    expect(SCRIPT).toContain("outcome.kind === 'downloaded'")
    expect(SCRIPT).toContain("outcome.kind === 'failed'")
  })

  it('no mide el layout con JavaScript (cuelga iOS en bucle)', () => {
    expect(SOURCE).not.toMatch(
      /getBoundingClientRect|offsetHeight|offsetWidth|clientHeight|ResizeObserver/,
    )
  })

  it('no abre redes sociales ni llama al menú del teléfono por su cuenta', () => {
    expect(SOURCE).not.toMatch(/instagram:\/\/|whatsapp:\/\/|Share\.share|navigator\.share/)
    expect(SOURCE).not.toContain('@capacitor/share')
  })

  it('no usa toasts ni menús flotantes (quedarían detrás de esta pantalla)', () => {
    expect(SCRIPT).not.toContain('$q.notify')
    expect(TEMPLATE).not.toContain('<q-menu')
  })

  it('no tiene botones por canal', () => {
    expect(TEMPLATE).not.toMatch(/Instagram|WhatsApp/i)
  })

  it('no usa palabras prohibidas en textos para alumnos', () => {
    expect(SOURCE).not.toMatch(/wrapped|ranking|promo/i)
    expect(TEMPLATE).not.toMatch(/\bclase/i)
  })

  it('respeta las áreas seguras del teléfono', () => {
    expect(SOURCE).toContain('env(safe-area-inset-top')
    expect(SOURCE).toContain('env(safe-area-inset-bottom')
  })

  it('no loguea la foto ni usa console', () => {
    expect(SOURCE).not.toMatch(/console\./)
    expect(SCRIPT).not.toMatch(/log\.\w+\([^)]*photo/)
  })
})

describe('SharePage.vue: compartir solo el link cuando la imagen falla', () => {
  const FAIL_BLOCK = TEMPLATE.slice(TEMPLATE.indexOf('v-else-if="composeFailed"'))

  it('el botón vive en el estado de error de la imagen y solo si hay link', () => {
    expect(FAIL_BLOCK).toContain('data-testid="share-link-only"')
    expect(FAIL_BLOCK).toContain('v-if="context?.shareUrl"')
    expect(FAIL_BLOCK).toContain('@click="onShareLink"')
    expect(FAIL_BLOCK).toContain('SHARE_COPY.shareLinkOnly')
  })

  it('sale por runShareLink (mismo evento que el botón normal) y arma el texto con shareText', () => {
    expect(SCRIPT.match(/runShareLink\(/g)).toHaveLength(1)
    expect(SCRIPT).toMatch(
      /onShareLink[\s\S]*shareText\(piece\.content\.messageLead, ctx\.shareUrl\)/,
    )
  })

  it('no abre otro camino al menú del teléfono', () => {
    expect(SCRIPT).not.toContain('Share.share')
    expect(SCRIPT).not.toContain('navigator.share')
  })
})

describe('ruta compartir', () => {
  it('está registrada con nombre y apunta a SharePage', () => {
    expect(ROUTES).toContain("name: 'compartir'")
    expect(ROUTES).toContain("path: 'compartir'")
    expect(ROUTES).toContain('pages/SharePage.vue')
  })
})
