/**
 * Encuentros (fase 219, plan 05) — inscripción, lista de espera y Aura contra
 * MySQL real.
 *
 * Cobertura (EVT-02, EVT-05):
 *   (1) D-16: "Asisto" acredita el Aura del grupo, una vez por inscripción.
 *   (2) D-17: "Asisto" → baja → "Asisto" deja +n con 3 filas de ledger.
 *   (3) D-14: repetir "Asisto" no duplica inscripción ni Aura.
 *   (4) DP-11: Aura 0 o módulo apagado no escriben ledger.
 *   (5) D-06: sin cupo no hay lista de espera.
 *   (6) DP-13 / DP-14: cupo lleno rechaza; la espera es un pedido explícito.
 *   (7) DP-20: dos "Asisto" simultáneos con 1 lugar.
 *   (8) D-13: la baja promueve al primero de la espera, con Aura y aviso.
 *   (9) Salir de la espera renumera.
 *   (10) D-10 / DP-15: "solo activos" vs "todos".
 *   (11) Baja y alta después del inicio.
 *   (12) Otro país (221 D-22), otro gimnasio, cancelado y reservable.
 *   (13) D-09: no crea reservas.
 *   (14) Staff no se anota.
 *   (16) 221 D-22: se anota y se da de baja en cualquier sede de su país, y en
 *        ninguna de otro país.
 *
 * COMO CORRERLO
 * -------------
 *   pnpm exec vitest run --no-file-parallelism test/encuentros/signup.test.ts
 */

import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
  beforeEach,
  afterEach,
} from "vitest";
import type { FastifyInstance } from "fastify";
import { and, asc, eq, inArray } from "drizzle-orm";
import {
  cleanAllTestData,
  createStaffUser,
  createTestApp,
  getAuthToken,
} from "../helpers";
import * as schema from "../../src/db/schema";
import { tenantValues, tenantWhere } from "../../src/modules/shared/tenant";
import { addDays } from "../../src/modules/shared/date-utils";
import { ENCUENTRO_AURA_REFERENCE } from "../../src/modules/encuentros/rules";
import { restoreTemploFlags, setModuleFlag } from "../fixtures/module-flags";
import {
  TENANT_DOS,
  TENANT_TEMPLO,
  limpiarSegundoGimnasio,
  seedSecondTenant,
} from "../fixtures/second-tenant";
import {
  ENC_CTX,
  firstBranch,
  localToday,
  seedActiveMember,
  seedEncuentro,
  seedInscripcion,
  seedMemberWithPlan,
  seedSchedule,
  setUserStatus,
} from "./_fixtures";

const BASE = "/api/members/encuentros";

let app: FastifyInstance;
let branchA: number;
/** Otra sede de Argentina (221 D-22: anotarse a un encuentro de otra sede del país). */
let branchB: number;
/** Sede de España (221 D-22: un encuentro de otro país no admite anotarse). */
let branchEs: number;
let tz: string;
let seq = 0;

interface Member {
  id: number;
  token: string;
}

function attend(token: string, encuentroId: number, payload: object = {}) {
  return app.inject({
    method: "POST",
    url: `${BASE}/${encuentroId}/attend`,
    headers: { authorization: `Bearer ${token}` },
    payload,
  });
}

function leave(token: string, encuentroId: number) {
  return app.inject({
    method: "DELETE",
    url: `${BASE}/${encuentroId}/attend`,
    headers: { authorization: `Bearer ${token}` },
  });
}

function newMember(): Promise<Member> {
  return seedActiveMember(app, { branchId: branchA });
}

async function balance(userId: number): Promise<number> {
  const [row] = await app.db
    .select({ balance: schema.auraBalances.balance })
    .from(schema.auraBalances)
    .where(
      and(
        tenantWhere(schema.auraBalances, ENC_CTX),
        eq(schema.auraBalances.userId, userId),
      ),
    );
  return row?.balance ?? 0;
}

async function ledger(userId: number) {
  return app.db
    .select()
    .from(schema.auraTransactions)
    .where(
      and(
        tenantWhere(schema.auraTransactions, ENC_CTX),
        eq(schema.auraTransactions.userId, userId),
        eq(schema.auraTransactions.sourceType, "encuentro"),
      ),
    )
    .orderBy(asc(schema.auraTransactions.id));
}

async function inscripciones(encuentroId: number, userId?: number) {
  const rows = await app.db
    .select()
    .from(schema.encuentroInscripciones)
    .where(
      and(
        tenantWhere(schema.encuentroInscripciones, ENC_CTX),
        eq(schema.encuentroInscripciones.encuentroId, encuentroId),
      ),
    )
    .orderBy(asc(schema.encuentroInscripciones.id));
  return userId === undefined ? rows : rows.filter((r) => r.userId === userId);
}

async function bookingCount(userId: number): Promise<number> {
  const rows = await app.db
    .select({ id: schema.bookings.id })
    .from(schema.bookings)
    .where(
      and(
        tenantWhere(schema.bookings, ENC_CTX),
        eq(schema.bookings.memberId, userId),
      ),
    );
  return rows.length;
}

/** El aviso "¡Conseguiste lugar!": va a la cola (con token) o a la bandeja (sin token). */
async function promotedNotice(userId: number) {
  const inbox = await app.db
    .select({
      route: schema.memberNotifications.route,
      section: schema.memberNotifications.destinationSection,
      title: schema.memberNotifications.title,
      body: schema.memberNotifications.body,
    })
    .from(schema.memberNotifications)
    .where(
      and(
        tenantWhere(schema.memberNotifications, ENC_CTX),
        eq(schema.memberNotifications.userId, userId),
        eq(schema.memberNotifications.kind, "encuentro_lugar"),
      ),
    );
  const queued = await app.db
    .select({
      route: schema.pendingNotifications.route,
      section: schema.pendingNotifications.destinationSection,
      title: schema.pendingNotifications.title,
      body: schema.pendingNotifications.body,
    })
    .from(schema.pendingNotifications)
    .where(
      and(
        tenantWhere(schema.pendingNotifications, ENC_CTX),
        eq(schema.pendingNotifications.userId, userId),
        eq(schema.pendingNotifications.inboxKind, "encuentro_lugar"),
      ),
    );
  return [...inbox, ...queued];
}

beforeAll(async () => {
  app = await createTestApp();
  const branch = await firstBranch(app);
  branchA = branch.id;
  tz = branch.timezone;
  const suffix = Date.now().toString(36).slice(-6);
  const [rowB] = await app.db
    .insert(schema.branches)
    .values(
      tenantValues(ENC_CTX, {
        name: `Sede B signup ${suffix}`,
        code: `SB${suffix}`.slice(0, 20),
        country: "AR" as const,
        isActive: true,
        timezone: tz,
        isVirtual: false,
      }),
    )
    .$returningId();
  branchB = rowB.id;
  const [rowEs] = await app.db
    .insert(schema.branches)
    .values(
      tenantValues(ENC_CTX, {
        name: `Sede ES signup ${suffix}`,
        code: `SE${suffix}`.slice(0, 20),
        country: "ES" as const,
        isActive: true,
        timezone: "Europe/Madrid",
        isVirtual: false,
      }),
    )
    .$returningId();
  branchEs = rowEs.id;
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
  await cleanAllTestData(app);
});

afterEach(async () => {
  await restoreTemploFlags(app);
});

// ═══════════════════════════════════════════════════════════════════════════
// Aura (D-16, D-17, DP-11)
// ═══════════════════════════════════════════════════════════════════════════

describe("inscripción — Aura", () => {
  it("(1) D-16: 'Asisto' acredita el Aura del grupo una sola vez", async () => {
    const { encuentroIds } = await seedEncuentro(app, { auraAmount: 1 });
    const member = await newMember();

    const res = await attend(member.token, encuentroIds[0]);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      state: "asiste",
      auraAwarded: 1,
      goingCount: 1,
      waitlistCount: 0,
    });

    const rows = await inscripciones(encuentroIds[0], member.id);
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("asiste");

    const entries = await ledger(member.id);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      sourceType: "encuentro",
      referenceType: ENCUENTRO_AURA_REFERENCE.asisto,
      referenceId: rows[0].id,
      amount: 1,
    });
    expect(await balance(member.id)).toBe(1);
  });

  it("(2) D-17: 'Asisto', baja y 'Asisto' dejan +1 con tres filas de ledger", async () => {
    const { encuentroIds } = await seedEncuentro(app, { auraAmount: 1 });
    const member = await newMember();

    expect((await attend(member.token, encuentroIds[0])).statusCode).toBe(200);
    const out = await leave(member.token, encuentroIds[0]);
    expect(out.statusCode).toBe(200);
    expect(out.json()).toMatchObject({ auraRemoved: 1, goingCount: 0 });
    expect(await balance(member.id)).toBe(0);
    expect((await attend(member.token, encuentroIds[0])).statusCode).toBe(200);

    expect(await balance(member.id)).toBe(1);
    const entries = await ledger(member.id);
    expect(entries.map((e) => e.amount)).toEqual([1, -1, 1]);
    expect(entries[1].referenceType).toBe(ENCUENTRO_AURA_REFERENCE.baja);
    expect(entries[1].referenceId).toBe(entries[0].referenceId);

    const rows = await inscripciones(encuentroIds[0], member.id);
    expect(rows.map((r) => r.status)).toEqual(["baja", "asiste"]);
  });

  it("(3) D-14: repetir 'Asisto' devuelve el mismo estado sin otra fila ni otra Aura", async () => {
    const { encuentroIds } = await seedEncuentro(app);
    const member = await newMember();

    const first = await attend(member.token, encuentroIds[0]);
    const second = await attend(member.token, encuentroIds[0]);
    expect(second.statusCode).toBe(200);
    expect(second.json()).toMatchObject({
      state: "asiste",
      auraAwarded: 0,
      goingCount: 1,
    });
    expect(first.json().state).toBe("asiste");

    expect(await inscripciones(encuentroIds[0], member.id)).toHaveLength(1);
    expect(await ledger(member.id)).toHaveLength(1);
    expect(await balance(member.id)).toBe(1);
  });

  it("(4) DP-11: con Aura 0 o con el módulo de Aura apagado no se escribe ledger, y la baja tampoco", async () => {
    const zero = await seedEncuentro(app, { auraAmount: 0 });
    const memberA = await newMember();
    const resZero = await attend(memberA.token, zero.encuentroIds[0]);
    expect(resZero.statusCode).toBe(200);
    expect(resZero.json()).toMatchObject({ state: "asiste", auraAwarded: 0 });
    expect(await ledger(memberA.id)).toHaveLength(0);
    expect(
      (await leave(memberA.token, zero.encuentroIds[0])).json(),
    ).toMatchObject({
      auraRemoved: 0,
    });
    expect(await ledger(memberA.id)).toHaveLength(0);

    await setModuleFlag(app, TENANT_TEMPLO, "templo-gamification", false);
    const off = await seedEncuentro(app, { auraAmount: 3 });
    const memberB = await newMember();
    const resOff = await attend(memberB.token, off.encuentroIds[0]);
    expect(resOff.statusCode).toBe(200);
    expect(resOff.json()).toMatchObject({ state: "asiste", auraAwarded: 0 });
    expect(await ledger(memberB.id)).toHaveLength(0);
    expect(await balance(memberB.id)).toBe(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Cupo y lista de espera (D-06, D-13, DP-13, DP-14, DP-20)
// ═══════════════════════════════════════════════════════════════════════════

describe("inscripción — cupo y lista de espera", () => {
  it("(5) D-06: sin cupo nadie queda afuera y no hay lista de espera", async () => {
    const { encuentroIds } = await seedEncuentro(app, { capacity: null });
    const members = [await newMember(), await newMember(), await newMember()];

    for (const member of members) {
      const res = await attend(member.token, encuentroIds[0]);
      expect(res.statusCode).toBe(200);
      expect(res.json().state).toBe("asiste");
    }
    const rows = await inscripciones(encuentroIds[0]);
    expect(rows.filter((r) => r.status === "asiste")).toHaveLength(3);
    expect(rows.filter((r) => r.status === "espera")).toHaveLength(0);
  });

  it("(6) DP-13 / DP-14: con cupo lleno 'Asisto' rechaza y la espera es un pedido explícito", async () => {
    const { encuentroIds } = await seedEncuentro(app, { capacity: 1 });
    const first = await newMember();
    const second = await newMember();
    const third = await newMember();
    const fourth = await newMember();

    expect((await attend(first.token, encuentroIds[0])).json().state).toBe(
      "asiste",
    );

    const full = await attend(second.token, encuentroIds[0], {
      waitlist: false,
    });
    expect(full.statusCode).toBe(409);
    expect(full.json().code).toBe("ENCUENTRO_LLENO");
    expect(await inscripciones(encuentroIds[0], second.id)).toHaveLength(0);

    const waiting = await attend(second.token, encuentroIds[0], {
      waitlist: true,
    });
    expect(waiting.statusCode).toBe(200);
    expect(waiting.json()).toMatchObject({
      state: "espera",
      waitlistPosition: 1,
      auraAwarded: 0,
      goingCount: 1,
      waitlistCount: 1,
    });
    expect(await ledger(second.id)).toHaveLength(0);

    const next = await attend(third.token, encuentroIds[0], { waitlist: true });
    expect(next.json()).toMatchObject({ state: "espera", waitlistPosition: 2 });

    // DP-14: con lugar libre, pedir la espera igual lo anota.
    const other = await seedEncuentro(app, { capacity: 5 });
    const direct = await attend(fourth.token, other.encuentroIds[0], {
      waitlist: true,
    });
    expect(direct.json()).toMatchObject({
      state: "asiste",
      waitlistPosition: null,
    });
  });

  it("(7) DP-20: dos 'Asisto' simultáneos con un solo lugar dejan uno anotado y el otro con ENCUENTRO_LLENO", async () => {
    const { encuentroIds } = await seedEncuentro(app, { capacity: 1 });
    const a = await newMember();
    const b = await newMember();

    const [resA, resB] = await Promise.all([
      attend(a.token, encuentroIds[0]),
      attend(b.token, encuentroIds[0]),
    ]);
    const codes = [resA.statusCode, resB.statusCode].sort();
    expect(codes).toEqual([200, 409]);
    const loser = resA.statusCode === 409 ? resA : resB;
    expect(loser.json().code).toBe("ENCUENTRO_LLENO");

    const rows = await inscripciones(encuentroIds[0]);
    expect(rows.filter((r) => r.status === "asiste")).toHaveLength(1);
  });

  it("(8) D-13: la baja de un anotado promueve al primero de la espera, con Aura y aviso", async () => {
    const { encuentroIds } = await seedEncuentro(app, {
      capacity: 1,
      auraAmount: 1,
    });
    const encuentroId = encuentroIds[0];
    const holder = await newMember();
    const firstWaiting = await newMember();
    const secondWaiting = await newMember();

    await attend(holder.token, encuentroId);
    await attend(firstWaiting.token, encuentroId, { waitlist: true });
    await attend(secondWaiting.token, encuentroId, { waitlist: true });

    const out = await leave(holder.token, encuentroId);
    expect(out.statusCode).toBe(200);
    expect(out.json()).toMatchObject({
      auraRemoved: 1,
      goingCount: 1,
      waitlistCount: 1,
    });

    const [promoted] = await inscripciones(encuentroId, firstWaiting.id);
    expect(promoted.status).toBe("asiste");
    expect(promoted.promotedAt).not.toBeNull();
    expect(promoted.waitlistPosition).toBeNull();
    expect(await balance(firstWaiting.id)).toBe(1);
    expect(await balance(holder.id)).toBe(0);

    const [stillWaiting] = await inscripciones(encuentroId, secondWaiting.id);
    expect(stillWaiting.status).toBe("espera");
    expect(stillWaiting.waitlistPosition).toBe(1);
    expect(await ledger(secondWaiting.id)).toHaveLength(0);

    const notices = await promotedNotice(firstWaiting.id);
    expect(notices).toHaveLength(1);
    expect(notices[0].route).toBe(`/encuentros/${encuentroId}`);
    expect(notices[0].section).toBe("mi_templo");
    expect(await promotedNotice(secondWaiting.id)).toHaveLength(0);
  });

  it("(8b) mig 0380: la baja que promueve avisa con el texto propio del grupo, título y cuerpo por separado", async () => {
    const both = await seedEncuentro(app, {
      capacity: 1,
      promotedPushTitle: "¡Entraste!",
      promotedPushBody: "Te guardamos el lugar",
    });
    const onlyBody = await seedEncuentro(app, {
      capacity: 1,
      promotedPushBody: "Solo cuerpo propio",
    });
    const plain = await seedEncuentro(app, { capacity: 1 });
    const cases = [
      { seeded: both, title: "¡Entraste!", body: "Te guardamos el lugar" },
      {
        seeded: onlyBody,
        title: "¡Conseguiste lugar!",
        body: "Solo cuerpo propio",
      },
      { seeded: plain, title: "¡Conseguiste lugar!", body: null },
    ];

    for (const { seeded, title, body } of cases) {
      const encuentroId = seeded.encuentroIds[0];
      const holder = await newMember();
      const waiting = await newMember();
      await attend(holder.token, encuentroId);
      await attend(waiting.token, encuentroId, { waitlist: true });

      expect((await leave(holder.token, encuentroId)).statusCode).toBe(200);

      const [notice] = await promotedNotice(waiting.id);
      expect(notice.title).toBe(title);
      if (body === null) {
        expect(notice.body).toContain("Se liberó un lugar");
      } else {
        expect(notice.body).toBe(body);
      }
    }
  });

  it("(9) salir de la espera renumera a los que quedan", async () => {
    const { encuentroIds } = await seedEncuentro(app, { capacity: 1 });
    const encuentroId = encuentroIds[0];
    const holder = await newMember();
    const w1 = await newMember();
    const w2 = await newMember();
    const w3 = await newMember();

    await attend(holder.token, encuentroId);
    await attend(w1.token, encuentroId, { waitlist: true });
    await attend(w2.token, encuentroId, { waitlist: true });
    await attend(w3.token, encuentroId, { waitlist: true });

    const out = await leave(w2.token, encuentroId);
    expect(out.statusCode).toBe(200);
    expect(out.json()).toMatchObject({
      auraRemoved: 0,
      goingCount: 1,
      waitlistCount: 2,
    });

    const [row1] = await inscripciones(encuentroId, w1.id);
    const [row3] = await inscripciones(encuentroId, w3.id);
    expect(row1.waitlistPosition).toBe(1);
    expect(row3.waitlistPosition).toBe(2);
    // El que salió de la espera no cobró ni perdió Aura.
    expect(await ledger(w2.id)).toHaveLength(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Quién puede y cuándo (D-10, D-09, reglas de la fecha)
// ═══════════════════════════════════════════════════════════════════════════

describe("inscripción — quién puede anotarse", () => {
  it("(10) D-10 / DP-15: 'solo activos' rechaza a un alumno no activo y 'todos' lo deja pasar", async () => {
    const onlyActive = await seedEncuentro(app, { whoCanJoin: "activos" });
    const everyone = await seedEncuentro(app, { whoCanJoin: "todos" });
    const member = await seedMemberWithPlan(app, { branchId: branchA });
    await setUserStatus(app, member.id, "inactivo");

    const denied = await attend(member.token, onlyActive.encuentroIds[0]);
    expect(denied.statusCode).toBe(403);
    expect(denied.json().code).toBe("ENCUENTRO_NO_HABILITADO");
    expect(denied.json().message).toBe(
      "Este encuentro es solo con plan activo.",
    );
    expect(await inscripciones(onlyActive.encuentroIds[0])).toHaveLength(0);

    const allowed = await attend(member.token, everyone.encuentroIds[0]);
    expect(allowed.statusCode).toBe(200);
    expect(allowed.json().state).toBe("asiste");
  });

  it("(11) darse de baja o anotarse después del inicio responde 409 ENCUENTRO_EMPEZADO y no mueve el Aura", async () => {
    const yesterday = addDays(localToday(tz), -1);
    const { encuentroIds } = await seedEncuentro(app, {
      dates: [yesterday],
      startTime: "09:00",
    });
    const going = await newMember();
    const late = await newMember();
    await seedInscripcion(app, {
      encuentroId: encuentroIds[0],
      userId: going.id,
      status: "asiste",
    });

    const out = await leave(going.token, encuentroIds[0]);
    expect(out.statusCode).toBe(409);
    expect(out.json().code).toBe("ENCUENTRO_EMPEZADO");
    const [row] = await inscripciones(encuentroIds[0], going.id);
    expect(row.status).toBe("asiste");
    expect(await balance(going.id)).toBe(0);

    const tooLate = await attend(late.token, encuentroIds[0]);
    expect(tooLate.statusCode).toBe(409);
    expect(tooLate.json().code).toBe("ENCUENTRO_EMPEZADO");
    expect(await balance(late.id)).toBe(0);
  });

  it("(12) de otro país (221 D-22), de otro gimnasio, cancelado y reservable rechazan con su código", async () => {
    const member = await newMember();

    const elsewhere = await seedEncuentro(app, {
      country: "ES",
      branchId: branchEs,
      timezone: "Europe/Madrid",
    });
    const notCalled = await attend(member.token, elsewhere.encuentroIds[0]);
    expect(notCalled.statusCode).toBe(404);
    expect(notCalled.json().code).toBe("ENCUENTRO_NO_ENCONTRADO");

    const gym2 = await seedSecondTenant(app);
    const [group] = await app.db
      .insert(schema.encuentroGrupos)
      .values(tenantValues({ tenantId: TENANT_DOS }, {}))
      .$returningId();
    const [foreign] = await app.db
      .insert(schema.encuentros)
      .values(
        tenantValues(
          { tenantId: TENANT_DOS },
          {
            groupId: group.id,
            title: "Encuentro del otro gimnasio",
            description: "No se ve desde El Templo.",
            encuentroDate: addDays(localToday(tz), 10),
            startTime: "21:00",
            branchId: gym2.branchId,
            scopeBranchIds: [gym2.branchId],
            timezone: tz,
          },
        ),
      )
      .$returningId();
    const crossTenant = await attend(member.token, foreign.id);
    expect(crossTenant.statusCode).toBe(404);
    expect(crossTenant.json().code).toBe("ENCUENTRO_NO_ENCONTRADO");

    const cancelled = await seedEncuentro(app);
    await app.db
      .update(schema.encuentros)
      .set({ status: "cancelado", cancelledAt: new Date() })
      .where(
        and(
          tenantWhere(schema.encuentros, ENC_CTX),
          eq(schema.encuentros.id, cancelled.encuentroIds[0]),
        ),
      );
    const cancelledRes = await attend(member.token, cancelled.encuentroIds[0]);
    expect(cancelledRes.statusCode).toBe(409);
    expect(cancelledRes.json().code).toBe("ENCUENTRO_CANCELADO");

    const schedule = await seedSchedule(app, {
      branchId: branchA,
      dayOfWeek: 2,
    });
    const reservable = await seedEncuentro(app, {
      mode: "reservable",
      scheduleId: schedule.scheduleId,
      auraAmount: 0,
    });
    const reservableRes = await attend(
      member.token,
      reservable.encuentroIds[0],
    );
    expect(reservableRes.statusCode).toBe(409);
    expect(reservableRes.json().code).toBe("ENCUENTRO_RESERVABLE");
  });

  it("(13) D-09: anotarse no crea reservas", async () => {
    const { encuentroIds } = await seedEncuentro(app);
    const member = await newMember();
    const before = await bookingCount(member.id);

    expect((await attend(member.token, encuentroIds[0])).statusCode).toBe(200);
    expect(await bookingCount(member.id)).toBe(before);
    expect((await leave(member.token, encuentroIds[0])).statusCode).toBe(200);
    expect(await bookingCount(member.id)).toBe(before);
  });

  it("(14) el staff no se anota: responde 404 ENCUENTRO_NO_ENCONTRADO", async () => {
    const { encuentroIds } = await seedEncuentro(app);
    seq += 1;
    const email = `enc-coach-${seq}-${Date.now().toString(36)}@test.com`;
    await createStaffUser(app, {
      email,
      password: "pass123456",
      firstName: "Enc",
      lastName: "Coach",
      role: "coach",
      branchId: branchA,
    });
    const token = await getAuthToken(app, email, "pass123456");

    const res = await attend(token, encuentroIds[0]);
    expect(res.statusCode).toBe(404);
    expect(res.json().code).toBe("ENCUENTRO_NO_ENCONTRADO");
    expect(await inscripciones(encuentroIds[0])).toHaveLength(0);
  });

  it("(15) darse de baja sin inscripción viva es idempotente y sin sesión da 401", async () => {
    const { encuentroIds } = await seedEncuentro(app);
    const member = await newMember();

    const out = await leave(member.token, encuentroIds[0]);
    expect(out.statusCode).toBe(200);
    expect(out.json()).toEqual({
      auraRemoved: 0,
      goingCount: 0,
      waitlistCount: 0,
    });

    const anonymous = await app.inject({
      method: "POST",
      url: `${BASE}/${encuentroIds[0]}/attend`,
      payload: {},
    });
    expect(anonymous.statusCode).toBe(401);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Fase 221 (D-22): lo único que separa un encuentro es el país
// ═══════════════════════════════════════════════════════════════════════════

describe("inscripción — por país (221)", () => {
  function memberB(): Promise<Member> {
    return seedActiveMember(app, { branchId: branchB });
  }

  function memberEs(): Promise<Member> {
    return seedActiveMember(app, { branchId: branchEs });
  }

  it("(16a) D-22: un alumno de la sede B se anota a un encuentro cuyo lugar es la sede A y suma el Aura", async () => {
    const { encuentroIds } = await seedEncuentro(app, {
      branchId: branchA,
      auraAmount: 1,
    });
    const member = await memberB();

    const res = await attend(member.token, encuentroIds[0]);

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ state: "asiste", auraAwarded: 1 });
    const rows = await inscripciones(encuentroIds[0], member.id);
    expect(rows.map((r) => r.status)).toEqual(["asiste"]);
    expect((await ledger(member.id)).map((e) => e.amount)).toEqual([1]);
    expect(await balance(member.id)).toBe(1);
  });

  it("(16b) D-22: un alumno de España no se anota a un encuentro de Argentina: 404, sin inscripción ni Aura", async () => {
    const { encuentroIds } = await seedEncuentro(app, { auraAmount: 1 });
    const member = await memberEs();

    const res = await attend(member.token, encuentroIds[0]);

    expect(res.statusCode).toBe(404);
    expect(res.json().code).toBe("ENCUENTRO_NO_ENCONTRADO");
    expect(await inscripciones(encuentroIds[0])).toHaveLength(0);
    expect(await ledger(member.id)).toHaveLength(0);
    expect(await balance(member.id)).toBe(0);
  });

  it("(16c) D-22: y a la inversa, un alumno de Argentina no se anota a un encuentro de España", async () => {
    const { encuentroIds } = await seedEncuentro(app, {
      country: "ES",
      branchId: branchEs,
      timezone: "Europe/Madrid",
      auraAmount: 1,
    });
    const member = await newMember();

    const res = await attend(member.token, encuentroIds[0]);

    expect(res.statusCode).toBe(404);
    expect(res.json().code).toBe("ENCUENTRO_NO_ENCONTRADO");
    expect(await inscripciones(encuentroIds[0])).toHaveLength(0);
    expect(await balance(member.id)).toBe(0);

    // En su propio país, el alumno de España sí se anota.
    const own = await memberEs();
    const ok = await attend(own.token, encuentroIds[0]);
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toMatchObject({ state: "asiste" });
  });

  it("(16d) D-22: sin inscripción viva, pedir la baja de un encuentro de otro país da 404", async () => {
    const { encuentroIds } = await seedEncuentro(app);
    const member = await memberEs();

    const res = await leave(member.token, encuentroIds[0]);

    expect(res.statusCode).toBe(404);
    expect(res.json().code).toBe("ENCUENTRO_NO_ENCONTRADO");
  });

  it("(16e) quien tiene una inscripción viva en un encuentro de otro país se puede dar de baja", async () => {
    const { encuentroIds } = await seedEncuentro(app);
    const member = await memberEs();
    await seedInscripcion(app, {
      encuentroId: encuentroIds[0],
      userId: member.id,
      status: "asiste",
    });

    const res = await leave(member.token, encuentroIds[0]);

    expect(res.statusCode).toBe(200);
    const rows = await inscripciones(encuentroIds[0], member.id);
    expect(rows.map((r) => r.status)).toEqual(["baja"]);
  });

  it("(16f) D-22: sin inscripción viva, la baja en otra sede del mismo país es idempotente (200)", async () => {
    const { encuentroIds } = await seedEncuentro(app, { branchId: branchA });
    const member = await memberB();

    const res = await leave(member.token, encuentroIds[0]);

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      auraRemoved: 0,
      goingCount: 0,
      waitlistCount: 0,
    });
  });
});
