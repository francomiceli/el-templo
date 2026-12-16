// Module: camino — tipos del servicio de Tu camino nuevo (fase 228, plan 05)
//
// `CaminoViewer` sale SIEMPRE del token: la persona que mira es la dueña del avance, nunca llega
// un id por el cuerpo ni por la URL. `CaminoState` es lo que ve la app y no lleva ids.

import type {
  CaminoCardKind,
  CaminoGoal,
  CaminoMode,
  CaminoStepView,
} from "./rules";

/** Quien mira: el alumno autenticado. Sale del token, nunca del pedido. */
export interface CaminoViewer {
  userId: number;
  role: string;
}

/** El estado de la tarjeta de Tu camino. */
export interface CaminoState {
  /** `card === "pingpong"`. */
  eligible: boolean;
  mode: CaminoMode;
  on: boolean;
  card: CaminoCardKind;
  /** Siempre 7; todo "bloqueado" si no es elegible. */
  steps: CaminoStepView[];
  /** 0 a 7. */
  completedCount: number;
  completed: boolean;
  goal: CaminoGoal | null;
  /** Montos NOMINALES del camino nuevo (`caminoStep` por ping pong, `caminoCompleto` por los siete) si el gimnasio tiene `templo-gamification`; si no, null. Lo acreditado de verdad es `auraAwarded`. */
  aura: { firstStep: number | null; complete: number | null };
  /** Lo que acreditó ESTE pedido (0 en un GET). */
  auraAwarded: number;
}

/** Lo que el login y `/me` necesitan saber del camino. */
export interface CaminoAuthInfo {
  mode: CaminoMode;
  splashPending: boolean;
  on: boolean;
}

/** Valor ante cualquier error: la API vieja seguía igual (R-01). */
export const CAMINO_AUTH_FALLBACK: CaminoAuthInfo = Object.freeze({
  mode: "viejo",
  splashPending: false,
  on: false,
});

/** `reference_type` del +5 del primer paso (los dos caminos comparten el `onboarding_completion`). */
export const CAMINO_FIRST_STEP_AURA_REFERENCE = "primer_paso";

/**
 * `reference_type` del +1 de los ping pongs II a VII (fase 228, plan 30). Va con `source_type = 'comienzo'` y
 * `reference_id` = el número de paso: el UNIQUE del ledger (usuario, fuente, referencia, id) deja UNA sola fila
 * por alumno y por paso, también con dos pedidos a la vez. No es un valor nuevo de ningún ENUM.
 */
export const CAMINO_STEP_AURA_REFERENCE = "camino_paso";

/** `description` del ledger del +1 de un ping pong y del +5 de los siete. El historial las lee en `movement-labels.ts`. */
export const CAMINO_STEP_AURA_DESCRIPTION = "Completaste un paso de Tu camino";
export const CAMINO_COMPLETE_AURA_DESCRIPTION = "Completaste Tu camino";
