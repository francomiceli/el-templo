// Module: referrals (fase 224, llegadas sin cupo o sin membresía)
//
// Tabla gym-owned que nace strict (módulo `referrals`): quién llegó por un
// alumno que no pudo invitarlo, y por qué.
import {
  mysqlTable,
  mysqlEnum,
  int,
  timestamp,
  index,
  uniqueIndex,
} from "drizzle-orm/mysql-core";
import { users } from "./users";
import { tenantIdColumn } from "./tenant-column";

// Motivo de la llegada sin invitación (D-11). mysqlEnum 1er-arg = nombre
// físico de la columna.
export const invitationFallbackReasonEnum = mysqlEnum("reason", [
  "inviter_quota_exhausted",
  "inviter_not_member",
]);

/**
 * `invitation_fallbacks` — alguien llegó por un alumno sin cupo o sin
 * membresía (D-11).
 *
 * - Una fila por `(tenant_id, invitee_user_id, inviter_id)`
 *   (`uq_invitation_fallbacks_tenant_invitee_inviter`).
 * - `reason` distingue los dos motivos: el alumno agotó el cupo del mes, o no
 *   tiene membresía vigente.
 * - Las dos FK a `users` llevan ON DELETE CASCADE.
 */
export const invitationFallbacks = mysqlTable(
  "invitation_fallbacks",
  {
    id: int("id").primaryKey().autoincrement(),
    // Valor server-side, nunca de payload. Ver src/db/schema/tenant-column.ts
    tenantId: tenantIdColumn(),
    inviteeUserId: int("invitee_user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    inviterId: int("inviter_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    reason: invitationFallbackReasonEnum.notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_invitation_fallbacks_tenant_invitee_inviter").on(
      table.tenantId,
      table.inviteeUserId,
      table.inviterId,
    ),
    index("idx_invitation_fallbacks_tenant_created").on(
      table.tenantId,
      table.createdAt,
    ),
  ],
);

export type InvitationFallbackRow = typeof invitationFallbacks.$inferSelect;
export type NewInvitationFallbackRow = typeof invitationFallbacks.$inferInsert;
