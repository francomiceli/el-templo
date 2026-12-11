import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 225.1, plan 05 (T-225.1-14, T-225.1-15, T-225.1-17): el compositor se lee como texto para
// fijar lo que no se ve en una prueba de comportamiento. La foto no toca la red ni ningún store,
// no se registra, ningún texto entra como marcado y ninguna medida ni color de la pieza está
// escrito acá (salen del layout).

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
}

function stripComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')
}

const COMPOSE = stripComments(read('../compose-piece-card.ts'))
const BASE = stripComments(read('../../../utils/canvas-compose.ts'))

describe('compose-piece-card.ts', () => {
  it('no importa red, stores, servicios, el generador viejo ni la anatomía', () => {
    const imports = COMPOSE.match(/from\s+'[^']+'/g) ?? []
    expect(imports.length).toBeGreaterThan(5)
    for (const line of imports) {
      expect(line).not.toMatch(/axios/)
      expect(line).not.toMatch(/src\/boot/)
      expect(line).not.toMatch(/src\/stores/)
      expect(line).not.toMatch(/src\/services/)
      expect(line).not.toMatch(/'\.\/compose-piece'/)
      expect(line).not.toMatch(/'\.\/piece-layout'/)
      expect(line).not.toMatch(/figure-canvas/)
      expect(line).not.toMatch(/components\/anatomy/)
    }
  })

  it('no toca la red ni el almacenamiento', () => {
    expect(COMPOSE).not.toMatch(/\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket/)
    expect(COMPOSE).not.toMatch(/localStorage|sessionStorage|Preferences/)
    expect(COMPOSE).not.toMatch(/http:\/\//)
    expect(COMPOSE).not.toMatch(/https:\/\//)
  })

  it('no importa ningún store ni lee el nombre del alumno', () => {
    expect(COMPOSE).not.toMatch(/useUserStore|defineStore|pinia/)
    expect(COMPOSE).not.toMatch(/firstName|lastName|fullName/)
  })

  it('no mide el DOM visible', () => {
    expect(COMPOSE).not.toMatch(/getBoundingClientRect|offsetWidth|offsetHeight|getComputedStyle/)
  })

  it('no usa console ni dibuja marcado', () => {
    expect(COMPOSE).not.toMatch(/console\./)
    expect(COMPOSE).not.toMatch(/innerHTML|insertAdjacentHTML|outerHTML/)
  })

  it('no escribe colores hexadecimales: los colores salen del layout', () => {
    expect(COMPOSE).not.toMatch(/#[0-9a-fA-F]{6}\b/)
    expect(COMPOSE).not.toMatch(/#[0-9a-fA-F]{3}\b/)
  })

  it('no escribe números de posición del layout', () => {
    for (const n of ['1347', '1665', '255']) {
      expect(COMPOSE).not.toMatch(new RegExp(`\\b${n}\\b`))
    }
  })

  it('los únicos números de sombra están en PIECE_SHADOW', () => {
    expect(COMPOSE).toMatch(/export const PIECE_SHADOW/)
    const shadow = /export const PIECE_SHADOW[\s\S]*?as const/.exec(COMPOSE)?.[0] ?? ''
    expect(shadow).toMatch(/blur: 42/)
    expect(shadow).toMatch(/blur: 9/)
    const outside = COMPOSE.replace(shadow, '')
    expect(outside).not.toMatch(/shadow\w*\s*=\s*[1-9]/)
  })

  it('los logs no mencionan la foto, el código ni el contenido de la pieza', () => {
    const calls = COMPOSE.match(/logger\.(?:warn|error|info|debug)\([\s\S]*?\}\)/g) ?? []
    expect(calls.length).toBeGreaterThanOrEqual(1)
    for (const call of calls) {
      expect(call.replace(/options\.photo !== null/g, '')).not.toMatch(/options\.photo/)
      expect(call).not.toMatch(/invite\.code/)
      expect(call).not.toMatch(/card\.hero|card\.cells|card\.title|card\.kicker/)
      expect(call).not.toMatch(/\bphoto\b\s*[,}]/)
    }
  })

  it('dibuja el relieve y el logo con las funciones del año, sin copiarlas', () => {
    expect(COMPOSE).not.toMatch(/function drawRelief/)
    expect(COMPOSE).not.toMatch(/function drawLogo/)
    expect(COMPOSE).toMatch(/drawRelief\(/)
    expect(COMPOSE).toMatch(/drawLogo\(/)
    expect(COMPOSE).toMatch(/from '\.\/compose-year-card'/)
  })

  it('arma la pieza con el layout y exporta con la misma calidad que el año', () => {
    expect(COMPOSE).toMatch(/layoutPieceCard\(/)
    expect(COMPOSE).toMatch(/CARD_JPEG_QUALITY/)
    expect(COMPOSE).toMatch(/drawCover\(/)
  })
})

describe('canvas-compose.ts', () => {
  it('no hace pedidos de red por su cuenta', () => {
    expect(BASE).not.toMatch(/\bfetch\(|axios|XMLHttpRequest/)
  })
})
