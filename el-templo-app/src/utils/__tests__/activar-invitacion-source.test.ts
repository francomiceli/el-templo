import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 224 (plan 12): no hay @vue/test-utils, así que se lee ActivarInvitacionPage.vue como texto.
// Fija la salida sin cupo (D-11), la pieza al activar (D-03) y las tiendas solo en el navegador (D-04).

const SOURCE = readFileSync(
  fileURLToPath(new URL('../../pages/ActivarInvitacionPage.vue', import.meta.url)),
  'utf8',
)

const scriptStart = SOURCE.indexOf('<script')
const scriptEnd = SOURCE.indexOf('</script>')
const SCRIPT = SOURCE.slice(scriptStart, scriptEnd)
const ON_SUBMIT = SCRIPT.slice(SCRIPT.indexOf('async function onSubmit'))

describe('ActivarInvitacionPage: salida sin cupo, pieza y tiendas (lectura del .vue)', () => {
  it('el script se separó bien de la plantilla', () => {
    expect(scriptStart).toBeGreaterThan(0)
    expect(scriptEnd).toBeGreaterThan(scriptStart)
  })

  it("el tipo Stage tiene el estado 'fallback'", () => {
    expect(SCRIPT).toMatch(/type Stage = [^\n]*'fallback'/)
  })

  it('anota la llegada sin cupo con una sola llamada al servidor', () => {
    expect(SOURCE.match(/invitations\/fallback/g)).toHaveLength(1)
    expect(SCRIPT).toContain('fallbackRecorded')
  })

  it('consulta la elegibilidad de la prueba y arma la vista con el modelo puro', () => {
    expect(SCRIPT).toContain('getTrialEligibility')
    expect(SCRIPT).toContain('isFallbackReason')
    expect(SCRIPT).toContain('fallbackView')
  })

  it('las dos llamadas de la salida sin cupo van en try/catch (no traban la pantalla)', () => {
    const body = SCRIPT.slice(SCRIPT.indexOf('async function enterFallback'))
    const fn = body.slice(0, body.indexOf('function goFallbackPrimary'))
    expect(fn.match(/catch \(err: unknown\)/g)).toHaveLength(2)
  })

  it('manda la pieza al activar solo si existe', () => {
    expect(SCRIPT).toContain('pieceKind')
    expect(SCRIPT).toContain('readPiece')
    expect(SCRIPT).toMatch(/piece \? \{ pieceKind: piece\.kind, pieceRef: piece\.ref \} : \{\}/)
  })

  it('lee la pieza ANTES de limpiar el pendiente en onSubmit', () => {
    const read = ON_SUBMIT.indexOf('readPiece')
    const clear = ON_SUBMIT.indexOf('pendingInvitation.clear()')
    expect(read).toBeGreaterThan(-1)
    expect(clear).toBeGreaterThan(read)
  })

  it('las tiendas solo se muestran fuera de la app nativa y con las URLs del modelo', () => {
    expect(SCRIPT).toContain('showStoreButtons(Capacitor.isNativePlatform())')
    expect(SOURCE).toContain('APP_STORE_URL')
    expect(SOURCE).toContain('GOOGLE_PLAY_URL')
    expect(SOURCE).toContain('Bajar la app en App Store')
    expect(SOURCE).toContain('Bajar la app en Google Play')
    expect(SOURCE).toContain('rel="noopener"')
  })

  it('libera el composable de agenda al salir', () => {
    expect(SCRIPT).toContain('scheduling.cleanup()')
    expect(SCRIPT).toContain('onUnmounted')
  })

  it('dice "sesión" y nunca "clase"', () => {
    expect(SOURCE).toContain('Reservar mi primera sesión')
    expect(SOURCE).not.toContain('primera clase')
    expect(SOURCE.toLowerCase()).not.toContain('clase')
  })
})
