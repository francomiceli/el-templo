// Module: aura
import {
  mysqlTable,
  int,
  varchar,
  boolean,
  timestamp,
  mysqlEnum,
} from "drizzle-orm/mysql-core";
import { tenantIdColumn } from "./tenant-column";

export const auraConfigSourceTypeEnum = mysqlEnum("aura_config_source_type", [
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

export const auraConfig = mysqlTable("aura_config", {
  id: int("id").primaryKey().autoincrement(),
  // Fase 167 (COL-01): tenancy. Valor server-side, nunca de payload. Ver src/db/schema/tenant-column.ts
  tenantId: tenantIdColumn(),
  sourceType: auraConfigSourceTypeEnum.notNull().unique(),
  defaultAmount: int("default_amount").notNull(),
  description: varchar("description", { length: 255 }),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});
