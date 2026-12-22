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
import { readFileSync } from "node:fs";
import path from "node:path";
import type { FastifyInstance } from "fastify";
import type { RowDataPacket } from "mysql2";
import { and, eq } from "drizzle-orm";
import * as schema from "../../src/db/schema";
import { tenantValues, tenantWhere } from "../../src/modules/shared/tenant";
import { cleanAllTestData, createTestApp } from "../helpers";
import { ownerToken } from "../encuentros/_fixtures";
import { limpiarSegundoGimnasio } from "../fixtures/second-tenant";
import type { CommunityNumbers } from "../../src/modules/analytics/community-types";
import {
  COM_CTX,
  cleanupCommunity,
  getNumbers,
  type ComQuery,
} from "./_community-fixtures";
import {
  PENDING_BLOCKS,
  PERSONAS_FILE,
  VERIFICATION_DIR,
  VERIFICATION_FILES,
  compareNumbers,
  flattenNumbers,
  formatDiff,
  renderPersonas,
  renderSql,
  rowsToMap,
  type NumberMap,
} from "../../src/db/scripts/community_verification/compare-lib";
import {
  paramsFromResponse,
  verifyResponse,
} from "../../src/db/scripts/community_verification/compare";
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

  it("hay una sede de España con gente, una sede sin nadie y ningún hueco por sembrar", async () => {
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
    expect(data.gaps).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Tarea 3: las cuatro consultas contra el servicio
// ---------------------------------------------------------------------------

/** Corre una consulta armada contra la base de tests y la pasa a `clave -> número`. */
async function runSql(sql: string): Promise<NumberMap> {
  const [rows] = await app.dbPool.query<RowDataPacket[]>(sql);
  return rowsToMap(rows as { clave: unknown; valor: unknown }[]);
}

/** Bloques (primer tramo de la ruta) de un conjunto de claves. */
function blocksOf(keys: Iterable<string>): string[] {
  return [...new Set([...keys].map((key) => key.split(".")[0]))].sort();
}

/** Pide la respuesta, corre los archivos del repo y devuelve lo comparado. */
async function compareScope(query: ComQuery) {
  const res = await getNumbers(app, token, query);
  expect(res.status).toBe(200);
  const result = await verifyResponse(res.body, runSql);
  return { res, result };
}

describe("cero diferencias entre el servicio y las consultas (plan 07, tarea 3)", () => {
  it("Argentina completa", async () => {
    const { res, result } = await compareScope({
      country: "AR",
      quincena: data.cur.start,
    });

    expect(result.diffs.map(formatDiff)).toEqual([]);
    expect(result.compared).toBeGreaterThanOrEqual(70);
    expect(result.controls).toBeGreaterThan(0);
    // Todo bloque con números está comparado o declarado pendiente, no callado.
    const flat = flattenNumbers(res.body);
    const pendingBlocks = new Set(
      result.pending.map((key) => key.split(".")[0]),
    );
    expect(
      [...pendingBlocks].every((block) => PENDING_BLOCKS.includes(block)),
    ).toBe(true);
    expect(blocksOf(flat.keys()).filter((b) => !pendingBlocks.has(b))).toEqual([
      "comeback",
      "cuts",
      "groups",
      "movement",
      "near",
      "traits",
    ]);
    expect(result.pending.length).toBeGreaterThan(0);
  });

  it("una sede de Argentina", async () => {
    const { result } = await compareScope({
      branchId: data.branches.A.id,
      quincena: data.cur.start,
    });

    expect(result.diffs.map(formatDiff)).toEqual([]);
    expect(result.compared).toBeGreaterThan(50);
  });

  it("España", async () => {
    const { res, result } = await compareScope({
      country: "ES",
      quincena: data.cur.start,
    });

    expect(res.body.groups.attended.current).toBeGreaterThan(0);
    expect(result.diffs.map(formatDiff)).toEqual([]);
    expect(result.compared).toBeGreaterThan(50);
  });

  it("una sede sin nadie: todo en cero y sin diferencias", async () => {
    const { res, result } = await compareScope({
      branchId: data.branches.V.id,
      quincena: data.cur.start,
    });

    expect(res.body.groups.attended.current).toBe(0);
    expect(result.diffs.map(formatDiff)).toEqual([]);
    expect(result.compared).toBeGreaterThan(30);
  });

  it("la quincena anterior como elegida, cuando está entre las opciones", async (ctx) => {
    const older = argentina.options[1];
    if (older === undefined) {
      ctx.skip();
      return;
    }
    const { res, result } = await compareScope({
      country: "AR",
      quincena: older.start,
    });

    expect(res.body.quincena.start).toBe(older.start);
    expect(result.diffs.map(formatDiff)).toEqual([]);
    expect(result.compared).toBeGreaterThan(100);
  });

  it("mutación: mover un solo regalo de fecha entre la respuesta y la consulta produce una diferencia", async () => {
    const res = await getNumbers(app, token, {
      country: "AR",
      quincena: data.cur.start,
    });
    const from = data.cur.start;
    const to = data.cur.end;
    const [found] = await app.dbPool.query<RowDataPacket[]>(
      `SELECT g.id FROM aura_gifts g
       WHERE g.tenant_id = 1 AND g.giver_kind = 'alumno' AND g.aura_gift_status = 'vigente'
         AND g.session_date BETWEEN ? AND ?
         AND g.giver_user_id IN (
           SELECT x.giver_user_id FROM aura_gifts x
           WHERE x.tenant_id = 1 AND x.giver_kind = 'alumno' AND x.aura_gift_status = 'vigente'
             AND x.session_date BETWEEN ? AND ?
           GROUP BY x.giver_user_id HAVING COUNT(*) = 1)
       LIMIT 1`,
      [from, to, from, to],
    );
    expect(found).toHaveLength(1);
    const giftId = Number(found[0].id);

    await app.dbPool.query(
      "UPDATE aura_gifts SET session_date = DATE_ADD(session_date, INTERVAL 30 DAY) WHERE tenant_id = 1 AND id = ?",
      [giftId],
    );
    try {
      const result = await verifyResponse(res.body, runSql);
      expect(result.diffs.length).toBeGreaterThan(0);
      expect(result.diffs.map((d) => d.key)).toContain(
        "groups.items.gives.current.numerator",
      );
    } finally {
      await app.dbPool.query(
        "UPDATE aura_gifts SET session_date = DATE_SUB(session_date, INTERVAL 30 DAY) WHERE tenant_id = 1 AND id = ?",
        [giftId],
      );
    }
    const again = await verifyResponse(res.body, runSql);
    expect(again.diffs.map(formatDiff)).toEqual([]);
  });

  it("paramsFromResponse toma quincena, sede y país del JSON", async () => {
    const res = await getNumbers(app, token, {
      branchId: data.branches.A.id,
      quincena: data.cur.start,
    });
    expect(paramsFromResponse(res.body)).toMatchObject({
      start: data.cur.start,
      branchId: data.branches.A.id,
    });
    const all = paramsFromResponse(argentina);
    expect(all).toEqual({ start: data.cur.start, branchId: 0, country: "AR" });
  });
});

// ---------------------------------------------------------------------------
// Plan 08, tarea 1: rasgos y cortes
// ---------------------------------------------------------------------------

describe("rasgos y cortes (plan 08, tarea 1)", () => {
  /** Todas las filas de cortes de la respuesta, con la dimensión. */
  function cutRows(body: CommunityNumbers) {
    return body.cuts.dimensions.flatMap((dimension) =>
      dimension.rows.map((row) => ({ dimension: dimension.key, row })),
    );
  }

  it("los datos tienen rasgos que se sostienen y rasgos que no, un corte con menos de 30 y gente excluida por falta de franja", () => {
    const codes = argentina.traits.rows.map((row) => row.mark.code);
    expect(argentina.traits.rows.map((row) => row.key).sort()).toEqual(
      [
        "accepted",
        "app_8_days",
        "habitual_3",
        "photo",
        "push",
        "received_coach",
        "received_peer",
        "same_time",
      ].sort(),
    );
    expect(codes).toContain("sustained");
    expect(codes).toContain("not_sustained");
    // quienes dan: los dos grupos tienen al menos 30 en las dos quincenas
    expect(argentina.traits.gives.current).toBeGreaterThanOrEqual(MIN_PEOPLE);
    expect(argentina.traits.gives.previous).toBeGreaterThanOrEqual(MIN_PEOPLE);
    expect(argentina.traits.watches.current).toBeGreaterThanOrEqual(MIN_PEOPLE);
    expect(argentina.traits.watches.previous).toBeGreaterThanOrEqual(
      MIN_PEOPLE,
    );

    const cuts = cutRows(argentina);
    expect(cuts.some(({ row }) => row.few)).toBe(true);
    expect(
      cuts.some(({ row }) => !row.few && row.current.comparison !== null),
    ).toBe(true);
    const excludedInTraits = argentina.traits.rows.some(
      (row) => row.current.excluded > 0 && row.previous.excluded > 0,
    );
    const excludedInCuts = cuts.some(
      ({ row }) => (row.current.comparison?.excluded ?? 0) > 0,
    );
    expect(excludedInTraits).toBe(true);
    expect(excludedInCuts).toBe(true);
  });

  it("hay al menos una persona en cada fila de plan y de teléfono, y las cuatro dimensiones", () => {
    const rows = cutRows(argentina);
    const keysOf = (dimension: string): string[] =>
      rows.filter((r) => r.dimension === dimension).map((r) => r.row.key);
    expect(argentina.cuts.dimensions.map((d) => d.key).sort()).toEqual([
      "branch",
      "plan",
      "platform",
      "tenure",
    ]);
    expect(keysOf("plan").sort()).toEqual(
      [
        "3to4m",
        "6m_plus",
        "bonus",
        "monthly",
        "none",
        "trial",
        "wellhub",
      ].sort(),
    );
    expect(keysOf("platform").sort()).toEqual(
      ["android", "ios", "unknown", "web"].sort(),
    );
    expect(keysOf("tenure").sort()).toEqual(
      ["1to3m", "3to12m", "gt12m", "lt1m"].sort(),
    );
    for (const { dimension, row } of rows) {
      expect(row.current.total, `${dimension}.${row.key}`).toBeGreaterThan(0);
    }
  });

  const scopes: { name: string; query: () => ComQuery }[] = [
    {
      name: "Argentina",
      query: () => ({ country: "AR", quincena: data.cur.start }),
    },
    {
      name: "una sede",
      query: () => ({ branchId: data.branches.A.id, quincena: data.cur.start }),
    },
    {
      name: "España",
      query: () => ({ country: "ES", quincena: data.cur.start }),
    },
  ];
  for (const scope of scopes) {
    it(`cero diferencias en traits y cuts, con marcas y few: ${scope.name}`, async () => {
      const { res, result } = await compareScope(scope.query());

      expect(result.diffs.map(formatDiff)).toEqual([]);
      const flat = flattenNumbers(res.body);
      const covered = [...flat.keys()].filter(
        (key) => key.startsWith("traits.") || key.startsWith("cuts."),
      );
      expect(covered.length, scope.name).toBeGreaterThan(40);
      // marcas y few se recalcularon con los tamaños de la consulta
      expect(result.recalculated, scope.name).toBeGreaterThan(0);
    });
  }

  it("con una sede elegida la consulta no trae la dimensión de sede, y sin sede sí", async () => {
    const one = await runSql(
      renderSql("06_cortes.sql", {
        start: data.cur.start,
        branchId: data.branches.A.id,
        country: "AR",
      }),
    );
    const all = await runSql(
      renderSql("06_cortes.sql", {
        start: data.cur.start,
        branchId: 0,
        country: "AR",
      }),
    );
    expect([...one.keys()].some((k) => k.includes(".dimensions.branch."))).toBe(
      false,
    );
    expect([...all.keys()].some((k) => k.includes(".dimensions.branch."))).toBe(
      true,
    );
  });

  it("un corte con pocos no trae comparison pero sí los tamaños de las dos quincenas", async () => {
    const rows = await runSql(
      renderSql("06_cortes.sql", {
        start: data.cur.start,
        branchId: 0,
        country: "AR",
      }),
    );
    const few = cutRows(argentina).find(({ row }) => row.few);
    expect(few).toBeDefined();
    if (few === undefined) return;
    const base = `cuts.dimensions.${few.dimension}.rows.${few.row.key}`;
    for (const period of ["current", "previous"]) {
      expect(rows.has(`${base}.${period}.comparison.difference`)).toBe(false);
      expect(rows.has(`tam.${base}.${period}.group`)).toBe(true);
      expect(rows.has(`tam.${base}.${period}.rest`)).toBe(true);
    }
    expect(few.row.current.comparison).toBeNull();
    expect(few.row.previous.comparison).toBeNull();
  });

  it("un rasgo o un corte cambiado a mano en la respuesta produce una diferencia", async () => {
    const edited: CommunityNumbers = JSON.parse(JSON.stringify(argentina));
    edited.traits.rows[0].current.group.numerator += 1;
    edited.traits.rows[1].mark = { code: "few", label: "Son muy pocos" };
    const row = edited.cuts.dimensions[0].rows[0];
    row.current.total += 1;
    const result = await verifyResponse(edited, runSql);
    const keys = result.diffs.map((d) => d.key);
    expect(keys).toContain(
      `traits.rows.${edited.traits.rows[0].key}.current.group.numerator`,
    );
    expect(keys).toContain(`traits.rows.${edited.traits.rows[1].key}.mark`);
    expect(keys).toContain(
      `cuts.dimensions.${edited.cuts.dimensions[0].key}.rows.${row.key}.current.total`,
    );
  });
});

// ---------------------------------------------------------------------------
// La tabla de zonas
// ---------------------------------------------------------------------------

/** Corrimiento en horas de `tz` en el instante UTC `iso` ("YYYY-MM-DD HH:MM:SS"), según el motor de zonas de JavaScript. */
function jsOffsetHours(tz: string, iso: string): number {
  const at = new Date(`${iso.replace(" ", "T")}Z`);
  const wall = at.toLocaleString("sv-SE", { timeZone: tz, hourCycle: "h23" });
  const asUtc = new Date(`${wall.replace(" ", "T")}Z`);
  return (asUtc.getTime() - at.getTime()) / 3_600_000;
}

function shiftSeconds(iso: string, seconds: number): string {
  const moved = new Date(
    new Date(`${iso.replace(" ", "T")}Z`).getTime() + seconds * 1000,
  );
  return moved.toISOString().slice(0, 19).replace("T", " ");
}

describe("tabla de zonas de las consultas (D-20)", () => {
  interface Tramo {
    nombre: string;
    desde: string;
    hasta: string;
    horas: number;
  }
  let tramos: Tramo[];

  async function tablaDeZonas(): Promise<Tramo[]> {
    const personas = renderPersonas({
      start: data.cur.start,
      branchId: 0,
      country: "AR",
    });
    const [rows] = await app.dbPool.query<RowDataPacket[]>(
      `WITH ${personas}
       SELECT z.nombre, DATE_FORMAT(z.desde_utc, '%Y-%m-%d %H:%i:%s') AS desde,
              DATE_FORMAT(z.hasta_utc, '%Y-%m-%d %H:%i:%s') AS hasta, z.horas
       FROM zonas z ORDER BY z.nombre, z.desde_utc`,
    );
    return rows.map((row) => ({
      nombre: String(row.nombre),
      desde: String(row.desde),
      hasta: String(row.hasta),
      horas: Number(row.horas),
    }));
  }

  beforeAll(async () => {
    tramos = await tablaDeZonas();
  });

  it("cada tramo tiene el corrimiento que da toLocaleString, justo antes y justo después de cada cambio", () => {
    expect(tramos.length).toBeGreaterThan(5);
    for (const tramo of tramos) {
      for (const instante of [
        tramo.desde,
        shiftSeconds(tramo.desde, 1),
        shiftSeconds(tramo.hasta, -1),
      ]) {
        expect(
          jsOffsetHours(tramo.nombre, instante),
          `${tramo.nombre} ${instante}`,
        ).toBe(tramo.horas);
      }
    }
    const madrid = tramos.filter((t) => t.nombre === "Europe/Madrid");
    expect(madrid.length).toBeGreaterThanOrEqual(8);
    madrid.slice(0, -1).forEach((tramo, i) => {
      const next = madrid[i + 1];
      // sin huecos ni solapes, y el cambio de corrimiento ocurre exactamente en el borde
      expect(tramo.hasta).toBe(next.desde);
      expect(
        jsOffsetHours("Europe/Madrid", shiftSeconds(tramo.hasta, -1)),
      ).toBe(tramo.horas);
      expect(jsOffsetHours("Europe/Madrid", tramo.hasta)).toBe(next.horas);
      expect(next.horas).not.toBe(tramo.horas);
    });
  });

  it("llega hasta octubre de 2028 y cada instante tiene un solo tramo en la consulta", async () => {
    for (const nombre of ["Europe/Madrid", "America/Argentina/Buenos_Aires"]) {
      const own = tramos.filter((t) => t.nombre === nombre);
      expect(own[own.length - 1].hasta >= "2028-10-01").toBe(true);
    }
    const personas = renderPersonas({
      start: data.cur.start,
      branchId: 0,
      country: "AR",
    });
    for (const tramo of tramos.filter((t) => t.nombre === "Europe/Madrid")) {
      const last =
        tramo === tramos.filter((t) => t.nombre === "Europe/Madrid").at(-1);
      for (const instante of last
        ? [shiftSeconds(tramo.hasta, -1)]
        : [shiftSeconds(tramo.hasta, -1), tramo.hasta]) {
        const [rows] = await app.dbPool.query<RowDataPacket[]>(
          `WITH ${personas}
           SELECT z.horas FROM zonas z
           WHERE z.nombre = 'Europe/Madrid'
             AND TIMESTAMP(?) >= z.desde_utc AND TIMESTAMP(?) < z.hasta_utc`,
          [instante, instante],
        );
        expect(rows, `Madrid ${instante}`).toHaveLength(1);
        expect(Number(rows[0].horas)).toBe(
          jsOffsetHours("Europe/Madrid", instante),
        );
      }
    }
  });

  it("una sede con una zona que la tabla no conoce da control.sedes_sin_zona mayor que 0 y el comparador falla", async () => {
    const [row] = await app.db
      .insert(schema.branches)
      .values(
        tenantValues(COM_CTX, {
          name: `Zona rara ${Date.now().toString(36)}`,
          code: `Z${Date.now().toString(36)}`.slice(0, 20),
          country: "AR",
          timezone: "Asia/Tokyo",
          isVirtual: false,
        }),
      )
      .$returningId();
    try {
      const rows = await runSql(
        renderSql("01_grupos.sql", {
          start: data.cur.start,
          branchId: 0,
          country: "AR",
        }),
      );
      expect(rows.get("control.sedes_sin_zona")).toBeGreaterThan(0);
      const flat = flattenNumbers(argentina);
      const result = compareNumbers(flat, rows, { pending: PENDING_BLOCKS });
      expect(result.diffs.map((d) => d.kind)).toContain("control");
      // el servicio no se entera: el resto coincide, la diferencia es solo el control
      expect(
        result.diffs.filter((d) => d.kind === "control").map((d) => d.key),
      ).toEqual(["control.sedes_sin_zona"]);
    } finally {
      await app.db
        .delete(schema.branches)
        .where(
          and(
            tenantWhere(schema.branches, COM_CTX),
            eq(schema.branches.id, row.id),
          ),
        );
    }
    const clean = await runSql(
      renderSql("01_grupos.sql", {
        start: data.cur.start,
        branchId: 0,
        country: "AR",
      }),
    );
    expect(clean.get("control.sedes_sin_zona")).toBe(0);
    expect(clean.get("control.zonas_vencidas")).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Los archivos SQL
// ---------------------------------------------------------------------------

/** Código de un archivo, sin los comentarios `--`. */
function codeOf(text: string): string {
  return text
    .split("\n")
    .map((line) => {
      const at = line.indexOf("--");
      return at === -1 ? line : line.slice(0, at);
    })
    .join("\n");
}

function commentsOf(text: string): string[] {
  return text
    .split("\n")
    .filter((line) => line.includes("--"))
    .map((line) => line.slice(line.indexOf("--")));
}

const PHYSICAL_TABLES = [
  "aura_gifts",
  "attendance",
  "branches",
  "community_list_opens",
  "device_tokens",
  "member_logins",
  "member_photos",
  "member_profiles",
  "schedules",
  "subscription_plans",
  "subscriptions",
  "users",
];
const FORBIDDEN =
  /\b(insert|update|delete|replace|alter|drop|create|truncate|grant|revoke|call|set|into|load|outfile|lock|rename)\b/i;

describe("los archivos SQL de la verificación", () => {
  const params = { start: "2026-12-07", branchId: 0, country: "AR" };
  const read = (name: string): string =>
    readFileSync(path.join(VERIFICATION_DIR, name), "utf8");

  it("cada consulta es un único SELECT de solo lectura, sin punto y coma en comentarios", () => {
    for (const name of VERIFICATION_FILES) {
      const raw = read(name);
      const code = codeOf(renderSql(name, params));
      expect(raw, name).not.toContain("/*");
      expect(
        commentsOf(renderSql(name, params)).filter((c) => c.includes(";")),
        name,
      ).toEqual([]);
      expect(code.match(/;/g), name).toHaveLength(1);
      expect(code.trim().endsWith(";"), name).toBe(true);
      expect(/^\s*WITH\b/i.test(code), name).toBe(true);
      expect(code, name).not.toMatch(FORBIDDEN);
      expect(code, name).not.toMatch(/convert_tz/i);
      // la división de enteros da pocos decimales: toda línea con una división pasa antes
      // por un decimal (1e0) o divide por uno (1e1)
      for (const line of code.replace(/'[^']*'/g, "''").split("\n")) {
        if (line.includes("/")) {
          expect(line, `${name}: división sin 1e0 ni 1e1`).toMatch(
            /\d+e[01]\b/,
          );
        }
      }
      expect(raw, name).toContain("SOLO LECTURA");
      expect(raw, name).toMatch(/fase 231/i);
    }
    const base = read(PERSONAS_FILE);
    expect(base).not.toContain("/*");
    expect(codeOf(base)).not.toContain(";");
    expect(commentsOf(base).filter((c) => c.includes(";"))).toEqual([]);
    expect(codeOf(base)).not.toMatch(FORBIDDEN);
    expect(codeOf(base)).not.toMatch(/convert_tz/i);
  });

  it("toda tabla de la base lleva tenant_id = 1 literal con su alias", () => {
    for (const name of VERIFICATION_FILES) {
      const code = codeOf(renderSql(name, params));
      const ctes = new Set(
        [
          ...code.matchAll(/(?:^|,|\bWITH)\s*([a-z_][a-z0-9_]*)\s+AS\s*\(/gi),
        ].map((m) => m[1].toLowerCase()),
      );
      const refs = [
        ...code.matchAll(
          /\b(?:FROM|JOIN)\s+([a-z_][a-z0-9_]*)(?:\s+(?:AS\s+)?([a-z_][a-z0-9_]*))?/gi,
        ),
      ]
        .map((m) => ({ table: m[1].toLowerCase(), alias: m[2] }))
        .filter((ref) => !ctes.has(ref.table));
      expect(refs.length, name).toBeGreaterThan(5);
      const seen = new Set<string>();
      for (const ref of refs) {
        expect(PHYSICAL_TABLES, `${name}: ${ref.table}`).toContain(ref.table);
        expect(ref.alias, `${name}: ${ref.table} sin alias`).toBeTruthy();
        seen.add(ref.table);
      }
      for (const alias of new Set(refs.map((r) => r.alias))) {
        const wanted = refs.filter((r) => r.alias === alias).length;
        const found =
          code.match(new RegExp(`\\b${alias}\\.tenant_id = 1\\b`, "g")) ?? [];
        expect(
          found.length,
          `${name}: ${alias}.tenant_id = 1`,
        ).toBeGreaterThanOrEqual(wanted);
      }
      expect(seen.has("attendance"), name).toBe(true);
    }
  });

  it("los .sql del repo corren completos: dos columnas y ninguna clave repetida", async () => {
    for (const name of VERIFICATION_FILES) {
      const [rows, fields] = await app.dbPool.query<RowDataPacket[]>(
        renderSql(name, { start: data.cur.start, branchId: 0, country: "AR" }),
      );
      expect(
        fields.map((f) => f.name),
        name,
      ).toEqual(["clave", "valor"]);
      expect(rows.length, name).toBeGreaterThan(5);
      expect(
        () => rowsToMap(rows as { clave: unknown; valor: unknown }[]),
        name,
      ).not.toThrow();
    }
  });
});
