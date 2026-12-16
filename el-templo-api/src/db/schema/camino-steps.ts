/**
 * Avance de Tu camino nuevo por paso (fase 228, mig 0392, T-08).
 *
 * Una fila por (tenant, alumno, paso). La fila nace la primera vez que el paso
 * se ofrece, se saltea o se completa; sin fila = nada hecho. Es independiente
 * del contador viejo de El comienzo (`member_profiles.comienzo_read_count`).
 */
import {
  mysqlTable,
  int,
  timestamp,
  tinyint,
  uniqueIndex,
} from "drizzle-orm/mysql-core";
import { users } from "./users";
import { tenantIdColumn } from "./tenant-column";

export const caminoSteps = mysqlTable(
  "camino_steps",
  {
    id: int("id").primaryKey().autoincrement(),
    tenantId: tenantIdColumn(),
    userId: int("user_id")
      .references(() => users.id)
      .notNull(),
    // Paso del camino, de 1 a 7.
    step: tinyint("step").notNull(),
    // Saltó solo al abrir la app (solo pasos 2 a 7).
    offeredAt: timestamp("offered_at"),
    skippedAt: timestamp("skipped_at"),
    completedAt: timestamp("completed_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_camino_steps_tenant_user_step").on(
      table.tenantId,
      table.userId,
      table.step,
    ),
  ],
);
