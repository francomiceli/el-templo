// Module: branches
import {
  mysqlTable,
  int,
  bigint,
  varchar,
  char,
  decimal,
  mysqlEnum,
  boolean,
  timestamp,
  time,
  index,
  uniqueIndex,
} from "drizzle-orm/mysql-core";
import { relations } from "drizzle-orm";
import { users } from "./users";
import { tenants } from "./tenants";

export const branches = mysqlTable(
  "branches",
  {
    id: int("id").primaryKey().autoincrement(),
    // Fase 166 (FUND-02): ancla de tenancy. `branches` es una de las dos anclas
    // del modelo (la otra es `users`): el resto de las tablas gym-owned cuelga
    // de acá en la fase 167.
    // - El valor SALE SIEMPRE DEL SERVIDOR (`scope.tenantId`, derivado de
    //   `users.tenant_id`). JAMÁS de un payload, de una query string ni del JWT
    //   — el tenant no viaja por el borde (D-02/D-03).
    // - Lleva DEFAULT 1 a propósito, no por comodidad: durante el rolling deploy
    //   convive código viejo que no manda `tenant_id`, y `test/setup.ts` inserta
    //   branches con `INSERT IGNORE` sin la columna (PATTERNS §0.3) — sin
    //   DEFAULT esas filas no se insertarían y la suite se cae en cascada. El
    //   DEFAULT se re-evalúa cuando exista un tenant 2, fuera de v6.0.
    // - El orden en este archivo es de LECTURA y no refleja el orden físico: el
    //   ALTER de la migración 0191 agrega la columna al final de la tabla.
    tenantId: int("tenant_id")
      .notNull()
      .default(1)
      .references(() => tenants.id),
    name: varchar("name", { length: 255 }).notNull(),
    // Fase 168 (CON-01): el código de sede dejó de ser único global — la unique
    // vive en el callback de tabla como uq_branches_tenant_code (tenant_id, code).
    code: varchar("code", { length: 20 }).notNull(),
    timezone: varchar("timezone", { length: 50 })
      .default("America/Argentina/Buenos_Aires")
      .notNull(),
    country: varchar("country", { length: 2 }).default("AR").notNull(),
    // D-24: street address for the trial-campaign email (D-13) + general reuse.
    // Nullable; existing rows backfilled by migration 0132 from the canonical
    // sede addresses in el-templo-web/data/sedes.ts.
    address: varchar("address", { length: 255 }),
    maxCapacity: int("max_capacity").default(22).notNull(),
    // Integración Wellhub (2026-07, migración 0186): id del gimnasio en la
    // plataforma Wellhub/Gympass. NULL = sede sin Wellhub (integración apagada).
    // El webhook entrante resuelve la sede por este id (event_data.gym.id) y la
    // sincronización de clases/slots solo publica sedes con valor no-NULL.
    // tenant-global (M8) a proposito: id de plataforma externa — la unique global es lo que impide que dos tenants reclamen el mismo gimnasio de Wellhub, y el webhook entrante resuelve la sede por este id SIN scope. NO es un olvido de la fase 168: el motivo esta registrado en TENANT_GLOBAL_UNIQUES de src/db/tenant-tables.ts (lista M8, aprobada 2026-07-26, doc 06 §8-Q4).
    wellhubGymId: bigint("wellhub_gym_id", { mode: "number" }).unique(),
    romEnabled: boolean("rom_enabled").default(false).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    isVirtual: boolean("is_virtual").default(false).notNull(),
    // Cadencia de mensajes en Sesiones de Prueba (brief Nacho, 2026-09-26,
    // migración 0241): franjas de turno mañana/tarde, parametrizables por
    // sede. Defaults 07-11 / 17-21 (brief §3). Editables desde el diálogo
    // "Turnos" del tab Reportes › Sesiones de prueba (solo owner/admin) — ver
    // `modules/reports/trial-followup-service.ts`.
    trialMorningStart: time("trial_morning_start").default("07:00:00").notNull(),
    trialMorningEnd: time("trial_morning_end").default("11:00:00").notNull(),
    trialAfternoonStart: time("trial_afternoon_start")
      .default("17:00:00")
      .notNull(),
    trialAfternoonEnd: time("trial_afternoon_end").default("21:00:00").notNull(),
    // Fase 223 (D-16): cuenta de Instagram de la sede, sin arroba. NULL = la sede
    // no tiene cuenta cargada y la imagen compartida no la nombra. Migración 0384.
    instagramHandle: varchar("instagram_handle", { length: 30 }),
    // Fase 195 (D-10): fuente única de la web pública (eltemplo.org). El build
    // de la web lee estas columnas por el endpoint público de solo lectura.
    // Migración 0270 (a mano, bloque reservado 0270-0279). Datos reales de cada
    // sede en la 0271 / generador del plan 195-14.
    // - publish_on_web = 0 oculta la sede de la web (ONLINE, Chapadmalal).
    // - web_kind 'community_space' = lugar de comunidad (El Templo Park), sin
    //   ficha de gimnasio ni ExerciseGym.
    // - lat/lng, place_id, maps_url: solo datos públicos del lugar (sin PII).
    // - gbp_*: sync de Google Business Profile (hash del último estado enviado).
    webSlug: varchar("web_slug", { length: 60 }),
    publicName: varchar("public_name", { length: 100 }),
    publishOnWeb: boolean("publish_on_web").default(false).notNull(),
    webKind: mysqlEnum("web_kind", ["gym", "community_space"])
      .default("gym")
      .notNull(),
    locality: varchar("locality", { length: 100 }),
    region: varchar("region", { length: 100 }),
    postalCode: varchar("postal_code", { length: 20 }),
    phone: varchar("phone", { length: 30 }),
    latitude: decimal("latitude", { precision: 9, scale: 6, mode: "number" }),
    longitude: decimal("longitude", { precision: 9, scale: 6, mode: "number" }),
    placeId: varchar("place_id", { length: 255 }),
    mapsUrl: varchar("maps_url", { length: 500 }),
    photoUrl: varchar("photo_url", { length: 500 }),
    gbpLocationId: varchar("gbp_location_id", { length: 100 }),
    gbpSyncedHash: char("gbp_synced_hash", { length: 64 }),
    gbpSyncedAt: timestamp("gbp_synced_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    // Fase 166 (FUND-02): toda query gym-owned filtra por tenant_id.
    index("idx_branches_tenant_id").on(table.tenantId),
    // Fase 168 (CON-01): unicidad POR TENANT — el código de sede es único dentro
    // del gimnasio, no del mundo. Sin índice secundario sobre `code` (D-06):
    // branches es un catálogo de decenas de filas. Índice byte-for-byte con la
    // migración 0196.
    uniqueIndex("uq_branches_tenant_code").on(table.tenantId, table.code),
    // Fase 173 (ADO-07, D-05b/D-18): la FK compuesta de `users` necesita una
    // unique compuesta del lado referenciado. `id` ya es PK (y por lo tanto
    // único), pero MySQL exige que el par completo `(tenant_id, id)` tenga su
    // propia unique key para poder ser el destino de una FK compuesta — no
    // alcanza con que una de las dos columnas ya sea única por separado.
    // Byte-for-byte con la migración 0200.
    uniqueIndex("uq_branches_tenant_id_id").on(table.tenantId, table.id),
    // Fase 195 (D-10): el slug público es único dentro del gimnasio (MySQL
    // admite varios NULL en una unique). Byte-for-byte con la migración 0270.
    uniqueIndex("uq_branches_tenant_web_slug").on(table.tenantId, table.webSlug),
  ],
);

export const branchesRelations = relations(branches, ({ many }) => ({
  users: many(users),
}));
