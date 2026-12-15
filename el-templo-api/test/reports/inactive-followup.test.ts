/**
 * Ausentes del tab Inactivos de Reportes (mig 0390, `reports/absences.ts`):
 *
 *   - GET  /api/admin/reports/inactive                     quién entra y quién no
 *   - GET  /api/admin/reports/inactive/pending-count       pelotita (sin contactar)
 *   - PATCH /api/admin/reports/inactive/:userId/followup   contador por episodio
 *
 * Ventana por defecto: falta hace 14 a 30 días (el doble, 28 a 60, con planes de
 * 1 clase por semana). Márgenes de días amplios a propósito (20 vs 14 y 30,
 * 8 vs 14, 40 vs 30): `CURDATE()` de MySQL y el día de la sede pueden diferir
 * de noche.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import * as schema from "../../src/db/schema";
import { createTestApp, cleanAllTestData } from "../helpers";
import { tenantValues, tenantWhere } from "../../src/modules/shared/tenant";
import {
  fixtureCtx,
  createMembershipPlan,
  createTrialPlan,
  createMemberInPhysicalBranch,
  createActiveSub,
  ensurePhysicalBranch,
  type InvitationsFixtureCtx,
} from "../invitations/_helpers";
import {
  createExtraBranch,
  createStaffToken,
  ownerToken,
  sendJson,
} from "../invitations/_followup-helpers";

const BASE = "/api/admin/reports/inactive";

interface InactiveRow {
  userId: number;
  memberName: string;
  planName: string;
  lastCheckIn: string | null;
  daysSinceCheckIn: number;
  phone: string | null;
  absentSince: string;
  onePerWeek: boolean;
  messageCount: number;
  lastMessageAt: string | null;
}

let app: FastifyInstance;
let ctx: InvitationsFixtureCtx;
let owner: string;
let branchId: number;

beforeAll(async () => {
  app = await createTestApp();
  ctx = fixtureCtx(app);
});

afterAll(async () => {
  await cleanAllTestData(app);
  await app.close();
});

beforeEach(async () => {
  await cleanAllTestData(app);
  owner = await ownerToken(app);
  branchId = (await ensurePhysicalBranch(ctx, "AR")).id;
});

/** Asistencia de hace `daysAgo` días (mediodía UTC, lejos de los bordes del día). */
async function attendedDaysAgo(
  userId: number,
  daysAgo: number,
  atBranchId: number = branchId,
): Promise<string> {
  const at = new Date();
  at.setUTCDate(at.getUTCDate() - daysAgo);
  at.setUTCHours(12, 0, 0, 0);
  const day = at.toISOString().slice(0, 10);
  await app.db.insert(schema.attendance).values(
    tenantValues(ctx.tenant, {
      memberId: userId,
      branchId: atBranchId,
      sessionDate: day,
      checkedInAt: at,
      source: "qr" as const,
    }),
  );
  return day;
}

/** Socio con membresía presencial (3 por semana por defecto) que arrancó hace 60 días. */
async function presencialMember(
  opts: {
    classesPerWeek?: number;
    atBranchId?: number;
  } = {},
): Promise<number> {
  const plan = await createMembershipPlan(ctx, {
    category: "presencial",
    classesPerWeek: opts.classesPerWeek ?? 3,
  });
  const member = await createMemberInPhysicalBranch(ctx, { status: "activo" });
  await createActiveSub(ctx, {
    userId: member.id,
    planId: plan.id,
    branchId: opts.atBranchId ?? branchId,
    startOffsetDays: -60,
    endOffsetDays: 30,
  });
  return member.id;
}

async function getList(
  token: string,
  query = "",
): Promise<{ statusCode: number; rows: InactiveRow[] }> {
  const res = await sendJson(app, "GET", `${BASE}${query}`, token);
  return { statusCode: res.statusCode, rows: res.body as InactiveRow[] };
}

async function pendingCount(token: string): Promise<number> {
  const res = await sendJson(app, "GET", `${BASE}/pending-count`, token);
  expect(res.statusCode).toBe(200);
  return (res.body as { uncontacted: number }).uncontacted;
}

function patchFollowup(
  token: string,
  userId: number,
  payload: Record<string, unknown>,
) {
  return sendJson(app, "PATCH", `${BASE}/${userId}/followup`, token, payload);
}

describe("GET /inactive — quién es ausente", () => {
  it("lista al presencial activo que falta hace 20 días con la ventana por defecto (14 a 30)", async () => {
    const absent = await presencialMember();
    const lastDay = await attendedDaysAgo(absent, 20);
    const recent = await presencialMember();
    await attendedDaysAgo(recent, 2);

    const { statusCode, rows } = await getList(owner);
    expect(statusCode).toBe(200);
    expect(rows.map((r) => r.userId)).toEqual([absent]);
    const [row] = rows;
    expect(row.absentSince).toBe(lastDay);
    expect(row.daysSinceCheckIn).toBeGreaterThanOrEqual(19);
    expect(row.daysSinceCheckIn).toBeLessThanOrEqual(21);
    expect(row.lastCheckIn).not.toBeNull();
    expect(row.onePerWeek).toBe(false);
    expect(row.messageCount).toBe(0);
    expect(row.lastMessageAt).toBeNull();
  });

  it("deja afuera pausadas, vencidas, online, paquete, especial y de prueba", async () => {
    const make = async (
      category: "presencial" | "paquete" | "online_regular" | "especial",
      sub: { status?: "active" | "paused"; endOffsetDays?: number } = {},
    ): Promise<number> => {
      const plan = await createMembershipPlan(ctx, { category });
      const m = await createMemberInPhysicalBranch(ctx, { status: "activo" });
      await createActiveSub(ctx, {
        userId: m.id,
        planId: plan.id,
        branchId,
        startOffsetDays: -60,
        endOffsetDays: sub.endOffsetDays ?? 30,
        status: sub.status ?? "active",
      });
      await attendedDaysAgo(m.id, 20);
      return m.id;
    };
    const paused = await make("presencial", { status: "paused" });
    const expired = await make("presencial", { endOffsetDays: -3 });
    const online = await make("online_regular");
    const pack = await make("paquete");
    const especial = await make("especial");

    const trialPlan = await createTrialPlan(ctx, { category: "presencial" });
    const trial = await createMemberInPhysicalBranch(ctx, { status: "activo" });
    await createActiveSub(ctx, {
      userId: trial.id,
      planId: trialPlan.id,
      branchId,
      startOffsetDays: -20,
      endOffsetDays: 30,
    });

    const included = await presencialMember();
    await attendedDaysAgo(included, 20);

    const { rows } = await getList(owner);
    const ids = rows.map((r) => r.userId);
    expect(ids).toEqual([included]);
    for (const excluded of [
      paused,
      expired,
      online,
      pack,
      especial,
      trial.id,
    ]) {
      expect(ids).not.toContain(excluded);
    }
  });

  it("quien nunca vino cuenta desde el inicio de su membresía", async () => {
    const plan = await createMembershipPlan(ctx, { category: "presencial" });
    const neverCame = await createMemberInPhysicalBranch(ctx, {
      status: "activo",
    });
    const sub = await createActiveSub(ctx, {
      userId: neverCame.id,
      planId: plan.id,
      branchId,
      startOffsetDays: -20,
      endOffsetDays: 20,
    });
    const justStarted = await createMemberInPhysicalBranch(ctx, {
      status: "activo",
    });
    await createActiveSub(ctx, {
      userId: justStarted.id,
      planId: plan.id,
      branchId,
      startOffsetDays: -2,
      endOffsetDays: 28,
    });

    const { rows } = await getList(owner);
    expect(rows.map((r) => r.userId)).toEqual([neverCame.id]);
    expect(rows[0].lastCheckIn).toBeNull();
    expect(rows[0].absentSince).toBe(sub.startDate);
  });

  it("a quien tiene solo planes de 1 clase por semana le da el doble de días", async () => {
    // 20 días: adentro de la ventana común (14 a 30), pero el de 1 por semana
    // necesita 28. 40 días: afuera de la común, adentro de la suya (28 a 60).
    const weekly20 = await presencialMember({ classesPerWeek: 1 });
    await attendedDaysAgo(weekly20, 20);
    const weekly40 = await presencialMember({ classesPerWeek: 1 });
    await attendedDaysAgo(weekly40, 40);

    const { rows } = await getList(owner);
    expect(rows.map((r) => r.userId)).toEqual([weekly40]);
    expect(rows[0].onePerWeek).toBe(true);
    expect(await pendingCount(owner)).toBe(1);

    // Con un mínimo pedido de 4 días, el de 1 por semana necesita 8.
    const { rows: rows4 } = await getList(owner, "?daysThreshold=4");
    expect(rows4.map((r) => r.userId).sort()).toEqual(
      [weekly20, weekly40].sort(),
    );

    // Con un tope pedido de 15 días, el suyo es 30: el de 40 queda afuera.
    const { rows: rows15 } = await getList(
      owner,
      "?daysThreshold=4&maxDays=15",
    );
    expect(rows15.map((r) => r.userId)).toEqual([weekly20]);
  });

  it("un socio con dos membresías presenciales vigentes aparece una sola vez", async () => {
    const member = await presencialMember();
    const otherPlan = await createMembershipPlan(ctx, {
      category: "presencial",
    });
    await createActiveSub(ctx, {
      userId: member,
      planId: otherPlan.id,
      branchId,
      startOffsetDays: -30,
      endOffsetDays: 30,
    });
    await attendedDaysAgo(member, 20);

    const { rows } = await getList(owner);
    expect(rows.filter((r) => r.userId === member)).toHaveLength(1);
  });

  it("cualquier visita cuenta, también en otra sede del gimnasio", async () => {
    const otherBranch = await createExtraBranch(ctx, {
      country: "AR",
      timezone: "America/Argentina/Buenos_Aires",
    });
    const member = await presencialMember();
    await attendedDaysAgo(member, 20);
    await attendedDaysAgo(member, 1, otherBranch);

    const { rows } = await getList(owner);
    expect(rows.map((r) => r.userId)).not.toContain(member);
  });
});

describe("ventana de días — mínimo y tope", () => {
  it("por defecto deja afuera a quien falta hace poco (8 días) y a quien pasó el tope (40 días), en la lista y en la pelotita", async () => {
    const tooRecent = await presencialMember();
    await attendedDaysAgo(tooRecent, 8);
    const inWindow = await presencialMember();
    await attendedDaysAgo(inWindow, 20);
    const tooOld = await presencialMember();
    await attendedDaysAgo(tooOld, 40);

    const { rows } = await getList(owner);
    expect(rows.map((r) => r.userId)).toEqual([inWindow]);
    expect(await pendingCount(owner)).toBe(1);
  });

  it("la pantalla puede bajar el mínimo y subir el tope; la pelotita no cambia", async () => {
    const tooRecent = await presencialMember();
    await attendedDaysAgo(tooRecent, 8);
    const inWindow = await presencialMember();
    await attendedDaysAgo(inWindow, 20);
    const tooOld = await presencialMember();
    await attendedDaysAgo(tooOld, 40);

    const lower = await getList(owner, "?daysThreshold=4");
    expect(lower.rows.map((r) => r.userId).sort()).toEqual(
      [tooRecent, inWindow].sort(),
    );

    const higher = await getList(owner, "?maxDays=50");
    // De quien más falta a quien menos.
    expect(higher.rows.map((r) => r.userId)).toEqual([tooOld, inWindow]);

    const both = await getList(owner, "?daysThreshold=4&maxDays=50");
    expect(both.rows).toHaveLength(3);

    expect(await pendingCount(owner)).toBe(1);
  });

  it("a quien pasó el tope se le puede anotar un mensaje igual (el contador no mira la ventana)", async () => {
    const tooOld = await presencialMember();
    const since = await attendedDaysAgo(tooOld, 40);

    const res = await patchFollowup(owner, tooOld, {
      absentSince: since,
      messageCount: 1,
    });
    expect(res.statusCode).toBe(200);
    const { rows } = await getList(owner, "?maxDays=50");
    expect(rows.find((r) => r.userId === tooOld)?.messageCount).toBe(1);
  });

  it("400 si el tope es menor que el mínimo, también contra los valores por defecto", async () => {
    expect(
      (await getList(owner, "?daysThreshold=20&maxDays=10")).statusCode,
    ).toBe(400);
    // Mínimo 45 sin tope: el tope por defecto (30) queda por debajo.
    expect((await getList(owner, "?daysThreshold=45")).statusCode).toBe(400);
    // Tope 10 sin mínimo: el mínimo por defecto (14) queda por encima.
    expect((await getList(owner, "?maxDays=10")).statusCode).toBe(400);
    expect((await getList(owner, "?maxDays=0")).statusCode).toBe(400);
    expect(
      (
        await sendJson(
          app,
          "GET",
          `${BASE}/export?daysThreshold=20&maxDays=10`,
          owner,
        )
      ).statusCode,
    ).toBe(400);
  });

  it("mínimo y tope iguales traen solo a quien falta exactamente esos días", async () => {
    const member = await presencialMember();
    await attendedDaysAgo(member, 20);
    const other = await presencialMember();
    await attendedDaysAgo(other, 26);

    const { rows } = await getList(owner, "?daysThreshold=14&maxDays=30");
    const days = rows.find((r) => r.userId === member)?.daysSinceCheckIn;
    expect(days).toBeDefined();

    const exact = await getList(
      owner,
      `?daysThreshold=${days}&maxDays=${days}`,
    );
    expect(exact.statusCode).toBe(200);
    expect(exact.rows.map((r) => r.userId)).toEqual([member]);
  });
});

describe("seguimiento por episodio — PATCH /inactive/:userId/followup", () => {
  it("guarda el contador, baja la pelotita y deja registro en audit_log", async () => {
    const a = await presencialMember();
    const since = await attendedDaysAgo(a, 18);
    const b = await presencialMember();
    await attendedDaysAgo(b, 20);
    expect(await pendingCount(owner)).toBe(2);

    const res = await patchFollowup(owner, a, {
      absentSince: since,
      messageCount: 1,
    });
    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({
      userId: a,
      absentSince: since,
      messageCount: 1,
    });
    expect(
      (res.body as { lastMessageAt: string | null }).lastMessageAt,
    ).not.toBeNull();

    expect(await pendingCount(owner)).toBe(1);
    const { rows } = await getList(owner);
    expect(rows.find((r) => r.userId === a)?.messageCount).toBe(1);

    // Volver a 0 lo devuelve a "sin contactar".
    const back = await patchFollowup(owner, a, {
      absentSince: since,
      messageCount: 0,
    });
    expect(back.statusCode).toBe(200);
    expect(await pendingCount(owner)).toBe(2);

    const [row] = await app.db
      .select({ id: schema.absenceFollowups.id })
      .from(schema.absenceFollowups)
      .where(
        and(
          tenantWhere(schema.absenceFollowups, ctx.tenant),
          eq(schema.absenceFollowups.userId, a),
        ),
      );
    const audits = await app.db
      .select({ action: schema.auditLog.action })
      .from(schema.auditLog)
      .where(
        and(
          tenantWhere(schema.auditLog, ctx.tenant),
          eq(schema.auditLog.targetKind, "absence_followup"),
          eq(schema.auditLog.targetId, row.id),
        ),
      );
    expect(audits).toHaveLength(2);
    expect(audits.every((x) => x.action === "absence_followup_updated")).toBe(
      true,
    );
  });

  it("si vuelve y vuelve a faltar, el contador arranca de cero", async () => {
    const member = await presencialMember();
    const firstSince = await attendedDaysAgo(member, 25);
    const res = await patchFollowup(owner, member, {
      absentSince: firstSince,
      messageCount: 3,
    });
    expect(res.statusCode).toBe(200);

    // Vino hace 18 días: episodio nuevo, todavía ausente.
    const secondSince = await attendedDaysAgo(member, 18);
    const { rows } = await getList(owner);
    const row = rows.find((r) => r.userId === member);
    expect(row?.absentSince).toBe(secondSince);
    expect(row?.messageCount).toBe(0);
    expect(await pendingCount(owner)).toBe(1);
  });

  it("409 si el socio volvió a venir desde que se cargó la lista", async () => {
    const member = await presencialMember();
    const since = await attendedDaysAgo(member, 10);
    await attendedDaysAgo(member, 0);

    const res = await patchFollowup(owner, member, {
      absentSince: since,
      messageCount: 1,
    });
    expect(res.statusCode).toBe(409);
    const rows = await app.db
      .select({ id: schema.absenceFollowups.id })
      .from(schema.absenceFollowups)
      .where(
        and(
          tenantWhere(schema.absenceFollowups, ctx.tenant),
          eq(schema.absenceFollowups.userId, member),
        ),
      );
    expect(rows).toHaveLength(0);
  });

  it("404 para un socio sin membresía presencial vigente", async () => {
    const plan = await createMembershipPlan(ctx, {
      category: "online_regular",
    });
    const online = await createMemberInPhysicalBranch(ctx, {
      status: "activo",
    });
    await createActiveSub(ctx, {
      userId: online.id,
      planId: plan.id,
      branchId,
      startOffsetDays: -30,
      endOffsetDays: 30,
    });
    const since = await attendedDaysAgo(online.id, 10);

    const res = await patchFollowup(owner, online.id, {
      absentSince: since,
      messageCount: 1,
    });
    expect(res.statusCode).toBe(404);
  });

  it("400 con un contador fuera de 0-4 o sin el episodio", async () => {
    const member = await presencialMember();
    const since = await attendedDaysAgo(member, 10);
    expect(
      (
        await patchFollowup(owner, member, {
          absentSince: since,
          messageCount: 5,
        })
      ).statusCode,
    ).toBe(400);
    expect(
      (await patchFollowup(owner, member, { messageCount: 1 })).statusCode,
    ).toBe(400);
  });
});

describe("alcance y roles", () => {
  it("admin_sede de otra sede no ve, no cuenta y no escribe (404, nunca 403)", async () => {
    const otherBranch = await createExtraBranch(ctx, {
      country: "AR",
      timezone: "America/Argentina/Buenos_Aires",
    });
    const mine = await presencialMember({ atBranchId: otherBranch });
    await attendedDaysAgo(mine, 20, otherBranch);
    const foreign = await presencialMember();
    const foreignSince = await attendedDaysAgo(foreign, 20);

    const sedeToken = await createStaffToken(ctx, "admin_sede", {
      branchId: otherBranch,
    });

    const { statusCode, rows } = await getList(sedeToken);
    expect(statusCode).toBe(200);
    expect(rows.map((r) => r.userId)).toEqual([mine]);
    expect(await pendingCount(sedeToken)).toBe(1);

    const res = await patchFollowup(sedeToken, foreign, {
      absentSince: foreignSince,
      messageCount: 1,
    });
    expect(res.statusCode).toBe(404);
  });

  it("gestión de España no ve a los ausentes de Argentina", async () => {
    const member = await presencialMember();
    const since = await attendedDaysAgo(member, 20);
    const esBranch = await ensurePhysicalBranch(ctx, "ES");
    const gestionEs = await createStaffToken(ctx, "gestion", {
      branchId: esBranch.id,
      country: "ES",
    });

    expect((await getList(gestionEs)).rows).toEqual([]);
    expect(await pendingCount(gestionEs)).toBe(0);
    expect(
      (
        await patchFollowup(gestionEs, member, {
          absentSince: since,
          messageCount: 1,
        })
      ).statusCode,
    ).toBe(404);
  });

  it("recepción y coach reciben 403 en las tres rutas", async () => {
    const member = await presencialMember();
    const since = await attendedDaysAgo(member, 10);
    for (const role of ["recepcion", "coach"] as const) {
      const token = await createStaffToken(ctx, role, { branchId });
      expect((await sendJson(app, "GET", BASE, token)).statusCode).toBe(403);
      expect(
        (await sendJson(app, "GET", `${BASE}/pending-count`, token)).statusCode,
      ).toBe(403);
      expect(
        (
          await patchFollowup(token, member, {
            absentSince: since,
            messageCount: 1,
          })
        ).statusCode,
      ).toBe(403);
    }
  });
});
