import { describe, it, expect } from 'vitest'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

// Fase 223 (plan 13, T-223-57) y 225.1 (plan 09, T-225.1-28 a T-225.1-31): la pantalla de prueba de
// las piezas solo existe en desarrollo. Se afirma sobre el código: la ruta se registra únicamente
// dentro de `import.meta.env.DEV` (Vite lo reemplaza por `false` y elimina la rama en el build de
// producción), es de primer nivel y sin sesión, y nadie más alcanza la página ni los datos.

const SRC = fileURLToPath(new URL('../../../', import.meta.url))
const PUBLIC = fileURLToPath(new URL('../../../../public/', import.meta.url))

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
}

function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) return name === '__tests__' ? [] : listFiles(full)
    return /\.(ts|vue)$/.test(name) ? [full] : []
  })
}

function filesContaining(pattern: RegExp, allowed: RegExp): string[] {
  return listFiles(SRC)
    .filter((file) => !allowed.test(file))
    .filter((file) => pattern.test(readFileSync(file, 'utf8')))
}

const ROUTES = read('../../../router/routes.ts')
const GUARDS = read('../../../router/guards.ts')
const PAGE = read('../../../pages/ShareDemoPage.vue')
const DATA = read('../demo-piece.ts')
const PHOTO = read('../demo-photo.ts')
const SHARED = read('../demo-shared.ts')

const YEAR_WORDS = /Mi2026DemoPage|demo-year|demoSummary|demoInvite|mi-2026-demo/

describe('pantalla de prueba de las piezas: solo en desarrollo y sin sesión', () => {
  it('la ruta compartir-demo se registra dentro de import.meta.env.DEV', () => {
    const at = ROUTES.indexOf("name: 'compartir-demo'")
    expect(at).toBeGreaterThan(-1)
    const guard = ROUTES.lastIndexOf('...(import.meta.env.DEV', at)
    expect(guard).toBeGreaterThan(-1)
    // Entre la guarda y la ruta no se cierra la condición.
    expect(ROUTES.slice(guard, at)).not.toContain(': [])')
    // Y la rama de producción de esa condición es vacía.
    expect(ROUTES.slice(at)).toMatch(/^[\s\S]*?\]\s*:\s*\[\]\)/)
  })

  it('es una ruta de primer nivel (path con barra) y aparece una sola vez', () => {
    expect(ROUTES).toContain("path: '/compartir-demo'")
    expect(ROUTES.match(/compartir-demo/g)).toHaveLength(2) // path + name
    expect(ROUTES.match(/ShareDemoPage/g)).toHaveLength(1)
  })

  it('no queda dentro del grupo con sesión: está después de los hijos del layout y antes del catch-all', () => {
    const at = ROUTES.indexOf("name: 'compartir-demo'")
    const layout = ROUTES.indexOf("name: 'layout'")
    const catchAll = ROUTES.indexOf('Catch-all')
    expect(layout).toBeGreaterThan(-1)
    expect(at).toBeGreaterThan(layout)
    expect(at).toBeLessThan(catchAll)
    expect(ROUTES.slice(layout, at)).toMatch(/\n {4}\],\n {2}\},/)
  })

  it('el pase sin sesión es por nombre, en una sola línea del arreglo', () => {
    expect(GUARDS).toMatch(/authAgnosticRoutes = \[[^\]]*'compartir-demo'[^\]]*\]/)
  })

  it('el router no tiene excepciones propias para esta ruta', () => {
    expect(read('../../../router/index.ts')).not.toContain('compartir-demo')
  })

  it('nadie más nombra la página ni los archivos de datos y de fotos', () => {
    expect(
      filesContaining(
        /ShareDemoPage|demo-piece|demo-photo/,
        /(router[\\/]routes\.ts|ShareDemoPage\.vue|demo-piece\.ts|demo-photo\.ts|demo-resumen\.ts)$/,
      ),
    ).toEqual([])
  })

  it('el archivo neutro solo lo usan las pantallas de prueba', () => {
    expect(
      filesContaining(
        /demo-shared/,
        /(demo-shared\.ts|demo-year\.ts|demo-piece\.ts|ShareDemoPage\.vue|ResumenDemoPage\.vue)$/,
      ),
    ).toEqual([])
  })

  it('los archivos de esta pantalla no nombran nada de la pantalla de prueba del resumen del año', () => {
    for (const [name, source] of [
      ['demo-piece.ts', DATA],
      ['demo-photo.ts', PHOTO],
      ['demo-shared.ts', SHARED],
      ['ShareDemoPage.vue', PAGE],
    ] as const) {
      expect(source.match(YEAR_WORDS), name).toBeNull()
    }
  })

  it('el archivo neutro no nombra los archivos de esta pantalla', () => {
    expect(SHARED).not.toMatch(/ShareDemoPage|demo-piece|demo-photo/)
    expect(read('../demo-year.ts')).not.toMatch(/ShareDemoPage|demo-piece|demo-photo/)
  })
})

describe('datos de mentira', () => {
  it('cada función exportada de los datos está marcada como de mentira', () => {
    const source = DATA
    const exported = [...source.matchAll(/^export (?:async )?function \w+/gm)]
    expect(exported.length).toBeGreaterThan(0)
    for (const match of exported) {
      const before = source.slice(0, match.index)
      const comment = before.slice(before.lastIndexOf('/**'))
      expect(comment, match[0]).toMatch(/DE MENTIRA/)
    }
  })

  it('el archivo está marcado como de mentira y la página lo dice a quien la mira', () => {
    expect(DATA).toMatch(/DE MENTIRA/)
    expect(PAGE).toMatch(/de mentira/)
    expect(SHARED).toMatch(/DATOS DE MENTIRA/)
  })

  it('los datos no tocan la red, el DOM ni los stores', () => {
    expect(DATA).not.toMatch(/boot\/axios|axios|stores\/|document|window|console\./)
    expect(DATA).not.toMatch(/from 'src\/(stores|boot)/)
  })

  it('los textos no usan palabras que el dueño descartó', () => {
    expect(DATA).not.toMatch(/wrapped|ranking|promo/i)
    expect(DATA).not.toMatch(/\bclase/i)
  })

  it('las piezas viejas de la fase 223 ya no existen', () => {
    expect(filesContaining(/demoWeekPiece|demoLongPiece/, /^$/)).toEqual([])
  })
})

describe('la página', () => {
  it('compone por el camino real y no arma la tarjeta a mano', () => {
    expect(PAGE).toContain('buildPieceSpec(')
    expect(PAGE).toContain('composePieceCard(pieceCardOf(')
    expect(PAGE).not.toMatch(/kind: 'period'|kind: 'plain'/)
  })

  it('importa lo común del archivo neutro, no de la pantalla de prueba del año', () => {
    expect(PAGE).toContain("from 'src/modules/share/demo-shared'")
  })

  it('no usa console ni pide nada a internet', () => {
    expect(PAGE).not.toContain('console.')
    expect(PAGE).not.toMatch(/https?:\/\//)
    expect(PAGE).toContain("createLogger('ShareDemoPage')")
  })

  it('repone el adaptador de red al desmontar y suelta la imagen', () => {
    expect(PAGE.match(/api\.defaults\.adapter = /g)).toHaveLength(2)
    expect(PAGE).toMatch(
      /onBeforeUnmount\(\(\) => \{[\s\S]*api\.defaults\.adapter = originalAdapter/,
    )
    expect(PAGE).toContain('URL.revokeObjectURL')
    expect(PAGE).not.toContain('onUnmounted')
  })

  it('la pieza sola se muestra a 1080 x 1920 sin escalar', () => {
    expect(PAGE).toContain('data-testid="pieza-demo-img"')
    expect(PAGE).toMatch(/&__piece \{[^}]*width: 1080px;[^}]*height: 1920px;/)
    expect(PAGE).toContain('role="status"')
    expect(PAGE).toContain('role="alert"')
  })

  it('el marco de teléfono se achica a una ventana menor que 390 x 844', () => {
    expect(PAGE).toMatch(
      /&__phone \{[^}]*width: min\(390px, 100vw\);[^}]*height: min\(844px, 100vh\);/,
    )
  })

  it('la pantalla real se monta recién cuando la pieza y el relieve están listos', () => {
    expect(PAGE).toContain('<SharePage v-if="appReady" />')
    expect(PAGE.indexOf('pieceStore.open(')).toBeLessThan(PAGE.indexOf('appReady.value = true'))
    expect(PAGE.indexOf('reliefStorage.save(')).toBeLessThan(PAGE.indexOf('appReady.value = true'))
  })
})

describe('las fotos de prueba', () => {
  it('solo cargan las dos imágenes que la app ya trae, y existen', () => {
    const paths = [...PHOTO.matchAll(/'(\/[\w.-]+\.(?:webp|png|jpe?g|svg))'/g)].map((m) => m[1])
    expect([...new Set(paths)].sort()).toEqual(['/agora-olimpo.webp', '/bar-train.webp'])
    for (const path of paths) expect(existsSync(join(PUBLIC, path)), path).toBe(true)
  })

  it('no pide nada a internet y suelta los canvas', () => {
    expect(PHOTO).not.toMatch(/https?:\/\//)
    expect(PHOTO).not.toContain('console.')
    expect(PHOTO).toContain('canvas.width = 0')
  })

  it('las fotos generadas no llevan azul', () => {
    // Todo color hex del archivo tiene el canal rojo mayor o igual al azul (paleta cálida).
    for (const [, hex] of PHOTO.matchAll(/#([0-9a-f]{6})\b/gi)) {
      const red = parseInt(hex.slice(0, 2), 16)
      const blue = parseInt(hex.slice(4, 6), 16)
      expect(red, hex).toBeGreaterThanOrEqual(blue)
    }
    for (const [, r, , b] of PHOTO.matchAll(/rgba?\((\d+), (\d+), (\d+)/g)) {
      expect(Number(r)).toBeGreaterThanOrEqual(Number(b))
    }
  })
})
