// Module: community-usage (fase 230, medición de comunidad)
//
// Tabla gym-owned que nace strict (módulo `community-usage`): una fila por
// alumno, día, función de comunidad y plataforma, con contador.
import {
  mysqlTable,
  int,
  varchar,
  date,
  timestamp,
  index,
  uniqueIndex,
} from "drizzle-orm/mysql-core";
import { users } from "./users";
import { tenantIdColumn } from "./tenant-column";

/**
 * `community_usage_days` — quién usa las funciones de comunidad, por día y
 * desde qué plataforma (T-01, T-02).
 *
 * - Una fila es un alumno que usó una función un día desde una plataforma:
 *   `(tenant_id, user_id, local_date, event, ref_id, platform)`
 *   (`uq_community_usage_days_tenant_user_day_use`). Repetir el uso suma a
 *   `use_count` y mueve `last_at`. Ninguna columna de la UNIQUE admite NULL
 *   (sin plataforma: `sin_dato`, sin ref: 0), porque con NULL el upsert duplica.
 * - `use_count` es aproximado (un pedido puede repetirse al refrescar o al
 *   reintentar). Lo que vale es si hubo uso ese día (T-03).
 * - `local_date` es el día de la sede del alumno, nunca el de UTC (T-04).
 * - `event` es un varchar validado en código (`community-usage/events.ts`), no
 *   un enum: sumar un evento no pide migración.
 * - `ref_id` es el id del encuentro en los tres eventos de encuentros y 0 en el
 *   resto.
 * - `first_at` / `last_at` los pone la app, con un solo reloj por fila. El
 *   default de la base queda como respaldo.
 * - Las tablas de cada función (regalos, aperturas de lista, compartir,
 *   inscripciones) siguen siendo la fuente de la verdad: esto es medición.
 * - No guarda ningún dato personal nuevo (ni IP, ni user agent, ni contacto).
 * - `user_id` lleva ON DELETE CASCADE: la fila se va con la cuenta.
 */
export const communityUsageDays = mysqlTable(
  "community_usage_days",
  {
    id: int("id").primaryKey().autoincrement(),
    // Valor server-side, nunca de payload. Ver src/db/schema/tenant-column.ts
    tenantId: tenantIdColumn(),
    userId: int("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    localDate: date("local_date", { mode: "string" }).notNull(),
    event: varchar("event", { length: 30 }).notNull(),
    refId: int("ref_id").notNull().default(0),
    platform: varchar("platform", { length: 10 }).notNull(),
    useCount: int("use_count").notNull().default(1),
    firstAt: timestamp("first_at").defaultNow().notNull(),
    lastAt: timestamp("last_at").defaultNow().notNull(),
    appVersion: varchar("app_version", { length: 20 }),
  },
  (table) => [
    uniqueIndex("uq_community_usage_days_tenant_user_day_use").on(
      table.tenantId,
      table.userId,
      table.localDate,
      table.event,
      table.refId,
      table.platform,
    ),
    // Cortes por día de los reportes y de la consulta de control.
    index("idx_community_usage_days_tenant_day").on(
      table.tenantId,
      table.localDate,
    ),
  ],
);

export type CommunityUsageDayRow = typeof communityUsageDays.$inferSelect;
export type NewCommunityUsageDayRow = typeof communityUsageDays.$inferInsert;
