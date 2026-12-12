import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

// Fase 227 (plan 19, T-227-42 y T-227-43): la pantalla de prueba de la tanda de avisos y de la tarjeta
// de Ágora solo existe en desarrollo. Se afirma sobre el código: la ruta se registra únicamente dentro
// de `import.meta.env.DEV` (Vite lo reemplaza por `false` y elimina la rama en el build de producción),
// es de primer nivel y sin sesión, nadie más alcanza la página ni los datos, y los datos son de
// mentira, sin red, DOM ni stores. Modelo: `demo-hazanas-source.test.ts`.

const SRC = fileURLToPath(new URL('../../../', import.meta.url))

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
const PAGE = read('../../../pages/ResumenDemoPage.vue')
const DATA = read('../demo-resumen.ts')

/** La parte de la página que no es comentario HTML. */
const PAGE_CODE = PAGE.replace(/<!--[\s\S]*?-->/g, '')

const YEAR_WORDS = /Mi2026DemoPage|demo-year|demoSummary|demoInvite|mi-2026-demo/

describe('pantalla de prueba de la tanda y la tarjeta: solo en desarrollo y sin sesión', () => {
  it('la ruta resumen-demo se registra dentro de import.meta.env.DEV con la rama de producción vacía', () => {
    const at = ROUTES.indexOf("name: 'resumen-demo'")
    expect(at).toBeGreaterThan(-1)
    const guard = ROUTES.lastIndexOf('...(import.meta.env.DEV', at)
    expect(guard).toBeGreaterThan(-1)
    // Entre la guarda y la ruta no se cierra la condición.
    expect(ROUTES.slice(guard, at)).not.toContain(': [])')
    // Y la rama de producción de esa condición es vacía.
    expect(ROUTES.slice(at)).toMatch(/^[\s\S]*?\]\s*:\s*\[\]\)/)
  })

  it('es una ruta de primer nivel (path con barra) y aparece una sola vez', () => {
    expect(ROUTES).toContain("path: '/resumen-demo'")
    expect(ROUTES.match(/resumen-demo/g)).toHaveLength(2) // path + name
    expect(ROUTES.match(/ResumenDemoPage/g)).toHaveLength(1)
  })

  it('no queda dentro del grupo con sesión: está después de los hijos del layout y antes del catch-all', () => {
    const at = ROUTES.indexOf("name: 'resumen-demo'")
    const layout = ROUTES.indexOf("name: 'layout'")
    const catchAll = ROUTES.indexOf('Catch-all')
    expect(layout).toBeGreaterThan(-1)
    expect(at).toBeGreaterThan(layout)
    expect(at).toBeLessThan(catchAll)
    expect(ROUTES.slice(layout, at)).toMatch(/\n {4}\],\n {2}\},/)
  })

  it('va después de la pantalla de prueba de las hazañas y no toca las cuentas de la del año', () => {
    expect(ROUTES.indexOf("name: 'resumen-demo'")).toBeGreaterThan(
      ROUTES.indexOf("name: 'hazanas-demo'"),
    )
    expect(ROUTES.match(/mi-2026-demo/g)).toHaveLength(2)
    expect(ROUTES.match(/Mi2026DemoPage/g)).toHaveLength(1)
  })

  it('el pase sin sesión es por nombre, dentro del arreglo authAgnosticRoutes', () => {
    expect(GUARDS).toMatch(/authAgnosticRoutes = \[[^\]]*'resumen-demo'[^\]]*\]/)
  })

  it('el router no tiene excepciones propias para esta ruta', () => {
    expect(read('../../../router/index.ts')).not.toContain('resumen-demo')
  })

  it('nadie más nombra la página ni el archivo de datos', () => {
    expect(
      filesContaining(
        /ResumenDemoPage|demo-resumen/,
        /(router[\\/]routes\.ts|ResumenDemoPage\.vue|demo-resumen\.ts)$/,
      ),
    ).toEqual([])
  })

  it('los archivos de esta pantalla no nombran la pantalla de prueba del resumen del año', () => {
    for (const [name, source] of [
      ['demo-resumen.ts', DATA],
      ['ResumenDemoPage.vue', PAGE],
    ] as const) {
      expect(source.match(YEAR_WORDS), name).toBeNull()
    }
  })
})

describe('datos de mentira', () => {
  it('cada función exportada de los datos está marcada como de mentira', () => {
    const exported = [...DATA.matchAll(/^export (?:async )?function \w+/gm)]
    expect(exported.length).toBeGreaterThan(0)
    for (const match of exported) {
      const before = DATA.slice(0, match.index)
      const comment = before.slice(before.lastIndexOf('/**'))
      expect(comment, match[0]).toMatch(/DE MENTIRA/)
    }
  })

  it('el archivo y la página dicen que son de mentira', () => {
    expect(DATA).toMatch(/DATOS DE MENTIRA/)
    expect(PAGE_CODE).toContain('Datos de mentira, solo desarrollo')
  })

  it('los datos no tocan la red, el DOM ni los stores', () => {
    expect(DATA).not.toMatch(/boot\/axios|axios|stores\/|document|window|console\./)
    expect(DATA).not.toMatch(/from 'src\/(stores|boot)/)
    expect(DATA).not.toMatch(/fetch\(|XMLHttpRequest|localStorage/)
  })

  it('los datos no traen ids de usuarios, contactos ni palabras descartadas', () => {
    expect(DATA).not.toMatch(/userId|user_id|email|@\w/)
    expect(DATA).not.toMatch(/wrapped|ranking|promo/i)
    expect(DATA).not.toMatch(/\bclase/i)
  })
})

describe('la página', () => {
  it('monta los componentes reales: la tanda y la tarjeta de Ágora', () => {
    expect(PAGE_CODE).toContain('import ShareSplashBatch from')
    expect(PAGE_CODE).toContain('<ShareSplashBatch')
    expect(PAGE_CODE).toContain('import AgoraPeriodCard from')
    expect(PAGE_CODE).toContain('<AgoraPeriodCard')
  })

  it('arma la tarjeta con las reglas reales y las imágenes con el compositor real', () => {
    expect(PAGE_CODE).toContain('periodCardView(')
    expect(PAGE_CODE).toContain('initialPeriodTab(')
    expect(PAGE_CODE).toContain('composePieceCard(pieceCardOf(')
    expect(PAGE_CODE).toContain('buildPieceSpec(')
    expect(PAGE_CODE).not.toMatch(/kind: 'period'|kind: 'plain'/)
  })

  it('«Compartir» aplica returnStep y no navega ni llama al servidor ni usa stores', () => {
    expect(PAGE_CODE).toContain('returnStep(')
    expect(PAGE_CODE).not.toMatch(/useRouter|router\.push|useSharePieceStore|pieceStore|location\./)
    expect(PAGE_CODE).not.toMatch(/stores\//)
    expect(PAGE_CODE).not.toMatch(/boot\/axios|axios|api\./)
  })

  it('no usa console, v-html, onUnmounted ni pide nada a internet, y suelta las imágenes', () => {
    expect(PAGE).not.toContain('console.')
    expect(PAGE).not.toContain('v-html')
    expect(PAGE).not.toContain('onUnmounted')
    expect(PAGE).not.toMatch(/https?:\/\//)
    expect(PAGE).toContain("createLogger('ResumenDemoPage')")
    expect(PAGE).toContain('URL.revokeObjectURL')
  })

  it('no mide el layout desde JS', () => {
    expect(PAGE_CODE).not.toMatch(
      /getBoundingClientRect|offsetWidth|offsetHeight|clientWidth|clientHeight|ResizeObserver/,
    )
  })

  it('el marco del teléfono es de 390 por 844 y sin azul', () => {
    expect(PAGE_CODE).toMatch(/width: 390px;\s*height: 844px;/)
    // `ancho` de la URL cambia el ancho REAL del marco, en los dos marcos.
    expect(PAGE_CODE).toContain('const phoneStyle = { width: `${query.ancho}px` }')
    expect(PAGE_CODE.match(/:style="phoneStyle"/g)).toHaveLength(2)
    expect(PAGE_CODE).not.toMatch(/\bblue\b|\bazul\b/i)
  })
})
