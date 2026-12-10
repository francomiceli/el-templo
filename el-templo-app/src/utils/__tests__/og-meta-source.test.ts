import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// Fase 224 (D-05): vista previa fija del link. Test de fuente: lee index.html,
// quasar.config.js y el JPG versionado.
const root = resolve(__dirname, '../../..')
const html = readFileSync(resolve(root, 'index.html'), 'utf-8')
const quasarConfig = readFileSync(resolve(root, 'quasar.config.js'), 'utf-8')
const jpgPath = resolve(root, 'public/og/invitacion-v1.jpg')

function ogContent(property: string): string | null {
  const re = new RegExp(`<meta\\s+property="${property}"\\s+content="([^"]*)"`)
  const m = re.exec(html)
  return m ? (m[1] ?? null) : null
}

function allOgContents(): string[] {
  const out: string[] = []
  const re = /<meta\s+property="og:[^"]*"\s+content="([^"]*)"/g
  let m = re.exec(html)
  while (m) {
    out.push(m[1] ?? '')
    m = re.exec(html)
  }
  return out
}

describe('og:* de index.html (D-05)', () => {
  it('og:title es el texto exacto fijado por Franco', () => {
    expect(ogContent('og:title')).toBe('Te invitaron a entrenar en El Templo')
  })

  it('og:description es el texto exacto y no lleva dígitos', () => {
    const d = ogContent('og:description')
    expect(d).toBe('Tenés sesiones gratis para probar')
    expect(d).not.toMatch(/\d/)
  })

  it('og:url y og:image son absolutas por entorno y la imagen es la versionada', () => {
    expect(ogContent('og:url')).toMatch(/^<%= appOrigin %>\//)
    const img = ogContent('og:image')
    expect(img).toMatch(/^<%= appOrigin %>\//)
    expect(img).toBe('<%= appOrigin %>/og/invitacion-v1.jpg')
  })

  it('hay 10 og:* y ninguno dice quién invita', () => {
    const contents = allOgContents()
    expect(contents).toHaveLength(10)
    for (const c of contents) {
      expect(c).not.toMatch(/\bte invita\b/i)
      // Sin nombre propio fuera de "El Templo": toda palabra capitalizada en medio de frase es de la marca
      const sinMarca = c.replace(/El Templo/g, '')
      expect(sinMarca).not.toMatch(/\s[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+/)
    }
  })

  it('quasar.config.js define appOrigin por entorno sin CDN', () => {
    expect(quasarConfig).toContain('htmlVariables')
    expect(quasarConfig).toContain('appOrigin')
    expect(quasarConfig).toContain('https://app-staging.eltemplo.org')
    expect(quasarConfig).toContain('https://app.eltemplo.org')
  })

  it('no se toca el robots noindex', () => {
    expect(html).toContain('<meta name="robots" content="noindex, nofollow" />')
  })
})

describe.skipIf(!existsSync(jpgPath))('imagen og/invitacion-v1.jpg', () => {
  const buf = existsSync(jpgPath) ? readFileSync(jpgPath) : Buffer.alloc(0)

  it('es un JPEG y pesa menos de 300 KB', () => {
    expect(buf[0]).toBe(0xff)
    expect(buf[1]).toBe(0xd8)
    expect(buf.length).toBeLessThan(300000)
  })

  it('declara 1200x630 en el marcador SOF', () => {
    let i = 2
    let dims: { h: number; w: number } | null = null
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) {
        i += 1
        continue
      }
      const marker = buf[i + 1]
      if (marker === 0xc0 || marker === 0xc2) {
        // marcador(2) + largo(2) + precisión(1), luego alto(2) y ancho(2)
        dims = { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) }
        break
      }
      i += 2 + buf.readUInt16BE(i + 2)
    }
    expect(dims).toEqual({ h: 630, w: 1200 })
  })
})
