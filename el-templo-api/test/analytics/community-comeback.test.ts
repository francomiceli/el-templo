/**
 * Fase 231 (plan 05, tarea 1) — vuelta por función de Comunidad (B-4) por HTTP.
 *
 * Contra MySQL real. Una sola siembra en `beforeAll`, una persona por caso, y
 * una sede por columna (actual, anterior, dejó) para que cada cuenta se haga a
 * mano. Lo esperado se escribe a mano a partir de la siembra, nunca con el
 * código que se prueba. Ninguna fecha ni id fijo: las quincenas salen de
 * `periodsFor`.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import { cleanAllTestData, createTestApp } from "../helpers";
import { ownerToken } from "../encuentros/_fixtures";
import { UNMEASURED } from "../../src/modules/analytics/community-unmeasured";
import type {
  CommunityNumbers,
  Quincena,
  Ratio,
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
  seedListOpen,
  seedPeerGift,
  seedPerson,
  seedVisit,
  type ComBranch,
  type ComPerson,
} from "./_community-fixtures";

const TZ = "America/Argentina/Buenos_Aires";

/** Las cuatro semanas: `p` es la quincena anterior y `c` la que se mira. */
type Week = "p1" | "p2" | "c1" | "c2";

let app: FastifyInstance;
let token: string;
let cur: Quincena;
let prev: Quincena;
const classOf = new Map<number, number>();
let outsider: ComPerson; // da regalos sin asistir nunca
let receiver: ComPerson; // recibe los regalos de los casos

/** El día `within` (0 = lunes, 6 = domingo) de la semana. */
function weekDay(week: Week, within: number): string {
  const quincena = week.startsWith("p") ? prev : cur;
  const offset = week.endsWith("2") ? 7 : 0;
  return dayInQuincena(quincena, offset + within);
}

async function person(branch: ComBranch): Promise<ComPerson> {
  return seedPerson(app, { branchId: branch.id });
}

async function attend(
  who: ComPerson,
  branch: ComBranch,
  weeks: Week[],
): Promise<void> {
  for (const week of weeks) {
    await seedVisit(app, {
      userId: who.id,
      branchId: branch.id,
      scheduleId: classOf.get(branch.id) ?? null,
      sessionDate: weekDay(week, 1),
    });
  }
}

/** Una fila de lista por semana, abierta a las 12 del día de la clase. */
async function openList(
  who: ComPerson,
  branch: ComBranch,
  weeks: Week[],
): Promise<void> {
  for (const week of weeks) {
    const day = weekDay(week, 2);
    await seedListOpen(app, {
      userId: who.id,
      scheduleId: classOf.get(branch.id) ?? 0,
      sessionDate: day,
      first: instant(day, "12:00", TZ),
    });
  }
}

/** Un regalo dado por `who` por semana, de la clase de ese día. */
async function giveGift(
  who: ComPerson,
  branch: ComBranch,
  weeks: Week[],
  status: "vigente" | "anulado" = "vigente",
): Promise<void> {
  for (const week of weeks) {
    const day = weekDay(week, 2);
    await seedPeerGift(app, {
      giverUserId: who.id,
      receiverUserId: receiver.id,
      branchId: branch.id,
      scheduleId: classOf.get(branch.id) ?? 0,
      sessionDate: day,
      givenAt: instant(day, "20:00", TZ),
      status,
    });
  }
}

let listCur: ComBranch; // columna actual de la lista
let listPrev: ComBranch; // columna anterior de la lista
let listDrop: ComBranch; // "dejó" de la lista
let giftCur: ComBranch;
let giftPrev: ComBranch; // columna anterior y "dejó" de regalar
let moveFrom: ComBranch; // sede de la quincena anterior de quien se mudó
let moveTo: ComBranch; // sede de la quincena actual de quien se mudó
let empty: ComBranch;

beforeAll(async () => {
  app = await createTestApp();
  await cleanAllTestData(app);
  token = await ownerToken(app);
  ({ current: cur, previous: prev } = periodsFor(TZ));
  listCur = await seedBranch(app, { tz: TZ });
  listPrev = await seedBranch(app, { tz: TZ });
  listDrop = await seedBranch(app, { tz: TZ });
  giftCur = await seedBranch(app, { tz: TZ });
  giftPrev = await seedBranch(app, { tz: TZ });
  moveFrom = await seedBranch(app, { tz: TZ });
  moveTo = await seedBranch(app, { tz: TZ });
  empty = await seedBranch(app, { tz: TZ });
  for (const branch of [
    listCur,
    listPrev,
    listDrop,
    giftCur,
    giftPrev,
    moveFrom,
    moveTo,
  ]) {
    classOf.set(branch.id, await seedClass(app, { branchId: branch.id }));
  }
  outsider = await person(giftCur);
  receiver = await person(giftCur);

  // --- lista, columna actual (sede listCur) ----------------------------------
  const l1 = await person(listCur); // las dos semanas: arriba y abajo
  await attend(l1, listCur, ["c1", "c2"]);
  await openList(l1, listCur, ["c1", "c2"]);
  const l2 = await person(listCur); // solo la primera: abajo
  await attend(l2, listCur, ["c1", "c2"]);
  await openList(l2, listCur, ["c1"]);
  const l3 = await person(listCur); // abrió la primera y no asistió la segunda: no entra
  await attend(l3, listCur, ["c1"]);
  await openList(l3, listCur, ["c1"]);
  const l4 = await person(listCur); // abrió solo la segunda: no entra
  await attend(l4, listCur, ["c1", "c2"]);
  await openList(l4, listCur, ["c2"]);
  // Una sola fila abierta el domingo a la noche y otra vez el lunes: cuenta en las dos.
  const l5 = await person(listCur);
  await attend(l5, listCur, ["c1", "c2"]);
  await seedListOpen(app, {
    userId: l5.id,
    scheduleId: classOf.get(listCur.id) ?? 0,
    sessionDate: weekDay("c1", 6),
    first: instant(weekDay("c1", 6), "23:30", TZ),
    last: instant(weekDay("c2", 0), "00:30", TZ),
  });
  const l6 = await person(listCur); // asistió y nunca abrió: no entra
  await attend(l6, listCur, ["c1", "c2"]);

  // --- lista, columna anterior (sede listPrev) --------------------------------
  for (const weeks of [
    ["p1", "p2"],
    ["p1"],
    ["p1", "p2"],
    ["p1", "p2"],
  ] as const) {
    const who = await person(listPrev);
    await attend(who, listPrev, ["p1", "p2"]);
    await openList(who, listPrev, [...weeks]);
  }
  const pOnlyFirstWeek = await person(listPrev); // asistió solo la primera: no entra
  await attend(pOnlyFirstWeek, listPrev, ["p1"]);
  await openList(pOnlyFirstWeek, listPrev, ["p1"]);
  const pOpenedSecond = await person(listPrev); // abrió solo la segunda: no entra
  await attend(pOpenedSecond, listPrev, ["p1", "p2"]);
  await openList(pOpenedSecond, listPrev, ["p2"]);

  // --- lista, "dejó" (sede listDrop) -------------------------------------------
  const d1 = await person(listDrop); // la usó antes y ahora no: base y dejó
  await openList(d1, listDrop, ["p1"]);
  await attend(d1, listDrop, ["c1", "c2"]);
  const d2 = await person(listDrop); // la usó en la segunda de antes y en la segunda de ahora: base
  await openList(d2, listDrop, ["p2", "c2"]);
  await attend(d2, listDrop, ["c1", "c2"]);
  const d3 = await person(listDrop); // una sola semana asistida: no entra
  await openList(d3, listDrop, ["p1"]);
  await attend(d3, listDrop, ["c1"]);
  const d4 = await person(listDrop); // la usó en la primera de ahora: base
  await openList(d4, listDrop, ["p1", "c1"]);
  await attend(d4, listDrop, ["c1", "c2"]);
  const d5 = await person(listDrop); // nunca la usó antes: no entra
  await attend(d5, listDrop, ["c1", "c2"]);
  const d6 = await person(listDrop); // la usó las dos semanas de antes y ahora no: base y dejó
  await openList(d6, listDrop, ["p1", "p2"]);
  await attend(d6, listDrop, ["c1", "c2"]);

  // --- regalar, columna actual (sede giftCur) ----------------------------------
  const g1 = await person(giftCur);
  await attend(g1, giftCur, ["c1", "c2"]);
  await giveGift(g1, giftCur, ["c1", "c2"]);
  const g2 = await person(giftCur);
  await attend(g2, giftCur, ["c1", "c2"]);
  await giveGift(g2, giftCur, ["c1"]);
  const g3 = await person(giftCur); // regaló solo la segunda: no entra
  await attend(g3, giftCur, ["c1", "c2"]);
  await giveGift(g3, giftCur, ["c2"]);
  const g4 = await person(giftCur); // regaló la primera y no asistió la segunda: no entra
  await attend(g4, giftCur, ["c1"]);
  await giveGift(g4, giftCur, ["c1"]);
  // Regalo de la clase del domingo dado el lunes: cuenta en la primera semana.
  const g5 = await person(giftCur);
  await attend(g5, giftCur, ["c1", "c2"]);
  await seedPeerGift(app, {
    giverUserId: g5.id,
    receiverUserId: receiver.id,
    branchId: giftCur.id,
    scheduleId: classOf.get(giftCur.id) ?? 0,
    sessionDate: weekDay("c1", 6),
    givenAt: instant(weekDay("c2", 0), "00:30", TZ),
  });
  // Recibir no es regalar.
  const g6 = await person(giftCur);
  await attend(g6, giftCur, ["c1", "c2"]);
  await seedPeerGift(app, {
    giverUserId: outsider.id,
    receiverUserId: g6.id,
    branchId: giftCur.id,
    scheduleId: classOf.get(giftCur.id) ?? 0,
    sessionDate: weekDay("c1", 2),
    givenAt: instant(weekDay("c1", 2), "20:00", TZ),
  });
  // Un regalo anulado no es un regalo.
  const g7 = await person(giftCur);
  await attend(g7, giftCur, ["c1", "c2"]);
  await giveGift(g7, giftCur, ["c1"], "anulado");

  // --- regalar, columna anterior y "dejó" (sede giftPrev) -----------------------
  const h1 = await person(giftPrev); // repitió antes, y ahora no regala: dejó
  await attend(h1, giftPrev, ["p1", "p2", "c1", "c2"]);
  await giveGift(h1, giftPrev, ["p1", "p2"]);
  const h2 = await person(giftPrev); // regaló la primera de antes y no repitió
  await attend(h2, giftPrev, ["p1", "p2"]);
  await giveGift(h2, giftPrev, ["p1"]);

  // --- alguien que cambió de sede entre una quincena y la otra ------------------
  const mover = await person(moveFrom);
  await attend(mover, moveFrom, ["p1", "p2"]);
  await openList(mover, moveFrom, ["p1", "p2"]);
  await attend(mover, moveTo, ["c1", "c2"]);
});

afterAll(async () => {
  await cleanAllTestData(app);
  await cleanupCommunity(app);
  await app.close();
});

type ComebackRow = CommunityNumbers["comeback"]["rows"][number];

async function rowsOf(branch: ComBranch): Promise<ComebackRow[]> {
  const res = await getNumbers(app, token, { branchId: branch.id });
  expect(res.status, res.raw).toBe(200);
  return res.body.comeback.rows;
}

function ratioOf(
  row: ComebackRow | undefined,
  column: "current" | "previous" | "dropped",
): Ratio {
  expect(row, "la fila existe").toBeDefined();
  expect(row?.measured, "la fila se mide").toBe(true);
  const value = row?.[column] ?? null;
  expect(value, `${column} no es null`).not.toBeNull();
  return value as Ratio;
}

function find(rows: ComebackRow[], key: string): ComebackRow | undefined {
  return rows.find((row) => row.key === key);
}

describe("GET /community/numbers: vuelta por función (B-4)", () => {
  it("trae las seis funciones, en el orden de la maqueta", async () => {
    const rows = await rowsOf(empty);
    expect(rows.map((row) => row.key)).toEqual([
      "list",
      "gift",
      "share",
      "encuentros",
      "agora",
      "olimpo",
    ]);
    expect(rows.map((row) => row.label)).toEqual([
      "Mirar la lista de la clase",
      "Regalar Aura",
      "Compartir",
      "Encuentros",
      "Ágora",
      "Olimpo",
    ]);
  });

  it("REQ-06: la lista, columna actual: abre arriba y abajo quien asistió las dos semanas", async () => {
    // Cuentan l1 (las dos), l2 (solo la primera) y l5 (la misma fila en las dos
    // semanas); no cuentan l3 (no asistió la segunda), l4 (abrió solo la
    // segunda) ni l6 (nunca abrió). Repitieron l1 y l5: 2 de 3.
    const rows = await rowsOf(listCur);
    expect(ratioOf(find(rows, "list"), "current")).toEqual({
      numerator: 2,
      denominator: 3,
      pct: 67,
    });
  });

  it("REQ-06: la lista, columna anterior, usa las dos semanas de la quincena anterior", async () => {
    // Cuatro asistieron las dos semanas y abrieron la primera; tres repitieron:
    // 3 de 4. No cuentan quien asistió solo la primera ni quien abrió solo la segunda.
    const rows = await rowsOf(listPrev);
    expect(ratioOf(find(rows, "list"), "previous")).toEqual({
      numerator: 3,
      denominator: 4,
      pct: 75,
    });
    // Nadie de esta sede asistió en la quincena actual.
    expect(ratioOf(find(rows, "list"), "current")).toEqual({
      numerator: 0,
      denominator: 0,
      pct: null,
    });
  });

  it("REQ-06: una misma fila abierta el domingo y el lunes cuenta en las dos semanas", async () => {
    // l5 está en el 2 de 3 de la prueba de la columna actual: si la fila contara
    // solo por su primera apertura, sería "no repitió" y daría 1 de 3.
    const rows = await rowsOf(listCur);
    expect(find(rows, "list")).toMatchObject({
      current: { numerator: 2, denominator: 3 },
    });
  });

  it("REQ-06: dejó la lista: la usó antes, asistió las dos semanas de esta y no la usó", async () => {
    // Base: d1, d2, d4 y d6 (d3 asistió una sola semana y d5 nunca la usó). La
    // dejaron d1 y d6; d2 la usó en la segunda semana y d4 en la primera.
    const rows = await rowsOf(listDrop);
    expect(ratioOf(find(rows, "list"), "dropped")).toEqual({
      numerator: 2,
      denominator: 4,
      pct: 50,
    });
    // Los que la usaron esta quincena (d4 en la primera, d2 en la segunda) se miran
    // con su propia vuelta: solo d4 abrió la primera y no repitió.
    expect(ratioOf(find(rows, "list"), "current")).toEqual({
      numerator: 0,
      denominator: 1,
      pct: 0,
    });
  });

  it("REQ-06: regalar, columna actual, cuenta por la fecha de la clase", async () => {
    // Cuentan g1 (las dos), g2 (solo la primera) y g5 (el regalo de la clase del
    // domingo, dado el lunes, es de la primera semana); no cuentan g3, g4, g6
    // (recibió) ni g7 (anulado). Repitió g1: 1 de 3.
    const rows = await rowsOf(giftCur);
    expect(ratioOf(find(rows, "gift"), "current")).toEqual({
      numerator: 1,
      denominator: 3,
      pct: 33,
    });
  });

  it("REQ-06: regalar, columna anterior y dejó", async () => {
    // Anterior: h1 y h2 asistieron las dos semanas y regalaron la primera; repitió h1 (1 de 2).
    // Dejó: solo h1 usó antes y asistió las dos semanas de ahora, y no regaló (1 de 1).
    const rows = await rowsOf(giftPrev);
    expect(ratioOf(find(rows, "gift"), "previous")).toEqual({
      numerator: 1,
      denominator: 2,
      pct: 50,
    });
    expect(ratioOf(find(rows, "gift"), "dropped")).toEqual({
      numerator: 1,
      denominator: 1,
      pct: 100,
    });
  });

  it("REQ-06: con sede elegida cuenta la sede de la persona en la quincena de cada columna", async () => {
    // El que se mudó usó la lista en la quincena anterior en `moveFrom` y asistió
    // las dos semanas de ahora en `moveTo`.
    const from = await rowsOf(moveFrom);
    expect(ratioOf(find(from, "list"), "previous")).toEqual({
      numerator: 1,
      denominator: 1,
      pct: 100,
    });
    // "Dejó" va por la sede de la quincena actual: en la de antes no cuenta.
    expect(ratioOf(find(from, "list"), "dropped")).toEqual({
      numerator: 0,
      denominator: 0,
      pct: null,
    });
    const to = await rowsOf(moveTo);
    expect(ratioOf(find(to, "list"), "previous")).toEqual({
      numerator: 0,
      denominator: 0,
      pct: null,
    });
    expect(ratioOf(find(to, "list"), "dropped")).toEqual({
      numerator: 1,
      denominator: 1,
      pct: 100,
    });
  });

  it("REQ-07: compartir, encuentros, Ágora y Olimpo dicen sin medir, con su razón y sin cero", async () => {
    const rows = await rowsOf(listCur);
    const reasons = {
      share: UNMEASURED["comeback.share"],
      encuentros: UNMEASURED["comeback.encuentros"],
      agora: UNMEASURED["comeback.agora"],
      olimpo: UNMEASURED["comeback.olimpo"],
    };
    for (const [key, entry] of Object.entries(reasons)) {
      const row = find(rows, key);
      expect(row, key).toMatchObject({
        measured: false,
        reason: entry.reason,
        since: entry.since,
        current: null,
        previous: null,
        dropped: null,
      });
      expect(row?.reason?.length, `${key} sin razón`).toBeGreaterThan(0);
    }
    // Lo que sí se mide no trae razón.
    expect(find(rows, "list")).toMatchObject({
      measured: true,
      reason: null,
      since: null,
    });
  });

  it("REQ-13: todo porcentaje de la vuelta viene con su numerador y denominador y HTTP coincide con el servicio", async () => {
    const body = await expectHttpMatchesService(
      app,
      token,
      { branchId: listDrop.id, country: "AR" },
      ["comeback.rows"],
    );
    // 3 porcentajes por función medida, 2 funciones medidas.
    expect(assertPctHasBase(body.comeback)).toBe(6);
    // Con todo el país sembrado también coincide.
    await expectHttpMatchesService(app, token, { country: "AR" }, [
      "comeback.rows",
    ]);
  });
});
