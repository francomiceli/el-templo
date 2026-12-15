/**
 * Migración 0391: cuentas de Instagram de las sedes de El Templo (sketch 062,
 * Franco 2026-12-15). Argentina → `eltemplomdp`, España → `eltemplobcn`, solo en
 * el tenant 1, sin pisar una cuenta ya cargada y nunca en las bases de test.
 *
 * Los guards sobre el texto del SQL son estáticos. El comportamiento se prueba en
 * vivo: el archivo tal cual no toca la base de test (guard de `DATABASE()`), y
 * los mismos UPDATE sin ese guard completan lo que corresponde. Al final se
 * devuelven las sedes como estaban: los tests de compartir esperan la columna
 * vacía hasta cargarla ellos.
 *
 * NO se corre en local (necesita MySQL): corre en CI.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import type { RowDataPacket } from "mysql2";
import { readFileSync } from "node:fs";
import path from "node:path";
import { splitSqlStatements } from "../../src/db/run-migrations";
import { createTestApp } from "../helpers";

const SQL_FILE = path.resolve(
  __dirname,
  "../../src/db/migrations/0391_branches_instagram_handle_el_templo.sql",
);
const TEST_DB_GUARD = "AND DATABASE() NOT LIKE 'eltemplo\\_test%'";

interface BranchRow extends RowDataPacket {
  id: number;
  tenantId: number;
  country: string;
  handle: string | null;
}

describe("Migración 0391 — cuentas de Instagram de El Templo", () => {
  let app: FastifyInstance;
  const sql = readFileSync(SQL_FILE, "utf8");

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  async function readBranches(): Promise<BranchRow[]> {
    const [rows] = (await app.dbPool.query(
      `SELECT /* tenant-safe: la prueba mira las sedes de TODOS los gimnasios para ver que la migracion solo toca El Templo */ id, tenant_id AS tenantId, country, instagram_handle AS handle
         FROM branches ORDER BY id`,
    )) as [BranchRow[], unknown];
    return rows;
  }

  it("el SQL no tiene `;` dentro de los comentarios", () => {
    const comments = sql
      .split("\n")
      .filter((line) => line.trimStart().startsWith("--"));
    expect(comments.length).toBeGreaterThan(0);
    for (const line of comments) {
      expect(line, `comentario con ';': ${line}`).not.toContain(";");
    }
  });

  it("son dos UPDATE de branches, del tenant 1, sin pisar cuentas y fuera de las bases de test", () => {
    const statements = splitSqlStatements(sql);
    expect(statements).toHaveLength(2);
    const [ar, es] = statements;
    expect(ar).toMatch(/SET `instagram_handle` = 'eltemplomdp'/);
    expect(ar).toMatch(/`country` = 'AR'/);
    expect(es).toMatch(/SET `instagram_handle` = 'eltemplobcn'/);
    expect(es).toMatch(/`country` = 'ES'/);
    for (const st of statements) {
      expect(st).toMatch(/^UPDATE `branches`/);
      expect(st).toMatch(/`tenant_id` = 1/);
      expect(st).toMatch(/`instagram_handle` IS NULL OR `instagram_handle` = ''/);
      expect(st).toContain(TEST_DB_GUARD);
      expect(st).not.toMatch(/\bINSERT\b|\bDELETE\b/i);
    }
  });

  it("en la base de test no cambia nada, y sin el guard completa Argentina y España del tenant 1 sin pisar una cuenta cargada", async () => {
    const before = await readBranches();
    const elTemplo = before.filter((b) => b.tenantId === 1);
    expect(elTemplo.length).toBeGreaterThan(1);
    const propia = elTemplo[0];
    const espana = elTemplo[1];

    try {
      await app.dbPool.query(
        "UPDATE branches SET instagram_handle = NULL WHERE tenant_id = 1",
      );
      await app.dbPool.query(
        "UPDATE branches SET instagram_handle = 'cuenta.propia', country = 'AR' WHERE tenant_id = 1 AND id = ?",
        [propia.id],
      );
      await app.dbPool.query(
        "UPDATE branches SET country = 'ES' WHERE tenant_id = 1 AND id = ?",
        [espana.id],
      );
      const snapshot = await readBranches();

      // El archivo tal cual: el guard de DATABASE() lo deja sin efecto en test.
      for (const st of splitSqlStatements(sql)) await app.dbPool.query(st);
      expect(await readBranches()).toEqual(snapshot);

      // Los mismos UPDATE sin el guard.
      for (const st of splitSqlStatements(sql)) {
        await app.dbPool.query(st.replace(TEST_DB_GUARD, ""));
      }
      const after = await readBranches();
      for (const b of after) {
        const prev = snapshot.find((s) => s.id === b.id);
        if (b.tenantId !== 1) {
          expect(b.handle, `sede ${b.id} de otro gimnasio`).toBe(prev?.handle);
        } else if (b.id === propia.id) {
          expect(b.handle).toBe("cuenta.propia");
        } else if (b.country === "ES") {
          expect(b.handle, `sede ${b.id}`).toBe("eltemplobcn");
        } else if (b.country === "AR") {
          expect(b.handle, `sede ${b.id}`).toBe("eltemplomdp");
        } else {
          expect(b.handle, `sede ${b.id}`).toBeNull();
        }
      }
      expect(after.find((b) => b.id === espana.id)?.handle).toBe("eltemplobcn");

      // Correrla otra vez no cambia nada (idempotente).
      for (const st of splitSqlStatements(sql)) {
        await app.dbPool.query(st.replace(TEST_DB_GUARD, ""));
      }
      expect(await readBranches()).toEqual(after);
    } finally {
      for (const b of before) {
        await app.dbPool.query(
          "UPDATE branches SET instagram_handle = ?, country = ? WHERE tenant_id = ? AND id = ?",
          [b.handle, b.country, b.tenantId, b.id],
        );
      }
    }
  });
});
