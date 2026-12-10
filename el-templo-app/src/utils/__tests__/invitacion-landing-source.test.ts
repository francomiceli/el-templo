import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 224 (plan 11): no hay @vue/test-utils, así que se lee InvitacionLandingPage.vue como texto
// (como `planes-page-source.test.ts`). Fija de dónde sale lo que muestra la página de llegada, que
// cuenta la apertura sin frenar la página y que no ofrece tiendas ni números fijos de sesiones.

const SOURCE = readFileSync(
  fileURLToPath(new URL('../../pages/InvitacionLandingPage.vue', import.meta.url)),
  'utf8',
)

function stripComments(text: string): string {
  return text
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
}

const CODE = stripComments(SOURCE)

describe('InvitacionLandingPage (lectura del .vue)', () => {
  it('los textos salen del modelo puro, no de la plantilla', () => {
    expect(CODE).toContain('invitationLandingView')
    expect(CODE).toContain('view.headline')
  })

  it('consulta la API pública y cuenta la apertura detrás de la marca del día', () => {
    expect(CODE).toContain('fetchPublicInvitation(')
    expect(CODE).toContain('postInvitationOpen(')
    expect(CODE).toContain('invitationOpenMark.shouldCount(')
    expect(CODE).toContain('invitationOpenMark.mark(')
  })

  it('la pieza se lee del link y se guarda con el pendiente', () => {
    expect(CODE).toContain('pieceFromQuery(')
    expect(CODE).toContain('pendingInvitation.save(')
  })

  it('con sesión sigue yendo a Activar invitación', () => {
    expect(CODE).toContain('activar-invitacion')
  })

  it('no ofrece tiendas, no dice "clase" y no deja el comentario de la página genérica', () => {
    expect(SOURCE).not.toContain('App Store')
    expect(SOURCE).not.toContain('Google Play')
    expect(SOURCE).not.toMatch(/clase/i)
    expect(SOURCE).not.toContain('T-194-86: SIN sesión no se consulta')
  })

  it('no fija un número de sesiones', () => {
    expect(SOURCE).not.toMatch(/\d+ sesiones/)
  })

  it('"Crear cuenta" va antes que "Ya tengo cuenta"', () => {
    const crear = SOURCE.indexOf('label="Crear cuenta"')
    const ya = SOURCE.indexOf('label="Ya tengo cuenta"')
    expect(crear).toBeGreaterThan(0)
    expect(ya).toBeGreaterThan(crear)
  })

  it('un fallo de la API no corta el camino: el estado error sigue mostrando los botones', () => {
    expect(CODE).toContain("{ status: 'error' }")
  })
})
