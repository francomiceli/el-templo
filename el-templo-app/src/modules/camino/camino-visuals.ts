/**
 * Tu camino (fase 228) — decoración por pantalla que NO está en `camino-content.ts`.
 *
 * Los HTML aprobados (sketches 063 a 069) ajustan a mano, con `style` inline, la separación del título y de
 * algún párrafo, y el ancho del párrafo de la bienvenida. Eso no es texto ni dato del contenido: es dibujo.
 * Imágenes, anillos, figuras, números romanos y moneda NO van acá (ya están en el contenido, B2).
 *
 * Los px son los EXACTOS de los HTML; `__tests__/screen-view.test.ts` los compara contra los siete archivos.
 * Sin ningún texto para el alumno.
 */
import type { CaminoChapter } from './camino-content'

/** Márgenes inline de un `.body`: arriba y abajo, en px (los que el HTML no pone, quedan sin definir). */
export interface CaminoBodyGap {
  top?: number
  bottom?: number
}

export interface CaminoScreenVisual {
  /** `margin-bottom` inline del `.q-title` (4, 6, 8 o 14 px; sin entrada = el 16 px de la hoja de estilos). */
  titleGap?: number
  /** Márgenes inline de los `.body`, por posición de párrafo (las posiciones sin ajuste quedan `{}`). */
  bodyGaps?: CaminoBodyGap[]
  /** `max-width` del `.welcome .body`: 290 px en 064 y 065, 320 px en 066 a 069. */
  welcomeBodyWidth?: 290 | 320
}

type SketchId = CaminoChapter['sketch']

const VISUALS: Record<`${SketchId}#${number}`, CaminoScreenVisual> = {
  '063-splash-primer-login#2': { titleGap: 8 },
  '063-splash-primer-login#3': { titleGap: 8 },

  '064-ping-pong-2-clase#1': { welcomeBodyWidth: 290 },
  '064-ping-pong-2-clase#2': { titleGap: 14 },
  '064-ping-pong-2-clase#3': { titleGap: 8 },

  '065-ping-pong-3-semana#1': { welcomeBodyWidth: 290 },
  '065-ping-pong-3-semana#2': { titleGap: 4, bodyGaps: [{ bottom: 14 }] },
  '065-ping-pong-3-semana#3': { titleGap: 8, bodyGaps: [{}, { top: 10 }] },

  '066-ping-pong-4-ejercicios#1': { welcomeBodyWidth: 320 },
  '066-ping-pong-4-ejercicios#2': { titleGap: 6 },
  '066-ping-pong-4-ejercicios#3': { titleGap: 6, bodyGaps: [{}, { top: 10 }] },
  '066-ping-pong-4-ejercicios#4': { titleGap: 8 },

  '067-ping-pong-5-formatos#1': { welcomeBodyWidth: 320 },
  '067-ping-pong-5-formatos#2': { titleGap: 6 },
  '067-ping-pong-5-formatos#3': { titleGap: 6, bodyGaps: [{ top: 12 }] },
  '067-ping-pong-5-formatos#4': { titleGap: 8 },

  '068-ping-pong-6-musculos#1': { welcomeBodyWidth: 320 },
  '068-ping-pong-6-musculos#2': { titleGap: 8 },
  '068-ping-pong-6-musculos#3': { titleGap: 8 },

  '069-ping-pong-7-aura#1': { welcomeBodyWidth: 320 },
  '069-ping-pong-7-aura#2': { titleGap: 6 },
  '069-ping-pong-7-aura#3': { titleGap: 8 },
  '069-ping-pong-7-aura#4': { titleGap: 8 },
}

const NONE: CaminoScreenVisual = Object.freeze({})

/** Decoración de la pantalla `n` del sketch dado; `{}` si no tiene ajustes. */
export function caminoVisualFor(sketch: SketchId, n: number): CaminoScreenVisual {
  return VISUALS[`${sketch}#${n}`] ?? NONE
}
