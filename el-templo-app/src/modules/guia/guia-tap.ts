/**
 * Fase 222.1-11: reglas puras del avance por toque de la guía (`GuiaPage.vue`). Sin Vue, sin red.
 *
 * - Fin de capítulo: en modo capítulo (`?seccion=`), la última lámina que no es una cta. No tiene botón propio:
 *   muestra "Volver" en lugar de "Tocá para seguir".
 * - Se puede pasar tocando salvo en el fin de capítulo y en una cta que es la ÚLTIMA de lo que se está viendo.
 *   Una cta del medio de la guía completa ("Ir a Entrenar", "Ir al Ágora") se pasa tocando y sus botones siguen
 *   funcionando.
 */
import type { EmpezaAcaSlide } from './empeza-aca-content'

export interface GuiaTapInput {
  /** Se está viendo un solo capítulo (`?seccion=`). */
  sectionMode: boolean
  /** La lámina actual es la última de lo que se está viendo. */
  isLast: boolean
  /** Tipo de la lámina actual. */
  type: EmpezaAcaSlide['type']
}

/** Última lámina de un capítulo suelto que no tiene botón propio (la que cierra con "Volver"). */
export function isSectionEnd(i: GuiaTapInput): boolean {
  return i.sectionMode && i.isLast && i.type !== 'cta'
}

/** Si tocar la pantalla (o "Siguiente") pasa a la lámina que sigue, y por lo tanto se muestra "Tocá para seguir". */
export function canTapAdvance(i: GuiaTapInput): boolean {
  if (isSectionEnd(i)) return false
  return !(i.type === 'cta' && i.isLast)
}
