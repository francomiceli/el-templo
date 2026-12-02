/**
 * Fase 218: migración 0363, columnas `community_general` y `community_olimpo` en
 * `member_profiles` (interruptor general y parte del Olimpo) y backfill de D-08.
 *
 * - Estructura: se consulta INFORMATION_SCHEMA de la base del worker (no
 *   `_migrations`, el runner de tests tolera errores de DDL).
 * - Guard estático sobre el texto del SQL: sin `;` dentro de un comentario, sin
 *   INSERT y sin borrar `community_visible`.
 * - Backfill: como el test de la 0359, extrae el UPDATE REAL de la migración con
 *   el parser del runner (`splitSqlStatements`) y lo corre contra filas frescas.
 *
 * Los ids de usuario salen de `registerUser` (nunca hardcodeados).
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
  "../../src/db/migrations/0363_member_profiles_community_parts.sql",
);

const CTX: TenantContext = { tenantId: TENANT_TEMPLO };

const SQL_TEXT = readFileSync(MIGRATION, "utf8");

const BACKFILL_STATEMENTS = splitSqlStatements(SQL_TEXT).filter((s) =>
  s.trimStart().toUpperCase().startsWith("UPDATE MEMBER_PROFILES"),
);

interface ColumnRow extends RowDataPacket {
  columnName: string;
  dataType: string;
  nullable: string;
  defaultValue: string | null;
}

interface ProfileState {
  general: boolean | null;
  attendees: boolean | null;
  olimpo: boolean | null;
}

let app: FastifyInstance;
let branchId: number;
let seq = 0;

async function newUser(): Promise<number> {
  seq += 1;
  const { user } = await registerUser(app, {
    email: `parts0363-${Date.now().toString(36)}-${seq}@test.com`,
    password: "Test1234!",
    branchId,
  });
  return Number(user.id);
}

async function runBackfill(): Promise<void> {
  for (const stmt of BACKFILL_STATEMENTS) {
    // Como en el test de la 0359: la migración corre tal cual la aplica el
    // runner (sin sentinel), sobre todos los gimnasios.
    await app.db.execute(
      sql.raw(
        `/* tenant-safe: migracion aplicada tal cual la corre el runner, recorre member_profiles de todos los gimnasios */ ${stmt}`,
      ),
    );
  }
}

/** Siembra el estado de las tres partes. `undefined` = sin fila de perfil. */
async function seedProfile(
  userId: number,
  attendees: boolean | null | undefined,
): Promise<void> {
  if (attendees === undefined) return;
  await app.db.insert(schema.memberProfiles).values(
    tenantValues(CTX, {
      userId,
      communityVisible: attendees,
      communityGeneral: null,
      communityOlimpo: null,
    }),
  );
}

async function readProfile(userId: number): Promise<ProfileState | null> {
  const rows = await app.db
    .select({
      general: schema.memberProfiles.communityGeneral,
      attendees: schema.memberProfiles.communityVisible,
      olimpo: schema.memberProfiles.communityOlimpo,
    })
    .from(schema.memberProfiles)
    .where(
      and(
        tenantWhere(schema.memberProfiles, CTX),
        eq(schema.memberProfiles.userId, userId),
      ),
    );
  return rows.length === 0 ? null : rows[0];
}

describe("0363 member_profiles: interruptor general y Olimpo", () => {
  let a: number;
  let b: number;
  let c: number;
  let d: number;

  beforeAll(async () => {
    app = await createTestApp();
    const [br] = await app.db
      .select({ id: schema.branches.id })
      .from(schema.branches)
      .where(eq(schema.branches.code, "TEST"));
    branchId = br.id;
  });

  afterAll(async () => {
    await cleanAllTestData(app);
    await app.close();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    a = await newUser();
    b = await newUser();
    c = await newUser();
    d = await newUser();
    // El alta pudo crear perfiles: se parte de cero para controlar cada caso.
    await app.db
      .delete(schema.memberProfiles)
      .where(
        and(
          tenantWhere(schema.memberProfiles, CTX),
          inArray(schema.memberProfiles.userId, [a, b, c, d]),
        ),
      );
    await seedProfile(a, false); // se ocultó
    await seedProfile(b, true); // se mostró
    await seedProfile(c, null); // fila sin elección
    await seedProfile(d, undefined); // sin fila
  });

  it("community_general y community_olimpo existen, son tinyint, nullable y sin default", async () => {
    const [rows] = (await app.dbPool.query(
      `SELECT COLUMN_NAME AS columnName, DATA_TYPE AS dataType,
              IS_NULLABLE AS nullable, COLUMN_DEFAULT AS defaultValue
         FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'member_profiles'
          AND COLUMN_NAME IN ('community_general', 'community_olimpo')`,
    )) as [ColumnRow[], unknown];

    expect(rows.map((r) => r.columnName).sort()).toEqual([
      "community_general",
      "community_olimpo",
    ]);
    for (const row of rows) {
      expect(row.dataType).toBe("tinyint");
      expect(row.nullable).toBe("YES");
      expect([null, "NULL"]).toContain(row.defaultValue);
    }
  });

  it("el SQL no tiene ';' dentro de comentarios, no inserta datos ni borra community_visible", () => {
    const offenders = SQL_TEXT.split("\n").filter(
      (line) => line.trimStart().startsWith("--") && line.includes(";"),
    );
    expect(offenders).toEqual([]);
    expect(SQL_TEXT).not.toMatch(/INSERT\s+INTO/i);

    const withoutComments = SQL_TEXT.split("\n")
      .filter((line) => !line.trimStart().startsWith("--"))
      .join("\n");
    expect(withoutComments).not.toMatch(/community_visible\s*=\s*NULL/i);
    expect(BACKFILL_STATEMENTS).toHaveLength(1);
  });

  it("D-08: quien se ocultó queda con el general y el Olimpo apagados y conserva community_visible = 0; quien se mostró y quien nunca eligió no cambian", async () => {
    await runBackfill();

    expect(await readProfile(a)).toEqual({
      general: false,
      attendees: false,
      olimpo: false,
    });
    expect(await readProfile(b)).toEqual({
      general: null,
      attendees: true,
      olimpo: null,
    });
    expect(await readProfile(c)).toEqual({
      general: null,
      attendees: null,
      olimpo: null,
    });
    expect(await readProfile(d)).toBeNull();

    // El valor crudo sigue siendo 0, no NULL: el código anterior lo lee así.
    const [raw] = (await app.dbPool.query(
      `SELECT community_visible AS visible FROM member_profiles WHERE user_id = ? AND tenant_id = ?`,
      [a, CTX.tenantId],
    )) as [RowDataPacket[], unknown];
    expect(raw[0].visible).toBe(0);
  });

  it("es idempotente: una segunda corrida deja las mismas filas", async () => {
    await runBackfill();
    await runBackfill();

    expect(await readProfile(a)).toEqual({
      general: false,
      attendees: false,
      olimpo: false,
    });
    expect(await readProfile(b)).toEqual({
      general: null,
      attendees: true,
      olimpo: null,
    });
    expect(await readProfile(c)).toEqual({
      general: null,
      attendees: null,
      olimpo: null,
    });
    expect(await readProfile(d)).toBeNull();
  });

  it("D-10: solo quien se ocultó recibe community_olimpo = 0, quien se mostró y quien nunca eligió quedan en NULL", async () => {
    await runBackfill();

    expect((await readProfile(a))?.olimpo).toBe(false);
    expect((await readProfile(b))?.olimpo).toBeNull();
    expect((await readProfile(c))?.olimpo).toBeNull();
  });

  it("no pisa a quien ya había apagado el general después de la migración", async () => {
    // Un alumno que ya tiene el general decidido (por ejemplo lo prendió desde la
    // app nueva) no vuelve a ser tocado aunque la migración se reaplique.
    await app.db
      .update(schema.memberProfiles)
      .set({ communityGeneral: true, communityOlimpo: true })
      .where(
        and(
          tenantWhere(schema.memberProfiles, CTX),
          eq(schema.memberProfiles.userId, a),
        ),
      );

    await runBackfill();

    expect(await readProfile(a)).toEqual({
      general: true,
      attendees: false,
      olimpo: true,
    });
  });
});
