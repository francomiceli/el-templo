import { describe, it, expect, vi } from 'vitest'
import {
  isWindowsUserAgent,
  sendImage,
  sendTextOnly,
  SHARE_CACHE_PATH,
  SHARE_FILE_NAME,
  type SendDeps,
} from '../send-image'

// Fase 223, plan 10: la cadena imagen -> solo texto con el link -> descarga, y la cancelación
// en cada plataforma. Dependencias falsas: nada toca el teléfono ni el navegador.

const TEXT = 'Entrená conmigo en El Templo https://eltemplo.example/i/JUAN-4M8P'
const DATA_URL = 'data:image/jpeg;base64,AAAA'
const BASE64 = 'AAAA'

function makeBlob(): Blob {
  return new Blob(['jpeg-bytes'], { type: 'image/jpeg' })
}

function makeDeps(over: Partial<SendDeps> = {}): SendDeps {
  return {
    isNative: vi.fn(() => true),
    // Por defecto, un build sin el plugin de archivos: los casos del plan 10 siguen probando lo mismo.
    canShareFile: vi.fn(() => false),
    nativeShareFile: vi.fn(async () => ({})),
    nativeShare: vi.fn(async () => ({})),
    nativeShareText: vi.fn(async () => ({})),
    webCanShareFile: vi.fn(() => true),
    webShare: vi.fn(async () => undefined),
    webCanShareText: vi.fn(() => true),
    webShareText: vi.fn(async () => undefined),
    webConfirmsShare: vi.fn(() => true),
    toDataUrl: vi.fn(async () => DATA_URL),
    toBase64: vi.fn(async () => BASE64),
    download: vi.fn(),
    ...over,
  }
}

function abortError(): Error {
  const err = new Error('Share canceled')
  err.name = 'AbortError'
  return err
}

describe('sendImage: nativo', () => {
  it('con la imagen y activityType informado devuelve shared con el canal', async () => {
    const deps = makeDeps({
      nativeShare: vi.fn(async () => ({ activityType: 'com.instagram.android' })),
    })
    const out = await sendImage(makeBlob(), TEXT, deps)
    expect(out).toEqual({ kind: 'shared', target: 'com.instagram.android', withImage: true })
    expect(deps.nativeShareText).not.toHaveBeenCalled()
    expect(deps.download).not.toHaveBeenCalled()
  })

  it('con la imagen y sin activityType devuelve target null', async () => {
    const deps = makeDeps()
    const out = await sendImage(makeBlob(), TEXT, deps)
    expect(out).toEqual({ kind: 'shared', target: null, withImage: true })
  })

  it('un activityType vacío es target null', async () => {
    const deps = makeDeps({ nativeShare: vi.fn(async () => ({ activityType: '' })) })
    const out = await sendImage(makeBlob(), TEXT, deps)
    expect(out).toEqual({ kind: 'shared', target: null, withImage: true })
  })

  it('la llamada con imagen recibe el texto completo y la imagen, y nada más', async () => {
    const deps = makeDeps()
    await sendImage(makeBlob(), TEXT, deps)
    expect(deps.nativeShare).toHaveBeenCalledTimes(1)
    expect(deps.nativeShare).toHaveBeenCalledWith({ text: TEXT, dataUrl: DATA_URL })
  })

  it('"Share canceled" corta la cadena: ni texto ni descarga', async () => {
    const deps = makeDeps({
      nativeShare: vi.fn(async () => {
        throw new Error('Share canceled')
      }),
    })
    const out = await sendImage(makeBlob(), TEXT, deps)
    expect(out).toEqual({ kind: 'canceled' })
    expect(deps.nativeShareText).not.toHaveBeenCalled()
    expect(deps.download).not.toHaveBeenCalled()
  })

  it('"Unsupported url" (Android sin el plugin de archivos) comparte solo el texto y no descarga', async () => {
    const deps = makeDeps({
      nativeShare: vi.fn(async () => {
        throw new Error('Unsupported url')
      }),
      nativeShareText: vi.fn(async () => ({ activityType: 'com.whatsapp' })),
    })
    const out = await sendImage(makeBlob(), TEXT, deps)
    expect(out).toEqual({ kind: 'shared', target: 'com.whatsapp', withImage: false })
    expect(deps.download).not.toHaveBeenCalled()
  })

  it('el reintento de solo texto recibe el texto completo y ninguna imagen', async () => {
    const deps = makeDeps({
      nativeShare: vi.fn(async () => {
        throw new Error('Unsupported url')
      }),
    })
    await sendImage(makeBlob(), TEXT, deps)
    expect(deps.nativeShareText).toHaveBeenCalledTimes(1)
    const arg = vi.mocked(deps.nativeShareText).mock.calls[0]?.[0]
    expect(arg).toEqual({ text: TEXT })
    expect(JSON.stringify(arg)).not.toContain('data:')
  })

  it('se rechaza la imagen y en el reintento de texto el alumno cancela: canceled sin descarga', async () => {
    const deps = makeDeps({
      nativeShare: vi.fn(async () => {
        throw new Error('Unsupported url')
      }),
      nativeShareText: vi.fn(async () => {
        throw new Error('Share canceled')
      }),
    })
    const out = await sendImage(makeBlob(), TEXT, deps)
    expect(out).toEqual({ kind: 'canceled' })
    expect(deps.download).not.toHaveBeenCalled()
  })

  it('se rechaza la imagen y también el texto: descarga el JPEG y devuelve downloaded', async () => {
    const blob = makeBlob()
    const deps = makeDeps({
      nativeShare: vi.fn(async () => {
        throw new Error('Unsupported url')
      }),
      nativeShareText: vi.fn(async () => {
        throw new Error('Share API not available')
      }),
    })
    const out = await sendImage(blob, TEXT, deps)
    expect(out).toEqual({ kind: 'downloaded' })
    expect(deps.download).toHaveBeenCalledTimes(1)
    expect(deps.download).toHaveBeenCalledWith(blob, 'el-templo.jpg')
    expect(SHARE_FILE_NAME).toBe('el-templo.jpg')
  })

  it('si la imagen no se puede leer (data URL vacío) cae al texto, sin llamar al menú con imagen', async () => {
    const deps = makeDeps({ toDataUrl: vi.fn(async () => '') })
    const out = await sendImage(makeBlob(), TEXT, deps)
    expect(out).toEqual({ kind: 'shared', target: null, withImage: false })
    expect(deps.nativeShare).not.toHaveBeenCalled()
  })

  it('si la lectura de la imagen lanza, cae al texto', async () => {
    const deps = makeDeps({
      toDataUrl: vi.fn(async () => {
        throw new Error('FileReader error')
      }),
    })
    const out = await sendImage(makeBlob(), TEXT, deps)
    expect(out).toEqual({ kind: 'shared', target: null, withImage: false })
  })

  it('nunca recibe una URL de una tienda ni esquemas de apps de destino', async () => {
    const deps = makeDeps()
    await sendImage(makeBlob(), TEXT, deps)
    const serialized = JSON.stringify(vi.mocked(deps.nativeShare).mock.calls)
    expect(serialized).not.toMatch(/play\.google|apps\.apple|instagram:\/\/|whatsapp:\/\//)
  })
})

describe('sendImage: nativo con el plugin de archivos (plan 223-16)', () => {
  function withFile(over: Partial<SendDeps> = {}): SendDeps {
    return makeDeps({ canShareFile: vi.fn(() => true), ...over })
  }

  it('comparte el archivo: llama a nativeShareFile con el texto y la imagen en base64, sin data URL', async () => {
    const deps = withFile({
      nativeShareFile: vi.fn(async () => ({ activityType: 'com.instagram.android' })),
    })
    const out = await sendImage(makeBlob(), TEXT, deps)
    expect(out).toEqual({ kind: 'shared', target: 'com.instagram.android', withImage: true })
    expect(deps.nativeShareFile).toHaveBeenCalledTimes(1)
    expect(deps.nativeShareFile).toHaveBeenCalledWith({ text: TEXT, base64: BASE64 })
    expect(deps.nativeShare).not.toHaveBeenCalled()
    expect(deps.toDataUrl).not.toHaveBeenCalled()
    expect(deps.nativeShareText).not.toHaveBeenCalled()
    expect(deps.download).not.toHaveBeenCalled()
  })

  it('sin activityType el target es null y withImage es true', async () => {
    const out = await sendImage(makeBlob(), TEXT, withFile())
    expect(out).toEqual({ kind: 'shared', target: null, withImage: true })
  })

  it('el base64 va sin el prefijo data:', async () => {
    const deps = withFile()
    await sendImage(makeBlob(), TEXT, deps)
    const arg = vi.mocked(deps.nativeShareFile).mock.calls[0]?.[0]
    expect(arg?.base64).not.toContain('data:')
  })

  it('el alumno cancela el menú con el archivo: canceled, sin data URL, sin solo texto, sin descarga', async () => {
    const deps = withFile({
      nativeShareFile: vi.fn(async () => {
        throw new Error('Share canceled')
      }),
    })
    const out = await sendImage(makeBlob(), TEXT, deps)
    expect(out).toEqual({ kind: 'canceled' })
    expect(deps.nativeShare).not.toHaveBeenCalled()
    expect(deps.nativeShareText).not.toHaveBeenCalled()
    expect(deps.download).not.toHaveBeenCalled()
  })

  it('falla la escritura del archivo: cae al camino por data URL del plan 10', async () => {
    const deps = withFile({
      nativeShareFile: vi.fn(async () => {
        throw new Error('Unable to write file')
      }),
      nativeShare: vi.fn(async () => ({ activityType: 'com.whatsapp' })),
    })
    const out = await sendImage(makeBlob(), TEXT, deps)
    expect(out).toEqual({ kind: 'shared', target: 'com.whatsapp', withImage: true })
    expect(deps.nativeShare).toHaveBeenCalledWith({ text: TEXT, dataUrl: DATA_URL })
    expect(deps.download).not.toHaveBeenCalled()
  })

  it('falla el menú con el archivo y también la data URL: comparte solo el texto', async () => {
    const deps = withFile({
      nativeShareFile: vi.fn(async () => {
        throw new Error('FileProvider error')
      }),
      nativeShare: vi.fn(async () => {
        throw new Error('Unsupported url')
      }),
      nativeShareText: vi.fn(async () => ({ activityType: 'com.whatsapp' })),
    })
    const out = await sendImage(makeBlob(), TEXT, deps)
    expect(out).toEqual({ kind: 'shared', target: 'com.whatsapp', withImage: false })
    expect(deps.download).not.toHaveBeenCalled()
  })

  it('fallan el archivo, la data URL y el texto: descarga', async () => {
    const blob = makeBlob()
    const deps = withFile({
      nativeShareFile: vi.fn(async () => {
        throw new Error('boom')
      }),
      nativeShare: vi.fn(async () => {
        throw new Error('Unsupported url')
      }),
      nativeShareText: vi.fn(async () => {
        throw new Error('Share API not available')
      }),
    })
    const out = await sendImage(blob, TEXT, deps)
    expect(out).toEqual({ kind: 'downloaded' })
    expect(deps.download).toHaveBeenCalledWith(blob, SHARE_FILE_NAME)
  })

  it('si la imagen no se puede leer en base64 (vacío) cae a la data URL sin llamar al archivo', async () => {
    const deps = withFile({ toBase64: vi.fn(async () => '') })
    const out = await sendImage(makeBlob(), TEXT, deps)
    expect(out).toEqual({ kind: 'shared', target: null, withImage: true })
    expect(deps.nativeShareFile).not.toHaveBeenCalled()
    expect(deps.nativeShare).toHaveBeenCalledTimes(1)
  })

  it('si la lectura en base64 lanza, cae a la data URL', async () => {
    const deps = withFile({
      toBase64: vi.fn(async () => {
        throw new Error('FileReader error')
      }),
    })
    const out = await sendImage(makeBlob(), TEXT, deps)
    expect(out).toEqual({ kind: 'shared', target: null, withImage: true })
    expect(deps.nativeShareFile).not.toHaveBeenCalled()
  })

  it('si canShareFile lanza, no lanza: sigue por el camino anterior', async () => {
    const deps = makeDeps({
      canShareFile: vi.fn(() => {
        throw new Error('sin plugin')
      }),
    })
    const out = await sendImage(makeBlob(), TEXT, deps)
    expect(out).toEqual({ kind: 'shared', target: null, withImage: true })
    expect(deps.nativeShare).toHaveBeenCalledTimes(1)
  })

  it('un rechazo que no es un Error (string) en el archivo tampoco lanza: cae a la data URL', async () => {
    const deps = withFile({ nativeShareFile: vi.fn(() => Promise.reject('algo raro')) })
    const out = await sendImage(makeBlob(), TEXT, deps)
    expect(out).toEqual({ kind: 'shared', target: null, withImage: true })
  })

  it('nunca recibe una URL de una tienda ni esquemas de apps de destino', async () => {
    const deps = withFile()
    await sendImage(makeBlob(), TEXT, deps)
    const serialized = JSON.stringify(vi.mocked(deps.nativeShareFile).mock.calls)
    expect(serialized).not.toMatch(/play\.google|apps\.apple|instagram:\/\/|whatsapp:\/\//)
  })

  it('la ruta del archivo en la caché es fija, dentro de share/ y sin salir de la caché', () => {
    expect(SHARE_CACHE_PATH).toBe('share/el-templo.jpg')
    expect(SHARE_CACHE_PATH).not.toMatch(/^\/|\.\./)
  })
})

describe('sendImage: nativo sin el plugin de archivos (app vieja)', () => {
  it('no escribe ningún archivo y usa la data URL como en el plan 10', async () => {
    const deps = makeDeps()
    const out = await sendImage(makeBlob(), TEXT, deps)
    expect(out).toEqual({ kind: 'shared', target: null, withImage: true })
    expect(deps.canShareFile).toHaveBeenCalled()
    expect(deps.toBase64).not.toHaveBeenCalled()
    expect(deps.nativeShareFile).not.toHaveBeenCalled()
    expect(deps.nativeShare).toHaveBeenCalledWith({ text: TEXT, dataUrl: DATA_URL })
  })
})

describe('sendImage: navegador', () => {
  it('con canShare de archivos llama a webShare con un File JPEG "el-templo.jpg" y el texto', async () => {
    const deps = makeDeps({ isNative: vi.fn(() => false) })
    const out = await sendImage(makeBlob(), TEXT, deps)
    expect(out).toEqual({ kind: 'shared', target: null, withImage: true })
    expect(deps.webShare).toHaveBeenCalledTimes(1)
    const arg = vi.mocked(deps.webShare).mock.calls[0]?.[0]
    expect(arg?.text).toBe(TEXT)
    expect(arg?.files).toHaveLength(1)
    expect(arg?.files[0]?.name).toBe('el-templo.jpg')
    expect(arg?.files[0]?.type).toBe('image/jpeg')
    expect(deps.nativeShare).not.toHaveBeenCalled()
    expect(deps.canShareFile).not.toHaveBeenCalled()
    expect(deps.nativeShareFile).not.toHaveBeenCalled()
  })

  it('con canShare y el alumno cancela (AbortError): canceled sin texto ni descarga', async () => {
    const deps = makeDeps({
      isNative: vi.fn(() => false),
      webShare: vi.fn(async () => {
        throw abortError()
      }),
    })
    const out = await sendImage(makeBlob(), TEXT, deps)
    expect(out).toEqual({ kind: 'canceled' })
    expect(deps.webShareText).not.toHaveBeenCalled()
    expect(deps.download).not.toHaveBeenCalled()
  })

  it('un AbortError con otro mensaje también es cancelación', async () => {
    const err = new Error('The request was dismissed')
    err.name = 'AbortError'
    const deps = makeDeps({
      isNative: vi.fn(() => false),
      webShare: vi.fn(async () => {
        throw err
      }),
    })
    expect(await sendImage(makeBlob(), TEXT, deps)).toEqual({ kind: 'canceled' })
  })

  it('sin Web Share de archivos pero con Web Share de texto: comparte el texto', async () => {
    const deps = makeDeps({ isNative: vi.fn(() => false), webCanShareFile: vi.fn(() => false) })
    const out = await sendImage(makeBlob(), TEXT, deps)
    expect(out).toEqual({ kind: 'shared', target: null, withImage: false })
    expect(deps.webShare).not.toHaveBeenCalled()
    expect(deps.webShareText).toHaveBeenCalledWith(TEXT)
    expect(deps.download).not.toHaveBeenCalled()
  })

  it('si webShare con archivos falla (NotAllowedError) cae al texto', async () => {
    const deps = makeDeps({
      isNative: vi.fn(() => false),
      webShare: vi.fn(async () => {
        throw new Error('NotAllowedError: permission denied')
      }),
    })
    const out = await sendImage(makeBlob(), TEXT, deps)
    expect(out).toEqual({ kind: 'shared', target: null, withImage: false })
  })

  it('cancelar el texto en el navegador: canceled sin descarga', async () => {
    const deps = makeDeps({
      isNative: vi.fn(() => false),
      webCanShareFile: vi.fn(() => false),
      webShareText: vi.fn(async () => {
        throw abortError()
      }),
    })
    const out = await sendImage(makeBlob(), TEXT, deps)
    expect(out).toEqual({ kind: 'canceled' })
    expect(deps.download).not.toHaveBeenCalled()
  })

  it('sin ningún Web Share: descarga directa', async () => {
    const blob = makeBlob()
    const deps = makeDeps({
      isNative: vi.fn(() => false),
      webCanShareFile: vi.fn(() => false),
      webCanShareText: vi.fn(() => false),
    })
    const out = await sendImage(blob, TEXT, deps)
    expect(out).toEqual({ kind: 'downloaded' })
    expect(deps.download).toHaveBeenCalledWith(blob, 'el-templo.jpg')
    expect(deps.webShare).not.toHaveBeenCalled()
    expect(deps.webShareText).not.toHaveBeenCalled()
  })
})

describe('sendImage: nunca lanza', () => {
  it('si la descarga también lanza devuelve failed', async () => {
    const deps = makeDeps({
      nativeShare: vi.fn(async () => {
        throw new Error('Unsupported url')
      }),
      nativeShareText: vi.fn(async () => {
        throw new Error('boom')
      }),
      download: vi.fn(() => {
        throw new Error('no se puede descargar')
      }),
    })
    await expect(sendImage(makeBlob(), TEXT, deps)).resolves.toEqual({ kind: 'failed' })
  })

  it('si isNative lanza, no lanza: descarga', async () => {
    const deps = makeDeps({
      isNative: vi.fn(() => {
        throw new Error('sin Capacitor')
      }),
    })
    await expect(sendImage(makeBlob(), TEXT, deps)).resolves.toEqual({ kind: 'downloaded' })
  })

  it('un rechazo que no es un Error (string) tampoco lanza', async () => {
    const deps = makeDeps({
      nativeShare: vi.fn(() => Promise.reject('algo raro')),
    })
    const out = await sendImage(makeBlob(), TEXT, deps)
    expect(out).toEqual({ kind: 'shared', target: null, withImage: false })
  })
})

describe('sendTextOnly (respaldo de la pantalla Compartir)', () => {
  it('nativo: abre el menú con el texto y el link, sin imagen', async () => {
    const deps = makeDeps({
      nativeShareText: vi.fn(async () => ({ activityType: 'com.whatsapp' })),
    })
    const out = await sendTextOnly(TEXT, deps)
    expect(out).toEqual({ kind: 'shared', target: 'com.whatsapp', withImage: false })
    expect(deps.nativeShareText).toHaveBeenCalledWith({ text: TEXT })
    expect(deps.nativeShare).not.toHaveBeenCalled()
    expect(deps.toDataUrl).not.toHaveBeenCalled()
    expect(deps.download).not.toHaveBeenCalled()
  })

  it('web con Web Share: comparte solo el texto', async () => {
    const deps = makeDeps({ isNative: vi.fn(() => false) })
    const out = await sendTextOnly(TEXT, deps)
    expect(out).toEqual({ kind: 'shared', target: null, withImage: false })
    expect(deps.webShareText).toHaveBeenCalledWith(TEXT)
    expect(deps.webShare).not.toHaveBeenCalled()
  })

  it('cerrar el menú es "canceled": no es un error y no se descarga nada', async () => {
    const deps = makeDeps({
      nativeShareText: vi.fn(async () => {
        throw abortError()
      }),
    })
    expect(await sendTextOnly(TEXT, deps)).toEqual({ kind: 'canceled' })
    expect(deps.download).not.toHaveBeenCalled()
  })

  it('web sin Web Share: devuelve failed (quien llama copia el link), sin descargar', async () => {
    const deps = makeDeps({ isNative: vi.fn(() => false), webCanShareText: vi.fn(() => false) })
    expect(await sendTextOnly(TEXT, deps)).toEqual({ kind: 'failed' })
    expect(deps.download).not.toHaveBeenCalled()
  })

  it('un error del menú de texto es failed y no lanza', async () => {
    const deps = makeDeps({
      nativeShareText: vi.fn(async () => {
        throw new Error('boom')
      }),
    })
    await expect(sendTextOnly(TEXT, deps)).resolves.toEqual({ kind: 'failed' })
  })
})

// Franco, 2026-12-14: en el navegador de Windows abría el menú, salía sin compartir y sumaba Aura
// igual. Ahí el navegador da por «compartido» apenas se abre el panel: no se puede saber si compartió.
describe('sendImage: navegador que no confirma si se compartió (Windows)', () => {
  const blob = new Blob(['x'], { type: 'image/jpeg' })

  it('con imagen: el menú se abrió pero el resultado queda sin confirmar', async () => {
    const deps = makeDeps({
      isNative: vi.fn(() => false),
      webConfirmsShare: vi.fn(() => false),
    })
    expect(await sendImage(blob, TEXT, deps)).toEqual({ kind: 'unconfirmed' })
    expect(deps.webShare).toHaveBeenCalledTimes(1)
    expect(deps.download).not.toHaveBeenCalled()
  })

  it('solo texto: también queda sin confirmar', async () => {
    const deps = makeDeps({
      isNative: vi.fn(() => false),
      webCanShareFile: vi.fn(() => false),
      webConfirmsShare: vi.fn(() => false),
    })
    expect(await sendImage(blob, TEXT, deps)).toEqual({ kind: 'unconfirmed' })
    expect(deps.webShareText).toHaveBeenCalledTimes(1)
  })

  it('cerrar el panel con error de cancelación sigue siendo cancelado', async () => {
    const deps = makeDeps({
      isNative: vi.fn(() => false),
      webConfirmsShare: vi.fn(() => false),
      webShare: vi.fn(async () => {
        throw new DOMException('Share canceled', 'AbortError')
      }),
    })
    expect(await sendImage(blob, TEXT, deps)).toEqual({ kind: 'canceled' })
  })

  it('en la app del teléfono no se consulta: el menú nativo sí avisa la cancelación', async () => {
    const deps = makeDeps({
      isNative: vi.fn(() => true),
      webConfirmsShare: vi.fn(() => false),
    })
    const out = await sendImage(blob, TEXT, deps)
    expect(out.kind).toBe('shared')
    expect(deps.webConfirmsShare).not.toHaveBeenCalled()
  })

  it('un navegador que sí confirma (teléfono, Mac) sigue contando como compartido', async () => {
    const deps = makeDeps({ isNative: vi.fn(() => false) })
    expect(await sendImage(blob, TEXT, deps)).toEqual({
      kind: 'shared',
      target: null,
      withImage: true,
    })
  })
})

describe('isWindowsUserAgent', () => {
  it('reconoce Chrome y Edge en Windows', () => {
    expect(
      isWindowsUserAgent(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      ),
    ).toBe(true)
  })

  it('no confunde teléfonos ni Mac', () => {
    expect(
      isWindowsUserAgent(
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
      ),
    ).toBe(false)
    expect(
      isWindowsUserAgent(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
      ),
    ).toBe(false)
    expect(
      isWindowsUserAgent(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
      ),
    ).toBe(false)
    expect(isWindowsUserAgent('')).toBe(false)
  })
})
