/**
 * Avisa cuando la app queda detrás de otra mientras el menú de compartir está abierto (solo Android).
 *
 * Por qué hace falta (2026-12-17, datos de prod): en Android el plugin de compartir recién contesta
 * cuando el alumno VUELVE a El Templo. Elegir WhatsApp abre WhatsApp encima, el alumno manda la
 * pieza y muchas veces no vuelve (se queda en el chat, o el teléfono cierra El Templo mientras tanto).
 * La promesa de `Share.share` nunca termina y el compartido no se registra: sin Aura y sin contar.
 * Pasó con Federico Villena (invitación), Laura Feresin y Brian Wertmuller (tarjetas del año): sus
 * amigos abrieron el link, pero el servidor no tiene el compartido.
 *
 * La señal es la misma que usa el plugin para decidir que se compartió: la app se detuvo (`onStop`)
 * con el menú abierto. El menú del sistema se dibuja encima sin detenerla; solo la detiene la app de
 * destino que se abre. Capacitor lo informa como `appStateChange` con `isActive: false`.
 *
 * En iPhone no se usa: el menú contesta sin que el alumno salga de la app, y `appStateChange` también
 * se dispara al bajar el centro de notificaciones.
 */
import { App } from '@capacitor/app'
import type { PluginListenerHandle } from '@capacitor/core'
import { Capacitor } from '@capacitor/core'
import { createLogger } from 'src/utils/logger'

const log = createLogger('share-leave-watch')

export interface LeaveWatch {
  /** Se cumple la primera vez que la app queda detrás de otra. Puede no cumplirse nunca. */
  left: Promise<void>
  /** Deja de escuchar. Se puede llamar más de una vez. */
  stop(): void
}

/** No escucha nada: `left` nunca se cumple (iPhone, web y tests). */
export function noLeaveWatch(): LeaveWatch {
  return { left: new Promise<void>(() => undefined), stop: () => undefined }
}

/**
 * En Android escucha `appStateChange` desde ahora hasta `stop()`. En cualquier otra plataforma no
 * escucha nada. Si no se puede escuchar, sigue como antes: se registra cuando el alumno vuelve.
 */
export function watchAndroidLeave(): LeaveWatch {
  if (Capacitor.getPlatform() !== 'android') return noLeaveWatch()

  let fire: () => void = () => undefined
  const left = new Promise<void>((resolve) => {
    fire = resolve
  })
  let handle: PluginListenerHandle | null = null
  let stopped = false

  App.addListener('appStateChange', ({ isActive }) => {
    if (!isActive) fire()
  })
    .then((h) => {
      // `stop()` llegó antes de que el listener quedara puesto: sacarlo ya.
      if (stopped) void h.remove()
      else handle = h
    })
    .catch((err: unknown) => {
      log.warn('No se pudo escuchar la salida de la app', {
        err: err instanceof Error ? err.message : String(err),
      })
    })

  return {
    left,
    stop: () => {
      if (stopped) return
      stopped = true
      if (handle !== null) void handle.remove()
      handle = null
    },
  }
}
