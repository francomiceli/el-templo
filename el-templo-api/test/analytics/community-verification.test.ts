/**
 * Fase 231 (plan 07) — verificación independiente de los números de Comunidad (P-07, T-03).
 *
 * Dos implementaciones escritas por separado desde las mismas definiciones: el
 * servicio (que responde `/community/numbers`) y los archivos SQL de
 * `src/db/scripts/community_verification`. Acá corren sobre la misma base de
 * tests y tienen que dar lo mismo.
 *
 * Primero se afirman los mínimos de los datos de prueba: cero diferencias sobre
 * datos vacíos no prueba nada. Después se compara.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import type { RowDataPacket } from "mysql2";
import { cleanAllTestData, createTestApp } from "../helpers";
import { ownerToken } from "../encuentros/_fixtures";
import { limpiarSegundoGimnasio } from "../fixtures/second-tenant";
import type { CommunityNumbers } from "../../src/modules/analytics/community-types";
import { cleanupCommunity, getNumbers } from "./_community-fixtures";
import {
  VERIFICATION_SEED,
  planCounts,
  planDataset,
  seedDataset,
  type VerificationDataset,
} from "./_community-verification-dataset";

const MIN_PEOPLE = 30;

let app: FastifyInstance;
let token: string;
let data: VerificationDataset;
let argentina: CommunityNumbers;

beforeAll(async () => {
  app = await createTestApp();
  await cleanAllTestData(app);
  token = await ownerToken(app);
  data = await seedDataset(app);
  const res = await getNumbers(app, token, {
    country: "AR",
    quincena: data.cur.start,
  });
  expect(res.status).toBe(200);
  argentina = res.body;
}, 480000);

afterAll(async () => {
  await cleanAllTestData(app);
  await limpiarSegundoGimnasio(app);
  await cleanupCommunity(app);
  await app.close();
});

async function countRows(table: string): Promise<number> {
  const [rows] = await app.dbPool.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS n FROM ${table} WHERE tenant_id = 1`,
  );
  return Number(rows[0].n);
}

describe("datos de prueba de la verificación (plan 07, tarea 2)", () => {
  it("dos siembras con la misma semilla dan las mismas cantidades, y otra semilla da otras", () => {
    const first = planDataset(VERIFICATION_SEED);
    const second = planDataset(VERIFICATION_SEED);
    expect(planCounts(second)).toEqual(planCounts(first));
    expect(second).toEqual(first);
    expect(planDataset(VERIFICATION_SEED + 1)).not.toEqual(first);
  });

  it("la base tiene lo que dice el plan", async () => {
    const counts = planCounts(data.plan);
    expect(await countRows("attendance")).toBe(counts.visits);
    expect(await countRows("aura_gifts")).toBe(counts.gifts);
    expect(await countRows("member_logins")).toBe(counts.logins);
    expect(await countRows("community_list_opens")).toBe(counts.lists);
    expect(counts.persons).toBeGreaterThanOrEqual(150);
    expect(counts.visits).toBeGreaterThan(500);
  });

  it("la respuesta de Argentina tiene al menos 30 personas que dan y 30 que miran en cada quincena", () => {
    const gives = argentina.groups.items.find((item) => item.key === "gives");
    const watches = argentina.groups.items.find(
      (item) => item.key === "watches",
    );
    expect(gives?.current.numerator).toBeGreaterThanOrEqual(MIN_PEOPLE);
    expect(gives?.previous.numerator).toBeGreaterThanOrEqual(MIN_PEOPLE);
    expect(watches?.current.numerator).toBeGreaterThanOrEqual(MIN_PEOPLE);
    expect(watches?.previous.numerator).toBeGreaterThanOrEqual(MIN_PEOPLE);
  });

  it("las cuatro filas de a un paso, las 16 celdas de movimiento y las filas medidas de la vuelta tienen al menos un caso", () => {
    expect(argentina.near.rows.map((row) => row.key).sort()).toEqual(
      ["accepted", "declined", "unanswered", "watchers"].sort(),
    );
    for (const row of argentina.near.rows) {
      expect(row.current, `near.${row.key}.current`).toBeGreaterThan(0);
      expect(row.previous, `near.${row.key}.previous`).toBeGreaterThan(0);
    }

    expect(argentina.movement.rows).toHaveLength(4);
    for (const row of argentina.movement.rows) {
      expect(row.cells).toHaveLength(4);
      for (const cell of row.cells) {
        expect(cell.count, `move.${row.key}.${cell.key}`).toBeGreaterThan(0);
      }
    }

    const measured = argentina.comeback.rows.filter((row) => row.measured);
    expect(measured.map((row) => row.key).sort()).toEqual(["gift", "list"]);
    for (const row of measured) {
      if (!row.measured) continue;
      for (const part of [row.current, row.previous, row.dropped]) {
        expect(part.denominator, `${row.key} denominador`).toBeGreaterThan(0);
        expect(part.numerator, `${row.key} numerador`).toBeGreaterThan(0);
      }
      expect(row.current.numerator).toBeLessThan(row.current.denominator);
    }
  });

  it("hay una sede de España con gente, una sede sin nadie y huecos declarados para el plan 08", async () => {
    const spain = await getNumbers(app, token, {
      country: "ES",
      quincena: data.cur.start,
    });
    expect(spain.status).toBe(200);
    expect(spain.body.groups.attended.current).toBeGreaterThan(0);
    const empty = await getNumbers(app, token, {
      country: "AR",
      branchId: data.branches.V.id,
      quincena: data.cur.start,
    });
    expect(empty.status).toBe(200);
    expect(empty.body.groups.attended.current).toBe(0);
    expect(data.gaps.length).toBeGreaterThan(0);
  });
});
