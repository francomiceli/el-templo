/**
 * Fase 231 (plan 04, tarea 1) — "a un paso" de Comunidad por HTTP.
 *
 * Contra MySQL real. Una sola siembra en `beforeAll`, una persona por caso (con
 * el nombre del caso en `P`). Lo esperado se escribe a mano a partir de la
 * siembra, nunca con el código que se prueba. Ninguna fecha ni id fijo: las
 * quincenas salen de `periodsFor`.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import { cleanAllTestData, createTestApp } from "../helpers";
import { ownerToken } from "../encuentros/_fixtures";
import { addDays } from "../../src/modules/shared/date-utils";
import type {
  CommunityNumbers,
  GroupKey,
  Quincena,
} from "../../src/modules/analytics/community-types";
import {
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
  seedPeerGift,
  seedPerson,
  type ComBranch,
  type ComPerson,
} from "./_community-fixtures";

const TZ = "America/Argentina/Buenos_Aires";

let app: FastifyInstance;
let token: string;
let cur: Quincena;
let prev: Quincena;
let A: ComBranch;
let B: ComBranch;
let C: ComBranch; // sede vacía
let giver: ComPerson; // da regalos sin asistir (no entra en ningún grupo)
let coach: ComPerson;
const classOf = new Map<number, number>();
/** Cada persona sembrada, por el nombre de su caso. */
const P: Record<string, ComPerson> = {};

async function seedCase(
  key: string,
  opts: {
    branch?: ComBranch;
    cur?: { group: GroupKey; attendances: number; lists?: number };
    prev?: { group: GroupKey; attendances: number; lists?: number };
    consent?: "acepto" | "no_acepto";
  },
): Promise<ComPerson> {
  const branch = opts.branch ?? A;
  const person = await seedPerson(app, { branchId: branch.id });
  P[key] = person;
  for (const [quincena, presence] of [
    [cur, opts.cur],
    [prev, opts.prev],
  ] as const) {
    if (presence === undefined) continue;
    await seedInGroup(app, {
      userId: person.id,
      quincena,
      group: presence.group,
      branchId: branch.id,
      scheduleId: classOf.get(branch.id) ?? null,
      attendances: presence.attendances,
      count: presence.lists,
      receiverUserId: giver.id,
      tz: TZ,
    });
  }
  if (opts.consent !== undefined) {
    await seedConsent(app, { userId: person.id, value: opts.consent });
  }
  return person;
}

/** Un regalo de un compañero al caso `key`, de la clase del día `day`. */
async function giftFromPeer(
  key: string,
  day: string,
  branch: ComBranch = A,
): Promise<void> {
  await seedPeerGift(app, {
    giverUserId: giver.id,
    receiverUserId: P[key].id,
    branchId: branch.id,
    scheduleId: classOf.get(branch.id) ?? 0,
    sessionDate: day,
    givenAt: instant(day, "20:00", TZ),
  });
}

async function giftFromCoach(key: string, day: string): Promise<void> {
  await seedCoachGift(app, {
    coachUserId: coach.id,
    receiverUserId: P[key].id,
    branchId: A.id,
    scheduleId: classOf.get(A.id) ?? 0,
    sessionDate: day,
    givenAt: instant(day, "20:00", TZ),
  });
}

beforeAll(async () => {
  app = await createTestApp();
  await cleanAllTestData(app);
  token = await ownerToken(app);
  ({ current: cur, previous: prev } = periodsFor(TZ));
  A = await seedBranch(app, { tz: TZ });
  B = await seedBranch(app, { tz: TZ });
  C = await seedBranch(app, { tz: TZ });
  for (const branch of [A, B]) {
    classOf.set(branch.id, await seedClass(app, { branchId: branch.id }));
  }
  giver = await seedPerson(app, { branchId: A.id });
  coach = await seedPerson(app, { branchId: A.id, role: "coach" });

  // --- el cartel: con app, sin comunidad ---------------------------------------
  await seedCase("accepted3", {
    cur: { group: "app_only", attendances: 3 },
    consent: "acepto",
  });
  await seedCase("accepted2", {
    cur: { group: "app_only", attendances: 2 },
    consent: "acepto",
  });
  await seedCase("unanswered3", { cur: { group: "app_only", attendances: 3 } });
  await seedCase("unanswered2", { cur: { group: "app_only", attendances: 2 } });
  await seedCase("declined3", {
    cur: { group: "app_only", attendances: 3 },
    consent: "no_acepto",
  });
  await seedCase("declined2", {
    cur: { group: "app_only", attendances: 2 },
    consent: "no_acepto",
  });
  // Aceptó el cartel pero ya usa comunidad o no abrió la app: no está a un paso.
  await seedCase("acceptedGives", {
    cur: { group: "gives", attendances: 4 },
    consent: "acepto",
  });
  await seedCase("acceptedNoApp", {
    cur: { group: "no_app", attendances: 4 },
    consent: "acepto",
  });
  // Cuatro asistencias, con la app: entra por las tres de los que aceptaron.
  await seedCase("accepted4B", {
    branch: B,
    cur: { group: "app_only", attendances: 4 },
    consent: "acepto",
  });

  // --- miran y nunca recibieron --------------------------------------------------
  await seedCase("watch5", { cur: { group: "watches", attendances: 5 } });
  await seedCase("watch4", { cur: { group: "watches", attendances: 4 } });
  await seedCase("watch5B", {
    branch: B,
    cur: { group: "watches", attendances: 5 },
  });
  // Recibió de un compañero el último día de la quincena: ya no es "nunca".
  await seedCase("watch5PeerLastDay", {
    cur: { group: "watches", attendances: 5 },
  });
  await giftFromPeer("watch5PeerLastDay", dayInQuincena(cur, 13));
  await seedCase("watch5CoachLastDay", {
    cur: { group: "watches", attendances: 5 },
  });
  await giftFromCoach("watch5CoachLastDay", dayInQuincena(cur, 13));
  // Meses antes de la quincena: sigue contando (no hay límite hacia atrás).
  await seedCase("watch5Months", { cur: { group: "watches", attendances: 5 } });
  await giftFromPeer("watch5Months", addDays(cur.start, -90));
  // Al día siguiente del cierre: para esta quincena todavía no había recibido.
  await seedCase("watch5NextDay", {
    cur: { group: "watches", attendances: 5 },
  });
  await giftFromPeer("watch5NextDay", addDays(cur.end, 1));
  // Un regalo anulado no es un regalo.
  await seedCase("watch5Voided", { cur: { group: "watches", attendances: 5 } });
  await seedPeerGift(app, {
    giverUserId: giver.id,
    receiverUserId: P.watch5Voided.id,
    branchId: A.id,
    scheduleId: classOf.get(A.id) ?? 0,
    sessionDate: dayInQuincena(cur, 3),
    givenAt: instant(dayInQuincena(cur, 3), "20:00", TZ),
    status: "anulado",
  });

  // --- la columna anterior -------------------------------------------------------
  // Miraba 5 veces y recibió por primera vez en la quincena actual: en la
  // anterior sigue contando, en la actual ya no.
  await seedCase("watchFirstGiftNow", {
    prev: { group: "watches", attendances: 5 },
    cur: { group: "watches", attendances: 5 },
  });
  await giftFromPeer("watchFirstGiftNow", dayInQuincena(cur, 2));
  // Estuvo a un paso la quincena anterior y esta ya no vino.
  await seedCase("acceptedBefore", {
    prev: { group: "app_only", attendances: 3 },
    consent: "acepto",
  });
  // La respuesta al cartel es la de hoy, también para la quincena anterior.
  await seedCase("unansweredBoth", {
    prev: { group: "app_only", attendances: 3 },
    cur: { group: "app_only", attendances: 3 },
  });
  await seedCase("declinedBefore", {
    prev: { group: "app_only", attendances: 4 },
    consent: "no_acepto",
  });
}, 480_000);

afterAll(async () => {
  await cleanAllTestData(app);
  await cleanupCommunity(app);
  await app.close();
});

type NearRow = CommunityNumbers["near"]["rows"][number];

async function nearRows(
  query: Record<string, number | string | undefined> = {},
): Promise<NearRow[]> {
  const res = await getNumbers(app, token, query);
  expect(res.status, res.raw).toBe(200);
  return res.body.near.rows;
}

async function namesIn(
  listKey: string,
  query: Record<string, number | string | undefined> = {},
): Promise<number[]> {
  const res = await getPeople(app, token, { ...query, list: listKey });
  expect(res.status, res.raw).toBe(200);
  return res.body.people.map((person) => person.userId).sort((a, b) => a - b);
}

const idsOf = (...keys: string[]): number[] =>
  keys.map((key) => P[key].id).sort((a, b) => a - b);

describe("B-3: a un paso", () => {
  it("la respuesta trae siempre las cuatro filas en orden, aunque estén en 0", async () => {
    const rows = await nearRows({ branchId: C.id });
    expect(rows.map((row) => row.key)).toEqual([
      "accepted",
      "unanswered",
      "watchers",
      "declined",
    ]);
    for (const row of rows) {
      expect(row.current).toBe(0);
      expect(row.previous).toBe(0);
    }
  });

  it("solo la última fila va aparte, con los textos de la maqueta", async () => {
    const rows = await nearRows({ branchId: A.id });
    expect(rows.map((row) => row.aside)).toEqual([false, false, false, true]);
    expect(rows.map((row) => row.label)).toEqual([
      "Aceptaron el cartel y no usan comunidad",
      "Todavía no respondieron el cartel",
      "Miran y nunca recibieron Aura",
      "Dijeron que no al cartel",
    ]);
    expect(rows[0].definition).toBe(
      "Vinieron 3 o más veces, abren la app, no abrieron listas ni regalaron.",
    );
    expect(rows.map((row) => row.listKey)).toEqual([
      "near.accepted",
      "near.unanswered",
      "near.watchers",
      "near.declined",
    ]);
  });

  it("REQ-04: con app y sin comunidad, 3 asistencias entran y 2 no, partidos por el cartel", async () => {
    const options = { branchId: A.id };
    expect(await namesIn("near.accepted", options)).toEqual(idsOf("accepted3"));
    expect(await namesIn("near.unanswered", options)).toEqual(
      idsOf("unanswered3", "unansweredBoth"),
    );
    expect(await namesIn("near.declined", options)).toEqual(idsOf("declined3"));
    // Los que ya dan o no abrieron la app no están en ninguna fila.
    for (const row of ["accepted", "unanswered", "declined", "watchers"]) {
      const ids = await namesIn(`near.${row}`, options);
      expect(ids).not.toContain(P.acceptedGives.id);
      expect(ids).not.toContain(P.acceptedNoApp.id);
    }
  });

  it("REQ-04: quien dijo que no al cartel nunca está en las filas de a un paso", async () => {
    const rows = await nearRows({ branchId: A.id });
    const declined = rows[3];
    expect(declined.aside).toBe(true);
    const everyOther = [
      ...(await namesIn("near.accepted", { branchId: A.id })),
      ...(await namesIn("near.unanswered", { branchId: A.id })),
      ...(await namesIn("near.watchers", { branchId: A.id })),
    ];
    expect(everyOther).not.toContain(P.declined3.id);
  });

  it("REQ-05: mira con 5 asistencias y sin regalos entra; con 4 no", async () => {
    const ids = await namesIn("near.watchers", { branchId: A.id });
    expect(ids).toContain(P.watch5.id);
    expect(ids).not.toContain(P.watch4.id);
  });

  it("REQ-05: recibir de un compañero o de un profe el último día de la quincena, o meses antes, lo saca", async () => {
    const ids = await namesIn("near.watchers", { branchId: A.id });
    expect(ids).not.toContain(P.watch5PeerLastDay.id);
    expect(ids).not.toContain(P.watch5CoachLastDay.id);
    expect(ids).not.toContain(P.watch5Months.id);
  });

  it("REQ-05: un regalo del día siguiente al cierre, o anulado, no lo saca", async () => {
    const ids = await namesIn("near.watchers", { branchId: A.id });
    expect(ids).toContain(P.watch5NextDay.id);
    expect(ids).toContain(P.watch5Voided.id);
  });

  it("REQ-05: la fila de los que miran trae exactamente a quienes cumplen", async () => {
    expect(await namesIn("near.watchers", { branchId: A.id })).toEqual(
      idsOf("watch5", "watch5NextDay", "watch5Voided"),
    );
  });

  it("en la columna anterior, quien recibió por primera vez en la quincena actual sigue contando", async () => {
    const rows = await nearRows({ branchId: A.id });
    const watchers = rows[2];
    // Antes: solo `watchFirstGiftNow` (recibió recién en la actual).
    expect(watchers.previous).toBe(1);
    // Ahora: los tres de arriba; `watchFirstGiftNow` ya recibió.
    expect(watchers.current).toBe(3);
  });

  it("las cantidades de la quincena anterior salen de la quincena anterior", async () => {
    const rows = await nearRows({ branchId: A.id });
    // acceptedBefore (acepto), unansweredBoth, declinedBefore.
    expect(rows.map((row) => row.previous)).toEqual([1, 1, 1, 1]);
  });

  it("REQ-03: cada fila y su lista tienen la misma cantidad, con y sin sede", async () => {
    for (const query of [{}, { branchId: A.id }, { branchId: B.id }]) {
      const rows = await nearRows(query);
      for (const row of rows) {
        const list = await getPeople(app, token, {
          ...query,
          list: row.listKey,
        });
        expect(list.status, list.raw).toBe(200);
        expect(list.body.total, `${row.key} ${JSON.stringify(query)}`).toBe(
          row.current,
        );
        expect(list.body.people.length).toBe(row.current);
      }
    }
  });

  it("sin sede suma las sedes y con sede cada una cuenta lo suyo", async () => {
    const all = await nearRows();
    const inA = await nearRows({ branchId: A.id });
    const inB = await nearRows({ branchId: B.id });
    // B: accepted4B (4 asistencias, aceptó) y watch5B.
    expect(inB.map((row) => row.current)).toEqual([1, 0, 1, 0]);
    expect(inA.map((row) => row.current)).toEqual([1, 2, 3, 1]);
    expect(all.map((row) => row.current)).toEqual([2, 2, 4, 1]);
  });

  it("el título de la lista es la etiqueta de la fila y el subtítulo su definición", async () => {
    const list = await getPeople(app, token, {
      list: "near.declined",
      branchId: A.id,
    });
    expect(list.body.title).toBe(`Dijeron que no al cartel en ${A.name}`);
    expect(list.body.subtitle).toBe(
      "Vienen 3 o más veces y abren la app. No están a un paso.",
    );
    expect(list.body.people[0].reason).toBe("dijo que no al cartel");
  });

  it("claves de a un paso inventadas dan 400", async () => {
    for (const bad of ["near.nadie", "near", "near.accepted.x"]) {
      const res = await getPeople(app, token, { list: bad });
      expect(res.status, bad).toBe(400);
    }
  });

  it("la respuesta HTTP coincide entera con la del servicio, con a un paso con datos", async () => {
    await expectHttpMatchesService(app, token, { country: "AR" }, [
      "near.rows",
    ]);
    await expectHttpMatchesService(
      app,
      token,
      { country: "AR", branchId: A.id },
      ["near.rows"],
    );
  });
});
