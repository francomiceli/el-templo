import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { APP_STORE_URL, GOOGLE_PLAY_URL, showStoreButtons } from '../store-links'

const WEB = readFileSync(
  fileURLToPath(new URL('../../../../el-templo-web/data/app-landing.ts', import.meta.url)),
  'utf8',
)

describe('showStoreButtons', () => {
  it('en el navegador se muestran', () => {
    expect(showStoreButtons(false)).toBe(true)
  })

  it('dentro de la app nativa no se muestran', () => {
    expect(showStoreButtons(true)).toBe(false)
  })
})

describe('URLs de tiendas', () => {
  it('la de App Store es idéntica a la de la landing web', () => {
    expect(WEB).toContain(APP_STORE_URL)
  })

  it('la de Google Play es idéntica a la de la landing web', () => {
    expect(WEB).toContain(GOOGLE_PLAY_URL)
  })

  it('son https y sin CDN', () => {
    expect(APP_STORE_URL.startsWith('https://apps.apple.com/')).toBe(true)
    expect(GOOGLE_PLAY_URL.startsWith('https://play.google.com/')).toBe(true)
  })
})
