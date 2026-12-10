/**
 * Fase 224 Plan 08 (D-13, D-10, T-224-32, T-224-33) - GET /api/admin/referrals/code-lookup,
 * la consulta de código para el staff.
 *
 * Integración contra MySQL real (corre en CI). Recepción pega un código que llegó por
 * Instagram y ve de quién es, su sede, si hoy puede invitar, el cupo usado y el link.
 * La consulta solo MUESTRA el cupo: no lo cambia.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { and, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import {
  createTestApp,
  cleanAllTestData,
  createStaffUser,
  getAuthToken,
} from "../helpers";
import * as schema from "../../src/db/schema";
import { tenantWhere } from "../../src/modules/shared/tenant";
import {
  getInvitationSettings,
  setInvitationSettings,
} from "../../src/modules/referrals/invitation-settings";
import {
  createInvitationRow,
  createInviterWithCode,
  createMemberInVirtualBranch,
  createTrialPlan,
  fixtureCtx,
  resetInvitationSettings,
  type InvitationsFixtureCtx,
} from "../invitations/_helpers";

const URL_BASE = "/api/admin/referrals/code-lookup";
const PUBLIC_NAME = "Calle Consulta 224";
const STAFF_PASSWORD = "staffpass123";

interface LookupFound {
  found: true;
  code: string;
  inviter: {
    id: number;
    firstName: string;
    lastName: string;
    branchLabel: string;
  };
  canInvite: boolean;
  reason: "inviter_quota_exhausted" | "inviter_not_member" | null;
  quota: { used: number; limit: number };
  inviteUrl: string;
}

describe("GET /api/admin/referrals/code-lookup", () => {
  let app: FastifyInstance;
  let ctx: InvitationsFixtureCtx;
  let ownerToken: string;
  let staffSeq = 0;
  let originalPublicName: string | null = null;
  let touchedBranchId: number | null = null;

  function lookup(code: string, token: string | null) {
    return app.inject({
      method: "GET",
      url: `${URL_BASE}?code=${encodeURIComponent(code)}`,
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
  }

  async function staffToken(
    role: "recepcion" | "coach" | "gestion" | "admin_sede" | "admin",
    branchId: number,
  ): Promise<string> {
    staffSeq += 1;
    const email = `codelookup-${role}-${staffSeq}-${Date.now().toString(36)}@test.com`;
    await createStaffUser(app, {
      email,
      password: STAFF_PASSWORD,
      firstName: "Staff",
      lastName: role,
      role,
      branchId,
    });
    return getAuthToken(app, email, STAFF_PASSWORD);
  }

  /** Le pone un `public_name` a la sede (se restaura al final). `null` lo deja sin nombre público. */
  async function setBranchPublicName(
    branchId: number,
    publicName: string | null,
  ): Promise<void> {
    const where = and(
      tenantWhere(schema.branches, ctx.tenant),
      eq(schema.branches.id, branchId),
    );
    if (touchedBranchId === null) {
      const [branch] = await app.db
        .select({ publicName: schema.branches.publicName })
        .from(schema.branches)
        .where(where);
      touchedBranchId = branchId;
      originalPublicName = branch?.publicName ?? null;
    }
    await app.db.update(schema.branches).set({ publicName }).where(where);
  }

  /** Gasta el cupo del mes del invitador (cupo de 1 y una invitación activa). */
  async function agotarCupo(
    inviter: { id: number; branchId: number },
    monthlyQuota = 1,
  ): Promise<void> {
    await setInvitationSettings(app.db, ctx.tenant, { monthlyQuota });
    for (let i = 0; i < monthlyQuota; i++) {
      const invited = await createMemberInVirtualBranch(ctx);
      await createInvitationRow(ctx, {
        inviterId: inviter.id,
        invitedUserId: invited.id,
        branchId: inviter.branchId,
        status: "active",
      });
    }
  }

  async function invitationCount(inviterId: number): Promise<number> {
    const rows = await app.db
      .select({ id: schema.invitations.id })
      .from(schema.invitations)
      .where(
        and(
          tenantWhere(schema.invitations, ctx.tenant),
          eq(schema.invitations.inviterId, inviterId),
        ),
      );
    return rows.length;
  }

  beforeAll(async () => {
    app = await createTestApp();
    ctx = fixtureCtx(app);
    ownerToken = await getAuthToken(app, "admin@test.com", "adminpass123");
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    await resetInvitationSettings(ctx);
  });

  afterAll(async () => {
    if (touchedBranchId !== null) {
      await app.db
        .update(schema.branches)
        .set({ publicName: originalPublicName })
        .where(
          and(
            tenantWhere(schema.branches, ctx.tenant),
            eq(schema.branches.id, touchedBranchId),
          ),
        );
    }
    await cleanAllTestData(app);
    await resetInvitationSettings(ctx);
    await app.close();
  });

  it("recepción con un código válido: quién invita, su sede, que puede invitar, el cupo y el link", async () => {
    await createTrialPlan(ctx, { country: "AR" });
    const inviter = await createInviterWithCode(ctx);
    await setBranchPublicName(inviter.branchId, PUBLIC_NAME);
    const token = await staffToken("recepcion", inviter.branchId);

    const res = await lookup(inviter.code, token);
    expect(res.statusCode).toBe(200);
    const body = res.json() as LookupFound;
    expect(body.found).toBe(true);
    expect(body.code).toBe(inviter.code);
    expect(body.inviter.id).toBe(inviter.id);
    expect(body.inviter.firstName).toBe("Fisico");
    expect(body.inviter.lastName.length).toBeGreaterThan(0);
    expect(body.inviter.branchLabel).toBe(PUBLIC_NAME);
    expect(body.canInvite).toBe(true);
    expect(body.reason).toBeNull();
    expect(body.quota.used).toBe(0);
    const settings = await getInvitationSettings(app.db, ctx.tenant, app.log);
    expect(body.quota.limit).toBe(settings.monthlyQuota);
    expect(body.inviteUrl.endsWith(`/invitacion/${inviter.code}`)).toBe(true);
  });

  it("sin nombre público en la sede, la sede cae al nombre interno (es del admin, no es público)", async () => {
    await createTrialPlan(ctx, { country: "AR" });
    const inviter = await createInviterWithCode(ctx);
    await setBranchPublicName(inviter.branchId, null);
    const [branch] = await app.db
      .select({ name: schema.branches.name })
      .from(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, ctx.tenant),
          eq(schema.branches.id, inviter.branchId),
        ),
      );
    const token = await staffToken("recepcion", inviter.branchId);

    const body = (await lookup(inviter.code, token)).json() as LookupFound;
    expect(body.found).toBe(true);
    expect(body.inviter.branchLabel).toBe(branch?.name);
  });

  it("el código en minúsculas da el mismo resultado", async () => {
    await createTrialPlan(ctx, { country: "AR" });
    const inviter = await createInviterWithCode(ctx);
    await setBranchPublicName(inviter.branchId, PUBLIC_NAME);
    const token = await staffToken("recepcion", inviter.branchId);

    const upper = await lookup(inviter.code, token);
    const lower = await lookup(inviter.code.toLowerCase(), token);
    expect(lower.statusCode).toBe(200);
    expect(lower.json()).toEqual(upper.json());
    expect((lower.json() as LookupFound).found).toBe(true);
  });

  it("cupo agotado: canInvite false, motivo inviter_quota_exhausted y usado igual al límite", async () => {
    await createTrialPlan(ctx, { country: "AR" });
    const inviter = await createInviterWithCode(ctx);
    await agotarCupo(inviter);
    const token = await staffToken("recepcion", inviter.branchId);

    const res = await lookup(inviter.code, token);
    expect(res.statusCode).toBe(200);
    const body = res.json() as LookupFound;
    expect(body.found).toBe(true);
    expect(body.canInvite).toBe(false);
    expect(body.reason).toBe("inviter_quota_exhausted");
    expect(body.quota.used).toBe(body.quota.limit);
    expect(body.quota.limit).toBe(1);
  });

  it("sin membresía vigente: canInvite false y motivo inviter_not_member", async () => {
    const inviter = await createInviterWithCode(ctx);
    await app.db
      .update(schema.subscriptions)
      .set({ status: "cancelled" })
      .where(
        and(
          tenantWhere(schema.subscriptions, ctx.tenant),
          eq(schema.subscriptions.userId, inviter.id),
        ),
      );
    const token = await staffToken("recepcion", inviter.branchId);

    const body = (await lookup(inviter.code, token)).json() as LookupFound;
    expect(body.found).toBe(true);
    expect(body.canInvite).toBe(false);
    expect(body.reason).toBe("inviter_not_member");
  });

  it("código inexistente con forma válida: 200 con solo found false", async () => {
    const res = await lookup("ZZZZ-NOEXISTE", ownerToken);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ found: false });
  });

  it("cuenta borrada: found false", async () => {
    await createTrialPlan(ctx, { country: "AR" });
    const inviter = await createInviterWithCode(ctx);
    await app.db
      .update(schema.users)
      .set({ deletedAt: new Date() })
      .where(
        and(
          tenantWhere(schema.users, ctx.tenant),
          eq(schema.users.id, inviter.id),
        ),
      );

    const res = await lookup(inviter.code, ownerToken);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ found: false });
  });

  it("coach: 403 aunque el código exista", async () => {
    await createTrialPlan(ctx, { country: "AR" });
    const inviter = await createInviterWithCode(ctx);
    const token = await staffToken("coach", inviter.branchId);

    const res = await lookup(inviter.code, token);
    expect(res.statusCode).toBe(403);
    expect(res.body).not.toContain(inviter.code);
  });

  it("sin token: 401", async () => {
    const res = await lookup("ZZZZ-NOEXISTE", null);
    expect(res.statusCode).toBe(401);
  });

  it("owner, admin, gestión y admin_sede: 200 con el resultado", async () => {
    await createTrialPlan(ctx, { country: "AR" });
    const inviter = await createInviterWithCode(ctx);
    const tokens = [
      ownerToken,
      await staffToken("admin", inviter.branchId),
      await staffToken("gestion", inviter.branchId),
      await staffToken("admin_sede", inviter.branchId),
    ];

    for (const token of tokens) {
      const res = await lookup(inviter.code, token);
      expect(res.statusCode).toBe(200);
      expect((res.json() as LookupFound).found).toBe(true);
    }
  });

  it("consultar no cambia el cupo ni crea invitaciones", async () => {
    await createTrialPlan(ctx, { country: "AR" });
    const inviter = await createInviterWithCode(ctx);
    const token = await staffToken("recepcion", inviter.branchId);
    const antes = await invitationCount(inviter.id);

    const primera = (await lookup(inviter.code, token)).json() as LookupFound;
    const segunda = (await lookup(inviter.code, token)).json() as LookupFound;

    expect(await invitationCount(inviter.id)).toBe(antes);
    expect(primera.quota).toEqual(segunda.quota);
    expect(segunda.quota.used).toBe(0);
  });

  it("código con guion bajo: 400 por el schema", async () => {
    const res = await lookup("FRAN_7K2Q", ownerToken);
    expect(res.statusCode).toBe(400);
  });
});
