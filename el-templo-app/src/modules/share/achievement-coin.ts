// Fase 226 (plan 09, D-22, D-23, D-25): la moneda de las hazañas. ÚNICA fuente: la barra de Mi
// Templo, «Mis hazañas», el aviso y la pieza que se comparte usan este mismo SVG (si se dibujara una
// vez para la pantalla y otra para el lienzo, se desalinearían).
//
// Dirección de arte A del sketch 059 («Monedas»), portada línea por línea: borde irregular de
// dracma, gráfila de puntos, símbolo en relieve de tres capas. La que todavía no se ganó es un
// cospel gris sin acuñar con el símbolo apenas insinuado. «La Histórica» lleva un reloj de arena
// (D-25). Metales (Franco, 2026-12-14): bronce, plata y oro según el escalón. Antes eran bronce y
// cobre, con el dorado reservado al Aura, pero en la barra las cuatro monedas se veían casi iguales.
// El oro de las monedas es el «oro viejo» del sketch 059, más oscuro que la ficha de Aura.
//
// Por qué el SVG no lleva texto y sí ancho y alto explícitos: un SVG usado como imagen no usa las
// fuentes de la página (el número saldría en una tipografía cualquiera) y WebKit dibuja en el
// lienzo, con tamaño 0, un SVG sin medidas propias. El número («×3», «12 meses») va aparte: es CSS en
// pantalla y lo escribe el lienzo en la pieza (`contramarkSvg` es solo el fondo de esa contramarca).
//
// Seguridad (T-226-22): el SVG sale únicamente de parámetros acotados (medallita, metal, tamaño
// entero validado, color en hex de seis cifras). Nunca entra un texto del servidor. Las pantallas lo
// muestran como imagen con `coinDataUrl` en un `<img>`, jamás con `v-html`: así no hay marcado
// insertado y los ids de los degradés no chocan entre monedas.
//
// Archivo puro: sin DOM, sin lienzo, sin efectos.

import { MEDAL_ORDER } from './achievement-types'
import type { MedalKey } from './achievement-types'

export type CoinMetal = 'bronce' | 'plata' | 'oro' | 'gris'

interface CoinMetalColors {
  /** Cuatro paradas del degradé radial, de la luz a la sombra. */
  g: [string, string, string, string]
  base: string
  hi: string
  lo: string
  rim: string
}

/**
 * Bronce, oro y gris: los valores de `METALS` del sketch 059. Plata: una plata cálida (sin azul),
 * bien más clara y con más contraste que el gris de la moneda sin ganar.
 */
export const COIN_METALS: Record<CoinMetal, CoinMetalColors> = {
  bronce: {
    g: ['#f3c99c', '#c98a55', '#99592f', '#6a3a1d'],
    base: '#b8723f',
    hi: '#ffdcb6',
    lo: '#46220c',
    rim: '#7a4423',
  },
  plata: {
    g: ['#fdfcf9', '#d9d5cd', '#a8a39a', '#6b665f'],
    base: '#c9c4bb',
    hi: '#ffffff',
    lo: '#3f3b36',
    rim: '#77726a',
  },
  oro: {
    g: ['#fbe9b4', '#ddb86a', '#b0843e', '#7d5a26'],
    base: '#cfa452',
    hi: '#fff4cc',
    lo: '#5a3c12',
    rim: '#8a642c',
  },
  gris: {
    g: ['#c9c2b8', '#aca59b', '#938c82', '#7a746b'],
    base: '#c3bdb4',
    hi: '#f2eee8',
    lo: '#9a9389',
    rim: '#9d968c',
  },
}

/**
 * Desde qué valor la moneda sube de metal; por debajo de `plata` es bronce. Antigüedad en meses (1
 * año plata, 2 años oro), sesiones por escalón, especiales y podio por cantidad.
 */
const METAL_FROM: Record<MedalKey, { plata: number; oro: number }> = {
  tenure: { plata: 12, oro: 24 },
  sessions: { plata: 100, oro: 200 },
  specials: { plata: 5, oro: 10 },
  podium: { plata: 3, oro: 5 },
}

/**
 * Metal de la moneda. `value` es el escalón de antigüedad (meses) o de sesiones, y la CANTIDAD en
 * especiales y podio (lo mismo que dice su contramarca). Sin dato o en cero: la moneda gris.
 */
export function coinMetalOf(key: MedalKey, value: number | null): CoinMetal {
  if (value === null || !(value > 0)) return 'gris'
  const from = METAL_FROM[key]
  if (value >= from.oro) return 'oro'
  return value >= from.plata ? 'plata' : 'bronce'
}

/**
 * Metal de UN podio puntual (la pieza que se comparte y su aviso): sale del puesto, como en un
 * podio de verdad. 1.º oro, 2.º plata y 3.º bronce.
 */
export function podiumPlaceMetal(place: number): CoinMetal {
  if (place === 1) return 'oro'
  return place === 2 ? 'plata' : 'bronce'
}

/** Estrella de diez puntas (R punta, r hueco), igual que `star` del sketch. */
function starPath(cx: number, cy: number, outer: number, inner: number): string {
  let d = ''
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5
    const radius = i % 2 ? inner : outer
    d += `${i ? 'L' : 'M'}${(cx + radius * Math.cos(angle)).toFixed(1)} ${(cy + radius * Math.sin(angle)).toFixed(1)}`
  }
  return `${d}Z`
}

/** Símbolo de cada medallita, dibujado en una caja de 100 x 100 con el color pedido. */
export const COIN_SYMBOLS: Record<MedalKey, (color: string) => string> = {
  // Reloj de arena: dos tapas, dos curvas y la arena arriba y abajo (D-25).
  tenure: (c) =>
    `<g fill="none" stroke="${c}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"><path d="M27 12 H73 M27 88 H73"/><path d="M33 12 C33 37 47 43 47 50 C47 57 33 63 33 88 M67 12 C67 37 53 43 53 50 C53 57 67 63 67 88"/></g><path fill="${c}" d="M41 80 C43 71 47 67 50 64 C53 67 57 71 59 80 Z M42 24 H58 C55 30 52 33 50 35 C48 33 45 30 42 24 Z"/>`,
  // Anillas.
  sessions: (c) =>
    `<g fill="none" stroke="${c}" stroke-width="8" stroke-linecap="round"><path d="M36 12 V43 M64 12 V43"/><circle cx="36" cy="58" r="13.5"/><circle cx="64" cy="58" r="13.5"/></g>`,
  // Antorcha.
  specials: (c) =>
    `<g fill="${c}"><path d="M50 8 C64 23 67 36 58 47 C57 41 53 38 51 33 C49 40 43 42 42 48 C34 38 38 22 50 8 Z"/><path d="M33 50 H67 L59 61 H41 Z"/><path d="M44 63 H56 L53 92 H47 Z"/></g>`,
  // Podio con estrella.
  podium: (c) =>
    `<g fill="${c}"><path d="M8 58 H33 V88 H8 Z M37 40 H63 V88 H37 Z M67 66 H92 V88 H67 Z"/><path d="${starPath(50, 22, 12, 5)}"/></g>`,
}

/** Borde irregular de dracma: 44 puntos, siempre los mismos para la misma semilla. */
export function coinPolygon(seed: number): string {
  const points: string[] = []
  for (let i = 0; i < 44; i++) {
    const angle = (i / 44) * Math.PI * 2
    const noise = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453
    const radius = 46.5 + (noise - Math.floor(noise) - 0.5) * 4.2 + Math.sin(angle * 3 + seed) * 1.4
    points.push(
      `${(50 + radius * Math.cos(angle)).toFixed(1)},${(50 + radius * Math.sin(angle)).toFixed(1)}`,
    )
  }
  return points.join(' ')
}

const MIN_SIZE = 8
const MAX_SIZE = 1080

function assertSize(size: number, what: string): void {
  if (!Number.isInteger(size) || size < MIN_SIZE || size > MAX_SIZE) {
    throw new Error(`${what}: el tamaño tiene que ser un entero entre ${MIN_SIZE} y ${MAX_SIZE}`)
  }
}

/** La moneda en SVG, sin texto. `size` es el lado en píxeles (entero entre 8 y 1080). */
export function coinSvg(input: { key: MedalKey; metal: CoinMetal; size: number }): string {
  const { key, metal, size } = input
  assertSize(size, 'coinSvg')
  const colors = COIN_METALS[metal]
  const earned = metal !== 'gris'
  const id = `coin-${key}-${metal}`
  const seed = MEDAL_ORDER.indexOf(key) + 1
  const symbol = COIN_SYMBOLS[key]
  const big = size >= 60

  let beads = ''
  if (earned) {
    const total = big ? 36 : 22
    for (let i = 0; i < total; i++) {
      const angle = (i / total) * Math.PI * 2
      beads += `<circle cx="${(50 + 41.5 * Math.cos(angle)).toFixed(1)}" cy="${(50 + 41.5 * Math.sin(angle)).toFixed(1)}" r="${big ? 1.3 : 1.7}" fill="${colors.rim}" opacity=".7"/>`
    }
  }

  const place = `translate(50 ${earned ? 45 : 50}) scale(.7) translate(-50 -50)`
  const relief = earned
    ? `<g transform="${place}"><g transform="translate(2.6 3.2)" opacity=".85">${symbol(colors.lo)}</g><g transform="translate(-1.6 -1.6)">${symbol(colors.hi)}</g>${symbol(colors.base)}</g>`
    : `<g transform="${place}" opacity=".5"><g transform="translate(1.4 1.6)">${symbol('#7c766d')}</g>${symbol('#b2aba1')}</g><path d="M24 30 L40 24 M62 74 L78 64 M30 70 L36 76" stroke="#9c958b" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>`

  const poly = coinPolygon(seed)
  const inner = earned
    ? `<circle cx="50" cy="50" r="38" fill="none" stroke="${colors.lo}" stroke-width="1.2" opacity=".35"/>`
    : ''

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">` +
    `<defs><radialGradient id="${id}" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="${colors.g[0]}"/><stop offset=".45" stop-color="${colors.g[1]}"/><stop offset=".85" stop-color="${colors.g[2]}"/><stop offset="1" stop-color="${colors.g[3]}"/></radialGradient></defs>` +
    `<polygon points="${poly}" fill="${colors.g[3]}" transform="translate(1.5 2.5)" opacity="${earned ? '.55' : '.25'}"/>` +
    `<polygon points="${poly}" fill="url(#${id})"/>` +
    `${inner}${beads}${relief}</svg>`
  )
}

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/

/**
 * Halo claro que va detrás de la moneda en la pieza (`.card .halo` del sketch): círculo con degradé
 * radial, opaco al centro y transparente hacia el borde (.92 en 0, .75 al 38 %, 0 al 70 %).
 */
export function haloSvg(size: number, colorHex: string): string {
  assertSize(size, 'haloSvg')
  if (!HEX_COLOR.test(colorHex))
    throw new Error('haloSvg: el color tiene que ser un hex de seis cifras')
  const half = size / 2
  // El degradé de CSS `radial-gradient(circle, ...)` llega a la esquina: el radio es media diagonal.
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">` +
    `<defs><radialGradient id="halo" cx=".5" cy=".5" r=".7071"><stop offset="0" stop-color="${colorHex}" stop-opacity=".92"/><stop offset=".38" stop-color="${colorHex}" stop-opacity=".75"/><stop offset=".7" stop-color="${colorHex}" stop-opacity="0"/></radialGradient></defs>` +
    `<circle cx="${half}" cy="${half}" r="${half}" fill="url(#halo)"/></svg>`
  )
}

/**
 * Fondo de la contramarca de la pieza (`.coin .cm` del sketch): rectángulo de radio .32 del alto,
 * degradé vertical oscuro y borde de 1 px. Sin texto: el número lo escribe el lienzo encima. En
 * pantalla la contramarca es CSS; esto lo usa solo la pieza.
 */
export function contramarkSvg(width: number, height: number): string {
  for (const medida of [width, height]) {
    if (!Number.isInteger(medida) || medida < 1 || medida > 2 * MAX_SIZE) {
      throw new Error('contramarkSvg: las medidas tienen que ser enteros positivos')
    }
  }
  const radius = Number((height * 0.32).toFixed(2))
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<defs><linearGradient id="contramarca" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a322b"/><stop offset="1" stop-color="#26201b"/></linearGradient></defs>` +
    `<rect x=".5" y=".5" width="${width - 1}" height="${height - 1}" rx="${radius}" ry="${radius}" fill="url(#contramarca)" stroke="rgb(240,213,143)" stroke-opacity=".55" stroke-width="1"/></svg>`
  )
}

/** Data URL de un SVG, para un `<img>` o para dibujarlo en el lienzo. */
export function coinDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}
