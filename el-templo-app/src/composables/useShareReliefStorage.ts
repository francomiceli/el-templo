/**
 * useShareReliefStorage
 *
 * Fase 225.1 (D-03): guarda qué fondo con relieve eligió el alumno para sus piezas sin foto, para
 * que la pantalla Compartir abra con el último que usó. Mismo patrón dual-path que
 * useTipsSeenStorage: Capacitor Preferences en nativo, localStorage en web.
 *
 * La clave es por teléfono y no por alumno: es una preferencia de aspecto, no un dato de la
 * persona (no lleva ningún id).
 *
 * Mejor esfuerzo: si no se puede leer o guardar (o lo guardado no es un fondo conocido), se
 * registra y la pantalla sigue con «Las anillas». Ni `load` ni `save` rechazan.
 */

import { Capacitor } from '@capacitor/core'
import { Preferences } from '@capacitor/preferences'
import { createLogger } from 'src/utils/logger'
import {
  DEFAULT_PIECE_RELIEF,
  PIECE_RELIEF_IDS,
  type PieceRelief,
} from 'src/modules/share/piece-card-layout'

export const SHARE_RELIEF_KEY = 'eltemplo.shareRelief'
const log = createLogger('useShareReliefStorage')

function isPieceRelief(value: unknown): value is PieceRelief {
  return PIECE_RELIEF_IDS.some((id) => id === value)
}

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

export function useShareReliefStorage() {
  const isNative = Capacitor.isNativePlatform()

  async function load(): Promise<PieceRelief> {
    try {
      const stored = isNative
        ? (await Preferences.get({ key: SHARE_RELIEF_KEY })).value
        : localStorage.getItem(SHARE_RELIEF_KEY)
      return isPieceRelief(stored) ? stored : DEFAULT_PIECE_RELIEF
    } catch (err: unknown) {
      log.warn('load failed', { err: messageOf(err) })
      return DEFAULT_PIECE_RELIEF
    }
  }

  async function save(relief: PieceRelief): Promise<void> {
    try {
      if (isNative) {
        await Preferences.set({ key: SHARE_RELIEF_KEY, value: relief })
        return
      }
      localStorage.setItem(SHARE_RELIEF_KEY, relief)
    } catch (err: unknown) {
      log.warn('save failed', { err: messageOf(err) })
    }
  }

  return { load, save }
}
