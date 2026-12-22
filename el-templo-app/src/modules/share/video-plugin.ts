import { Capacitor, registerPlugin } from '@capacitor/core'
import type { TemploVideoPlugin } from './video-types'

/** Único archivo de la app que nombra el plugin nativo de video (fase 229). */
export const TemploVideo = registerPlugin<TemploVideoPlugin>('TemploVideo')

/** En web o sin el plugin instalado da false sin llamar a nada nativo. */
export function videoSupported(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('TemploVideo')
  } catch {
    return false
  }
}
