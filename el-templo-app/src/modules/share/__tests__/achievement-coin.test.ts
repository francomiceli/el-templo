import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { MEDAL_ORDER } from '../achievement-types'
import type { MedalKey } from '../achievement-types'
import {
  COIN_METALS,
  COIN_SYMBOLS,
  coinDataUrl,
  coinMetalOf,
  coinPolygon,
  coinSvg,
  contramarkSvg,
  haloSvg,
} from '../achievement-coin'
import type { CoinMetal } from '../achievement-coin'

// Fase 226, plan 09 (D-22, D-23, D-25): la moneda de las hazañas, una sola fuente en SVG. Dirección
// A del sketch 059 (dracma acuñado), bronce y cobre, sin oro (el dorado es del Aura), sin texto
// adentro y con tamaño explícito (WebKit dibuja un SVG sin tamaño como 0 x 0 en el lienzo).

const ORO = ['#cfa452', '#ddb86a', '#b0843e', '#fbe9b4']
const BRONCE_DEL_SKETCH = ['#f3c99c', '#c98a55', '#99592f', '#6a3a1d', '#b8723f', '#ffdcb6']
// En la gris solo cuentan las paradas del degradé: el símbolo lleva sus propios grises fijos.
const GRIS_DEL_SKETCH = ['#c9c2b8', '#aca59b', '#938c82', '#7a746b']

function count(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1
}

describe('coinSvg: forma del SVG', () => {
  it('lleva ancho y alto explícitos, viewBox 0 0 100 100 y ningún texto', () => {
    const svg = coinSvg({ key: 'sessions', metal: 'bronce', size: 34 })
    expect(svg.startsWith('<svg')).toBe(true)
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"')
    expect(svg).toContain('width="34"')
    expect(svg).toContain('height="34"')
    expect(svg).toContain('viewBox="0 0 100 100"')
    expect(svg).not.toContain('<text')
  })

  it('es determinista y cada medallita sale distinta', () => {
    const a = coinSvg({ key: 'tenure', metal: 'bronce', size: 72 })
    expect(coinSvg({ key: 'tenure', metal: 'bronce', size: 72 })).toBe(a)
    const claves = MEDAL_ORDER.map((key) => coinSvg({ key, metal: 'bronce', size: 72 }))
    expect(new Set(claves).size).toBe(4)
    expect(a).toContain('id="coin-tenure-bronce"')
  })

  it('el borde irregular depende de la medallita', () => {
    const polys = new Set(MEDAL_ORDER.map((_, i) => coinPolygon(i + 1)))
    expect(polys.size).toBe(4)
  })

  it('con size inválido lanza', () => {
    for (const size of [0, 7, 1081, 12.5, Number.NaN]) {
      expect(() => coinSvg({ key: 'tenure', metal: 'bronce', size })).toThrow()
    }
    expect(() => coinSvg({ key: 'tenure', metal: 'bronce', size: 8 })).not.toThrow()
    expect(() => coinSvg({ key: 'tenure', metal: 'bronce', size: 1080 })).not.toThrow()
  })
})

describe('coinSvg: ganada y sin ganar', () => {
  it('la ganada lleva gráfila: 22 puntos a 34 px y 36 a 72 px', () => {
    const chica = coinSvg({ key: 'sessions', metal: 'bronce', size: 34 })
    const grande = coinSvg({ key: 'sessions', metal: 'bronce', size: 72 })
    expect(count(chica, 'r="1.7"')).toBe(22)
    expect(count(grande, 'r="1.3"')).toBe(36)
    expect(count(chica, 'r="1.3"')).toBe(0)
  })

  it('el corte entre chica y grande es 60 px', () => {
    expect(count(coinSvg({ key: 'podium', metal: 'cobre', size: 59 }), 'r="1.7"')).toBe(22)
    expect(count(coinSvg({ key: 'podium', metal: 'cobre', size: 60 }), 'r="1.3"')).toBe(36)
  })

  it('la gris no lleva gráfila ni círculo interior; lleva las rayas y el símbolo al .5', () => {
    const gris = coinSvg({ key: 'specials', metal: 'gris', size: 72 })
    expect(count(gris, 'r="1.3"')).toBe(0)
    expect(count(gris, 'r="1.7"')).toBe(0)
    expect(gris).not.toContain('r="38"')
    expect(gris).toContain('M24 30 L40 24 M62 74 L78 64 M30 70 L36 76')
    expect(gris).toContain('opacity=".5"')
    const ganada = coinSvg({ key: 'specials', metal: 'bronce', size: 72 })
    expect(ganada).toContain('r="38"')
    expect(ganada).not.toContain('M24 30 L40 24')
  })

  it('la ganada tiene el relieve en tres capas (sombra, luz, base) y la gris solo dos', () => {
    const b = COIN_METALS.bronce
    const ganada = coinSvg({ key: 'sessions', metal: 'bronce', size: 72 })
    expect(ganada).toContain(`stroke="${b.lo}"`)
    expect(ganada).toContain(`stroke="${b.hi}"`)
    expect(ganada).toContain(`stroke="${b.base}"`)
    const gris = coinSvg({ key: 'sessions', metal: 'gris', size: 72 })
    expect(gris).toContain('stroke="#7c766d"')
    expect(gris).toContain('stroke="#b2aba1"')
  })
})

describe('metales: bronce y cobre, sin oro', () => {
  it('bronce y gris llevan los colores exactos del sketch', () => {
    const bronce = coinSvg({ key: 'tenure', metal: 'bronce', size: 72 })
    for (const color of BRONCE_DEL_SKETCH) expect(bronce).toContain(color)
    const gris = coinSvg({ key: 'tenure', metal: 'gris', size: 72 })
    for (const color of GRIS_DEL_SKETCH) expect(gris).toContain(color)
  })

  it('el cobre lleva los colores de COIN_METALS.cobre', () => {
    const cobre = COIN_METALS.cobre
    expect(cobre.g).toEqual(['#f6c2a6', '#d07a52', '#a24a2c', '#6e2a17'])
    expect(cobre.base).toBe('#bd6440')
    const svg = coinSvg({ key: 'podium', metal: 'cobre', size: 72 })
    for (const color of [...cobre.g, cobre.base, cobre.hi, cobre.lo, cobre.rim]) {
      expect(svg).toContain(color)
    }
  })

  it('ninguna combinación de medallita, metal y tamaño contiene el oro del sketch', () => {
    const metales: CoinMetal[] = ['bronce', 'cobre', 'gris']
    for (const key of MEDAL_ORDER) {
      for (const metal of metales) {
        for (const size of [34, 72, 300]) {
          const svg = coinSvg({ key, metal, size }).toLowerCase()
          for (const oro of ORO) expect(svg).not.toContain(oro)
        }
      }
    }
    expect(JSON.stringify(COIN_METALS).toLowerCase()).not.toMatch(/cfa452|ddb86a|b0843e|fbe9b4/)
  })

  it('ningún color de la paleta de monedas es azul', () => {
    for (const metal of Object.values(COIN_METALS)) {
      for (const hex of [...metal.g, metal.base, metal.hi, metal.lo, metal.rim]) {
        const r = parseInt(hex.slice(1, 3), 16)
        const b = parseInt(hex.slice(5, 7), 16)
        expect(b).toBeLessThanOrEqual(r)
      }
    }
  })
})

describe('coinMetalOf', () => {
  it('sin dato o en cero es la moneda gris', () => {
    expect(coinMetalOf('sessions', null)).toBe('gris')
    expect(coinMetalOf('podium', 0)).toBe('gris')
    expect(coinMetalOf('tenure', null)).toBe('gris')
  })

  it('sesiones: bronce hasta 50, cobre desde 100', () => {
    expect(coinMetalOf('sessions', 25)).toBe('bronce')
    expect(coinMetalOf('sessions', 50)).toBe('bronce')
    expect(coinMetalOf('sessions', 100)).toBe('cobre')
    expect(coinMetalOf('sessions', 150)).toBe('cobre')
  })

  it('antigüedad: bronce a los 6 meses, cobre desde el año', () => {
    expect(coinMetalOf('tenure', 3)).toBe('bronce')
    expect(coinMetalOf('tenure', 6)).toBe('bronce')
    expect(coinMetalOf('tenure', 12)).toBe('cobre')
    expect(coinMetalOf('tenure', 24)).toBe('cobre')
  })

  it('especiales y podio: la cantidad, cobre desde 5', () => {
    expect(coinMetalOf('specials', 1)).toBe('bronce')
    expect(coinMetalOf('specials', 5)).toBe('cobre')
    expect(coinMetalOf('podium', 4)).toBe('bronce')
    expect(coinMetalOf('podium', 5)).toBe('cobre')
  })
})

describe('símbolos (D-25)', () => {
  it('«La Histórica» lleva el reloj de arena', () => {
    expect(COIN_SYMBOLS.tenure('#000')).toContain('M27 12 H73 M27 88 H73')
  })

  it('hay un símbolo por medallita, cada uno distinto y pintado con el color pedido', () => {
    const llaves: MedalKey[] = ['tenure', 'sessions', 'specials', 'podium']
    const dibujos = llaves.map((key) => COIN_SYMBOLS[key]('#123456'))
    expect(new Set(dibujos).size).toBe(4)
    for (const dibujo of dibujos) expect(dibujo).toContain('#123456')
    expect(Object.keys(COIN_SYMBOLS).sort()).toEqual([...llaves].sort())
  })

  it('las anillas son dos círculos y el podio lleva la estrella de diez puntas', () => {
    expect(count(COIN_SYMBOLS.sessions('#000'), '<circle')).toBe(2)
    const d = COIN_SYMBOLS.podium('#000')
    const estrella = d.slice(d.lastIndexOf('d="') + 3, d.lastIndexOf('"'))
    expect(count(estrella, 'L')).toBe(9)
  })
})

describe('coinPolygon', () => {
  it('son 44 puntos dentro de 0..100 y siempre los mismos', () => {
    const poly = coinPolygon(1)
    const pares = poly.split(' ')
    expect(pares).toHaveLength(44)
    for (const par of pares) {
      const [x, y] = par.split(',').map(Number)
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThanOrEqual(100)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y).toBeLessThanOrEqual(100)
    }
    expect(coinPolygon(1)).toBe(poly)
  })
})

describe('haloSvg', () => {
  it('lleva tamaño explícito, un degradé radial y ningún texto', () => {
    const svg = haloSvg(750, '#f2ede5')
    expect(svg).toContain('width="750"')
    expect(svg).toContain('height="750"')
    expect(svg).toContain('<radialGradient')
    expect(svg).toContain('#f2ede5')
    expect(svg).not.toContain('<text')
  })

  it('el degradé es .92 en el centro, .75 al 38 % y 0 al 70 %', () => {
    const svg = haloSvg(250, '#f2ede5')
    expect(svg).toContain('offset="0" stop-color="#f2ede5" stop-opacity=".92"')
    expect(svg).toContain('offset=".38" stop-color="#f2ede5" stop-opacity=".75"')
    expect(svg).toContain('offset=".7" stop-color="#f2ede5" stop-opacity="0"')
  })

  it('rechaza un tamaño o un color que no sea de la paleta', () => {
    expect(() => haloSvg(0, '#f2ede5')).toThrow()
    expect(() => haloSvg(250, 'red')).toThrow()
    expect(() => haloSvg(250, '#f2ede5"/><script>')).toThrow()
  })
})

describe('contramarkSvg', () => {
  it('es el fondo de la contramarca: rectángulo redondeado, degradé y borde, sin texto', () => {
    const svg = contramarkSvg(120, 60)
    expect(svg).toContain('width="120"')
    expect(svg).toContain('height="60"')
    expect(svg).toContain('rx="19.2"')
    expect(svg).toContain('#3a322b')
    expect(svg).toContain('#26201b')
    expect(svg).not.toContain('<text')
  })

  it('con medidas inválidas lanza', () => {
    expect(() => contramarkSvg(0, 60)).toThrow()
    expect(() => contramarkSvg(120, 12.5)).toThrow()
  })
})

describe('coinDataUrl', () => {
  it('es un data URL que decodificado devuelve el mismo SVG', () => {
    const svg = coinSvg({ key: 'podium', metal: 'cobre', size: 34 })
    const url = coinDataUrl(svg)
    const prefijo = 'data:image/svg+xml;charset=utf-8,'
    expect(url.startsWith(prefijo)).toBe(true)
    expect(decodeURIComponent(url.slice(prefijo.length))).toBe(svg)
  })
})

describe('fuente del archivo', () => {
  const SOURCE = readFileSync(
    fileURLToPath(new URL('../achievement-coin.ts', import.meta.url)),
    'utf8',
  )

  it('es puro: no toca el DOM, el lienzo ni la consola', () => {
    for (const palabra of ['document', 'window', 'getContext', 'Image', 'console']) {
      expect(SOURCE).not.toContain(palabra)
    }
  })

  it('no dibuja texto y no nombra el oro del sketch', () => {
    expect(SOURCE).not.toContain('<text')
    for (const oro of ORO) expect(SOURCE.toLowerCase()).not.toContain(oro)
  })

  it('no hay ningún búho', () => {
    expect(SOURCE.toLowerCase()).not.toMatch(/b[uú]ho|owl/)
  })
})
