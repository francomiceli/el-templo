// Module: share — tipo de pieza `achievement` (fase 226, plan 07)
//
// Cada hazaña que se comparte es una pieza propia: su `ref` es el entero
// `familia × 1.000.000 + dato` de `achievement-rules.ts` (escalón de antigüedad, de sesiones, de
// especiales, o el período de un podio). Compartir suma +2 de Aura una sola vez por `ref` (D-18).
//
// Seguridad (T-223-10, D-16): el `ref` lo manda el cliente. `validateRef` recalcula del lado del
// servidor con `loadAchievementFacts` y acepta SOLO el escalón ACTUAL de cada familia o un podio
// guardado del propio alumno. Sin esto, con 200 sesiones se podrían cobrar los +2 de los
// escalones de 25, 50, 100 y 150 (cinco cobros por una sola hazaña). Es la misma regla que usa la
// ruta para ofrecer «Compartir» (`isShareableAchievementRef`): lo que no se muestra como
// compartible tampoco se cobra.
//
// NO importa `service.ts` ni `splash-providers.ts` ni nada del Olimpo en vivo, de notificaciones
// o de comunicaciones (ver el gate `test/unit/share-achievement-imports.test.ts`). Sus únicos
// imports de valor son `./piece-kinds` (el registro), `./achievement-summary` y
// `./achievement-rules`. `piece-kinds.ts` llama a `registerAchievementPiece()` al pie, igual que
// con `registerYearPiece()`: registrar en el cuerpo de este módulo chocaría con el ciclo de
// inicialización (este archivo importa `piece-kinds.ts`).

import {
  isShareableAchievementRef,
  parseAchievementRef,
} from "./achievement-rules";
import { loadAchievementFacts } from "./achievement-summary";
import { registerPieceKind } from "./piece-kinds";

export function registerAchievementPiece(): () => void {
  return registerPieceKind({
    kind: "achievement",
    ledgerDescription: "Compartiste una hazaña",
    // Sin `awardsAura`: todo `ref` válido suma el monto del tipo.
    validateRef: async (db, ctx, userId, ref) => {
      // Un `ref` mal formado se descarta antes de tocar la base.
      if (parseAchievementRef(ref) === null) return false;
      const facts = await loadAchievementFacts(db, ctx, userId);
      return (
        facts !== null &&
        isShareableAchievementRef(ref, facts.medals, facts.podiums)
      );
    },
  });
}
