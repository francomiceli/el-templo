/**
 * Fase 231 (plan 02, tarea 1) — grupos, sede y bordes de zona de la ficha de
 * cada alumno (`loadCommunityDataset` + `buildPeriodPeople`).
 *
 * Contra MySQL real. Una sola siembra en `beforeAll` con una persona por caso:
 * las personas no se pisan entre sí. Ninguna fecha ni id fijo: las quincenas
 * salen de `periodsFor()` y las personas de `seedPerson`.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { cleanAllTestData, createTestApp } from "../helpers";
import {
  seedSecondTenant,
  limpiarSegundoGimnasio,
  TENANT_DOS,
  type SegundoGimnasio,
} from "../fixtures/second-tenant";
import { addDays } from "../../src/modules/shared/date-utils";
import {
  GROUPS,
  previousQuincena,
} from "../../src/modules/analytics/community-definitions";
import {
  ID_BATCH_SIZE,
  inBatches,
  loadCommunityDataset,
  type CommunityDataset,
} from "../../src/modules/analytics/community-loader";
import {
  buildPeriodPeople,
  inScope,
  type PersonInPeriod,
} from "../../src/modules/analytics/community-people";
import type { Quincena } from "../../src/modules/analytics/community-types";
import {
  COM_CTX,
  cleanupCommunity,
  dayInQuincena,
  instant,
  periodsFor,
  seedBranch,
  seedClass,
  seedCoachGift,
  seedListOpen,
  seedLogin,
  seedPeerGift,
  seedPerson,
  seedVisit,
  type ComBranch,
  type ComPerson,
} from "./_community-fixtures";

const TZ = "America/Argentina/Buenos_Aires";
const MADRID = "Europe/Madrid";

let app: FastifyInstance;
let gym2: SegundoGimnasio;
let cur: Quincena;
let prev: Quincena;
let A: ComBranch;
let B: ComBranch;
let M: ComBranch;
let classA: number;
let classB: number;
let classM: number;
let dataset: CommunityDataset;
let curPeople: Map<number, PersonInPeriod>;
let prevPeople: Map<number, PersonInPeriod>;

/** Personas por nombre de caso. */
const P: Record<string, ComPerson> = {};

async function newPerson(
  key: string,
  branch: ComBranch = A,
  extra: { bonified?: boolean } = {},
): Promise<ComPerson> {
  const person = await seedPerson(app, { branchId: branch.id, ...extra });
  P[key] = person;
  return person;
}

async function visit(
  person: ComPerson,
  quincena: Pick<Quincena, "start">,
  offset: number,
  branch: ComBranch = A,
  scheduleId: number | null = null,
): Promise<number> {
  return seedVisit(app, {
    userId: person.id,
    branchId: branch.id,
    scheduleId:
      scheduleId ?? (branch === M ? classM : branch === B ? classB : classA),
    sessionDate: dayInQuincena(quincena, offset),
  });
}

const curOf = (key: string): PersonInPeriod | undefined =>
  curPeople.get(P[key].id);
const prevOf = (key: string): PersonInPeriod | undefined =>
  prevPeople.get(P[key].id);

beforeAll(async () => {
  app = await createTestApp();
  await cleanAllTestData(app);
  gym2 = await seedSecondTenant(app);

  ({ current: cur, previous: prev } = periodsFor(TZ));
  A = await seedBranch(app, { tz: TZ });
  B = await seedBranch(app, { tz: TZ });
  M = await seedBranch(app, { tz: MADRID, country: "ES" });
  classA = await seedClass(app, { branchId: A.id });
  classB = await seedClass(app, { branchId: B.id });
  classM = await seedClass(app, { branchId: M.id });

  // --- un alumno por grupo --------------------------------------------------
  const gives = await newPerson("gives");
  await visit(gives, cur, 1);
  const receiver = await newPerson("receiver");
  await visit(receiver, cur, 1);
  await seedPeerGift(app, {
    giverUserId: gives.id,
    receiverUserId: receiver.id,
    branchId: A.id,
    scheduleId: classA,
    sessionDate: dayInQuincena(cur, 1),
    givenAt: instant(dayInQuincena(cur, 1), "20:00", TZ),
  });
  // Dio y además miró: sigue siendo Da.
  await seedListOpen(app, {
    userId: gives.id,
    scheduleId: classA,
    sessionDate: dayInQuincena(cur, 2),
    first: instant(dayInQuincena(cur, 2), "12:00", TZ),
  });

  const watches = await newPerson("watches");
  await visit(watches, cur, 1);
  await seedListOpen(app, {
    userId: watches.id,
    scheduleId: classA,
    sessionDate: dayInQuincena(cur, 3),
    first: instant(dayInQuincena(cur, 3), "12:00", TZ),
  });
  // Miró y abrió la app: Mira.
  await seedLogin(app, {
    userId: watches.id,
    at: instant(dayInQuincena(cur, 3), "09:00", TZ),
  });

  const appOnly = await newPerson("appOnly");
  await visit(appOnly, cur, 1);
  await seedLogin(app, {
    userId: appOnly.id,
    at: instant(dayInQuincena(cur, 5), "09:00", TZ),
  });

  const noApp = await newPerson("noApp");
  await visit(noApp, cur, 1);

  // Una cuenta bonificada sí entra (D-14).
  const bonified = await newPerson("bonified", A, { bonified: true });
  await visit(bonified, cur, 1);

  // --- quienes NO entran ----------------------------------------------------
  const coach = await seedPerson(app, { branchId: A.id, role: "coach" });
  P.coach = coach;
  await visit(coach, cur, 1);
  const deleted = await seedPerson(app, { branchId: A.id, deleted: true });
  P.deleted = deleted;
  await visit(deleted, cur, 1);
  const outside = await newPerson("outside");
  await visit(outside, { start: addDays(prev.start, -3) }, 0);
  await seedVisit(app, {
    userId: outside.id,
    branchId: A.id,
    scheduleId: classA,
    sessionDate: addDays(cur.end, 1),
  });
  // Un alumno del gimnasio 2, con todo lo que tiene un alumno.
  const gym2Member = gym2.socios[0];
  await seedVisit(app, {
    userId: gym2Member.id,
    branchId: gym2.branchId,
    scheduleId: gym2.scheduleId,
    sessionDate: dayInQuincena(cur, 1),
    ctx: { tenantId: TENANT_DOS },
  });
  await seedLogin(app, {
    userId: gym2Member.id,
    at: instant(dayInQuincena(cur, 1), "10:00", TZ),
    ctx: { tenantId: TENANT_DOS },
  });

  // --- regalos: anulado, de profe, del último domingo, borde del rango -------
  const voider = await newPerson("voidGiver");
  await visit(voider, cur, 1);
  const voidReceiver = await newPerson("voidReceiver");
  await visit(voidReceiver, cur, 1);
  await seedPeerGift(app, {
    giverUserId: voider.id,
    receiverUserId: voidReceiver.id,
    branchId: A.id,
    scheduleId: classA,
    sessionDate: dayInQuincena(cur, 1),
    givenAt: instant(dayInQuincena(cur, 1), "20:00", TZ),
    status: "anulado",
  });

  const coachReceiver = await newPerson("coachReceiver");
  await visit(coachReceiver, cur, 1);
  await seedCoachGift(app, {
    coachUserId: coach.id,
    receiverUserId: coachReceiver.id,
    branchId: A.id,
    scheduleId: classA,
    sessionDate: dayInQuincena(cur, 1),
    givenAt: instant(dayInQuincena(cur, 1), "20:00", TZ),
  });

  // Dato raro: un regalo de profe cuyo autor también asistió como alumno. El
  // grupo Da mira el tipo del regalo (PD-06), no quién lo firma.
  const oddCoach = await newPerson("coachGiftFromAttendee");
  await visit(oddCoach, cur, 1);
  await seedCoachGift(app, {
    coachUserId: oddCoach.id,
    receiverUserId: coachReceiver.id,
    branchId: A.id,
    scheduleId: classA,
    sessionDate: dayInQuincena(cur, 2),
    givenAt: instant(dayInQuincena(cur, 2), "20:00", TZ),
  });

  // Clase del último domingo de la quincena anterior, regalo dado el lunes.
  const sunday = await newPerson("sundayGiver");
  const sundayVisit = await visit(sunday, prev, 13);
  await visit(sunday, cur, 2);
  const sundayReceiver = await newPerson("sundayReceiver");
  await visit(sundayReceiver, prev, 13);
  await seedPeerGift(app, {
    giverUserId: sunday.id,
    receiverUserId: sundayReceiver.id,
    branchId: A.id,
    scheduleId: classA,
    sessionDate: dayInQuincena(prev, 13),
    giverAttendanceId: sundayVisit,
    givenAt: instant(dayInQuincena(cur, 0), "10:00", TZ),
  });

  // Borde del rango en la quincena anterior: la clase (domingo anterior) queda
  // fuera de todo el rango cargado, el regalo entra solo por `created_at`.
  const edge = await newPerson("edgeGiver");
  await visit(edge, prev, 2);
  await visit(edge, cur, 2);
  const edgeReceiver = await newPerson("edgeReceiver");
  await visit(edgeReceiver, prev, 2);
  await seedPeerGift(app, {
    giverUserId: edge.id,
    receiverUserId: edgeReceiver.id,
    branchId: A.id,
    scheduleId: classA,
    sessionDate: addDays(prev.start, -1),
    givenAt: instant(dayInQuincena(prev, 0), "10:00", TZ),
  });

  // D-05: lo recibido después del cierre no cuenta en la quincena anterior.
  const lateReceiver = await newPerson("lateReceiver");
  await visit(lateReceiver, prev, 1);
  await visit(lateReceiver, cur, 1);
  const lateGiver = await newPerson("lateGiver");
  await visit(lateGiver, cur, 4);
  await seedPeerGift(app, {
    giverUserId: lateGiver.id,
    receiverUserId: lateReceiver.id,
    branchId: A.id,
    scheduleId: classA,
    sessionDate: dayInQuincena(cur, 4),
    givenAt: instant(dayInQuincena(cur, 4), "20:00", TZ),
  });

  // --- D-21: primera apertura de la app ---------------------------------------
  const old = await newPerson("openedMonthsAgo");
  await visit(old, cur, 1);
  await seedLogin(app, {
    userId: old.id,
    at: instant(addDays(cur.start, -120), "12:00", TZ),
  });

  const after1 = await newPerson("firstLoginNextDay");
  await visit(after1, cur, 1);
  await seedLogin(app, {
    userId: after1.id,
    at: instant(addDays(cur.end, 1), "12:00", TZ),
  });
  const after2 = await newPerson("firstLoginTwoDays");
  await visit(after2, cur, 1);
  await seedLogin(app, {
    userId: after2.id,
    at: instant(addDays(cur.end, 2), "12:00", TZ),
  });

  const list1 = await newPerson("firstListNextDay");
  await visit(list1, cur, 1);
  await seedListOpen(app, {
    userId: list1.id,
    scheduleId: classA,
    sessionDate: cur.end,
    first: instant(addDays(cur.end, 1), "12:00", TZ),
  });
  const list2 = await newPerson("firstListTwoDays");
  await visit(list2, cur, 1);
  await seedListOpen(app, {
    userId: list2.id,
    scheduleId: classA,
    sessionDate: cur.end,
    first: instant(addDays(cur.end, 2), "12:00", TZ),
  });

  const gift1 = await newPerson("firstGiftNextDay");
  await visit(gift1, cur, 1);
  await seedPeerGift(app, {
    giverUserId: gift1.id,
    receiverUserId: receiver.id,
    branchId: A.id,
    scheduleId: classA,
    sessionDate: cur.end,
    givenAt: instant(addDays(cur.end, 1), "12:00", TZ),
  });
  const gift2 = await newPerson("firstGiftTwoDays");
  await visit(gift2, cur, 1);
  await seedPeerGift(app, {
    giverUserId: gift2.id,
    receiverUserId: receiver.id,
    branchId: A.id,
    scheduleId: classA,
    sessionDate: cur.end,
    givenAt: instant(addDays(cur.end, 2), "12:00", TZ),
  });

  // Abrir en la quincena actual no cambia la anterior.
  const later = await newPerson("firstLoginInCurrent");
  await visit(later, prev, 2);
  await visit(later, cur, 2);
  await seedLogin(app, {
    userId: later.id,
    at: instant(dayInQuincena(cur, 3), "12:00", TZ),
  });

  // --- REQ-12: bordes de zona -------------------------------------------------
  const listSundayLate = await newPerson("listSunday2330");
  await visit(listSundayLate, prev, 1);
  await visit(listSundayLate, cur, 1);
  await seedListOpen(app, {
    userId: listSundayLate.id,
    scheduleId: classA,
    sessionDate: dayInQuincena(prev, 13),
    first: instant(dayInQuincena(prev, 13), "23:30", TZ),
  });
  const listMondayEarly = await newPerson("listMonday0030");
  await visit(listMondayEarly, prev, 1);
  await visit(listMondayEarly, cur, 1);
  await seedListOpen(app, {
    userId: listMondayEarly.id,
    scheduleId: classA,
    sessionDate: dayInQuincena(cur, 0),
    first: instant(dayInQuincena(cur, 0), "00:30", TZ),
  });
  const loginSundayLate = await newPerson("loginSunday2330");
  await visit(loginSundayLate, prev, 1);
  await visit(loginSundayLate, cur, 1);
  await seedLogin(app, {
    userId: loginSundayLate.id,
    at: instant(dayInQuincena(prev, 13), "23:30", TZ),
  });
  const loginMondayEarly = await newPerson("loginMonday0030");
  await visit(loginMondayEarly, prev, 1);
  await visit(loginMondayEarly, cur, 1);
  await seedLogin(app, {
    userId: loginMondayEarly.id,
    at: instant(dayInQuincena(cur, 0), "00:30", TZ),
  });

  // El mismo instante para una persona de Barcelona y una de Buenos Aires.
  const sameInstant = instant(dayInQuincena(cur, 0), "00:30", MADRID);
  const inMadrid = await newPerson("madridSameInstant", M);
  await visit(inMadrid, prev, 1, M);
  await visit(inMadrid, cur, 1, M);
  await seedListOpen(app, {
    userId: inMadrid.id,
    scheduleId: classM,
    sessionDate: dayInQuincena(cur, 0),
    first: sameInstant,
  });
  const inBuenosAires = await newPerson("buenosAiresSameInstant");
  await visit(inBuenosAires, prev, 1);
  await visit(inBuenosAires, cur, 1);
  await seedListOpen(app, {
    userId: inBuenosAires.id,
    scheduleId: classA,
    sessionDate: dayInQuincena(cur, 0),
    first: sameInstant,
  });

  // Primera apertura en una quincena y última en la otra: cuenta en las dos.
  const spans = await newPerson("listSpansBoth");
  await visit(spans, prev, 1);
  await visit(spans, cur, 1);
  await seedListOpen(app, {
    userId: spans.id,
    scheduleId: classA,
    sessionDate: dayInQuincena(prev, 3),
    first: instant(dayInQuincena(prev, 3), "12:00", TZ),
    last: instant(dayInQuincena(cur, 3), "12:00", TZ),
  });

  // Regalo con clase en la quincena pero dado mucho después (carga tardía): igual es Da.
  const lateGiven = await newPerson("lateGivenGift");
  await visit(lateGiven, cur, 1);
  await seedPeerGift(app, {
    giverUserId: lateGiven.id,
    receiverUserId: receiver.id,
    branchId: A.id,
    scheduleId: classA,
    sessionDate: dayInQuincena(cur, 1),
    givenAt: instant(addDays(cur.end, 8), "12:00", TZ),
  });

  // Los extremos del rango que se pide a la base: lunes 00:30 de Madrid es
  // domingo 23:30 UTC, y el último domingo 23:30 de Buenos Aires ya es lunes UTC.
  const madridFirst = await newPerson("madridMondayFirst", M);
  await visit(madridFirst, prev, 1, M);
  await visit(madridFirst, cur, 1, M);
  await seedLogin(app, {
    userId: madridFirst.id,
    at: instant(dayInQuincena(prev, 0), "00:30", MADRID),
  });
  const lastSunday = await newPerson("loginLastSunday2330");
  await visit(lastSunday, cur, 1);
  await seedLogin(app, {
    userId: lastSunday.id,
    at: instant(cur.end, "23:30", TZ),
  });

  // appDays conserva un día antes y uno después (los embudos los miran).
  const edges = await newPerson("loginsAroundRange");
  await visit(edges, prev, 1);
  await seedLogin(app, {
    userId: edges.id,
    at: instant(addDays(prev.start, -1), "12:00", TZ),
  });
  await seedLogin(app, {
    userId: edges.id,
    at: instant(addDays(prev.start, -2), "12:00", TZ),
  });

  // --- sede de la persona en la quincena ------------------------------------
  const moreInA = await newPerson("moreInA", B);
  for (const offset of [1, 2, 3]) await visit(moreInA, cur, offset, A);
  await visit(moreInA, cur, 4, B);

  const tieLastB = await newPerson("tieLastB");
  await visit(tieLastB, cur, 1, A);
  await visit(tieLastB, cur, 2, A);
  await visit(tieLastB, cur, 3, B);
  await visit(tieLastB, cur, 4, B);

  const tieSameDay = await newPerson("tieSameDay");
  await visit(tieSameDay, cur, 2, B);
  await visit(tieSameDay, cur, 2, A);

  dataset = await loadCommunityDataset(app.db, COM_CTX, {
    current: cur,
    previous: previousQuincena(cur),
  });
  curPeople = buildPeriodPeople(dataset, cur);
  prevPeople = buildPeriodPeople(dataset, prev);
});

afterAll(async () => {
  await cleanAllTestData(app);
  await limpiarSegundoGimnasio(app);
  await cleanupCommunity(app);
  await app.close();
});

describe("grupos (REQ-01)", () => {
  it("REQ-01: cada alumno cae en un grupo y la suma de los cuatro es el total", () => {
    for (const people of [curPeople, prevPeople]) {
      const counts = new Map<string, number>(GROUPS.map((g) => [g.key, 0]));
      for (const person of people.values()) {
        counts.set(person.group, (counts.get(person.group) ?? 0) + 1);
      }
      const sum = [...counts.values()].reduce((a, b) => a + b, 0);
      expect(sum).toBe(people.size);
      expect(people.size).toBeGreaterThan(0);
    }
  });

  it("la ficha lleva el nombre completo de la persona", () => {
    expect(curOf("gives")?.name).toBe(
      `${P.gives.firstName} ${P.gives.lastName}`,
    );
  });

  it("un regalo con clase en la quincena cuenta aunque se haya dado mucho después", () => {
    expect(curOf("lateGivenGift")?.group).toBe("gives");
    expect(curOf("lateGivenGift")?.giftsGiven).toBe(1);
  });

  it("REQ-01: uno que dio y miró es Da; uno que miró y abrió la app, Mira", () => {
    expect(curOf("gives")?.group).toBe("gives");
    expect(curOf("gives")?.giftsGiven).toBe(1);
    expect(curOf("gives")?.listOpens).toBe(1);
    expect(curOf("watches")?.group).toBe("watches");
    expect(curOf("watches")?.appDays).toBeGreaterThan(0);
  });

  it("REQ-01: con app sin comunidad y sin app", () => {
    expect(curOf("appOnly")?.group).toBe("app_only");
    expect(curOf("appOnly")?.hasApp).toBe(true);
    expect(curOf("noApp")?.group).toBe("no_app");
    expect(curOf("noApp")?.hasApp).toBe(false);
  });

  it("D-14: no entran un profe, una cuenta borrada, otro gimnasio ni quien asistió fuera de la quincena; la bonificada sí", () => {
    for (const key of ["coach", "deleted", "outside"]) {
      expect(curPeople.has(P[key].id)).toBe(false);
      expect(prevPeople.has(P[key].id)).toBe(false);
      expect(dataset.members.has(P[key].id)).toBe(false);
    }
    expect(curPeople.has(gym2.socios[0].id)).toBe(false);
    expect(curOf("bonified")?.group).toBe("no_app");
  });

  it("aislamiento: con el gimnasio 2 se ve solo lo del gimnasio 2", async () => {
    const other = await loadCommunityDataset(
      app.db,
      { tenantId: TENANT_DOS },
      { current: cur, previous: prev },
    );
    const people = buildPeriodPeople(other, cur);
    expect([...people.keys()]).toEqual([gym2.socios[0].id]);
    expect(people.get(gym2.socios[0].id)?.group).toBe("app_only");
    expect(people.has(P.gives.id)).toBe(false);
  });

  it("regalo anulado: no cuenta como dado ni como recibido", () => {
    expect(curOf("voidGiver")?.giftsGiven).toBe(0);
    expect(curOf("voidGiver")?.group).toBe("no_app");
    expect(curOf("voidReceiver")?.receivedPeer).toBe(0);
    expect(curOf("voidReceiver")?.receivedEver).toBe(false);
  });

  it("un regalo de profe no hace que nadie sea Da y cuenta como recibido de profe", () => {
    expect(curOf("coachReceiver")?.receivedCoach).toBe(2);
    expect(curOf("coachReceiver")?.receivedPeer).toBe(0);
    expect(curOf("coachReceiver")?.receivedEver).toBe(true);
    expect(curOf("coachReceiver")?.receivedCoach).toBe(2);
    expect(curOf("coachGiftFromAttendee")?.giftsGiven).toBe(0);
    expect(curOf("coachGiftFromAttendee")?.group).toBe("no_app");
    const givers = [...curPeople.values()].filter((p) => p.group === "gives");
    expect(givers.every((p) => p.giftsGiven > 0)).toBe(true);
  });

  it("regalo de la clase del último domingo, dado el lunes: Da en esa quincena (por fecha de clase)", () => {
    expect(prevOf("sundayGiver")?.group).toBe("gives");
    expect(prevOf("sundayGiver")?.giftsGiven).toBe(1);
    expect(prevOf("sundayReceiver")?.receivedPeer).toBe(1);
    expect(curOf("sundayReceiver")).toBeUndefined();
  });

  it("PD-08: regalo dado el primer lunes por la clase del domingo anterior, sin otro uso, es Con app sin comunidad", () => {
    // Quincena actual: la clase es del último domingo de la anterior.
    expect(curOf("sundayGiver")?.group).toBe("app_only");
    expect(curOf("sundayGiver")?.giftsGiven).toBe(0);
    expect(curOf("sundayGiver")?.appDays).toBe(1);
    // Quincena anterior: la clase queda fuera de todo el rango cargado.
    expect(prevOf("edgeGiver")?.group).toBe("app_only");
    expect(prevOf("edgeGiver")?.giftsGiven).toBe(0);
    expect(prevOf("edgeGiver")?.appDays).toBe(1);
    expect(curOf("edgeGiver")?.group).toBe("no_app");
  });

  it("D-05: lo recibido después del cierre no cuenta en la quincena anterior", () => {
    expect(prevOf("lateReceiver")?.receivedEver).toBe(false);
    expect(curOf("lateReceiver")?.receivedEver).toBe(true);
    expect(curOf("lateReceiver")?.receivedPeer).toBe(1);
    expect(prevOf("lateReceiver")?.receivedPeer).toBe(0);
  });
});

describe("D-21: everOpenedApp", () => {
  it("abrió una sola vez meses antes: sí, y su grupo es Sin app", () => {
    expect(curOf("openedMonthsAgo")?.everOpenedApp).toBe(true);
    expect(curOf("openedMonthsAgo")?.hasApp).toBe(false);
    expect(curOf("openedMonthsAgo")?.group).toBe("no_app");
  });

  it("la primera vez el día siguiente al cierre: sí; dos días después: no; nunca: no", () => {
    expect(curOf("firstLoginNextDay")?.everOpenedApp).toBe(true);
    expect(curOf("firstLoginNextDay")?.hasApp).toBe(false);
    expect(curOf("firstLoginTwoDays")?.everOpenedApp).toBe(false);
    expect(curOf("noApp")?.everOpenedApp).toBe(false);
  });

  it("vale también con una lista abierta o con un regalo dado", () => {
    expect(curOf("firstListNextDay")?.everOpenedApp).toBe(true);
    expect(curOf("firstListTwoDays")?.everOpenedApp).toBe(false);
    expect(curOf("firstGiftNextDay")?.everOpenedApp).toBe(true);
    expect(curOf("firstGiftTwoDays")?.everOpenedApp).toBe(false);
  });

  it("abrir en la quincena actual no cambia la anterior", () => {
    expect(prevOf("firstLoginInCurrent")?.everOpenedApp).toBe(false);
    expect(prevOf("firstLoginInCurrent")?.hasApp).toBe(false);
    expect(curOf("firstLoginInCurrent")?.everOpenedApp).toBe(true);
    expect(curOf("firstLoginInCurrent")?.group).toBe("app_only");
  });
});

describe("días de app que conserva el cargador", () => {
  it("guarda un día antes de la primera quincena y uno después de la segunda, sin contarlos adentro", () => {
    const id = P.loginsAroundRange.id;
    const days = dataset.appDays.get(id);
    expect(days?.has(addDays(prev.start, -1))).toBe(true);
    expect(days?.has(addDays(prev.start, -2))).toBe(false);
    expect(prevOf("loginsAroundRange")?.appDays).toBe(0);
    expect(prevOf("loginsAroundRange")?.group).toBe("no_app");

    const after = dataset.appDays.get(P.firstLoginNextDay.id);
    expect(after?.has(addDays(cur.end, 1))).toBe(true);
    expect(dataset.appDays.get(P.firstLoginTwoDays.id)).toBeUndefined();
  });
});

describe("zonas (REQ-12)", () => {
  it("REQ-12: lista abierta el último domingo 23:30 de la sede, Mira en esa quincena", () => {
    expect(prevOf("listSunday2330")?.group).toBe("watches");
    expect(curOf("listSunday2330")?.group).toBe("no_app");
  });

  it("REQ-12: lista abierta el lunes 00:30 de la sede, en la siguiente", () => {
    expect(prevOf("listMonday0030")?.group).toBe("no_app");
    expect(curOf("listMonday0030")?.group).toBe("watches");
  });

  it("REQ-12: un ingreso a la app el domingo 23:30 y el lunes 00:30", () => {
    expect(prevOf("loginSunday2330")?.group).toBe("app_only");
    expect(curOf("loginSunday2330")?.group).toBe("no_app");
    expect(prevOf("loginMonday0030")?.group).toBe("no_app");
    expect(curOf("loginMonday0030")?.group).toBe("app_only");
  });

  it("REQ-12: el mismo instante para una sede de Madrid y una de Buenos Aires cae en quincenas distintas", () => {
    // 00:30 del lunes en Madrid es el domingo a la noche en Buenos Aires.
    expect(curOf("madridSameInstant")?.group).toBe("watches");
    expect(prevOf("madridSameInstant")?.group).toBe("no_app");
    expect(prevOf("buenosAiresSameInstant")?.group).toBe("watches");
    expect(curOf("buenosAiresSameInstant")?.group).toBe("no_app");
  });

  it("REQ-12: los extremos del rango que se pide a la base (Madrid al inicio, Buenos Aires al final)", () => {
    expect(prevOf("madridMondayFirst")?.group).toBe("app_only");
    expect(curOf("madridMondayFirst")?.group).toBe("no_app");
    expect(curOf("loginLastSunday2330")?.group).toBe("app_only");
  });

  it("lista con la primera apertura en una quincena y la última en la otra: cuenta en las dos", () => {
    expect(prevOf("listSpansBoth")?.listOpens).toBe(1);
    expect(curOf("listSpansBoth")?.listOpens).toBe(1);
    expect(prevOf("listSpansBoth")?.group).toBe("watches");
    expect(curOf("listSpansBoth")?.group).toBe("watches");
  });
});

describe("sede de la persona en la quincena", () => {
  it("3 asistencias en A y 1 en B da A aunque la ficha diga B", () => {
    expect(dataset.members.get(P.moreInA.id)?.branchId).toBe(B.id);
    expect(curOf("moreInA")?.branchId).toBe(A.id);
    expect(curOf("moreInA")?.branchName).toBe(A.name);
    expect(curOf("moreInA")?.attendances).toBe(4);
  });

  it("empate: gana la sede de la última asistencia", () => {
    expect(curOf("tieLastB")?.branchId).toBe(B.id);
  });

  it("empate el mismo día: gana el id de sede menor", () => {
    expect(curOf("tieSameDay")?.branchId).toBe(Math.min(A.id, B.id));
  });

  it("inScope filtra por la sede de la quincena y por su país", () => {
    const moreInA = curOf("moreInA");
    const madrid = curOf("madridSameInstant");
    expect(moreInA).toBeDefined();
    expect(madrid).toBeDefined();
    if (!moreInA || !madrid) return;
    // La ficha dice B, la quincena dice A: manda la quincena (T-231-04).
    expect(inScope(moreInA, { branchId: A.id, country: null })).toBe(true);
    expect(inScope(moreInA, { branchId: B.id, country: null })).toBe(false);
    expect(inScope(moreInA, { branchId: null, country: "AR" })).toBe(true);
    expect(inScope(moreInA, { branchId: null, country: "ES" })).toBe(false);
    expect(inScope(madrid, { branchId: null, country: "ES" })).toBe(true);
    expect(inScope(madrid, { branchId: A.id, country: "ES" })).toBe(false);
    expect(inScope(madrid, { branchId: null, country: null })).toBe(true);
  });
});

describe("inBatches", () => {
  it("sin ids no corre nada", async () => {
    const run = vi.fn(async (batch: number[]) => batch);
    expect(await inBatches([], run)).toEqual([]);
    expect(run).not.toHaveBeenCalled();
  });

  it("corta en lotes de ID_BATCH_SIZE y junta los resultados", async () => {
    const ids = Array.from({ length: ID_BATCH_SIZE * 2 + 5 }, (_, i) => i);
    const sizes: number[] = [];
    const out = await inBatches(ids, async (batch) => {
      sizes.push(batch.length);
      return batch;
    });
    expect(sizes.sort((a, b) => b - a)).toEqual([
      ID_BATCH_SIZE,
      ID_BATCH_SIZE,
      5,
    ]);
    expect(out).toHaveLength(ids.length);
  });
});
