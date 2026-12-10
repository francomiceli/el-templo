import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 224 (plan 09, D-06): lee como texto los archivos que hacen que el link de invitación abra la
// app, y vigila que lo que depende de Franco (perfil de Apple, huellas de Play) no se toque a ciegas.

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
}

// src/utils/__tests__ → raíz de la app (3 niveles) y raíz del repo (4 niveles)
const MANIFEST = read('../../../src-capacitor/android/app/src/main/AndroidManifest.xml')
const AASA = read('../../../public/.well-known/apple-app-site-association')
const ASSETLINKS = read('../../../public/.well-known/assetlinks.json')
const ENTITLEMENTS = read('../../../src-capacitor/ios/App/App/App.entitlements')
const NGINX_PROD = read('../../../../deploy/nginx/app.eltemplo.org')
const NGINX_STAGING = read('../../../../deploy/nginx/app-staging.eltemplo.org')

function autoVerifyFilters(manifest: string): string[] {
  const filters = manifest.match(
    /<intent-filter android:autoVerify="true">[\s\S]*?<\/intent-filter>/g,
  )
  return filters ?? []
}

describe('App Links de Android (AndroidManifest.xml)', () => {
  it('hay un intent-filter con autoVerify que abarca /r/trial y /invitacion/', () => {
    const filters = autoVerifyFilters(MANIFEST)
    expect(filters.length).toBeGreaterThan(0)
    const withBoth = filters.filter(
      (f) =>
        f.includes('android:pathPrefix="/r/trial"') &&
        f.includes('android:pathPrefix="/invitacion/"') &&
        f.includes('android:host="app.eltemplo.org"'),
    )
    expect(withBoth).toHaveLength(1)
  })
})

describe('Universal Links de iOS (apple-app-site-association)', () => {
  it('es JSON válido y sus paths incluyen /invitacion/* y /r/trial', () => {
    const parsed: unknown = JSON.parse(AASA)
    const paths = (
      parsed as { applinks: { details: Array<{ paths: string[] }> } }
    ).applinks.details.flatMap((d) => d.paths)
    expect(paths).toContain('/invitacion/*')
    expect(paths).toContain('/r/trial')
  })
})

describe('Guardia: Associated Domains de iOS sigue apagado', () => {
  it('App.entitlements no activa com.apple.developer.associated-domains', () => {
    const active = ENTITLEMENTS.replace(/<!--[\s\S]*?-->/g, '')
    expect(
      active,
      'Descomentar Associated Domains sin el perfil de aprovisionamiento nuevo rompe el build de iPhone. ' +
        'Es parte del checklist de Franco (perfil de Apple primero, después el entitlement).',
    ).not.toContain('com.apple.developer.associated-domains')
  })
})

describe('assetlinks.json (las huellas las pone Franco)', () => {
  it('sigue declarando los dos paquetes, prod y staging', () => {
    expect(ASSETLINKS).toContain('"package_name": "com.eltemplo.app"')
    expect(ASSETLINKS).toContain('"package_name": "com.eltemplo.app.staging"')
  })
})

describe('nginx del repo (la AASA como application/json)', () => {
  it.each([
    ['app.eltemplo.org', NGINX_PROD],
    ['app-staging.eltemplo.org', NGINX_STAGING],
  ])(
    '%s declara la location exacta de la AASA con default_type application/json',
    (_name, conf) => {
      expect(conf).toContain('location = /.well-known/apple-app-site-association')
      expect(conf).toContain('default_type application/json')
    },
  )
})
