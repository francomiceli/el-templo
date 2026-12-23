import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fuente del arranque y de la pantalla (fase 229, plan 10): la caché del video se borra sin frenar
// el arranque y solo DESPUÉS de leer el punto de retorno; el arranque trata el video y la foto; la
// pantalla pide el video recuperado, anota el armado y suelta los dos pasamanos.

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
}

const BOOT = read('../../../boot/share-resume.ts')
const PAGE = read('../../../pages/SharePage.vue')

describe('boot/share-resume.ts (fuente)', () => {
  it('limpia la caché del video sin esperarla', () => {
    expect(BOOT).toContain('clearVideoCache')
    expect(BOOT).not.toMatch(/await\s+clearVideoCache/)
    expect(BOOT).toMatch(/void clearVideoCache\(\)/)
  })

  it('lee el punto de retorno antes de decidir si limpia la caché', () => {
    const take = BOOT.indexOf('await takeResumePoint()')
    const drop = BOOT.indexOf('if (!recovering) dropVideoCache()')
    expect(take).toBeGreaterThan(-1)
    expect(drop).toBeGreaterThan(take)
  })

  it('no limpia cuando hay un video por recuperar', () => {
    expect(BOOT).toMatch(/video-camera/)
    expect(BOOT).toMatch(/video-gallery/)
    expect(BOOT).toMatch(/if \(!recovering\)/)
  })

  it('nombra lo del video y lo de la foto', () => {
    for (const name of [
      'isVideoSource',
      'restoredVideoOf',
      'offerRestoredVideo',
      'restoredPhotoOf',
      'offerRestoredPhoto',
    ]) {
      expect(BOOT).toContain(name)
    }
  })

  it('nombra lo de la galería única (fase 232)', () => {
    expect(BOOT).toContain('keepsCache(point.source)')
    expect(BOOT).toContain('restoredMediaOf')
    expect(BOOT).toContain('offerRestoredMedia')
    expect(BOOT).toContain("'media'")
  })

  it('trata el armado cortado: ofrece export-failed', () => {
    expect(BOOT).toContain("'video-export'")
    expect(BOOT).toContain("kind: 'export-failed'")
  })

  it('sale temprano en web y sin sesión', () => {
    expect(BOOT).toMatch(/if \(!Capacitor\.isNativePlatform\(\)\) return/)
    expect(BOOT).toContain('isAuthenticated')
  })

  it('el arranque nunca falla por esto', () => {
    expect(BOOT).toMatch(/try \{\s*await resumeShare\(router\)/)
    expect(BOOT).toContain('No se pudo retomar Compartir')
  })
})

describe('SharePage.vue y el reinicio (fuente)', () => {
  it('pide el video recuperado y lo suelta al salir', () => {
    expect(PAGE).toContain('claimRestoredVideo(')
    expect(PAGE).toContain('stopRestoredVideo()')
    expect(PAGE).toContain('stopRestoredPhoto()')
  })

  it('pide lo de la galería única, lo anota como media y lo suelta al salir (fase 232)', () => {
    expect(PAGE).toContain('claimRestoredMedia(')
    expect(PAGE).toContain('media.adoptRestored(restored)')
    expect(PAGE).toContain('stopRestoredMedia()')
    expect(PAGE).toContain("saveResumePoint(piece, 'media')")
  })

  it('adopta, avisa si se perdió y si el armado se cortó', () => {
    expect(PAGE).toContain('videoState.adopt(restored.picked)')
    expect(PAGE).toContain('videoState.lost()')
    expect(PAGE).toContain("videoState.fail('FAILED')")
  })

  it('guarda el punto antes de abrir la cámara o la galería y lo borra al terminar', () => {
    expect(PAGE).toContain("'video-camera' : 'video-gallery'")
    const body = PAGE.slice(PAGE.indexOf('async function pickVideo('))
    expect(body.indexOf('await rememberVideo(source)')).toBeLessThan(
      body.indexOf('videoState.record()'),
    )
    expect(
      body.slice(0, body.indexOf('claimRestoredPhoto(')).indexOf('clearResumePoint()'),
    ).toBeGreaterThan(-1)
  })

  it("guarda 'video-export' antes de armar y lo borra después", () => {
    const fn = PAGE.slice(PAGE.indexOf('async function shareVideoPiece('))
    const body = fn.slice(0, fn.indexOf('\n}\n'))
    const save = body.indexOf("saveResumePoint(piece, 'video-export')")
    const build = body.indexOf('videoState.build(')
    const clear = body.indexOf('clearResumePoint()', build)
    expect(save).toBeGreaterThan(-1)
    expect(build).toBeGreaterThan(save)
    expect(clear).toBeGreaterThan(build)
  })

  it('no guarda el video ni el cuadro en el punto de retorno', () => {
    const resume = read('../share-resume.ts')
    const saveFn = resume.slice(resume.indexOf('export async function saveResumePoint'))
    const body = saveFn.slice(0, saveFn.indexOf('catch'))
    expect(body).not.toMatch(/posterPath|source:\s*picked|durationMs/)
  })
})
