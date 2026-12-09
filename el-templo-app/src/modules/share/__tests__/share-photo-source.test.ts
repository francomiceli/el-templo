import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 223, plan 11 (T-223-45, T-223-46, T-223-47): la elección de foto se lee como texto para fijar
// lo que no se ve en una prueba de comportamiento: la foto no toca la red, ningún store ni ningún
// almacenamiento, no usa el selector "Prompt" del plugin y no se guarda en la galería.

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
}

function stripComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')
}

const PHOTO = stripComments(read('../useSharePhoto.ts'))
const PERMISSION = stripComments(read('../../../utils/camera-permission.ts'))
const PROFILE = stripComments(read('../../../composables/useProfilePhoto.ts'))

describe('useSharePhoto.ts', () => {
  it('no toca la red: ni el cliente de la app, ni axios, ni fetch', () => {
    expect(PHOTO).not.toMatch(/\bapi\./)
    expect(PHOTO).not.toMatch(/boot\/axios/)
    expect(PHOTO).not.toMatch(/axios/)
    expect(PHOTO).not.toMatch(/\bfetch\(/)
    expect(PHOTO).not.toMatch(/XMLHttpRequest|sendBeacon|WebSocket/)
  })

  it('no guarda la foto en ningún lado: ni store ni almacenamiento', () => {
    expect(PHOTO).not.toMatch(/defineStore|pinia|use\w+Store/)
    expect(PHOTO).not.toMatch(/localStorage|sessionStorage|indexedDB/)
    expect(PHOTO).not.toMatch(/Preferences|Filesystem/)
  })

  it('no usa el selector Prompt del plugin y no guarda en la galería', () => {
    expect(PHOTO).not.toContain('CameraSource.Prompt')
    expect(PHOTO).toContain('saveToGallery: false')
  })

  it('expone cleanup y no usa onUnmounted', () => {
    expect(PHOTO).toContain('cleanup')
    expect(PHOTO).not.toContain('onUnmounted')
  })

  it('no usa la foto de perfil ni sube nada', () => {
    expect(PHOTO).not.toMatch(/useProfilePhoto|useUserStore|profile-photo/)
    expect(PHOTO).not.toMatch(/uploadUrl|upload-url/)
  })

  it('no manda la foto a un log ni usa console', () => {
    expect(PHOTO).not.toMatch(/console\./)
    // Ningún log recibe la foto ni el base64 del plugin.
    expect(PHOTO).not.toMatch(/log\.\w+\([^)]*(photo\.value|base64String)/s)
  })

  it('pide una foto reducida al plugin (ancho y alto topados)', () => {
    expect(PHOTO).toMatch(/width: SHARE_PHOTO_MAX_SIDE/)
    expect(PHOTO).toMatch(/height: SHARE_PHOTO_MAX_SIDE/)
  })
})

describe('camera-permission.ts y la foto de perfil', () => {
  it('el permiso de cámara vive en un solo lugar', () => {
    expect(PERMISSION).toContain('export async function ensureCameraPermission')
    expect(PROFILE).toContain("from 'src/utils/camera-permission'")
    expect(PROFILE).not.toContain('async function ensureCameraPermission')
  })
})
