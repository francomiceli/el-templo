import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 222.1 (verificación): después de marcar el presente con el QR la sección siguiente de El comienzo
// puede abrirse, y Mi Templo no tiene pull-to-refresh. `CheckInPage.vue` no se monta en un test (sin
// @vue/test-utils), así que se lee como texto, igual que los demás tests de fuente.

const SOURCE = readFileSync(fileURLToPath(new URL('../CheckInPage.vue', import.meta.url)), 'utf8')
const SCRIPT = SOURCE.slice(SOURCE.indexOf('<script'), SOURCE.indexOf('\n<style')).replace(
  /\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm,
  '$1',
)

/** El cuerpo de `async function onScanSuccess` hasta su `catch`: la rama del check-in que salió bien. */
function successBranch(): string {
  const start = SCRIPT.indexOf('async function onScanSuccess')
  expect(start).toBeGreaterThanOrEqual(0)
  const end = SCRIPT.indexOf('} catch (err: unknown) {', start)
  expect(end).toBeGreaterThan(start)
  return SCRIPT.slice(start, end)
}

describe('CheckInPage: El comienzo se vuelve a pedir después de marcar el presente (222.1)', () => {
  it('importa el store y lo usa', () => {
    expect(SCRIPT).toMatch(/import \{ useComienzoStore \} from 'src\/stores\/useComienzoStore'/)
    expect(SCRIPT).toContain('const comienzoStore = useComienzoStore()')
  })

  it('en la rama del check-in exitoso pide el estado, sin esperarlo, después de refrescar la card de hoy', () => {
    const branch = successBranch()
    expect(branch).toContain("state.value = 'success'")
    expect(branch).toContain('void comienzoStore.load()')
    expect(branch.indexOf('void comienzoStore.load()')).toBeGreaterThan(
      branch.indexOf('void todayBookingStore.load()'),
    )
  })

  it('un check-in fallido no lo pide: solo la rama exitosa', () => {
    expect(SCRIPT.match(/comienzoStore\.load\(/g) ?? []).toHaveLength(1)
  })
})
