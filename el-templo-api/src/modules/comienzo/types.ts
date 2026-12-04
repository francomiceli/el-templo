// Module: comienzo — tipos del servicio de El comienzo (fase 222.1, plan 03)
//
// `ComienzoViewer` sale SIEMPRE del token (DP-13): la persona que mira es la dueña del avance, nunca
// llega un id por el cuerpo ni por la URL. `ComienzoState` es lo que ve la app y no lleva ids.

/** Quien mira: el alumno autenticado. Sale del token, nunca del pedido. */
export interface ComienzoViewer {
  userId: number;
  role: string;
}

/** El estado de la tarjeta (los 7 campos que dibuja la app). */
export interface ComienzoState {
  eligible: boolean;
  /** 0 a 7. */
  readCount: number;
  /** 1 a 7; null si terminó o no es elegible. */
  current: number | null;
  currentReady: boolean;
  completed: boolean;
  /** Vio el cierre (`comienzo_closed_at` no nulo). */
  closed: boolean;
  /** `AURA_AMOUNTS.comienzo` si el gimnasio tiene `templo-gamification`; si no, null. */
  auraAmount: number | null;
}

/** Quien no tiene El comienzo: sin avance, sin Aura prometida. */
export const COMIENZO_NOT_ELIGIBLE: ComienzoState = Object.freeze({
  eligible: false,
  readCount: 0,
  current: null,
  currentReady: false,
  completed: false,
  closed: false,
  auraAmount: null,
});

/** `reference_type` del ledger de Aura; `reference_id` = id del alumno (una sola vez en la vida). */
export const COMIENZO_AURA_REFERENCE = "comienzo";
