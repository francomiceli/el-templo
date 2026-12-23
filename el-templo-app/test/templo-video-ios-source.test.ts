import { describe, it, expect } from 'vitest'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { VIDEO_ERROR_CODES } from '../src/modules/share/video-types'

// Candado de las reglas duras del plugin iOS `TemploVideo` (fase 229, plan 05). Lee los .swift como
// texto: no se compilan en esta máquina (no hay Xcode), así que el test vigila lo que el compilador
// no ve. Cuenta también los comentarios.

const appRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const pluginRoot = join(appRoot, 'src-capacitor', 'plugins', 'templo-video')
const swiftRoot = join(pluginRoot, 'ios', 'Sources')
const testsRoot = join(pluginRoot, 'ios', 'Tests', 'TemploVideoPluginTests')

function walk(dir: string): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    return statSync(full).isDirectory() ? walk(full) : [full]
  })
}

const files = walk(swiftRoot).filter((f) => f.endsWith('.swift'))
const sources = files.map((f) => ({ file: f, text: readFileSync(f, 'utf8') }))
const all = sources.map((s) => s.text).join('\n')
const composer = sources.find((s) => s.file.endsWith('TemploVideoComposer.swift'))?.text ?? ''
const filesHelper = sources.find((s) => s.file.endsWith('TemploVideoFiles.swift'))?.text ?? ''
const xcTest = walk(testsRoot)
  .filter((f) => f.endsWith('TemploVideoComposerTests.swift'))
  .map((f) => readFileSync(f, 'utf8'))
  .join('\n')

describe('fuentes Swift del plugin iOS', () => {
  it('hay fuentes que leer', () => {
    expect(files.length, 'no hay fuentes .swift').toBeGreaterThan(0)
    expect(composer.length, 'falta TemploVideoComposer.swift').toBeGreaterThan(0)
    expect(filesHelper.length, 'falta TemploVideoFiles.swift').toBeGreaterThan(0)
  })

  it('en todo el paquete hay como mucho un @objc( y es el del plugin', () => {
    const marks = [...all.matchAll(/@objc\(([^)]*)\)/g)].map((m) => m[1])
    expect(marks.length).toBeLessThanOrEqual(1)
    for (const name of marks) expect(name).toBe('TemploVideoPlugin')
    expect(composer).not.toContain('@objc(')
    expect(filesHelper).not.toContain('@objc(')
    expect(xcTest).not.toContain('@objc(')
  })

  it('no usa la herramienta de animación, base64 ni async/await', () => {
    for (const banned of ['AVVideoCompositionCoreAnimationTool', 'base64', 'Base64']) {
      expect(all.includes(banned), banned).toBe(false)
    }
    // la palabra clave suelta; `DispatchQueue.main.async {` (con punto) sí se usa
    expect(all).not.toMatch(/(^|[^.\w])async\s/m)
    expect(all).not.toMatch(/(^|[^.\w])await\s/m)
  })

  it('el compositor arma con filtros de CoreImage, MP4 y las dos medidas', () => {
    for (const needle of [
      'applyingCIFiltersWithHandler',
      '.mp4',
      'shouldOptimizeForNetworkUse',
      'AVVideoColorPrimaries_ITU_R_709_2',
      'AVVideoTransferFunction_ITU_R_709_2',
      'AVVideoYCbCrMatrix_ITU_R_709_2',
      'cancelExport',
      'composited(over:',
      '1080',
      '1920',
      '720',
      '1280',
    ]) {
      expect(composer.includes(needle), needle).toBe(true)
    }
    expect(composer).not.toMatch(/import\s+Capacitor/)
    expect(filesHelper).not.toMatch(/import\s+Capacitor/)
    expect(xcTest).not.toMatch(/import\s+Capacitor/)
  })

  it('cancel() salta al hilo principal antes de tocar nada', () => {
    const body = /func cancel\(\)\s*\{([\s\S]*?)\n {4}\}\n/.exec(composer)?.[1] ?? ''
    expect(body.length, 'no se encontró cancel()').toBeGreaterThan(0)
    const hop = body.indexOf('runOnMain')
    expect(hop).toBeGreaterThanOrEqual(0)
    expect(body.indexOf('cancelExport')).toBe(-1)
    expect(body.indexOf('invalidate')).toBe(-1)
    // runOnMain usa el hilo principal de verdad
    expect(composer).toMatch(
      /func runOnMain[\s\S]*?Thread\.isMainThread[\s\S]*?DispatchQueue\.main\.async/,
    )
  })

  it('el reloj del tiempo máximo y el avance corren en el hilo principal', () => {
    expect(composer).toMatch(/DispatchQueue\.main\.asyncAfter/)
    expect(composer).toMatch(/RunLoop\.main\.add\(/)
  })

  it('no desenvuelve a la fuerza ni corta con fatalError', () => {
    expect(all).not.toMatch(/\btry!/)
    expect(all).not.toMatch(/\bfatalError\b/)
    expect(all).not.toMatch(/\bas!/)
    // `!` pegado a un identificador, `)` o `]` (desenvolver a la fuerza); `!=` y `!x` quedan afuera
    expect(all).not.toMatch(/[\w)\]]!(?!=)/)
  })

  it('las capturas de self en cierres son débiles', () => {
    expect(composer).toContain('[weak self')
    expect(composer).not.toMatch(/\[unowned/)
  })

  it('los valores de texto de ComposerError están todos en VIDEO_ERROR_CODES', () => {
    const block = /enum ComposerError[\s\S]*?\n {4}\}/.exec(composer)?.[0] ?? ''
    expect(block.length, 'no se encontró ComposerError').toBeGreaterThan(0)
    const values = [...block.matchAll(/case\s+\w+\s*=\s*"([A-Z_]+)"/g)].map((m) => m[1] ?? '')
    expect(values.length).toBeGreaterThan(0)
    const codes = new Set<string>(VIDEO_ERROR_CODES)
    for (const value of values) expect(codes.has(value), value).toBe(true)
    // el contrato del plan: estos seis
    expect(new Set(values)).toEqual(
      new Set(['CANCELED', 'UNREADABLE', 'TIMEOUT', 'ENCODER', 'BUSY', 'FAILED']),
    )
  })

  it('la carpeta de trabajo es share-video dentro de la caché y los nombres son los fijos', () => {
    expect(filesHelper).toContain('share-video')
    expect(filesHelper).toContain('cachesDirectory')
    for (const name of ['elegido', 'cuadro.jpg', 'salida.mp4']) {
      expect(filesHelper.includes(name), name).toBe(true)
    }
  })

  it('las rutas se aceptan con o sin file:// y se devuelven siempre con file://', () => {
    expect(filesHelper).toContain('"file://"')
    expect(filesHelper).toMatch(/static func fileURL\(from path: String\)/)
    expect(filesHelper).toMatch(/static func uriString\(/)
  })
})

const plugin = sources.find((s) => s.file.endsWith('TemploVideoPlugin.swift'))?.text ?? ''
const probe = sources.find((s) => s.file.endsWith('TemploVideoProbe.swift'))?.text ?? ''

describe('plugin iOS TemploVideo (plan 06)', () => {
  it('existen el plugin y el lector de medidas', () => {
    expect(plugin.length, 'falta TemploVideoPlugin.swift').toBeGreaterThan(0)
    expect(probe.length, 'falta TemploVideoProbe.swift').toBeGreaterThan(0)
  })

  it('hay exactamente UN @objc( con nombre en todo ios/Sources y es el del plugin', () => {
    const marks = [...all.matchAll(/@objc\(([^)]*)\)/g)].map((m) => m[1])
    expect(marks).toEqual(['TemploVideoPlugin'])
    expect(plugin).toMatch(
      /@objc\(TemploVideoPlugin\)\s*\n\s*public class TemploVideoPlugin: CAPPlugin, CAPBridgedPlugin/,
    )
  })

  it('se registra con identifier, jsName y los ocho métodos del contrato', () => {
    expect(plugin).toContain('identifier = "TemploVideoPlugin"')
    expect(plugin).toContain('jsName = "TemploVideo"')
    const block = /pluginMethods[^=]*=\s*\[([\s\S]*?)\n\s*\]/.exec(plugin)?.[1] ?? ''
    const names = [
      ...block.matchAll(/CAPPluginMethod\(name: "(\w+)", returnType: CAPPluginReturnPromise\)/g),
    ].map((m) => m[1])
    expect(names).toEqual([
      'isAvailable',
      'pickVideo',
      'recordVideo',
      'compose',
      'cancel',
      'clearCache',
      'pickMedia',
      'saveImage',
    ])
    for (const name of names) {
      expect(plugin, name).toMatch(new RegExp(`@objc func ${name}\\(_ call: CAPPluginCall\\)`))
    }
  })

  it('usa el selector sin permiso y la cámara con tope de duración', () => {
    for (const needle of [
      'PHPickerViewController',
      'PHPickerConfiguration',
      '.videos',
      'selectionLimit = 1',
      'preferredAssetRepresentationMode',
      'UIImagePickerController',
      'videoMaximumDuration',
      'loadFileRepresentation',
      'AVCaptureDevice.authorizationStatus',
      'isSourceTypeAvailable(.camera)',
    ]) {
      expect(plugin.includes(needle), needle).toBe(true)
    }
    // el selector no pide permiso: lo único permitido es pedir el de agregar, al guardar el sticker
    for (const s of sources) {
      const calls = [...s.text.matchAll(/requestAuthorization\b[^\n{]*/g)].map((m) => m[0])
      if (calls.length === 0) continue
      expect(s.file).toMatch(/TemploVideo(Photos|Plugin)\.swift$/)
      for (const call of calls) expect(call).toMatch(/^requestAuthorization\(for: \.addOnly\)/)
    }
  })

  it('el archivo temporal se copia dentro del bloque de loadFileRepresentation', () => {
    const block = /loadFileRepresentation[\s\S]*?\n {8}\}\n/.exec(plugin)?.[0] ?? ''
    expect(block.length).toBeGreaterThan(0)
    expect(block).toContain('self.ingest(url, moving: false, token: token)')
  })

  it('avisa el avance, devuelve file:// y recibe rutas con o sin file://', () => {
    expect(plugin).toContain('notifyListeners("progress"')
    expect(plugin).toContain('absoluteString')
    expect(plugin).toContain('TemploVideoFiles.fileURL(from:')
    expect(all).toContain('URL(fileURLWithPath:')
    expect(plugin).not.toMatch(/"(source|posterPath|uri)":\s*[\w.]*\.path\b/)
    expect(plugin).not.toMatch(/\.path,/)
  })

  it('todo segundo argumento de texto de reject y de fail está en VIDEO_ERROR_CODES', () => {
    const codes = new Set<string>(VIDEO_ERROR_CODES)
    const rejects = [...plugin.matchAll(/reject\(\s*"[^"]*"\s*,\s*"([^"]*)"/g)].map(
      (m) => m[1] ?? '',
    )
    const fails = [...plugin.matchAll(/fail\(\s*"([^"]*)"\s*,/g)].map((m) => m[1] ?? '')
    expect(rejects.length).toBeGreaterThan(0)
    expect(fails.length).toBeGreaterThan(0)
    for (const code of [...rejects, ...fails]) expect(codes.has(code), code).toBe(true)
    // cubre lo que pide el plan: cancelar, sin cámara, permiso, ilegible
    for (const code of ['CANCELED', 'NO_CAMERA', 'PERMISSION', 'UNREADABLE', 'BUSY']) {
      expect([...rejects, ...fails], code).toContain(code)
    }
  })

  it('el armado mantiene la pantalla encendida y la devuelve al terminar', () => {
    expect(plugin).toContain('isIdleTimerDisabled = true')
    expect(plugin).toContain('isIdleTimerDisabled = false')
    expect(plugin).toContain('composer.cancel()')
    expect(plugin).toContain('TemploVideoFiles.clear()')
  })

  it('presentar pantallas y resolver tras un delegado van por el hilo principal', () => {
    expect(plugin).toMatch(
      /DispatchQueue\.main\.async \{ \[weak self\] in[\s\S]*?host\.present\(picker/,
    )
    const settle = /private func settle[\s\S]*?\n {4}\}\n/.exec(plugin)?.[0] ?? ''
    expect(settle).toContain('DispatchQueue.main.async')
    expect(settle).toContain('self.pendingCall = nil')
    // las dos presentaciones guardan la llamada y comprueban que no haya otra pantalla
    expect(plugin.match(/host\.present\(/g)?.length).toBe(2)
    expect(plugin.match(/presentedViewController != nil/g)?.length).toBe(2)
  })

  it('sin base64, sin la herramienta de animación y sin API posterior a iOS 15', () => {
    expect(plugin + probe).not.toMatch(/base64|AVVideoCompositionCoreAnimationTool/i)
    expect(plugin + probe).not.toMatch(/PHPickerFilter\.all\(/)
    expect(plugin + probe).not.toMatch(/\bload\(|\.load\(\.|requestAuthorization/)
  })

  it('el lector de medidas usa AVAssetImageGenerator con el giro aplicado y JPEG 0,85', () => {
    for (const needle of [
      'appliesPreferredTrackTransform = true',
      'maximumSize',
      'min(1.0, seconds / 2.0)',
      'jpegData(compressionQuality: 0.85)',
      'preferredTransform',
    ]) {
      expect(probe.includes(needle), needle).toBe(true)
    }
  })
})

describe('XCTest del armado', () => {
  it('existe, usa Bundle.module y tiene los 8 casos', () => {
    expect(xcTest.length, 'falta TemploVideoComposerTests.swift').toBeGreaterThan(0)
    expect(xcTest).toContain('Bundle.module')
    expect(xcTest).toContain('muestra-horizontal')
    expect(xcTest).toContain('muestra-sin-audio')
    expect(xcTest).toContain('@testable import TemploVideoPlugin')
    expect((xcTest.match(/func test\w+\(/g) ?? []).length).toBe(8)
  })
})

describe('videos de muestra de iOS', () => {
  const android = join(pluginRoot, 'android', 'src', 'androidTest', 'assets')
  const ios = join(testsRoot, 'Fixtures')
  for (const name of ['muestra-horizontal.mp4', 'muestra-sin-audio.mp4']) {
    it(`${name} es idéntico al de Android`, () => {
      expect(existsSync(join(ios, name)), `falta ${name} en iOS`).toBe(true)
      expect(existsSync(join(android, name)), `falta ${name} en Android`).toBe(true)
      const a = readFileSync(join(android, name))
      const b = readFileSync(join(ios, name))
      expect(b.length).toBe(a.length)
      expect(b.equals(a)).toBe(true)
    })
  }
})

describe('tope de espera al preparar el video elegido en iPhone (plan 12)', () => {
  const settleFn = /private func settle[\s\S]*?\n {4}\}\n/.exec(plugin)?.[0] ?? ''
  const expireFn = /private func expirePrepare[\s\S]*?\n {4}\}\n/.exec(plugin)?.[0] ?? ''
  const pickerFn = /public func picker\([\s\S]*?\n {4}\}\n/.exec(plugin)?.[0] ?? ''
  const cameraFn =
    /public func imagePickerController\(\s*_ picker: UIImagePickerController,\s*didFinishPickingMediaWithInfo[\s\S]*?\n {4}\}\n/.exec(
      plugin,
    )?.[0] ?? ''

  it('hay un único tope con nombre, que empieza al elegir y no al presentar las pantallas', () => {
    expect(plugin.match(/prepareTimeoutSeconds: TimeInterval = \d+/g)?.length).toBe(1)
    expect(plugin.match(/prepareTimeoutSeconds/g)?.length).toBe(2)
    expect(plugin.match(/beginPrepare\(\)/g)?.length).toBe(3)
    expect(plugin).toMatch(
      /private func beginPrepare[\s\S]*?asyncAfter\(deadline: \.now\(\) \+ TemploVideoPlugin\.prepareTimeoutSeconds/,
    )
    // los dos delegados que reciben lo elegido arrancan el reloj; presentar las pantallas no
    expect(pickerFn).toContain('beginPrepare()')
    expect(cameraFn).toContain('beginPrepare()')
    expect(plugin.match(/host\.present\(/g)?.length).toBe(2)
    const presenters = /@objc func pickVideo[\s\S]*?@objc func compose/.exec(plugin)?.[0] ?? ''
    expect(presenters).not.toContain('beginPrepare')
  })

  it('guarda el Progress de loadFileRepresentation y lo cancela al vencer', () => {
    expect(pickerFn).toMatch(/let progress = first\.itemProvider\.loadFileRepresentation/)
    expect(pickerFn).toContain('prepareProgress = progress')
    expect(expireFn).toContain('prepareProgress?.cancel()')
    expect(expireFn).toContain('"UNREADABLE"')
  })

  it('el vencimiento rechaza una sola vez: solo si la marca sigue vigente y la llamada sigue ahí', () => {
    expect(expireFn).toMatch(/guard token == prepareToken, let call = pendingCall/)
    expect(expireFn).toContain('pendingCall = nil')
    expect(expireFn.match(/call\.reject\(/g)?.length).toBe(1)
  })

  it('un resultado tardío se ignora y borra lo que dejó', () => {
    expect(settleFn).toContain('token != self.prepareToken')
    expect(settleFn).toContain('stale?()')
    expect(plugin).toMatch(
      /let discard: \(\) -> Void = \{[\s\S]*?removeItem\(at: destination\)[\s\S]*?removeItem\(at: poster\)/,
    )
    expect(plugin).toMatch(/settle\(token, stale: discard\)/)
    // todo fail de la preparación lleva su marca
    expect(plugin).toContain('"No pudimos leer el video", token: token')
  })
})

const photos = sources.find((s) => s.file.endsWith('TemploVideoPhotos.swift'))?.text ?? ''

describe('galería de fotos y videos en iPhone (fase 232, D-09)', () => {
  const pickerFn = /public func picker\([\s\S]*?\n {4}\}\n/.exec(plugin)?.[0] ?? ''
  const photoFn = /private func loadPhoto\([\s\S]*?\n {4}\}\n/.exec(plugin)?.[0] ?? ''

  it('pickMedia abre fotos y videos y pickVideo sigue con solo videos', () => {
    expect(plugin).toContain('PHPickerFilter.any(of: [.images, .videos])')
    expect(plugin).toContain('presentLibrary(call, photos: false)')
    expect(plugin).toContain('presentLibrary(call, photos: true)')
  })

  it('pregunta primero por imagen y después por video: una Live Photo entra como foto', () => {
    const image = pickerFn.indexOf('UTType.image')
    const movie = pickerFn.indexOf('UTType.movie')
    expect(image).toBeGreaterThan(-1)
    expect(movie).toBeGreaterThan(image)
    expect(pickerFn).toContain('acceptsPhotos')
  })

  it('la foto se prepara dentro del bloque de loadFileRepresentation, con su marca y descarte', () => {
    const block =
      /loadFileRepresentation\(forTypeIdentifier: UTType\.image\.identifier\)[\s\S]*?\n {8}\}\n/.exec(
        photoFn,
      )?.[0] ?? ''
    expect(block).toContain('TemploVideoPhotos.prepare(')
    expect(block).toContain('settle(token, stale:')
    expect(block).toContain('"photoPath": photoString')
    expect(photoFn).toContain('prepareProgress = progress')
  })

  it('endereza y achica con ImageIO, sin abrir la foto entera, sobre blanco y en JPEG 0,85', () => {
    for (const needle of [
      'CGImageSourceCreateThumbnailAtIndex',
      'kCGImageSourceCreateThumbnailFromImageAlways',
      'kCGImageSourceCreateThumbnailWithTransform',
      'kCGImageSourceThumbnailMaxPixelSize',
      'setFillColor(red: 1, green: 1, blue: 1, alpha: 1)',
      'kCGImageDestinationLossyCompressionQuality: 0.85',
    ]) {
      expect(photos.includes(needle), needle).toBe(true)
    }
    expect(photos).not.toContain('UIImage')
    expect(photos).not.toMatch(/import\s+Capacitor/)
    expect(filesHelper).toContain('foto.jpg')
  })
})

describe('guardar el sticker en las fotos del iPhone (fase 232, D-05)', () => {
  it('isAvailable avisa las dos funciones nuevas', () => {
    expect(plugin).toContain('"canPickMedia": true')
    expect(plugin).toContain('"canSaveImage": true')
  })

  it('copia el archivo tal cual con PHAssetCreationRequest, nunca con UIImage', () => {
    expect(photos).toContain('PHAssetCreationRequest.forAsset()')
    expect(photos).toContain('addResource(with: .photo, fileURL:')
    expect(photos).toContain('originalFilename')
    expect(photos).toContain('performChanges')
    expect(all).not.toContain('UIImageWriteToSavedPhotosAlbum')
  })

  it('solo acepta archivos de la caché de la app, con los enlaces simbólicos resueltos', () => {
    expect(plugin).toContain('TemploVideoFiles.isCacheFile(')
    expect(filesHelper).toContain('resolvingSymlinksInPath()')
  })

  it('sin permiso rechaza con PERMISSION y responde en el hilo principal', () => {
    const save = /@objc func saveImage\([\s\S]*?\n {4}\}\n/.exec(plugin)?.[0] ?? ''
    expect(save).toContain('DispatchQueue.main.async')
    expect(save).toContain('"PERMISSION"')
    expect(save).toContain('"FAILED"')
    expect(photos).toContain('status == .authorized || status == .limited')
  })
})
