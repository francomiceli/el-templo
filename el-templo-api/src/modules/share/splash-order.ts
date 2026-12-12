// Module: share — orden de la tanda de avisos a pantalla completa (fase 227, plan 07, D-05, D-06, A3)
//
// Hoja pura: la cola de pop-ups (`splash-providers.ts`) junta lo que aportan todos los proveedores
// y esta función decide QUÉ avisos entran en la tanda y en qué orden. Sin base, sin imports de
// valor: la prueban los unitarios con piezas de mentira.
//
// Reglas:
// - Un aviso ya presentado no vuelve a entrar (D-07), y una misma clave `kind:ref` entra una sola
//   vez (queda la primera que llegó).
// - El resumen del año va SOLO (A3): si queda un `year` pendiente, la tanda es solo ese año y todo
//   lo demás espera a la apertura siguiente sin perderse (no se marca presentado hasta que se ve).
// - Sin año: primero las hazañas (en el orden en que las armó la 226: podios, sesiones, especiales,
//   antigüedad), después «Mi mes», al final «Mi semana» (D-06). De cada período queda el de `ref`
//   más alto: las semanas y los meses viejos no se acumulan.
// - Sin tope (D-05, UI-SPEC «Sin tope»): entran todos. En la práctica la fecha de estreno de las
//   hazañas y las ventanas vigentes de semana y mes limitan la cantidad.
// - La invitación no es un aviso a pantalla completa: se descarta.

import type { SplashPiece } from "./types";

/** La clave con la que se cuenta una pieza como presentada: `kind:ref`. */
export function splashPieceKey(piece: { kind: string; ref: number }): string {
  return `${piece.kind}:${piece.ref}`;
}

/** El de `ref` más alto de cada tipo de período, o null si no hay. */
function highestRef(
  pieces: readonly SplashPiece[],
  kind: SplashPiece["kind"],
): SplashPiece | null {
  let best: SplashPiece | null = null;
  for (const p of pieces) {
    if (p.kind === kind && (best === null || p.ref > best.ref)) best = p;
  }
  return best;
}

/**
 * La tanda de avisos: descarta presentados y repetidos, deja el año solo si hay y, si no, ordena
 * hazañas → mes → semana. No muta la lista que recibe. `[]` si no queda nada.
 */
export function orderSplashBatch(
  pieces: readonly SplashPiece[],
  presented: ReadonlySet<string>,
): SplashPiece[] {
  const seen = new Set<string>();
  const pending: SplashPiece[] = [];
  for (const p of pieces) {
    const key = splashPieceKey(p);
    if (presented.has(key) || seen.has(key)) continue;
    seen.add(key);
    pending.push(p);
  }

  const year = highestRef(pending, "year");
  if (year !== null) return [year];

  const month = highestRef(pending, "month");
  const week = highestRef(pending, "week");
  return [
    ...pending.filter((p) => p.kind === "achievement"),
    ...(month === null ? [] : [month]),
    ...(week === null ? [] : [week]),
  ];
}
