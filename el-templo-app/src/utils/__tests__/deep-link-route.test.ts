import { describe, it, expect } from 'vitest'
import { resolveDeepLink, INVITATION_DEEP_LINK_QUERY_KEYS } from 'src/utils/deep-link-route'

const BASE = 'https://app.eltemplo.org'

describe('resolveDeepLink', () => {
  describe('trial', () => {
    it('/r/trial con token ⇒ ruta del trial', () => {
      expect(resolveDeepLink(`${BASE}/r/trial?t=x`)).toEqual({
        kind: 'trial',
        route: '/reservas?trial=1',
      })
    })

    it('/r/trial sin query ⇒ ruta del trial', () => {
      expect(resolveDeepLink(`${BASE}/r/trial`)?.kind).toBe('trial')
    })
  })

  describe('invitación', () => {
    it('código en minúsculas ⇒ ruta con el código en mayúsculas', () => {
      expect(resolveDeepLink(`${BASE}/invitacion/fran-7k2q`)).toEqual({
        kind: 'invitation',
        route: '/invitacion/FRAN-7K2Q',
      })
    })

    it('conserva la pieza (utm_campaign y utm_content) y descarta el resto', () => {
      const url = `${BASE}/invitacion/fran-7k2q?utm_source=app&utm_medium=compartir&utm_campaign=week&utm_content=week-20261207`
      expect(resolveDeepLink(url)?.route).toBe(
        '/invitacion/FRAN-7K2Q?utm_campaign=week&utm_content=week-20261207',
      )
    })

    it('conserva el orden de la lista blanca aunque la URL venga al revés', () => {
      const url = `${BASE}/invitacion/FRAN-7K2Q?utm_content=week-1&utm_campaign=week`
      expect(resolveDeepLink(url)?.route).toBe(
        '/invitacion/FRAN-7K2Q?utm_campaign=week&utm_content=week-1',
      )
    })

    it('acepta una sola de las dos claves', () => {
      expect(resolveDeepLink(`${BASE}/invitacion/FRAN-7K2Q?utm_campaign=week`)?.route).toBe(
        '/invitacion/FRAN-7K2Q?utm_campaign=week',
      )
    })

    it('acepta barra final', () => {
      expect(resolveDeepLink(`${BASE}/invitacion/FRAN-7K2Q/`)?.route).toBe('/invitacion/FRAN-7K2Q')
    })

    it('descarta un valor con caracteres raros', () => {
      const url = `${BASE}/invitacion/FRAN-7K2Q?utm_campaign=week&utm_content=${encodeURIComponent('<script>')}`
      expect(resolveDeepLink(url)?.route).toBe('/invitacion/FRAN-7K2Q?utm_campaign=week')
    })

    it('descarta un valor de más de 40 caracteres', () => {
      const url = `${BASE}/invitacion/FRAN-7K2Q?utm_content=${'a'.repeat(41)}`
      expect(resolveDeepLink(url)?.route).toBe('/invitacion/FRAN-7K2Q')
    })

    it('acepta un valor de exactamente 40 caracteres', () => {
      const value = 'a'.repeat(40)
      const url = `${BASE}/invitacion/FRAN-7K2Q?utm_content=${value}`
      expect(resolveDeepLink(url)?.route).toBe(`/invitacion/FRAN-7K2Q?utm_content=${value}`)
    })

    it('descarta parámetros ajenos (no hay redirect abierto)', () => {
      const url = `${BASE}/invitacion/FRAN-7K2Q?next=https://evil.example&redirect=/login`
      expect(resolveDeepLink(url)).toEqual({ kind: 'invitation', route: '/invitacion/FRAN-7K2Q' })
    })

    it('el valor en mayúsculas no pasa la lista blanca', () => {
      const url = `${BASE}/invitacion/FRAN-7K2Q?utm_campaign=WEEK`
      expect(resolveDeepLink(url)?.route).toBe('/invitacion/FRAN-7K2Q')
    })

    it('la lista blanca son exactamente utm_campaign y utm_content', () => {
      expect([...INVITATION_DEEP_LINK_QUERY_KEYS]).toEqual(['utm_campaign', 'utm_content'])
    })
  })

  describe('lo que se ignora', () => {
    it.each([
      ['código vacío', `${BASE}/invitacion/`],
      ['sin código ni barra', `${BASE}/invitacion`],
      ['path con dos segmentos', `${BASE}/invitacion/A/B`],
      ['guion bajo en el código', `${BASE}/invitacion/FRAN_7K2Q`],
      ['código de 25 caracteres', `${BASE}/invitacion/${'A'.repeat(25)}`],
      ['otra ruta', `${BASE}/otra-ruta`],
      ['otro prefijo parecido', `${BASE}/invitaciones/FRAN-7K2Q`],
      ['string que no es URL', 'no-es-una-url'],
    ])('%s ⇒ null', (_label, url) => {
      expect(resolveDeepLink(url)).toBeNull()
    })

    it('código de 24 caracteres (el máximo) se acepta', () => {
      expect(resolveDeepLink(`${BASE}/invitacion/${'A'.repeat(24)}`)?.kind).toBe('invitation')
    })
  })
})
