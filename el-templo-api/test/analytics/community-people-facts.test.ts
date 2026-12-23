/**
 * Fase 231 (plan 02, tarea 2) — antigüedad, plan, plataforma, cartel y rasgos de
 * la ficha de cada alumno, más la cantidad fija de consultas del cargador.
 *
 * Contra MySQL real, una persona por caso, sin fechas ni ids fijos.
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
import { planReferenceDay } from "../../src/modules/analytics/community-definitions";
import {
  loadCommunityDataset,
  type CommunityDataset,
} from "../../src/modules/analytics/community-loader";
import {
  buildPeriodPeople,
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
  seedConsent,
  seedListOpen,
  seedLogin,
  seedPeople,
  seedPerson,
  seedPhoto,
  seedPlan,
  seedSubscription,
  seedToken,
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
let M: ComBranch;
let classA: number;
let classM: number;
let refDay: string;
let planMonthly: number;
let plan3to4: number;
let plan6m: number;
let planTrial: number;
let dataset: CommunityDataset;
let curPeople: Map<number, PersonInPeriod>;
let prevPeople: Map<number, PersonInPeriod>;

const P: Record<string, ComPerson> = {};

async function newPerson(key: string, branch: ComBranch = A) {
  const person = await seedPerson(app, { branchId: branch.id });
  P[key] = person;
  return person;
}

async function visit(
  person: ComPerson,
  quincena: Pick<Quincena, "start">,
  offset: number,
  opts: {
    branch?: ComBranch;
    scheduleId?: number | null;
    source?: "qr" | "wellhub_manual";
  } = {},
): Promise<number> {
  const branch = opts.branch ?? A;
  return seedVisit(app, {
    userId: person.id,
    branchId: branch.id,
    scheduleId:
      opts.scheduleId === undefined
        ? branch === M
          ? classM
          : classA
        : opts.scheduleId,
    sessionDate: dayInQuincena(quincena, offset),
    source: opts.source,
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
  refDay = planReferenceDay(cur.start);
  A = await seedBranch(app, { tz: TZ });
  M = await seedBranch(app, { tz: MADRID, country: "ES" });
  classA = await seedClass(app, { branchId: A.id });
  classM = await seedClass(app, { branchId: M.id });
  planMonthly = await seedPlan(app, { durationDays: 30 });
  plan3to4 = await seedPlan(app, { durationDays: 90 });
  plan6m = await seedPlan(app, { durationDays: 180 });
  planTrial = await seedPlan(app, { durationDays: 7, isTrial: true });

  // --- antigüedad -------------------------------------------------------------
  const veteran = await newPerson("tenureOldVisit");
  await seedVisit(app, {
    userId: veteran.id,
    branchId: A.id,
    scheduleId: classA,
    sessionDate: addDays(cur.start, -400),
  });
  await visit(veteran, cur, 1);

  const brandNew = await newPerson("tenureFirstInQuincena");
  await visit(brandNew, cur, 3);

  const subOld = await newPerson("tenureSubscription");
  await visit(subOld, cur, 1);
  await seedSubscription(app, {
    userId: subOld.id,
    planId: planMonthly,
    branchId: A.id,
    startDate: addDays(cur.start, -100),
    endDate: addDays(cur.start, -70),
    status: "expired",
  });

  const trialOld = await newPerson("tenureTrialSubscription");
  await visit(trialOld, cur, 1);
  await seedSubscription(app, {
    userId: trialOld.id,
    planId: planTrial,
    branchId: A.id,
    startDate: addDays(cur.start, -400),
    endDate: addDays(cur.start, -393),
    status: "expired",
  });

  const visitFirst = await newPerson("tenureVisitBeforeSubscription");
  await seedVisit(app, {
    userId: visitFirst.id,
    branchId: A.id,
    scheduleId: classA,
    sessionDate: addDays(cur.start, -200),
  });
  await visit(visitFirst, cur, 1);
  await seedSubscription(app, {
    userId: visitFirst.id,
    planId: planMonthly,
    branchId: A.id,
    startDate: addDays(cur.start, -20),
    endDate: addDays(cur.start, 10),
  });

  const subFirst = await newPerson("tenureSubscriptionBeforeVisit");
  await seedVisit(app, {
    userId: subFirst.id,
    branchId: A.id,
    scheduleId: classA,
    sessionDate: addDays(cur.start, -40),
  });
  await visit(subFirst, cur, 1);
  await seedSubscription(app, {
    userId: subFirst.id,
    planId: planMonthly,
    branchId: A.id,
    startDate: addDays(cur.start, -200),
    endDate: addDays(cur.start, -170),
    status: "expired",
  });

  // Franjas distintas en cada quincena.
  const drift = await newPerson("tenureDrifts");
  await seedVisit(app, {
    userId: drift.id,
    branchId: A.id,
    scheduleId: classA,
    sessionDate: addDays(prev.start, -20),
  });
  await visit(drift, prev, 1);
  await visit(drift, cur, 1);

  // --- plan el octavo día -----------------------------------------------------
  const cases: {
    key: string;
    plan: number;
    start: number;
    end: number | null;
    status?: "active" | "cancelled" | "expired";
    cancelledAt?: Date;
    kind?: "paga" | "bonificada";
  }[] = [
    { key: "planValidThatDay", plan: planMonthly, start: -10, end: 0 },
    { key: "planStartsNinthDay", plan: planMonthly, start: 1, end: 30 },
    {
      key: "planCancelledBefore",
      plan: planMonthly,
      start: -20,
      end: 20,
      status: "cancelled",
      cancelledAt: instant(addDays(refDay, -1), "12:00", TZ),
    },
    {
      key: "planCancelledSameDay",
      plan: planMonthly,
      start: -20,
      end: 20,
      status: "cancelled",
      cancelledAt: instant(refDay, "12:00", TZ),
    },
    { key: "planTrial", plan: planTrial, start: -3, end: 4 },
    {
      key: "planBonus",
      plan: planMonthly,
      start: -3,
      end: 20,
      kind: "bonificada",
    },
    { key: "plan3to4", plan: plan3to4, start: -3, end: 80 },
    { key: "plan6m", plan: plan6m, start: -3, end: 170 },
  ];
  for (const c of cases) {
    const person = await newPerson(c.key);
    await visit(person, cur, 1);
    await seedSubscription(app, {
      userId: person.id,
      planId: c.plan,
      branchId: A.id,
      startDate: addDays(refDay, c.start),
      endDate: c.end === null ? null : addDays(refDay, c.end),
      status: c.status ?? "active",
      cancelledAt: c.cancelledAt ?? null,
      membershipKind: c.kind,
    });
  }
  // Dos vigentes el mismo día: gana la de más días.
  const two = await newPerson("planTwoValid");
  await visit(two, cur, 1);
  for (const plan of [planMonthly, plan3to4]) {
    await seedSubscription(app, {
      userId: two.id,
      planId: plan,
      branchId: A.id,
      startDate: addDays(refDay, -5),
      endDate: addDays(refDay, 40),
    });
  }
  // La baja se pasa al día de la zona de ficha (PD-03): 00:30 del día de
  // referencia en Madrid es el día anterior en UTC.
  const madridCancel = await newPerson("planCancelledMadrid", M);
  await visit(madridCancel, cur, 1, { branch: M });
  await seedSubscription(app, {
    userId: madridCancel.id,
    planId: planMonthly,
    branchId: M.id,
    startDate: addDays(refDay, -20),
    endDate: addDays(refDay, 20),
    status: "cancelled",
    cancelledAt: instant(refDay, "00:30", MADRID),
  });

  const wellhub = await newPerson("planWellhubManual");
  await visit(wellhub, cur, 1, { source: "wellhub_manual" });
  const qrOnly = await newPerson("planQrOnly");
  await visit(qrOnly, cur, 1);

  // --- plataforma -------------------------------------------------------------
  const keep = await newPerson("platformLaterWithoutOne");
  await visit(keep, cur, 1);
  await seedLogin(app, {
    userId: keep.id,
    at: instant(addDays(cur.start, -60), "12:00", TZ),
    platform: "android",
  });
  await seedLogin(app, {
    userId: keep.id,
    at: instant(addDays(cur.start, -10), "12:00", TZ),
    platform: null,
  });
  const newest = await newPerson("platformNewestWins");
  await visit(newest, cur, 1);
  await seedLogin(app, {
    userId: newest.id,
    at: instant(addDays(cur.start, -60), "12:00", TZ),
    platform: "android",
  });
  await seedLogin(app, {
    userId: newest.id,
    at: instant(addDays(cur.start, -30), "12:00", TZ),
    platform: "ios",
  });
  const tokenOnly = await newPerson("platformTokenOnly");
  await visit(tokenOnly, cur, 1);
  await seedToken(app, { userId: tokenOnly.id, platform: "ios" });
  const tokenBoth = await newPerson("platformTwoTokens");
  await visit(tokenBoth, cur, 1);
  await seedToken(app, { userId: tokenBoth.id, platform: "ios" });
  await seedToken(app, { userId: tokenBoth.id, platform: "android" });
  const loginBeatsToken = await newPerson("platformLoginBeatsToken");
  await visit(loginBeatsToken, cur, 1);
  await seedToken(app, { userId: loginBeatsToken.id, platform: "ios" });
  await seedLogin(app, {
    userId: loginBeatsToken.id,
    at: instant(addDays(cur.start, -5), "12:00", TZ),
    platform: "web",
  });
  const noData = await newPerson("platformNoData");
  await visit(noData, cur, 1);

  // --- compañeros habituales ------------------------------------------------
  const habitual = await newPerson("partnersThree");
  const habitualTwo = await newPerson("partnersTwo");
  const habitualShort = await newPerson("partnersTwoClasses");
  const mates = [
    await newPerson("mateA"),
    await newPerson("mateB"),
    await newPerson("mateC"),
  ];
  const coachMate = await seedPerson(app, { branchId: A.id, role: "coach" });
  // Tres clases con los mismos tres compañeros.
  for (const offset of [1, 2, 3]) {
    for (const person of [habitual, ...mates]) await visit(person, cur, offset);
  }
  // Dos compañeros (y un profe que no suma) en tres clases.
  for (const offset of [4, 5, 6]) {
    for (const person of [habitualTwo, mates[0], mates[1], coachMate]) {
      await visit(person, cur, offset);
    }
  }
  // Tres compañeros pero en solo dos clases.
  for (const offset of [7, 8]) {
    for (const person of [habitualShort, ...mates])
      await visit(person, cur, offset);
  }
  // Sin horario no cuenta, aunque coincidan en la misma fecha tres veces.
  const noSchedule = [
    await newPerson("noScheduleA"),
    await newPerson("noScheduleB"),
    await newPerson("noScheduleC"),
    await newPerson("noScheduleD"),
  ];
  for (const offset of [9, 10, 11]) {
    for (const person of noSchedule) {
      await visit(person, cur, offset, { scheduleId: null });
    }
  }

  // --- mismo horario ----------------------------------------------------------
  const at18 = [
    await seedClass(app, { branchId: A.id, startTime: "18:00", dayOfWeek: 1 }),
    await seedClass(app, { branchId: A.id, startTime: "18:00", dayOfWeek: 3 }),
    await seedClass(app, { branchId: A.id, startTime: "18:00", dayOfWeek: 5 }),
  ];
  const at09 = await seedClass(app, { branchId: A.id, startTime: "09:00" });
  const at10 = await seedClass(app, { branchId: A.id, startTime: "10:00" });
  const at11 = await seedClass(app, { branchId: A.id, startTime: "11:00" });
  const sameThree = await newPerson("sameTimeThreeDifferentSchedules");
  for (const [i, scheduleId] of at18.entries()) {
    await visit(sameThree, cur, i, { scheduleId });
  }
  const sameTwo = await newPerson("sameTimeTwoVisits");
  for (const [i, scheduleId] of at18.slice(0, 2).entries()) {
    await visit(sameTwo, cur, i, { scheduleId });
  }
  const sameBorder = await newPerson("sameTimeSixtyPercent");
  for (const [i, scheduleId] of [
    at18[0],
    at18[1],
    at18[2],
    at09,
    at10,
  ].entries()) {
    await visit(sameBorder, cur, i, { scheduleId });
  }
  const sameBelow = await newPerson("sameTimeFortyPercent");
  for (const [i, scheduleId] of [
    at18[0],
    at18[1],
    at09,
    at10,
    at11,
  ].entries()) {
    await visit(sameBelow, cur, i, { scheduleId });
  }
  const sameNoTime = await newPerson("sameTimeIgnoresVisitsWithoutSchedule");
  for (const [i, scheduleId] of at18.entries()) {
    await visit(sameNoTime, cur, i, { scheduleId });
  }
  for (const offset of [5, 6, 7]) {
    await visit(sameNoTime, cur, offset, { scheduleId: null });
  }
  // Dos con horario y dos sin horario: sin horario no suman al mínimo de 3.
  const sameShort = await newPerson("sameTimeTwoWithScheduleTwoWithout");
  for (const [i, scheduleId] of at18.slice(0, 2).entries()) {
    await visit(sameShort, cur, i, { scheduleId });
  }
  for (const offset of [5, 6]) {
    await visit(sameShort, cur, offset, { scheduleId: null });
  }

  // --- app 8 días o más -----------------------------------------------------
  const eight = await newPerson("appEightDays");
  await visit(eight, cur, 1);
  for (let offset = 0; offset < 8; offset += 1) {
    await seedLogin(app, {
      userId: eight.id,
      at: instant(dayInQuincena(cur, offset), "12:00", TZ),
    });
  }
  const crowded = await newPerson("appEightLoginsSevenDays");
  await visit(crowded, cur, 1);
  for (let offset = 0; offset < 7; offset += 1) {
    await seedLogin(app, {
      userId: crowded.id,
      at: instant(dayInQuincena(cur, offset), "12:00", TZ),
    });
  }
  await seedLogin(app, {
    userId: crowded.id,
    at: instant(dayInQuincena(cur, 6), "20:00", TZ),
  });
  const withList = await newPerson("appSevenDaysPlusListDay");
  await visit(withList, cur, 1);
  for (let offset = 0; offset < 7; offset += 1) {
    await seedLogin(app, {
      userId: withList.id,
      at: instant(dayInQuincena(cur, offset), "12:00", TZ),
    });
  }
  await seedListOpen(app, {
    userId: withList.id,
    scheduleId: classA,
    sessionDate: dayInQuincena(cur, 9),
    first: instant(dayInQuincena(cur, 9), "12:00", TZ),
  });

  // --- cartel, foto y avisos -------------------------------------------------
  const accepted = await newPerson("consentAccepted");
  await visit(accepted, cur, 1);
  await seedConsent(app, { userId: accepted.id, value: "acepto" });
  const declined = await newPerson("consentDeclined");
  await visit(declined, cur, 1);
  await seedConsent(app, { userId: declined.id, value: "no_acepto" });
  const unanswered = await newPerson("consentNoRow");
  await visit(unanswered, cur, 1);
  for (const [key, status] of [
    ["photoApproved", "aprobada"],
    ["photoPending", "pendiente"],
    ["photoRejected", "rechazada"],
  ] as const) {
    const person = await newPerson(key);
    await visit(person, cur, 1);
    await seedPhoto(app, { userId: person.id, status });
  }
  // Una foto aprobada y otra pendiente: cuenta.
  const photoMixed = await newPerson("photoPendingAndApproved");
  await visit(photoMixed, cur, 1);
  await seedPhoto(app, { userId: photoMixed.id, status: "pendiente" });
  await seedPhoto(app, { userId: photoMixed.id, status: "aprobada" });

  // --- filas de otro gimnasio que nombran a un alumno de este (T-231-03) ----
  const victim = await newPerson("leakVictim");
  await visit(victim, cur, 1);
  const other = { tenantId: TENANT_DOS };
  await seedPhoto(app, { userId: victim.id, status: "aprobada", ctx: other });
  await seedToken(app, { userId: victim.id, platform: "ios", ctx: other });
  await seedLogin(app, {
    userId: victim.id,
    at: instant(addDays(cur.start, -5), "12:00", TZ),
    platform: "web",
    ctx: other,
  });
  await seedSubscription(app, {
    userId: victim.id,
    planId: gym2.planId,
    branchId: gym2.branchId,
    startDate: addDays(refDay, -5),
    endDate: addDays(refDay, 20),
    ctx: other,
  });

  dataset = await loadCommunityDataset(app.db, COM_CTX, {
    current: cur,
    previous: prev,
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

describe("antigüedad", () => {
  it("manda la primera asistencia cuando es la más temprana", () => {
    expect(curOf("tenureOldVisit")?.tenureBand).toBe("gt12m");
    expect(curOf("tenureVisitBeforeSubscription")?.tenureBand).toBe("3to12m");
  });

  it("manda la suscripción cuando es la más temprana", () => {
    expect(curOf("tenureSubscription")?.tenureBand).toBe("3to12m");
    expect(curOf("tenureSubscriptionBeforeVisit")?.tenureBand).toBe("3to12m");
  });

  it("empezó en la quincena: menos de 1 mes", () => {
    expect(curOf("tenureFirstInQuincena")?.tenureBand).toBe("lt1m");
  });

  it("una suscripción de prueba no cuenta", () => {
    expect(curOf("tenureTrialSubscription")?.tenureBand).toBe("lt1m");
  });

  it("la misma persona puede estar en franjas distintas en cada quincena", () => {
    expect(prevOf("tenureDrifts")?.tenureBand).toBe("lt1m");
    expect(curOf("tenureDrifts")?.tenureBand).toBe("1to3m");
  });
});

describe("plan el octavo día (D-16)", () => {
  it("vigente ese día y vencido hoy: cuenta", () => {
    expect(curOf("planValidThatDay")?.planRow).toBe("monthly");
  });

  it("empezado el noveno día: no", () => {
    expect(curOf("planStartsNinthDay")?.planRow).toBe("none");
  });

  it("cancelado antes: no; cancelado ese mismo día: sí", () => {
    expect(curOf("planCancelledBefore")?.planRow).toBe("none");
    expect(curOf("planCancelledSameDay")?.planRow).toBe("monthly");
  });

  it("la baja se pasa al día de la zona de ficha (Barcelona)", () => {
    expect(curOf("planCancelledMadrid")?.planRow).toBe("monthly");
  });

  it("prueba, bonificado, 3 a 4 meses y 6 meses o más", () => {
    expect(curOf("planTrial")?.planRow).toBe("trial");
    expect(curOf("planBonus")?.planRow).toBe("bonus");
    expect(curOf("plan3to4")?.planRow).toBe("3to4m");
    expect(curOf("plan6m")?.planRow).toBe("6m_plus");
  });

  it("con dos vigentes gana la de más días", () => {
    expect(curOf("planTwoValid")?.planRow).toBe("3to4m");
  });

  it("sin plan y con una visita wellhub_manual: Wellhub; solo QR: Sin plan vigente", () => {
    expect(curOf("planWellhubManual")?.planRow).toBe("wellhub");
    expect(curOf("planQrOnly")?.planRow).toBe("none");
  });
});

describe("plataforma (D-11)", () => {
  it("un ingreso posterior sin plataforma no la borra", () => {
    expect(curOf("platformLaterWithoutOne")?.platform).toBe("android");
  });

  it("gana el último ingreso que la trae", () => {
    expect(curOf("platformNewestWins")?.platform).toBe("ios");
  });

  it("sin ingresos con plataforma manda el token; con dos plataformas, Sin dato", () => {
    expect(curOf("platformTokenOnly")?.platform).toBe("ios");
    expect(curOf("platformTwoTokens")?.platform).toBe("unknown");
    expect(curOf("platformNoData")?.platform).toBe("unknown");
  });

  it("el ingreso gana sobre el token", () => {
    expect(curOf("platformLoginBeatsToken")?.platform).toBe("web");
  });
});

describe("compañeros habituales y mismo horario", () => {
  it("3 clases con las mismas 3 personas cuenta", () => {
    expect(curOf("partnersThree")?.habitualPartners).toBe(true);
  });

  it("con 2 personas, o en 2 clases, no; un profe en la clase no suma", () => {
    expect(curOf("partnersTwo")?.habitualPartners).toBe(false);
    expect(curOf("partnersTwoClasses")?.habitualPartners).toBe(false);
  });

  it("sin horario no cuenta", () => {
    expect(curOf("noScheduleA")?.habitualPartners).toBe(false);
  });

  it("3 clases a las 18:00 en horarios y días distintos cuenta; 2 asistencias, no", () => {
    expect(curOf("sameTimeThreeDifferentSchedules")?.sameTime).toBe(true);
    expect(curOf("sameTimeTwoVisits")?.sameTime).toBe(false);
  });

  it("el 60 % justo cuenta y el 40 % no", () => {
    expect(curOf("sameTimeSixtyPercent")?.sameTime).toBe(true);
    expect(curOf("sameTimeFortyPercent")?.sameTime).toBe(false);
  });

  it("las visitas sin horario no entran en la cuenta", () => {
    expect(curOf("sameTimeIgnoresVisitsWithoutSchedule")?.sameTime).toBe(true);
    expect(curOf("sameTimeTwoWithScheduleTwoWithout")?.sameTime).toBe(false);
  });
});

describe("app 8 días o más", () => {
  it("8 días distintos cuenta; 8 ingresos en 7 días no", () => {
    expect(curOf("appEightDays")?.appDays).toBe(8);
    expect(curOf("appEightDays")?.manyAppDays).toBe(true);
    expect(curOf("appEightLoginsSevenDays")?.appDays).toBe(7);
    expect(curOf("appEightLoginsSevenDays")?.manyAppDays).toBe(false);
  });

  it("un día solo con una lista abierta suma", () => {
    expect(curOf("appSevenDaysPlusListDay")?.appDays).toBe(8);
    expect(curOf("appSevenDaysPlusListDay")?.manyAppDays).toBe(true);
  });
});

describe("cartel, foto y avisos", () => {
  it("aceptó, dijo que no, sin fila de perfil", () => {
    expect(curOf("consentAccepted")?.consent).toBe("accepted");
    expect(curOf("consentDeclined")?.consent).toBe("declined");
    expect(curOf("consentNoRow")?.consent).toBe("unanswered");
  });

  it("foto aprobada cuenta; pendiente y rechazada no", () => {
    expect(curOf("photoApproved")?.hasPhoto).toBe(true);
    expect(curOf("photoPending")?.hasPhoto).toBe(false);
    expect(curOf("photoRejected")?.hasPhoto).toBe(false);
    expect(curOf("photoPendingAndApproved")?.hasPhoto).toBe(true);
  });

  it("tiene token de avisos", () => {
    expect(curOf("platformTokenOnly")?.hasToken).toBe(true);
    expect(curOf("platformNoData")?.hasToken).toBe(false);
  });

  it("T-231-03: filas de otro gimnasio que nombran a un alumno de este no se ven", () => {
    const victim = curOf("leakVictim");
    expect(victim?.hasPhoto).toBe(false);
    expect(victim?.hasToken).toBe(false);
    expect(victim?.platform).toBe("unknown");
    expect(victim?.planRow).toBe("none");
  });
});

describe("cantidad de consultas (T-04)", () => {
  /** Cuenta las consultas que el cargador manda al pool. */
  async function countQueries(): Promise<number> {
    const query = vi.spyOn(app.dbPool, "query");
    const execute = vi.spyOn(app.dbPool, "execute");
    try {
      await loadCommunityDataset(
        app.db,
        { tenantId: TENANT_DOS },
        {
          current: cur,
          previous: prev,
        },
      );
      return query.mock.calls.length + execute.mock.calls.length;
    } finally {
      query.mockRestore();
      execute.mockRestore();
    }
  }

  it("con 2 y con 40 alumnos manda las mismas consultas", async () => {
    const ctx = { tenantId: TENANT_DOS };
    const base = await seedPeople(app, 2, { branchId: gym2.branchId, ctx });
    for (const person of base) {
      await seedVisit(app, {
        userId: person.id,
        branchId: gym2.branchId,
        scheduleId: gym2.scheduleId,
        sessionDate: dayInQuincena(cur, 1),
        ctx,
      });
    }
    const small = await countQueries();

    const more = await seedPeople(app, 38, { branchId: gym2.branchId, ctx });
    for (const person of more) {
      await seedVisit(app, {
        userId: person.id,
        branchId: gym2.branchId,
        scheduleId: gym2.scheduleId,
        sessionDate: dayInQuincena(cur, 2),
        ctx,
      });
      await seedLogin(app, {
        userId: person.id,
        at: instant(dayInQuincena(cur, 2), "12:00", TZ),
        platform: "ios",
        ctx,
      });
    }
    const big = await countQueries();

    expect(small).toBeGreaterThan(10);
    expect(big).toBe(small);
  });
});
