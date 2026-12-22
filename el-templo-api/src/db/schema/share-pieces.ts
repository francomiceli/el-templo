// Module: share (fase 223, registro de piezas compartibles)
//
// Tabla gym-owned que nace strict (módulo `share`): una fila por alumno y pieza.
import {
  mysqlTable,
  int,
  varchar,
  timestamp,
  index,
  uniqueIndex,
} from "drizzle-orm/mysql-core";
import { users } from "./users";
import { tenantIdColumn } from "./tenant-column";

/**
 * `share_pieces` — identidad estable de cada pieza compartible (SC-4, D-22).
 *
 * - Una fila por `(tenant_id, user_id, piece_kind, piece_ref)`
 *   (`uq_share_pieces_tenant_user_piece`): de ahí salen el registro de piezas,
 *   el Aura que se da una sola vez por pieza y el aviso de estreno de una sola
 *   vez.
 * - `piece_kind` es varchar y no enum: las fases 225 a 227 suman tipos sin
 *   migrar. `piece_ref` es el id de la cosa compartida (según el tipo).
 * - Los cinco timestamps son UTC y quedan NULL hasta que ocurre el hecho.
 *   `share_count` cuenta las veces que tocó Compartir.
 * - `last_media` y `last_background` (mig 0394) dicen con qué salió el ÚLTIMO
 *   compartido: foto propia, video o un fondo de El Templo (y cuál). NULL si la
 *   app que compartió todavía no mandaba el dato. La foto y el video nunca
 *   llegan al servidor: solo esta etiqueta.
 * - `user_id` lleva ON DELETE CASCADE: la fila se va con la cuenta.
 */
export const sharePieces = mysqlTable(
  "share_pieces",
  {
    id: int("id").primaryKey().autoincrement(),
    // Valor server-side, nunca de payload. Ver src/db/schema/tenant-column.ts
    tenantId: tenantIdColumn(),
    userId: int("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    pieceKind: varchar("piece_kind", { length: 20 }).notNull(),
    pieceRef: int("piece_ref").notNull(),
    firstPresentedAt: timestamp("first_presented_at"),
    firstOpenedAt: timestamp("first_opened_at"),
    lastOpenedAt: timestamp("last_opened_at"),
    firstSharedAt: timestamp("first_shared_at"),
    lastSharedAt: timestamp("last_shared_at"),
    shareCount: int("share_count").notNull().default(0),
    lastTarget: varchar("last_target", { length: 100 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    lastMedia: varchar("last_media", { length: 10 }),
    lastBackground: varchar("last_background", { length: 20 }),
  },
  (table) => [
    uniqueIndex("uq_share_pieces_tenant_user_piece").on(
      table.tenantId,
      table.userId,
      table.pieceKind,
      table.pieceRef,
    ),
    // Cortes del informe posterior al estreno.
    index("idx_share_pieces_tenant_kind_shared").on(
      table.tenantId,
      table.pieceKind,
      table.firstSharedAt,
    ),
  ],
);

export type SharePieceRow = typeof sharePieces.$inferSelect;
export type NewSharePieceRow = typeof sharePieces.$inferInsert;
