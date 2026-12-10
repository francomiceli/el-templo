/**
 * Fase 224 Plan 03: migración 0386 (`invitations.piece_kind` y
 * `invitations.piece_ref`; D-03, la pieza que trajo al invitado).
 *
 * El esquema se consulta vivo (INFORMATION_SCHEMA de la base del worker). Los
 * guards sobre el texto del SQL son estáticos: la migración no lleva datos y no
 * puede tener `;` en sus comentarios (el runner parte por `;` antes de quitarlos).
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import type { RowDataPacket } from "mysql2";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createTestApp } from "../helpers";

const MIGRATIONS_DIR = path.resolve(__dirname, "../../src/db/migrations");
const SQL_FILE = path.join(MIGRATIONS_DIR, "0386_invitations_piece.sql");

interface ColumnInfoRow extends RowDataPacket {
  columnName: string;
  columnType: string;
  isNullable: string;
  columnDefault: string | null;
}

describe("Migración 0386 — invitations.piece_kind y piece_ref", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  async function pieceColumns(): Promise<Map<string, ColumnInfoRow>> {
    const [rows] = (await app.dbPool.query(
      `SELECT COLUMN_NAME AS columnName, COLUMN_TYPE AS columnType,
              IS_NULLABLE AS isNullable, COLUMN_DEFAULT AS columnDefault
         FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'invitations'
          AND COLUMN_NAME IN ('piece_kind', 'piece_ref')`,
    )) as [ColumnInfoRow[], unknown];
    return new Map(rows.map((r) => [r.columnName, r]));
  }

  it("las dos columnas existen", async () => {
    const found = await pieceColumns();
    expect(Array.from(found.keys()).sort()).toEqual([
      "piece_kind",
      "piece_ref",
    ]);
  });

  it("piece_kind es varchar(20) y admite NULL", async () => {
    const col = (await pieceColumns()).get("piece_kind");
    expect(col?.columnType).toBe("varchar(20)");
    expect(col?.isNullable).toBe("YES");
    expect(col?.columnDefault).toBeNull();
  });

  it("piece_ref es int y admite NULL", async () => {
    const col = (await pieceColumns()).get("piece_ref");
    expect(col?.columnType).toBe("int");
    expect(col?.isNullable).toBe("YES");
    expect(col?.columnDefault).toBeNull();
  });

  it("guard estatico: ningun comentario SQL contiene punto y coma", () => {
    const source = readFileSync(SQL_FILE, "utf8");
    const offenders = source
      .split("\n")
      .filter((line) => /^\s*--/.test(line) && line.includes(";"));
    expect(offenders).toEqual([]);
  });

  it("guard estatico: la migracion no lleva datos y las columnas no son NOT NULL", () => {
    const source = readFileSync(SQL_FILE, "utf8");
    expect(source).not.toMatch(/^\s*(INSERT|UPDATE|DELETE)\b/im);
    expect(source).not.toMatch(/NOT NULL/i);
    expect(source).toContain("ALTER TABLE `invitations`");
  });
});
