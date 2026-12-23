/**
 * Fase 231 (plan 06, tarea 1) — embudo de compartir por tipo de pieza (B-5).
 *
 * Contra MySQL real. Cada regla se prueba en su propia sede, con la gente de
 * ese caso, y se lee por `branchId`: los conteos se escriben a mano a partir de
 * la siembra, nunca con el código que se prueba. Ninguna fecha ni id fijo: las
 * quincenas salen de `periodsFor`.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import { cleanAllTestData, createTestApp } from "../helpers";
import { ownerToken } from "../encuentros/_fixtures";
import { addDays } from "../../src/modules/shared/date-utils";
import {
  SHARE_SINCE,
  UNMEASURED,
} from "../../src/modules/analytics/community-unmeasured";
import type {
  Quincena,
  ShareFunnelBlock,
  StepValue,
} from "../../src/modules/analytics/community-types";
import {
  assertPctHasBase,
  cleanupCommunity,
  dayInQuincena,
  expectHttpMatchesService,
  getNumbers,
  instant,
  periodsFor,
  seedBranch,
  seedClass,
  seedPerson,
  seedSharePiece,
  seedVisit,
  type ComBranch,
  type ComPerson,
} from "./_community-fixtures";

const TZ = "America/Argentina/Buenos_Aires";
const AR = "AR" as const;

type Kind = "week" | "achievement" | "month" | "year" | "invite";
type Step = "saw" | "opened" | "shared";

let app: FastifyInstance;
let token: string;
let cur: Quincena;
let prev: Quincena;

const D = (offset: number, quincena: Quincena = cur): string =>
  dayInQuincena(quincena, offset);
const at = (day: string, hhmm = "10:00"): Date => instant(day, hhmm, TZ);

/** Una sede propia: cada caso cuenta solo a su gente. */
async function scene(): Promise<{
  branch: ComBranch;
  person: () => Promise<ComPerson>;
}> {
  const branch = await seedBranch(app, { tz: TZ });
  return {
    branch,
    person: () => seedPerson(app, { branchId: branch.id }),
  };
}

async function shareOf(branch: ComBranch): Promise<ShareFunnelBlock> {
  const res = await getNumbers(app, token, {
    country: AR,
    branchId: branch.id,
  });
  expect(res.status, res.raw).toBe(200);
  return res.body.shareFunnel;
}

/** El valor medido de un paso; falla si el paso no se mide. */
function valueOf(block: ShareFunnelBlock, kind: Kind, step: Step): StepValue {
  const found = block.rows
    .find((row) => row.key === kind)
    ?.steps.find((candidate) => candidate.key === step);
  if (found === undefined) throw new Error(`falta ${kind}.${step}`);
  if (found.measured !== true) throw new Error(`${kind}.${step} sin medir`);
  return found.value;
}

function stepOf(block: ShareFunnelBlock, kind: Kind, step: Step) {
  const found = block.rows
    .find((row) => row.key === kind)
    ?.steps.find((candidate) => candidate.key === step);
  if (found === undefined) throw new Error(`falta ${kind}.${step}`);
  return found;
}

beforeAll(async () => {
  app = await createTestApp();
  await cleanAllTestData(app);
  ({ current: cur, previous: prev } = periodsFor(TZ));
  token = await ownerToken(app);
}, 480_000);

afterAll(async () => {
  await cleanAllTestData(app);
  await cleanupCommunity(app);
  await app.close();
});

describe("B-5 compartir: la forma", () => {
  it("cinco filas en orden, tres pasos cada una, y solo Mi semana con los tres medidos", async () => {
    const { branch } = await scene();
    const block = await shareOf(branch);
    expect(block.since).toBe(SHARE_SINCE);
    expect(block.rows.map((row) => [row.key, row.label])).toEqual([
      ["week", "Mi semana"],
      ["achievement", "Logro"],
      ["month", "Mi mes"],
      ["year", "Tu 2026"],
      ["invite", "Invitación"],
    ]);
    for (const row of block.rows) {
      expect(row.steps.map((step) => step.label)).toEqual([
        "La vieron",
        "La abrieron",
        "La compartieron",
      ]);
      expect(row.steps.map((step) => step.key)).toEqual([
        "saw",
        "opened",
        "shared",
      ]);
    }
    const measuredCount = block.rows.map(
      (row) => row.steps.filter((step) => step.measured).length,
    );
    expect(measuredCount).toEqual([3, 2, 2, 2, 2]);
  });

  it("una fila por tipo aunque nadie la haya usado: 0, sin porcentaje en el primer paso", async () => {
    const { branch } = await scene();
    const block = await shareOf(branch);
    expect(valueOf(block, "week", "saw")).toEqual({ count: 0, ratio: null });
    expect(valueOf(block, "week", "opened")).toEqual({
      count: 0,
      ratio: { numerator: 0, denominator: 0, pct: null },
    });
    expect(valueOf(block, "invite", "opened")).toEqual({
      count: 0,
      ratio: null,
    });
    expect(valueOf(block, "invite", "shared")).toEqual({
      count: 0,
      ratio: { numerator: 0, denominator: 0, pct: null },
    });
  });
});

describe("B-5 compartir: Mi semana", () => {
  it("una la vio, la abrió y la compartió; otra la vio y la abrió; otra solo la vio: 3, 2 de 3 y 1 de 2", async () => {
    const { branch, person } = await scene();
    const all = await person();
    const some = await person();
    const only = await person();
    await seedSharePiece(app, {
      userId: all.id,
      kind: "week",
      presentedAt: at(D(2)),
      openedAt: at(D(2), "10:05"),
      sharedAt: at(D(2), "10:10"),
    });
    await seedSharePiece(app, {
      userId: some.id,
      kind: "week",
      presentedAt: at(D(3)),
      openedAt: at(D(3), "10:05"),
    });
    await seedSharePiece(app, {
      userId: only.id,
      kind: "week",
      presentedAt: at(D(4)),
    });
    const block = await shareOf(branch);
    expect(valueOf(block, "week", "saw")).toEqual({ count: 3, ratio: null });
    expect(valueOf(block, "week", "opened")).toEqual({
      count: 2,
      ratio: { numerator: 2, denominator: 3, pct: 67 },
    });
    expect(valueOf(block, "week", "shared")).toEqual({
      count: 1,
      ratio: { numerator: 1, denominator: 2, pct: 50 },
    });
  });

  it("REQ-08: quien compartió sin que conste que la abrió no cuenta en compartir", async () => {
    const { branch, person } = await scene();
    const who = await person();
    await seedSharePiece(app, {
      userId: who.id,
      kind: "week",
      presentedAt: at(D(2)),
      sharedAt: at(D(2), "10:10"),
    });
    const block = await shareOf(branch);
    expect(valueOf(block, "week", "saw")).toEqual({ count: 1, ratio: null });
    expect(valueOf(block, "week", "opened").count).toBe(0);
    expect(valueOf(block, "week", "shared")).toEqual({
      count: 0,
      ratio: { numerator: 0, denominator: 0, pct: null },
    });
  });

  it("dos piezas del mismo tipo de la misma persona cuentan una sola persona", async () => {
    const { branch, person } = await scene();
    const who = await person();
    await seedSharePiece(app, {
      userId: who.id,
      kind: "week",
      presentedAt: at(D(1)),
      openedAt: at(D(1), "10:05"),
      sharedAt: at(D(1), "10:10"),
    });
    await seedSharePiece(app, {
      userId: who.id,
      kind: "week",
      presentedAt: at(D(8)),
      openedAt: at(D(8), "10:05"),
      sharedAt: at(D(8), "10:10"),
    });
    const block = await shareOf(branch);
    expect(valueOf(block, "week", "saw").count).toBe(1);
    expect(valueOf(block, "week", "opened").count).toBe(1);
    expect(valueOf(block, "week", "shared").count).toBe(1);
  });
});

describe("B-5 compartir: lo que no se mide", () => {
  it("D-22: Tu 2026 vista en una pieza y compartida en otra de la misma persona: 1 y 1 de 1, y abrir sin medir", async () => {
    const { branch, person } = await scene();
    const who = await person();
    await seedSharePiece(app, {
      userId: who.id,
      kind: "year",
      ref: 20260,
      presentedAt: at(D(2)),
    });
    await seedSharePiece(app, {
      userId: who.id,
      kind: "year",
      ref: 20261,
      sharedAt: at(D(3)),
    });
    const block = await shareOf(branch);
    expect(valueOf(block, "year", "saw")).toEqual({ count: 1, ratio: null });
    expect(valueOf(block, "year", "shared")).toEqual({
      count: 1,
      ratio: { numerator: 1, denominator: 1, pct: 100 },
    });
    const opened = stepOf(block, "year", "opened");
    expect(opened).toEqual({
      key: "opened",
      label: "La abrieron",
      measured: false,
      reason: UNMEASURED["share.step"].reason,
      since: null,
      value: null,
    });
  });

  it("REQ-07: Logro, Mi mes e Invitación traen la vista sin medir con razón, aunque la tabla tenga first_presented_at", async () => {
    const { branch, person } = await scene();
    const who = await person();
    for (const kind of ["achievement", "month", "invite"] as const) {
      await seedSharePiece(app, {
        userId: who.id,
        kind,
        presentedAt: at(D(2)),
        openedAt: at(D(2), "10:05"),
        sharedAt: at(D(2), "10:10"),
      });
    }
    const block = await shareOf(branch);
    for (const kind of ["achievement", "month", "invite"] as const) {
      const saw = stepOf(block, kind, "saw");
      expect(saw.measured, kind).toBe(false);
      expect(saw.value, kind).toBeNull();
      expect(saw.reason, kind).toBe(UNMEASURED["share.step"].reason);
      expect(valueOf(block, kind, "opened"), kind).toEqual({
        count: 1,
        ratio: null,
      });
      expect(valueOf(block, kind, "shared"), kind).toEqual({
        count: 1,
        ratio: { numerator: 1, denominator: 1, pct: 100 },
      });
    }
  });
});

describe("B-5 compartir: la quincena y el día de la sede", () => {
  it("23:30 del último domingo cuenta; 00:30 del lunes siguiente y la quincena anterior, no", async () => {
    const { branch, person } = await scene();
    const sunday = await person();
    const monday = await person();
    const before = await person();
    // Una hora de reloj de Buenos Aires: en UTC el domingo 23:30 ya es lunes.
    await seedSharePiece(app, {
      userId: sunday.id,
      kind: "invite",
      openedAt: at(D(13), "23:30"),
      sharedAt: at(D(13), "23:30"),
    });
    await seedSharePiece(app, {
      userId: monday.id,
      kind: "month",
      openedAt: at(addDays(cur.end, 1), "00:30"),
      sharedAt: at(addDays(cur.end, 1), "00:30"),
    });
    await seedSharePiece(app, {
      userId: before.id,
      kind: "achievement",
      openedAt: at(D(5, prev)),
      sharedAt: at(D(5, prev)),
    });
    const block = await shareOf(branch);
    expect(valueOf(block, "invite", "opened").count).toBe(1);
    expect(valueOf(block, "invite", "shared").count).toBe(1);
    expect(valueOf(block, "month", "opened").count).toBe(0);
    expect(valueOf(block, "achievement", "opened").count).toBe(0);
  });
});

describe("B-5 compartir: quién cuenta y por qué sede", () => {
  it("staff y cuentas borradas no cuentan", async () => {
    const { branch, person } = await scene();
    const student = await person();
    const coach = await seedPerson(app, { branchId: branch.id, role: "coach" });
    const gone = await seedPerson(app, { branchId: branch.id, deleted: true });
    for (const who of [student, coach, gone]) {
      await seedSharePiece(app, {
        userId: who.id,
        kind: "invite",
        openedAt: at(D(2)),
        sharedAt: at(D(2), "10:10"),
      });
    }
    const block = await shareOf(branch);
    expect(valueOf(block, "invite", "opened").count).toBe(1);
    expect(valueOf(block, "invite", "shared").count).toBe(1);
  });

  it("D-10: quien no asistió en la quincena entra por la sede de su ficha", async () => {
    const { branch, person } = await scene();
    const who = await person();
    await seedSharePiece(app, {
      userId: who.id,
      kind: "invite",
      openedAt: at(D(2)),
    });
    const block = await shareOf(branch);
    expect(valueOf(block, "invite", "opened").count).toBe(1);
  });

  it("quien asistió en la quincena entra por la sede de la quincena y no por la de su ficha", async () => {
    const home = await scene();
    const away = await scene();
    const classAway = await seedClass(app, { branchId: away.branch.id });
    const who = await home.person();
    await seedVisit(app, {
      userId: who.id,
      branchId: away.branch.id,
      scheduleId: classAway,
      sessionDate: D(1),
    });
    await seedSharePiece(app, {
      userId: who.id,
      kind: "invite",
      openedAt: at(D(2)),
    });
    expect(valueOf(await shareOf(away.branch), "invite", "opened").count).toBe(
      1,
    );
    expect(valueOf(await shareOf(home.branch), "invite", "opened").count).toBe(
      0,
    );
  });
});

describe("B-5 compartir: respuesta completa", () => {
  it("la respuesta HTTP es la del servicio, con filas y con todos los porcentajes con su base", async () => {
    const { person } = await scene();
    const who = await person();
    await seedSharePiece(app, {
      userId: who.id,
      kind: "week",
      presentedAt: at(D(2)),
      openedAt: at(D(2), "10:05"),
      sharedAt: at(D(2), "10:10"),
    });
    const body = await expectHttpMatchesService(app, token, { country: AR }, [
      "shareFunnel.rows",
      "shareFunnel.since",
    ]);
    expect(assertPctHasBase(body.shareFunnel)).toBeGreaterThan(0);
    expect(valueOf(body.shareFunnel, "week", "saw").count).toBeGreaterThan(0);
  });
});
