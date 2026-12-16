/**
 * El método nuevo en Oráculo (fase 228, plan 27): decisiones PURAS, sin Vue, sin stores y sin red.
 *
 * La portada nueva de El método (los siete capítulos de Tu camino, leídos sin apuro) y la ruta
 * `metodo-capitulo` se apoyan en estas funciones. Leer ahí nunca escribe nada en el avance del alumno: eso lo
 * garantiza `caminoModeWrites('metodo') === false` (player.ts).
 */
import type { CaminoAuthInfo, CaminoStepNumber } from 'src/types/camino'

/** Prefijo de la Guía donde queda marcada la pestaña Oráculo: a donde se vuelve al terminar o ante una falla. */
export const METODO_BACK_PATH_PREFIX = '/training/guia/inicio'

/**
 * T-24: encendido (`camino.on === true`) = todos los alumnos con la app nueva ven El método nuevo, sean del
 * camino nuevo o del viejo. Apagado, sin el campo (API vieja) o sin perfil = El método de hoy, sin cambios.
 */
export function isMetodoNuevo(
  profile: { camino?: CaminoAuthInfo } | null | undefined,
): boolean {
  return profile?.camino?.on === true
}

/**
 * Capítulo de la URL (`:step`). Solo un dígito de 1 a 7; cualquier otra cosa (texto, 0, 8, lista, vacío) es
 * `null` y la página vuelve a la portada de El método (T-228-27-01).
 */
export function metodoChapterStep(raw: unknown): CaminoStepNumber | null {
  if (typeof raw !== 'string' || !/^[1-7]$/.test(raw)) return null
  return Number(raw) as CaminoStepNumber
}

/**
 * Cómo salir de un capítulo: si el alumno vino desde la portada de El método (la pantalla anterior del historial
 * es la portada) se vuelve con `back` para no apilar la portada dos veces; con un deep link o sin historial,
 * `replace` a la portada.
 */
export function metodoExitMode(previousPath: unknown): 'back' | 'replace' {
  return typeof previousPath === 'string' && previousPath.startsWith(METODO_BACK_PATH_PREFIX)
    ? 'back'
    : 'replace'
}
