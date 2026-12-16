import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 228 (plan 16, F10, A16, T-228-16-05): `Router.onError` es una función de runtime que depende de
// Vue Router y de `window`: en entorno `node` no se puede disparar. Se lee `router/index.ts` como texto
// (igual que `oraculo-home-source.test.ts`) y se fija lo que tiene que cumplir el enganche: ANTES de
// recargar la ruta por un chunk que no carga, una pantalla del camino (splash o ping pong) deja la marca
// local y va a Mi Templo. Sin esto, un chunk del splash roto recargaría el splash en bucle.

const SOURCE = readFileSync(
  fileURLToPath(new URL('../../../router/index.ts', import.meta.url)),
  'utf8',
)

function stripCodeComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
}

const CODE = stripCodeComments(SOURCE)

/** Cuerpo `{ ... }` del callback de `Router.onError(`, con las llaves balanceadas. */
function onErrorBody(): string {
  const head = CODE.indexOf('Router.onError(')
  expect(head, 'no se encontró Router.onError(').toBeGreaterThanOrEqual(0)
  const open = CODE.indexOf('{', CODE.indexOf('=>', head))
  expect(open).toBeGreaterThan(head)
  let depth = 0
  for (let i = open; i < CODE.length; i++) {
    if (CODE[i] === '{') depth++
    if (CODE[i] === '}') {
      depth--
      if (depth === 0) return CODE.slice(open, i + 1)
    }
  }
  throw new Error('llaves de Router.onError sin cerrar')
}

const BODY = onErrorBody()
// La recarga de chunks de hoy: `window.location.href = to.fullPath`.
const CHUNK_RELOAD = BODY.indexOf('window.location.href = to.fullPath')

describe('Router.onError: el chunk del splash que no carga nunca recarga en bucle (F10, A16)', () => {
  it('la recarga de chunks de hoy sigue ahí', () => {
    expect(CHUNK_RELOAD).toBeGreaterThanOrEqual(0)
    expect(BODY).toContain('Failed to fetch dynamically imported module')
    expect(BODY).toContain('Importing a module script failed')
  })

  it('llama a caminoNavigationFallback( y a writeLocalSplashMark( dentro de onError', () => {
    expect(BODY).toContain('caminoNavigationFallback(')
    expect(BODY).toContain('writeLocalSplashMark(')
  })

  it('los dos van ANTES de la recarga de chunks', () => {
    expect(BODY.indexOf('caminoNavigationFallback(')).toBeLessThan(CHUNK_RELOAD)
    expect(BODY.indexOf('writeLocalSplashMark(')).toBeLessThan(CHUNK_RELOAD)
  })

  it('la marca se escribe antes de navegar y el bloque corta con return (no sigue a la recarga)', () => {
    const mark = BODY.indexOf('writeLocalSplashMark(')
    const go = BODY.indexOf('window.location.href = fallback')
    expect(go).toBeGreaterThan(mark)
    const returnAt = BODY.indexOf('return', go)
    expect(returnAt).toBeGreaterThan(go)
    expect(returnAt).toBeLessThan(CHUNK_RELOAD)
  })

  it('el destino es el que devuelve caminoNavigationFallback, no la misma ruta', () => {
    expect(BODY).toMatch(/const fallback = caminoNavigationFallback\(/)
    expect(BODY).toMatch(/if \(fallback\)/)
  })
})

describe('el adaptador del beforeEach pasa SIEMPRE los dos campos del camino', () => {
  it('calcula resolveCaminoGuardFields( una vez y le pasa caminoMode y caminoSplash al guard', () => {
    expect(CODE.match(/resolveCaminoGuardFields\(/g) ?? []).toHaveLength(1)
    const call = CODE.slice(CODE.indexOf('return resolveGuardRedirect({'))
    expect(call).toContain('caminoMode,')
    expect(call).toContain('caminoSplash,')
  })

  it('el perfil stale se pasa tal cual (A15) y la existencia de la ruta se consulta al router', () => {
    expect(CODE).toContain('profileStale: userStore.profileStale')
    expect(CODE).toContain("Router.hasRoute('camino-splash')")
  })
})
