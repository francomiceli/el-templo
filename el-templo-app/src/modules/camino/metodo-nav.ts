/**
 * Navegación de El método fuera del reproductor (fase 228, plan 28): volver a la portada desde las listas y abrir
 * los links del cierre de un capítulo. Vive acá (y no en la página del reproductor) porque la página del
 * reproductor solo sale con `replace` a Mi Templo y no nombra `router.push` (`camino-player-source.test.ts`).
 *
 * `leaveMetodoLista`: volver a la portada. Si el alumno vino de ella se vuelve
 * un paso (así no se apila dos veces); con un deep link o sin historial, `replace`. Si el router rechaza, el último
 * recurso es una navegación completa: nunca queda en una pantalla sin salida.
 */
import type { Router } from 'vue-router'
import { createLogger } from 'src/utils/logger'
import { METODO_BACK_PATH_PREFIX, metodoExitMode } from './metodo'

type Log = Pick<ReturnType<typeof createLogger>, 'warn'>

export function leaveMetodoLista(router: Router, log: Log): void {
  const fallback = (err: unknown): void => {
    log.warn('No se pudo volver a El método', {
      error: err instanceof Error ? err.message : String(err),
    })
    window.location.href = METODO_BACK_PATH_PREFIX
  }
  try {
    if (metodoExitMode(router.options.history.state.back) === 'back') {
      router.back()
      return
    }
    void router.replace({ name: 'guia-inicio' }).catch(fallback)
  } catch (err: unknown) {
    fallback(err)
  }
}

/**
 * Un link del cierre de un capítulo: va a una pantalla de la app por su NOMBRE de ruta (nunca una URL) con `push`,
 * así el alumno puede volver al capítulo. No escribe nada. Devuelve `false` si no se navegó: la ruta no existe
 * (p. ej. Tus músculos sin el interruptor de anatomía) o el router lanzó. Si el router rechaza después, queda un
 * aviso en el log y el alumno sigue en el cierre.
 */
export function openMetodoLink(router: Router, routeName: string, log: Log): boolean {
  try {
    if (!router.hasRoute(routeName)) {
      log.warn('Link de El método a una ruta que no existe', { routeName })
      return false
    }
    void router.push({ name: routeName }).catch((err: unknown) => {
      log.warn('No se pudo abrir el link de El método', {
        routeName,
        error: err instanceof Error ? err.message : String(err),
      })
    })
    return true
  } catch (err: unknown) {
    log.warn('No se pudo abrir el link de El método', {
      routeName,
      error: err instanceof Error ? err.message : String(err),
    })
    return false
  }
}
