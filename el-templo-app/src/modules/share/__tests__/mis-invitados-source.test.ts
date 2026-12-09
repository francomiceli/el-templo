import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 223, plan 13 (D-08, D-20, T-223-55, T-223-56, T-223-56b): Mis invitados no se puede montar en
// un test (no hay @vue/test-utils y no se instala), así que se lee como texto. Lo que fija: el
// botón abre la pantalla de compartir con la pieza de invitación, y TODA salida que no sea esa
// (menor, sin sesiones, red caída, pantalla que no abre) termina en `shareInvitation`, el link de
// texto de siempre.

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
}

const SOURCE = read('../../../pages/MisInvitadosPage.vue')
const TEMPLATE = SOURCE.slice(0, SOURCE.indexOf('<script')).replace(/<!--[\s\S]*?-->/g, '')
const SCRIPT = SOURCE.slice(SOURCE.indexOf('<script'), SOURCE.indexOf('</script>'))

function stripComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')
}

const CODE = stripComments(SCRIPT)

/** Cuerpo de una función `async function <name>` hasta la siguiente función de primer nivel. */
function bodyOf(name: string): string {
  const start = CODE.indexOf(`async function ${name}(`)
  expect(start).toBeGreaterThan(-1)
  const next = CODE.indexOf('\nasync function ', start + 1)
  const nextSync = CODE.indexOf('\nonMounted', start + 1)
  const ends = [next, nextSync].filter((n) => n > -1)
  return CODE.slice(start, ends.length ? Math.min(...ends) : undefined)
}

describe('MisInvitadosPage.vue (fuente)', () => {
  it('el botón "Invitar a alguien" llama a inviteSomeone', () => {
    expect(TEMPLATE.match(/@click="inviteSomeone"/g)).toHaveLength(1)
    expect(TEMPLATE).not.toContain('@click="shareInvitation"')
    expect(TEMPLATE).toContain('Invitar a alguien')
    expect(TEMPLATE).toContain(':disabled="!canInvite || sharing"')
  })

  it('arma la pieza con el contexto del servidor y abre /compartir', () => {
    const body = bodyOf('inviteSomeone')
    expect(body).toContain('fetchShareContext(')
    expect(body).toContain('inviteAccesses(')
    expect(body).toContain('buildInvitePiece(')
    expect(body).toContain("name: 'compartir'")
    expect(body).toContain('sharePieceStore.open(')
  })

  it('pide el contexto con un tope de 6 segundos', () => {
    expect(CODE).toContain('INVITE_CONTEXT_TIMEOUT_MS = 6000')
    expect(bodyOf('inviteSomeone')).toMatch(/withTimeout\(\s*fetchShareContext\(/)
  })

  it('el código que se muestra sale del servidor: la página no lo arma ni lo transforma', () => {
    expect(CODE).not.toMatch(/referralCode|referral_code|\.code\b/)
  })

  it('el respaldo sigue: shareInvitation con Share.share y copyWithFallback', () => {
    expect(CODE).toContain('async function shareInvitation')
    expect(CODE).toContain('copyWithFallback')
    expect(bodyOf('shareInvitation')).toContain('Share.share(')
    expect(bodyOf('shareInvitation')).toContain('shareMessage(')
  })

  it('cae al link de texto cuando no hay pieza o la pantalla no abre', () => {
    const body = bodyOf('inviteSomeone')
    // La última acción de la función, fuera de todo `if`, es el respaldo.
    expect(body.trimEnd().endsWith('await shareInvitation()\n}')).toBe(true)
    // Error de red o tope de tiempo: se registra y se sigue (no se relanza).
    expect(body).toMatch(/catch \(err: unknown\) \{\s*log\.warn\(/)
    expect(body).not.toContain('throw ')
    // Pantalla que no abre (fallo de navegación o chunk caído): se suelta la pieza y se cae al texto.
    expect(body).toContain('if (!failure)')
    expect(body).toContain('sharePieceStore.clear()')
  })

  it('solo sale hacia /compartir con una pieza válida, y nunca antes de pedir el contexto', () => {
    const body = bodyOf('inviteSomeone')
    expect(body.indexOf('fetchShareContext(')).toBeLessThan(body.indexOf('buildInvitePiece('))
    expect(body.indexOf('if (accesses !== null)')).toBeLessThan(body.indexOf('router.push('))
    expect(body.indexOf('buildInvitePiece(')).toBeLessThan(body.indexOf('router.push('))
  })

  it('no se pierde la guarda de doble toque', () => {
    expect(bodyOf('inviteSomeone')).toContain('if (!overview.value || sharing.value) return')
  })

  it('no agrega ningún lugar nuevo de compartir en la página', () => {
    expect(TEMPLATE.match(/Invitar a alguien/g)).toHaveLength(1)
    expect(TEMPLATE.match(/name: 'compartir'/g)).toBeNull()
    expect(TEMPLATE).not.toContain('<ShareButton')
  })

  it('los textos nuevos no usan palabras que el dueño descartó', () => {
    expect(SCRIPT.slice(SCRIPT.indexOf('async function inviteSomeone'))).not.toMatch(
      /wrapped|ranking|promo/i,
    )
  })
})
