import { describe, it, expect } from 'vitest'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { VIDEO_ERROR_CODES } from '../src/modules/share/video-types'

// Candado de las reglas duras del plugin Android `TemploVideo` (fase 229, planes 03 y 04). Lee los .java
// como texto: no se compilan en esta máquina, así que el test vigila lo que el compilador no ve.

const appRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const javaRoot = join(appRoot, 'src-capacitor', 'plugins', 'templo-video', 'android', 'src', 'main')

function walk(dir: string): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    return statSync(full).isDirectory() ? walk(full) : [full]
  })
}

const files = walk(javaRoot).filter((f) => f.endsWith('.java'))
const sources = files.map((f) => ({ file: f, text: readFileSync(f, 'utf8') }))
const all = sources.map((s) => s.text).join('\n')
const plugin = sources.find((s) => s.file.endsWith('TemploVideoPlugin.java'))?.text ?? ''
const composer = sources.find((s) => s.file.endsWith('VideoComposer.java'))?.text ?? ''

/** Nombres de los métodos de la interfaz `TemploVideoPlugin` de la app. */
const APP_METHODS = [
  'isAvailable',
  'pickVideo',
  'recordVideo',
  'compose',
  'cancel',
  'clearCache',
  'pickMedia',
  'saveImage',
]

describe('fuentes Java del plugin Android', () => {
  it('hay fuentes que leer', () => {
    expect(files.length, 'no hay fuentes .java').toBeGreaterThan(0)
    expect(plugin.length, 'falta TemploVideoPlugin.java').toBeGreaterThan(0)
  })

  it('@CapacitorPlugin está al comienzo de línea y nombra TemploVideo', () => {
    expect(plugin).toMatch(/^@CapacitorPlugin\(/m)
    expect(plugin).toMatch(/name\s*=\s*"TemploVideo"/)
    expect(plugin).toMatch(/^package com\.eltemplo\.video;/m)
    expect(plugin).toMatch(/^@CapacitorPlugin\([\s\S]*?\)\s*\npublic class TemploVideoPlugin/m)
  })

  it('abre galería y cámara con startActivityForResult del plugin y su @ActivityCallback', () => {
    expect(plugin).toContain('startActivityForResult(call, intent, "onPickResult")')
    expect(plugin).toContain('startActivityForResult(call, intent, "onRecordResult")')
    expect(plugin).toContain('startActivityForResult(call, intent, "onPickMediaResult")')
    for (const name of ['onPickResult', 'onRecordResult', 'onPickMediaResult']) {
      expect(plugin, name).toMatch(
        new RegExp(`@ActivityCallback\\s+private void ${name}\\(PluginCall call, ActivityResult`),
      )
    }
    expect((plugin.match(/@ActivityCallback/g) ?? []).length).toBe(3)
  })

  it('no usa lanzadores propios, base64, APIs nuevas de colecciones ni micrófono', () => {
    for (const banned of [
      'registerForActivityResult',
      'ActivityResultLauncher',
      'Base64',
      'base64',
      'List.of(',
      'Map.of(',
      'RECORD_AUDIO',
    ]) {
      expect(all.includes(banned), banned).toBe(false)
    }
  })

  it('posterPath es siempre file:// (Uri.fromFile + toString), nunca una ruta suelta', () => {
    expect(plugin).toMatch(/put\("posterPath",\s*Uri\.fromFile\([^)]*\)\.toString\(\)\)/)
    expect(all).not.toMatch(/posterPath[^\n]*getAbsolutePath\(\)/)
  })

  it('la grabación usa tope de duración, archivo de salida y FileProvider', () => {
    expect(all).toContain('EXTRA_DURATION_LIMIT')
    expect(all).toContain('EXTRA_OUTPUT')
    expect(all).toContain('FileProvider.getUriForFile')
    expect(all).toContain('.fileprovider')
  })

  it('todo reject(...) con código usa uno de VIDEO_ERROR_CODES', () => {
    const codes = new Set<string>(VIDEO_ERROR_CODES)
    const rejects = [...all.matchAll(/reject\(\s*"[^"]*"\s*,\s*"([A-Z_]+)"/g)].map(
      (m) => m[1] ?? '',
    )
    expect(rejects.length).toBeGreaterThan(0)
    for (const code of rejects) expect(codes.has(code), code).toBe(true)
  })

  it('ningún reject(...) queda sin código', () => {
    // reject("texto") a secas o con solo excepción llegaría al puente sin código
    const bare = [...all.matchAll(/\.reject\(([^;]*)\);/g)]
      .map((m) => m[1] ?? '')
      .filter((args) => !/"\s*,\s*"[A-Z_]+"/.test(args))
      // el rechazo del armado reenvía el código que da VideoComposer (validado más abajo)
      .filter((args) => !/^\s*message\s*,\s*code\s*$/.test(args))
    expect(bare).toEqual([])
  })

  it('todo @PluginMethod es un método de la interfaz de la app', () => {
    const names = [...plugin.matchAll(/@PluginMethod\s+public void (\w+)\(/g)].map(
      (m) => m[1] ?? '',
    )
    expect(names.length).toBeGreaterThan(0)
    for (const name of names) expect(APP_METHODS.includes(name), name).toBe(true)
    expect((plugin.match(/@PluginMethod/g) ?? []).length).toBe(names.length)
  })

  it('los dos callbacks salen sin hacer nada si la llamada es null', () => {
    expect((plugin.match(/if \(call == null\) return;/g) ?? []).length).toBeGreaterThanOrEqual(2)
  })

  it('lee metadatos en un hilo aparte y apaga el ejecutor al destruirse', () => {
    expect(plugin).toContain('Executors.newSingleThreadExecutor()')
    expect(plugin).toMatch(/handleOnDestroy\(\)[\s\S]*?shutdown/)
  })

  it('los permisos del plugin son cámara y escritura de fotos, y no hay otros', () => {
    expect(plugin).toMatch(
      /@Permission\(alias = "camera", strings = \{ Manifest\.permission\.CAMERA \}\)/,
    )
    expect(plugin).toMatch(
      /@Permission\(alias = "storage", strings = \{ Manifest\.permission\.WRITE_EXTERNAL_STORAGE \}\)/,
    )
    expect((plugin.match(/@Permission\(/g) ?? []).length).toBe(2)
  })
})

describe('armado con Media3 (VideoComposer y compose)', () => {
  it('VideoComposer existe, no depende de Capacitor y no usa APIs nuevas de colecciones', () => {
    expect(composer.length, 'falta VideoComposer.java').toBeGreaterThan(0)
    expect(composer).not.toContain('com.getcapacitor')
    expect(composer).toMatch(/^package com\.eltemplo\.video;/m)
  })

  it('nombra el recorte cover, los códecs, el HDR a SDR y las dos medidas', () => {
    for (const needle of [
      'LAYOUT_SCALE_TO_FIT_WITH_CROP',
      'VIDEO_H264',
      'AUDIO_AAC',
      'HDR_MODE_TONE_MAP_HDR_TO_SDR_USING_OPEN_GL',
      '1080',
      '1920',
      '720',
      '1280',
    ]) {
      expect(composer.includes(needle), needle).toBe(true)
    }
  })

  it('todos los códigos que pasa a onError están en VIDEO_ERROR_CODES', () => {
    const codes = new Set<string>(VIDEO_ERROR_CODES)
    const used = new Set([...composer.matchAll(/"([A-Z][A-Z_]{3,})"/g)].map((m) => m[1] ?? ''))
    expect(used.size).toBeGreaterThan(0)
    for (const code of used) expect(codes.has(code), code).toBe(true)
    for (const code of ['BUSY', 'CANCELED', 'TIMEOUT', 'ENCODER', 'UNREADABLE', 'FAILED']) {
      expect(used.has(code), `el armado no emite ${code}`).toBe(true)
    }
  })

  it('el Transformer se toca solo desde el hilo principal', () => {
    expect(composer).toMatch(/new Handler\(Looper\.getMainLooper\(\)\)/)
    // cancel() de cualquier hilo hace post al principal, y recién ahí llega a transformer.cancel()
    expect(composer).toMatch(/void cancel\(\)\s*\{\s*main\.post\(/)
    expect((composer.match(/transformer\.cancel\(\)/g) ?? []).length).toBe(1)
    expect((composer.match(/\.getProgress\(/g) ?? []).length).toBe(1)
    expect(composer).toMatch(/main\.postDelayed\(s\.timeoutTask, timeoutMs\)/)
    // el trabajo pesado va en un hilo propio del armado
    expect(composer).toContain('Executors.newSingleThreadExecutor()')
  })

  it('la marca de ocupado se prende de forma atómica dentro de start', () => {
    expect(composer).toContain('AtomicBoolean')
    expect(composer).toContain('busy.compareAndSet(false, true)')
  })

  it('el plugin no toca Media3 ni el Transformer: solo el compositor', () => {
    expect(plugin).not.toContain('androidx.media3')
    expect(plugin).not.toMatch(/new Transformer|Transformer\.\w+\(/)
    expect(plugin).toContain('new VideoComposer(')
  })

  it('el plugin expone exactamente los ocho métodos del contrato', () => {
    const names = [...plugin.matchAll(/@PluginMethod\s+public void (\w+)\(/g)].map(
      (m) => m[1] ?? '',
    )
    expect([...names].sort()).toEqual([...APP_METHODS].sort())
  })

  it('compose avisa el avance y prende y apaga la pantalla una vez cada vez', () => {
    expect(plugin).toContain('notifyListeners("progress"')
    expect((plugin.match(/FLAG_KEEP_SCREEN_ON/g) ?? []).length).toBe(2)
    expect(plugin).toMatch(/addFlags\(WindowManager\.LayoutParams\.FLAG_KEEP_SCREEN_ON\)/)
    expect(plugin).toMatch(/clearFlags\(WindowManager\.LayoutParams\.FLAG_KEEP_SCREEN_ON\)/)
  })

  it('la ruta del resultado es siempre file:// y compose acota los tiempos', () => {
    expect(plugin).toMatch(/put\("uri",\s*Uri\.fromFile\([^;]*\)\.toString\(\)\)/)
    expect(plugin).toMatch(/readMillis\(call, "maxDurationMs", 1000L, 30000L,/)
    expect(plugin).toMatch(/readMillis\(call, "timeoutMs", 1000L, 300000L,/)
  })

  it('los milisegundos se leen sin depender de que JavaScript mande un Long', () => {
    // PluginCall.getLong solo acepta Long y getInt solo Integer: un 30000 llega como Integer
    expect(plugin).toMatch(/call\.getDouble\(name\)/)
    expect(plugin).not.toMatch(/call\.getInt\(/)
  })

  it('cancel siempre resuelve y handleOnDestroy cancela el armado', () => {
    expect(plugin).toMatch(
      /public void cancel\(PluginCall call\)[\s\S]*?composer\.cancel\(\)[\s\S]*?call\.resolve\(\);/,
    )
    expect(plugin).toMatch(
      /handleOnDestroy\(\)\s*\{\s*if \(composer != null\) composer\.cancel\(\)/,
    )
  })

  it('el armado limpia la salida previa y guarda un solo armado a la vez', () => {
    expect(composer).toMatch(/s\.output\.delete\(\)/)
    expect(composer).toContain('"BUSY"')
  })
})

describe('tope de espera al leer el video elegido (plan 12)', () => {
  const describeFn = /private void describe\([\s\S]*?\n {4}\}\n/.exec(plugin)?.[0] ?? ''

  it('hay un único tope con nombre y se agenda solo al leer, nunca al abrir las pantallas', () => {
    expect(describeFn.length).toBeGreaterThan(0)
    expect(plugin.match(/PREPARE_TIMEOUT_MS = \d+L/g)?.length).toBe(1)
    expect(plugin.match(/watchdog\.schedule\(/g)?.length).toBe(1)
    expect(describeFn).toContain('watchdog.schedule(')
    expect(describeFn).toContain('PREPARE_TIMEOUT_MS')
    // abrir galería o cámara no arranca ningún reloj
    const openers = /public void pickVideo[\s\S]*?private void onPickResult/.exec(plugin)?.[0] ?? ''
    expect(openers).not.toContain('PREPARE_TIMEOUT_MS')
    expect(openers).not.toContain('watchdog')
  })

  it('al vencer corta el trabajo, borra el cuadro parcial y rechaza con UNREADABLE', () => {
    const timer = /watchdog\.schedule\([\s\S]*?PREPARE_TIMEOUT_MS/.exec(describeFn)?.[0] ?? ''
    expect(timer).toContain('job.cancel(true)')
    expect(timer).toContain('discardPoster(poster)')
    expect(timer).toContain('replaceWorkers(worker)')
    expect(timer).toMatch(/call\.reject\("Timed out reading the video", "UNREADABLE"\)/)
  })

  it('la llamada se cierra una sola vez: trabajo, error y reloj pasan por compareAndSet', () => {
    expect(
      describeFn.match(/settled\.compareAndSet\(false, true\)/g)?.length,
    ).toBeGreaterThanOrEqual(4)
    // ningún resolve/reject de la lectura queda fuera de un compareAndSet previo
    for (const m of describeFn.matchAll(/call\.(resolve|reject)\(/g)) {
      const before = describeFn.slice(0, m.index)
      expect(before.lastIndexOf('compareAndSet'), m[0]).toBeGreaterThan(-1)
    }
  })

  it('el reloj se apaga al terminar y el planificador se apaga al destruirse', () => {
    expect(describeFn.match(/stopTimer\(timer\)/g)?.length).toBeGreaterThanOrEqual(3)
    expect(plugin).toMatch(/handleOnDestroy\(\)[\s\S]*?watchdog\.shutdownNow\(\)/)
  })
})

describe('grabar sin cámara (plan 12)', () => {
  it('recordVideo rechaza NO_CAMERA si no hay cámara, y el manifiesto deja ver la app de cámara', () => {
    expect(plugin).toMatch(/hasSystemFeature\(PackageManager\.FEATURE_CAMERA_ANY\)/)
    expect(plugin).toMatch(/resolveActivity\(pm\) != null/)
    expect(plugin).toMatch(/if \(!canRecord\(\)\) \{\s*call\.reject\("[^"]*", "NO_CAMERA"\);/)
    const manifest = readFileSync(
      join(appRoot, 'src-capacitor', 'android', 'app', 'src', 'main', 'AndroidManifest.xml'),
      'utf8',
    )
    expect(manifest).toContain('android.media.action.VIDEO_CAPTURE')
  })
})

describe('galería de fotos y videos (fase 232, D-09)', () => {
  const callback = /private void onPickMediaResult\([\s\S]*?\n {4}\}\n/.exec(plugin)?.[0] ?? ''

  it('pickMedia abre una sola galería con fotos y videos, y pickVideo sigue con solo videos', () => {
    expect(plugin).toContain('ActivityResultContracts.PickVisualMedia.ImageAndVideo.INSTANCE')
    expect(plugin).toContain('ActivityResultContracts.PickVisualMedia.VideoOnly.INSTANCE')
    expect(plugin.match(/createIntent\(/g)?.length).toBe(1)
  })

  it('al volver mira el tipo del archivo y sale sin hacer nada si la llamada es null', () => {
    expect(callback).toContain('if (call == null) return;')
    expect(callback).toContain('getContentResolver().getType(uri)')
    expect(callback).toContain('startsWith("image/")')
    expect(callback).toContain('startsWith("video/")')
  })

  it('la foto pasa por el mismo tope de espera y sale con photoPath file://', () => {
    expect(plugin).toContain('PhotoPrep.prepare(')
    expect(plugin).toMatch(/put\("photoPath",\s*Uri\.fromFile\([^)]*\)\.toString\(\)\)/)
    expect(plugin).toContain('VideoFiles.photoFile(')
  })

  it('PhotoPrep y GallerySaver no dependen de Capacitor', () => {
    for (const name of ['PhotoPrep.java', 'GallerySaver.java']) {
      const text = sources.find((s) => s.file.endsWith(name))?.text ?? ''
      expect(text.length, `falta ${name}`).toBeGreaterThan(0)
      expect(text, name).not.toContain('com.getcapacitor')
    }
  })

  it('PhotoPrep endereza, achica, aplana sobre blanco y guarda JPEG 85', () => {
    const text = sources.find((s) => s.file.endsWith('PhotoPrep.java'))?.text ?? ''
    for (const needle of [
      'ImageDecoder',
      'ALLOCATOR_SOFTWARE',
      'setTargetSize',
      'inSampleSize',
      'android.media.ExifInterface',
      'Color.WHITE',
      'Bitmap.CompressFormat.JPEG, 85',
      'OutOfMemoryError',
    ]) {
      expect(text.includes(needle), needle).toBe(true)
    }
  })
})

describe('guardar el sticker en las fotos (fase 232, D-05)', () => {
  const saver = sources.find((s) => s.file.endsWith('GallerySaver.java'))?.text ?? ''
  const save = /public void saveImage\([\s\S]*?\n {4}\}\n/.exec(plugin)?.[0] ?? ''

  it('isAvailable avisa las dos funciones nuevas', () => {
    expect(plugin).toContain('put("canPickMedia", true)')
    expect(plugin).toContain('put("canSaveImage", true)')
  })

  it('IS_PENDING se prende y se apaga, y si falla se borra la fila', () => {
    expect(saver).toMatch(/put\(MediaStore\.Images\.Media\.IS_PENDING, 1\)/)
    expect(saver).toMatch(/put\(MediaStore\.Images\.Media\.IS_PENDING, 0\)/)
    expect(saver).toMatch(/finally \{\s*if \(!published\) resolver\.delete\(row, null, null\);/)
  })

  it('copia los bytes tal cual: no decodifica ni recomprime', () => {
    expect(saver.length).toBeGreaterThan(0)
    expect(saver).not.toMatch(/BitmapFactory|ImageDecoder|\.compress\(/)
    expect(saver).toContain('Environment.DIRECTORY_PICTURES')
    expect(saver).toContain('"El Templo"')
    expect(saver).toContain('MediaScannerConnection.scanFile')
  })

  it('el permiso de escritura solo se pide antes de Android 10', () => {
    expect(save).toMatch(
      /if \(Build\.VERSION\.SDK_INT < 29 && getPermissionState\("storage"\) != PermissionState\.GRANTED\) \{\s*requestPermissionForAlias\("storage", call, "onStoragePermission"\);/,
    )
    expect(plugin.match(/requestPermissionForAlias\(/g)?.length).toBe(1)
    expect(plugin).toMatch(
      /@PermissionCallback\s+private void onStoragePermission\(PluginCall call\) \{\s*if \(call == null\) return;/,
    )
    expect(plugin).toContain('"PERMISSION"')
  })

  it('solo acepta archivos dentro de la caché, en forma canónica, y limpia el nombre', () => {
    expect(plugin).toMatch(/getCacheDir\(\)\.getCanonicalPath\(\) \+ File\.separator/)
    expect(plugin).toContain('getCanonicalFile()')
    expect(saver).toContain('replaceAll("[^A-Za-z0-9_-]", "")')
    expect(saver).toContain('".png"')
  })

  it('el manifiesto pide la escritura con tope en Android 9', () => {
    const manifest = readFileSync(
      join(appRoot, 'src-capacitor', 'android', 'app', 'src', 'main', 'AndroidManifest.xml'),
      'utf8',
    )
    expect(manifest).toMatch(
      /<uses-permission\s+android:name="android\.permission\.WRITE_EXTERNAL_STORAGE"\s+android:maxSdkVersion="28"\s*\/>/,
    )
  })
})
