// Module: encuentros (fase 219, migración 0364)
//
// Fase 219 (D-01, D-03, D-29), migración 0364. Ver 219-EJECUTORES.md.
// Tres tablas gym-owned que nacen strict (módulo `encuentros`).
import {
  mysqlTable,
  int,
  varchar,
  date,
  json,
  timestamp,
  mysqlEnum,
  boolean,
  tinyint,
  index,
  uniqueIndex,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { users } from "./users";
import { branches } from "./branches";
import { schedules } from "./schedules";
import { tenantIdColumn } from "./tenant-column";

/**
 * `encuentro_grupos` — lo que se fija al publicar y no se edita después (DP-1).
 * Une las fechas de un mismo encuentro (D-29). `signup_mode` es la única
 * diferencia entre un encuentro "Asisto" y uno reservable (D-01).
 */
export const encuentroGrupos = mysqlTable(
  "encuentro_grupos",
  {
    id: int("id").primaryKey().autoincrement(),
    // Valor server-side, nunca de payload. Ver src/db/schema/tenant-column.ts
    tenantId: tenantIdColumn(),
    // mysqlEnum 1er-arg = nombre físico de la columna.
    signupMode: mysqlEnum("signup_mode", ["asisto", "reservable"])
      .default("asisto")
      .notNull(),
    // D-07 / D-28: horario de Reservas al que se vincula un reservable.
    scheduleId: int("schedule_id").references(() => schedules.id, {
      onDelete: "set null",
    }),
    // D-16 / D-27: Aura por anotarse, de 0 a 5.
    auraAmount: tinyint("aura_amount").default(1).notNull(),
    // D-10: quién puede anotarse.
    whoCanJoin: mysqlEnum("who_can_join", ["activos", "todos"])
      .default("activos")
      .notNull(),
    notifyOnPublish: boolean("notify_on_publish").default(true).notNull(),
    publishPushQueuedAt: timestamp("publish_push_queued_at"),
    // Migración 0374: textos propios de los avisos. NULL = texto automático;
    // título y cuerpo se pisan por separado. Valen para todas las fechas del grupo.
    publishPushTitle: varchar("publish_push_title", { length: 65 }),
    publishPushBody: varchar("publish_push_body", { length: 180 }),
    lastCallPushTitle: varchar("last_call_push_title", { length: 65 }),
    lastCallPushBody: varchar("last_call_push_body", { length: 180 }),
    reminderPushTitle: varchar("reminder_push_title", { length: 65 }),
    reminderPushBody: varchar("reminder_push_body", { length: 180 }),
    // Migración 0380: los otros tres avisos (cambio, cancelación, "conseguiste lugar").
    changePushTitle: varchar("change_push_title", { length: 65 }),
    changePushBody: varchar("change_push_body", { length: 180 }),
    cancelPushTitle: varchar("cancel_push_title", { length: 65 }),
    cancelPushBody: varchar("cancel_push_body", { length: 180 }),
    promotedPushTitle: varchar("promoted_push_title", { length: 65 }),
    promotedPushBody: varchar("promoted_push_body", { length: 180 }),
    createdBy: int("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    index("idx_encuentro_grupos_tenant_push").on(
      table.tenantId,
      table.publishPushQueuedAt,
    ),
  ],
);

/**
 * `encuentros` — cada fecha es un encuentro (D-29). `/encuentros/:id` usa este
 * id. Lleva sus propios datos editables, su estado y su marca de cambio.
 */
export const encuentros = mysqlTable(
  "encuentros",
  {
    id: int("id").primaryKey().autoincrement(),
    tenantId: tenantIdColumn(),
    groupId: int("group_id")
      .references(() => encuentroGrupos.id, { onDelete: "cascade" })
      .notNull(),
    title: varchar("title", { length: 80 }).notNull(),
    description: varchar("description", { length: 600 }).notNull(),
    whatToBring: varchar("what_to_bring", { length: 200 }),
    // Migración 0371: enlace externo (solo https) y texto del botón.
    linkUrl: varchar("link_url", { length: 500 }),
    linkLabel: varchar("link_label", { length: 40 }),
    // Migración 0372: true = el botón del enlace se ve oscuro ("destacado").
    linkPremium: boolean("link_premium").default(false).notNull(),
    // Migración 0378: true = el botón del enlace va en el lugar de "Voy" y anota.
    linkReplacesGoing: boolean("link_replaces_going").default(false).notNull(),
    // Migración 0379: texto del botón de anotarse. NULL = el de siempre ("Quiero ir").
    goingLabel: varchar("going_label", { length: 40 }),
    coverKind: mysqlEnum("cover_kind", ["dibujo", "foto"])
      .default("dibujo")
      .notNull(),
    coverKey: varchar("cover_key", { length: 20 }),
    coverUrl: varchar("cover_url", { length: 500 }),
    // Fecha local de la sede ("YYYY-MM-DD").
    encuentroDate: date("encuentro_date", { mode: "string" }).notNull(),
    // "HH:MM", mismo tipo que schedules.start_time.
    startTime: varchar("start_time", { length: 5 }).notNull(),
    arrivalTime: varchar("arrival_time", { length: 5 }),
    // D-03: el lugar es una sede o un texto. Sin cascada: no se borra una sede
    // con encuentros.
    branchId: int("branch_id").references(() => branches.id),
    placeName: varchar("place_name", { length: 80 }),
    placeAddress: varchar("place_address", { length: 120 }),
    // D-06: NULL = sin cupo.
    capacity: int("capacity"),
    // Migración 0371: false = el alumno ve las caras y "van" sin el número.
    // Solo vale sin cupo: con cupo el servidor guarda true.
    showGoingCount: boolean("show_going_count").default(true).notNull(),
    // 219 D-11: sedes convocadas. Sin lectores desde la fase 221 (D-22); se
    // conserva la columna (DP-9).
    scopeBranchIds: json("scope_branch_ids").$type<number[]>().notNull(),
    // Fase 221 D-22, migración 0369: el país es lo único que separa. Lo fija el alta.
    country: varchar("country", { length: 2 }).default("AR").notNull(),
    timezone: varchar("timezone", { length: 50 }).notNull(),
    status: mysqlEnum("status", ["activo", "cancelado"])
      .default("activo")
      .notNull(),
    cancelledAt: timestamp("cancelled_at"),
    changedFields:
      json("changed_fields").$type<Array<"fecha" | "hora" | "lugar">>(),
    changedAt: timestamp("changed_at"),
    previousPlace: varchar("previous_place", { length: 200 }),
    reminderQueuedAt: timestamp("reminder_queued_at"),
    lastCallQueuedAt: timestamp("last_call_queued_at"),
    createdBy: int("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    index("idx_encuentros_tenant_date").on(table.tenantId, table.encuentroDate),
    index("idx_encuentros_tenant_group").on(table.tenantId, table.groupId),
  ],
);

/**
 * `encuentro_inscripciones` — una fila por cada vez que alguien se anota (DP-2).
 * Las bajas quedan como historial; `live_slot` (columna generada) hace que solo
 * pueda haber UNA inscripción viva (asiste o espera) por alumno y fecha.
 */
export const encuentroInscripciones = mysqlTable(
  "encuentro_inscripciones",
  {
    id: int("id").primaryKey().autoincrement(),
    tenantId: tenantIdColumn(),
    encuentroId: int("encuentro_id")
      .references(() => encuentros.id, { onDelete: "cascade" })
      .notNull(),
    userId: int("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    status: mysqlEnum("status", ["asiste", "espera", "baja"]).notNull(),
    waitlistPosition: int("waitlist_position"),
    signedAt: timestamp("signed_at").defaultNow().notNull(),
    promotedAt: timestamp("promoted_at"),
    leftAt: timestamp("left_at"),
    // 1 si la inscripción está viva, NULL si no. Solo existe para el UNIQUE de
    // abajo (modelo de bookings.active_slot, mig 0360). Columna generada:
    // nunca se escribe.
    liveSlot: tinyint("live_slot").generatedAlwaysAs(
      sql`CASE WHEN status IN ('asiste', 'espera') THEN 1 ELSE NULL END`,
      { mode: "virtual" },
    ),
  },
  (table) => [
    uniqueIndex("uq_encuentro_inscripciones_tenant_live").on(
      table.tenantId,
      table.encuentroId,
      table.userId,
      table.liveSlot,
    ),
    index("idx_encuentro_inscripciones_tenant_enc_status").on(
      table.tenantId,
      table.encuentroId,
      table.status,
    ),
    index("idx_encuentro_inscripciones_tenant_user").on(
      table.tenantId,
      table.userId,
    ),
  ],
);

/**
 * `encuentro_borradores` — el asistente de alta guardado a medias en el
 * servidor (migración 0374). `form` es opaco: lo arma y lo lee el admin.
 * `title` es una copia de `form.title` para listar. Publicar el encuentro borra
 * el borrador en la misma transacción del alta.
 */
export const encuentroBorradores = mysqlTable(
  "encuentro_borradores",
  {
    id: int("id").primaryKey().autoincrement(),
    tenantId: tenantIdColumn(),
    title: varchar("title", { length: 80 }),
    form: json("form").$type<Record<string, unknown>>().notNull(),
    createdBy: int("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    updatedBy: int("updated_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    index("idx_encuentro_borradores_tenant_updated").on(
      table.tenantId,
      table.updatedAt,
    ),
  ],
);

export type EncuentroGrupoRow = typeof encuentroGrupos.$inferSelect;
export type EncuentroRow = typeof encuentros.$inferSelect;
export type EncuentroInscripcionRow =
  typeof encuentroInscripciones.$inferSelect;
export type EncuentroBorradorRow = typeof encuentroBorradores.$inferSelect;
