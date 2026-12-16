// Module: share — tipos de pieza `week` y `month` (fase 227, plan 05)
//
// Compartir «Mi semana» o «Mi mes» suma +2 de Aura una sola vez por `(alumno, tipo, ref)` (223,
// D-22 a D-24). El `ref` es el lunes de la semana (YYYYMMDD) o el mes (YYYYMM).
//
// Seguridad (T-223-10, T-227-16): el `ref` lo manda el cliente y se recalcula acá. `validateRef`
// acepta SOLO la semana que se ofrece (desde su viernes, `offeredWeekRef`) o el último mes cerrado
// de la sede del alumno (D-01, D-02: las semanas y meses viejos no se acumulan ni se cobran) y solo
// si tuvo el mínimo de sesiones (D-04: 2 en la semana, 4 en el mes). Un `ref` mal formado se descarta sin tocar la base; uno
// que no es el que se ofrece se descarta sin contar sesiones. No espera la clase del día: eso es
// solo del aviso (`period-class-wait.ts`).
//
// NO importa `service.ts` ni `splash-providers.ts`. `piece-kinds.ts` llama a
// `registerPeriodPieces()` al pie: registrar acá, en el cuerpo del módulo, chocaría con el ciclo
// de importación (este archivo importa `piece-kinds.ts`).

import type { TenantContext } from "../shared/tenant";
import { registerPieceKind } from "./piece-kinds";
import {
  isOfferedRef,
  meetsPeriodMinimum,
  periodWindowOf,
  type PeriodKind,
} from "./period-rules";
import { countPeriodSessions } from "./period-summary";
import type { DbInstance } from "./year-db";
import { branchToday } from "./year-summary";

/**
 * true solo si `ref` es EXACTAMENTE el período que se ofrece del tipo pedido en la sede del
 * alumno y tuvo el mínimo de sesiones.
 */
export async function isShareablePeriodRef(
  db: DbInstance,
  ctx: TenantContext,
  userId: number,
  kind: PeriodKind,
  ref: number,
): Promise<boolean> {
  if (!Number.isInteger(ref)) return false;
  const window = periodWindowOf(kind, ref);
  if (window === null) return false;
  const today = await branchToday(db, ctx, userId);
  if (!isOfferedRef(kind, ref, today)) return false;
  return meetsPeriodMinimum(
    kind,
    await countPeriodSessions(db, ctx, userId, window),
  );
}

/** Registra `week` y `month`. Devuelve la función que quita las dos. */
export function registerPeriodPieces(): () => void {
  const unregisterWeek = registerPieceKind({
    kind: "week",
    ledgerDescription: "Compartiste tu semana",
    // Sin `awardsAura`: todo `ref` válido suma el monto del tipo.
    validateRef: (db, ctx, userId, ref) =>
      isShareablePeriodRef(db, ctx, userId, "week", ref),
  });
  const unregisterMonth = registerPieceKind({
    kind: "month",
    ledgerDescription: "Compartiste tu mes",
    validateRef: (db, ctx, userId, ref) =>
      isShareablePeriodRef(db, ctx, userId, "month", ref),
  });
  return () => {
    unregisterWeek();
    unregisterMonth();
  };
}
