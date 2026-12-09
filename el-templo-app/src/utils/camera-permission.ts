import type { Camera } from '@capacitor/camera'

/** Lo que hace falta del logger: solo `warn`. */
interface WarnLogger {
  warn: (message: string, context?: Record<string, unknown>) => void
}

/**
 * Permiso de cámara (solo nativo). `false` si quedó denegado. La usan la foto de perfil y la foto
 * de la pieza para compartir. Si la consulta falla devuelve `true`: que `getPhoto` lo intente y
 * maneje el error.
 */
export async function ensureCameraPermission(
  camera: typeof Camera,
  log: WarnLogger,
): Promise<boolean> {
  try {
    const state = await camera.checkPermissions()
    if (state.camera === 'granted') return true
    if (state.camera === 'prompt' || state.camera === 'prompt-with-rationale') {
      const requested = await camera.requestPermissions({ permissions: ['camera'] })
      return requested.camera === 'granted'
    }
    return false
  } catch (err: unknown) {
    // Best-effort: que getPhoto lo intente y maneje el error.
    log.warn('camera permission check failed', {
      error: err instanceof Error ? err.name : 'unknown',
    })
    return true
  }
}
