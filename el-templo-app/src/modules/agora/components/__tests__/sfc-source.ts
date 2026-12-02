import { expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Ayudas para las pruebas de "lectura del .vue": no hay @vue/test-utils (y no se instala), así que los .vue se leen
// como texto. La plantilla se compara con los espacios colapsados y sin comentarios.

export interface Sfc {
  template: string
  script: string
  style: string
}

export function read(base: string, relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, base)), 'utf8')
}

function stripHtmlComments(text: string): string {
  return text.replace(/<!--[\s\S]*?-->/g, '')
}

function stripCodeComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
}

export function split(source: string): Sfc {
  const scriptStart = source.indexOf('<script')
  const styleStart = source.indexOf('<style')
  return {
    template: stripHtmlComments(source.slice(0, scriptStart)).replace(/\s+/g, ' '),
    script: stripCodeComments(source.slice(scriptStart, styleStart)),
    style: styleStart < 0 ? '' : stripCodeComments(source.slice(styleStart)),
  }
}

/** Un archivo .ts (sin plantilla ni estilos): su código sin comentarios. */
export function code(source: string): string {
  return stripCodeComments(source)
}

/** Etiqueta de apertura (hasta su `>`) que contiene `marker`. */
export function openingTag(text: string, marker: string): string {
  const at = text.indexOf(marker)
  expect(at, `no se encontró ${marker}`).toBeGreaterThanOrEqual(0)
  return text.slice(text.lastIndexOf('<', at), text.indexOf('>', at) + 1)
}

/** Bloque de estilos de un selector: desde `selector {` hasta la primera llave que cierra, con espacios colapsados. */
export function styleBlock(style: string, selector: string): string {
  const at = style.indexOf(`${selector} {`)
  expect(at, `no se encontró ${selector}`).toBeGreaterThanOrEqual(0)
  return style.slice(at, style.indexOf('}', at)).replace(/\s+/g, ' ')
}

/** Cuerpo de una función del script, desde su firma hasta la llave que la cierra en la columna 0. */
export function fnBody(script: string, signature: string): string {
  const at = script.indexOf(signature)
  expect(at, `no se encontró ${signature}`).toBeGreaterThanOrEqual(0)
  return script.slice(at, script.indexOf('\n}', at))
}

export const MEASURING = ['getBoundingClientRect', 'offsetWidth', 'offsetHeight', 'ResizeObserver']

export function expectNoMeasuring(sfc: { script: string; template: string }): void {
  for (const forbidden of MEASURING) {
    expect(sfc.script, forbidden).not.toContain(forbidden)
    expect(sfc.template, forbidden).not.toContain(forbidden)
  }
}
