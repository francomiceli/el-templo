import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/** El plugin nativo se nombra en un solo archivo de la app; el contrato es TypeScript puro. */

const SRC = join(__dirname, '..', '..', '..')

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
}

function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) return name === '__tests__' ? [] : listFiles(full)
    return /\.(ts|vue)$/.test(name) ? [full] : []
  })
}

function code(file: string): string {
  return stripComments(readFileSync(file, 'utf8'))
}

describe('video-plugin: único punto de contacto con el plugin nativo', () => {
  it('registerPlugin aparece solo en video-plugin.ts dentro de modules/share y pages', () => {
    const files = [...listFiles(join(SRC, 'modules', 'share')), ...listFiles(join(SRC, 'pages'))]
    const found = files.filter((f) => /\bregisterPlugin\b/.test(code(f)))
    expect(found.map((f) => f.split(/[\\/]/).pop())).toEqual(['video-plugin.ts'])
  })

  it('registra TemploVideo y videoSupported mira la plataforma y el plugin', () => {
    const source = code(join(SRC, 'modules', 'share', 'video-plugin.ts'))
    expect(source).toContain("registerPlugin<TemploVideoPlugin>('TemploVideo')")
    expect(source).toContain('Capacitor.isNativePlatform()')
    expect(source).toContain("Capacitor.isPluginAvailable('TemploVideo')")
  })
})

describe('video-types: TypeScript puro', () => {
  const source = code(join(SRC, 'modules', 'share', 'video-types.ts'))

  it('no importa vue ni nombra document, window ni fetch', () => {
    expect(source).not.toMatch(/from\s+'vue/)
    expect(source).not.toMatch(/\bdocument\b/)
    expect(source).not.toMatch(/\bwindow\b/)
    expect(source).not.toMatch(/\bfetch\b/)
  })

  it('el contrato del video no menciona base64: el video no viaja como datos', () => {
    expect(source).not.toMatch(/base64/i)
  })
})
