// Module: exercises-3d (revisión de los ejercicios con cuerpo 3D)
//
// Tabla gym-owned que nace strict (módulo `exercises-3d`): una fila por
// ejercicio 3D, revisión y revisor, con el veredicto pasa / no pasa.
import {
  mysqlTable,
  int,
  varchar,
  text,
  timestamp,
  uniqueIndex,
  mysqlEnum,
} from "drizzle-orm/mysql-core";
import { users } from "./users";
import { tenantIdColumn } from "./tenant-column";

/**
 * `exercise_3d_reviews` — lo que marca cada revisor sobre un ejercicio con
 * cuerpo 3D.
 *
 * - Una fila es el veredicto de un revisor sobre una revisión de un ejercicio:
 *   `(tenant_id, exercise_key, revision, reviewer_user_id)`
 *   (`uq_exercise_3d_reviews_tenant_key_rev_reviewer`). Volver a marcar pisa
 *   `verdict` y `comment` de la misma fila.
 * - `exercise_key` es la clave del ejercicio 3D (p. ej. `ROW INCLINED`). La
 *   lista vive en el frontend: el API acepta cualquier texto.
 * - `revision` es la versión del ejercicio 3D que se revisó. Al corregir un
 *   ejercicio se le sube la revisión y vuelve a la cola de los revisores, sin
 *   perder lo que se marcó sobre la anterior.
 * - `created_at` / `updated_at` los pone la app, con un solo reloj por fila. El
 *   default de la base queda como respaldo.
 */
export const exercise3dReviews = mysqlTable(
  "exercise_3d_reviews",
  {
    id: int("id").primaryKey().autoincrement(),
    // Valor server-side, nunca de payload. Ver src/db/schema/tenant-column.ts
    tenantId: tenantIdColumn(),
    exerciseKey: varchar("exercise_key", { length: 191 }).notNull(),
    revision: int("revision").notNull().default(1),
    reviewerUserId: int("reviewer_user_id")
      .references(() => users.id)
      .notNull(),
    verdict: mysqlEnum("verdict", ["pass", "fail"]).notNull(),
    comment: text("comment"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_exercise_3d_reviews_tenant_key_rev_reviewer").on(
      table.tenantId,
      table.exerciseKey,
      table.revision,
      table.reviewerUserId,
    ),
  ],
);

export type Exercise3dReviewRow = typeof exercise3dReviews.$inferSelect;
export type NewExercise3dReviewRow = typeof exercise3dReviews.$inferInsert;
