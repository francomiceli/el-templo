// Module: olimpo (fase 226, puestos del Olimpo guardados al cerrar cada período)
//
// Tabla gym-owned que nace strict (módulo `olimpo`): una fila por alumno y período cerrado.
import {
  mysqlTable,
  int,
  varchar,
  date,
  tinyint,
  timestamp,
  index,
  uniqueIndex,
} from "drizzle-orm/mysql-core";
import { users } from "./users";
import { branches } from "./branches";
import { tenantIdColumn } from "./tenant-column";

/**
 * `olimpo_podiums` — los puestos del Olimpo al cerrar cada semana y cada mes (D-07, D-08).
 *
 * - Una fila por `(tenant_id, period_kind, period_start, user_id)`
 *   (`uq_olimpo_podiums_tenant_period_user`): el alumno que quedó entre los 3
 *   primeros de su sede en ese período. Guardar dos veces el mismo cierre no
 *   duplica.
 * - La llena el paso de cierre del tick existente (plan 03 de la fase 226),
 *   reutilizando el cálculo de la pantalla del Olimpo. La migración no trae
 *   datos: todos arrancan en «x0».
 * - `period_kind` es varchar y no enum: `'week'` o `'month'`. `period_start` es
 *   la fecha LOCAL de la zona del gimnasio (el lunes o el día 1), en modo texto.
 * - `branch_id` es la sede del alumno al cierre.
 * - `podium_place` (1 a 3) NO se llama `rank`: palabra reservada de MySQL 8.
 * - `user_id` lleva ON DELETE CASCADE: la fila se va con la cuenta.
 */
export const olimpoPodiums = mysqlTable(
  "olimpo_podiums",
  {
    id: int("id").primaryKey().autoincrement(),
    // Valor server-side, nunca de payload. Ver src/db/schema/tenant-column.ts
    tenantId: tenantIdColumn(),
    userId: int("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    periodKind: varchar("period_kind", { length: 5 }).notNull(),
    periodStart: date("period_start", { mode: "string" }).notNull(),
    branchId: int("branch_id")
      .references(() => branches.id)
      .notNull(),
    podiumPlace: tinyint("podium_place", { unsigned: true }).notNull(),
    aura: int("aura").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_olimpo_podiums_tenant_period_user").on(
      table.tenantId,
      table.periodKind,
      table.periodStart,
      table.userId,
    ),
    // Los podios de un alumno, del más reciente al más viejo.
    index("idx_olimpo_podiums_tenant_user").on(
      table.tenantId,
      table.userId,
      table.periodStart,
    ),
  ],
);

export type OlimpoPodiumRow = typeof olimpoPodiums.$inferSelect;
export type NewOlimpoPodiumRow = typeof olimpoPodiums.$inferInsert;
