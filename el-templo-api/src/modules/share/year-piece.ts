// Module: share — tipo de pieza `year` (fase 225, plan 03)
//
// Cada tarjeta del resumen del año es una pieza propia: `ref = 2026 * 10 + n`. La n = 0 es la
// entrada (presentación o bienvenida) y no suma Aura; 1 a 6 son las tarjetas (D-15: +2 la
// primera vez que se comparte cada una).
//
// Seguridad (T-225-08): el `ref` lo manda el cliente. `validateRef` recalcula con
// `loadYearSummary` si el alumno tiene esa tarjeta, así no se cobra Aura por una tarjeta que
// no le corresponde. Las reglas (elegibilidad de cada tarjeta) viven en `buildYearSummary`:
// acá no se reimplementa ninguna.
//
// NO importa `service.ts` ni `splash-providers.ts` (el aviso va en `year-splash.ts`, plan 04).
// `piece-kinds.ts` llama a `registerYearPiece()` al pie: registrar acá, en el cuerpo del
// módulo, chocaría con el ciclo de importación (este archivo importa `piece-kinds.ts`).

import { branchToday, loadYearSummary } from "./year-summary";
import { registerPieceKind } from "./piece-kinds";
import {
  YEAR_CARD_COUNT,
  YEAR_ENTRY_REF,
  YEAR_SUMMARY_YEAR,
} from "./year-summary-rules";

/** `ref` bien formado: el año del resumen y n entre 0 y 6. */
function isWellFormedYearRef(ref: number): boolean {
  if (!Number.isInteger(ref) || ref < 0) return false;
  if (Math.floor(ref / 10) !== YEAR_SUMMARY_YEAR) return false;
  const n = ref % 10;
  return n >= 0 && n <= YEAR_CARD_COUNT;
}

export function registerYearPiece(): () => void {
  return registerPieceKind({
    kind: "year",
    ledgerDescription: "Compartiste tu resumen del año",
    // La entrada (ref 20260) no suma Aura; cada tarjeta sí.
    awardsAura: (ref) => ref % 10 !== 0,
    validateRef: async (db, ctx, userId, ref) => {
      if (!isWellFormedYearRef(ref)) return false;
      // La entrada existe para todo alumno elegible (lo garantiza el servicio).
      if (ref === YEAR_ENTRY_REF) return true;
      const today = await branchToday(db, ctx, userId);
      // `only`: cada evento de compartir solo paga la lectura cara de la tarjeta que valida
      // (porcentaje para la 3, ejercicios para la 4); las demás tarjetas no dependen de ellas.
      const facts = await loadYearSummary(db, ctx, userId, today, {
        only: ref % 10,
      });
      return facts.cards.some((card) => card.ref === ref);
    },
  });
}
