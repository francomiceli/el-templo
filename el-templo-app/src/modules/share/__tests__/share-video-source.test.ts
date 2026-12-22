import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const DIR = join(__dirname, '..')
const read = (f: string) => readFileSync(join(DIR, f), 'utf8')

describe('useShareVideo.ts: fuente', () => {
  const src = read('useShareVideo.ts')
  it('sin red, almacenamiento, stores ni console', () => {
    expect(src).not.toMatch(/axios|src\/boot\/axios/)
    expect(src).not.toMatch(/\bfetch\(|XMLHttpRequest/)
    expect(src).not.toMatch(/onUnmounted|console\.|localStorage|sessionStorage/)
    expect(src).not.toMatch(/defineStore|useUserStore|src\/stores/)
    expect(src).not.toMatch(/base64/i)
  })
})

describe('modules/share: dónde vive el sistema de archivos', () => {
  it('@capacitor/filesystem solo en video-cache.ts y send-image.ts', () => {
    const files = readdirSync(DIR).filter((f) => f.endsWith('.ts'))
    const using = files.filter((f) => read(f).includes('@capacitor/filesystem')).sort()
    expect(using).toEqual(['send-image.ts', 'video-cache.ts'])
  })

  it('useSharePhoto.ts no nombra el video', () => {
    expect(read('useSharePhoto.ts')).not.toMatch(/video/i)
  })

  it('send-video.ts no escribe archivos ni usa la red', () => {
    const src = read('send-video.ts')
    expect(src).not.toMatch(/Filesystem|axios|\bfetch\(|base64/i)
  })
})
