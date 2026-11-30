/**
 * Fase 219.1 (VIS-06, DP-5): versión de la app para el historial de elecciones de la comunidad.
 * En nativo sale de `App.getInfo()`, en la web es 'web'. Nunca lanza y se cachea. Máximo 32
 * caracteres (el tope que acepta el servidor).
 */
import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { createLogger } from 'src/utils/logger'

const log = createLogger('app-version')

const MAX_LENGTH = 32

let cached: string | null = null

export async function getAppVersion(): Promise<string> {
  if (cached !== null) return cached
  if (!Capacitor.isNativePlatform()) {
    cached = 'web'
    return cached
  }
  try {
    const info = await App.getInfo()
    cached = info.version.slice(0, MAX_LENGTH)
  } catch (err: unknown) {
    log.warn('No se pudo leer la versión de la app', {
      message: err instanceof Error ? err.message : String(err),
    })
    cached = 'desconocida'
  }
  return cached
}
