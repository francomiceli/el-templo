import { describe, it, expect } from 'vitest'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { VIDEO_ERROR_CODES } from '../src/modules/share/video-types'

// Candado de las reglas duras del plugin Android `TemploVideo` (fase 229, plan 03). Lee los .java
// como texto: no se compilan en esta máquina, así que el test vigila lo que el compilador no ve.

const appRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const javaRoot = join(appRoot, 'src-capacitor', 'plugins', 'templo-video', 'android', 'src', 'main')

function walk(dir: string): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    return statSync(full).isDirectory() ? walk(full) : [full]
  })
}

const files = walk(javaRoot).filter((f) => f.endsWith('.java'))
const sources = files.map((f) => ({ file: f, text: readFileSync(f, 'utf8') }))
const all = sources.map((s) => s.text).join('\n')
const plugin = sources.find((s) => s.file.endsWith('TemploVideoPlugin.java'))?.text ?? ''

/** Nombres de los métodos de la interfaz `TemploVideoPlugin` de la app. */
const APP_METHODS = ['isAvailable', 'pickVideo', 'recordVideo', 'compose', 'cancel', 'clearCache']

describe('fuentes Java del plugin Android', () => {
  it('hay fuentes que leer', () => {
    expect(files.length, 'no hay fuentes .java').toBeGreaterThan(0)
    expect(plugin.length, 'falta TemploVideoPlugin.java').toBeGreaterThan(0)
  })

  it('@CapacitorPlugin está al comienzo de línea y nombra TemploVideo', () => {
    expect(plugin).toMatch(/^@CapacitorPlugin\(/m)
    expect(plugin).toMatch(/name\s*=\s*"TemploVideo"/)
    expect(plugin).toMatch(/^package com\.eltemplo\.video;/m)
    expect(plugin).toMatch(/^@CapacitorPlugin\([\s\S]*?\)\s*\npublic class TemploVideoPlugin/m)
  })

  it('abre galería y cámara con startActivityForResult del plugin y su @ActivityCallback', () => {
    expect(plugin).toContain('startActivityForResult(call, intent, "onPickResult")')
    expect(plugin).toContain('startActivityForResult(call, intent, "onRecordResult")')
    for (const name of ['onPickResult', 'onRecordResult']) {
      expect(plugin, name).toMatch(
        new RegExp(`@ActivityCallback\\s+private void ${name}\\(PluginCall call, ActivityResult`),
      )
    }
    expect((plugin.match(/@ActivityCallback/g) ?? []).length).toBe(2)
  })

  it('no usa lanzadores propios, base64, APIs nuevas de colecciones ni micrófono', () => {
    for (const banned of [
      'registerForActivityResult',
      'ActivityResultLauncher',
      'Base64',
      'base64',
      'List.of(',
      'Map.of(',
      'RECORD_AUDIO',
    ]) {
      expect(all.includes(banned), banned).toBe(false)
    }
  })

  it('posterPath es siempre file:// (Uri.fromFile + toString), nunca una ruta suelta', () => {
    expect(plugin).toMatch(/put\("posterPath",\s*Uri\.fromFile\([^)]*\)\.toString\(\)\)/)
    expect(all).not.toMatch(/posterPath[^\n]*getAbsolutePath\(\)/)
  })

  it('la grabación usa tope de duración, archivo de salida y FileProvider', () => {
    expect(all).toContain('EXTRA_DURATION_LIMIT')
    expect(all).toContain('EXTRA_OUTPUT')
    expect(all).toContain('FileProvider.getUriForFile')
    expect(all).toContain('.fileprovider')
  })

  it('todo reject(...) con código usa uno de VIDEO_ERROR_CODES', () => {
    const codes = new Set<string>(VIDEO_ERROR_CODES)
    const rejects = [...all.matchAll(/reject\(\s*"[^"]*"\s*,\s*"([A-Z_]+)"/g)].map(
      (m) => m[1] ?? '',
    )
    expect(rejects.length).toBeGreaterThan(0)
    for (const code of rejects) expect(codes.has(code), code).toBe(true)
  })

  it('ningún reject(...) queda sin código', () => {
    // reject("texto") a secas o con solo excepción llegaría al puente sin código
    const bare = [...all.matchAll(/\.reject\(([^;]*)\);/g)]
      .map((m) => m[1] ?? '')
      .filter((args) => !/"\s*,\s*"[A-Z_]+"/.test(args))
    expect(bare).toEqual([])
  })

  it('todo @PluginMethod es un método de la interfaz de la app', () => {
    const names = [...plugin.matchAll(/@PluginMethod\s+public void (\w+)\(/g)].map(
      (m) => m[1] ?? '',
    )
    expect(names.length).toBeGreaterThan(0)
    for (const name of names) expect(APP_METHODS.includes(name), name).toBe(true)
    expect((plugin.match(/@PluginMethod/g) ?? []).length).toBe(names.length)
  })

  it('los dos callbacks salen sin hacer nada si la llamada es null', () => {
    expect((plugin.match(/if \(call == null\) return;/g) ?? []).length).toBeGreaterThanOrEqual(2)
  })

  it('lee metadatos en un hilo aparte y apaga el ejecutor al destruirse', () => {
    expect(plugin).toContain('Executors.newSingleThreadExecutor()')
    expect(plugin).toMatch(/handleOnDestroy\(\)[\s\S]*?shutdown/)
  })

  it('el permiso de cámara está declarado en el plugin y no hay otros', () => {
    expect(plugin).toMatch(
      /@Permission\(alias = "camera", strings = \{ Manifest\.permission\.CAMERA \}\)/,
    )
    expect((plugin.match(/@Permission\(/g) ?? []).length).toBe(1)
  })
})
