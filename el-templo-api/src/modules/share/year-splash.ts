// Module: share — aviso a pantalla completa del resumen del año (fase 225, plan 04)
//
// Registra el proveedor del tipo `year` en `splash-providers.ts`: al abrir la app, si el
// alumno llegó al piso de sesiones y todavía no se le mostró la entrada del resumen
// (`year/20260`), la cola de pop-ups le ofrece el aviso. Una sola vez: marcarla como
// presentada es trabajo de la app (evento `presented`).
//
// Por qué corta barato: `resolveSplashPieces` corre TODOS los proveedores en cada apertura
// de la app de todos los alumnos. Este hace como mucho dos consultas indexadas
// (`wasYearEntryPresented`, `countYearSessions`) y nunca arma el resumen completo:
// eso lo hace la pantalla del resumen cuando el alumno la abre.
//
// Por qué vive en un archivo propio: `piece-kinds.ts` importa `year-piece.ts` y
// `splash-providers.ts` importa `service.ts`, que importa `piece-kinds.ts`. Registrar el
// proveedor desde `year-piece.ts` armaría el ciclo
// `year-piece → splash-providers → service → piece-kinds → year-piece` y, según quién se
// cargue primero, el Map de proveedores todavía no existiría. Este archivo importa SOLO
// `splash-providers`, `year-summary` y las reglas: nada de esa cadena lo importa a él
// (lo carga `communications/prompt-service.ts`, el consumidor de los proveedores).
//
// Quien no llega al piso no recibe aviso a pantalla completa (supuesto 2 del orquestador):
// la bienvenida de los que tienen menos sesiones se ve desde Mi Templo. El aviso no tiene
// fecha de fin.

import { registerSplashProvider } from "./splash-providers";
import { countYearSessions, wasYearEntryPresented } from "./year-summary";
import {
  YEAR_ENTRY_REF,
  YEAR_SUMMARY_RULES,
  YEAR_SUMMARY_YEAR,
} from "./year-summary-rules";

registerSplashProvider("year", async (db, ctx, userId) => {
  if (await wasYearEntryPresented(db, ctx, userId)) return null;
  if (
    (await countYearSessions(db, ctx, userId)) <
    YEAR_SUMMARY_RULES.floorSessions
  ) {
    return null;
  }
  // La app no compone imagen para `year` (plan 10): `content` es el mínimo válido del tipo.
  return {
    kind: "year",
    ref: YEAR_ENTRY_REF,
    title: `Mi ${YEAR_SUMMARY_YEAR} en El Templo`,
    subtitle: "",
    content: {
      kicker: `TU ${YEAR_SUMMARY_YEAR} EN EL TEMPLO`,
      hero: { value: "", unit: "" },
      exercises: [],
      messageLead: "",
    },
  };
});
