/**
 * Fase 231 (plan 03, tarea 1) — grupos, movimiento y listas de Comunidad por HTTP.
 *
 * Contra MySQL real. Una sola siembra en `beforeAll`: una matriz de personas que
 * cubre las 16 celdas del movimiento, más personas sueltas para los textos de
 * las listas. Lo esperado sale de la SIEMBRA (la `spec` de cada persona), nunca
 * del código que se prueba. Ninguna fecha ni id fijo.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import { cleanAllTestData, createTestApp } from "../helpers";
import { ownerToken } from "../encuentros/_fixtures";
import { addDays } from "../../src/modules/shared/date-utils";
import {
  FIRST_SELECTABLE_QUINCENA,
  GROUPS,
} from "../../src/modules/analytics/community-definitions";
import { CommunityNumbersService } from "../../src/modules/analytics/community-numbers-service";
import type {
  CommunityNumbers,
  GroupKey,
  Quincena,
} from "../../src/modules/analytics/community-types";
import {
  COM_CTX,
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
  seedListOpen,
  seedLogin,
  seedPeerGift,
  seedPerson,
  seedPlan,
  seedSubscription,
  seedVisit,
  type ComBranch,
  type ComPerson,
} from "./_community-fixtures";

const TZ = "America/Argentina/Buenos_Aires";
const MADRID = "Europe/Madrid";
const GROUP_KEYS: GroupKey[] = GROUPS.map((group) => group.key);

let app: FastifyInstance;
let token: string;
let cur: Quincena;
let prev: Quincena;
let A: ComBranch;
let B: ComBranch;
let C: ComBranch; // sede vacía
let M: ComBranch; // Madrid
const classOf = new Map<number, number>();
let sink: ComPerson; // recibe los regalos de quienes dan

/** Cómo estuvo una persona en una quincena, según la siembra. */
interface Presence {
  group: GroupKey;
  branch: ComBranch;
  attendances: number;
}
interface Member {
  person: ComPerson;
  cur: Presence | null;
  prev: Presence | null;
}
const members: Member[] = [];
const named: Record<string, Member> = {};

/** Regalos dados / listas abiertas de una presencia (por omisión, uno). */
interface Evidence {
  gifts?: number;
  lists?: number;
  giftTo?: ComPerson;
}

async function seedPresence(
  person: ComPerson,
  quincena: Quincena,
  presence: Presence,
  evidence: Evidence = {},
): Promise<void> {
  const schedule = classOf.get(presence.branch.id) ?? 0;
  for (let i = 0; i < presence.attendances; i += 1) {
    await seedVisit(app, {
      userId: person.id,
      branchId: presence.branch.id,
      scheduleId: schedule,
      sessionDate: dayInQuincena(quincena, i),
    });
  }
  const day0 = dayInQuincena(quincena, 0);
  if (presence.group === "gives") {
    const gifts = evidence.gifts ?? 1;
    for (let i = 0; i < gifts; i += 1) {
      const day = dayInQuincena(quincena, i);
      await seedPeerGift(app, {
        giverUserId: person.id,
        receiverUserId: (evidence.giftTo ?? sink).id,
        branchId: presence.branch.id,
        scheduleId: schedule,
        sessionDate: day,
        givenAt: instant(day, "20:00", TZ),
      });
    }
  } else if (presence.group === "watches") {
    const lists = evidence.lists ?? 1;
    for (let i = 0; i < lists; i += 1) {
      const day = dayInQuincena(quincena, i);
      await seedListOpen(app, {
        userId: person.id,
        scheduleId: schedule,
        sessionDate: day,
        first: instant(day, "12:00", TZ),
      });
    }
  } else if (presence.group === "app_only") {
    await seedLogin(app, {
      userId: person.id,
      at: instant(day0, "09:00", TZ),
    });
  }
}

async function seedMember(opts: {
  home?: ComBranch;
  cur?: Presence;
  prev?: Presence;
  curEvidence?: Evidence;
  prevEvidence?: Evidence;
  firstName?: string;
  lastName?: string;
  key?: string;
}): Promise<Member> {
  const person = await seedPerson(app, {
    branchId: (opts.home ?? opts.cur?.branch ?? opts.prev?.branch ?? A).id,
    firstName: opts.firstName,
    lastName: opts.lastName,
  });
  if (opts.cur) await seedPresence(person, cur, opts.cur, opts.curEvidence);
  if (opts.prev) await seedPresence(person, prev, opts.prev, opts.prevEvidence);
  const member: Member = {
    person,
    cur: opts.cur ?? null,
    prev: opts.prev ?? null,
  };
  members.push(member);
  if (opts.key !== undefined) named[opts.key] = member;
  return member;
}

const fullName = (m: Member): string =>
  `${m.person.firstName} ${m.person.lastName}`;

/** Quienes estuvieron en `period` dentro de `inside`, según la siembra. */
function inPeriod(
  period: "cur" | "prev",
  inside: (branch: ComBranch) => boolean,
): Member[] {
  return members.filter((m) => {
    const presence = m[period];
    return presence !== null && inside(presence.branch);
  });
}

const everywhere = (): boolean => true;
const onlyIn =
  (branch: ComBranch) =>
  (candidate: ComBranch): boolean =>
    candidate.id === branch.id;

/** Lo esperado de un movimiento: manda la sede de la quincena actual (PD-18). */
function expectedMove(
  from: GroupKey,
  to: GroupKey,
  inside: (branch: ComBranch) => boolean,
): Member[] {
  return members.filter(
    (m) =>
      m.cur !== null &&
      m.prev !== null &&
      inside(m.cur.branch) &&
      m.prev.group === from &&
      m.cur.group === to,
  );
}

function pctOf(n: number, d: number): number | null {
  return d === 0 ? null : Math.round((100 * n) / d);
}

beforeAll(async () => {
  app = await createTestApp();
  await cleanAllTestData(app);
  token = await ownerToken(app);
  ({ current: cur, previous: prev } = periodsFor(TZ));
  A = await seedBranch(app, { tz: TZ });
  B = await seedBranch(app, { tz: TZ });
  C = await seedBranch(app, { tz: TZ });
  M = await seedBranch(app, { tz: MADRID, country: "ES" });
  for (const branch of [A, B, M]) {
    classOf.set(branch.id, await seedClass(app, { branchId: branch.id }));
  }
  sink = await seedPerson(app, { branchId: A.id });

  // --- la matriz: las 16 celdas del movimiento, con 1 a 3 personas cada una ---
  for (const [i, from] of GROUP_KEYS.entries()) {
    for (const [j, to] of GROUP_KEYS.entries()) {
      const count = ((i + 2 * j) % 3) + 1;
      for (let n = 0; n < count; n += 1) {
        const branch = (i + j + n) % 4 === 0 ? B : A;
        await seedMember({
          prev: { group: from, branch, attendances: 1 + ((i + n) % 3) },
          cur: { group: to, branch, attendances: 1 + ((j + n) % 4) },
        });
      }
    }
  }

  // --- quienes están en una sola quincena -----------------------------------
  for (const [i, group] of GROUP_KEYS.entries()) {
    await seedMember({
      cur: { group, branch: A, attendances: 1 + i },
    });
    await seedMember({
      prev: { group, branch: B, attendances: 1 + i },
    });
  }

  // --- quien se cambió de sede: la sede actual manda ---------------------------
  await seedMember({
    key: "fromAtoB",
    prev: { group: "gives", branch: A, attendances: 2 },
    cur: { group: "gives", branch: B, attendances: 2 },
  });
  await seedMember({
    key: "fromBtoA",
    prev: { group: "no_app", branch: B, attendances: 2 },
    cur: { group: "watches", branch: A, attendances: 2 },
  });

  // --- el texto de cada lista (el dato que pone a la persona ahí) -----------
  const stamp = Date.now().toString(36);
  const donor = await seedMember({
    key: "donor",
    firstName: `Donante${stamp}`,
    lastName: "Prueba",
    cur: { group: "gives", branch: A, attendances: 2 },
    curEvidence: { gifts: 0 },
  });
  const receiver = await seedMember({
    key: "gives2",
    firstName: `Regalador${stamp}`,
    lastName: "Prueba",
    cur: { group: "gives", branch: A, attendances: 4 },
    curEvidence: { gifts: 2 },
  });
  await seedPeerGift(app, {
    giverUserId: donor.person.id,
    receiverUserId: receiver.person.id,
    branchId: A.id,
    scheduleId: classOf.get(A.id) ?? 0,
    sessionDate: dayInQuincena(cur, 1),
    givenAt: instant(dayInQuincena(cur, 1), "21:00", TZ),
  });
  await seedMember({
    key: "watches1",
    firstName: `Mira Una${stamp}`,
    lastName: "Prueba",
    cur: { group: "watches", branch: A, attendances: 1 },
    curEvidence: { lists: 1 },
  });
  await seedMember({
    key: "watches3",
    firstName: `Mira Tres${stamp}`,
    lastName: "Prueba",
    cur: { group: "watches", branch: A, attendances: 3 },
    curEvidence: { lists: 3 },
  });
  const coach = await seedPerson(app, { branchId: A.id, role: "coach" });
  const gifted = await seedMember({
    key: "watchesCoachGift",
    firstName: `MiraProfe${stamp}`,
    lastName: "Prueba",
    cur: { group: "watches", branch: A, attendances: 2 },
    curEvidence: { lists: 2 },
  });
  await seedCoachGift(app, {
    coachUserId: coach.id,
    receiverUserId: gifted.person.id,
    branchId: A.id,
    scheduleId: classOf.get(A.id) ?? 0,
    sessionDate: dayInQuincena(cur, 0),
    givenAt: instant(dayInQuincena(cur, 0), "21:00", TZ),
  });
  for (const [key, value] of [
    ["cartelYes", "acepto"],
    ["cartelNo", "no_acepto"],
    ["cartelNone", null],
  ] as const) {
    const member = await seedMember({
      key,
      firstName: `Cartel ${key}${stamp}`,
      lastName: "Prueba",
      cur: { group: "app_only", branch: A, attendances: 1 },
    });
    if (value !== null) {
      await seedConsent(app, { userId: member.person.id, value });
    }
  }
  const monthly = await seedMember({
    key: "planMonthly",
    firstName: `Mensual${stamp}`,
    lastName: "Prueba",
    cur: { group: "no_app", branch: A, attendances: 1 },
  });
  await seedSubscription(app, {
    userId: monthly.person.id,
    planId: await seedPlan(app, { durationDays: 30 }),
    branchId: A.id,
    startDate: addDays(cur.start, -10),
    endDate: addDays(cur.start, 60),
  });
  await seedMember({
    key: "planNone",
    firstName: `SinPlan${stamp}`,
    lastName: "Prueba",
    cur: { group: "no_app", branch: A, attendances: 1 },
  });

  // --- lo que no entra --------------------------------------------------------
  const staff = await seedPerson(app, { branchId: A.id, role: "coach" });
  await seedVisit(app, {
    userId: staff.id,
    branchId: A.id,
    scheduleId: classOf.get(A.id),
    sessionDate: dayInQuincena(cur, 1),
  });
  const deleted = await seedPerson(app, { branchId: A.id, deleted: true });
  await seedVisit(app, {
    userId: deleted.id,
    branchId: A.id,
    scheduleId: classOf.get(A.id),
    sessionDate: dayInQuincena(cur, 1),
  });
}, 480_000);

afterAll(async () => {
  await cleanAllTestData(app);
  await cleanupCommunity(app);
  await app.close();
});

/** Todos los `listKey` de la respuesta: los cuatro grupos y las 16 celdas. */
function listKeysOf(body: CommunityNumbers): string[] {
  return [
    ...body.groups.items.map((item) => item.listKey),
    ...body.movement.rows.flatMap((row) =>
      row.cells.map((cell) => cell.listKey),
    ),
  ];
}

describe("REQ-01: los cuatro grupos suman lo que asistió", () => {
  it("sin sede: cada grupo, cada quincena y el total salen de la siembra", async () => {
    const res = await getNumbers(app, token, { country: "AR" });
    expect(res.status, res.raw).toBe(200);
    const body = res.body;
    expect(body.quincena.start).toBe(cur.start);
    expect(body.previous.start).toBe(prev.start);

    const curAll = inPeriod("cur", everywhere);
    const prevAll = inPeriod("prev", everywhere);
    expect(body.groups.attended).toEqual({
      current: curAll.length,
      previous: prevAll.length,
    });
    expect(body.groups.items.map((item) => item.key)).toEqual(GROUP_KEYS);
    for (const item of body.groups.items) {
      const expectedCur = curAll.filter((m) => m.cur?.group === item.key);
      const expectedPrev = prevAll.filter((m) => m.prev?.group === item.key);
      expect(item.current).toEqual({
        numerator: expectedCur.length,
        denominator: curAll.length,
        pct: pctOf(expectedCur.length, curAll.length),
      });
      expect(item.previous).toEqual({
        numerator: expectedPrev.length,
        denominator: prevAll.length,
        pct: pctOf(expectedPrev.length, prevAll.length),
      });
    }
    const sum = (pick: "current" | "previous"): number =>
      body.groups.items.reduce((acc, item) => acc + item[pick].numerator, 0);
    expect(sum("current")).toBe(body.groups.attended.current);
    expect(sum("previous")).toBe(body.groups.attended.previous);
    // Hay gente en los cuatro grupos de las dos quincenas: el test no es vacío.
    for (const item of body.groups.items) {
      expect(item.current.numerator).toBeGreaterThan(0);
      expect(item.previous.numerator).toBeGreaterThan(0);
    }
  });

  it("el personal y las cuentas borradas no cuentan", async () => {
    const res = await getNumbers(app, token, { country: "AR" });
    expect(res.body.groups.attended.current).toBe(
      inPeriod("cur", everywhere).length,
    );
  });

  it("con sede elegida, cada columna se mide por la sede de su quincena", async () => {
    for (const branch of [A, B]) {
      const res = await getNumbers(app, token, {
        country: "AR",
        branchId: branch.id,
      });
      expect(res.status, res.raw).toBe(200);
      const inside = onlyIn(branch);
      expect(res.body.scope).toEqual({
        branchId: branch.id,
        branchName: branch.name,
        country: "AR",
      });
      expect(res.body.groups.attended).toEqual({
        current: inPeriod("cur", inside).length,
        previous: inPeriod("prev", inside).length,
      });
      for (const item of res.body.groups.items) {
        expect(item.current.numerator).toBe(
          inPeriod("cur", inside).filter((m) => m.cur?.group === item.key)
            .length,
        );
        expect(item.previous.numerator).toBe(
          inPeriod("prev", inside).filter((m) => m.prev?.group === item.key)
            .length,
        );
      }
    }
  });
});

describe("REQ-02: el movimiento cuadra con los grupos", () => {
  for (const scopeName of ["todas las sedes", "sede A", "sede B"]) {
    it(`${scopeName}: filas, columnas y cambiaron`, async () => {
      const branch =
        scopeName === "sede A" ? A : scopeName === "sede B" ? B : null;
      const inside = branch === null ? everywhere : onlyIn(branch);
      const res = await getNumbers(app, token, {
        country: "AR",
        branchId: branch?.id,
      });
      expect(res.status, res.raw).toBe(200);
      const { movement } = res.body;
      expect(movement.rows.map((row) => row.key)).toEqual(GROUP_KEYS);

      let total = 0;
      let moved = 0;
      for (const row of movement.rows) {
        expect(row.cells.map((cell) => cell.key)).toEqual(GROUP_KEYS);
        for (const cell of row.cells) {
          const expected = expectedMove(row.key, cell.key, inside);
          expect(cell.count, `${row.key} -> ${cell.key}`).toBe(expected.length);
          total += cell.count;
          if (row.key !== cell.key) moved += cell.count;
        }
        expect(row.total).toBe(
          row.cells.reduce((acc, cell) => acc + cell.count, 0),
        );
        // La fila es el grupo de la quincena anterior, entre quienes vinieron en las dos.
        expect(row.total).toBe(
          members.filter(
            (m) =>
              m.cur !== null &&
              m.prev !== null &&
              inside(m.cur.branch) &&
              m.prev.group === row.key,
          ).length,
        );
      }
      // La columna es el grupo de la quincena actual, entre quienes vinieron en las dos.
      for (const [index, key] of GROUP_KEYS.entries()) {
        const column = movement.rows.reduce(
          (acc, row) => acc + row.cells[index].count,
          0,
        );
        expect(column, `columna ${key}`).toBe(
          members.filter(
            (m) =>
              m.cur !== null &&
              m.prev !== null &&
              inside(m.cur.branch) &&
              m.cur.group === key,
          ).length,
        );
      }
      expect(movement.moved).toEqual({
        numerator: moved,
        denominator: total,
        pct: pctOf(moved, total),
      });
      expect(moved).toBeGreaterThan(0);
      expect(total).toBeGreaterThan(moved);
    });
  }

  it("con sede elegida manda la sede actual: quien se cambió de A a B cuenta en B, no en A", async () => {
    const inA = await getNumbers(app, token, {
      country: "AR",
      branchId: A.id,
    });
    const inB = await getNumbers(app, token, {
      country: "AR",
      branchId: B.id,
    });
    const gives = (body: CommunityNumbers): number =>
      body.movement.rows[0].cells[0].count;
    expect(gives(inA.body)).toBe(
      expectedMove("gives", "gives", onlyIn(A)).length,
    );
    expect(gives(inB.body)).toBe(
      expectedMove("gives", "gives", onlyIn(B)).length,
    );
    const mover = named.fromAtoB;
    const inBList = await getPeople(app, token, {
      country: "AR",
      branchId: B.id,
      list: "move.gives.gives",
    });
    const inAList = await getPeople(app, token, {
      country: "AR",
      branchId: A.id,
      list: "move.gives.gives",
    });
    expect(inBList.body.people.map((p) => p.userId)).toContain(mover.person.id);
    expect(inAList.body.people.map((p) => p.userId)).not.toContain(
      mover.person.id,
    );
  });
});

describe("REQ-03 y L-02: cada número abre exactamente a sus personas", () => {
  for (const withBranch of [false, true]) {
    it(`todas las listKey, ${withBranch ? "con sede" : "sin sede"}: total, filas y personas igualan al número`, async () => {
      const branchId = withBranch ? A.id : undefined;
      const inside = withBranch ? onlyIn(A) : everywhere;
      const numbers = await getNumbers(app, token, {
        country: "AR",
        branchId,
      });
      expect(numbers.status, numbers.raw).toBe(200);
      const keys = listKeysOf(numbers.body);
      expect(keys).toHaveLength(GROUP_KEYS.length * (1 + GROUP_KEYS.length));

      const numberOf = new Map<string, number>();
      for (const item of numbers.body.groups.items) {
        numberOf.set(item.listKey, item.current.numerator);
      }
      for (const row of numbers.body.movement.rows) {
        for (const cell of row.cells) numberOf.set(cell.listKey, cell.count);
      }

      let withPeople = 0;
      for (const key of keys) {
        const list = await getPeople(app, token, {
          country: "AR",
          branchId,
          list: key,
        });
        expect(list.status, `${key}: ${list.raw}`).toBe(200);
        const expectedNumber = numberOf.get(key);
        expect(list.body.listKey).toBe(key);
        expect(list.body.total, key).toBe(expectedNumber);
        expect(list.body.people.length, key).toBe(expectedNumber);

        // Las personas son las de la siembra, con nombre completo y sede por calle.
        let expected: Member[];
        const parts = key.split(".");
        if (parts[0] === "group") {
          expected = inPeriod("cur", inside).filter(
            (m) => m.cur?.group === parts[1],
          );
        } else {
          expected = expectedMove(
            parts[1] as GroupKey,
            parts[2] as GroupKey,
            inside,
          );
        }
        expect(
          list.body.people.map((p) => p.userId).sort((a, b) => a - b),
          key,
        ).toEqual(expected.map((m) => m.person.id).sort((a, b) => a - b));
        for (const row of list.body.people) {
          const member = expected.find((m) => m.person.id === row.userId);
          expect(member, `${key}: ${row.userId}`).toBeDefined();
          if (member === undefined || member.cur === null) continue;
          expect(row.name).toBe(fullName(member));
          expect(row.branchName).toBe(member.cur.branch.name);
          expect(row.attendances).toBe(member.cur.attendances);
          expect(row.reason.length).toBeGreaterThan(0);
        }
        if (list.body.people.length > 0) withPeople += 1;
      }
      // La mayoría de las celdas tiene gente: el recorrido no es de listas vacías.
      expect(withPeople).toBeGreaterThanOrEqual(keys.length - 8);
    });
  }

  it("una lista va por asistencias de más a menos y después por nombre", async () => {
    for (const key of ["group.gives", "group.no_app", "move.gives.gives"]) {
      const list = await getPeople(app, token, { country: "AR", list: key });
      expect(list.status).toBe(200);
      const rows = list.body.people;
      expect(rows.length).toBeGreaterThan(1);
      for (let i = 1; i < rows.length; i += 1) {
        const before = rows[i - 1];
        const after = rows[i];
        expect(before.attendances).toBeGreaterThanOrEqual(after.attendances);
        if (before.attendances === after.attendances) {
          expect(
            before.name.localeCompare(after.name, "es"),
          ).toBeLessThanOrEqual(0);
        }
      }
    }
  });

  it("el título lleva la sede elegida y el subtítulo la definición", async () => {
    const all = await getPeople(app, token, {
      country: "AR",
      list: "group.watches",
    });
    expect(all.body.title).toBe("Miran");
    expect(all.body.subtitle).toBe(
      "Abrieron la lista de una clase y no regalaron.",
    );
    const inB = await getPeople(app, token, {
      country: "AR",
      branchId: B.id,
      list: "group.watches",
    });
    expect(inB.body.title).toBe(`Miran en ${B.name}`);
    const move = await getPeople(app, token, {
      country: "AR",
      list: "move.gives.watches",
    });
    expect(move.body.title).toBe('De "Dan" a "Miran"');
    expect(move.body.subtitle).toBe("Vinieron en las dos quincenas.");
    const same = await getPeople(app, token, {
      country: "AR",
      branchId: A.id,
      list: "move.no_app.no_app",
    });
    expect(same.body.title).toBe(`Sin app: siguen igual en ${A.name}`);
  });

  it("el dato que pone a cada persona en su lista", async () => {
    const reasons = async (key: string): Promise<Map<number, string>> => {
      const list = await getPeople(app, token, { country: "AR", list: key });
      return new Map(list.body.people.map((p) => [p.userId, p.reason]));
    };
    const gives = await reasons("group.gives");
    expect(gives.get(named.gives2.person.id)).toBe("regaló 2, recibió 1");
    expect(gives.get(named.donor.person.id)).toBe("regaló 1, recibió 0");

    const watches = await reasons("group.watches");
    expect(watches.get(named.watches1.person.id)).toBe(
      "abrió 1 lista, recibió 0",
    );
    expect(watches.get(named.watches3.person.id)).toBe(
      "abrió 3 listas, recibió 0",
    );
    // Recibir de un profe también es recibir.
    expect(watches.get(named.watchesCoachGift.person.id)).toBe(
      "abrió 2 listas, recibió 1",
    );

    const appOnly = await reasons("group.app_only");
    expect(appOnly.get(named.cartelYes.person.id)).toBe(
      "aceptó el cartel de comunidad",
    );
    expect(appOnly.get(named.cartelNo.person.id)).toBe("dijo que no al cartel");
    expect(appOnly.get(named.cartelNone.person.id)).toBe(
      "no respondió el cartel",
    );

    const noApp = await reasons("group.no_app");
    expect(noApp.get(named.planMonthly.person.id)).toBe("mensual");
    expect(noApp.get(named.planNone.person.id)).toBe("sin plan vigente");
  });
});

describe("la respuesta HTTP es la del servicio, entera", () => {
  it("sin sede, con sede y con una quincena elegida", async () => {
    const withData = [
      "options",
      "groups.items",
      "groups.items.0.current",
      "movement.rows",
      "movement.rows.0.cells",
      "movement.moved",
    ];
    const all = await expectHttpMatchesService(
      app,
      token,
      { country: "AR" },
      withData,
    );
    await expectHttpMatchesService(
      app,
      token,
      { country: "AR", branchId: A.id },
      withData,
    );
    await expectHttpMatchesService(
      app,
      token,
      { country: "AR", quincena: cur.start },
      withData,
    );
    // REQ-13: todo porcentaje trae su numerador y su denominador.
    // Ocho porcentajes de los grupos (4 x 2 quincenas) y el de `moved`.
    expect(assertPctHasBase(all)).toBe(9);
  });
});

describe("T-01 y D-18: encabezado, aclaración y sedes", () => {
  it("trae la quincena, la anterior, las opciones y la aclaración de los datos de hoy", async () => {
    const res = await getNumbers(app, token, { country: "AR" });
    expect(res.body.quincena.label).toMatch(/\d/);
    expect(res.body.options.map((q) => q.start)).toContain(cur.start);
    expect(
      res.body.options.every((q) => q.start >= FIRST_SELECTABLE_QUINCENA),
    ).toBe(true);
    expect(res.body.currentStateNote).toBe(
      "La foto, la respuesta al cartel y las notificaciones son las de hoy, también cuando mirás una quincena anterior.",
    );
  });

  it("D-23: todas las sedes son las del país elegido (Madrid no entra con AR, y es lo único con ES)", async () => {
    const madridMember = await seedMember({
      cur: { group: "gives", branch: M, attendances: 1 },
    });
    const ar = await getNumbers(app, token, { country: "AR" });
    const es = await getNumbers(app, token, { country: "ES" });
    expect(es.status, es.raw).toBe(200);
    expect(es.body.scope.country).toBe("ES");
    expect(es.body.groups.attended.current).toBe(1);
    expect(ar.body.groups.attended.current).toBe(
      inPeriod("cur", (branch) => branch.country === "AR").length,
    );
    const esList = await getPeople(app, token, {
      country: "ES",
      list: "group.gives",
    });
    expect(esList.body.people.map((p) => p.userId)).toEqual([
      madridMember.person.id,
    ]);
    expect(esList.body.people[0].branchName).toBe(M.name);
    // Sin tocar el resto de las pruebas: la persona de Madrid sale de la siembra.
    members.pop();
  });

  it("una sede sin nadie da ceros, pct null y listas vacías con 200", async () => {
    const res = await getNumbers(app, token, {
      country: "AR",
      branchId: C.id,
    });
    expect(res.status, res.raw).toBe(200);
    expect(res.body.groups.attended).toEqual({ current: 0, previous: 0 });
    for (const item of res.body.groups.items) {
      expect(item.current).toEqual({ numerator: 0, denominator: 0, pct: null });
      expect(item.previous).toEqual({
        numerator: 0,
        denominator: 0,
        pct: null,
      });
    }
    expect(res.body.movement.moved).toEqual({
      numerator: 0,
      denominator: 0,
      pct: null,
    });
    expect(res.body.movement.rows.every((row) => row.total === 0)).toBe(true);
    for (const key of listKeysOf(res.body)) {
      const list = await getPeople(app, token, {
        country: "AR",
        branchId: C.id,
        list: key,
      });
      expect(list.status, key).toBe(200);
      expect(list.body.total).toBe(0);
      expect(list.body.people).toEqual([]);
    }
    await expectHttpMatchesService(
      app,
      token,
      { country: "AR", branchId: C.id },
      ["groups.items", "movement.rows"],
    );
  });
});

describe("la quincena que se pide", () => {
  it("sin quincena usa la última cerrada", async () => {
    const res = await getNumbers(app, token, { country: "AR" });
    expect(res.body.quincena.start).toBe(cur.start);
    expect(res.body.options[0].start).toBe(cur.start);
  });

  it("una quincena en curso, una fecha que no es inicio o texto suelto dan 400", async () => {
    const bad = [
      addDays(cur.start, 14), // la que viene: todavía no cerró
      addDays(cur.start, 1), // no es un lunes de inicio
      addDays(cur.start, 7), // mitad de la quincena
      addDays(cur.start, -14), // anterior a las que se ofrecen o no
      "hola",
      "2026-13-45",
      "",
    ];
    for (const quincena of bad) {
      if (quincena === addDays(cur.start, -14)) {
        // Se ofrece solo si es elegible: lo decide `options`, no esta prueba.
        const options = (await getNumbers(app, token, { country: "AR" })).body
          .options;
        if (options.some((q) => q.start === quincena)) continue;
      }
      const res = await getNumbers(app, token, { country: "AR", quincena });
      expect(res.status, `quincena=${quincena}`).toBe(400);
      const people = await getPeople(app, token, {
        country: "AR",
        quincena,
        list: "group.gives",
      });
      expect(people.status, `people quincena=${quincena}`).toBe(400);
    }
  });

  it("con una de las opciones usa esa y su anterior", async () => {
    const service = new CommunityNumbersService(app.db, app.log);
    // `now` dos quincenas más adelante: ofrece la actual y la que sigue.
    const later = instant(addDays(cur.end, 29), "12:00", TZ);
    const asked = await service.getNumbers(
      COM_CTX,
      { country: "AR", quincena: cur.start },
      later,
    );
    expect(asked.quincena.start).toBe(cur.start);
    expect(asked.previous.start).toBe(prev.start);
    expect(asked.options.map((q) => q.start)).toEqual([
      addDays(cur.start, 28),
      addDays(cur.start, 14),
      cur.start,
    ]);
    expect(asked.groups.attended.current).toBe(
      inPeriod("cur", (branch) => branch.country === "AR").length,
    );
    // La más nueva, sin pedirla, es una quincena sin datos: ceros y 200.
    const newest = await service.getNumbers(COM_CTX, { country: "AR" }, later);
    expect(newest.quincena.start).toBe(addDays(cur.start, 28));
    expect(newest.groups.attended).toEqual({ current: 0, previous: 0 });
  });
});

describe("REQ-12: el cierre es por la hora local de la sede", () => {
  const service = (): CommunityNumbersService =>
    new CommunityNumbersService(app.db, app.log);

  it("a las 23:30 del último domingo la quincena no se ofrece; a las 00:30 del lunes, sí", async () => {
    const sunday = addDays(cur.end, 14); // el domingo de cierre de la quincena que sigue
    const lastCall = await service().getNumbers(
      COM_CTX,
      { country: "AR" },
      instant(sunday, "23:30", TZ),
    );
    expect(lastCall.options[0].start).toBe(cur.start);
    expect(lastCall.options.map((q) => q.start)).not.toContain(
      addDays(cur.start, 14),
    );
    const monday = await service().getNumbers(
      COM_CTX,
      { country: "AR" },
      instant(addDays(sunday, 1), "00:30", TZ),
    );
    expect(monday.options[0].start).toBe(addDays(cur.start, 14));
    expect(monday.quincena.start).toBe(addDays(cur.start, 14));
    // Y la que cerró un domingo antes se puede pedir en las dos horas.
    const asked = await service().getNumbers(
      COM_CTX,
      { country: "AR", quincena: cur.start },
      instant(sunday, "23:30", TZ),
    );
    expect(asked.quincena.start).toBe(cur.start);
  });

  it("PD-02: con dos zonas en el alcance manda el día más atrasado", async () => {
    const sunday = addDays(cur.end, 14);
    // Lunes 00:30 en Madrid: ahí ya cerró, pero en Buenos Aires todavía es domingo.
    const instantMadrid = instant(addDays(sunday, 1), "00:30", MADRID);
    const onlySpain = await service().getNumbers(
      COM_CTX,
      { country: "ES" },
      instantMadrid,
    );
    expect(onlySpain.options[0].start).toBe(addDays(cur.start, 14));
    const everything = await service().getNumbers(COM_CTX, {}, instantMadrid);
    expect(everything.options[0].start).toBe(cur.start);
  });
});

describe("una clave de lista cerrada: lo que no se reconoce da 400", () => {
  const invalid = [
    "",
    "group",
    "group.",
    "group.inventado",
    "group.gives.extra",
    "move",
    "move.gives",
    "move.gives.",
    "move.gives.inventado",
    "move.inventado.gives",
    "move.gives.gives.gives",
    "near.accepted",
    "cut.plan.monthly",
    "GROUP.gives",
    "group.GIVES",
    " group.gives",
    "group.gives ",
    "../group.gives",
  ];
  for (const list of invalid) {
    it(`list=${JSON.stringify(list)}`, async () => {
      const res = await getPeople(app, token, { country: "AR", list });
      expect(res.status, res.raw).toBe(400);
    });
  }

  it("sin `list` también da 400", async () => {
    const res = await getPeople(app, token, { country: "AR" } as never);
    expect(res.status, res.raw).toBe(400);
  });

  it("una sede que no existe da 403 y no filtra nada", async () => {
    const res = await getNumbers(app, token, {
      country: "AR",
      branchId: 987_654_321,
    });
    expect(res.status, res.raw).toBe(403);
  });
});
