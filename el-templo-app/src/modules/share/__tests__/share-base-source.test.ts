import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * La base compartida del año y de la pieza nueva (fase 225.1, plan 03): los archivos hoja no
 * dependen del layout ni del compositor viejos de la 223, y cada función compartida se define en
 * un solo archivo. Los chequeos leen el código sin comentarios.
 */

const SHARE_DIR = join(__dirname, '..')

function read(file: string): string {
  return readFileSync(join(SHARE_DIR, file), 'utf-8')
}

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
}

function code(file: string): string {
  return stripComments(read(file))
}

/** Rutas relativas (`./algo`) que importa o re-exporta un archivo. */
function localImports(file: string): string[] {
  return [...code(file).matchAll(/from\s+'(\.[^']*)'/g)].map((m) => m[1] ?? '')
}

function definitionsOf(name: string, pattern: string): string[] {
  return readdirSync(SHARE_DIR)
    .filter((f) => f.endsWith('.ts'))
    .filter((f) => new RegExp(pattern.replace('NAME', name)).test(code(f)))
}

describe('archivos hoja de texto', () => {
  it('text-wrap.ts no importa nada del share y define CopySegment', () => {
    expect(localImports('text-wrap.ts')).toEqual([])
    expect(code('text-wrap.ts')).toMatch(/export interface CopySegment\b/)
  })

  it('canvas-text.ts solo importa de ./text-wrap', () => {
    expect(localImports('canvas-text.ts')).toEqual(['./text-wrap'])
  })

  it('ninguna de las dos hojas usa document ni console, y text-wrap tampoco window', () => {
    for (const file of ['text-wrap.ts', 'canvas-text.ts']) {
      expect(code(file), file).not.toMatch(/\bdocument\b/)
      expect(code(file), file).not.toMatch(/\bconsole\./)
    }
    expect(code('text-wrap.ts')).not.toMatch(/\bwindow\b/)
    // canvas-text.ts recibe el contexto del lienzo: no lo pide al navegador.
    expect(code('canvas-text.ts')).not.toMatch(/\bwindow\b/)
  })

  it('el año no depende del layout ni del compositor de la 223', () => {
    for (const file of ['year-layout.ts', 'compose-year-card.ts']) {
      const imports = localImports(file)
      expect(imports, file).not.toContain('./piece-layout')
      expect(imports, file).not.toContain('./compose-piece')
    }
    expect(localImports('year-layout.ts')).toContain('./text-wrap')
    expect(localImports('compose-year-card.ts')).toContain('./canvas-text')
  })

  it('piece-layout.ts y compose-piece.ts re-exportan lo movido con los mismos nombres', () => {
    const layout = code('piece-layout.ts')
    expect(layout).toMatch(/export type \{[^}]*\bMeasure\b[^}]*\} from '\.\/text-wrap'/)
    expect(layout).toMatch(/export type \{[^}]*\bWrapStyle\b[^}]*\} from '\.\/text-wrap'/)
    expect(layout).toMatch(/export \{ wrapSegments \} from '\.\/text-wrap'/)
    const compose = code('compose-piece.ts')
    expect(compose).toMatch(
      /export \{ fontSizeOf, makeMeasure, drawSpaced \} from '\.\/canvas-text'/,
    )
  })

  it('piece-layout.ts y compose-piece.ts, sin comentarios, solo tienen líneas export … from', () => {
    for (const file of ['piece-layout.ts', 'compose-piece.ts']) {
      const lines = code(file)
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l.length > 0)
      expect(lines.length, file).toBeGreaterThan(0)
      for (const line of lines)
        expect(line, file).toMatch(/^export (type )?\{[^}]*\} from '[^']+'$/)
    }
  })
})

describe('una sola definición de cada función compartida', () => {
  it('wrapSegments se define solo en text-wrap.ts', () => {
    expect(definitionsOf('wrapSegments', 'function NAME\\b')).toEqual(['text-wrap.ts'])
  })

  it('drawSpaced, makeMeasure y fontSizeOf se definen solo en canvas-text.ts', () => {
    for (const name of ['drawSpaced', 'makeMeasure', 'fontSizeOf']) {
      expect(definitionsOf(name, 'function NAME\\b'), name).toEqual(['canvas-text.ts'])
    }
  })
})

describe('primitivas de dibujo del año', () => {
  it('compose-year-card.ts exporta las seis funciones y CardResources', () => {
    const source = code('compose-year-card.ts')
    for (const name of [
      'createCanvas',
      'releaseCanvas',
      'drawRelief',
      'drawLogo',
      'drawBlock',
      'drawText',
    ]) {
      expect(source, name).toMatch(new RegExp(`export (async )?function ${name}\\b`))
    }
    expect(source).toMatch(/export interface CardResources\b/)
    expect(source).not.toMatch(/\binterface Resources\b/)
  })

  it('drawRelief y drawLogo se definen una sola vez', () => {
    for (const name of ['drawRelief', 'drawLogo']) {
      expect(definitionsOf(name, 'function NAME\\b'), name).toEqual(['compose-year-card.ts'])
    }
  })

  it('el relieve dibuja la imagen en imageOffsetY dentro del recorte y pega el recorte en y', () => {
    const source = code('compose-year-card.ts')
    expect(source).toMatch(
      /auxCtx\.drawImage\(img, el\.x, el\.imageOffsetY \?\? 0, el\.width, height\)/,
    )
    expect(source).toMatch(/ctx\.drawImage\(aux, 0, el\.y\)/)
  })

  it('year-layout.ts declara imageOffsetY opcional en el relieve', () => {
    expect(code('year-layout.ts')).toMatch(/imageOffsetY\?: number/)
  })
})
