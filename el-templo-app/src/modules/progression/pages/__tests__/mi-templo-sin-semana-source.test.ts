import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 227 (plan 17, D-12): Mi Templo ya no muestra el bloque «Tus sesiones». La semana vive en Ágora y
// en el aviso. Se lee MiTemplo.vue como texto (no hay @vue/test-utils), igual que los tests vecinos.

function pathOf(relative: string): string {
  return fileURLToPath(new URL(relative, import.meta.url))
}

const SOURCE = readFileSync(pathOf('../MiTemplo.vue'), 'utf8')
const SCRIPT_START = SOURCE.indexOf('<script')
const STYLE_START = SOURCE.indexOf('\n<style')
const TEMPLATE = SOURCE.slice(0, SCRIPT_START).replace(/<!--[\s\S]*?-->/g, '')
const SCRIPT = SOURCE.slice(SCRIPT_START, STYLE_START)

describe('Fase 227 (D-12): Mi Templo sin Tus sesiones', () => {
  it('el template no dibuja WeekStrip ni su esqueleto', () => {
    expect(TEMPLATE).not.toContain('WeekStrip')
    expect(TEMPLATE).not.toContain('weekStrip')
    expect(TEMPLATE).not.toContain('Cargando tus sesiones')
  })

  it('el script no importa WeekStrip.vue y el componente ya no existe', () => {
    expect(SCRIPT).not.toContain('WeekStrip')
    expect(existsSync(pathOf('../../components/WeekStrip.vue'))).toBe(false)
  })

  it('la tarjeta de hoy sigue leyendo la semana (useWeekData)', () => {
    expect(SCRIPT).toContain('useWeekData()')
    expect(SCRIPT).toContain('weekSessions')
  })

  it('ningún comentario de la página dice «Tus sesiones»', () => {
    expect(SOURCE).not.toContain('Tus sesiones')
  })
})
