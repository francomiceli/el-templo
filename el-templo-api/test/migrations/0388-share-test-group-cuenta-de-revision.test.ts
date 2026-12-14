/**
 * Migración 0388: la cuenta de revisión de las tiendas entra sola al grupo de prueba de
 * compartir (`tenant_settings`, clave `share.test_group`). Pedido de Franco, 2026-12-14.
 *
 * La migración ya corrió al armar la base del worker, sin la cuenta (no existe en la base de
 * tests): ahí no hizo nada. Acá se crea la cuenta y se vuelve a correr la MISMA sentencia del
 * archivo, para probar cada caso contra MySQL de verdad. El id de la cuenta nunca se fija: sale
 * de `createTestMember`.
 */
import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import type { RowDataPacket } from "mysql2";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createTestApp, createTestMember } from "../helpers";
import {
  SHARE_TEST_GROUP_SETTING_KEY,
  isShareEnabledFor,
  parseShareAccess,
} from "../../src/modules/share/access";

const SQL_FILE = path.resolve(
  __dirname,
  "../../src/db/migrations/0388_share_test_group_cuenta_de_revision.sql",
);
const REVIEW_EMAIL = "review@eltemplo.org";
const TENANT_ID = 1;

interface SettingRow extends RowDataPacket {
  settingValue: string;
}

/** Las sentencias del archivo, sin los comentarios (igual que el runner: parte por `;`). */
function statements(): string[] {
  return readFileSync(SQL_FILE, "utf8")
    .split("\n")
    .filter((line) => !/^\s*--/.test(line))
    .join("\n")
    .split(";")
    .map((statement) => statement.trim())
    .filter((statement) => statement !== "");
}

describe("Migración 0388 — la cuenta de revisión en el grupo de prueba de compartir", () => {
  let app: FastifyInstance;
  let reviewId: number;
  let otherId: number;

  async function runMigration(): Promise<void> {
    for (const statement of statements()) {
      await app.dbPool.query(statement);
    }
  }

  async function storedValue(): Promise<string | null> {
    const [rows] = (await app.dbPool.query(
      "SELECT setting_value AS settingValue FROM tenant_settings WHERE tenant_id = ? AND setting_key = ?",
      [TENANT_ID, SHARE_TEST_GROUP_SETTING_KEY],
    )) as [SettingRow[], unknown];
    return rows[0]?.settingValue ?? null;
  }

  async function setStoredValue(value: string): Promise<void> {
    await app.dbPool.query(
      "INSERT INTO tenant_settings (tenant_id, setting_key, setting_value) VALUES (?, ?, ?)",
      [TENANT_ID, SHARE_TEST_GROUP_SETTING_KEY, value],
    );
  }

  async function clearSetting(): Promise<void> {
    await app.dbPool.query(
      "DELETE FROM tenant_settings WHERE tenant_id = ? AND setting_key = ?",
      [TENANT_ID, SHARE_TEST_GROUP_SETTING_KEY],
    );
  }

  /** Saca el mail de revisión de cualquier cuenta que lo tenga (de esta corrida o de una anterior). */
  async function releaseReviewEmail(): Promise<void> {
    await app.dbPool.query(
      "UPDATE users SET email = CONCAT('ex-review-', id, '@test.com') WHERE tenant_id = ? AND email = ?",
      [TENANT_ID, REVIEW_EMAIL],
    );
  }

  /** Lo que entiende el servidor del valor guardado. */
  function groupOf(value: string | null): number[] {
    if (value === null) return [];
    return parseShareAccess([
      { settingKey: SHARE_TEST_GROUP_SETTING_KEY, settingValue: value },
    ]).testUserIds;
  }

  beforeAll(async () => {
    app = await createTestApp();
    await releaseReviewEmail();
    reviewId = (await createTestMember(app, { email: REVIEW_EMAIL })).id;
    otherId = (await createTestMember(app)).id;
  });

  beforeEach(async () => {
    await clearSetting();
  });

  afterAll(async () => {
    await clearSetting();
    await releaseReviewEmail();
    await app.close();
  });

  it("el archivo trae una sola sentencia", () => {
    expect(statements()).toHaveLength(1);
  });

  it("sin lista previa: crea la lista con la cuenta de revisión", async () => {
    await runMigration();
    expect(groupOf(await storedValue())).toEqual([reviewId]);
  });

  it("con eso, el servidor deja compartir a la cuenta de revisión y no a otro alumno", async () => {
    await runMigration();
    const access = parseShareAccess([
      {
        settingKey: SHARE_TEST_GROUP_SETTING_KEY,
        settingValue: (await storedValue()) ?? "",
      },
    ]);
    expect(access.open).toBe(false);
    expect(isShareEnabledFor(access, reviewId)).toBe(true);
    expect(isShareEnabledFor(access, otherId)).toBe(false);
  });

  it("correrla dos veces no duplica ni cambia el valor", async () => {
    await runMigration();
    const first = await storedValue();
    await runMigration();
    expect(await storedValue()).toBe(first);
    expect(groupOf(first)).toEqual([reviewId]);
  });

  it("con una lista ya cargada: suma la cuenta y conserva a los que estaban", async () => {
    await setStoredValue(JSON.stringify([otherId]));
    await runMigration();
    expect(groupOf(await storedValue())).toEqual(
      [otherId, reviewId].sort((a, b) => a - b),
    );
  });

  it("si la cuenta ya estaba en la lista: no toca nada", async () => {
    const before = JSON.stringify([otherId, reviewId]);
    await setStoredValue(before);
    await runMigration();
    expect(await storedValue()).toBe(before);
  });

  it("con una lista vacía: queda la cuenta sola", async () => {
    await setStoredValue("[]");
    await runMigration();
    expect(groupOf(await storedValue())).toEqual([reviewId]);
  });

  it("con un valor que no es JSON: lo reemplaza por la lista con la cuenta", async () => {
    await setStoredValue("esto no es una lista");
    await runMigration();
    expect(groupOf(await storedValue())).toEqual([reviewId]);
  });

  it("con un JSON que no es una lista: lo reemplaza por la lista con la cuenta", async () => {
    await setStoredValue('{"ids":[1]}');
    await runMigration();
    expect(groupOf(await storedValue())).toEqual([reviewId]);
  });

  it("no prende «abrir a todos» ni crea otras claves", async () => {
    await runMigration();
    const [rows] = (await app.dbPool.query(
      "SELECT setting_key AS settingKey FROM tenant_settings WHERE tenant_id = ? AND setting_key LIKE 'share.%'",
      [TENANT_ID],
    )) as [Array<RowDataPacket & { settingKey: string }>, unknown];
    expect(rows.map((row) => row.settingKey)).toEqual([
      SHARE_TEST_GROUP_SETTING_KEY,
    ]);
  });

  it("si la cuenta no existe: no hace nada", async () => {
    await releaseReviewEmail();
    try {
      await runMigration();
      expect(await storedValue()).toBeNull();
    } finally {
      await app.dbPool.query(
        "UPDATE users SET email = ? WHERE tenant_id = ? AND id = ?",
        [REVIEW_EMAIL, TENANT_ID, reviewId],
      );
    }
  });

  it("una cuenta de staff con ese mail no entra al grupo (solo alumnos)", async () => {
    await app.dbPool.query(
      "UPDATE users SET role = 'coach' WHERE tenant_id = ? AND id = ?",
      [TENANT_ID, reviewId],
    );
    try {
      await runMigration();
      expect(await storedValue()).toBeNull();
    } finally {
      await app.dbPool.query(
        "UPDATE users SET role = 'member' WHERE tenant_id = ? AND id = ?",
        [TENANT_ID, reviewId],
      );
    }
  });

  it("guard estático: ningún comentario SQL contiene punto y coma", () => {
    const offenders = readFileSync(SQL_FILE, "utf8")
      .split("\n")
      .filter((line) => /^\s*--/.test(line) && line.includes(";"));
    expect(offenders).toEqual([]);
  });

  it("guard estático: busca por mail y nunca por un id fijo", () => {
    const sql = statements().join("\n");
    expect(sql).toContain(`'${REVIEW_EMAIL}'`);
    expect(sql).toContain("'share.test_group'");
    expect(sql).not.toMatch(/`id`\s*=\s*\d+/);
    expect(sql).not.toMatch(/\[\d+\]/);
  });
});
