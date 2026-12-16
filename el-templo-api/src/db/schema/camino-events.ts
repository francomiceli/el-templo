/**
 * Registro por pantalla de Tu camino nuevo (fase 228, mig 0392, T-15, T-20).
 *
 * Solo inserciones: nadie la actualiza ni la borra. Cada pantalla mostrada,
 * salteada, respondida, completada, con error, o la llegada a Mi Templo deja
 * una fila. Sin texto libre del alumno: `choice` es el texto o la clave de una
 * opción fija.
 */
import {
  mysqlTable,
  mysqlEnum,
  int,
  timestamp,
  tinyint,
  boolean,
  varchar,
  index,
} from "drizzle-orm/mysql-core";
import { users } from "./users";
import { tenantIdColumn } from "./tenant-column";

/** Lista única de los eventos (la consume la API y la app la copia). */
export const CAMINO_EVENT_KINDS = [
  "shown",
  "skipped",
  "answered",
  "completed",
  "error",
  "reached_home",
] as const;

export type CaminoEventKind = (typeof CAMINO_EVENT_KINDS)[number];

export const caminoEvents = mysqlTable(
  "camino_events",
  {
    id: int("id").primaryKey().autoincrement(),
    tenantId: tenantIdColumn(),
    userId: int("user_id")
      .references(() => users.id)
      .notNull(),
    // Paso 1 a 7. NULL solo en `reached_home`.
    step: tinyint("step"),
    // El data-s del HTML, de 1 a 7.
    screen: tinyint("screen"),
    // 1er argumento = nombre físico de la columna.
    event: mysqlEnum("event", CAMINO_EVENT_KINDS).notNull(),
    choice: varchar("choice", { length: 60 }),
    // Solo preguntas.
    correct: boolean("correct"),
    // Solo `error`.
    errorCode: varchar("error_code", { length: 40 }),
    appVersion: varchar("app_version", { length: 20 }),
    // ios, android o web.
    platform: varchar("platform", { length: 10 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("idx_camino_events_tenant_created").on(
      table.tenantId,
      table.createdAt,
    ),
    index("idx_camino_events_user_created").on(table.userId, table.createdAt),
  ],
);
