import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 223, plan 14 (T-223-59 a T-223-63): el splash no se puede montar en un test (no hay
// @vue/test-utils y no se instala), así que se lee como texto. Lo que fija: se manda `presented` al
// mostrar, la imagen sale del generador único, la URL de objeto se suelta, nada mide el layout, el
// splash solo baja SU pop-up (nunca `reset()`) y los textos del servidor no se tratan como marcado.

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
}

const SOURCE = read('../components/SharePieceSplash.vue')

function stripScriptComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')
}

const TEMPLATE = SOURCE.slice(0, SOURCE.indexOf('<script')).replace(/<!--[\s\S]*?-->/g, '')
const SCRIPT = stripScriptComments(
  SOURCE.slice(SOURCE.indexOf('<script'), SOURCE.indexOf('</script>')),
)

/** Cuerpo de una función del script, desde su cabecera hasta la siguiente marca. */
function between(from: string, to: string): string {
  const start = SCRIPT.indexOf(from)
  expect(start).toBeGreaterThanOrEqual(0)
  return SCRIPT.slice(start, SCRIPT.indexOf(to, start))
}

describe('SharePieceSplash.vue (fuente)', () => {
  it('manda "presented" al mostrar (con reintento), una sola vez y sin esperarlo', () => {
    expect(SCRIPT.match(/void sendPresented\(/g) ?? []).toHaveLength(1)
    // En `prepare`, después de abrir el diálogo; no al pedir el contexto ni al cerrar.
    const prepare = between('async function prepare', 'watch(')
    expect(prepare.indexOf('show.value = true')).toBeGreaterThan(0)
    expect(prepare.indexOf('markPresented(key)')).toBeGreaterThan(
      prepare.indexOf('show.value = true'),
    )
    expect(prepare.indexOf('markPresented(key)')).toBeLessThan(prepare.indexOf('catch'))
    const dismiss = between('function onDismiss', 'function onHide')
    expect(dismiss).not.toContain('markPresented')
    expect(dismiss).not.toContain('sendPresented')
  })

  it('arma la imagen con el contexto del servidor y el generador único', () => {
    expect(SCRIPT).toContain('fetchShareContext(')
    expect(SCRIPT).toContain('composePiece(')
    expect(SCRIPT).toContain('buildPieceSpec(')
    expect(SCRIPT).toContain('context.eligible')
  })

  it('si no se puede preparar no se muestra: registra el error, marca presentada y baja el pop-up', () => {
    const omit = between('function omit', 'async function buildImage')
    expect(omit).toContain('log.error(')
    expect(omit).toContain('markPresented(key)')
    expect(omit).toContain('avisosStore.clearPrompt()')
    expect(SCRIPT).toContain('withTimeout(')
  })

  it('"Compartir" abre la pantalla Compartir con esa pieza', () => {
    const share = between('function onShare', 'function onDismiss')
    expect(share).toContain('pieceStore.open(')
    expect(share).toContain("name: 'compartir'")
    expect(share).toContain('compact: false')
  })

  it('libera la URL de objeto al cerrar y al desmontar', () => {
    expect(SCRIPT).toContain('URL.revokeObjectURL')
    expect(SCRIPT).toContain('URL.createObjectURL')
    expect(TEMPLATE).toContain('@hide="onHide"')
    expect(between('function onHide', 'onBeforeUnmount')).toContain('releaseImage()')
    expect(SCRIPT).toMatch(/onBeforeUnmount\(\(\) => \{[\s\S]*releaseImage\(\)[\s\S]*\}\)/)
  })

  it('atiende cada pieza una sola vez y descarta lo que llega tarde', () => {
    expect(SCRIPT).toContain('handledId === id')
    expect(SCRIPT).toContain('myTurn !== turn')
    expect(SCRIPT).toContain('disposed')
  })

  it('solo baja su propio pop-up: clearPrompt, nunca reset de avisos, y no reporta eventos de avisos', () => {
    expect(SCRIPT).toContain('clearPrompt(')
    expect(SCRIPT).not.toContain('avisosStore.reset(')
    expect(SCRIPT).not.toContain('reportEvent')
    expect(SCRIPT).not.toContain('reportDismissed')
    expect(SCRIPT).not.toContain('reportClicked')
    // Al desmontar no toca otro pop-up que no sea el suyo.
    expect(SCRIPT).toContain('if (avisosStore.isSharePiece) avisosStore.clearPrompt()')
  })

  it('al cerrar con "Ahora no" el pop-up sigue marcado en el store (no se encadena el de dirección)', () => {
    expect(between('function onDismiss', 'function onHide')).not.toContain('clearPrompt')
    expect(between('function onHide', 'onBeforeUnmount')).not.toContain('clearPrompt')
  })

  it('no mide el layout con JavaScript', () => {
    expect(SOURCE).not.toMatch(
      /getBoundingClientRect|offsetHeight|offsetWidth|clientHeight|ResizeObserver/,
    )
  })

  it('los textos del servidor van como texto, nunca como marcado', () => {
    expect(TEMPLATE).not.toContain('v-html')
    expect(TEMPLATE).toContain('{{ titleText }}')
    expect(TEMPLATE).toContain('{{ subtitleText }}')
  })

  it('los botones y el indicador de Aura usan los textos y el componente de la fase', () => {
    expect(TEMPLATE).toContain('SHARE_COPY.splashCta')
    expect(TEMPLATE).toContain('SHARE_COPY.splashDismiss')
    expect(TEMPLATE).toContain('<AuraPickup')
    expect(TEMPLATE).toContain('v-if="auraOffer > 0"')
  })

  it('es un diálogo a pantalla completa y respeta las áreas seguras', () => {
    expect(TEMPLATE).toContain('maximized')
    expect(SOURCE).toContain('env(safe-area-inset-top')
    expect(SOURCE).toContain('env(safe-area-inset-bottom')
  })

  it('no usa palabras prohibidas ni console', () => {
    expect(SOURCE).not.toMatch(/wrapped|ranking|promo/i)
    expect(TEMPLATE).not.toMatch(/\bclase/i)
    expect(SOURCE).not.toMatch(/console\./)
  })
})
