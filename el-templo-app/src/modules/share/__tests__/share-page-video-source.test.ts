import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 229, plan 09: la pantalla de Compartir con video, leída como texto (no se monta en un test).
// Fija que todo pasa por el composable, que el video sale por su rama propia y que la espera es un
// panel dentro de la página (sin diálogos ni medir layout).

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
}

const SOURCE = read('../../../pages/SharePage.vue')
const COPY = read('../share-copy.ts')

function stripScriptComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')
}

const TEMPLATE = SOURCE.slice(0, SOURCE.indexOf('<script')).replace(/<!--[\s\S]*?-->/g, '')
const SCRIPT = stripScriptComments(
  SOURCE.slice(SOURCE.indexOf('<script'), SOURCE.indexOf('</script>')),
)
const ON_SHARE = SCRIPT.slice(
  SCRIPT.indexOf('async function onShare('),
  SCRIPT.indexOf('async function onShareLink'),
)

describe('SharePage.vue con video (fuente)', () => {
  it('todo pasa por el composable: la página no toca el plugin ni los plugins de Capacitor', () => {
    expect(SCRIPT).toContain('useShareVideo(')
    expect(SCRIPT).toContain('composePieceSticker(')
    expect(SCRIPT).toContain('runShareVideo(')
    expect(SOURCE).not.toMatch(
      /TemploVideo|registerPlugin|@capacitor\/filesystem|@capacitor\/camera/,
    )
  })

  it('el botón del video depende de que sea nativo y del tipo de pieza', () => {
    expect(TEMPLATE).toMatch(/data-testid="share-video"/)
    expect(TEMPLATE).toContain('v-if="allowsVideoHere"')
    expect(SCRIPT).toMatch(/const allowsVideoHere = computed\([\s\S]*videoState\.supported/)
    expect(SCRIPT).toMatch(
      /const allowsVideoHere = computed\([\s\S]*allowsVideo\(piece\.key\.kind\)/,
    )
  })

  it('existen los data-testid del video', () => {
    for (const id of [
      'share-video',
      'share-video-record',
      'share-video-gallery',
      'share-remove-video',
      'share-video-badge',
      'share-video-building',
      'share-video-cancel',
    ]) {
      expect(TEMPLATE).toContain(`data-testid="${id}"`)
    }
  })

  it('el panel de espera avisa con role status y «Cancelar» cancela el armado', () => {
    const panel = TEMPLATE.slice(TEMPLATE.indexOf('data-testid="share-video-building"') - 300)
    expect(panel.slice(0, 600)).toContain('role="status"')
    expect(TEMPLATE).toMatch(
      /data-testid="share-video-cancel"[\s\S]{0,200}cancelBuild\(\)|cancelBuild\(\)[\s\S]{0,200}data-testid="share-video-cancel"/,
    )
  })

  it('al salir se cancela y se borra la caché', () => {
    expect(SCRIPT).toMatch(/onBeforeUnmount\(\(\) => \{[\s\S]*videoState\.cleanup\(\)[\s\S]*\}\)/)
  })

  it('onShare: sticker, luego armado, luego menú; runShare sigue una sola vez', () => {
    const sticker = ON_SHARE.indexOf('composePieceSticker(')
    const build = ON_SHARE.indexOf('videoState.build(')
    const send = ON_SHARE.indexOf('runShareVideo(')
    expect(sticker).toBeGreaterThan(-1)
    expect(build).toBeGreaterThan(sticker)
    expect(send).toBeGreaterThan(build)
    expect(SCRIPT.match(/runShare\(/g)).toHaveLength(1)
    expect(SCRIPT.match(/runShareVideo\(/g)).toHaveLength(1)
  })

  it('un doble toque no arma dos videos: sharing se prende antes de la primera espera', () => {
    expect(ON_SHARE.indexOf('sharing.value = true')).toBeLessThan(ON_SHARE.indexOf('await '))
  })

  it('el cuadro del video entra como foto y el video y la foto son excluyentes', () => {
    expect(SCRIPT).toContain('photoState.photo.value ?? videoState.poster.value')
    expect(SCRIPT).toMatch(/watch\(\s*videoState\.poster/)
    expect(SCRIPT).toContain('photoState.clear()')
    expect(SCRIPT).toContain('videoState.clear()')
  })

  it('los textos del video salen de SHARE_COPY y existen en share-copy.ts', () => {
    const used = new Set(SOURCE.match(/SHARE_COPY\.(?:video\w+|addVideo|changeVideo|removeVideo)/g))
    expect(used.size).toBeGreaterThan(6)
    for (const key of used) {
      const name = key.replace('SHARE_COPY.', '')
      expect(COPY).toMatch(new RegExp(`\\b${name}:`))
    }
    expect(TEMPLATE).not.toMatch(/Poné tu video|Grabar|Armando tu video|Sacar video/)
  })

  it('sin diálogos, toasts, medición de layout ni v-html', () => {
    expect(TEMPLATE).not.toContain('q-dialog')
    expect(SCRIPT).not.toContain('$q.notify')
    expect(SOURCE).not.toMatch(/getBoundingClientRect|offsetWidth|v-html/)
  })

  it('la barra de avance respeta prefers-reduced-motion', () => {
    expect(SOURCE).toContain('prefers-reduced-motion')
  })
})
