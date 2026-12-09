import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 223, plan 09 (T-223-37, T-223-38, T-223-39, T-223-40): el generador de la imagen se lee como
// texto para fijar lo que no se ve en una prueba de comportamiento: la foto no toca la red ni
// ningún store, la imagen no lee el nombre del alumno, el texto nunca entra como marcado y
// ninguna medida del sketch está escrita suelta (todas salen de `PIECE`).

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
}

function stripComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')
}

const COMPOSE = stripComments(read('../compose-piece.ts'))
const FIGURE = stripComments(read('../figure-canvas.ts'))
const BASE = stripComments(read('../../../utils/canvas-compose.ts'))

describe('compose-piece.ts', () => {
  it('no toca la red: ni fetch, ni axios, ni el cliente de la app', () => {
    expect(COMPOSE).not.toMatch(/\bfetch\(/)
    expect(COMPOSE).not.toMatch(/axios/)
    expect(COMPOSE).not.toMatch(/boot\/axios/)
    expect(COMPOSE).not.toMatch(/XMLHttpRequest|sendBeacon|WebSocket/)
  })

  it('no importa ningún store ni lee el nombre del alumno', () => {
    expect(COMPOSE).not.toMatch(/useUserStore|defineStore|pinia/)
    expect(COMPOSE).not.toMatch(/firstName|lastName|fullName/)
    expect(COMPOSE).not.toMatch(/localStorage|sessionStorage|Preferences/)
  })

  it('arma la pieza con las funciones de base y la figura', () => {
    expect(COMPOSE).toContain('layoutPiece(')
    expect(COMPOSE).toContain('canvasToJpegBlob(')
    expect(COMPOSE).toContain('drawFigure(')
  })

  it('no lleva medidas sueltas del sketch: todas salen de PIECE', () => {
    for (const n of ['1470', '1650', '768', '1020', '1080', '1920']) {
      expect(COMPOSE).not.toMatch(new RegExp(`\\b${n}\\b`))
    }
  })

  it('no escribe direcciones web ni dibuja marcado', () => {
    expect(COMPOSE).not.toMatch(/https?:\/\//)
    expect(COMPOSE).not.toMatch(/innerHTML|insertAdjacentHTML|outerHTML/)
  })

  it('no mide el DOM visible', () => {
    expect(COMPOSE).not.toMatch(/getBoundingClientRect|offsetWidth|offsetHeight|getComputedStyle/)
  })

  it('no registra la foto ni el contenido completo de la pieza', () => {
    const logCalls =
      COMPOSE.match(/logger\.(?:warn|error|info|debug)\([\s\S]*?\n {0,4}\}?\)/g) ?? []
    expect(logCalls.length).toBeGreaterThan(0)
    for (const call of logCalls) {
      expect(call).not.toMatch(/options\.photo|\bphoto\b\s*[,}]/)
      expect(call).not.toMatch(/\bspec\b\s*[,}]|spec\.content|spec\.invite/)
    }
  })
})

describe('figure-canvas.ts', () => {
  it('solo dibuja el frente y no depende de nada externo', () => {
    expect(FIGURE).not.toMatch(/outline\[1\]|figure\.back/)
    expect(FIGURE).not.toMatch(/\bfetch\(|axios|<img|new Image/)
  })

  it('el svg de medición se quita siempre y los colores salen de PIECE', () => {
    expect(FIGURE).toMatch(/finally\s*\{\s*svg\.remove\(\)/)
    expect(FIGURE).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/)
  })
})

describe('canvas-compose.ts', () => {
  it('no hace pedidos de red por su cuenta', () => {
    expect(BASE).not.toMatch(/\bfetch\(|axios|XMLHttpRequest/)
  })
})
