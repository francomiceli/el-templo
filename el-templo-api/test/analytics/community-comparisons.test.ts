/**
 * Fase 231 (plan 04, tarea 2) — rasgos y cortes de Comunidad por HTTP.
 *
 * Contra MySQL real. Una sola siembra en `beforeAll`: cada escenario vive en su
 * propia sede y se pide con `branchId`, así lo esperado se cuenta a mano desde
 * la siembra (personas, fotos, regalos), nunca con el código que se prueba. Los
 * porcentajes esperados están escritos a mano. Ninguna fecha ni id fijo.
 *
 * Escenarios:
 * - R1 rasgos que se sostienen, no se sostienen y el borde de 10 puntos.
 * - R2 "Son muy pocos" (29 que dan en la quincena actual).
 * - R3 franja donde nadie mira: quedan afuera (REQ-10).
 * - R4 ninguna franja en común: sin filas.
 * - K  cortes por teléfono (8,3 puntos: se sostiene acá y no en rasgos, P-10),
 *      más gente sin app que no cuenta.
 * - K2 cortes por antigüedad y plan (la antigüedad ajusta solo por asistencia).
 * - N  sede con gente solo hoy; P sede con gente solo antes; E sede de España.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import { cleanAllTestData, createTestApp } from "../helpers";
import { ownerToken } from "../encuentros/_fixtures";
import { addDays } from "../../src/modules/shared/date-utils";
import type {
  CommunityNumbers,
  Comparison,
  GroupKey,
  Quincena,
} from "../../src/modules/analytics/community-types";
import {
  assertPctHasBase,
  cleanupCommunity,
  dayInQuincena,
  expectHttpMatchesService,
  getNumbers,
  getPeople,
  instant,
  periodsFor,
  seedBranch,
  seedClass,
  seedCoachGift,
  seedConsent,
  seedInGroup,
  seedLogin,
  seedPeople,
  seedPerson,
  seedPhoto,
  seedPlan,
  seedSubscription,
  seedToken,
  type ComBranch,
  type ComPerson,
} from "./_community-fixtures";

const TZ = "America/Argentina/Buenos_Aires";
const MADRID = "Europe/Madrid";
const stamp = Date.now().toString(36);

let app: FastifyInstance;
let token: string;
let cur: Quincena;
let prev: Quincena;
let sink: ComPerson; // recibe los regalos de quienes dan; no asiste
let coach: ComPerson;
const classOf = new Map<number, number>();

// Los nombres de las sedes van con número para que el orden alfabético sea el de la siembra.
const branches = {} as Record<
  "R1" | "R2" | "R3" | "R4" | "K" | "K2" | "N",
  ComBranch
>;
let P: ComBranch; // gente solo en la quincena anterior
let E: ComBranch; // España

let r1Gives: ComPerson[];
let r1Watches: ComPerson[];
let kAndroidWatchWithTwoLists: ComPerson;

type Round = "cur" | "prev";

/** `count` alumnos que, en cada quincena de `when`, están en `group` en `branch`. */
async function squad(opts: {
  branch: ComBranch;
  count: number;
  group: GroupKey;
  when?: Round[];
  attendances?: number;
  lists?: number;
  platform?: "android" | "ios";
}): Promise<ComPerson[]> {
  const people = await seedPeople(app, opts.count, {
    branchId: opts.branch.id,
  });
  for (const person of people) {
    for (const round of opts.when ?? ["cur", "prev"]) {
      await seedInGroup(app, {
        userId: person.id,
        quincena: round === "cur" ? cur : prev,
        group: opts.group,
        branchId: opts.branch.id,
        scheduleId: classOf.get(opts.branch.id) ?? null,
        attendances: opts.attendances,
        count: opts.lists,
        receiverUserId: sink.id,
        tz: opts.branch.timezone,
      });
    }
    if (opts.platform !== undefined) {
      // Un ingreso que trae la plataforma (el de la siembra del grupo no la trae).
      await seedLogin(app, {
        userId: person.id,
        at: instant(dayInQuincena(cur, 5), "10:00", opts.branch.timezone),
        platform: opts.platform,
      });
    }
  }
  return people;
}

async function branchOf(name: string, tz = TZ): Promise<ComBranch> {
  const branch = await seedBranch(app, {
    name: `Cx${stamp} ${name}`,
    tz,
    country: tz === MADRID ? "ES" : "AR",
  });
  classOf.set(branch.id, await seedClass(app, { branchId: branch.id }));
  return branch;
}

async function coachGifts(
  people: readonly ComPerson[],
  branch: ComBranch,
  round: Round,
): Promise<void> {
  const day = dayInQuincena(round === "cur" ? cur : prev, 2);
  for (const person of people) {
    await seedCoachGift(app, {
      coachUserId: coach.id,
      receiverUserId: person.id,
      branchId: branch.id,
      scheduleId: classOf.get(branch.id) ?? 0,
      sessionDate: day,
      givenAt: instant(day, "20:00", branch.timezone),
    });
  }
}

beforeAll(async () => {
  app = await createTestApp();
  await cleanAllTestData(app);
  token = await ownerToken(app);
  ({ current: cur, previous: prev } = periodsFor(TZ));
  branches.R1 = await branchOf("a1 rasgos");
  branches.R2 = await branchOf("a2 pocos");
  branches.R3 = await branchOf("a3 franja");
  branches.R4 = await branchOf("a4 sin franja");
  branches.K = await branchOf("a5 telefono");
  branches.K2 = await branchOf("a6 antiguedad");
  branches.N = await branchOf("a7 nueva");
  P = await branchOf("a8 anterior");
  E = await branchOf("z9 espana", MADRID);
  sink = await seedPerson(app, { branchId: branches.R1.id });
  coach = await seedPerson(app, { branchId: branches.R1.id, role: "coach" });

  // --- R1: 30 que dan y 40 que miran, todos en la misma franja ------------------
  const { R1 } = branches;
  r1Gives = await squad({ branch: R1, count: 30, group: "gives" });
  r1Watches = await squad({ branch: R1, count: 40, group: "watches" });
  // foto: 20 de 30 contra 10 de 40
  for (const person of [...r1Gives.slice(0, 20), ...r1Watches.slice(0, 10)]) {
    await seedPhoto(app, { userId: person.id, status: "aprobada" });
  }
  // avisos activos: 15 de 30 contra 16 de 40 (diez puntos justos)
  for (const person of [...r1Gives.slice(0, 15), ...r1Watches.slice(0, 16)]) {
    await seedToken(app, { userId: person.id, platform: "android" });
  }
  // cartel aceptado: 10 de 30 contra 10 de 40 (8,3 puntos)
  for (const person of [...r1Gives.slice(0, 10), ...r1Watches.slice(0, 10)]) {
    await seedConsent(app, { userId: person.id, value: "acepto" });
  }
  // recibió de un profe: ahora 20 de 30 contra 10 de 40; antes 8 de 30 contra 10 de 40
  await coachGifts(
    [...r1Gives.slice(0, 20), ...r1Watches.slice(0, 10)],
    R1,
    "cur",
  );
  await coachGifts(
    [...r1Gives.slice(0, 8), ...r1Watches.slice(0, 10)],
    R1,
    "prev",
  );

  // --- R2: 29 que dan ahora (30 antes) y 30 que miran -----------------------------
  const { R2 } = branches;
  const r2Gives = await squad({ branch: R2, count: 29, group: "gives" });
  const r2GiveOnlyBefore = await squad({
    branch: R2,
    count: 1,
    group: "gives",
    when: ["prev"],
  });
  await squad({ branch: R2, count: 30, group: "watches" });
  for (const person of [...r2Gives, ...r2GiveOnlyBefore]) {
    await seedPhoto(app, { userId: person.id, status: "aprobada" });
  }

  // --- R3: 6 de los que dan vienen 5 veces y nadie que mire viene tanto -----------
  const { R3 } = branches;
  const r3Low = await squad({ branch: R3, count: 30, group: "gives" });
  const r3High = await squad({
    branch: R3,
    count: 6,
    group: "gives",
    attendances: 5,
  });
  const r3Watches = await squad({ branch: R3, count: 30, group: "watches" });
  for (const person of [
    ...r3Low.slice(0, 15),
    ...r3High,
    ...r3Watches.slice(0, 6),
  ]) {
    await seedPhoto(app, { userId: person.id, status: "aprobada" });
  }

  // --- R4: los que dan vienen 1 vez y los que miran 3: ninguna franja en común ----
  const { R4 } = branches;
  await squad({ branch: R4, count: 30, group: "gives" });
  await squad({ branch: R4, count: 30, group: "watches", attendances: 3 });

  // --- K: cortes por teléfono (8,3 puntos) y gente sin app que no cuenta -----------
  const { K } = branches;
  await squad({ branch: K, count: 10, group: "gives", platform: "android" });
  await squad({ branch: K, count: 9, group: "watches", platform: "android" });
  [kAndroidWatchWithTwoLists] = await squad({
    branch: K,
    count: 1,
    group: "watches",
    lists: 2,
    platform: "android",
  });
  await squad({ branch: K, count: 10, group: "app_only", platform: "android" });
  await squad({ branch: K, count: 10, group: "gives", platform: "ios" });
  await squad({ branch: K, count: 15, group: "watches", platform: "ios" });
  await squad({ branch: K, count: 15, group: "app_only", platform: "ios" });
  await squad({ branch: K, count: 5, group: "no_app" });

  // --- K2: 30 con más de un año y plan vigente, 30 nuevos sin plan -----------------
  const { K2 } = branches;
  const monthly = await seedPlan(app, { durationDays: 30 });
  const old = [
    ...(await squad({ branch: K2, count: 12, group: "gives" })),
    ...(await squad({ branch: K2, count: 18, group: "watches" })),
  ];
  for (const person of old) {
    await seedSubscription(app, {
      userId: person.id,
      planId: monthly,
      branchId: K2.id,
      startDate: addDays(cur.start, -400),
      endDate: addDays(cur.start, 60),
    });
  }
  await squad({ branch: K2, count: 6, group: "gives" });
  await squad({ branch: K2, count: 24, group: "watches" });

  // --- N: gente solo ahora; P: gente solo antes; E: España ---------------------------
  await squad({ branch: branches.N, count: 3, group: "gives", when: ["cur"] });
  await squad({
    branch: branches.N,
    count: 2,
    group: "watches",
    when: ["cur"],
  });
  await squad({ branch: P, count: 4, group: "gives", when: ["prev"] });
  await squad({ branch: E, count: 1, group: "gives", platform: "ios" });
  await squad({ branch: E, count: 1, group: "watches", platform: "ios" });
  await squad({ branch: E, count: 1, group: "app_only", platform: "ios" });
}, 480_000);

afterAll(async () => {
  await cleanAllTestData(app);
  await cleanupCommunity(app);
  await app.close();
});

// ---------------------------------------------------------------------------
// Ayudas
// ---------------------------------------------------------------------------

type Cuts = CommunityNumbers["cuts"];
type CutRow = Cuts["dimensions"][number]["rows"][number];

const AR = "AR";

async function numbersOf(
  branch: ComBranch | null,
  extra: { country?: string; quincena?: string } = {},
): Promise<CommunityNumbers> {
  const res = await getNumbers(app, token, {
    country: extra.country ?? AR,
    branchId: branch?.id,
    quincena: extra.quincena,
  });
  expect(res.status, res.raw).toBe(200);
  return res.body;
}

function rowOfTrait(numbers: CommunityNumbers, key: string) {
  const row = numbers.traits.rows.find((candidate) => candidate.key === key);
  if (row === undefined) throw new Error(`falta el rasgo ${key}`);
  return row;
}

function dimension(numbers: CommunityNumbers, key: string) {
  const found = numbers.cuts.dimensions.find((d) => d.key === key);
  if (found === undefined) throw new Error(`falta la dimensión ${key}`);
  return found;
}

function cutRow(numbers: CommunityNumbers, dim: string, key: string): CutRow {
  const row = dimension(numbers, dim).rows.find((r) => r.key === key);
  if (row === undefined) throw new Error(`falta la fila ${dim}.${key}`);
  return row;
}

/** Una comparación escrita a mano: [casos, personas, pct, pctExact] de cada lado. */
function comparison(
  group: [number, number, number, number],
  rest: [number, number, number, number],
  difference: number,
  excluded = 0,
): Comparison {
  const rate = ([n, d, pct, exact]: [number, number, number, number]) => ({
    numerator: n,
    denominator: d,
    pct,
    pctExact: exact,
  });
  return { group: rate(group), rest: rate(rest), difference, excluded };
}

const TRAIT_ORDER = [
  "received_peer",
  "photo",
  "received_coach",
  "app_8_days",
  "accepted",
  "habitual_3",
  "same_time",
  "push",
];

// ---------------------------------------------------------------------------
// Rasgos
// ---------------------------------------------------------------------------

describe("B-1: rasgos de quienes dan contra quienes miran", () => {
  it("REQ-11: la foto y los avisos se sostienen y van primero; el resto sigue el orden de la maqueta", async () => {
    const numbers = await numbersOf(branches.R1);
    expect(numbers.traits.gives).toEqual({ current: 30, previous: 30 });
    expect(numbers.traits.watches).toEqual({ current: 40, previous: 40 });
    expect(numbers.traits.rows.map((row) => row.key)).toEqual([
      "photo",
      "push",
      "received_peer",
      "received_coach",
      "app_8_days",
      "accepted",
      "habitual_3",
      "same_time",
    ]);
    expect(numbers.traits.rows.map((row) => row.mark.code)).toEqual([
      "sustained",
      "sustained",
      "not_sustained",
      "not_sustained",
      "not_sustained",
      "not_sustained",
      "not_sustained",
      "not_sustained",
    ]);
    expect(rowOfTrait(numbers, "photo").mark.label).toBe("Se sostiene");
  });

  it("REQ-11: la foto da 20 de 30 contra 10 de 40 en las dos quincenas", async () => {
    const photo = rowOfTrait(await numbersOf(branches.R1), "photo");
    const expected = comparison([20, 30, 67, 66.7], [10, 40, 25, 25], 41.7);
    expect(photo.current).toEqual(expected);
    expect(photo.previous).toEqual(expected);
    expect(photo.label).toBe("Tiene foto aprobada");
  });

  it("REQ-11: diez puntos justos se sostienen (50 % contra 40 %)", async () => {
    const push = rowOfTrait(await numbersOf(branches.R1), "push");
    const expected = comparison([15, 30, 50, 50], [16, 40, 40, 40], 10);
    expect(push.current).toEqual(expected);
    expect(push.previous).toEqual(expected);
    expect(push.mark.code).toBe("sustained");
  });

  it("REQ-11: 8,3 puntos no se sostienen en rasgos (P-10 solo vale en los cortes)", async () => {
    const accepted = rowOfTrait(await numbersOf(branches.R1), "accepted");
    expect(accepted.current.difference).toBe(8.3);
    expect(accepted.previous.difference).toBe(8.3);
    expect(accepted.mark).toEqual({
      code: "not_sustained",
      label: "No se sostiene",
    });
  });

  it("REQ-11: la misma diferencia en una sola quincena no se sostiene", async () => {
    const coachRow = rowOfTrait(await numbersOf(branches.R1), "received_coach");
    expect(coachRow.current).toEqual(
      comparison([20, 30, 67, 66.7], [10, 40, 25, 25], 41.7),
    );
    expect(coachRow.previous).toEqual(
      comparison([8, 30, 27, 26.7], [10, 40, 25, 25], 1.7),
    );
    expect(coachRow.mark.code).toBe("not_sustained");
  });

  it("un rasgo que nadie tiene da 0 contra 0 y no se sostiene", async () => {
    const peer = rowOfTrait(await numbersOf(branches.R1), "received_peer");
    expect(peer.current).toEqual(comparison([0, 30, 0, 0], [0, 40, 0, 0], 0));
    expect(peer.mark.code).toBe("not_sustained");
  });

  it("REQ-11: con 29 que dan en una quincena es Son muy pocos y las filas siguen con sus números", async () => {
    const numbers = await numbersOf(branches.R2);
    expect(numbers.traits.gives).toEqual({ current: 29, previous: 30 });
    expect(numbers.traits.watches).toEqual({ current: 30, previous: 30 });
    // Orden de la maqueta, sin subir ninguna.
    expect(numbers.traits.rows.map((row) => row.key)).toEqual(TRAIT_ORDER);
    for (const row of numbers.traits.rows) {
      expect(row.mark).toEqual({ code: "few", label: "Son muy pocos" });
    }
    const photo = rowOfTrait(numbers, "photo");
    expect(photo.current).toEqual(
      comparison([29, 29, 100, 100], [0, 30, 0, 0], 100),
    );
    expect(photo.previous).toEqual(
      comparison([30, 30, 100, 100], [0, 30, 0, 0], 100),
    );
  });

  it("REQ-10: los que dan en una franja donde nadie mira quedan afuera y no entran en la tasa", async () => {
    const photo = rowOfTrait(await numbersOf(branches.R3), "photo");
    // 6 de los que dan vienen 5 veces; de los otros 30, 15 tienen foto.
    const expected = comparison([15, 30, 50, 50], [6, 30, 20, 20], 30, 6);
    expect(photo.current).toEqual(expected);
    expect(photo.previous).toEqual(expected);
    expect(photo.mark.code).toBe("sustained");
  });

  it("sin franjas comparables no hay filas, y los tamaños se siguen mostrando", async () => {
    const numbers = await numbersOf(branches.R4);
    expect(numbers.traits.rows).toEqual([]);
    expect(numbers.traits.gives).toEqual({ current: 30, previous: 30 });
    expect(numbers.traits.watches).toEqual({ current: 30, previous: 30 });
  });
});

// ---------------------------------------------------------------------------
// Cortes
// ---------------------------------------------------------------------------

describe("B-6: cortes por sede, antigüedad, plan y teléfono", () => {
  it("con sede elegida no hay dimensión sede y las otras van en su orden", async () => {
    const numbers = await numbersOf(branches.K);
    expect(numbers.cuts.dimensions.map((d) => d.key)).toEqual([
      "tenure",
      "plan",
      "platform",
    ]);
    expect(numbers.cuts.dimensions.map((d) => d.label)).toEqual([
      "Antigüedad",
      "Plan",
      "Teléfono",
    ]);
  });

  it("solo el teléfono lleva la nota del dato por persona (D-11)", async () => {
    const numbers = await numbersOf(branches.K);
    expect(dimension(numbers, "platform").note).toBe(
      "Es un dato por persona: el del último ingreso a la app. Se guarda desde el 16 de diciembre, con la versión 1.11.0; antes se usa el teléfono donde recibe avisos.",
    );
    expect(dimension(numbers, "tenure").note).toBeNull();
    expect(dimension(numbers, "plan").note).toBeNull();
  });

  it("P-10: 8,3 puntos se sostienen en los cortes, para los dos signos, y cada fila trae su mezcla", async () => {
    const numbers = await numbersOf(branches.K);
    expect(dimension(numbers, "platform").rows.map((r) => r.key)).toEqual([
      "android",
      "ios",
    ]);
    const android = cutRow(numbers, "platform", "android");
    expect(android.label).toBe("Android");
    expect(android.few).toBe(false);
    expect(android.mark).toEqual({ code: "sustained", label: "Se sostiene" });
    for (const period of [android.current, android.previous]) {
      expect(period.total).toBe(30);
      expect(period.gives).toEqual({ numerator: 10, denominator: 30, pct: 33 });
      expect(period.watches).toEqual({
        numerator: 10,
        denominator: 30,
        pct: 33,
      });
      expect(period.appOnly).toEqual({
        numerator: 10,
        denominator: 30,
        pct: 33,
      });
      expect(period.comparison).toEqual(
        comparison([10, 30, 33, 33.3], [10, 40, 25, 25], 8.3),
      );
    }
    const ios = cutRow(numbers, "platform", "ios");
    expect(ios.label).toBe("iPhone");
    expect(ios.mark.code).toBe("sustained");
    for (const period of [ios.current, ios.previous]) {
      expect(period.total).toBe(40);
      expect(period.gives).toEqual({ numerator: 10, denominator: 40, pct: 25 });
      expect(period.watches).toEqual({
        numerator: 15,
        denominator: 40,
        pct: 38,
      });
      expect(period.comparison).toEqual(
        comparison([10, 40, 25, 25], [10, 30, 33, 33.3], -8.3),
      );
    }
  });

  it("REQ-13: gives, watches y appOnly suman total, y la gente sin app no cuenta", async () => {
    const numbers = await numbersOf(branches.K);
    for (const dim of numbers.cuts.dimensions) {
      let current = 0;
      for (const row of dim.rows) {
        for (const period of [row.current, row.previous]) {
          expect(
            period.gives.numerator +
              period.watches.numerator +
              period.appOnly.numerator,
            `${dim.key}.${row.key}`,
          ).toBe(period.total);
          expect(period.gives.denominator).toBe(period.total);
        }
        current += row.current.total;
      }
      // 70 con app; los 5 sin app de la sede no están en ninguna fila.
      expect(current, dim.key).toBe(70);
    }
  });

  it("PD-15: con el resto por debajo de 30, la fila es Son muy pocos y no trae comparación", async () => {
    const numbers = await numbersOf(branches.K);
    // Toda la sede es "sin plan" y "menos de 1 mes": el resto es 0.
    for (const [dim, key] of [
      ["plan", "none"],
      ["tenure", "lt1m"],
    ] as const) {
      const row = cutRow(numbers, dim, key);
      expect(row.few).toBe(true);
      expect(row.mark).toEqual({ code: "few", label: "Son muy pocos" });
      expect(row.current.comparison).toBeNull();
      expect(row.previous.comparison).toBeNull();
      expect(row.current.total).toBe(70);
    }
  });

  it("D-13: la antigüedad ajusta solo por asistencia, así que compara aunque las antigüedades no se parezcan", async () => {
    const numbers = await numbersOf(branches.K2);
    expect(dimension(numbers, "tenure").rows.map((r) => r.key)).toEqual([
      "lt1m",
      "gt12m",
    ]);
    const young = cutRow(numbers, "tenure", "lt1m");
    const veteran = cutRow(numbers, "tenure", "gt12m");
    expect(young.few).toBe(false);
    expect(young.current.total).toBe(30);
    expect(young.current.comparison).toEqual(
      comparison([6, 30, 20, 20], [12, 30, 40, 40], -20),
    );
    expect(veteran.current.comparison).toEqual(
      comparison([12, 30, 40, 40], [6, 30, 20, 20], 20),
    );
    expect(veteran.previous.comparison).toEqual(veteran.current.comparison);
    expect(veteran.mark.code).toBe("sustained");
    expect(young.mark.code).toBe("sustained");
  });

  it("el plan ajusta por asistencia y antigüedad: sin ninguna franja en común no hay comparación", async () => {
    const numbers = await numbersOf(branches.K2);
    expect(dimension(numbers, "plan").rows.map((r) => r.key)).toEqual([
      "monthly",
      "none",
    ]);
    // Todos los del plan mensual tienen más de un año y todos los demás menos de
    // un mes: no hay con quién compararlos por antigüedad (a diferencia del corte
    // por antigüedad, que ajusta solo por asistencia).
    for (const key of ["monthly", "none"]) {
      const row = cutRow(numbers, "plan", key);
      expect(row.current.total).toBe(30);
      expect(row.few, key).toBe(true);
      expect(row.mark.code).toBe("few");
      expect(row.current.comparison).toBeNull();
      expect(row.previous.comparison).toBeNull();
    }
    const monthly = cutRow(numbers, "plan", "monthly");
    expect(monthly.label).toBe("Mensual");
    expect(monthly.current.gives).toEqual({
      numerator: 12,
      denominator: 30,
      pct: 40,
    });
  });

  it("sede: una por calle y en orden, sin la que solo tuvo gente antes ni la de España", async () => {
    const numbers = await numbersOf(null);
    const rows = dimension(numbers, "branch").rows;
    expect(rows.map((row) => row.key)).toEqual(
      ["R1", "R2", "R3", "R4", "K", "K2", "N"].map((name) =>
        String(branches[name as keyof typeof branches].id),
      ),
    );
    expect(rows.map((row) => row.label)).toEqual(
      ["R1", "R2", "R3", "R4", "K", "K2", "N"].map(
        (name) => branches[name as keyof typeof branches].name,
      ),
    );
    expect(rows.map((row) => row.current.total)).toEqual([
      70, 59, 66, 60, 70, 60, 5,
    ]);
    const labels = rows.map((row) => row.label);
    expect(labels).not.toContain(P.name);
    expect(labels).not.toContain(E.name);
  });

  it("una sede con gente solo ahora aparece con la quincena anterior en 0 y sin pct", async () => {
    const row = cutRow(await numbersOf(null), "branch", String(branches.N.id));
    expect(row.few).toBe(true);
    expect(row.current.total).toBe(5);
    expect(row.current.gives).toEqual({
      numerator: 3,
      denominator: 5,
      pct: 60,
    });
    expect(row.previous.total).toBe(0);
    expect(row.previous.gives).toEqual({
      numerator: 0,
      denominator: 0,
      pct: null,
    });
  });

  it("REQ-13: cada dimensión suma a todos los que tienen app y España no entra en el resto", async () => {
    const numbers = await numbersOf(null);
    for (const dim of numbers.cuts.dimensions) {
      const sum = dim.rows.reduce((total, row) => total + row.current.total, 0);
      expect(sum, dim.key).toBe(390);
    }
    // iPhone: los 40 de la sede de teléfonos; los 3 de España no se suman.
    const platform = dimension(numbers, "platform");
    expect(cutRow(numbers, "platform", "ios").current.total).toBe(40);
    // Android: 30 de la sede de teléfonos y 31 con avisos de Android en la de rasgos.
    expect(cutRow(numbers, "platform", "android").current.total).toBe(61);
    expect(platform.rows.map((row) => row.key)).toEqual([
      "android",
      "ios",
      "unknown",
    ]);
    expect(cutRow(numbers, "platform", "unknown").current.total).toBe(289);
  });

  it("con España elegida solo se ve España", async () => {
    const numbers = await numbersOf(null, {
      country: "ES",
      quincena: cur.start,
    });
    const rows = dimension(numbers, "branch").rows;
    expect(rows.map((row) => row.label)).toEqual([E.name]);
    expect(rows[0].current.total).toBe(3);
    expect(cutRow(numbers, "platform", "ios").current.total).toBe(3);
  });

  it("PD-15: few es verdadero justo cuando la marca es Son muy pocos, y entonces no hay comparación", async () => {
    const numbers = await numbersOf(null);
    let sustained = 0;
    let few = 0;
    for (const dim of numbers.cuts.dimensions) {
      for (const row of dim.rows) {
        expect(row.few, `${dim.key}.${row.key}`).toBe(row.mark.code === "few");
        if (row.few) {
          few += 1;
          expect(row.current.comparison).toBeNull();
          expect(row.previous.comparison).toBeNull();
        } else {
          if (row.mark.code === "sustained") sustained += 1;
          expect(row.current.comparison).not.toBeNull();
          expect(row.previous.comparison).not.toBeNull();
        }
      }
    }
    expect(few).toBeGreaterThan(0);
    expect(sustained).toBeGreaterThan(0);
  });

  it("REQ-03: cada fila y su lista tienen la misma cantidad, y el motivo empieza con el grupo", async () => {
    const numbers = await numbersOf(null);
    const rows = numbers.cuts.dimensions.flatMap((dim) => dim.rows);
    expect(rows.length).toBeGreaterThan(10);
    for (const row of rows) {
      const list = await getPeople(app, token, {
        country: AR,
        list: row.listKey,
      });
      expect(list.status, `${row.listKey}: ${list.raw}`).toBe(200);
      expect(list.body.total, row.listKey).toBe(row.current.total);
      expect(list.body.people.length, row.listKey).toBe(row.current.total);
      expect(list.body.subtitle).toBe(
        "Alumnos con app que vinieron en la quincena.",
      );
      for (const person of list.body.people) {
        expect(person.reason, row.listKey).toMatch(
          /^(Da|Mira|Con app, sin comunidad): /,
        );
      }
    }
  });

  it("REQ-03: el motivo de quien mira es el de la maqueta y el título lleva la sede elegida", async () => {
    const list = await getPeople(app, token, {
      country: AR,
      branchId: branches.K.id,
      list: "cut.platform.android",
    });
    expect(list.status, list.raw).toBe(200);
    expect(list.body.title).toBe(`Android en ${branches.K.name}`);
    const person = list.body.people.find(
      (candidate) => candidate.userId === kAndroidWatchWithTwoLists.id,
    );
    expect(person?.reason).toBe("Mira: abrió 2 listas, recibió 0");
    expect(list.body.people.length).toBe(30);
  });

  it("T-231-11: con una sede elegida, la lista de otra sede está vacía y no dice cuál es", async () => {
    const list = await getPeople(app, token, {
      country: AR,
      branchId: branches.K.id,
      list: `cut.branch.${branches.R1.id}`,
    });
    expect(list.status, list.raw).toBe(200);
    expect(list.body.total).toBe(0);
    expect(list.body.people).toEqual([]);
    expect(list.raw).not.toContain(branches.R1.name);
  });

  it("claves de corte inventadas dan 400", async () => {
    for (const bad of [
      "cut.nada.android",
      "cut.platform.symbian",
      "cut.branch.abc",
      "cut.branch.012",
      "cut.branch",
      "cut.platform.android.x",
    ]) {
      const res = await getPeople(app, token, { country: AR, list: bad });
      expect(res.status, bad).toBe(400);
    }
  });
});

describe("REQ-13: forma y coincidencia con el servicio", () => {
  it("todo porcentaje de rasgos y cortes trae su base, y HTTP coincide con el servicio", async () => {
    for (const filters of [
      { country: AR as const },
      { country: AR as const, branchId: branches.K.id },
    ]) {
      const body = await expectHttpMatchesService(app, token, filters, [
        "traits.rows",
        "cuts.dimensions",
        "near.rows",
      ]);
      expect(assertPctHasBase(body)).toBeGreaterThan(50);
    }
    const inK = await numbersOf(branches.K);
    expect(
      cutRow(inK, "platform", "android").current.comparison,
    ).not.toBeNull();
  });
});
