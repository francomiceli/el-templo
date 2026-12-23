import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Candado de la fase 225.1 (plan 07b, D-04 y D-14): lo que se borró con el generador de la 223
 * (dibujo de la figura, mapa de músculos, rutas y fondo anterior) no puede volver, y el contrato de
 * la pieza en la app tiene que ser el mismo que el del servidor. Los chequeos leen el código sin
 * comentarios, y se saltean las carpetas `__tests__`: los tests pueden nombrar los símbolos
 * justamente para prohibirlos.
 */

const SRC = join(__dirname, '..', '..', '..')
const SHARE_DIR = join(SRC, 'modules', 'share')
const API_TYPES = join(SRC, '..', '..', 'el-templo-api', 'src', 'modules', 'share', 'types.ts')

function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^\s*\/\/.*$/gm, '')
}

function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) {
      if (name === '__tests__') return []
      if (relative(SRC, full).split('\\').join('/') === 'components/anatomy') return []
      return listFiles(full)
    }
    return /\.(ts|vue)$/.test(name) ? [full] : []
  })
}

const ALL_FILES = listFiles(SRC)
const SHARE_FILES = ALL_FILES.filter((f) => f.startsWith(SHARE_DIR))

function codeOf(file: string): string {
  return stripComments(readFileSync(file, 'utf8'))
}

function shown(file: string): string {
  return relative(SRC, file).split('\\').join('/')
}

/** Los archivos que se borraron en el plan 07: el generador y sus tests. */
const DELETED_FILES = [
  'modules/share/figure-canvas.ts',
  'modules/share/__tests__/figure-canvas.test.ts',
  'modules/share/__tests__/piece-layout.test.ts',
  'modules/share/__tests__/compose-piece.test.ts',
  'modules/share/__tests__/compose-piece-source.test.ts',
]

/** Símbolos y textos del generador de la 223, del mapa de músculos y de las rutas. */
const FORBIDDEN = [
  'PieceRoute',
  'MAX_PIECE_ROUTES',
  'listedRoutes',
  'litZonesOf',
  'ROUTES_WRAP_STYLE',
  'rightWithFigure',
  'figurePalette',
  'heroCompact',
  'drawFigure',
  'measureFigureBox',
  'layoutPiece(',
  'composePiece(',
  'inviteLineSegments',
  'NO_PHOTO_FILTER',
  'LO QUE TRABAJ',
  'MAYOR INTENSIDAD',
]

/**
 * Los cinco archivos del generador nuevo: son los ÚNICOS donde se busca el fondo anterior. No se
 * amplía a toda la carpeta porque la imagen sigue en la app (la usa Ágora) y la pantalla de prueba
 * de desarrollo la carga como foto de ejemplo.
 */
const GENERATOR_FILES = [
  'modules/share/piece-card-layout.ts',
  'modules/share/compose-piece-card.ts',
  'modules/share/piece-copy.ts',
  'pages/SharePage.vue',
  'modules/share/components/SharePieceSplash.vue',
]

/** Las claves de la interfaz `PieceContent` de un archivo `types.ts`, en el orden declarado. */
function pieceContentKeys(source: string): string[] {
  const match = /export interface PieceContent \{([\s\S]*?)\n\}/.exec(stripComments(source))
  if (match === null) return []
  return [...(match[1] ?? '').matchAll(/^\s*(\w+)\??\s*:/gm)].map((m) => m[1] ?? '')
}

describe('lo que se borró de la 223 no vuelve', () => {
  it.each(DELETED_FILES)('no existe %s', (file) => {
    expect(existsSync(join(SRC, file))).toBe(false)
  })

  it('recorre los archivos de la app (el candado no está mirando una carpeta vacía)', () => {
    expect(ALL_FILES.length).toBeGreaterThan(100)
    expect(SHARE_FILES.length).toBeGreaterThan(10)
    expect(ALL_FILES.some((f) => f.includes('__tests__'))).toBe(false)
    expect(ALL_FILES.some((f) => shown(f).startsWith('components/anatomy/'))).toBe(false)
  })

  it.each(FORBIDDEN)('ningún archivo de la app nombra «%s»', (symbol) => {
    const found = ALL_FILES.filter((f) => codeOf(f).includes(symbol)).map(shown)
    expect(found).toEqual([])
  })

  it('el generador de piezas no importa nada de anatomía', () => {
    const files = [...SHARE_FILES, join(SRC, 'pages', 'SharePage.vue')]
    const found = files.filter((f) => /anatomy/.test(codeOf(f))).map(shown)
    expect(found).toEqual([])
  })

  it('el fondo anterior no está en el generador (D-04)', () => {
    for (const file of GENERATOR_FILES) {
      const full = join(SRC, file)
      expect(existsSync(full), `${file} existe`).toBe(true)
      expect(readFileSync(full, 'utf8'), file).not.toContain('agora-olimpo')
    }
  })

  it('ningún archivo de modules/share usa las rutas del contrato viejo', () => {
    const found = SHARE_FILES.filter((f) => /content\.routes|\broutes\s*:/.test(codeOf(f))).map(
      shown,
    )
    expect(found).toEqual([])
  })
})

describe('el contrato de la pieza coincide con el del servidor (T-225.1-22)', () => {
  const EXPECTED = ['kicker', 'hero', 'exercises', 'days', 'messageLead']

  it('PieceContent de la app declara exactamente kicker, hero, exercises, days y messageLead', () => {
    const keys = pieceContentKeys(readFileSync(join(SHARE_DIR, 'types.ts'), 'utf8'))
    expect([...keys].sort()).toEqual([...EXPECTED].sort())
  })

  it('PieceContent del servidor declara las mismas cinco claves', () => {
    const keys = pieceContentKeys(readFileSync(API_TYPES, 'utf8'))
    expect([...keys].sort()).toEqual([...EXPECTED].sort())
  })

  it('`exercises` es obligatorio en la app', () => {
    const source = codeOf(join(SHARE_DIR, 'types.ts'))
    expect(source).toMatch(/exercises: ExerciseLine\[\]/)
    expect(source).not.toMatch(/exercises\?/)
  })
})
