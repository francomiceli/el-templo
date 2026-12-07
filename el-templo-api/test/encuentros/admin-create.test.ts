/**
 * Encuentros (fase 219, plan 04) — alta y lectura del admin contra MySQL real.
 *
 * Cobertura (EVT-01, EVT-04):
 *   (a) El owner crea una fecha: grupo, fila de `encuentros`, zona de la sede.
 *   (b) D-29: 1 a 6 fechas en un mismo grupo; 7 fechas, 400 sin guardar nada.
 *   (c) D-05: un domingo es válido en modo "Asisto".
 *   (d) D-03: lugar escrito, sin crear sedes.
 *   (e) 221 D-22: sin sedes convocadas (un pedido viejo que las manda se ignora),
 *       y la zona de un "otro lugar" sale del país del encuentro.
 *   (f) D-28: reservable (horario activo, día de la semana, hora y lugar del
 *       horario, cupo NULL y Aura 0).
 *   (g) Fecha pasada, llegada posterior al inicio y Aura fuera de 0..5.
 *   (h) D-19 / DP-12: roles de alta y alcance del admin_sede (por país, y sin
 *       sedes asignadas no ve nada).
 *   (i) DP-39: portada con foto solo del R2 propio.
 *   (j) Rango de lectura (62 días) y campos del calendario.
 *   (k) Horarios elegibles y números de un reservable (DP-45, DP-46).
 *   (l) Segundo gimnasio: no ve los encuentros del primero.
 *
 * COMO CORRERLO
 * -------------
 *   pnpm exec vitest run --no-file-parallelism test/encuentros/admin-create.test.ts
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import type { FastifyInstance } from "fastify";
import { and, asc, eq, inArray } from "drizzle-orm";
import {
  cleanAllTestData,
  createStaffUser,
  createTestApp,
  registerUser,
  getAuthToken,
} from "../helpers";
import * as schema from "../../src/db/schema";
import { tenantValues, tenantWhere } from "../../src/modules/shared/tenant";
import { addDays } from "../../src/modules/shared/date-utils";
import { isoWeekday } from "../../src/modules/encuentros/rules";
import {
  seedSecondTenant,
  limpiarSegundoGimnasio,
  TENANT_DOS,
  type SegundoGimnasio,
} from "../fixtures/second-tenant";
import {
  ENC_CTX,
  firstBranch,
  localToday,
  ownerToken,
  seedActiveMember,
  seedBooking,
  seedEncuentro,
  seedInscripcion,
  seedSchedule,
  validCreateBody,
} from "./_fixtures";

const BASE = "/api/admin/encuentros";

let app: FastifyInstance;
let branchA: number;
let tz: string;
let branchB: number;
let branchEs: number;
let owner: string;
let gym2: SegundoGimnasio;
let seq = 0;

interface Tokens {
  admin: string;
  adminSede: string;
  coach: string;
  member: string;
}
let tokens: Tokens;

function uniqueEmail(prefix: string): string {
  seq += 1;
  return `${prefix}-${seq}-${Date.now().toString(36)}@test.com`;
}

async function staffToken(
  role: "admin" | "admin_sede" | "coach",
  branchId: number,
): Promise<string> {
  const email = uniqueEmail(`enc-${role}`);
  await createStaffUser(app, {
    email,
    password: "pass123456",
    firstName: "Enc",
    lastName: role,
    role,
    branchId,
  });
  return getAuthToken(app, email, "pass123456");
}

function post(token: string, payload: object) {
  return app.inject({
    method: "POST",
    url: BASE,
    headers: { authorization: `Bearer ${token}` },
    payload,
  });
}

function get(token: string, url: string) {
  return app.inject({
    method: "GET",
    url,
    headers: { authorization: `Bearer ${token}` },
  });
}

/** Fecha a partir de hoy+7 cuyo día de la semana ISO es `isoDay` (1 lun .. 7 dom). */
function nextWeekday(isoDay: number): string {
  let date = addDays(localToday(tz), 7);
  while (isoWeekday(date) !== isoDay) date = addDays(date, 1);
  return date;
}

async function encuentroRows(groupId: number) {
  return app.db
    .select()
    .from(schema.encuentros)
    .where(
      and(
        tenantWhere(schema.encuentros, ENC_CTX),
        eq(schema.encuentros.groupId, groupId),
      ),
    );
}

async function allEncuentros() {
  return app.db
    .select({ id: schema.encuentros.id })
    .from(schema.encuentros)
    .where(tenantWhere(schema.encuentros, ENC_CTX));
}

async function allGroups() {
  return app.db
    .select({ id: schema.encuentroGrupos.id })
    .from(schema.encuentroGrupos)
    .where(tenantWhere(schema.encuentroGrupos, ENC_CTX));
}

async function branchCount(): Promise<number> {
  const rows = await app.db
    .select({ id: schema.branches.id })
    .from(schema.branches)
    .where(tenantWhere(schema.branches, ENC_CTX));
  return rows.length;
}

beforeAll(async () => {
  app = await createTestApp();
  const branch = await firstBranch(app);
  branchA = branch.id;
  tz = branch.timezone;

  const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const [branchBRow] = await app.db
    .insert(schema.branches)
    .values(
      tenantValues(ENC_CTX, {
        name: `Sede B encuentros ${suffix}`,
        code: `EN${suffix}`.slice(0, 20),
        country: "AR" as const,
        isActive: true,
        timezone: tz,
        isVirtual: false,
      }),
    )
    .$returningId();
  branchB = branchBRow.id;

  // Fase 221: una sede de España para los casos de país del encuentro.
  const [branchEsRow] = await app.db
    .insert(schema.branches)
    .values(
      tenantValues(ENC_CTX, {
        name: `Sede ES encuentros ${suffix}`,
        code: `ES${suffix}`.slice(0, 20),
        country: "ES" as const,
        isActive: true,
        timezone: "Europe/Madrid",
        isVirtual: false,
      }),
    )
    .$returningId();
  branchEs = branchEsRow.id;
});

afterAll(async () => {
  await cleanAllTestData(app);
  await limpiarSegundoGimnasio(app);
  // Las sedes se borran DESPUÉS de la limpieza: los encuentros no tienen cascada.
  await app.db
    .delete(schema.branches)
    .where(
      and(
        tenantWhere(schema.branches, ENC_CTX),
        inArray(schema.branches.id, [branchB, branchEs]),
      ),
    );
  await app.close();
});

beforeEach(async () => {
  // PRIMERO limpiar, DESPUÉS sembrar el gimnasio 2 (ver second-tenant.ts).
  await cleanAllTestData(app);
  gym2 = await seedSecondTenant(app);
  owner = await ownerToken(app);
  const email = uniqueEmail("enc-member");
  const registered = await registerUser(app, {
    email,
    password: "pass123456",
    branchId: branchA,
  });
  tokens = {
    admin: await staffToken("admin", branchA),
    adminSede: await staffToken("admin_sede", branchA),
    coach: await staffToken("coach", branchA),
    member: registered.token,
  };
});

// ═══════════════════════════════════════════════════════════════════════════
// (a)-(d) Alta de un encuentro "Asisto"
// ═══════════════════════════════════════════════════════════════════════════

describe("alta de encuentros — modo Asisto", () => {
  it("(a) el owner crea una fecha: un grupo y una fila con la zona de la sede", async () => {
    const res = await post(owner, validCreateBody(branchA, {}, tz));

    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.body) as {
      groupId: number;
      encuentroIds: number[];
    };
    expect(body.encuentroIds).toHaveLength(1);

    const rows = await encuentroRows(body.groupId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: body.encuentroIds[0],
      status: "activo",
      timezone: tz,
      branchId: branchA,
      placeName: null,
      capacity: null,
    });
    const [group] = await app.db
      .select()
      .from(schema.encuentroGrupos)
      .where(
        and(
          tenantWhere(schema.encuentroGrupos, ENC_CTX),
          eq(schema.encuentroGrupos.id, body.groupId),
        ),
      );
    expect(group).toMatchObject({
      signupMode: "asisto",
      auraAmount: 1,
      whoCanJoin: "activos",
    });
  });

  it("(a2) un admin también crea, y createdBy sale del token, nunca del body", async () => {
    const [ownerRow] = await app.db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(
        and(
          tenantWhere(schema.users, ENC_CTX),
          eq(schema.users.email, "admin@test.com"),
        ),
      );

    const res = await post(owner, {
      ...validCreateBody(branchA, {}, tz),
      createdBy: 987654321,
    });
    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.body) as { groupId: number };
    const [group] = await app.db
      .select({ createdBy: schema.encuentroGrupos.createdBy })
      .from(schema.encuentroGrupos)
      .where(
        and(
          tenantWhere(schema.encuentroGrupos, ENC_CTX),
          eq(schema.encuentroGrupos.id, body.groupId),
        ),
      );
    expect(group.createdBy).toBe(ownerRow.id);

    const adminRes = await post(tokens.admin, validCreateBody(branchA, {}, tz));
    expect(adminRes.statusCode).toBe(201);
  });

  it("(b) tres fechas son tres filas del mismo grupo; siete fechas dan 400 sin guardar nada", async () => {
    const today = localToday(tz);
    const dates = [addDays(today, 9), addDays(today, 3), addDays(today, 6)];
    const res = await post(owner, validCreateBody(branchA, { dates }, tz));

    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.body) as {
      groupId: number;
      encuentroIds: number[];
    };
    expect(body.encuentroIds).toHaveLength(3);
    const rows = await encuentroRows(body.groupId);
    expect(rows.map((r) => r.encuentroDate).sort()).toEqual([...dates].sort());

    const before = (await allEncuentros()).length;
    const seven = Array.from({ length: 7 }, (_, i) => addDays(today, 3 + i));
    const bad = await post(
      owner,
      validCreateBody(branchA, { dates: seven }, tz),
    );
    expect(bad.statusCode).toBe(400);
    expect((await allEncuentros()).length).toBe(before);
    expect((await allGroups()).length).toBe(1);
  });

  it("(b2) fechas repetidas dan 400 sin guardar nada", async () => {
    const date = addDays(localToday(tz), 5);
    const res = await post(
      owner,
      validCreateBody(branchA, { dates: [date, date] }, tz),
    );

    expect(res.statusCode).toBe(400);
    expect(await allEncuentros()).toHaveLength(0);
    expect(await allGroups()).toHaveLength(0);
  });

  it("(c) D-05: un domingo es una fecha válida en modo Asisto", async () => {
    const sunday = nextWeekday(7);
    const res = await post(
      owner,
      validCreateBody(branchA, { dates: [sunday] }, tz),
    );

    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.body) as { groupId: number };
    const rows = await encuentroRows(body.groupId);
    expect(rows[0].encuentroDate).toBe(sunday);
  });

  it("(d) D-03: un lugar escrito no crea sedes y deja branch_id en NULL", async () => {
    const before = await branchCount();
    const res = await post(
      owner,
      validCreateBody(
        branchA,
        {
          placeBranchId: null,
          placeName: "Playa Varese",
          placeAddress: "Costanera y calle 3",
        },
        tz,
      ),
    );

    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.body) as { groupId: number };
    const rows = await encuentroRows(body.groupId);
    expect(rows[0]).toMatchObject({
      branchId: null,
      placeName: "Playa Varese",
      placeAddress: "Costanera y calle 3",
    });
    expect(await branchCount()).toBe(before);
  });

  it("(d2) sin sede ni texto de lugar da 400", async () => {
    const res = await post(
      owner,
      validCreateBody(branchA, { placeBranchId: null, placeName: "  " }, tz),
    );

    expect(res.statusCode).toBe(400);
    expect(await allEncuentros()).toHaveLength(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// (e) Sin sedes convocadas (221 D-22)
// ═══════════════════════════════════════════════════════════════════════════

describe("alta de encuentros — sin sedes convocadas (221 D-22)", () => {
  it("(e) un pedido sin scopeBranchIds crea el encuentro y la lista guardada queda vacía", async () => {
    const body = validCreateBody(branchA, {}, tz);
    expect(body).not.toHaveProperty("scopeBranchIds");

    const res = await post(owner, body);

    expect(res.statusCode, res.body).toBe(201);
    const created = JSON.parse(res.body) as { groupId: number };
    const rows = await encuentroRows(created.groupId);
    expect(rows).toHaveLength(1);
    expect(rows[0].scopeBranchIds).toEqual([]);
  });

  it("(e2) un panel viejo que manda scopeBranchIds (aun con una sede de otro gimnasio) no rompe y se ignora", async () => {
    const res = await post(
      owner,
      validCreateBody(
        branchA,
        { scopeBranchIds: [branchB, branchA, branchB, gym2.branchId] },
        tz,
      ),
    );

    expect(res.statusCode, res.body).toBe(201);
    const created = JSON.parse(res.body) as { groupId: number };
    expect((await encuentroRows(created.groupId))[0].scopeBranchIds).toEqual(
      [],
    );

    const empty = await post(
      owner,
      validCreateBody(branchA, { scopeBranchIds: [] }, tz),
    );
    expect(empty.statusCode, empty.body).toBe(201);
  });

  it("(e3) un lugar de otro gimnasio sigue dando 400 y no guarda nada", async () => {
    const foreignPlace = await post(
      owner,
      validCreateBody(branchA, { placeBranchId: gym2.branchId }, tz),
    );

    expect(foreignPlace.statusCode).toBe(400);
    expect(await allEncuentros()).toHaveLength(0);
    expect(await allGroups()).toHaveLength(0);
  });

  it("(e4) las fechas que se suman a un grupo nuevo también guardan la lista vacía", async () => {
    const res = await post(
      owner,
      validCreateBody(
        branchA,
        { dates: [addDays(localToday(tz), 10), addDays(localToday(tz), 11)] },
        tz,
      ),
    );

    expect(res.statusCode, res.body).toBe(201);
    const created = JSON.parse(res.body) as { groupId: number };
    const rows = await encuentroRows(created.groupId);
    expect(rows.map((r) => r.scopeBranchIds)).toEqual([[], []]);
  });

  it("(e5) un 'otro lugar' de España toma la zona de la sede de España, y uno de Argentina la de Argentina", async () => {
    const spain = await post(
      owner,
      validCreateBody(
        branchA,
        { placeBranchId: null, placeName: "Parque de Madrid", country: "ES" },
        tz,
      ),
    );
    expect(spain.statusCode, spain.body).toBe(201);
    const spainRows = await encuentroRows(
      (JSON.parse(spain.body) as { groupId: number }).groupId,
    );
    // La regla (D-22) toma la zona de la sede de España activa, no virtual y de
    // menor id. La base de tests es compartida y otros archivos crean sedes de
    // España sin zona propia, así que se calcula cuál es en vez de suponer que
    // la de este archivo es la única.
    const [firstEs] = await app.db
      .select({ timezone: schema.branches.timezone })
      .from(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, ENC_CTX),
          eq(schema.branches.country, "ES"),
          eq(schema.branches.isActive, true),
          eq(schema.branches.isVirtual, false),
        ),
      )
      .orderBy(asc(schema.branches.id))
      .limit(1);
    expect(firstEs).toBeDefined();
    expect(spainRows[0]).toMatchObject({
      country: "ES",
      timezone: firstEs.timezone,
      branchId: null,
    });

    const argentina = await post(
      owner,
      validCreateBody(
        branchA,
        { placeBranchId: null, placeName: "Plaza del barrio", country: "AR" },
        tz,
      ),
    );
    expect(argentina.statusCode, argentina.body).toBe(201);
    const argentinaRows = await encuentroRows(
      (JSON.parse(argentina.body) as { groupId: number }).groupId,
    );
    expect(argentinaRows[0]).toMatchObject({ country: "AR", timezone: tz });
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// (f) Reservable
// ═══════════════════════════════════════════════════════════════════════════

describe("alta de encuentros — reservable (D-28)", () => {
  it("(f) con un horario activo y una fecha de su día toma hora y lugar del horario, sin cupo y con Aura 0", async () => {
    const schedule = await seedSchedule(app, {
      branchId: branchA,
      dayOfWeek: 3,
      startTime: "19:30",
    });
    const date = nextWeekday(3);

    const res = await post(
      owner,
      validCreateBody(
        branchA,
        {
          mode: "reservable",
          scheduleId: schedule.scheduleId,
          dates: [date],
          // Todo esto lo pisa el servicio con lo del horario.
          startTime: "08:00",
          arrivalTime: "07:30",
          capacity: 40,
          auraAmount: 3,
          placeBranchId: null,
          placeName: "Otro lugar",
        },
        tz,
      ),
    );

    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.body) as { groupId: number };
    const rows = await encuentroRows(body.groupId);
    expect(rows[0]).toMatchObject({
      encuentroDate: date,
      startTime: "19:30",
      arrivalTime: null,
      branchId: branchA,
      placeName: null,
      capacity: null,
    });
    const [group] = await app.db
      .select()
      .from(schema.encuentroGrupos)
      .where(
        and(
          tenantWhere(schema.encuentroGrupos, ENC_CTX),
          eq(schema.encuentroGrupos.id, body.groupId),
        ),
      );
    expect(group).toMatchObject({
      signupMode: "reservable",
      scheduleId: schedule.scheduleId,
      auraAmount: 0,
    });
  });

  it("(f2) una fecha de otro día de la semana o un domingo da 400 sin guardar nada", async () => {
    const schedule = await seedSchedule(app, {
      branchId: branchA,
      dayOfWeek: 3,
    });
    const base = {
      mode: "reservable" as const,
      scheduleId: schedule.scheduleId,
    };

    const otherDay = await post(
      owner,
      validCreateBody(branchA, { ...base, dates: [nextWeekday(4)] }, tz),
    );
    expect(otherDay.statusCode).toBe(400);

    const sunday = await post(
      owner,
      validCreateBody(branchA, { ...base, dates: [nextWeekday(7)] }, tz),
    );
    expect(sunday.statusCode).toBe(400);

    expect(await allEncuentros()).toHaveLength(0);
    expect(await allGroups()).toHaveLength(0);
  });

  it("(f3) sin horario, con un horario inactivo o de otro gimnasio da 400", async () => {
    const inactive = await seedSchedule(app, {
      branchId: branchA,
      dayOfWeek: 3,
      isActive: false,
    });
    const date = nextWeekday(3);

    const none = await post(
      owner,
      validCreateBody(branchA, { mode: "reservable", dates: [date] }, tz),
    );
    expect(none.statusCode).toBe(400);

    const off = await post(
      owner,
      validCreateBody(
        branchA,
        { mode: "reservable", scheduleId: inactive.scheduleId, dates: [date] },
        tz,
      ),
    );
    expect(off.statusCode).toBe(400);

    const foreign = await post(
      owner,
      validCreateBody(
        branchA,
        { mode: "reservable", scheduleId: gym2.scheduleId, dates: [date] },
        tz,
      ),
    );
    expect(foreign.statusCode).toBe(400);
    expect(await allEncuentros()).toHaveLength(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// (g) Validaciones de fechas, horas y Aura
// ═══════════════════════════════════════════════════════════════════════════

describe("alta de encuentros — validaciones", () => {
  it("(g) una fecha pasada da 400", async () => {
    const res = await post(
      owner,
      validCreateBody(branchA, { dates: [addDays(localToday(tz), -1)] }, tz),
    );

    expect(res.statusCode).toBe(400);
    expect(await allEncuentros()).toHaveLength(0);
  });

  it("(g2) la hora de llegada posterior a la de inicio da 400", async () => {
    const res = await post(
      owner,
      validCreateBody(
        branchA,
        { startTime: "10:00", arrivalTime: "11:00" },
        tz,
      ),
    );

    expect(res.statusCode).toBe(400);
    expect(await allEncuentros()).toHaveLength(0);
  });

  it("(g3) el Aura fuera de 0 a 5 da 400, y 0 y 5 son válidos", async () => {
    const six = await post(
      owner,
      validCreateBody(branchA, { auraAmount: 6 }, tz),
    );
    expect(six.statusCode).toBe(400);
    const negative = await post(
      owner,
      validCreateBody(branchA, { auraAmount: -1 }, tz),
    );
    expect(negative.statusCode).toBe(400);
    expect(await allEncuentros()).toHaveLength(0);

    const zero = await post(
      owner,
      validCreateBody(branchA, { auraAmount: 0 }, tz),
    );
    expect(zero.statusCode).toBe(201);
    const five = await post(
      owner,
      validCreateBody(branchA, { auraAmount: 5 }, tz),
    );
    expect(five.statusCode).toBe(201);
  });

  it("(g4) una fecha que no existe en el calendario da 400", async () => {
    const res = await post(
      owner,
      validCreateBody(branchA, { dates: ["2099-02-31"] }, tz),
    );

    expect(res.statusCode).toBe(400);
    expect(await allEncuentros()).toHaveLength(0);
  });

  it("(g5) título vacío o cupo 0 dan 400", async () => {
    const emptyTitle = await post(
      owner,
      validCreateBody(branchA, { title: "   " }, tz),
    );
    expect(emptyTitle.statusCode).toBe(400);
    const zeroCapacity = await post(
      owner,
      validCreateBody(branchA, { capacity: 0 }, tz),
    );
    expect(zeroCapacity.statusCode).toBe(400);
    expect(await allEncuentros()).toHaveLength(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// (h) Roles y alcance
// ═══════════════════════════════════════════════════════════════════════════

describe("encuentros del admin — roles y alcance (D-19, DP-34)", () => {
  it("(h) admin_sede, coach y alumno reciben 403 al crear y no se guarda nada", async () => {
    for (const token of [tokens.adminSede, tokens.coach, tokens.member]) {
      const res = await post(token, validCreateBody(branchA, {}, tz));
      expect(res.statusCode).toBe(403);
    }
    expect(await allEncuentros()).toHaveLength(0);
    expect(await allGroups()).toHaveLength(0);
  });

  it("(h2) coach y alumno no leen; admin_sede lee los de su país, de cualquier sede, y no los de otro país", async () => {
    const mine = await seedEncuentro(app, {
      title: "De mi sede",
      branchId: branchA,
      scopeBranchIds: [branchA],
    });
    const sameCountry = await seedEncuentro(app, {
      title: "De otra sede de mi país",
      branchId: branchB,
      scopeBranchIds: [branchB],
    });
    const otherCountry = await seedEncuentro(app, {
      title: "De otro país",
      branchId: branchEs,
      scopeBranchIds: [branchEs],
      country: "ES",
      timezone: "Europe/Madrid",
    });
    const today = localToday(tz);
    const url = `${BASE}?from=${today}&to=${addDays(today, 30)}`;

    expect((await get(tokens.coach, url)).statusCode).toBe(403);
    expect((await get(tokens.member, url)).statusCode).toBe(403);

    const res = await get(tokens.adminSede, url);
    expect(res.statusCode).toBe(200);
    const ids = (
      JSON.parse(res.body) as { encuentros: Array<{ id: number }> }
    ).encuentros.map((e) => e.id);
    expect(ids.sort((a, b) => a - b)).toEqual(
      [...mine.encuentroIds, ...sameCountry.encuentroIds].sort((a, b) => a - b),
    );

    const ownerRes = await get(owner, url);
    const ownerIds = (
      JSON.parse(ownerRes.body) as { encuentros: Array<{ id: number }> }
    ).encuentros.map((e) => e.id);
    expect(ownerIds.sort((a, b) => a - b)).toEqual(
      [
        ...mine.encuentroIds,
        ...sameCountry.encuentroIds,
        ...otherCountry.encuentroIds,
      ].sort((a, b) => a - b),
    );

    for (const visible of [mine, sameCountry]) {
      const detail = await get(
        tokens.adminSede,
        `${BASE}/${visible.encuentroIds[0]}`,
      );
      expect(detail.statusCode).toBe(200);
    }
    const hidden = await get(
      tokens.adminSede,
      `${BASE}/${otherCountry.encuentroIds[0]}`,
    );
    expect(hidden.statusCode).toBe(404);
  });

  it("(h3) un encuentro 'en otro lugar' lo ve el admin_sede de su país y no el de otro país", async () => {
    const here = await seedEncuentro(app, {
      branchId: null,
      placeName: "Parque",
      scopeBranchIds: [],
    });
    const abroad = await seedEncuentro(app, {
      branchId: null,
      placeName: "Parque de Madrid",
      scopeBranchIds: [],
      country: "ES",
      timezone: "Europe/Madrid",
    });
    const today = localToday(tz);

    const res = await get(
      tokens.adminSede,
      `${BASE}?from=${today}&to=${addDays(today, 30)}`,
    );

    const ids = (
      JSON.parse(res.body) as { encuentros: Array<{ id: number }> }
    ).encuentros.map((e) => e.id);
    expect(ids).toEqual(here.encuentroIds);
    expect(
      (await get(tokens.adminSede, `${BASE}/${here.encuentroIds[0]}`))
        .statusCode,
    ).toBe(200);
    expect(
      (await get(tokens.adminSede, `${BASE}/${abroad.encuentroIds[0]}`))
        .statusCode,
    ).toBe(404);
  });

  it("(h4) T-221-84: un admin_sede SIN sedes asignadas no ve nada, ni siquiera lo de su país ni los nombres de los anotados", async () => {
    const email = uniqueEmail("enc-sin-sedes");
    const userId = await createStaffUser(app, {
      email,
      password: "pass123456",
      firstName: "Sin",
      lastName: "Sedes",
      role: "admin_sede",
      branchId: branchA,
    });
    const noSedes = await getAuthToken(app, email, "pass123456");

    const withPlace = await seedEncuentro(app, {
      title: "Con sede, de mi país",
      branchId: branchA,
      scopeBranchIds: [branchA],
    });
    const elsewhere = await seedEncuentro(app, {
      title: "En otro lugar, de mi país",
      branchId: null,
      placeName: "Parque",
      scopeBranchIds: [],
    });
    const member = await seedActiveMember(app, { branchId: branchA });
    await seedInscripcion(app, {
      encuentroId: elsewhere.encuentroIds[0],
      userId: member.id,
      status: "asiste",
    });
    const today = localToday(tz);
    const listUrl = `${BASE}?from=${today}&to=${addDays(today, 30)}`;

    // Control: con su sede asignada (la que sembró el helper) sí los ve.
    const before = await get(noSedes, listUrl);
    expect(before.statusCode).toBe(200);
    expect(
      (JSON.parse(before.body) as { encuentros: unknown[] }).encuentros,
    ).toHaveLength(2);
    const seenBefore = await get(
      noSedes,
      `${BASE}/${elsewhere.encuentroIds[0]}/attendees`,
    );
    expect(seenBefore.statusCode).toBe(200);
    expect(seenBefore.body).toContain("Alumno");

    // Se le quitan todas las sedes: queda como un admin_sede sin asignar.
    await app.db
      .delete(schema.userBranches)
      .where(
        and(
          tenantWhere(schema.userBranches, ENC_CTX),
          eq(schema.userBranches.userId, userId),
        ),
      );

    const list = await get(noSedes, listUrl);
    expect(list.statusCode).toBe(200);
    expect(
      (JSON.parse(list.body) as { encuentros: unknown[] }).encuentros,
    ).toEqual([]);
    for (const seeded of [withPlace, elsewhere]) {
      const id = seeded.encuentroIds[0];
      expect((await get(noSedes, `${BASE}/${id}`)).statusCode).toBe(404);
      const attendees = await get(noSedes, `${BASE}/${id}/attendees`);
      expect(attendees.statusCode).toBe(404);
      expect(attendees.body).not.toContain("Alumno");
    }
  });
});

describe("Fase 221 CR-01: la lista del panel de un admin que no es dueño", () => {
  it("(h5) un admin de Argentina no ve en su lista los encuentros de España ni recibe sus nombres; el dueño ve los dos países", async () => {
    const argentina = await seedEncuentro(app, {
      title: "Lista de Argentina",
      branchId: branchA,
      scopeBranchIds: [],
    });
    const spain = await seedEncuentro(app, {
      title: "Lista de España",
      branchId: branchEs,
      scopeBranchIds: [],
      country: "ES",
      timezone: "Europe/Madrid",
    });
    const elsewhereSpain = await seedEncuentro(app, {
      title: "Lista de España en otro lugar",
      branchId: null,
      placeName: "Parque de Madrid",
      scopeBranchIds: [],
      country: "ES",
      timezone: "Europe/Madrid",
    });
    const today = localToday(tz);
    const url = `${BASE}?from=${today}&to=${addDays(today, 30)}`;

    const res = await get(tokens.admin, url);
    expect(res.statusCode).toBe(200);
    const ids = (
      JSON.parse(res.body) as { encuentros: Array<{ id: number }> }
    ).encuentros.map((e) => e.id);
    expect(ids).toEqual(argentina.encuentroIds);
    expect(res.body).not.toContain("Lista de España");

    const ownerRes = await get(owner, url);
    const ownerIds = (
      JSON.parse(ownerRes.body) as { encuentros: Array<{ id: number }> }
    ).encuentros.map((e) => e.id);
    expect(ownerIds.sort((a, b) => a - b)).toEqual(
      [
        ...argentina.encuentroIds,
        ...spain.encuentroIds,
        ...elsewhereSpain.encuentroIds,
      ].sort((a, b) => a - b),
    );
    // El ?country= del dueño es un filtro de pantalla, no le quita ni le da permisos.
    const ownerAr = await get(owner, `${url}&country=AR`);
    expect(ownerAr.statusCode).toBe(200);
  });

  it("(h6) un admin sin país resuelto no ve nada en la lista", async () => {
    const email = uniqueEmail("enc-admin-sin-pais");
    const adminId = await createStaffUser(app, {
      email,
      password: "pass123456",
      firstName: "Sin",
      lastName: "Pais",
      role: "admin",
      branchId: branchA,
    });
    const token = await getAuthToken(app, email, "pass123456");
    await seedEncuentro(app, {
      title: "Lista de Argentina",
      branchId: branchA,
      scopeBranchIds: [],
    });
    const today = localToday(tz);
    const url = `${BASE}?from=${today}&to=${addDays(today, 30)}`;

    // Control: con su país (Argentina, tomado de su sede) lo ve.
    const before = await get(token, url);
    expect(
      (JSON.parse(before.body) as { encuentros: unknown[] }).encuentros,
    ).toHaveLength(1);

    await app.db
      .update(schema.users)
      .set({ country: null })
      .where(
        and(tenantWhere(schema.users, ENC_CTX), eq(schema.users.id, adminId)),
      );

    const after = await get(token, url);
    expect(after.statusCode).toBe(200);
    expect(
      (JSON.parse(after.body) as { encuentros: unknown[] }).encuentros,
    ).toEqual([]);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// (i) Portada
// ═══════════════════════════════════════════════════════════════════════════

describe("alta de encuentros — portada (DP-39)", () => {
  it("(i) una foto con una URL ajena da 400", async () => {
    const res = await post(
      owner,
      validCreateBody(
        branchA,
        {
          coverKind: "foto",
          coverKey: null,
          coverUrl: "https://ejemplo.invalid/encuentros/portadas/x.jpg",
        },
        tz,
      ),
    );

    expect(res.statusCode).toBe(400);
    expect(await allEncuentros()).toHaveLength(0);
  });

  it("(i2) una foto del R2 propio con el prefijo correcto se acepta; con otro prefijo no", async () => {
    const previous = process.env.R2_PUBLIC_URL;
    process.env.R2_PUBLIC_URL = "https://r2.test.invalid";
    try {
      const ok = await post(
        owner,
        validCreateBody(
          branchA,
          {
            coverKind: "foto",
            coverKey: null,
            coverUrl: "https://r2.test.invalid/encuentros/portadas/1-foto.jpg",
          },
          tz,
        ),
      );
      expect(ok.statusCode).toBe(201);
      const body = JSON.parse(ok.body) as { groupId: number };
      const rows = await encuentroRows(body.groupId);
      expect(rows[0]).toMatchObject({
        coverKind: "foto",
        coverKey: null,
        coverUrl: "https://r2.test.invalid/encuentros/portadas/1-foto.jpg",
      });

      const wrongPrefix = await post(
        owner,
        validCreateBody(
          branchA,
          {
            coverKind: "foto",
            coverKey: null,
            coverUrl: "https://r2.test.invalid/blog/images/1-foto.jpg",
          },
          tz,
        ),
      );
      expect(wrongPrefix.statusCode).toBe(400);
    } finally {
      if (previous === undefined) delete process.env.R2_PUBLIC_URL;
      else process.env.R2_PUBLIC_URL = previous;
    }
  });

  it("(i3) un dibujo desconocido da 400 y sin dibujo usa 'luces'", async () => {
    const unknown = await post(
      owner,
      validCreateBody(branchA, { coverKey: "no-existe" }, tz),
    );
    expect(unknown.statusCode).toBe(400);

    const fallback = await post(
      owner,
      validCreateBody(branchA, { coverKey: null }, tz),
    );
    expect(fallback.statusCode).toBe(201);
    const body = JSON.parse(fallback.body) as { groupId: number };
    const rows = await encuentroRows(body.groupId);
    expect(rows[0]).toMatchObject({ coverKind: "dibujo", coverKey: "luces" });
  });

  it("(i4) la URL prefirmada de portada es solo para gerencia", async () => {
    for (const token of [tokens.adminSede, tokens.coach, tokens.member]) {
      const res = await app.inject({
        method: "POST",
        url: `${BASE}/cover-upload-url`,
        headers: { authorization: `Bearer ${token}` },
        payload: { filename: "portada.jpg" },
      });
      expect(res.statusCode).toBe(403);
    }
    // Con permiso: 200 si hay R2 configurado, 503 si no (nunca 403).
    const allowed = await app.inject({
      method: "POST",
      url: `${BASE}/cover-upload-url`,
      headers: { authorization: `Bearer ${owner}` },
      payload: { filename: "portada.jpg" },
    });
    expect([200, 503]).toContain(allowed.statusCode);

    const badExtension = await app.inject({
      method: "POST",
      url: `${BASE}/cover-upload-url`,
      headers: { authorization: `Bearer ${owner}` },
      payload: { filename: "portada.exe" },
    });
    expect(badExtension.statusCode).toBe(400);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// (j)-(k) Lectura
// ═══════════════════════════════════════════════════════════════════════════

describe("encuentros del admin — lectura", () => {
  it("(j) un rango de 70 días da 400; uno válido trae los campos del calendario", async () => {
    const today = localToday(tz);
    const tooLong = await get(
      owner,
      `${BASE}?from=${today}&to=${addDays(today, 70)}`,
    );
    expect(tooLong.statusCode).toBe(400);

    const reversed = await get(
      owner,
      `${BASE}?from=${addDays(today, 5)}&to=${today}`,
    );
    expect(reversed.statusCode).toBe(400);

    const seeded = await seedEncuentro(app, {
      dates: [addDays(today, 4), addDays(today, 11)],
      capacity: 15,
      title: "Con dos fechas",
    });
    const member = await seedActiveMember(app, { branchId: branchA });
    const waiting = await seedActiveMember(app, { branchId: branchA });
    await app.db.insert(schema.encuentroInscripciones).values([
      tenantValues(ENC_CTX, {
        encuentroId: seeded.encuentroIds[0],
        userId: member.id,
        status: "asiste" as const,
      }),
      tenantValues(ENC_CTX, {
        encuentroId: seeded.encuentroIds[0],
        userId: waiting.id,
        status: "espera" as const,
        waitlistPosition: 1,
      }),
    ]);

    const res = await get(
      owner,
      `${BASE}?from=${today}&to=${addDays(today, 30)}`,
    );
    expect(res.statusCode).toBe(200);
    const list = (
      JSON.parse(res.body) as {
        encuentros: Array<Record<string, unknown>>;
      }
    ).encuentros;
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({
      id: seeded.encuentroIds[0],
      groupId: seeded.groupId,
      groupSize: 2,
      title: "Con dos fechas",
      date: addDays(today, 4),
      mode: "asisto",
      status: "activo",
      capacity: 15,
      goingCount: 1,
      waitlistCount: 1,
      scheduleId: null,
    });
    expect(typeof list[0].placeLabel).toBe("string");
    expect(list[0].placeLabel).not.toBe("");
    expect(list[1]).toMatchObject({
      id: seeded.encuentroIds[1],
      goingCount: 0,
      waitlistCount: 0,
    });
  });

  it("(j2) el detalle trae todos los campos y las fechas del grupo", async () => {
    const today = localToday(tz);
    const seeded = await seedEncuentro(app, {
      dates: [addDays(today, 4), addDays(today, 11)],
      branchId: null,
      placeName: "Plaza central",
      auraAmount: 2,
      whoCanJoin: "todos",
    });

    const res = await get(owner, `${BASE}/${seeded.encuentroIds[1]}`);

    expect(res.statusCode).toBe(200);
    const detail = JSON.parse(res.body) as Record<string, unknown>;
    expect(detail).toMatchObject({
      id: seeded.encuentroIds[1],
      groupId: seeded.groupId,
      groupSize: 2,
      mode: "asisto",
      auraAmount: 2,
      whoCanJoin: "todos",
      placeName: "Plaza central",
      placeLabel: "Plaza central",
      placeBranchId: null,
      notifyOnPublish: false,
      scheduleDayOfWeek: null,
      coverKind: "dibujo",
      timezone: tz,
    });
    expect(detail.groupDates).toEqual([
      { id: seeded.encuentroIds[0], date: addDays(today, 4), status: "activo" },
      {
        id: seeded.encuentroIds[1],
        date: addDays(today, 11),
        status: "activo",
      },
    ]);
    expect(detail).toHaveProperty("whatToBring");
    expect(detail).toHaveProperty("arrivalTime");
    expect(detail.scopeBranchIds).toEqual([branchA]);
  });

  it("(j3) un id inexistente da 404", async () => {
    const res = await get(owner, `${BASE}/2147483000`);
    expect(res.statusCode).toBe(404);
  });

  it("(k) GET /schedules trae solo horarios activos del gimnasio con cupo numérico", async () => {
    const active = await seedSchedule(app, {
      branchId: branchA,
      dayOfWeek: 2,
      startTime: "07:00",
      maxCapacity: 18,
    });
    const inherits = await seedSchedule(app, {
      branchId: branchA,
      dayOfWeek: 5,
      startTime: "08:00",
      maxCapacity: null,
    });
    const inactive = await seedSchedule(app, {
      branchId: branchA,
      dayOfWeek: 4,
      isActive: false,
    });

    const res = await get(owner, `${BASE}/schedules`);

    expect(res.statusCode).toBe(200);
    const schedules = (
      JSON.parse(res.body) as {
        schedules: Array<{
          id: number;
          branchId: number;
          dayOfWeek: number;
          startTime: string;
          capacity: number;
          activityName: string;
          branchName: string;
        }>;
      }
    ).schedules;
    const ids = schedules.map((s) => s.id);
    expect(ids).toContain(active.scheduleId);
    expect(ids).toContain(inherits.scheduleId);
    expect(ids).not.toContain(inactive.scheduleId);
    expect(ids).not.toContain(gym2.scheduleId);
    for (const s of schedules) {
      expect(typeof s.capacity).toBe("number");
      expect(typeof s.activityName).toBe("string");
      expect(typeof s.branchName).toBe("string");
    }
    expect(schedules.find((s) => s.id === active.scheduleId)?.capacity).toBe(
      18,
    );
    // Orden por día de la semana y hora.
    const days = schedules.map((s) => s.dayOfWeek);
    expect([...days].sort((a, b) => a - b)).toEqual(days);

    // Un coach no ve los horarios elegibles.
    expect((await get(tokens.coach, `${BASE}/schedules`)).statusCode).toBe(403);
  });

  it("(k2) D-28 / DP-45: un reservable cuenta las reservas de su horario en esa fecha", async () => {
    const schedule = await seedSchedule(app, {
      branchId: branchA,
      dayOfWeek: 3,
      startTime: "19:00",
      maxCapacity: 14,
    });
    const date = nextWeekday(3);
    const otherDate = addDays(date, 7);
    const seeded = await seedEncuentro(app, {
      mode: "reservable",
      scheduleId: schedule.scheduleId,
      auraAmount: 0,
      dates: [date],
      startTime: "19:00",
    });

    const members = [
      await seedActiveMember(app, { branchId: branchA }),
      await seedActiveMember(app, { branchId: branchA }),
      await seedActiveMember(app, { branchId: branchA }),
    ];
    const waiting = await seedActiveMember(app, { branchId: branchA });
    await seedBooking(app, {
      userId: members[0].id,
      scheduleId: schedule.scheduleId,
      date,
      status: "reservado",
    });
    await seedBooking(app, {
      userId: members[1].id,
      scheduleId: schedule.scheduleId,
      date,
      status: "confirmado",
    });
    await seedBooking(app, {
      userId: members[2].id,
      scheduleId: schedule.scheduleId,
      date,
      status: "qr_escaneado",
    });
    await seedBooking(app, {
      userId: waiting.id,
      scheduleId: schedule.scheduleId,
      date,
      status: "lista_espera",
    });
    // Otra fecha del mismo horario: no suma.
    await seedBooking(app, {
      userId: members[0].id,
      scheduleId: schedule.scheduleId,
      date: otherDate,
      status: "reservado",
    });
    // Una inscripción propia del encuentro tampoco suma en un reservable.
    await app.db.insert(schema.encuentroInscripciones).values(
      tenantValues(ENC_CTX, {
        encuentroId: seeded.encuentroIds[0],
        userId: waiting.id,
        status: "asiste" as const,
      }),
    );

    const list = await get(owner, `${BASE}?from=${date}&to=${date}`);
    expect(list.statusCode).toBe(200);
    const summaries = (
      JSON.parse(list.body) as {
        encuentros: Array<Record<string, unknown>>;
      }
    ).encuentros;
    expect(summaries).toHaveLength(1);
    expect(summaries[0]).toMatchObject({
      id: seeded.encuentroIds[0],
      mode: "reservable",
      scheduleId: schedule.scheduleId,
      goingCount: 3,
      waitlistCount: 1,
      capacity: 14,
    });

    const detail = await get(owner, `${BASE}/${seeded.encuentroIds[0]}`);
    expect(detail.statusCode).toBe(200);
    expect(JSON.parse(detail.body)).toMatchObject({
      goingCount: 3,
      waitlistCount: 1,
      capacity: 14,
      scheduleDayOfWeek: 3,
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// (l) Segundo gimnasio
// ═══════════════════════════════════════════════════════════════════════════

describe("encuentros del admin — segundo gimnasio", () => {
  it("(l) un admin del gimnasio 2 no ve los encuentros del gimnasio 1", async () => {
    const seeded = await seedEncuentro(app);
    const today = localToday(tz);

    const detail = await get(
      gym2.adminToken,
      `${BASE}/${seeded.encuentroIds[0]}`,
    );
    expect(detail.statusCode).toBe(404);

    const list = await get(
      gym2.adminToken,
      `${BASE}?from=${today}&to=${addDays(today, 30)}`,
    );
    expect(list.statusCode).toBe(200);
    expect(
      (JSON.parse(list.body) as { encuentros: unknown[] }).encuentros,
    ).toHaveLength(0);
  });

  it("(l2) lo que crea el gimnasio 2 queda en su gimnasio, con sus sedes", async () => {
    // Un admin del gimnasio 2 no puede poner de lugar la sede del gimnasio 1.
    const cross = await post(
      gym2.adminToken,
      validCreateBody(gym2.branchId, { placeBranchId: branchA }, tz),
    );
    expect(cross.statusCode).toBe(400);

    const ok = await post(
      gym2.adminToken,
      validCreateBody(gym2.branchId, {}, tz),
    );
    expect(ok.statusCode).toBe(201);
    const body = JSON.parse(ok.body) as { groupId: number };
    const [group] = await app.db
      .select({ tenantId: schema.encuentroGrupos.tenantId })
      .from(schema.encuentroGrupos)
      .where(
        and(
          tenantWhere(schema.encuentroGrupos, { tenantId: TENANT_DOS }),
          eq(schema.encuentroGrupos.id, body.groupId),
        ),
      );
    expect(group.tenantId).toBe(TENANT_DOS);

    // El dueño del gimnasio 1 no lo ve.
    const detail = await get(
      owner,
      `${BASE}/${JSON.parse(ok.body).encuentroIds[0]}`,
    );
    expect(detail.statusCode).toBe(404);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Fase 221 (plan 05): el país del encuentro
// ═══════════════════════════════════════════════════════════════════════════

describe("Fase 221: país del encuentro", () => {
  async function countriesOf(groupId: number): Promise<string[]> {
    return (await encuentroRows(groupId)).map((r) => r.country);
  }

  it("con el lugar en una sede de Argentina, las fechas quedan con país AR", async () => {
    const res = await post(
      owner,
      validCreateBody(
        branchA,
        { dates: [addDays(localToday(tz), 10), addDays(localToday(tz), 11)] },
        tz,
      ),
    );

    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.body) as { groupId: number };
    expect(await countriesOf(body.groupId)).toEqual(["AR", "AR"]);
  });

  it("con el lugar en una sede de España, el dueño crea para ES aunque el pedido diga AR", async () => {
    const res = await post(
      owner,
      validCreateBody(branchEs, { country: "AR" }, tz),
    );

    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.body) as { groupId: number };
    expect(await countriesOf(body.groupId)).toEqual(["ES"]);
  });

  it("un administrador que no es dueño, de Argentina, no crea con el lugar en España: 403 y nada guardado", async () => {
    const res = await post(tokens.admin, validCreateBody(branchEs, {}, tz));

    expect(res.statusCode).toBe(403);
    expect(await allEncuentros()).toHaveLength(0);
    expect(await allGroups()).toHaveLength(0);
  });

  it("en otro lugar con country ES, el dueño crea para ES", async () => {
    const res = await post(
      owner,
      validCreateBody(
        branchA,
        { placeBranchId: null, placeName: "Parque de Madrid", country: "ES" },
        tz,
      ),
    );

    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.body) as { groupId: number };
    expect(await countriesOf(body.groupId)).toEqual(["ES"]);
  });

  it("en otro lugar sin country toma el país de quien crea", async () => {
    const res = await post(
      tokens.admin,
      validCreateBody(
        branchA,
        { placeBranchId: null, placeName: "Plaza del barrio" },
        tz,
      ),
    );

    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.body) as { groupId: number };
    expect(await countriesOf(body.groupId)).toEqual(["AR"]);
  });

  it("en otro lugar con country ES, un administrador de Argentina que no es dueño recibe 403 y no se guarda nada", async () => {
    const res = await post(
      tokens.admin,
      validCreateBody(
        branchA,
        { placeBranchId: null, placeName: "Parque de Madrid", country: "ES" },
        tz,
      ),
    );

    expect(res.statusCode).toBe(403);
    expect(await allEncuentros()).toHaveLength(0);
    expect(await allGroups()).toHaveLength(0);
  });

  it("un country que no es AR ni ES da 400 y no se guarda nada", async () => {
    const res = await post(owner, {
      ...validCreateBody(branchA, {}, tz),
      country: "BR",
    });

    expect(res.statusCode).toBe(400);
    expect(await allEncuentros()).toHaveLength(0);
    expect(await allGroups()).toHaveLength(0);
  });

  it("un reservable toma el país de la sede del horario", async () => {
    const schedule = await seedSchedule(app, {
      branchId: branchEs,
      dayOfWeek: 3,
      startTime: "19:30",
    });

    const res = await post(owner, {
      ...validCreateBody(branchA, {}, tz),
      mode: "reservable",
      scheduleId: schedule.scheduleId,
      dates: [nextWeekday(3)],
      placeBranchId: null,
    });

    expect(res.statusCode, res.body).toBe(201);
    const body = JSON.parse(res.body) as { groupId: number };
    expect(await countriesOf(body.groupId)).toEqual(["ES"]);
  });

  it("el detalle del panel trae el país del encuentro", async () => {
    const created = await post(owner, validCreateBody(branchEs, {}, tz));
    expect(created.statusCode).toBe(201);
    const id = (JSON.parse(created.body) as { encuentroIds: number[] })
      .encuentroIds[0];

    const detail = await get(owner, `${BASE}/${id}`);

    expect(detail.statusCode).toBe(200);
    expect((JSON.parse(detail.body) as { country: string }).country).toBe("ES");
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// "Mostrar cuántos van" y enlace externo (migración 0371)
// ═══════════════════════════════════════════════════════════════════════════

describe("alta de encuentros — mostrar cuántos van y enlace externo", () => {
  async function created(payload: object) {
    const res = await post(owner, payload);
    expect(res.statusCode).toBe(201);
    const { groupId } = JSON.parse(res.body) as { groupId: number };
    return encuentroRows(groupId);
  }

  it("(m1) sin mandar nada: se muestra el número y no hay enlace", async () => {
    const rows = await created(validCreateBody(branchA, {}, tz));

    expect(rows[0].showGoingCount).toBe(true);
    expect(rows[0].linkUrl).toBeNull();
    expect(rows[0].linkLabel).toBeNull();
    expect(rows[0].linkPremium).toBe(false);
    expect(rows[0].linkReplacesGoing).toBe(false);
    expect(rows[0].goingLabel).toBeNull();
  });

  it("(m2) sin cupo, showGoingCount false se guarda en todas las fechas", async () => {
    const rows = await created(
      validCreateBody(
        branchA,
        {
          showGoingCount: false,
          capacity: null,
          dates: [addDays(localToday(tz), 10), addDays(localToday(tz), 11)],
        },
        tz,
      ),
    );

    expect(rows).toHaveLength(2);
    expect(rows.map((r) => r.showGoingCount)).toEqual([false, false]);
  });

  it("(m3) con cupo el servidor guarda true aunque el cuerpo mande false", async () => {
    const rows = await created(
      validCreateBody(branchA, { capacity: 20, showGoingCount: false }, tz),
    );

    expect(rows[0].capacity).toBe(20);
    expect(rows[0].showGoingCount).toBe(true);
  });

  it("(m4) en un reservable (el cupo es el del horario) también se guarda true", async () => {
    const schedule = await seedSchedule(app, {
      branchId: branchA,
      dayOfWeek: 3,
      startTime: "19:30",
    });
    const rows = await created(
      validCreateBody(
        branchA,
        {
          mode: "reservable",
          scheduleId: schedule.scheduleId,
          dates: [nextWeekday(3)],
          showGoingCount: false,
        },
        tz,
      ),
    );

    expect(rows[0].showGoingCount).toBe(true);
  });

  it("(m5) el enlace y el texto se guardan recortados en cada fecha", async () => {
    const rows = await created(
      validCreateBody(
        branchA,
        {
          linkUrl: "  https://venti.com.ar/evento/123  ",
          linkLabel: "  Comprar entradas  ",
          dates: [addDays(localToday(tz), 10), addDays(localToday(tz), 11)],
        },
        tz,
      ),
    );

    for (const row of rows) {
      expect(row.linkUrl).toBe("https://venti.com.ar/evento/123");
      expect(row.linkLabel).toBe("Comprar entradas");
    }
  });

  it("(m6) enlace y texto vacíos pasan a null", async () => {
    const rows = await created(
      validCreateBody(branchA, { linkUrl: "   ", linkLabel: "" }, tz),
    );

    expect(rows[0].linkUrl).toBeNull();
    expect(rows[0].linkLabel).toBeNull();
  });

  it("(m7) un enlace http:// da 400 y no guarda nada", async () => {
    const res = await post(
      owner,
      validCreateBody(branchA, { linkUrl: "http://venti.com.ar/evento" }, tz),
    );

    expect(res.statusCode).toBe(400);
    expect(await allEncuentros()).toHaveLength(0);
  });

  it("(m8) javascript:, sin esquema o una URL inválida dan 400", async () => {
    for (const linkUrl of [
      "javascript:alert(1)",
      "venti.com.ar/evento",
      "https://",
      "https://exa mple.com",
      "ftp://venti.com.ar",
    ]) {
      const res = await post(owner, validCreateBody(branchA, { linkUrl }, tz));
      expect(res.statusCode, linkUrl).toBe(400);
    }
    expect(await allEncuentros()).toHaveLength(0);
  });

  it("(m9) el enlace de 501 letras da 400 y el de 500 se acepta", async () => {
    const prefix = "https://venti.com.ar/";
    const ok = await post(
      owner,
      validCreateBody(
        branchA,
        { linkUrl: prefix + "a".repeat(500 - prefix.length) },
        tz,
      ),
    );
    expect(ok.statusCode).toBe(201);

    const tooLong = await post(
      owner,
      validCreateBody(
        branchA,
        { linkUrl: prefix + "a".repeat(501 - prefix.length) },
        tz,
      ),
    );
    expect(tooLong.statusCode).toBe(400);
  });

  it("(m10) el texto del botón de 41 letras da 400 y el de 40 se acepta", async () => {
    const ok = await post(
      owner,
      validCreateBody(
        branchA,
        { linkUrl: "https://venti.com.ar/x", linkLabel: "a".repeat(40) },
        tz,
      ),
    );
    expect(ok.statusCode).toBe(201);

    const tooLong = await post(
      owner,
      validCreateBody(
        branchA,
        { linkUrl: "https://venti.com.ar/x", linkLabel: "a".repeat(41) },
        tz,
      ),
    );
    expect(tooLong.statusCode).toBe(400);
  });

  it("(m11) el detalle del admin devuelve los tres campos nuevos", async () => {
    const rows = await created(
      validCreateBody(
        branchA,
        {
          showGoingCount: false,
          linkUrl: "https://venti.com.ar/evento",
          linkLabel: "Entradas",
        },
        tz,
      ),
    );

    const res = await get(owner, `${BASE}/${rows[0].id}`);

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      showGoingCount: false,
      linkUrl: "https://venti.com.ar/evento",
      linkLabel: "Entradas",
      linkPremium: false,
      linkReplacesGoing: false,
      goingLabel: null,
    });
  });

  it("(m12) el botón destacado se guarda en cada fecha y sale en el detalle del admin", async () => {
    const rows = await created(
      validCreateBody(
        branchA,
        {
          linkUrl: "https://venti.com.ar/evento",
          linkPremium: true,
          dates: [addDays(localToday(tz), 10), addDays(localToday(tz), 11)],
        },
        tz,
      ),
    );

    for (const row of rows) expect(row.linkPremium).toBe(true);
    const res = await get(owner, `${BASE}/${rows[0].id}`);
    expect(res.json()).toMatchObject({ linkPremium: true });
  });

  it("(m14) reemplazar «Voy» por el enlace se guarda en cada fecha y sale en el detalle del admin", async () => {
    const rows = await created(
      validCreateBody(
        branchA,
        {
          linkUrl: "https://venti.com.ar/evento",
          linkLabel: "Comprar entrada",
          linkReplacesGoing: true,
          dates: [addDays(localToday(tz), 10), addDays(localToday(tz), 11)],
        },
        tz,
      ),
    );

    for (const row of rows) expect(row.linkReplacesGoing).toBe(true);
    const res = await get(owner, `${BASE}/${rows[0].id}`);
    expect(res.json()).toMatchObject({ linkReplacesGoing: true });
  });

  it("(m15) linkReplacesGoing que no es un booleano es 400", async () => {
    const res = await post(owner, {
      ...validCreateBody(
        branchA,
        { linkUrl: "https://venti.com.ar/evento" },
        tz,
      ),
      linkReplacesGoing: "si",
    });

    expect(res.statusCode).toBe(400);
  });

  it("(m16) el texto del botón de anotarse se guarda recortado en cada fecha y sale en el detalle del admin", async () => {
    const rows = await created(
      validCreateBody(
        branchA,
        {
          goingLabel: "  Sumame a la lista  ",
          dates: [addDays(localToday(tz), 10), addDays(localToday(tz), 11)],
        },
        tz,
      ),
    );

    for (const row of rows) expect(row.goingLabel).toBe("Sumame a la lista");
    const res = await get(owner, `${BASE}/${rows[0].id}`);
    expect(res.json()).toMatchObject({ goingLabel: "Sumame a la lista" });
  });

  it("(m17) el texto del botón de anotarse vacío, con espacios o null pasa a null", async () => {
    for (const goingLabel of ["", "   ", null]) {
      const rows = await created(validCreateBody(branchA, { goingLabel }, tz));
      expect(rows[0].goingLabel, JSON.stringify(goingLabel)).toBeNull();
    }
  });

  it("(m18) el texto del botón de anotarse de 41 letras da 400 y el de 40 se acepta", async () => {
    const ok = await post(
      owner,
      validCreateBody(branchA, { goingLabel: "a".repeat(40) }, tz),
    );
    expect(ok.statusCode).toBe(201);

    const tooLong = await post(
      owner,
      validCreateBody(branchA, { goingLabel: "a".repeat(41) }, tz),
    );
    expect(tooLong.statusCode).toBe(400);
  });

  it("(m19) goingLabel que no es un texto (un objeto) es 400", async () => {
    // Fastify convierte números y booleanos a texto: el objeto no se convierte.
    for (const goingLabel of [{ texto: "Quiero ir" }, {}]) {
      const res = await post(owner, {
        ...validCreateBody(branchA, {}, tz),
        goingLabel,
      });
      expect(res.statusCode, JSON.stringify(goingLabel)).toBe(400);
    }
  });

  it("(m13) linkPremium que no es un booleano es 400", async () => {
    const res = await post(owner, {
      ...validCreateBody(
        branchA,
        { linkUrl: "https://venti.com.ar/evento" },
        tz,
      ),
      linkPremium: "si",
    });

    expect(res.statusCode).toBe(400);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Textos propios de los avisos y publicar desde un borrador (migración 0374)
// ═══════════════════════════════════════════════════════════════════════════

describe("alta de encuentros — textos de los avisos y borrador", () => {
  async function createdGroup(payload: object) {
    const res = await post(owner, payload);
    expect(res.statusCode).toBe(201);
    return JSON.parse(res.body) as { groupId: number; encuentroIds: number[] };
  }

  async function groupRow(groupId: number) {
    const [row] = await app.db
      .select()
      .from(schema.encuentroGrupos)
      .where(
        and(
          tenantWhere(schema.encuentroGrupos, ENC_CTX),
          eq(schema.encuentroGrupos.id, groupId),
        ),
      );
    return row;
  }

  async function seedDraft(title: string | null): Promise<number> {
    const [row] = await app.db
      .insert(schema.encuentroBorradores)
      .values(tenantValues(ENC_CTX, { title, form: { title } }))
      .$returningId();
    return row.id;
  }

  async function draftExists(id: number): Promise<boolean> {
    const rows = await app.db
      .select({ id: schema.encuentroBorradores.id })
      .from(schema.encuentroBorradores)
      .where(
        and(
          tenantWhere(schema.encuentroBorradores, ENC_CTX),
          eq(schema.encuentroBorradores.id, id),
        ),
      );
    return rows.length > 0;
  }

  it("(t1) sin mandar nada, los doce textos quedan en NULL (automáticos)", async () => {
    const { groupId } = await createdGroup(validCreateBody(branchA, {}, tz));

    const group = await groupRow(groupId);
    expect(group.publishPushTitle).toBeNull();
    expect(group.publishPushBody).toBeNull();
    expect(group.lastCallPushTitle).toBeNull();
    expect(group.lastCallPushBody).toBeNull();
    expect(group.reminderPushTitle).toBeNull();
    expect(group.reminderPushBody).toBeNull();
    expect(group.changePushTitle).toBeNull();
    expect(group.changePushBody).toBeNull();
    expect(group.cancelPushTitle).toBeNull();
    expect(group.cancelPushBody).toBeNull();
    expect(group.promotedPushTitle).toBeNull();
    expect(group.promotedPushBody).toBeNull();
  });

  it("(t2) guarda los doce textos recortados en el grupo y el detalle los devuelve", async () => {
    const { groupId, encuentroIds } = await createdGroup(
      validCreateBody(
        branchA,
        {
          notifyOnPublish: true,
          publishPushTitle: "  Nuevo encuentro  ",
          publishPushBody: "  Mirá los detalles  ",
          lastCallPushTitle: "Último llamado",
          lastCallPushBody: "Quedan lugares",
          reminderPushTitle: "Mañana",
          reminderPushBody: "Te esperamos",
          changePushTitle: "  Cambió algo  ",
          changePushBody: "Mirá qué cambió",
          cancelPushTitle: "Se cae",
          cancelPushBody: "Otra vez será",
          promotedPushTitle: "¡Entraste!",
          promotedPushBody: "Te guardamos el lugar",
        },
        tz,
      ),
    );

    const group = await groupRow(groupId);
    expect(group.publishPushTitle).toBe("Nuevo encuentro");
    expect(group.publishPushBody).toBe("Mirá los detalles");
    expect(group.lastCallPushTitle).toBe("Último llamado");
    expect(group.lastCallPushBody).toBe("Quedan lugares");
    expect(group.reminderPushTitle).toBe("Mañana");
    expect(group.reminderPushBody).toBe("Te esperamos");
    expect(group.changePushTitle).toBe("Cambió algo");
    expect(group.changePushBody).toBe("Mirá qué cambió");
    expect(group.cancelPushTitle).toBe("Se cae");
    expect(group.cancelPushBody).toBe("Otra vez será");
    expect(group.promotedPushTitle).toBe("¡Entraste!");
    expect(group.promotedPushBody).toBe("Te guardamos el lugar");

    const res = await get(owner, `${BASE}/${encuentroIds[0]}`);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      publishPushTitle: "Nuevo encuentro",
      publishPushBody: "Mirá los detalles",
      lastCallPushTitle: "Último llamado",
      lastCallPushBody: "Quedan lugares",
      reminderPushTitle: "Mañana",
      reminderPushBody: "Te esperamos",
      changePushTitle: "Cambió algo",
      changePushBody: "Mirá qué cambió",
      cancelPushTitle: "Se cae",
      cancelPushBody: "Otra vez será",
      promotedPushTitle: "¡Entraste!",
      promotedPushBody: "Te guardamos el lugar",
    });
  });

  it("(t3) un texto vacío o con solo espacios pasa a NULL", async () => {
    const { groupId } = await createdGroup(
      validCreateBody(
        branchA,
        {
          notifyOnPublish: true,
          publishPushTitle: "   ",
          publishPushBody: "",
          lastCallPushTitle: null,
          reminderPushBody: "\n ",
          changePushTitle: "  ",
          changePushBody: "",
          cancelPushTitle: null,
          promotedPushBody: "\n ",
        },
        tz,
      ),
    );

    const group = await groupRow(groupId);
    expect(group.publishPushTitle).toBeNull();
    expect(group.publishPushBody).toBeNull();
    expect(group.lastCallPushTitle).toBeNull();
    expect(group.reminderPushBody).toBeNull();
    expect(group.changePushTitle).toBeNull();
    expect(group.changePushBody).toBeNull();
    expect(group.cancelPushTitle).toBeNull();
    expect(group.promotedPushBody).toBeNull();
  });

  it("(t4) 65 letras de título y 180 de cuerpo se aceptan, 66 y 181 dan 400 sin guardar nada", async () => {
    const ok = await post(
      owner,
      validCreateBody(
        branchA,
        {
          notifyOnPublish: true,
          publishPushTitle: "t".repeat(65),
          publishPushBody: "c".repeat(180),
          changePushTitle: "t".repeat(65),
          changePushBody: "c".repeat(180),
          cancelPushTitle: "t".repeat(65),
          cancelPushBody: "c".repeat(180),
          promotedPushTitle: "t".repeat(65),
          promotedPushBody: "c".repeat(180),
        },
        tz,
      ),
    );
    expect(ok.statusCode).toBe(201);
    const before = (await allEncuentros()).length;

    for (const overrides of [
      { publishPushTitle: "t".repeat(66) },
      { publishPushBody: "c".repeat(181) },
      { lastCallPushTitle: "t".repeat(66) },
      { lastCallPushBody: "c".repeat(181) },
      { reminderPushTitle: "t".repeat(66) },
      { reminderPushBody: "c".repeat(181) },
      { changePushTitle: "t".repeat(66) },
      { changePushBody: "c".repeat(181) },
      { cancelPushTitle: "t".repeat(66) },
      { cancelPushBody: "c".repeat(181) },
      { promotedPushTitle: "t".repeat(66) },
      { promotedPushBody: "c".repeat(181) },
    ]) {
      const res = await post(
        owner,
        validCreateBody(branchA, { notifyOnPublish: true, ...overrides }, tz),
      );
      expect(res.statusCode).toBe(400);
    }
    expect((await allEncuentros()).length).toBe(before);
  });

  it("(t5) sin 'Avisar al publicar' el texto de publicación no se guarda", async () => {
    const { groupId } = await createdGroup(
      validCreateBody(
        branchA,
        {
          notifyOnPublish: false,
          publishPushTitle: "No sale",
          publishPushBody: "No sale",
          lastCallPushTitle: "Sí se guarda",
        },
        tz,
      ),
    );

    const group = await groupRow(groupId);
    expect(group.publishPushTitle).toBeNull();
    expect(group.publishPushBody).toBeNull();
    expect(group.lastCallPushTitle).toBe("Sí se guarda");
  });

  it("(t6) un reservable no guarda textos de último llamado, recordatorio, cambio, cancelación ni conseguiste lugar", async () => {
    const schedule = await seedSchedule(app, {
      branchId: branchA,
      dayOfWeek: 2,
    });
    const { groupId } = await createdGroup(
      validCreateBody(
        branchA,
        {
          mode: "reservable",
          scheduleId: schedule.scheduleId,
          dates: [nextWeekday(2)],
          notifyOnPublish: true,
          publishPushTitle: "Publicación propia",
          lastCallPushTitle: "No aplica",
          lastCallPushBody: "No aplica",
          reminderPushTitle: "No aplica",
          reminderPushBody: "No aplica",
          changePushTitle: "No aplica",
          changePushBody: "No aplica",
          cancelPushTitle: "No aplica",
          cancelPushBody: "No aplica",
          promotedPushTitle: "No aplica",
          promotedPushBody: "No aplica",
        },
        tz,
      ),
    );

    const group = await groupRow(groupId);
    expect(group.publishPushTitle).toBe("Publicación propia");
    expect(group.lastCallPushTitle).toBeNull();
    expect(group.lastCallPushBody).toBeNull();
    expect(group.reminderPushTitle).toBeNull();
    expect(group.reminderPushBody).toBeNull();
    expect(group.changePushTitle).toBeNull();
    expect(group.changePushBody).toBeNull();
    expect(group.cancelPushTitle).toBeNull();
    expect(group.cancelPushBody).toBeNull();
    expect(group.promotedPushTitle).toBeNull();
    expect(group.promotedPushBody).toBeNull();
  });

  it("(t7) un texto que no es string (un objeto o una lista) es 400", async () => {
    for (const value of [{ a: 1 }, ["x"]]) {
      for (const field of [
        "publishPushTitle",
        "changePushTitle",
        "changePushBody",
        "cancelPushTitle",
        "cancelPushBody",
        "promotedPushTitle",
        "promotedPushBody",
      ]) {
        const res = await post(owner, {
          ...validCreateBody(branchA, {}, tz),
          [field]: value,
        });

        expect(res.statusCode, field).toBe(400);
      }
    }
  });

  it("(t8) con draftId el alta borra ese borrador", async () => {
    const draftId = await seedDraft("En curso");
    const otherDraftId = await seedDraft("Otro");

    await createdGroup(validCreateBody(branchA, { draftId }, tz));

    expect(await draftExists(draftId)).toBe(false);
    expect(await draftExists(otherDraftId)).toBe(true);
  });

  it("(t9) un draftId que no existe no rompe el alta", async () => {
    const res = await post(
      owner,
      validCreateBody(branchA, { draftId: 987654321 }, tz),
    );

    expect(res.statusCode).toBe(201);
  });

  it("(t10) si el alta falla (400) el borrador sigue ahí", async () => {
    const draftId = await seedDraft("Con error");

    const res = await post(
      owner,
      validCreateBody(branchA, { draftId, auraAmount: 9 }, tz),
    );

    expect(res.statusCode).toBe(400);
    expect(await draftExists(draftId)).toBe(true);
  });

  it("(t11) el alta no borra un borrador del otro gimnasio aunque mande su id", async () => {
    const [foreign] = await app.db
      .insert(schema.encuentroBorradores)
      .values(
        tenantValues(
          { tenantId: TENANT_DOS },
          { title: "Del otro gimnasio", form: { title: "Del otro gimnasio" } },
        ),
      )
      .$returningId();

    await createdGroup(validCreateBody(branchA, { draftId: foreign.id }, tz));

    const rows = await app.db
      .select({ id: schema.encuentroBorradores.id })
      .from(schema.encuentroBorradores)
      .where(
        and(
          tenantWhere(schema.encuentroBorradores, { tenantId: TENANT_DOS }),
          eq(schema.encuentroBorradores.id, foreign.id),
        ),
      );
    expect(rows).toHaveLength(1);
  });

  it("(t12) draftId que no es un entero positivo es 400", async () => {
    for (const draftId of [0, -1, 1.5, "abc"]) {
      const res = await post(owner, {
        ...validCreateBody(branchA, {}, tz),
        draftId,
      });
      expect(res.statusCode).toBe(400);
    }
  });
});
