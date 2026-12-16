/**
 * Fase 228 (228-21, T-20, R-07): el evento `reached_home` confirma que el alumno del camino nuevo llegó a
 * Mi Templo. La consulta diaria del plan 228-22 lista a quien entró al camino nuevo y no tiene este evento.
 *
 * - `shouldSendReachedHome` es PURA: solo `nuevo`, solo con el perfil fresco (nunca con el de la vez
 *   anterior) y solo si en esta apertura todavía no se mandó. Los alumnos de hoy (`viejo`) y el modo
 *   `desconocido` nunca lo mandan.
 * - El candado es una variable de módulo: una vez por APERTURA de la app (por arranque del proceso), sin
 *   `localStorage`. Volver a la pestaña, re-dibujar Mi Templo o cambiar de pantalla y volver no lo repite.
 *   `resetReachedHome()` va en el cierre de sesión, junto a `resetCaminoEvents()`: otro alumno en el mismo
 *   teléfono sí debe mandar el suyo.
 */
import type { CaminoEntryMode } from 'src/modules/camino/entry'

let sent = false

export function shouldSendReachedHome(i: {
  mode: CaminoEntryMode
  profileFresh: boolean
  alreadySent: boolean
}): boolean {
  return i.mode === 'nuevo' && i.profileFresh && !i.alreadySent
}

export function isReachedHomeSent(): boolean {
  return sent
}

export function markReachedHomeSent(): void {
  sent = true
}

export function resetReachedHome(): void {
  sent = false
}
