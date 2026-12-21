import { describe, it, expect } from 'vitest'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { VIDEO_ERROR_CODES } from '../src/modules/share/video-types'

// Candado de las reglas duras del plugin iOS `TemploVideo` (fase 229, plan 05). Lee los .swift como
// texto: no se compilan en esta máquina (no hay Xcode), así que el test vigila lo que el compilador
// no ve. Cuenta también los comentarios.

const appRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const pluginRoot = join(appRoot, 'src-capacitor', 'plugins', 'templo-video')
const swiftRoot = join(pluginRoot, 'ios', 'Sources')
const testsRoot = join(pluginRoot, 'ios', 'Tests', 'TemploVideoPluginTests')

function walk(dir: string): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    return statSync(full).isDirectory() ? walk(full) : [full]
  })
}

const files = walk(swiftRoot).filter((f) => f.endsWith('.swift'))
const sources = files.map((f) => ({ file: f, text: readFileSync(f, 'utf8') }))
const all = sources.map((s) => s.text).join('\n')
const composer = sources.find((s) => s.file.endsWith('TemploVideoComposer.swift'))?.text ?? ''
const filesHelper = sources.find((s) => s.file.endsWith('TemploVideoFiles.swift'))?.text ?? ''
const xcTest = walk(testsRoot)
  .filter((f) => f.endsWith('TemploVideoComposerTests.swift'))
  .map((f) => readFileSync(f, 'utf8'))
  .join('\n')

describe('fuentes Swift del plugin iOS', () => {
  it('hay fuentes que leer', () => {
    expect(files.length, 'no hay fuentes .swift').toBeGreaterThan(0)
    expect(composer.length, 'falta TemploVideoComposer.swift').toBeGreaterThan(0)
    expect(filesHelper.length, 'falta TemploVideoFiles.swift').toBeGreaterThan(0)
  })

  it('en todo el paquete hay como mucho un @objc( y es el del plugin', () => {
    const marks = [...all.matchAll(/@objc\(([^)]*)\)/g)].map((m) => m[1])
    expect(marks.length).toBeLessThanOrEqual(1)
    for (const name of marks) expect(name).toBe('TemploVideoPlugin')
    expect(composer).not.toContain('@objc(')
    expect(filesHelper).not.toContain('@objc(')
    expect(xcTest).not.toContain('@objc(')
  })

  it('no usa la herramienta de animación, base64 ni async/await', () => {
    for (const banned of ['AVVideoCompositionCoreAnimationTool', 'base64', 'Base64']) {
      expect(all.includes(banned), banned).toBe(false)
    }
    // la palabra clave suelta; `DispatchQueue.main.async {` (con punto) sí se usa
    expect(all).not.toMatch(/(^|[^.\w])async\s/m)
    expect(all).not.toMatch(/(^|[^.\w])await\s/m)
  })

  it('el compositor arma con filtros de CoreImage, MP4 y las dos medidas', () => {
    for (const needle of [
      'applyingCIFiltersWithHandler',
      '.mp4',
      'shouldOptimizeForNetworkUse',
      'AVVideoColorPrimaries_ITU_R_709_2',
      'AVVideoTransferFunction_ITU_R_709_2',
      'AVVideoYCbCrMatrix_ITU_R_709_2',
      'cancelExport',
      'composited(over:',
      '1080',
      '1920',
      '720',
      '1280',
    ]) {
      expect(composer.includes(needle), needle).toBe(true)
    }
    expect(composer).not.toMatch(/import\s+Capacitor/)
    expect(filesHelper).not.toMatch(/import\s+Capacitor/)
    expect(xcTest).not.toMatch(/import\s+Capacitor/)
  })

  it('cancel() salta al hilo principal antes de tocar nada', () => {
    const body = /func cancel\(\)\s*\{([\s\S]*?)\n {4}\}\n/.exec(composer)?.[1] ?? ''
    expect(body.length, 'no se encontró cancel()').toBeGreaterThan(0)
    const hop = body.indexOf('runOnMain')
    expect(hop).toBeGreaterThanOrEqual(0)
    expect(body.indexOf('cancelExport')).toBe(-1)
    expect(body.indexOf('invalidate')).toBe(-1)
    // runOnMain usa el hilo principal de verdad
    expect(composer).toMatch(
      /func runOnMain[\s\S]*?Thread\.isMainThread[\s\S]*?DispatchQueue\.main\.async/,
    )
  })

  it('el reloj del tiempo máximo y el avance corren en el hilo principal', () => {
    expect(composer).toMatch(/DispatchQueue\.main\.asyncAfter/)
    expect(composer).toMatch(/RunLoop\.main\.add\(/)
  })

  it('no desenvuelve a la fuerza ni corta con fatalError', () => {
    expect(all).not.toMatch(/\btry!/)
    expect(all).not.toMatch(/\bfatalError\b/)
    expect(all).not.toMatch(/\bas!/)
    // `!` pegado a un identificador, `)` o `]` (desenvolver a la fuerza); `!=` y `!x` quedan afuera
    expect(all).not.toMatch(/[\w)\]]!(?!=)/)
  })

  it('las capturas de self en cierres son débiles', () => {
    expect(composer).toContain('[weak self')
    expect(composer).not.toMatch(/\[unowned/)
  })

  it('los valores de texto de ComposerError están todos en VIDEO_ERROR_CODES', () => {
    const block = /enum ComposerError[\s\S]*?\n {4}\}/.exec(composer)?.[0] ?? ''
    expect(block.length, 'no se encontró ComposerError').toBeGreaterThan(0)
    const values = [...block.matchAll(/case\s+\w+\s*=\s*"([A-Z_]+)"/g)].map((m) => m[1] ?? '')
    expect(values.length).toBeGreaterThan(0)
    const codes = new Set<string>(VIDEO_ERROR_CODES)
    for (const value of values) expect(codes.has(value), value).toBe(true)
    // el contrato del plan: estos seis
    expect(new Set(values)).toEqual(
      new Set(['CANCELED', 'UNREADABLE', 'TIMEOUT', 'ENCODER', 'BUSY', 'FAILED']),
    )
  })

  it('la carpeta de trabajo es share-video dentro de la caché y los nombres son los fijos', () => {
    expect(filesHelper).toContain('share-video')
    expect(filesHelper).toContain('cachesDirectory')
    for (const name of ['elegido', 'cuadro.jpg', 'salida.mp4']) {
      expect(filesHelper.includes(name), name).toBe(true)
    }
  })

  it('las rutas se aceptan con o sin file:// y se devuelven siempre con file://', () => {
    expect(filesHelper).toContain('"file://"')
    expect(filesHelper).toMatch(/static func fileURL\(from path: String\)/)
    expect(filesHelper).toMatch(/static func uriString\(/)
  })
})

describe('XCTest del armado', () => {
  it('existe, usa Bundle.module y tiene los 8 casos', () => {
    expect(xcTest.length, 'falta TemploVideoComposerTests.swift').toBeGreaterThan(0)
    expect(xcTest).toContain('Bundle.module')
    expect(xcTest).toContain('muestra-horizontal')
    expect(xcTest).toContain('muestra-sin-audio')
    expect(xcTest).toContain('@testable import TemploVideoPlugin')
    expect((xcTest.match(/func test\w+\(/g) ?? []).length).toBe(8)
  })
})

describe('videos de muestra de iOS', () => {
  const android = join(pluginRoot, 'android', 'src', 'androidTest', 'assets')
  const ios = join(testsRoot, 'Fixtures')
  for (const name of ['muestra-horizontal.mp4', 'muestra-sin-audio.mp4']) {
    it(`${name} es idéntico al de Android`, () => {
      expect(existsSync(join(ios, name)), `falta ${name} en iOS`).toBe(true)
      expect(existsSync(join(android, name)), `falta ${name} en Android`).toBe(true)
      const a = readFileSync(join(android, name))
      const b = readFileSync(join(ios, name))
      expect(b.length).toBe(a.length)
      expect(b.equals(a)).toBe(true)
    })
  }
})
