import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { demoWeekPiece, demoLongPiece } from '../demo-piece'

// Fase 223, plan 13 (T-223-57): la pieza de ejemplo solo existe en desarrollo. Se afirma sobre el
// código: la ruta se registra únicamente dentro de `import.meta.env.DEV` (Vite lo reemplaza por
// `false` y elimina la rama en el build de producción) y nadie más alcanza la página ni los datos.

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

describe('pieza de ejemplo: solo en desarrollo', () => {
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

  it('la ruta aparece una sola vez y la guarda es el único lugar que la separa', () => {
    expect(ROUTES.match(/compartir-demo/g)).toHaveLength(2) // path + name
    expect(ROUTES.match(/import\.meta\.env\.DEV/g)?.length).toBeGreaterThanOrEqual(1)
    expect(ROUTES.match(/ShareDemoPage/g)).toHaveLength(1)
  })

  it('nadie más importa la página ni los datos de ejemplo', () => {
    const importers = listFiles(SRC)
      .filter((f) => !/(router[\\/]routes\.ts|ShareDemoPage\.vue|demo-piece\.ts)$/.test(f))
      .filter((f) =>
        /ShareDemoPage|demo-piece|demoWeekPiece|demoLongPiece/.test(readFileSync(f, 'utf8')),
      )
    expect(importers).toEqual([])
  })

  it('los datos de ejemplo están marcados como de mentira', () => {
    const source = read('../demo-piece.ts')
    expect(source).toMatch(/DE MENTIRA/)
    expect(read('../../../pages/ShareDemoPage.vue')).toMatch(/de mentira/)
  })
})

describe('piezas de ejemplo (contrato)', () => {
  it('la pieza de semana trae las tres líneas de la semana típica y no es compacta', () => {
    const piece = demoWeekPiece()
    expect(piece.content.kicker).toBe('MI SEMANA DE ENTRENAMIENTO')
    expect(piece.content.hero).toEqual({ value: '4', unit: 'sesiones' })
    expect(piece.content.exercises).toEqual([
      { family: 'pullUps', unit: 'reps', atLeast: 15 },
      { family: 'plank', unit: 'minutes', atLeast: 1 },
      { family: 'squats', unit: 'reps', atLeast: 75 },
    ])
    expect(piece.compact).toBe(false)
  })

  it('la pieza larga trae las cuatro líneas en el tope de la escala', () => {
    const piece = demoLongPiece()
    expect(piece.content.exercises).toEqual([
      { family: 'pullUps', unit: 'reps', atLeast: 1000 },
      { family: 'vertical', unit: 'minutes', atLeast: 120 },
      { family: 'plank', unit: 'minutes', atLeast: 120 },
      { family: 'squats', unit: 'reps', atLeast: 1000 },
    ])
  })

  it('cada llamada devuelve una pieza nueva (no se comparte estado)', () => {
    expect(demoWeekPiece()).not.toBe(demoWeekPiece())
    expect(demoWeekPiece().key).not.toBe(demoWeekPiece().key)
  })

  it('los textos no usan palabras que el dueño descartó', () => {
    const text = JSON.stringify([demoWeekPiece(), demoLongPiece()])
    expect(text).not.toMatch(/wrapped|ranking|promo|clase/i)
  })
})
