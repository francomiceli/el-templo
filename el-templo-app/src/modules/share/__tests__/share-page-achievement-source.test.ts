import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 226, plan 14 (D-16, D-18): la pantalla de compartir de la hazaña. La página no se monta en un
// test (no hay @vue/test-utils), así que se lee como texto, igual que `share-page-source.test.ts`.
// Fase 232 (D-08): la hazaña ya ofrece foto y video como las demás piezas.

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

describe('SharePage.vue: la hazaña lleva foto y video (fase 232, D-08)', () => {
  it('ya no hay excepción para la foto', () => {
    expect(SOURCE).not.toContain('allowsPhoto')
  })

  it('el video se ofrece si el teléfono puede y la pieza lo admite, sin excluir la hazaña', () => {
    const line = SCRIPT.slice(
      SCRIPT.indexOf('const allowsVideoHere'),
      SCRIPT.indexOf('const legacy'),
    )
    expect(line).toContain('videoState.supported')
    expect(line).toContain('allowsVideo(piece.key.kind)')
    expect(line).not.toMatch(/achievement|isAchievement/)
  })

  it('el botón de la foto va arriba para no tapar la medalla, y la piedra no se oscurece', () => {
    expect(SCRIPT).toContain("const isAchievement = piece?.key.kind === 'achievement'")
    expect(TEMPLATE).toContain(':top="isAchievement"')
    expect(TEMPLATE).toContain(':dim="!ownActive && !isAchievement"')
  })

  it('con foto, el registro dice foto: depende de la pieza que se ve, no de su clase', () => {
    const look = SCRIPT.slice(SCRIPT.indexOf('const look'), SCRIPT.indexOf('await runShare('))
    expect(look).toContain("current === 'own'")
    expect(look).not.toMatch(/achievement|isAchievement|key\.kind/)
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
