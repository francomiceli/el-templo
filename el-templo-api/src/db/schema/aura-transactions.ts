// Module: aura
import {
  mysqlTable,
  int,
  varchar,
  timestamp,
  mysqlEnum,
  uniqueIndex,
  index,
} from "drizzle-orm/mysql-core";
import { relations } from "drizzle-orm";
import { users } from "./users";
import { tenantIdColumn } from "./tenant-column";

export const sourceTypeEnum = mysqlEnum("source_type", [
  "training_completion",
  "attendance",
  "streak_bonus",
  "referral",
  "subscription_discount",
  "manual_adjustment",
  "challenge",
  "social",
  "goal_plan_completion",
  "onboarding_completion",
  "program_week_completion",
  "program_completion",
  "tenure_milestone",
  // Fase 197 D-12: primer bloque libre del día que llega a 10 minutos
  "extra_block",
  // Fase 213 D-08: estiramiento post-clase completo (todos marcados y 3 minutos)
  "stretch",
  // Fase 214 D-30: primera foto de perfil subida por el alumno y aprobada
  "profile_photo",
  // Fase 219 D-16: tocar Asisto en un encuentro (se retira con un movimiento en contra al darse de baja, D-17)
  "encuentro",
  // Fase 222.1 D-10: terminar "El comienzo" (+20 una sola vez)
  "comienzo",
]);

export const auraTransactions = mysqlTable(
  "aura_transactions",
  {
    id: int("id").primaryKey().autoincrement(),
    // Fase 167 (COL-01): tenancy. Valor server-side, nunca de payload. Ver src/db/schema/tenant-column.ts
    tenantId: tenantIdColumn(),
    userId: int("user_id")
      .references(() => users.id)
      .notNull(),
    sourceType: sourceTypeEnum.notNull(),
    amount: int("amount").notNull(),
    referenceType: varchar("reference_type", { length: 50 }),
    referenceId: int("reference_id"),
    description: varchar("description", { length: 255 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("unique_user_source_ref").on(
      table.userId,
      table.sourceType,
      table.referenceType,
      table.referenceId,
    ),
    // Fase 221, migración 0368: suma semanal del Olimpo (tenant + rango de fechas).
    // Sin esto MySQL recorría el libro entero: ningún otro índice empieza por la fecha.
    index("idx_aura_transactions_tenant_created").on(
      table.tenantId,
      table.createdAt,
    ),
  ],
);

export const auraTransactionsRelations = relations(
  auraTransactions,
  ({ one }) => ({
    user: one(users, {
      fields: [auraTransactions.userId],
      references: [users.id],
    }),
  }),
);
