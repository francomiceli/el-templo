/**
 * Fase 224 Plan 07 (D-11, SC-3, SC-4, T-224-27..31) — llegada por un alumno sin
 * cupo o sin membresía:
 *   POST /api/members/referrals/invitations/fallback
 *
 * HTTP contra MySQL real por worker. Los socios que loguean se crean con
 * `createTestMember` (registro real); el invitador sale de
 * `createInviterWithCode`. Ningún id de `users` fijo.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { and, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import {
  createTestApp,
  cleanAllTestData,
  createStaffUser,
  createTestMember,
  getAuthToken,
} from "../helpers";
import * as schema from "../../src/db/schema";
import { tenantWhere } from "../../src/modules/shared/tenant";
import { InvitationRules } from "../../src/modules/referrals/invitation-rules";
import { setInvitationSettings } from "../../src/modules/referrals/invitation-settings";
import {
  createInvitationRow,
  createInviterWithCode,
  createMemberInPhysicalBranch,
  createTrialPlan,
  ensurePhysicalBranch,
  ensureVirtualBranch,
  fixtureCtx,
  resetInvitationSettings,
  type InvitationsFixtureCtx,
} from "./_helpers";

const FALLBACK = "/api/members/referrals/invitations/fallback";

interface FallbackBody {
  recorded: boolean;
  reason: string | null;
}

describe("POST /api/members/referrals/invitations/fallback", () => {
  let app: FastifyInstance;
  let ctx: InvitationsFixtureCtx;
  let arBranch: { id: number; timezone: string };
  let virtualBranch: { id: number; timezone: string };

  beforeAll(async () => {
    app = await createTestApp();
    ctx = fixtureCtx(app);
  });

  afterAll(async () => {
    await cleanAllTestData(app);
    await resetInvitationSettings(ctx);
    await app.close();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    await resetInvitationSettings(ctx);
    arBranch = await ensurePhysicalBranch(ctx, "AR");
    virtualBranch = await ensureVirtualBranch(ctx);
    await createTrialPlan(ctx, { country: "AR", classesPerWeek: 4 });
  });

  // ─── helpers ───────────────────────────────────────────────────────────

  /** Socio real (loguea) en la sede virtual, la persona que llega. */
  async function createInvitee(): Promise<{ id: number; token: string }> {
    const member = await createTestMember(app, { branchId: virtualBranch.id });
    return { id: member.id, token: member.token };
  }

  function post(payload: unknown, token?: string) {
    return app.inject({
      method: "POST",
      url: FALLBACK,
      payload: payload as Record<string, unknown>,
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
  }

  async function fallbackRows(inviteeId: number) {
    return app.db
      .select()
      .from(schema.invitationFallbacks)
      .where(
        and(
          tenantWhere(schema.invitationFallbacks, ctx.tenant),
          eq(schema.invitationFallbacks.inviteeUserId, inviteeId),
        ),
      );
  }

  async function allFallbackRows() {
    return app.db
      .select()
      .from(schema.invitationFallbacks)
      .where(tenantWhere(schema.invitationFallbacks, ctx.tenant));
  }

  /** Invitador con membresía y código, con el cupo del mes ya gastado. */
  async function createExhaustedInviter() {
    await setInvitationSettings(app.db, ctx.tenant, { monthlyQuota: 1 });
    const inviter = await createInviterWithCode(ctx);
    const otro = await createInvitee();
    await createInvitationRow(ctx, {
      inviterId: inviter.id,
      invitedUserId: otro.id,
      branchId: arBranch.id,
    });
    return inviter;
  }

  async function createStaffToken(role: string): Promise<string> {
    const email = `${role}-fb224-${Date.now().toString(36)}@test.local`;
    await createStaffUser(app, {
      email,
      password: "pass123456",
      firstName: role,
      lastName: "Fb224",
      role,
      branchId: arBranch.id,
    });
    return getAuthToken(app, email, "pass123456");
  }

  // ─── casos ─────────────────────────────────────────────────────────────

  it("invitador con el cupo agotado: 200, recorded y una fila a nombre del token", async () => {
    const inviter = await createExhaustedInviter();
    const invitee = await createInvitee();

    const res = await post({ code: inviter.code }, invitee.token);

    expect(res.statusCode, res.body).toBe(200);
    expect(JSON.parse(res.body) as FallbackBody).toEqual({
      recorded: true,
      reason: "inviter_quota_exhausted",
    });
    const rows = await fallbackRows(invitee.id);
    expect(rows).toHaveLength(1);
    expect(rows[0].inviterId).toBe(inviter.id);
    expect(rows[0].inviteeUserId).toBe(invitee.id);
    expect(rows[0].tenantId).toBe(1);
    expect(rows[0].reason).toBe("inviter_quota_exhausted");
  });

  it("invitador sin membresía: reason inviter_not_member", async () => {
    const inviter = await createMemberInPhysicalBranch(ctx, {
      country: "AR",
      status: "activo",
    });
    const code = `SINMEM-${inviter.id.toString(36).toUpperCase()}`.slice(0, 16);
    await app.db
      .update(schema.users)
      .set({ referralCode: code })
      .where(
        and(
          tenantWhere(schema.users, ctx.tenant),
          eq(schema.users.id, inviter.id),
        ),
      );
    const invitee = await createInvitee();

    const res = await post({ code }, invitee.token);

    expect(res.statusCode, res.body).toBe(200);
    expect(JSON.parse(res.body) as FallbackBody).toEqual({
      recorded: true,
      reason: "inviter_not_member",
    });
    const rows = await fallbackRows(invitee.id);
    expect(rows).toHaveLength(1);
    expect(rows[0].reason).toBe("inviter_not_member");
  });

  it("llamarla dos veces deja una sola fila con el motivo y la fecha de la primera", async () => {
    const inviter = await createExhaustedInviter();
    const invitee = await createInvitee();

    const primera = await post({ code: inviter.code }, invitee.token);
    expect(primera.statusCode, primera.body).toBe(200);
    const [antes] = await fallbackRows(invitee.id);

    const segunda = await post({ code: inviter.code }, invitee.token);
    expect(segunda.statusCode, segunda.body).toBe(200);
    expect(JSON.parse(segunda.body) as FallbackBody).toEqual({
      recorded: true,
      reason: "inviter_quota_exhausted",
    });

    const rows = await fallbackRows(invitee.id);
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(antes.id);
    expect(rows[0].reason).toBe(antes.reason);
    expect(rows[0].createdAt.getTime()).toBe(antes.createdAt.getTime());
  });

  it("invitador que sí puede invitar: recorded false y ninguna fila", async () => {
    const inviter = await createInviterWithCode(ctx);
    const invitee = await createInvitee();

    const res = await post({ code: inviter.code }, invitee.token);

    expect(res.statusCode, res.body).toBe(200);
    expect(JSON.parse(res.body) as FallbackBody).toEqual({
      recorded: false,
      reason: null,
    });
    expect(await allFallbackRows()).toHaveLength(0);
  });

  it("el propio código del alumno: recorded false y ninguna fila", async () => {
    const login = await createInvitee();
    // El alumno del token pasa a ser dueño del código: sin membresía propia.
    await app.db
      .update(schema.users)
      .set({ referralCode: `PROPIO-${login.id.toString(36).toUpperCase()}` })
      .where(
        and(
          tenantWhere(schema.users, ctx.tenant),
          eq(schema.users.id, login.id),
        ),
      );
    const [row] = await app.db
      .select({ code: schema.users.referralCode })
      .from(schema.users)
      .where(
        and(
          tenantWhere(schema.users, ctx.tenant),
          eq(schema.users.id, login.id),
        ),
      );

    const res = await post({ code: row?.code }, login.token);

    expect(res.statusCode, res.body).toBe(200);
    expect(JSON.parse(res.body) as FallbackBody).toEqual({
      recorded: false,
      reason: null,
    });
    expect(await allFallbackRows()).toHaveLength(0);
  });

  it("código inexistente: 404 con reason inviter_not_found y ninguna fila", async () => {
    const invitee = await createInvitee();

    const res = await post({ code: "NOEXISTE-9ZZZ" }, invitee.token);

    expect(res.statusCode, res.body).toBe(404);
    expect((JSON.parse(res.body) as { reason: string }).reason).toBe(
      "inviter_not_found",
    );
    expect(await allFallbackRows()).toHaveLength(0);
  });

  it("token de staff (coach y recepción): 403 y ninguna fila", async () => {
    const inviter = await createExhaustedInviter();

    for (const role of ["coach", "recepcion"]) {
      const token = await createStaffToken(role);
      const res = await post({ code: inviter.code }, token);
      expect(res.statusCode, `${role}: ${res.body}`).toBe(403);
    }
    expect(await allFallbackRows()).toHaveLength(0);
  });

  it("sin token: 401", async () => {
    const inviter = await createExhaustedInviter();

    const res = await post({ code: inviter.code });

    expect(res.statusCode, res.body).toBe(401);
    expect(await allFallbackRows()).toHaveLength(0);
  });

  it("body con una clave extra (inviteeUserId): 400 y ninguna fila", async () => {
    const inviter = await createExhaustedInviter();
    const invitee = await createInvitee();
    const otra = await createInvitee();

    const res = await post(
      { code: inviter.code, inviteeUserId: otra.id },
      invitee.token,
    );

    expect(res.statusCode, res.body).toBe(400);
    expect(await allFallbackRows()).toHaveLength(0);
  });

  it("no cambia el cupo del invitador ni crea invitaciones", async () => {
    const inviter = await createExhaustedInviter();
    const invitee = await createInvitee();
    const rules = new InvitationRules(app.db, app.log);
    const cupoAntes = await rules.getInviterQuota(ctx.tenant, inviter.id);
    const invitacionesAntes = await app.db
      .select({ id: schema.invitations.id })
      .from(schema.invitations)
      .where(tenantWhere(schema.invitations, ctx.tenant));

    const res = await post({ code: inviter.code }, invitee.token);
    expect(res.statusCode, res.body).toBe(200);

    const cupoDespues = await rules.getInviterQuota(ctx.tenant, inviter.id);
    expect(cupoDespues).toEqual(cupoAntes);
    const invitacionesDespues = await app.db
      .select({ id: schema.invitations.id })
      .from(schema.invitations)
      .where(tenantWhere(schema.invitations, ctx.tenant));
    expect(invitacionesDespues).toHaveLength(invitacionesAntes.length);
  });
});
