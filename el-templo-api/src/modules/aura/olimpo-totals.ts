// Module: aura — suma semanal del Olimpo (fase 221, D-01 a D-05, DP-3, DP-5, DP-6)
/**
 * Cuánto sumó cada alumno en una semana, leído del libro de Aura
 * (`aura_transactions`). Una sola consulta agrupada por alumno:
 * `SUM(amount)`, `MAX(created_at)` y `MAX(id)`.
 *
 * - D-01 a D-04: qué cuenta lo decide `table.filter()` (la lista cerrada de
 *   `olimpo-tables.ts`). Los movimientos en contra restan en la semana en que
 *   ocurren (D-03b), sin tocar las semanas ya cerradas.
 * - D-05: la semana es un rango `[from, to)` calculado en JS con la zona de la
 *   sede (`olimpoWeekWindow`). Las dos fechas viajan como `Date`: sin reloj de MySQL ni
 *   conversión de zona en SQL.
 * - DP-3: la consulta filtra por `tenant_id` y por `created_at`: la sirve el
 *   índice `idx_aura_transactions_tenant_created` de la migración 0368 (sin él
 *   recorría el historial entero). El test la verifica con `EXPLAIN`.
 * - DP-5: se lee el libro y no `aura_gifts`: el libro ya trae, con el mismo
 *   tipo de movimiento, las altas y las anulaciones de todo lo que cuenta.
 * - DP-6: `lastAt` y `lastId` son el momento y el id del ÚLTIMO movimiento
 *   CONTADO de la semana (los que pasan el filtro de la tabla). Sirven para
 *   desempatar: a igual Aura, quien llegó antes va primero (`rankOlimpo`).
 *
 * Esto NO filtra por alumnos ni por país y NO descarta los totales en 0 o
 * negativos: devuelve a TODOS los que tuvieron movimientos contados esa semana
 * (visibles o no, de cualquier país). Quien arma la lista lo cruza con
 * `olimpoMemberRows({ userIds })` (esa intersección es la compuerta de
 * privacidad) y `rankOlimpo` descarta lo que no es positivo.
 */
import { and, gte, lt, sql } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import * as schema from "../../db/schema";
import { tenantWhere, type TenantContext } from "../shared/tenant";
import type { OlimpoTableDef } from "./olimpo-tables";

type DbInstance = MySql2Database<typeof schema>;

export interface OlimpoTotal {
  /** Suma de la semana (puede ser 0 o negativa: la descarta `rankOlimpo`). */
  aura: number;
  /** Milisegundos del último movimiento contado. */
  lastAt: number;
  /** Id del último movimiento contado. */
  lastId: number;
}

/** `SUM` y `MAX` de MySQL pueden volver como texto: se normalizan a número. */
function toNumber(raw: unknown): number {
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}

/**
 * El constructor de la consulta, SIN ejecutarla, exportado para poder pedirle
 * `EXPLAIN` en el test (`.toSQL()`). `window.from` se incluye y `window.to` no.
 */
export function weeklyAuraTotalsQuery(
  db: DbInstance,
  ctx: TenantContext,
  table: OlimpoTableDef,
  window: { from: Date; to: Date },
) {
  return db
    .select({
      userId: schema.auraTransactions.userId,
      aura: sql<number>`COALESCE(SUM(${schema.auraTransactions.amount}), 0)`,
      lastAt: sql`MAX(${schema.auraTransactions.createdAt})`.mapWith(
        schema.auraTransactions.createdAt,
      ),
      lastId: sql<number>`MAX(${schema.auraTransactions.id})`,
    })
    .from(schema.auraTransactions)
    .where(
      and(
        tenantWhere(schema.auraTransactions, ctx),
        gte(schema.auraTransactions.createdAt, window.from),
        lt(schema.auraTransactions.createdAt, window.to),
        table.filter(),
      ),
    )
    .groupBy(schema.auraTransactions.userId);
}

/** Suma semanal por alumno: `userId` -> `{ aura, lastAt, lastId }`. */
export async function weeklyAuraTotals(
  db: DbInstance,
  ctx: TenantContext,
  table: OlimpoTableDef,
  window: { from: Date; to: Date },
): Promise<Map<number, OlimpoTotal>> {
  const rows = await weeklyAuraTotalsQuery(db, ctx, table, window);
  const totals = new Map<number, OlimpoTotal>();
  for (const row of rows) {
    totals.set(row.userId, {
      aura: toNumber(row.aura),
      lastAt: row.lastAt.getTime(),
      lastId: toNumber(row.lastId),
    });
  }
  return totals;
}
