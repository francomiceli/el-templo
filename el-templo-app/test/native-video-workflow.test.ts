import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

// Candado del workflow «Prueba nativa del video» (fase 229, plan 07, D-08). Lee los YAML como texto:
// vigila que no se cuelen secretos ni despliegues, que las acciones de terceros estén fijadas y que el
// orden de los pasos de Android sea el pensado (primero la prueba del plugin, después la app entera).

const workflows = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '.github', 'workflows')
const read = (name: string): string => readFileSync(join(workflows, name), 'utf8')

const yml = read('native-video-test.yml')
const buildAndroid = read('build-android-production.yml')

/** Texto de un trabajo (desde su clave hasta el siguiente trabajo o el final). */
function jobText(text: string, job: 'android' | 'ios'): string {
  const start = text.search(new RegExp(`^ {2}${job}:`, 'm'))
  expect(start, `falta el trabajo ${job}`).toBeGreaterThanOrEqual(0)
  const rest = text.slice(start + 1)
  const next = rest.search(/^ {2}[a-z]+:/m)
  return next === -1 ? text.slice(start) : text.slice(start, start + 1 + next)
}

const android = jobText(yml, 'android')
const ios = jobText(yml, 'ios')

/** Valor de `version:`/`node-version:`/`java-version:` de un paso, para comparar contra el build de tiendas. */
function setting(text: string, key: string): string | undefined {
  return new RegExp(`${key}:\\s*['"]?([\\w.]+)['"]?`).exec(text)?.[1]
}

describe('workflow native-video-test.yml', () => {
  it('no tiene secretos, despliegues ni publicaciones', () => {
    for (const word of [
      'secrets.',
      'rsync',
      'ssh',
      'deploy',
      'upload-google-play',
      'altool',
      'git push',
    ]) {
      expect(yml.includes(word), `no debería nombrar «${word}»`).toBe(false)
    }
  })

  it('corre a mano o cuando cambia el plugin (sin filtro de ramas)', () => {
    expect(yml).toMatch(/^ {2}workflow_dispatch:/m)
    expect(yml).toMatch(/^ {2}push:/m)
    expect(yml).toMatch(/^ {4}paths:/m)
    expect(yml).toContain('el-templo-app/src-capacitor/plugins/templo-video/**')
    expect(yml).toContain('el-templo-app/src-capacitor/package.json')
    expect(yml).toContain('el-templo-app/src-capacitor/pnpm-lock.yaml')
    expect(yml).toContain('.github/workflows/native-video-test.yml')
    expect(yml).not.toMatch(/^ {4}branches:/m)
  })

  it('permisos de solo lectura, cancelación por rama y límite de tiempo en los dos trabajos', () => {
    expect(yml).toMatch(/^permissions:\s*\n {2}contents: read/m)
    expect(yml).toMatch(/^concurrency:/m)
    expect(yml).toMatch(/cancel-in-progress: true/)
    expect(android).toMatch(/timeout-minutes: \d+/)
    expect(ios).toMatch(/timeout-minutes: \d+/)
  })

  it('Android: instala con lockfile congelado, sincroniza y corre las dos tareas de Gradle', () => {
    expect(android).toContain('pnpm install --frozen-lockfile')
    expect(android).toContain('npx cap sync android')
    expect(android).toContain(':templo-video:connectedDebugAndroidTest')
    expect(android).toContain(':app:assembleStagingRelease')
  })

  it('Android: la prueba del plugin va ANTES de armar la app, y armar la app corre siempre', () => {
    const test = android.indexOf(':templo-video:connectedDebugAndroidTest')
    const assemble = android.indexOf(':app:assembleStagingRelease')
    expect(test).toBeGreaterThan(-1)
    expect(assemble).toBeGreaterThan(test)
    const assembleStep = android.slice(android.lastIndexOf('- name:', assemble), assemble)
    expect(assembleStep).toContain('if: always()')
  })

  it('Android: sube los reportes y el video de muestra', () => {
    expect(android).toContain('name: video-android')
    expect(android).toContain('build/outputs/connected_android_test_additional_output/')
    expect(android).toContain('build/reports/androidTests/')
    expect(android).toContain('if-no-files-found: ignore')
  })

  it('iOS: corre en macos-26 con xcodebuild test y detecta el esquema', () => {
    expect(ios).toMatch(/runs-on: macos-26/)
    expect(ios).toContain('xcodebuild -list')
    expect(ios).toContain('xcodebuild test')
    expect(ios).toContain('TemploVideo-Package')
    expect(ios).not.toMatch(/-scheme\s+["']?TemploVideo["']?(\s|$)/)
    expect(ios).toContain('name: video-ios')
  })

  it('usa las mismas versiones de pnpm, Node y Java que el build de tiendas', () => {
    expect(setting(yml, 'version')).toBe(setting(buildAndroid, 'version'))
    expect(yml).toMatch(/NODE_VERSION: '22'/)
    expect(buildAndroid).toMatch(/NODE_VERSION: '22'/)
    expect(setting(yml, 'java-version')).toBe(setting(buildAndroid, 'java-version'))
    expect(setting(yml, 'distribution')).toBe(setting(buildAndroid, 'distribution'))
  })

  it('las acciones de terceros van fijadas por SHA de 40 caracteres con su versión al lado', () => {
    const uses = [...yml.matchAll(/^\s*(?:- )?uses:\s*(\S+)(?:\s*#\s*(\S+))?/gm)]
    expect(uses.length).toBeGreaterThan(0)
    const thirdParty = uses.filter((m) => !/^(actions|pnpm)\//.test(m[1]))
    const emulator = thirdParty.find((m) =>
      m[1].startsWith('reactivecircus/android-emulator-runner@'),
    )
    expect(emulator, 'falta android-emulator-runner').toBeDefined()
    for (const m of thirdParty) {
      const ref = m[1].split('@')[1] ?? ''
      expect(ref, `${m[1]} tiene que estar fijada por SHA`).toMatch(/^[0-9a-f]{40}$/)
      expect(m[2] ?? '', `${m[1]} tiene que llevar su versión`).toMatch(/^v\d+\.\d+\.\d+$/)
    }
  })
})

describe('ci.yml no se apila', () => {
  it('no nombra el workflow nuevo ni el plugin', () => {
    const ci = read('ci.yml')
    expect(ci).not.toContain('native-video-test')
    expect(ci).not.toContain('templo-video')
  })
})
