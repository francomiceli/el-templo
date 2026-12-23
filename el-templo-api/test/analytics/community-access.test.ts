/**
 * Fase 231 (plan 03, tarea 2) — permisos, alcance y privacidad de
 * `/community/numbers` y `/community/people`.
 *
 * Contra MySQL real. Se siembra una vez: gente en tres sedes (dos de Argentina
 * y una de España), dos personas que se cambiaron de sede entre las quincenas y
 * un alumno de un segundo gimnasio. Los nombres son irrepetibles para poder
 * buscarlos en el cuerpo crudo de la respuesta.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import {
  cleanAllTestData,
  createStaffUser,
  createTestApp,
  createTestMember,
  getAuthToken,
} from "../helpers";
import * as schema from "../../src/db/schema";
import { tenantValues, tenantWhere } from "../../src/modules/shared/tenant";
import { ownerToken } from "../encuentros/_fixtures";
import {
  seedSecondTenant,
  limpiarSegundoGimnasio,
  TENANT_DOS,
  type SegundoGimnasio,
} from "../fixtures/second-tenant";
import type {
  CommunityNumbers,
  GroupKey,
  PeopleList,
  Quincena,
} from "../../src/modules/analytics/community-types";
import {
  COM_CTX,
  cleanupCommunity,
  getNumbers,
  getPeople,
  instant,
  periodsFor,
  seedBranch,
  seedClass,
  seedEncuentroOf,
  seedInGroup,
  seedLogin,
  seedNotice,
  seedPeerGift,
  seedPerson,
  seedPlan,
  seedSharePiece,
  seedSignup,
  seedSubscription,
  seedVisit,
  dayInQuincena,
  type ComBranch,
  type ComPerson,
  type ComQuery,
  type ComResponse,
} from "./_community-fixtures";

const TZ = "America/Argentina/Buenos_Aires";
const MADRID = "Europe/Madrid";
const PASSWORD = "pass123456";

let app: FastifyInstance;
let gym2: SegundoGimnasio;
let cur: Quincena;
let prev: Quincena;
let A: ComBranch;
let B: ComBranch;
let S: ComBranch; // España

/** Tokens por rol. */
const T: Record<string, string> = {};

/** Cada persona sembrada, con la sede de cada quincena. */
const P: Record<string, ComPerson> = {};
let danDos: ComPerson;

async function person(
  key: string,
  presence: {
    cur?: { group: GroupKey; branch: ComBranch };
    prev?: { group: GroupKey; branch: ComBranch };
  },
  receiver: ComPerson,
): Promise<void> {
  const home = presence.cur?.branch ?? presence.prev?.branch ?? A;
  const created = await seedPerson(app, {
    branchId: home.id,
    firstName: `Zq${stamp}${key}`,
    lastName: `Apellido${stamp}${key}`,
  });
  P[key] = created;
  for (const [quincena, where] of [
    [cur, presence.cur],
    [prev, presence.prev],
  ] as const) {
    if (where === undefined) continue;
    await seedInGroup(app, {
      userId: created.id,
      quincena,
      group: where.group,
      branchId: where.branch.id,
      scheduleId: classOf.get(where.branch.id) ?? null,
      receiverUserId: receiver.id,
      tz: where.branch.timezone,
    });
  }
}

const stamp = Date.now().toString(36);
const classOf = new Map<number, number>();

async function staff(
  role: "admin" | "admin_sede" | "gestion" | "recepcion" | "coach",
  branch: ComBranch,
  tag: string,
): Promise<{ id: number; token: string }> {
  const email = `${tag}-acc231-${stamp}@test.local`;
  const id = await createStaffUser(app, {
    email,
    password: PASSWORD,
    firstName: tag,
    lastName: "Acceso",
    role,
    branchId: branch.id,
  });
  return { id, token: await getAuthToken(app, email, PASSWORD) };
}

beforeAll(async () => {
  app = await createTestApp();
  await cleanAllTestData(app);
  gym2 = await seedSecondTenant(app);
  ({ current: cur, previous: prev } = periodsFor(TZ));
  A = await seedBranch(app, { tz: TZ });
  B = await seedBranch(app, { tz: TZ });
  S = await seedBranch(app, { tz: MADRID, country: "ES" });
  for (const branch of [A, B, S]) {
    classOf.set(branch.id, await seedClass(app, { branchId: branch.id }));
  }
  const receiver = await seedPerson(app, { branchId: A.id });

  // --- la gente de cada sede --------------------------------------------------
  await person("a1", { cur: { group: "gives", branch: A } }, receiver);
  await person("a2", { cur: { group: "watches", branch: A } }, receiver);
  await person(
    "aStay",
    { prev: { group: "gives", branch: A }, cur: { group: "gives", branch: A } },
    receiver,
  );
  await person("b1", { cur: { group: "gives", branch: B } }, receiver);
  await person("b2", { cur: { group: "no_app", branch: B } }, receiver);
  await person("s1", { cur: { group: "gives", branch: S } }, receiver);
  // Se cambió de sede entre las quincenas: la actual manda (PD-18).
  await person(
    "movedAB",
    { prev: { group: "gives", branch: A }, cur: { group: "gives", branch: B } },
    receiver,
  );
  await person(
    "movedBA",
    {
      prev: { group: "gives", branch: B },
      cur: { group: "watches", branch: A },
    },
    receiver,
  );

  // --- el segundo gimnasio ------------------------------------------------------
  danDos = await seedPerson(app, {
    branchId: gym2.branchId,
    firstName: `Zq${stamp}Dos`,
    lastName: `Apellido${stamp}Dos`,
    ctx: { tenantId: TENANT_DOS },
  });
  const receiverDos = await seedPerson(app, {
    branchId: gym2.branchId,
    ctx: { tenantId: TENANT_DOS },
  });
  await seedInGroup(app, {
    userId: danDos.id,
    quincena: cur,
    group: "gives",
    branchId: gym2.branchId,
    scheduleId: null,
    receiverUserId: receiverDos.id,
    ctx: { tenantId: TENANT_DOS },
  });

  // Filas del gimnasio 2 que NOMBRAN a alumnos de El Templo (un regalo dado por
  // a2 y un ingreso de b2): si el cargador pierde un `tenantWhere`, a2 pasaría a
  // "Dan" y b2 a "Con app, sin comunidad" en la pantalla de El Templo.
  const day = dayInQuincena(cur, 2);
  await seedPeerGift(app, {
    giverUserId: P.a2.id,
    receiverUserId: receiverDos.id,
    branchId: gym2.branchId,
    scheduleId: null,
    sessionDate: day,
    givenAt: instant(day, "20:00", TZ),
    ctx: { tenantId: TENANT_DOS },
  });
  await seedLogin(app, {
    userId: P.b2.id,
    at: instant(day, "09:00", TZ),
    ctx: { tenantId: TENANT_DOS },
  });

  // --- quienes llaman -----------------------------------------------------------
  T.owner = await ownerToken(app);
  T.admin = (await staff("admin", A, "admin")).token;
  T.adminEs = (await staff("admin", S, "adminEs")).token;
  const sinPais = await staff("admin", A, "adminSinPais");
  await app.db
    .update(schema.users)
    .set({ country: null })
    .where(
      and(tenantWhere(schema.users, COM_CTX), eq(schema.users.id, sinPais.id)),
    );
  T.adminSinPais = sinPais.token;
  T.adminSedeA = (await staff("admin_sede", A, "sedeA")).token;
  const multi = await staff("admin_sede", A, "sedeMulti");
  await app.db
    .insert(schema.userBranches)
    .values(tenantValues(COM_CTX, { userId: multi.id, branchId: B.id }));
  T.adminSedeMulti = multi.token;
  T.gestion = (await staff("gestion", A, "gestion")).token;
  T.recepcion = (await staff("recepcion", A, "recepcion")).token;
  T.coach = (await staff("coach", A, "coach")).token;
  T.alumno = (await createTestMember(app, { branchId: A.id })).token;
  T.dos = gym2.adminToken;
}, 480_000);

afterAll(async () => {
  await cleanAllTestData(app);
  await limpiarSegundoGimnasio(app);
  await cleanupCommunity(app);
  await app.close();
});

/** Las dos rutas, con la misma firma, para recorrerlas en cada caso. */
const ROUTES = [
  {
    name: "numbers",
    call: (token: string | null, query: ComQuery = {}) =>
      getNumbers(app, token, query) as Promise<ComResponse<unknown>>,
  },
  {
    name: "people",
    call: (token: string | null, query: ComQuery = {}) =>
      getPeople(app, token, {
        list: "group.gives",
        ...query,
      }) as Promise<ComResponse<unknown>>,
  },
] as const;

const NAMES_OF = (keys: string[]): string[] =>
  keys.flatMap((key) => [P[key].firstName, P[key].lastName]);

describe("quién entra: la matriz de roles, en las dos rutas", () => {
  for (const route of ROUTES) {
    describe(route.name, () => {
      it("sin token da 401", async () => {
        expect((await route.call(null, { country: "AR" })).status).toBe(401);
      });

      for (const role of ["alumno", "coach", "recepcion", "gestion"]) {
        it(`${role} recibe 403`, async () => {
          const res = await route.call(T[role], { country: "AR" });
          expect(res.status, res.raw).toBe(403);
        });
      }

      it("el dueño recibe 200", async () => {
        const res = await route.call(T.owner, { country: "AR" });
        expect(res.status, res.raw).toBe(200);
      });

      it("admin recibe 200 y ve su país", async () => {
        const res = await route.call(T.admin);
        expect(res.status, res.raw).toBe(200);
      });

      it("un admin sin país recibe 403", async () => {
        const res = await route.call(T.adminSinPais);
        expect(res.status, res.raw).toBe(403);
      });

      it("admin_sede: su sede da 200", async () => {
        const res = await route.call(T.adminSedeA, { branchId: A.id });
        expect(res.status, res.raw).toBe(200);
      });

      it("admin_sede: sin sede y con una sola asignada, usa la suya", async () => {
        const res = await route.call(T.adminSedeA);
        expect(res.status, res.raw).toBe(200);
        if (route.name === "numbers") {
          expect((res.body as CommunityNumbers).scope.branchId).toBe(A.id);
        } else {
          expect((res.body as PeopleList).title).toBe(`Dan en ${A.name}`);
        }
      });

      it("admin_sede: sin sede y con dos asignadas da 400 BRANCH_REQUIRED", async () => {
        const res = await route.call(T.adminSedeMulti);
        expect(res.status, res.raw).toBe(400);
        expect((JSON.parse(res.raw) as { code: string }).code).toBe(
          "BRANCH_REQUIRED",
        );
        const withOne = await route.call(T.adminSedeMulti, {
          branchId: B.id,
        });
        expect(withOne.status, withOne.raw).toBe(200);
      });

      it("admin_sede: una sede ajena da 403 BRANCH_OUT_OF_SCOPE", async () => {
        for (const other of [B.id, S.id]) {
          const res = await route.call(T.adminSedeA, { branchId: other });
          expect(res.status, res.raw).toBe(403);
          expect((JSON.parse(res.raw) as { code: string }).code).toBe(
            "BRANCH_OUT_OF_SCOPE",
          );
        }
      });
    });
  }
});

describe("L-03 y T-231-06: nadie ve a otra sede ni a otro país", () => {
  /** Todas las personas que devuelve cada lista de la respuesta de números. */
  async function everyoneSeenBy(
    token: string,
    query: ComQuery,
  ): Promise<{ ids: Set<number>; raws: string[] }> {
    const numbers = await getNumbers(app, token, query);
    expect(numbers.status, numbers.raw).toBe(200);
    const keys = [
      ...numbers.body.groups.items.map((item) => item.listKey),
      ...numbers.body.movement.rows.flatMap((row) =>
        row.cells.map((cell) => cell.listKey),
      ),
      ...numbers.body.near.rows.map((row) => row.listKey),
      ...numbers.body.cuts.dimensions.flatMap((dim) =>
        dim.rows.map((row) => row.listKey),
      ),
    ];
    const ids = new Set<number>();
    const raws: string[] = [];
    for (const key of keys) {
      const list = await getPeople(app, token, { ...query, list: key });
      expect(list.status, `${key}: ${list.raw}`).toBe(200);
      raws.push(list.raw);
      for (const row of list.body.people) ids.add(row.userId);
    }
    return { ids, raws };
  }

  it("admin_sede: ninguna persona de otra sede, tampoco quien se cambió de sede", async () => {
    const seen = await everyoneSeenBy(T.adminSedeA, {});
    const mustNotSee = ["b1", "b2", "s1", "movedAB"];
    for (const key of mustNotSee) {
      expect(seen.ids.has(P[key].id), `${key} se coló`).toBe(false);
      for (const raw of seen.raws) {
        for (const name of NAMES_OF([key])) expect(raw).not.toContain(name);
      }
    }
    // Y sí ve a los suyos, incluida quien llegó desde otra sede (la sede actual manda).
    for (const key of ["a1", "a2", "aStay", "movedBA"]) {
      expect(seen.ids.has(P[key].id), `${key} falta`).toBe(true);
    }
  });

  it("admin_sede: las celdas del movimiento cuentan solo a quienes hoy están en su sede", async () => {
    const res = await getNumbers(app, T.adminSedeA, {});
    const { movement, groups } = res.body;
    // aStay (gives -> gives) y movedBA (gives -> watches). movedAB está hoy en B.
    expect(movement.moved).toEqual({ numerator: 1, denominator: 2, pct: 50 });
    expect(movement.rows[0].cells[0].count).toBe(1);
    expect(movement.rows[0].cells[1].count).toBe(1);
    expect(movement.rows.reduce((acc, row) => acc + row.total, 0)).toBe(2);
    // La columna anterior mide la sede de la quincena anterior: aStay y movedAB.
    expect(groups.attended).toEqual({ current: 4, previous: 2 });
    // Desde la sede B, el que se fue de A aparece en su celda y el que vino a A no.
    const inB = await getPeople(app, T.owner, {
      country: "AR",
      branchId: B.id,
      list: "move.gives.gives",
    });
    expect(inB.body.people.map((p) => p.userId)).toEqual([P.movedAB.id]);
  });

  it("admin_sede con dos sedes: cada una por separado, sin mezclar", async () => {
    const inB = await everyoneSeenBy(T.adminSedeMulti, { branchId: B.id });
    expect(inB.ids.has(P.b1.id)).toBe(true);
    expect(inB.ids.has(P.a1.id)).toBe(false);
    expect(inB.ids.has(P.s1.id)).toBe(false);
  });

  it("un admin de Argentina no ve gente de una sede de España", async () => {
    const seen = await everyoneSeenBy(T.admin, {});
    expect(seen.ids.has(P.s1.id)).toBe(false);
    expect(seen.ids.has(P.a1.id)).toBe(true);
    expect(seen.ids.has(P.b1.id)).toBe(true);
    // Pedir España por la URL no le cambia nada: el país sale de su ficha.
    const lie = await getPeople(app, T.admin, {
      country: "ES",
      list: "group.gives",
    });
    expect(lie.body.people.map((p) => p.userId)).not.toContain(P.s1.id);
    // Y una sede de España es de otro país: 403.
    const outside = await getNumbers(app, T.admin, { branchId: S.id });
    expect(outside.status, outside.raw).toBe(403);
  });

  it("el dueño ve la sede de España solo con country=ES", async () => {
    const ar = await everyoneSeenBy(T.owner, { country: "AR" });
    expect(ar.ids.has(P.s1.id)).toBe(false);
    const es = await everyoneSeenBy(T.owner, { country: "ES" });
    expect(es.ids.has(P.s1.id)).toBe(true);
    expect(es.ids.has(P.a1.id)).toBe(false);
    expect(es.ids.size).toBe(1);
  });

  it("un admin de España ve solo España", async () => {
    const seen = await everyoneSeenBy(T.adminEs, {});
    expect([...seen.ids]).toEqual([P.s1.id]);
  });
});

describe("T-231-11 y T-231-12: cut.branch con una sede ajena", () => {
  it("el dueño ve a quienes están en la sede B; un admin_sede de A, con la misma clave, recibe cero personas", async () => {
    const key = `cut.branch.${B.id}`;
    const owner = await getPeople(app, T.owner, {
      country: "AR",
      branchId: B.id,
      list: key,
    });
    expect(owner.status, owner.raw).toBe(200);
    // b1 y movedAB están hoy en B con app; b2 no abrió la app.
    expect(owner.body.people.map((p) => p.userId).sort()).toEqual(
      [P.b1.id, P.movedAB.id].sort(),
    );

    const own = await getPeople(app, T.adminSedeA, { list: key });
    expect(own.status, own.raw).toBe(200);
    expect(own.body.total).toBe(0);
    expect(own.body.people).toEqual([]);
    // La respuesta ni siquiera nombra la sede ajena ni a sus alumnos.
    expect(own.raw).not.toContain(B.name);
    for (const name of NAMES_OF(["b1", "movedAB"])) {
      expect(own.raw).not.toContain(name);
    }
  });

  it("un admin de Argentina con la clave de la sede de España recibe cero personas; el dueño con country=ES, a s1", async () => {
    const key = `cut.branch.${S.id}`;
    const admin = await getPeople(app, T.admin, { list: key });
    expect(admin.status, admin.raw).toBe(200);
    expect(admin.body.total).toBe(0);
    const owner = await getPeople(app, T.owner, { country: "ES", list: key });
    expect(owner.body.people.map((p) => p.userId)).toEqual([P.s1.id]);
  });

  it("admin_sede: los cortes no traen la dimensión sede y cuentan solo su sede", async () => {
    const res = await getNumbers(app, T.adminSedeA, {});
    expect(res.status, res.raw).toBe(200);
    expect(res.body.cuts.dimensions.map((dim) => dim.key)).not.toContain(
      "branch",
    );
    // a1, a2, aStay y movedBA tienen app y están hoy en A.
    for (const dim of res.body.cuts.dimensions) {
      const total = dim.rows.reduce((sum, row) => sum + row.current.total, 0);
      expect(total, dim.key).toBe(4);
    }
  });

  it("un admin de Argentina no ve la sede de España en la dimensión sede ni en el resto", async () => {
    const res = await getNumbers(app, T.admin, {});
    expect(res.status, res.raw).toBe(200);
    const branchRows =
      res.body.cuts.dimensions.find((dim) => dim.key === "branch")?.rows ?? [];
    expect(branchRows.map((row) => row.key)).not.toContain(String(S.id));
    // a1, a2, aStay, b1, movedAB y movedBA: s1 (España) no suma.
    for (const dim of res.body.cuts.dimensions) {
      const total = dim.rows.reduce((sum, row) => sum + row.current.total, 0);
      expect(total, dim.key).toBe(6);
    }
  });
});

describe("T-231-08: los nombres solo viajan en /community/people", () => {
  const SEEDED = ["a1", "a2", "aStay", "b1", "b2", "s1", "movedAB", "movedBA"];

  it("el cuerpo de numbers no tiene ningún nombre sembrado ni claves de persona", async () => {
    const calls: Array<[string, ComQuery]> = [
      [T.owner, { country: "AR" }],
      [T.owner, { country: "ES" }],
      [T.admin, {}],
      [T.adminSedeA, {}],
    ];
    for (const [token, query] of calls) {
      const res = await getNumbers(app, token, query);
      expect(res.status, res.raw).toBe(200);
      for (const name of NAMES_OF(SEEDED)) expect(res.raw).not.toContain(name);
      expect(res.raw).not.toContain(danDos.firstName);
      for (const key of ['"userId"', '"name"', '"people"', '"firstName"']) {
        expect(res.raw, key).not.toContain(key);
      }
    }
  });

  it("el cuerpo de people sí trae los nombres completos y la sede por calle", async () => {
    const res = await getPeople(app, T.owner, {
      country: "AR",
      list: "group.gives",
    });
    expect(res.status, res.raw).toBe(200);
    expect(res.raw).toContain(P.a1.firstName);
    expect(res.raw).toContain(P.a1.lastName);
    expect(res.raw).toContain(A.name);
    expect(res.raw).toContain(B.name);
    expect(res.raw).toContain('"userId"');
  });
});

describe("T-231-07: las filas de otro gimnasio no mueven a nadie de grupo", () => {
  it("un regalo y un ingreso del gimnasio 2 que nombran a alumnos de El Templo no cambian sus grupos", async () => {
    const idsOf = async (list: string): Promise<number[]> =>
      (await getPeople(app, T.owner, { country: "AR", list })).body.people
        .map((p) => p.userId)
        .sort((a, b) => a - b);
    const sorted = (keys: string[]): number[] =>
      keys.map((key) => P[key].id).sort((a, b) => a - b);
    expect(await idsOf("group.gives")).toEqual(
      sorted(["a1", "aStay", "b1", "movedAB"]),
    );
    expect(await idsOf("group.watches")).toEqual(sorted(["a2", "movedBA"]));
    expect(await idsOf("group.no_app")).toEqual(sorted(["b2"]));
    expect(await idsOf("group.app_only")).toEqual([]);
  });
});

describe("REQ-14: cada gimnasio ve solo lo suyo", () => {
  it("el gimnasio 2 ve a su alumno y no a los de El Templo, en las dos rutas", async () => {
    const numbers = await getNumbers(app, T.dos, {});
    expect(numbers.status, numbers.raw).toBe(200);
    expect(numbers.body.groups.attended.current).toBe(1);
    expect(
      numbers.body.groups.items.find((item) => item.key === "gives")?.current
        .numerator,
    ).toBe(1);

    const list = await getPeople(app, T.dos, { list: "group.gives" });
    expect(list.status, list.raw).toBe(200);
    expect(list.body.people.map((p) => p.userId)).toEqual([danDos.id]);
    for (const name of NAMES_OF(["a1", "b1", "s1", "movedAB"])) {
      expect(list.raw).not.toContain(name);
    }
  });

  it("El Templo no ve al alumno del gimnasio 2", async () => {
    const list = await getPeople(app, T.owner, {
      country: "AR",
      list: "group.gives",
    });
    expect(list.status, list.raw).toBe(200);
    expect(list.body.people.map((p) => p.userId)).not.toContain(danDos.id);
    expect(list.raw).not.toContain(danDos.firstName);
    const numbers = await getNumbers(app, T.owner, { country: "AR" });
    // Los alumnos de la siembra (sin el de España ni el del otro gimnasio).
    expect(numbers.body.groups.attended.current).toBe(7);
  });

  it("una sede del gimnasio 1 pedida por el gimnasio 2 no devuelve datos", async () => {
    const res = await getPeople(app, T.dos, {
      branchId: A.id,
      list: "group.gives",
    });
    expect(res.status, res.raw).toBe(403);
  });
});

describe("REQ-14 / T-231-36: admin_sede no recibe cifras de otra sede en ningún bloque", () => {
  const BLOCKS = [
    "groups",
    "movement",
    "traits",
    "near",
    "comeback",
    "giftFunnel",
    "listFunnel",
    "shareFunnel",
    "encuentros",
    "cuts",
  ] as const;

  /** Gente de una sede en las dos quincenas, con regalos, listas, ingresos, plan, pieza compartida y encuentros. */
  async function seedWorld(
    branch: ComBranch,
    tag: string,
    encuentros: { groupId: number; ids: number[] }[],
  ): Promise<ComPerson[]> {
    const schedule = await seedClass(app, { branchId: branch.id });
    const receiver = await seedPerson(app, { branchId: branch.id });
    const people: ComPerson[] = [];
    for (const group of [
      "gives",
      "gives",
      "watches",
      "app_only",
      "no_app",
    ] as const) {
      const who = await seedPerson(app, {
        branchId: branch.id,
        firstName: `Zq${stamp}${tag}${people.length}`,
        lastName: `Apellido${stamp}${tag}${people.length}`,
      });
      people.push(who);
      for (const quincena of [cur, prev]) {
        await seedInGroup(app, {
          userId: who.id,
          quincena,
          group,
          branchId: branch.id,
          scheduleId: schedule,
          attendances: 3,
          receiverUserId: receiver.id,
          tz: TZ,
        });
      }
    }
    // La segunda semana de la quincena actual: la vuelta y los pasos cuentan.
    for (const who of [people[0], people[2]]) {
      await seedVisit(app, {
        userId: who.id,
        branchId: branch.id,
        scheduleId: schedule,
        sessionDate: dayInQuincena(cur, 8),
      });
    }
    const plan = await seedPlan(app, { durationDays: 30 });
    await seedSubscription(app, {
      userId: people[0].id,
      planId: plan,
      branchId: branch.id,
      startDate: dayInQuincena(prev, 0),
    });
    await seedSharePiece(app, {
      userId: people[0].id,
      kind: "week",
      presentedAt: instant(dayInQuincena(cur, 2), "10:00", TZ),
      openedAt: instant(dayInQuincena(cur, 2), "10:05", TZ),
      sharedAt: instant(dayInQuincena(cur, 2), "10:10", TZ),
    });
    for (const [index, encuentro] of encuentros.entries()) {
      for (const who of people.slice(0, 2 + index)) {
        await seedNotice(app, {
          userId: who.id,
          kind: "encuentro_publicado",
          refId: encuentro.groupId,
          readAt: new Date(),
        });
        await seedSignup(app, {
          encuentroId: encuentro.ids[0],
          userId: who.id,
          status: "asiste",
        });
      }
    }
    return people;
  }

  it("la respuesta ENTERA del admin_sede es igual antes y después de sembrar otra sede; el control sin sede sí cambia en cada bloque", async () => {
    const own = await seedBranch(app, { tz: TZ });
    const other = await seedBranch(app, { tz: TZ });
    // Dos encuentros del país: lo ven los dos, con la gente de cada sede.
    const encuentros: { groupId: number; ids: number[] }[] = [];
    for (const offset of [4, 9]) {
      const seeded = await seedEncuentroOf(app, {
        dates: [dayInQuincena(cur, offset)],
        publishQueuedAt: new Date(),
      });
      encuentros.push({ groupId: seeded.groupId, ids: seeded.encuentroIds });
    }
    await seedWorld(own, "Prop", encuentros);
    const sede = await staff("admin_sede", own, "sedeIsoTotal");

    const before = await getNumbers(app, sede.token, {});
    const controlBefore = await getNumbers(app, T.owner, { country: "AR" });
    expect(before.status, before.raw).toBe(200);
    expect(controlBefore.status, controlBefore.raw).toBe(200);
    // Que la sede tenga datos en los bloques que se comparan (no pasa en vacío).
    expect(before.body.groups.attended.current).toBe(5);
    expect(before.body.shareFunnel.rows[0].steps[0].value?.count).toBe(1);
    expect(
      before.body.encuentros.rows.some(
        (row) => row.steps[3].value?.count === 2,
      ),
    ).toBe(true);

    const otherPeople = await seedWorld(other, "Ajena", encuentros);
    const after = await getNumbers(app, sede.token, {});
    const controlAfter = await getNumbers(app, T.owner, { country: "AR" });
    expect(after.status, after.raw).toBe(200);

    // La respuesta entera, no bloque por bloque.
    expect(after.body).toEqual(before.body);
    expect(after.raw).toBe(before.raw);
    // Sin sede (dueño de Argentina), cada bloque sí cambió.
    for (const block of BLOCKS) {
      expect(
        controlAfter.body[block],
        `el control no cambió en ${block}: el caso pasaría en vacío`,
      ).not.toEqual(controlBefore.body[block]);
    }

    // Las listas de cada clave de la sede propia no traen a nadie de la ajena.
    const keys = [
      ...after.body.groups.items.map((item) => item.listKey),
      ...after.body.movement.rows.flatMap((row) =>
        row.cells.map((cell) => cell.listKey),
      ),
      ...after.body.near.rows.map((row) => row.listKey),
      ...after.body.cuts.dimensions.flatMap((dim) =>
        dim.rows.map((row) => row.listKey),
      ),
    ];
    expect(keys.length).toBeGreaterThan(0);
    const foreign = new Set(otherPeople.map((who) => who.id));
    for (const key of keys) {
      const list = await getPeople(app, sede.token, { list: key });
      expect(list.status, `${key}: ${list.raw}`).toBe(200);
      for (const row of list.body.people) {
        expect(
          foreign.has(row.userId),
          `${key} trae a alguien de otra sede`,
        ).toBe(false);
      }
      for (const who of otherPeople) {
        expect(list.raw).not.toContain(who.firstName);
      }
    }
  });
});
