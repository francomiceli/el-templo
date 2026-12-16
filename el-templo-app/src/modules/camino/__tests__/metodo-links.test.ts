import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  CAMINO_CHAPTERS,
  METODO_COPY,
  METODO_LINKS,
  caminoChapter,
  metodoLinksFor,
} from '../camino-content'

// Fase 228, plan 28: los links del cierre de cada capítulo de El método llevan a rutas que existen (T-228-28-03).

const here = dirname(fileURLToPath(import.meta.url))
const SRC = join(here, '..', '..', '..')

/** Todo el texto de los archivos de rutas: el general de src/router y el de cada módulo. */
function routesSource(): string {
  const files = [join(SRC, 'router', 'routes.ts')]
  for (const entry of readdirSync(join(SRC, 'modules'))) {
    const file = join(SRC, 'modules', entry, 'routes.ts')
    if (existsSync(file)) files.push(file)
  }
  return files.map((file) => readFileSync(file, 'utf8')).join('\n')
}
const ROUTES = routesSource()

describe('METODO_LINKS: rutas que existen', () => {
  it('hay links, y cada routeName está registrado con `name: …` en algún archivo de rutas', () => {
    expect(METODO_LINKS.length).toBeGreaterThan(0)
    for (const link of METODO_LINKS) {
      expect(ROUTES, link.routeName).toContain(`name: '${link.routeName}'`)
    }
  })

  it('solo van a las cuatro pantallas que enseñan los capítulos, por nombre interno (nunca una URL)', () => {
    const allowed = ['reservas', 'training', 'tu-cuerpo', 'check-in']
    for (const link of METODO_LINKS) {
      expect(allowed, link.routeName).toContain(link.routeName)
      expect(link.routeName).not.toMatch(/[/:.]/)
    }
  })

  it('el paso de cada link es de 1 a 7 y tiene capítulo', () => {
    for (const link of METODO_LINKS) {
      expect([1, 2, 3, 4, 5, 6, 7]).toContain(link.step)
      expect(caminoChapter(link.step), String(link.step)).not.toBeNull()
      expect(CAMINO_CHAPTERS.map((c) => c.step)).toContain(link.step)
    }
  })

  it('cada link tiene texto, y sin números ni reglas internas', () => {
    for (const link of METODO_LINKS) {
      expect(link.label.trim()).not.toBe('')
      expect(link.label).not.toMatch(/\d/)
    }
    expect(METODO_COPY.linksTitle).toBe('Para ir a verlo')
  })

  it('cada link nombra una pantalla que su capítulo de verdad nombra', () => {
    const mentions: Record<string, RegExp> = {
      reservas: /Reservas/,
      training: /Entrenar/,
      'tu-cuerpo': /Tus músculos/,
      'check-in': /QR/,
    }
    for (const link of METODO_LINKS) {
      const chapter = caminoChapter(link.step)
      expect(JSON.stringify(chapter), `${link.step} ${link.routeName}`).toMatch(
        mentions[link.routeName] ?? /$^/,
      )
    }
  })
})

describe('metodoLinksFor', () => {
  it('con anatomía: el capítulo VI trae Entrenar y Tus músculos', () => {
    expect(metodoLinksFor(6, true).map((l) => l.routeName)).toEqual(['training', 'tu-cuerpo'])
  })

  it('sin anatomía: Tus músculos no sale (la ruta no existe sin el interruptor)', () => {
    expect(metodoLinksFor(6, false).map((l) => l.routeName)).toEqual(['training'])
    for (let step = 1; step <= 7; step++) {
      expect(metodoLinksFor(step, false).some((l) => l.routeName === 'tu-cuerpo')).toBe(false)
    }
  })

  it('filtra por paso', () => {
    expect(metodoLinksFor(1, true).map((l) => l.routeName)).toEqual(['reservas', 'check-in'])
    expect(metodoLinksFor(2, true).map((l) => l.routeName)).toEqual(['training'])
    expect(metodoLinksFor(5, true).map((l) => l.routeName)).toEqual(['training'])
  })

  it('un capítulo sin pantallas para visitar, o un paso fuera de 1 a 7, no da links', () => {
    for (const step of [3, 4, 7, 0, 8, -1, 1.5, Number.NaN]) {
      expect(metodoLinksFor(step, true), String(step)).toEqual([])
    }
  })
})
