/**
 * Fase 228. Tipos del camino nuevo; el plan 228-15 suma los de la API.
 *
 * `CaminoPainPoint` son las mismas 6 claves de `PainPoint` del cuestionario viejo porque se guardan en la
 * misma columna `pain_point` (T-14).
 */

/** Número de capítulo del camino: 1 a 7 (I a VII). */
export type CaminoStepNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7

/** Objetivo que elige el alumno en el primer login (P-05). Mismo orden que `CAMINO_GOALS` de la API. */
export type CaminoGoal = 'calistenia' | 'fuerza' | 'resistencia' | 'bajar_peso'

/** Lo que no le funcionó hasta ahora. Mismas claves que `PainPoint` del cuestionario de onboarding. */
export type CaminoPainPoint =
  | 'tiempo'
  | 'constancia'
  | 'no_se_por_donde'
  | 'ambiente'
  | 'resultados'
  | 'nada'
