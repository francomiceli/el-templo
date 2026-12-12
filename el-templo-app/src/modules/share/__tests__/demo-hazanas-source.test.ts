import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

// Fase 226 (plan 16, T-226-32 y T-226-33): la pantalla de prueba de las hazañas solo existe en
// desarrollo. Se afirma sobre el código: la ruta se registra únicamente dentro de
// `import.meta.env.DEV` (Vite lo reemplaza por `false` y elimina la rama en el build de producción),
// es de primer nivel y sin sesión, nadie más alcanza la página ni los datos, y los datos son de
// mentira, sin red, DOM ni stores. Modelo: `demo-piece-source.test.ts`.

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
const PAGE = read('../../../pages/HazanasDemoPage.vue')
const DATA = read('../demo-hazanas.ts')
const PIECES = read('../demo-piece.ts')

/** La parte de la página que no es comentario HTML. */
const PAGE_CODE = PAGE.replace(/<!--[\s\S]*?-->/g, '')

const YEAR_WORDS = /Mi2026DemoPage|demo-year|demoSummary|demoInvite|mi-2026-demo/

describe('pantalla de prueba de las hazañas: solo en desarrollo y sin sesión', () => {
  it('la ruta hazanas-demo se registra dentro de import.meta.env.DEV con la rama de producción vacía', () => {
    const at = ROUTES.indexOf("name: 'hazanas-demo'")
    expect(at).toBeGreaterThan(-1)
    const guard = ROUTES.lastIndexOf('...(import.meta.env.DEV', at)
    expect(guard).toBeGreaterThan(-1)
    // Entre la guarda y la ruta no se cierra la condición.
    expect(ROUTES.slice(guard, at)).not.toContain(': [])')
    // Y la rama de producción de esa condición es vacía.
    expect(ROUTES.slice(at)).toMatch(/^[\s\S]*?\]\s*:\s*\[\]\)/)
  })

  it('es una ruta de primer nivel (path con barra) y aparece una sola vez', () => {
    expect(ROUTES).toContain("path: '/hazanas-demo'")
    expect(ROUTES.match(/hazanas-demo/g)).toHaveLength(2) // path + name
    expect(ROUTES.match(/HazanasDemoPage/g)).toHaveLength(1)
  })

  it('no queda dentro del grupo con sesión: está después de los hijos del layout y antes del catch-all', () => {
    const at = ROUTES.indexOf("name: 'hazanas-demo'")
    const layout = ROUTES.indexOf("name: 'layout'")
    const catchAll = ROUTES.indexOf('Catch-all')
    expect(layout).toBeGreaterThan(-1)
    expect(at).toBeGreaterThan(layout)
    expect(at).toBeLessThan(catchAll)
    expect(ROUTES.slice(layout, at)).toMatch(/\n {4}\],\n {2}\},/)
  })

  it('va después de la pantalla de prueba de las piezas y no toca las ramas de las otras dos', () => {
    expect(ROUTES.indexOf("name: 'hazanas-demo'")).toBeGreaterThan(
      ROUTES.indexOf("name: 'compartir-demo'"),
    )
    // Las cuentas que exige la demo del año no cambian.
    expect(ROUTES.match(/mi-2026-demo/g)).toHaveLength(2)
    expect(ROUTES.match(/Mi2026DemoPage/g)).toHaveLength(1)
  })

  it('el pase sin sesión es por nombre, dentro del arreglo authAgnosticRoutes', () => {
    expect(GUARDS).toMatch(/authAgnosticRoutes = \[[^\]]*'hazanas-demo'[^\]]*\]/)
  })

  it('el router no tiene excepciones propias para esta ruta', () => {
    expect(read('../../../router/index.ts')).not.toContain('hazanas-demo')
  })

  it('nadie más nombra la página ni el archivo de datos', () => {
    expect(
      filesContaining(
        /HazanasDemoPage|demo-hazanas/,
        /(router[\\/]routes\.ts|HazanasDemoPage\.vue|demo-hazanas\.ts|demo-piece\.ts|demo-resumen\.ts)$/,
      ),
    ).toEqual([])
  })

  it('los archivos de esta pantalla no nombran las otras pantallas de prueba ni sus datos', () => {
    for (const [name, source] of [
      ['demo-hazanas.ts', DATA],
      ['HazanasDemoPage.vue', PAGE],
    ] as const) {
      expect(source.match(YEAR_WORDS), name).toBeNull()
      expect(source.match(/ShareDemoPage|demo-piece|demo-photo|demo-shared/), name).toBeNull()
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

  it('las piezas de la demo de piezas salen de estos datos por una sola vía', () => {
    expect(PIECES).toContain("from './demo-hazanas'")
    expect(PIECES).toContain('demoAchievementPiece(')
  })
})

describe('la página', () => {
  it('usa los componentes reales: la fila de monedas, las tarjetas, el aviso y la ficha de Aura', () => {
    for (const name of ['AchievementMedals', 'HazanaCards', 'HazanaSplash', 'AuraChip']) {
      expect(PAGE_CODE, name).toContain(`import ${name} from`)
      expect(PAGE_CODE, name).toContain(`<${name}`)
    }
  })

  it('arma el aviso con achievementNoticeOf y las tarjetas con los datos de mentira, sin stores', () => {
    expect(PAGE_CODE).toContain('achievementNoticeOf(')
    expect(PAGE_CODE).toContain('DEMO_STUDENTS')
    expect(PAGE_CODE).not.toMatch(/stores\//)
    expect(PAGE_CODE).not.toMatch(/boot\/axios|axios|useRouter|api\./)
  })

  it('la barra muestra a todos los alumnos con su ficha de Aura y el ancho pedido', () => {
    expect(PAGE_CODE).toContain('v-for="student in students"')
    expect(PAGE_CODE).toContain('<AchievementMedals :data="student.data" :loading="false" />')
    expect(PAGE_CODE).toContain(':value="student.aura"')
    expect(PAGE_CODE).toContain(':style="{ width: `${width}px` }"')
    expect(PAGE_CODE).toContain('query.ancho ?? (query.vista')
  })

  it('«Compartir» y «Ahora no» solo se registran: no abren nada ni llaman al servidor', () => {
    expect(PAGE_CODE).toContain("createLogger('HazanasDemoPage')")
    expect(PAGE_CODE).toContain('@share="onShare"')
    expect(PAGE_CODE).toContain('@dismiss="onDismiss"')
    expect(PAGE_CODE).not.toMatch(/router\.push|pieceStore|useSharePieceStore|location\./)
  })

  it('no usa console, v-html, onUnmounted ni pide nada a internet', () => {
    expect(PAGE).not.toContain('console.')
    expect(PAGE).not.toContain('v-html')
    expect(PAGE).not.toContain('onUnmounted')
    expect(PAGE).not.toMatch(/https?:\/\//)
  })

  it('sin azul: la barra usa los colores de la marca', () => {
    expect(PAGE_CODE).toContain('$brand-terracotta')
    expect(PAGE_CODE).toContain('$brand-aged-gold')
    expect(PAGE_CODE).not.toMatch(/\bblue\b|\bazul\b/i)
  })
})
