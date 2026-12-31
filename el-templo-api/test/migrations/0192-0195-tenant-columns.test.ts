/**
 * Fase 167 Plan 06: gate de CI sobre la tanda C (migraciones 0192 a 0195).
 *
 * POR QUÉ EXISTE ESTE ARCHIVO
 * ---------------------------
 * Dos capas distintas pueden afirmar "la migración se aplicó" sin que sea cierto:
 *
 *   1. El runner de producción (`src/db/run-migrations.ts`) tiene la heurística
 *      `alreadyApplied`: en cuanto un statement falla con "Duplicate"/"already
 *      exists", TODOS los errores posteriores del mismo archivo se saltean y el
 *      archivo se registra igual en `_migrations`. Una migración de 108
 *      statements que murió a mitad de camino queda marcada como aplicada.
 *   2. El provisioning de la DB de tests (`test/setup.ts`, líneas ~165-230)
 *      aplica las migraciones con `SET FOREIGN_KEY_CHECKS=0` y tolera una lista
 *      todavía más amplia: "Duplicate", "already exists", "Can't DROP",
 *      "foreign key constraint fails", "Unknown column", "Table", "Cannot add or
 *      update", "doesn't exist". Es deliberado (hay migraciones de datos que
 *      referencian filas que una base fresca no tiene), pero significa que una
 *      migración de DDL rota pasa en silencio y la suite entera sigue en verde.
 *
 * Por eso este archivo no le pregunta a `_migrations` si la tanda C corrió: corre
 * la MISMA verificación del script `src/db/scripts/verify-tenant-backfill.ts`
 * contra la base per-worker y le pregunta al schema real. Es la única red que
 * pone CI en rojo si la tanda C queda parcialmente aplicada.
 *
 * Cobertura:
 *   1. DDL completo de las 87 tablas gym-owned (`ddlMissing` vacío).
 *   2. Cobertura: se verificaron las 87, no un subconjunto.
 *   3. Exclusiones de diseño: `system_settings` y `labs_inquiries` sin columna,
 *      afirmado dos veces (por el reporte y directo por INFORMATION_SCHEMA).
 *   4. Consistencia: 0 discrepancias sobre la base recién provisionada.
 *   5. Las 4 migraciones de la tanda C registradas exactamente una vez.
 *   6. Round-trip Drizzle: insertar SIN `tenantId` resuelve a 1.
 *
 * Este archivo es de SOLO LECTURA sobre el schema y no deja filas: la única
 * escritura es la fila del round-trip, que se borra en el mismo test.
 *
 * Nota (fase 159, SEM-05): las 87 tablas de este archivo son las de la tanda C
 * (fase 167). `session_week_regime` (159) suma una tabla gym-owned nueva
 * fuera de esa tanda -- nace con tenant_id desde el inicio, no por un ALTER de
 * 0192-0195 -- así que `report.gymOwnedChecked` (que recorre TODA
 * GYM_OWNED_TABLES) pasa de 87 a 88. El resto de este docblock describe la
 * tanda C tal cual la dejó la fase 167 y no se reescribe.
 *
 * Nota (fase 179): el módulo de partners suma 3 tablas gym-owned nuevas y
 * tenancy-native (`referral_partners`, `partner_referrals`,
 * `partner_commissions`) -- nacen con tenant_id + FK en la 0215, no por un
 * ALTER de 0192-0195 -- así que `report.gymOwnedChecked` pasa de 88 a 91.
 *
 * Nota (fase 193): el módulo de comunicaciones suma 3 tablas gym-owned nuevas
 * y tenancy-native (`avisos`, `aviso_events`, `tv_avisos`) -- nacen con
 * tenant_id + FK en la 0216 -- así que `report.gymOwnedChecked` pasa de 91 a 94.
 * 2026-09-07: staff_shifts (0223) nace tenancy-native -> 95.
 * 2026-09-08: cash_counts (0226, arqueos de caja) nace tenancy-native -> 96.
 * 2026-09-24: renewal_followups/renewal_reasons (módulo de Renovaciones,
 * 0237) nacen tenancy-native -> 98 (`renewal_message_templates` se descartó
 * el mismo día antes de mergear — WhatsApp se manda desde el CRM, no el admin).
 * 2026-09-26: trial_followups (0241) nace tenancy-native -> 99.
 * 2026-10: invitations (fase 194, 0255) nace tenancy-native -> 100.
 * 2026-10-14: novedades/novedad_views (0275, Novedades en Mi Templo) nacen
 * tenancy-native -> 102.
 * 2026-10-15: sponsor_views (fase 199, 0279) nace tenancy-native -> 103.
 * 2026-10-20: extra_blocks_completed (fase 197, 0286) nace tenancy-native -> 104.
 * 2026-10-21: las 10 tablas conquer_* (fase 201, 0290-0291) nacen tenancy-native -> 114.
 * 2026-10-26: conquer_corrections/conquer_tutorials (fase 202, 0298-0299) nacen tenancy-native -> 116.
 * 2026-10-27: wellhub_conversions (fase 204, 0300) nace tenancy-native -> 117.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { sql, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { createTestApp } from "../helpers";
import * as schema from "../../src/db/schema";
import {
  verifyTenantBackfill,
  formatReport,
  type QueryFn,
  type TenantBackfillReport,
} from "../../src/db/scripts/verify-tenant-backfill";

const TANDA_C_MIGRATIONS = [
  "0192_tenant_id_core_ops.sql",
  "0193_tenant_id_core_comms.sql",
  "0194_tenant_id_templo_spom.sql",
  "0195_tenant_id_templo_rest.sql",
];

/**
 * Motivo de la exención `tenant-safe:` que se le antepone a cada statement del
 * script (fase 172).
 *
 * `verifyTenantBackfill` audita el backfill de `tenant_id` en las 87 tablas
 * gym-owned de TODA la base: cuenta filas sin tenant y busca huérfanos de FK
 * cruzando tablas. Tres de las que cruza —`transaction_links`, `balances` y
 * `financial_transactions`— son strict, así que con `finance` en
 * `TENANT_STRICT_MODULES` el barrido hace throw.
 *
 * Acotarlo por gimnasio no es una opción: un huérfano del gimnasio 2 que el
 * barrido no viera sería exactamente el bug que el script existe para cazar.
 * Es global A PROPÓSITO — el caso de manual de la regla que dejó escrita el
 * 172-13 (global a propósito → exención; acotable → filtro).
 *
 * La anotación va acá y NO en `src/db/scripts/verify-tenant-backfill.ts` porque
 * el sentinel solo intercepta el pool de la app: el script se usa por CLI con
 * `createSingleConnection`, que no pasa por esa puerta, y este test es el ÚNICO
 * call site que lo enchufa a `app.db`. Si algún día el script se llama desde una
 * ruta o un job, la exención se muda al script.
 */
const MOTIVO_EXENCION =
  "/* tenant-safe: auditoria global del backfill de tenant_id sobre las 87 " +
  "tablas gym-owned de toda la base, de todos los gimnasios */\n";

/**
 * Adapta `app.db` al `QueryFn` del script.
 *
 * mysql2 devuelve `[rows, fields]` y drizzle lo pasa tal cual para SQL crudo:
 * se normaliza acá una sola vez, con el mismo cast `as unknown as` que usan los
 * tests de migración existentes.
 */
function makeQueryFn(app: FastifyInstance): QueryFn {
  return async (statement: string) => {
    const result = (await app.db.execute(
      sql.raw(MOTIVO_EXENCION + statement),
    )) as unknown as [Record<string, unknown>[]];
    const rows = Array.isArray(result)
      ? result[0]
      : (result as unknown as Record<string, unknown>[]);
    return Array.isArray(rows) ? rows : [];
  };
}

async function queryRows<T>(
  app: FastifyInstance,
  statement: ReturnType<typeof sql>,
): Promise<T[]> {
  const result = (await app.db.execute(statement)) as unknown as [T[]];
  const rows = Array.isArray(result) ? result[0] : (result as unknown as T[]);
  return Array.isArray(rows) ? rows : [];
}

describe("Migraciones 0192-0195 — tenant_id en las 87 tablas gym-owned", () => {
  let app: FastifyInstance;
  let report: TenantBackfillReport;

  beforeAll(async () => {
    app = await createTestApp();
    // Una sola corrida compartida: la verificación completa son ~25 round-trips
    // y todos los bloques miran el mismo reporte.
    report = await verifyTenantBackfill(makeQueryFn(app));
  });

  afterAll(async () => {
    await app.close();
  });

  // ─── 1. DDL completo de la tanda C ──────────────────────────────────────
  it("Test 1: las 87 tablas gym-owned tienen tenant_id INT NOT NULL DEFAULT 1 con FK a tenants", () => {
    // El mensaje imprime QUÉ tabla falla y por qué: un fallo que solo dice
    // "esperaba 0" manda a bisecar 108 statements a mano.
    const detail = report.ddlMissing
      .map((issue) => `${issue.table}: ${issue.reason}`)
      .join("\n");
    expect(
      report.ddlMissing,
      `Tanda C parcialmente aplicada en ${report.database}:\n${detail}`,
    ).toEqual([]);
  });

  // ─── 2. Cobertura ───────────────────────────────────────────────────────
  it("Test 2: la verificacion cubre las 138 tablas gym-owned, no un subconjunto", () => {
    // 87 de la tanda C (fase 167) + session_week_regime (fase 159, SEM-05)
    // + 3 tablas de partners (referral_partners/partner_referrals/
    // partner_commissions, fase 179, tenancy-native en la 0215)
    // + 3 tablas de comunicaciones (avisos/aviso_events/tv_avisos, fase 193,
    // tenancy-native en la 0216)
    // + staff_shifts (jornada del staff, 2026-09-07, tenancy-native en la 0223) = 95
    // + cash_counts (arqueos de caja, 2026-09-08, tenancy-native en la 0226) = 96
    // + renewal_followups/renewal_reasons (módulo de Renovaciones,
    //   2026-09-24, tenancy-native en la 0237) = 98.
    // + trial_followups (2026-09-26, 0241) = 99.
    // + invitations (fase 194, 2026-10, tenancy-native en la 0255) = 100.
    // + novedades/novedad_views (Novedades en Mi Templo, 2026-10-14,
    //   tenancy-native en la 0275) = 102.
    // + sponsor_views (fase 199, 2026-10-15, tenancy-native en la 0279) = 103.
    // + extra_blocks_completed (fase 197, 2026-10-20, tenancy-native en la 0286) = 104.
    // + las 10 tablas conquer_* (fase 201, 2026-10-21, tenancy-native en la 0290-0291) = 114.
    // + conquer_corrections/conquer_tutorials (fase 202, 2026-10-26, tenancy-native en la 0298-0299) = 116.
    // + wellhub_conversions (fase 204, 2026-10-27, tenancy-native en la 0300) = 117.
    // + signup_attributions (fase 195-07, 0272) = 118.
    // + meta_capi_events y ad_spend_daily (fase 195-08, 0273) = 120.
    // + search_console_stats (fase 195-09, 0274) = 121.
    // + weekly_board_snapshots/weekly_board_leads (fase 206, 0319) = 123.
    // + office_* x5 (fase 205, 2026-11-03, tenancy-native en la 0320) = 128.
    // + office_auto_topic_mutes (fase 205, 2026-11-04, tenancy-native en la 0321) = 129.
    // + stretch_catalog y stretch_offers (fase 213, 2026-11-11, mig 0340, nacen strict) = 131.
    // + branch_reassignments (historico de recategorizaciones, 2026-11-13, mig 0334, nace strict) = 132.
    // + expense_records, expense_allocations, expense_payments (fase 209, mig 0331) = 135.
    // + member_photos (fase 214, 2026-11-17, mig 0346, nace strict en members) = 136.
    // + aura_gifts (fase 215, 2026-11-18, mig 0349, nace strict en aura-gifts) = 137.
    // + member_notifications (fase 215, 2026-11-18, mig 0350, nace strict en notifications) = 138.
    // + community_list_opens (fase 214, 2026-11-19, mig 0354, nace strict en scheduling) = 139.
    // + encuentro_grupos, encuentros y encuentro_inscripciones (fase 219, 2026-11-27, mig 0364, nacen strict en encuentros) = 142.
    // + community_consent_log (fase 219.1, 2026-11-30, mig 0367, nace strict en scheduling) = 143.
    // + encuentro_borradores (hotfix avisos de encuentros, 2026-12-03, mig 0374, nace strict en encuentros) = 144.
    // + aura_grants (Aura que da el gimnasio, 2026-12-08, mig 0381, nace strict en aura-gifts) = 145.
    // + share_pieces (fase 223, 2026-12-09, mig 0383, nace strict en share) = 146.
    // + invitation_link_opens e invitation_fallbacks (fase 224, 2026-12-10, mig 0385, nacen strict en referrals) = 148.
    // + olimpo_podiums (fase 226, 2026-12-11, mig 0387, nace strict en olimpo) = 149.
    // + absence_followups (ausentes del tab Inactivos, 2026-12-14, mig 0390, nace strict en absence-followups) = 150.
    // + camino_steps y camino_events (Tu camino nuevo, 2026-12-15, fase 228, mig 0392, nacen strict en camino) = 152.
    // + community_usage_days (medición de comunidad, 2026-12-21, fase 230, mig 0395, nace strict en community-usage) = 153.
    // + exercise_3d_reviews (revisión de ejercicios 3D, 2026-12-31, mig 0399, nace strict en exercises-3d) = 154.
    expect(report.gymOwnedChecked).toBe(154);
  });

  // ─── 3. Exclusiones de diseño ───────────────────────────────────────────
  it("Test 3: system_settings y labs_inquiries NO tienen columna tenant_id", async () => {
    const detail = report.exemptViolations
      .map((issue) => `${issue.table}: ${issue.reason}`)
      .join("\n");
    expect(
      report.exemptViolations,
      `Exclusion de diseno revertida:\n${detail}`,
    ).toEqual([]);

    // Assert directo, no derivado del reporte: es el criterio de éxito 1 de la
    // fase y merece su propia consulta.
    const rows = await queryRows<{ TABLE_NAME: string }>(
      app,
      sql`SELECT TABLE_NAME
            FROM INFORMATION_SCHEMA.COLUMNS
           WHERE TABLE_SCHEMA = DATABASE()
             AND COLUMN_NAME = 'tenant_id'
             AND TABLE_NAME IN ('system_settings', 'labs_inquiries')`,
    );
    expect(
      rows.map((r) => r.TABLE_NAME),
      "system_settings (mina M2) y labs_inquiries (plataforma) no deben recibir tenant_id en todo v6.0",
    ).toEqual([]);
  });

  // ─── 4. Consistencia del backfill ───────────────────────────────────────
  it("Test 4: la base de test recien provisionada tiene 0 discrepancias", () => {
    expect(
      report.discrepancies,
      `Reporte completo:\n${formatReport(report)}`,
    ).toBe(0);
    expect(report.badRows).toEqual([]);
    expect(report.fkMismatches).toEqual([]);
    expect(report.logicalMismatches).toEqual([]);
    expect(report.derivationMismatches).toEqual([]);
    // Las 9 aristas lógicas de la mina M9 siguen declaradas en el código: si
    // alguien las borra, el reporte daría 0 discrepancias sin haber mirado nada.
    expect(report.logicalEdgesDeclared).toBe(9);
    expect(report.fkEdgesChecked).toBeGreaterThanOrEqual(60);
  });

  // ─── 5. Registro de las 4 migraciones ───────────────────────────────────
  it("Test 5: cada migracion de la tanda C aparece exactamente una vez en _migrations", async () => {
    // MySQL LIKE no soporta clases de caracteres ('019[2-5]%' matchea los
    // caracteres literales y devuelve 0 siempre): lista explícita.
    const rows = await queryRows<{ name: string; n: number }>(
      app,
      sql`SELECT name, COUNT(*) AS n
            FROM _migrations
           WHERE name IN (${sql.join(
             TANDA_C_MIGRATIONS.map((name) => sql`${name}`),
             sql`, `,
           )})
           GROUP BY name
           ORDER BY name`,
    );
    expect(rows.map((r) => r.name)).toEqual(TANDA_C_MIGRATIONS);
    for (const row of rows) {
      expect(Number(row.n), `${row.name} duplicada en _migrations`).toBe(1);
    }
  });

  // ─── 6. Round-trip Drizzle ──────────────────────────────────────────────
  it("Test 6: insertar por Drizzle SIN tenantId resuelve a tenant_id = 1", async () => {
    // Exactamente la forma del código pre-tenancy: la columna ni se menciona.
    // Prueba que el `.default(1)` del helper y el DEFAULT de la DB coinciden.
    const [inserted] = await app.db
      .insert(schema.activities)
      .values({ name: `Tenancy probe ${Date.now()}` })
      .$returningId();

    try {
      const [readBack] = await app.db
        .select({
          id: schema.activities.id,
          tenantId: schema.activities.tenantId,
        })
        .from(schema.activities)
        .where(eq(schema.activities.id, inserted.id))
        .limit(1);

      expect(readBack).toBeDefined();
      expect(readBack.tenantId).toBe(1);
    } finally {
      // activities no está en TABLES_TO_CLEAN: la fila se borra acá o queda
      // colgada para las suites vecinas del mismo worker.
      await app.db
        .delete(schema.activities)
        .where(eq(schema.activities.id, inserted.id));
    }
  });
});
