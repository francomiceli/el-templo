import { describe, it, expect } from 'vitest'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

// Candado del enganche del plugin local `templo-video` (fase 229, plan 02). Lee los archivos como
// texto: el build de tiendas corre `pnpm install --frozen-lockfile` + `cap sync`, y un
// desfasaje entre `package.json` y el lockfile lo rompe recién ahí. Acá salta antes.

const appRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const cap = join(appRoot, 'src-capacitor')
const pluginDir = join(cap, 'plugins', 'templo-video')

const read = (path: string): string => readFileSync(path, 'utf8')

const capPackage = JSON.parse(read(join(cap, 'package.json'))) as {
  dependencies: Record<string, string>
}
const lockfile = read(join(cap, 'pnpm-lock.yaml'))

/** Bloque `importers: .: dependencies:` del lockfile (hasta `devDependencies:`). */
function importerDependencies(): string {
  const start = lockfile.indexOf('importers:')
  const deps = lockfile.indexOf('    dependencies:', start)
  const end = lockfile.indexOf('    devDependencies:', deps)
  expect(start).toBeGreaterThan(-1)
  expect(deps).toBeGreaterThan(start)
  expect(end).toBeGreaterThan(deps)
  return lockfile.slice(deps, end)
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    return statSync(full).isDirectory() ? walk(full) : [full]
  })
}

describe('src-capacitor/package.json', () => {
  it('declara templo-video como dependencia link: al paquete local', () => {
    expect(capPackage.dependencies['templo-video']).toBe('link:./plugins/templo-video')
  })

  it('conserva las dependencias de Capacitor que ya tenía', () => {
    for (const name of [
      '@capacitor/android',
      '@capacitor/core',
      '@capacitor/ios',
      '@capacitor/camera',
      '@capacitor/filesystem',
      '@capacitor/share',
    ]) {
      expect(capPackage.dependencies[name], name).toBeTruthy()
    }
  })
})

describe('src-capacitor/pnpm-lock.yaml', () => {
  it('tiene la entrada templo-video en el importador', () => {
    const block = importerDependencies()
    expect(block).toMatch(
      /\n {6}templo-video:\n {8}specifier: link:\.\/plugins\/templo-video\n {8}version: link:plugins\/templo-video\n/,
    )
  })

  it('el specifier de CADA dependencia del package.json coincide con el del lockfile', () => {
    const block = importerDependencies()
    for (const [name, specifier] of Object.entries(capPackage.dependencies)) {
      const key = name.startsWith('@') ? `'${name}'` : name
      const at = block.indexOf(`\n      ${key}:\n`)
      expect(at, `${name} falta en el lockfile`).toBeGreaterThan(-1)
      const entry = block.slice(at).split('\n').slice(2, 3)[0] ?? ''
      expect(entry.trim(), name).toBe(`specifier: ${specifier}`)
    }
  })

  it('no hay dependencias en el lockfile que el package.json no declare', () => {
    const block = importerDependencies()
    const names = [...block.matchAll(/\n {6}('?[^\s:]+'?):\n/g)].map((m) =>
      (m[1] ?? '').replace(/'/g, ''),
    )
    expect(names.sort()).toEqual(Object.keys(capPackage.dependencies).sort())
  })
})

describe('paquete plugins/templo-video', () => {
  it('su package.json tiene la clave capacitor para Android y iOS', () => {
    const pkg = JSON.parse(read(join(pluginDir, 'package.json'))) as {
      name: string
      main?: string
      types?: string
      capacitor: { android: { src: string }; ios: { src: string } }
    }
    expect(pkg.name).toBe('templo-video')
    expect(pkg.capacitor.android.src).toBe('android')
    expect(pkg.capacitor.ios.src).toBe('ios')
    expect(pkg.main).toBeUndefined()
    expect(pkg.types).toBeUndefined()
  })

  it('no lleva archivos .js, .ts, .mjs ni .cjs (el lint de CI barre src-capacitor)', () => {
    const offenders = walk(pluginDir).filter((f) => /\.(js|ts|mjs|cjs)$/.test(f))
    expect(offenders).toEqual([])
  })

  it('el podspec y Package.swift usan los nombres fijos', () => {
    expect(existsSync(join(pluginDir, 'TemploVideo.podspec'))).toBe(true)
    const podspec = read(join(pluginDir, 'TemploVideo.podspec'))
    expect(podspec).toContain("s.name = 'TemploVideo'")
    const swift = read(join(pluginDir, 'Package.swift'))
    expect(swift).toContain('name: "TemploVideo"')
    expect(swift).toContain('"TemploVideoPlugin"')
    expect(swift).toContain('"TemploVideoPluginTests"')
  })

  it('build.gradle fija Media3 1.11.2 y no aplica kotlin-android', () => {
    const gradle = read(join(pluginDir, 'android', 'build.gradle'))
    expect(gradle).toContain("media3Version = '1.11.2'")
    expect(gradle).toContain('media3-transformer')
    expect(gradle).toContain('media3-effect')
    expect(gradle).toContain('media3-common')
    expect(gradle).not.toContain('kotlin-android')
    expect(gradle).toContain('namespace = "com.eltemplo.video"')
  })
})

describe('manifest de la app y MainActivity', () => {
  const manifest = read(join(cap, 'android/app/src/main/AndroidManifest.xml'))

  it('declara <queries> con VIDEO_CAPTURE antes de <application>', () => {
    const queries = manifest.indexOf('<queries>')
    expect(queries).toBeGreaterThan(-1)
    expect(queries).toBeLessThan(manifest.indexOf('<application'))
    expect(manifest.slice(queries, manifest.indexOf('</queries>'))).toContain(
      'android.media.action.VIDEO_CAPTURE',
    )
  })

  it('conserva CAMERA, pide escribir fotos solo hasta Android 9 y no pide micrófono ni lectura', () => {
    expect(manifest).toContain('android.permission.CAMERA')
    expect(manifest).toMatch(
      /android:name="android\.permission\.WRITE_EXTERNAL_STORAGE"\s+android:maxSdkVersion="28"/,
    )
    expect(manifest.match(/WRITE_EXTERNAL_STORAGE/g)?.length).toBe(1)
    expect(manifest).not.toContain('READ_MEDIA_IMAGES')
    expect(manifest).not.toContain('RECORD_AUDIO')
    expect(manifest).not.toContain('READ_MEDIA_VIDEO')
    expect(manifest).not.toContain('READ_EXTERNAL_STORAGE')
  })

  it('MainActivity no registra plugins a mano (lo hace cap sync)', () => {
    const main = read(join(cap, 'android/app/src/main/java/com/eltemplo/app/MainActivity.java'))
    expect(main).not.toContain('registerPlugin')
  })
})
