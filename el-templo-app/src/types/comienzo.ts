/**
 * Fase 222.1: tipos de El comienzo en la app. Espejo de `ComienzoState` de la API
 * (`el-templo-api/src/modules/comienzo/types.ts`): mismos nombres y mismos tipos.
 */

/** Número de sección de El comienzo (I a VII). */
export type ComienzoSectionNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7

/** Estado del alumno que devuelve `GET /members/comienzo/state` (y los dos POST). */
export interface ComienzoState {
  eligible: boolean
  /** Secciones leídas, de 0 a 7. */
  readCount: number
  /** Sección pendiente (1 a 7); null si terminó o si no es elegible. */
  current: number | null
  /** La sección pendiente ya se puede leer. */
  currentReady: boolean
  /** Leyó las siete. */
  completed: boolean
  /** Vio el cierre de la tarjeta. */
  closed: boolean
  /** Aura que se suma al terminar; null si el gimnasio no tiene el módulo de Aura. */
  auraAmount: number | null
}
