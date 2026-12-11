import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  DEMO_CASE_IDS,
  DEMO_CODES,
  demoInvite,
  demoShareContext,
  demoSplashPiece,
  demoSummary,
  isDemoCaseId,
} from '../demo-year'
import { welcomeCardSpec, yearCardSpecs } from '../year-copy'
import { YEAR_ENTRY_REF, yearRef } from '../year-types'

// Fase 225, plan 11 (T-225-24): el resumen del año de ejemplo solo existe en desarrollo. Se afirma
// sobre el código: la ruta se registra únicamente dentro de `import.meta.env.DEV` (Vite lo
// reemplaza por `false` y elimina la rama en el build de producción), el pase sin sesión también, y
// nadie más alcanza la página ni los datos.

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

const ROUTES = read('../../../router/routes.ts')
const ROUTER = read('../../../router/index.ts')

describe('resumen del año de ejemplo: solo en desarrollo', () => {
  it('la ruta mi-2026-demo se registra dentro de import.meta.env.DEV', () => {
    const at = ROUTES.indexOf("name: 'mi-2026-demo'")
    expect(at).toBeGreaterThan(-1)
    const guard = ROUTES.lastIndexOf('...(import.meta.env.DEV', at)
    expect(guard).toBeGreaterThan(-1)
    // Entre la guarda y la ruta no se cierra la condición.
    expect(ROUTES.slice(guard, at)).not.toContain(': [])')
    // Y la rama de producción de esa condición es vacía.
    expect(ROUTES.slice(at)).toMatch(/^[\s\S]*?\]\s*:\s*\[\]\)/)
  })

  it('la ruta aparece una sola vez y la página se importa una sola vez', () => {
    expect(ROUTES.match(/mi-2026-demo/g)).toHaveLength(2) // path + name
    expect(ROUTES.match(/Mi2026DemoPage/g)).toHaveLength(1)
  })

  it('la ruta de ejemplo no queda dentro del grupo con sesión (sin layout)', () => {
    const at = ROUTES.indexOf("name: 'mi-2026-demo'")
    const layout = ROUTES.indexOf("name: 'layout'")
    const catchAll = ROUTES.indexOf('Catch-all')
    expect(layout).toBeGreaterThan(-1)
    // Está después de los hijos del layout y antes del catch-all.
    expect(at).toBeGreaterThan(layout)
    expect(at).toBeLessThan(catchAll)
    expect(ROUTES.slice(layout, at)).toMatch(/\n {4}\],\n {2}\},/)
  })

  it('el pase sin sesión es solo por nombre y la ruta solo existe en desarrollo', () => {
    const guards = read('../../../router/guards.ts')
    expect(guards).toMatch(/authAgnosticRoutes = \[[^\]]*'mi-2026-demo'[^\]]*\]/)
    // El router no tiene excepciones propias: todo pasa por `resolveGuardRedirect`.
    expect(ROUTER).not.toContain('mi-2026-demo')
  })

  it('nadie más importa la página ni los datos de ejemplo', () => {
    const importers = listFiles(SRC)
      .filter((f) => !/(router[\\/](routes|guards)\.ts|Mi2026DemoPage\.vue|demo-year\.ts)$/.test(f))
      .filter((f) =>
        /Mi2026DemoPage|demo-year|demoSummary|demoInvite|mi-2026-demo/.test(
          readFileSync(f, 'utf8'),
        ),
      )
    expect(importers).toEqual([])
  })

  it('la página y los datos de ejemplo están marcados como de mentira', () => {
    expect(read('../demo-year.ts')).toMatch(/DATOS DE MENTIRA/)
    expect(read('../../../pages/Mi2026DemoPage.vue')).toMatch(/mentira/)
  })

  it('la página restaura el adaptador de red y suelta las imágenes al salir', () => {
    const page = read('../../../pages/Mi2026DemoPage.vue')
    expect(page).toMatch(
      /onBeforeUnmount\(\(\) => \{[\s\S]*api\.defaults\.adapter = originalAdapter/,
    )
    expect(page).toContain('URL.revokeObjectURL')
    expect(page).not.toContain('onUnmounted')
  })
})

describe('resúmenes de ejemplo (contrato)', () => {
  it('cada caso arma tarjetas dibujables y todas las referencias coinciden con su número', () => {
    for (const id of DEMO_CASE_IDS) {
      const summary = demoSummary(id)
      expect(summary.eligible, id).toBe(true)
      if (!summary.eligible) continue
      if (summary.entry === 'welcome') {
        expect(summary.cards, id).toEqual([])
        expect(welcomeCardSpec(summary.tenure).ref, id).toBe(YEAR_ENTRY_REF)
        continue
      }
      const specs = yearCardSpecs(summary.cards)
      expect(specs.length, id).toBe(summary.cards.length)
      for (const card of summary.cards) expect(card.ref, id).toBe(yearRef(card.n))
    }
  })

  it('el alumno justo en el piso no tiene las tarjetas 2 ni 5', () => {
    const summary = demoSummary('justo')
    expect(summary.eligible && summary.cards.map((c) => c.n)).toEqual([1, 3, 4, 6])
  })

  it('el alumno medio y el antiguo tienen las SEIS tarjetas', () => {
    for (const id of ['medio', 'antiguo'] as const) {
      const summary = demoSummary(id)
      expect(summary.eligible && summary.cards.map((c) => c.n)).toEqual([1, 2, 3, 4, 5, 6])
    }
  })

  it('cada caso cumple el contrato: n crecientes, ref 20260 + n y ninguna tarjeta con tenure', () => {
    for (const id of DEMO_CASE_IDS) {
      const summary = demoSummary(id)
      if (!summary.eligible) continue
      const ns = summary.cards.map((c) => c.n)
      expect([...ns].sort((a, b) => a - b), id).toEqual(ns)
      expect(new Set(ns).size, id).toBe(ns.length)
      for (const c of summary.cards) {
        expect(c.ref, id).toBe(20260 + c.n)
        expect(Object.keys(c), id).not.toContain('tenure')
      }
    }
  })

  it('«una-sede» está en la lista y solo trae el porcentaje de la sede', () => {
    expect(DEMO_CASE_IDS).toContain('una-sede')
    const summary = demoSummary('una-sede')
    const c3 = summary.eligible ? summary.cards.find((c) => c.n === 3) : undefined
    expect(c3 && c3.n === 3 ? c3.all : 'falta').toBeNull()
    expect(c3 && c3.n === 3 ? c3.branch?.name : null).toBe('Mario Bravo')
  })

  it('la tarjeta 2 sale con 1 dato (una-cifra) y con 3 datos (antiguo), D-28', () => {
    function momentFacts(id: 'una-cifra' | 'antiguo' | 'medio'): number {
      const summary = demoSummary(id)
      if (!summary.eligible) return -1
      const card = summary.cards.find((c) => c.n === 2)
      const spec = card ? yearCardSpecs([card])[0] : undefined
      return spec ? spec.facts.length : -1
    }
    expect(momentFacts('una-cifra')).toBe(1)
    expect(momentFacts('medio')).toBe(2)
    expect(momentFacts('antiguo')).toBe(3)
  })

  it('con hora de madrugada el servidor no manda earlyLate (D-28) y con franja sí', () => {
    const medio = demoSummary('medio')
    const franja = demoSummary('franja')
    const early = medio.eligible ? medio.cards.find((c) => c.n === 2) : undefined
    const band = franja.eligible ? franja.cards.find((c) => c.n === 2) : undefined
    expect(early && early.n === 2 ? early.earlyLate : 'falta').toBeNull()
    expect(band && band.n === 2 ? band.earlyLate : null).not.toBeNull()
  })

  it('hay un caso con una hora de 5 caracteres y uno con números de tres cifras', () => {
    const tres = demoSummary('tres-cifras')
    const card2 = tres.eligible ? tres.cards.find((c) => c.n === 2) : undefined
    expect(card2 && card2.n === 2 ? card2.hour : null).toBe('18:30')
    expect(tres.eligible && tres.sessions).toBeGreaterThanOrEqual(100)
  })

  it('isDemoCaseId solo acepta los casos conocidos', () => {
    expect(isDemoCaseId('medio')).toBe(true)
    expect(isDemoCaseId('otro')).toBe(false)
    expect(isDemoCaseId(null)).toBe(false)
  })
})

describe('invitación y contexto de ejemplo', () => {
  it('los códigos son FRAN-7K2Q, uno largo con la misma forma y ninguno', () => {
    expect(DEMO_CODES.normal).toBe('FRAN-7K2Q')
    expect(DEMO_CODES.largo).toBe('ALEJANDRA-7K2Q')
    expect(DEMO_CODES.sin).toBeNull()
    for (const code of [DEMO_CODES.normal, DEMO_CODES.largo]) {
      expect(code).toMatch(/^[A-Z]+-[A-Z0-9]{4}$/)
    }
  })

  it('la invitación lleva la cuenta y 3 accesos; sin código no hay código pero sí cuenta', () => {
    expect(demoInvite('normal')).toEqual({
      code: 'FRAN-7K2Q',
      handle: 'eltemplomdp',
      accesses: 3,
      compact: false,
    })
    expect(demoInvite('sin').code).toBeNull()
    expect(demoInvite('sin').handle).toBe('eltemplomdp')
  })

  it('el contexto ofrece 2 de Aura salvo en la entrada y en las tarjetas ya cobradas', () => {
    expect(demoShareContext('normal', 1, []).auraOffer).toBe(2)
    expect(demoShareContext('normal', 1, [1]).auraOffer).toBeNull()
    expect(demoShareContext('normal', 0, []).auraOffer).toBeNull()
    expect(demoShareContext('sin', 1, []).code).toBeNull()
    expect(demoShareContext('sin', 1, []).shareUrl).toBeNull()
  })

  it('la pieza del aviso es la del servidor: tipo year, ref de la entrada y content mínimo', () => {
    const piece = demoSplashPiece()
    expect(piece.kind).toBe('year')
    expect(piece.ref).toBe(YEAR_ENTRY_REF)
    expect(piece.content.exercises).toEqual([])
  })

  it('los textos de ejemplo no usan palabras que el dueño descartó', () => {
    const text = JSON.stringify(DEMO_CASE_IDS.map((id) => demoSummary(id)))
    expect(text).not.toMatch(/wrapped|ranking|promo|clase/i)
  })
})
