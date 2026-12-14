/**
 * Seguimiento de socios ausentes (tab Inactivos de Reportes, mig 0390).
 *
 * Una fila por EPISODIO de ausencia: (tenant, socio, `absentSince`), donde
 * `absentSince` es el día de su última asistencia (o el inicio de la
 * membresía si nunca vino). Cuando el socio vuelve, su `absentSince` cambia y
 * esta fila deja de aplicar sola; si vuelve a faltar, el contador arranca de
 * cero. El contador 0-4 y `lastMessageAt` siguen las reglas de
 * `renewal_followups` (`lastMessageAt` solo cambia cuando cambia el contador).
 */
import {
  mysqlTable,
  int,
  timestamp,
  tinyint,
  date,
  uniqueIndex,
} from "drizzle-orm/mysql-core";
import { users } from "./users";
import { tenantIdColumn } from "./tenant-column";

export const absenceFollowups = mysqlTable(
  "absence_followups",
  {
    id: int("id").primaryKey().autoincrement(),
    tenantId: tenantIdColumn(),
    userId: int("user_id")
      .references(() => users.id)
      .notNull(),
    absentSince: date("absent_since", { mode: "string" }).notNull(),
    messageCount: tinyint("message_count").default(0).notNull(),
    lastMessageAt: timestamp("last_message_at"),
    updatedBy: int("updated_by").references(() => users.id),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_absence_followups_tenant_user_since").on(
      table.tenantId,
      table.userId,
      table.absentSince,
    ),
  ],
);
