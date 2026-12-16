// Module: aura
/**
 * Tabla única de montos de Aura que acredita el servidor (fase 214, D-18 y D-19).
 *
 * D-18: la escala nueva fija que una clase vale 5 y ninguna fuente "por día"
 * paga más que una clase. D-19: valores por fuente.
 *
 * Por qué constantes de código y no `aura_config`: los tests vacían
 * `aura_config` (`cleanAllTestData`), y con config los tests seguirían
 * afirmando valores viejos. Una sola fuente en código evita que tests y
 * producción se desincronicen. `aura_config` se mantiene coherente por
 * migración (plan 04 de la fase 214).
 */

import type { PieceKind } from "../share/types";

export const AURA_AMOUNTS = {
  attendance: 5,
  // 2026-11-25 (pedido de Franco): una actividad especial (pase, masterclass,
  // Verticales...) vale el doble que una clase de la semana. Es el default de
  // las especiales sin Aura propia (activities.aura_amount NULL, mig 0358).
  attendanceSpecial: 10,
  // Solo referencia histórica (0344): desde D-64 la reversa de una asistencia
  // devuelve lo que el ledger dice que acreditó (attendanceAuraCredited).
  attendanceReversal: 5,
  onboarding: 5,
  training: 3,
  goalPlan: 3,
  extraBlock: 2,
  stretch: 1,
  profilePhoto: 5,
  // Fase 222.1 D-10: terminar El comienzo, una sola vez
  comienzo: 20,
  // Fase 228, plan 30 (Franco, 16-12): el camino NUEVO paga +1 por cada ping pong (los siete, una
  // sola vez cada uno) y +5 al completar los siete. Total 12. NO tocan `onboarding` ni `comienzo`:
  // el cuestionario viejo (+5) y El comienzo viejo (+20) siguen igual para la app de las tiendas.
  caminoStep: 1,
  caminoCompleto: 5,
  // Fase 215 D-10: regalo de un alumno. El del profe es editable (tenant_settings, plan 07).
  // Fase 220.1 D-01 (era 1, fase 215 D-10): lo que recibe el compañero.
  giftMember: 2,
  // Fase 220.1 D-02: lo que suma quien regala. Solo el regalo de un alumno; el profe no suma por regalar.
  giftGiver: 1,
  // Decisión del planificador (discreción de CONTEXT): 15 -> 8 (7,5 redondeado
  // hacia arriba) y 100 -> 50 mantienen su peso en clases. Los programas con un
  // bonus personalizado distinto de 15/100 no se tocan.
  programWeekDefault: 8,
  programCompletionDefault: 50,
} as const;

/**
 * Aura por compartir, por tipo de pieza (fase 223, D-22 y D-23). Es un export
 * APARTE de `AURA_AMOUNTS`: ese objeto lo espejan la app y el admin y lo vigila
 * `aura-amounts-sync.test.ts`.
 *
 * D-23: +2 la semana y +2 el mes, fijados por Franco. Fase 225, D-15: +2 por
 * cada tarjeta del resumen del año, la primera vez (la entrada, ref 20260, no
 * suma: lo decide `awardsAura` del tipo). Fase 226, D-18: +2 por hazaña, una sola
 * vez por escalón o por podio; la invitación sigue sin sumar, D-19. null = compartir
 * esa pieza no suma Aura.
 */
export const SHARE_PIECE_AURA: Record<PieceKind, number | null> = {
  invite: null,
  week: 2,
  month: 2,
  year: 2,
  achievement: 2,
};

/** Antigüedad: 3 meses, 6 meses y cada año desde el primero. */
export const AURA_TENURE = {
  3: 15,
  6: 25,
  yearly: 50,
} as const;

/** Rachas de días seguidos: clave = hito en días. */
export const AURA_STREAK = {
  7: 5,
  14: 10,
  30: 15,
  60: 25,
  100: 50,
} as const;

/** Aura del hito de antigüedad: 3 -> 15, 6 -> 25, 12/24/... -> 50. */
export function tenureAuraFor(months: number): number {
  if (months === 3) return AURA_TENURE[3];
  if (months === 6) return AURA_TENURE[6];
  return AURA_TENURE.yearly;
}

/**
 * Tope de la Aura por asistencia que se puede configurar en una actividad
 * (migración 0358). 50 = lo mismo que terminar un programa o un año de
 * antigüedad: ninguna clase suelta debería valer más que eso.
 */
export const ACTIVITY_AURA_MAX = 50;

/**
 * Aura que vale el presente en una clase de la actividad (migración 0358): la
 * configurada en `activities.aura_amount` o, si es NULL, la de su categoría
 * (especial 10, regular 5). Un presente sin horario (check-in forzado por
 * admin) vale la de una clase regular.
 */
export function attendanceAuraFor(
  activityAuraAmount: number | null | undefined,
  isSpecial: boolean,
): number {
  if (activityAuraAmount !== null && activityAuraAmount !== undefined) {
    return activityAuraAmount;
  }
  return isSpecial ? AURA_AMOUNTS.attendanceSpecial : AURA_AMOUNTS.attendance;
}
