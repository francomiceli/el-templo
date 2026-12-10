// Module: referrals (fase 224, aperturas del link de invitación)
//
// Tabla gym-owned que nace strict (módulo `referrals`): un contador por
// alumno, pieza y día. No guarda ningún dato del visitante.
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
 * `invitation_link_opens` — cuántas veces se abrió el link de un alumno (D-15).
 *
 * - Una fila por `(tenant_id, inviter_id, piece_kind, piece_ref, opened_on)`
 *   (`uq_invitation_link_opens_tenant_inviter_piece_day`): el upsert suma a
 *   `open_count`. Ninguna columna de la UNIQUE admite NULL (sin pieza:
 *   `piece_kind` 'none' y `piece_ref` 0), porque con NULL el upsert duplica.
 * - Sin IP, sin user agent, sin ningún dato del visitante: solo alumno, pieza,
 *   día y contador.
 * - `inviter_id` lleva ON DELETE CASCADE: la fila se va con la cuenta.
 */
export const invitationLinkOpens = mysqlTable(
  "invitation_link_opens",
  {
    id: int("id").primaryKey().autoincrement(),
    // Valor server-side, nunca de payload. Ver src/db/schema/tenant-column.ts
    tenantId: tenantIdColumn(),
    inviterId: int("inviter_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    pieceKind: varchar("piece_kind", { length: 20 }).notNull(),
    pieceRef: int("piece_ref").notNull().default(0),
    openedOn: date("opened_on", { mode: "string" }).notNull(),
    openCount: int("open_count").notNull().default(1),
    firstOpenedAt: timestamp("first_opened_at").defaultNow().notNull(),
    lastOpenedAt: timestamp("last_opened_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_invitation_link_opens_tenant_inviter_piece_day").on(
      table.tenantId,
      table.inviterId,
      table.pieceKind,
      table.pieceRef,
      table.openedOn,
    ),
    index("idx_invitation_link_opens_tenant_day").on(
      table.tenantId,
      table.openedOn,
    ),
  ],
);

export type InvitationLinkOpenRow = typeof invitationLinkOpens.$inferSelect;
export type NewInvitationLinkOpenRow = typeof invitationLinkOpens.$inferInsert;
