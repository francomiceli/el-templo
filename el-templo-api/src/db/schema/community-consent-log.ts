// Módulo: community-consent-log — historial de consentimiento de la comunidad
// (fase 219.1, migración 0367, D-04 / VIS-06).
//
// Una fila por cada respuesta al pop-up (`popup`), por cada cambio de los
// interruptores en Perfil (`perfil`) y por cada alumno que ya había elegido algo
// antes de la fase (`migracion`, la escribe la propia migración). Guarda la
// respuesta, las tres preferencias resultantes (NULL = sin elegir), la versión y
// la huella sha256 del texto que vio, la versión de la app, la sede y el país del
// momento (sin FK a `branches`: es una foto, DP-38).
//
// SOLO INSERT desde el código: nunca UPDATE ni DELETE. El historial no se pisa
// (D-04). Al borrar la cuenta desde la app la fila de `users` se anonimiza y no
// se borra, así que el historial queda como prueba de la elección sin datos
// personales (DP-40). La cascada de la FK solo actúa si una fila de `users` se
// borra de verdad (por ejemplo, la limpieza de los tests).
//
// Nace tenancy-native (tenant_id desde el arranque) y STRICT en
// `src/db/tenant-tables.ts` (TENANT_STRICT_MODULES.scheduling).
import {
  mysqlTable,
  int,
  varchar,
  char,
  timestamp,
  boolean,
  mysqlEnum,
  index,
} from "drizzle-orm/mysql-core";
import { users } from "./users";
import { tenantIdColumn } from "./tenant-column";

export const communityConsentLog = mysqlTable(
  "community_consent_log",
  {
    id: int("id").primaryKey().autoincrement(),
    // Valor server-side, nunca de payload. Ver src/db/schema/tenant-column.ts
    tenantId: tenantIdColumn(),
    userId: int("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    source: mysqlEnum("source", ["popup", "perfil", "migracion"]).notNull(),
    // Solo las filas `popup` traen la respuesta.
    answer: mysqlEnum("answer", ["acepto", "no_acepto"]),
    // Las tres preferencias guardadas DESPUÉS del evento. NULL = sin elegir.
    general: boolean("general"),
    attendees: boolean("attendees"),
    olimpo: boolean("olimpo"),
    textVersion: varchar("text_version", { length: 32 }),
    textHash: char("text_hash", { length: 64 }),
    appVersion: varchar("app_version", { length: 32 }),
    branchId: int("branch_id"),
    country: varchar("country", { length: 2 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("idx_community_consent_log_tenant_user_created").on(
      table.tenantId,
      table.userId,
      table.createdAt,
    ),
  ],
);

export type CommunityConsentLogRow = typeof communityConsentLog.$inferSelect;
