// Module: share — piezas de base compartidas por el resumen del año (fase 225, plan 13)
//
// Archivo hoja: sin imports del share. Lo usan `year-summary.ts`, `year-percent.ts` y
// `year-exercises.ts` para no declarar cada uno su copia (DRY).

import type { MySql2Database } from "drizzle-orm/mysql2";
import type * as schema from "../../db/schema";

export type DbInstance = MySql2Database<typeof schema>;

/** Los `SUM`/`COUNT` de MySQL vuelven como string: se normalizan a número. */
export function toNumber(raw: unknown): number {
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}
