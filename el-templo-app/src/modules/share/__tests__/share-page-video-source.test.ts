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
const MEDIA_BUTTON = read('../components/ShareMediaButton.vue')
const NOTICE_CARD = read('../components/ShareNoticeCard.vue')
const RAIL = read('../components/PieceRail.vue')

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

  it('el video depende de que sea nativo y del tipo de pieza', () => {
    expect(TEMPLATE).toContain(':video="allowsVideoHere"')
    expect(TEMPLATE).toContain(":mode=\"allowsVideoHere ? 'media' : 'photo'\"")
    expect(SCRIPT).toMatch(/const allowsVideoHere = computed\([\s\S]*videoState\.supported/)
    expect(SCRIPT).toMatch(
      /const allowsVideoHere = computed\([\s\S]*allowsVideo\(piece\.key\.kind\)/,
    )
  })

  it('existen los data-testid del video', () => {
    expect(MEDIA_BUTTON).toContain('data-testid="share-video-record"')
    expect(MEDIA_BUTTON).toContain('data-testid="share-old-video"')
    expect(RAIL).toContain('data-testid="share-video-badge"')
    expect(NOTICE_CARD).toContain("'share-video-building'")
    expect(NOTICE_CARD).toContain('data-testid="share-video-cancel"')
  })

  it('mientras arma avisa con role status y «Cancelar» cancela el armado', () => {
    expect(NOTICE_CARD).toContain(`:role="building ? 'status' : 'alert'"`)
    expect(NOTICE_CARD).toContain('@click="emit(\'cancel\')"')
    expect(TEMPLATE).toContain('@cancel="videoState.cancelBuild()"')
    expect(SCRIPT).toMatch(/videoState\.building\.value\) \{[\s\S]{0,200}building: true/)
    // El mismo botón de compartir muestra el avance.
    expect(TEMPLATE).toContain('{{ SHARE_COPY.buildingShort }} {{ videoState.percent.value }}%')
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
    expect(SCRIPT).toMatch(/watch\(ownImage/)
    expect(SCRIPT).toContain('photoState.clear()')
    expect(SCRIPT).toContain('videoState.clear()')
  })

  it('los textos del video salen de SHARE_COPY y existen en share-copy.ts', () => {
    const all = [SOURCE, MEDIA_BUTTON, NOTICE_CARD].join('\n')
    for (const name of [
      'videoBuilding',
      'videoBuildingHint',
      'videoCancel',
      'videoHint',
      'videoFailed',
      'videoShareFailed',
      'recordVideo',
      'pickVideoOld',
      'ownVideo',
    ]) {
      expect(all).toContain(`SHARE_COPY.${name}`)
      expect(COPY).toMatch(new RegExp(`\\b${name}:`))
    }
    for (const source of [SOURCE, MEDIA_BUTTON, NOTICE_CARD]) {
      const template = source.slice(0, source.indexOf('<script'))
      expect(template.replace(/<!--[\s\S]*?-->/g, '')).not.toMatch(
        /Poné tu video|Grabar|Armando tu video|Sacar video/,
      )
    }
  })

  it('sin diálogos, toasts, medición de layout ni v-html', () => {
    expect(TEMPLATE).not.toContain('q-dialog')
    expect(SCRIPT).not.toContain('$q.notify')
    expect(SOURCE).not.toMatch(/getBoundingClientRect|offsetWidth|v-html/)
  })

  it('la barra de avance respeta prefers-reduced-motion', () => {
    const style = SOURCE.slice(SOURCE.indexOf('<style'))
    const motion = style.slice(style.indexOf('@media (prefers-reduced-motion: no-preference)'))
    expect(motion).toContain('.share__fill')
    expect(style.slice(0, style.indexOf('@media'))).not.toMatch(/transition|animation/)
  })
})
