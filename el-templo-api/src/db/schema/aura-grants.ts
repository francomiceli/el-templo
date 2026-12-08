// Module: aura (2026-12-08, Aura que da el gimnasio)
//
// Tabla gym-owned que nace strict (módulo `aura-gifts`): una fila por alumno y entrega.
import {
  mysqlTable,
  int,
  char,
  varchar,
  timestamp,
  mysqlEnum,
  index,
  uniqueIndex,
} from "drizzle-orm/mysql-core";
import { users } from "./users";
import { tenantIdColumn } from "./tenant-column";

/**
 * `aura_grants` — Aura que el gimnasio da a alumnos elegidos por el dueño o un admin.
 *
 * - Las filas de una misma entrega comparten `batch_key` (UUID): la lista del admin
 *   agrupa por ella y "Anular" puede deshacer toda la entrega o solo algunos alumnos.
 * - El libro de Aura acredita cada fila con `source_type = 'manual_adjustment'`,
 *   `reference_type = 'aura_grant'` y `reference_id = aura_grants.id`; la anulación
 *   escribe `-amount` con `aura_grant_void` (ver `aura/grant-rules.ts`).
 * - `granted_by_user_id` es solo auditoría: el alumno ve que se la dio el gimnasio.
 * - `status` es enum y su columna física se llama `aura_grant_status`.
 */
export const auraGrants = mysqlTable(
  "aura_grants",
  {
    id: int("id").primaryKey().autoincrement(),
    // Valor server-side, nunca de payload. Ver src/db/schema/tenant-column.ts
    tenantId: tenantIdColumn(),
    batchKey: char("batch_key", { length: 36 }).notNull(),
    userId: int("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    grantedByUserId: int("granted_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    amount: int("amount").notNull(),
    reason: varchar("reason", { length: 150 }).notNull(),
    status: mysqlEnum("aura_grant_status", ["vigente", "anulado"])
      .default("vigente")
      .notNull(),
    voidedByUserId: int("voided_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    voidedAt: timestamp("voided_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_aura_grants_tenant_batch_user").on(
      table.tenantId,
      table.batchKey,
      table.userId,
    ),
    index("idx_aura_grants_tenant_created").on(
      table.tenantId,
      table.createdAt,
    ),
    index("idx_aura_grants_tenant_user").on(table.tenantId, table.userId),
  ],
);

export type AuraGrant = typeof auraGrants.$inferSelect;
