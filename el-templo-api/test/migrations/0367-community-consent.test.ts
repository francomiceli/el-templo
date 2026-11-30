/**
 * Fase 219.1: migración 0367, historial de consentimiento de la comunidad.
 *
 * - Estructura: se consulta INFORMATION_SCHEMA de la base del worker (5 columnas
 *   nuevas de `member_profiles` y la tabla `community_consent_log`).
 * - Guard estático sobre el texto del SQL: sin `;` dentro de un comentario, con
 *   la marca de foto previa y la fila `migracion`, sin borrar filas.
 * - Backfill (D-23, D-04, DP-8, DP-9): como el test de la 0363, extrae el UPDATE
 *   y el INSERT REALES de la migración con el parser del runner
 *   (`splitSqlStatements`) y los corre dos veces contra filas frescas.
 *
 * Los ids de usuario salen de `registerUser` (nunca hardcodeados) y las fechas de
 * nacimiento se calculan en MySQL relativas a hoy (la migración usa CURDATE).
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import type { FastifyInstance } from "fastify";
import type { RowDataPacket } from "mysql2";
import { and, eq, inArray, sql } from "drizzle-orm";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createTestApp, cleanAllTestData, registerUser } from "../helpers";
import * as schema from "../../src/db/schema";
import { splitSqlStatements } from "../../src/db/run-migrations";
import { TENANT_TEMPLO } from "../fixtures/second-tenant";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../../src/modules/shared/tenant";

const MIGRATION = path.resolve(
  __dirname,
  "../../src/db/migrations/0367_community_consent.sql",
);

const CTX: TenantContext = { tenantId: TENANT_TEMPLO };

const SQL_TEXT = readFileSync(MIGRATION, "utf8");

const ALL_STATEMENTS = splitSqlStatements(SQL_TEXT);

const BACKFILL_STATEMENTS = ALL_STATEMENTS.filter((s) => {
  const head = s.trimStart().toUpperCase();
  return (
    head.startsWith("UPDATE MEMBER_PROFILES") ||
    head.startsWith("INSERT INTO COMMUNITY_CONSENT_LOG")
  );
});

interface ColumnRow extends RowDataPacket {
  columnName: string;
  dataType: string;
  columnType: string;
  nullable: string;
  defaultValue: string | null;
}

interface SeedProfile {
  visible: boolean | null;
  general: boolean | null;
  olimpo: boolean | null;
}

let app: FastifyInstance;
let branchId: number;
let branchCountry: string;
let seq = 0;

async function newUser(yearsOld: number): Promise<number> {
  seq += 1;
  const { user } = await registerUser(app, {
    email: `consent0367-${Date.now().toString(36)}-${seq}@test.com`,
    password: "Test1234!",
    branchId,
  });
  const userId = Number(user.id);
  await app.db
    .update(schema.users)
    .set({
      dateOfBirth: sql`DATE_SUB(CURDATE(), INTERVAL ${yearsOld} YEAR)`,
    })
    .where(and(tenantWhere(schema.users, CTX), eq(schema.users.id, userId)));
  return userId;
}

async function runBackfill(): Promise<void> {
  for (const stmt of BACKFILL_STATEMENTS) {
    // Como en el test de la 0363: la migración corre tal cual la aplica el
    // runner (sin sentinel), sobre todos los gimnasios.
    await app.db.execute(
      sql.raw(
        `/* tenant-safe: migracion aplicada tal cual la corre el runner, recorre member_profiles y community_consent_log de todos los gimnasios */ ${stmt}`,
      ),
    );
  }
}

async function seedProfile(userId: number, p: SeedProfile): Promise<void> {
  await app.db.insert(schema.memberProfiles).values(
    tenantValues(CTX, {
      userId,
      communityVisible: p.visible,
      communityGeneral: p.general,
      communityOlimpo: p.olimpo,
    }),
  );
}

async function priorShown(userId: number): Promise<boolean> {
  const rows = await app.db
    .select({ prior: schema.memberProfiles.communityPriorShown })
    .from(schema.memberProfiles)
    .where(
      and(
        tenantWhere(schema.memberProfiles, CTX),
        eq(schema.memberProfiles.userId, userId),
      ),
    );
  return rows[0].prior;
}

async function logRows(userId: number) {
  return app.db
    .select()
    .from(schema.communityConsentLog)
    .where(
      and(
        tenantWhere(schema.communityConsentLog, CTX),
        eq(schema.communityConsentLog.userId, userId),
      ),
    );
}

describe("0367 consentimiento de la comunidad: columnas, historial y foto previa", () => {
  let a: number; // adulto, se mostraba, general sin tocar
  let b: number; // adulto, se mostraba, general apagado
  let c: number; // menor, se mostraba
  let d: number; // adulto, se había ocultado
  let e: number; // adulto, fila de perfil sin elegir nada

  beforeAll(async () => {
    app = await createTestApp();
    const [br] = await app.db
      .select({ id: schema.branches.id, country: schema.branches.country })
      .from(schema.branches)
      .where(eq(schema.branches.code, "TEST"));
    branchId = br.id;
    branchCountry = br.country;
  });

  afterAll(async () => {
    await cleanAllTestData(app);
    await app.close();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    a = await newUser(30);
    b = await newUser(30);
    c = await newUser(15);
    d = await newUser(30);
    e = await newUser(30);
    // El alta pudo crear perfiles: se parte de cero para controlar cada caso.
    await app.db
      .delete(schema.memberProfiles)
      .where(
        and(
          tenantWhere(schema.memberProfiles, CTX),
          inArray(schema.memberProfiles.userId, [a, b, c, d, e]),
        ),
      );
    await seedProfile(a, { visible: true, general: null, olimpo: null });
    await seedProfile(b, { visible: true, general: false, olimpo: null });
    await seedProfile(c, { visible: true, general: null, olimpo: null });
    await seedProfile(d, { visible: false, general: null, olimpo: null });
    await seedProfile(e, { visible: null, general: null, olimpo: null });
  });

  it("member_profiles suma las 5 columnas con su tipo y nulabilidad", async () => {
    const [rows] = (await app.dbPool.query(
      `SELECT COLUMN_NAME AS columnName, DATA_TYPE AS dataType,
              COLUMN_TYPE AS columnType, IS_NULLABLE AS nullable,
              COLUMN_DEFAULT AS defaultValue
         FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'member_profiles'
          AND COLUMN_NAME IN ('community_consent', 'community_consent_version',
                              'community_consent_at', 'community_prior_shown',
                              'community_ficha_hidden_at')`,
    )) as [ColumnRow[], unknown];

    const byName = new Map(rows.map((r) => [r.columnName, r]));
    expect([...byName.keys()].sort()).toEqual([
      "community_consent",
      "community_consent_at",
      "community_consent_version",
      "community_ficha_hidden_at",
      "community_prior_shown",
    ]);

    const consent = byName.get("community_consent");
    expect(consent?.dataType).toBe("enum");
    expect(consent?.columnType).toContain("'acepto'");
    expect(consent?.columnType).toContain("'no_acepto'");
    expect(consent?.nullable).toBe("YES");

    const version = byName.get("community_consent_version");
    expect(version?.dataType).toBe("varchar");
    expect(version?.nullable).toBe("YES");

    expect(byName.get("community_consent_at")?.dataType).toBe("timestamp");
    expect(byName.get("community_consent_at")?.nullable).toBe("YES");
    expect(byName.get("community_ficha_hidden_at")?.dataType).toBe("timestamp");
    expect(byName.get("community_ficha_hidden_at")?.nullable).toBe("YES");

    const prior = byName.get("community_prior_shown");
    expect(prior?.dataType).toBe("tinyint");
    expect(prior?.nullable).toBe("NO");
    expect(String(prior?.defaultValue)).toBe("0");
  });

  it("community_consent_log existe con todas sus columnas y el origen admite popup, perfil y migracion", async () => {
    const [rows] = (await app.dbPool.query(
      `SELECT COLUMN_NAME AS columnName, DATA_TYPE AS dataType,
              COLUMN_TYPE AS columnType, IS_NULLABLE AS nullable,
              COLUMN_DEFAULT AS defaultValue
         FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'community_consent_log'`,
    )) as [ColumnRow[], unknown];

    const byName = new Map(rows.map((r) => [r.columnName, r]));
    for (const name of [
      "id",
      "tenant_id",
      "user_id",
      "source",
      "answer",
      "general",
      "attendees",
      "olimpo",
      "text_version",
      "text_hash",
      "app_version",
      "branch_id",
      "country",
      "created_at",
    ]) {
      expect(byName.has(name), `falta la columna ${name}`).toBe(true);
    }

    const source = byName.get("source");
    expect(source?.nullable).toBe("NO");
    expect(source?.columnType).toContain("'popup'");
    expect(source?.columnType).toContain("'perfil'");
    expect(source?.columnType).toContain("'migracion'");

    expect(byName.get("answer")?.nullable).toBe("YES");
    for (const name of ["general", "attendees", "olimpo"]) {
      expect(byName.get(name)?.dataType).toBe("tinyint");
      expect(byName.get(name)?.nullable).toBe("YES");
    }
    expect(byName.get("text_hash")?.columnType).toBe("char(64)");
    expect(byName.get("tenant_id")?.nullable).toBe("NO");
    expect(byName.get("user_id")?.nullable).toBe("NO");
    expect(byName.get("created_at")?.nullable).toBe("NO");
  });

  it("el SQL no tiene ';' dentro de comentarios, marca la foto previa, escribe la fila migracion y no borra filas", () => {
    const offenders = SQL_TEXT.split("\n").filter(
      (line) => line.trimStart().startsWith("--") && line.includes(";"),
    );
    expect(offenders).toEqual([]);
    expect(SQL_TEXT).toContain("community_prior_shown = 1");
    expect(SQL_TEXT).toContain("'migracion'");
    expect(SQL_TEXT).toContain("INTERVAL 18 YEAR");
    expect(SQL_TEXT).not.toMatch(/DELETE\s+FROM/i);
    expect(ALL_STATEMENTS).toHaveLength(4);
    expect(BACKFILL_STATEMENTS).toHaveLength(2);
  });

  it("D-23 y DP-9: solo el adulto que se mostraba con el general sin apagar queda con la foto previa", async () => {
    await runBackfill();

    expect(await priorShown(a)).toBe(true);
    expect(await priorShown(b)).toBe(false);
    expect(await priorShown(c)).toBe(false);
    expect(await priorShown(d)).toBe(false);
    expect(await priorShown(e)).toBe(false);
  });

  it("D-04: deja una fila migracion por cada alumno que había elegido algo y ninguna para quien no eligió", async () => {
    await runBackfill();

    for (const userId of [a, b, c, d]) {
      const rows = await logRows(userId);
      expect(rows).toHaveLength(1);
      expect(rows[0].source).toBe("migracion");
      expect(rows[0].answer).toBeNull();
      expect(rows[0].textVersion).toBeNull();
      expect(rows[0].branchId).toBe(branchId);
      expect(rows[0].country).toBe(branchCountry);
    }
    expect(await logRows(e)).toHaveLength(0);

    // Las tres preferencias quedan tal cual estaban (NULL = sin elegir).
    const [rowA] = await logRows(a);
    expect([rowA.general, rowA.attendees, rowA.olimpo]).toEqual([
      null,
      true,
      null,
    ]);
    const [rowB] = await logRows(b);
    expect([rowB.general, rowB.attendees, rowB.olimpo]).toEqual([
      false,
      true,
      null,
    ]);
    const [rowD] = await logRows(d);
    expect([rowD.general, rowD.attendees, rowD.olimpo]).toEqual([
      null,
      false,
      null,
    ]);
  });

  it("es idempotente: una segunda corrida no duplica filas ni cambia marcas", async () => {
    await runBackfill();
    await runBackfill();

    for (const userId of [a, b, c, d]) {
      expect(await logRows(userId)).toHaveLength(1);
    }
    expect(await logRows(e)).toHaveLength(0);
    expect(await priorShown(a)).toBe(true);
    expect(await priorShown(b)).toBe(false);
    expect(await priorShown(c)).toBe(false);
    expect(await priorShown(d)).toBe(false);
    expect(await priorShown(e)).toBe(false);
  });
});
