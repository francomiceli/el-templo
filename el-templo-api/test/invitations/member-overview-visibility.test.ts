/**
 * Fase 219.1 Plan 05 (VIS-07, DP-20) — referidos con la regla de la comunidad.
 *
 * `GET /api/members/referrals` (audiencia "member") no le muestra a un alumno el
 * nombre de otro alumno que quedó oculto, y nunca le muestra el apellido completo
 * de quien lo invitó. La ficha del admin (audiencia "staff") sigue con nombres
 * completos (DP-39).
 *
 * Servicio contra MySQL real por worker. Ningún `users.id` hardcodeado: todo sale
 * de los helpers. "Oculto" = el alumno apagó la comunidad (`community_general = 0`).
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { createTestApp, cleanAllTestData, getAuthToken } from "../helpers";
import { createMember } from "../subscriptions/_helpers";
import * as schema from "../../src/db/schema";
import { addDays, todayInTz } from "../../src/modules/shared/date-utils";
import { tenantValues } from "../../src/modules/shared/tenant";
import type { ReferralOverview } from "../../src/modules/referrals/types";
import {
  createAccessSub,
  createInvitationRow,
  createInvitedUser,
  createMemberInPhysicalBranch,
  createMembershipPlan,
  createTrialPlan,
  ensurePhysicalBranch,
  fixtureCtx,
  resetInvitationSettings,
  type InvitationsFixtureCtx,
} from "./_helpers";

const MEMBER_PASSWORD = "pass123456";

describe("Fase 219.1 — referidos y regla de la comunidad", () => {
  let app: FastifyInstance;
  let ctx: InvitationsFixtureCtx;
  let adminToken: string;
  let branch: { id: number; timezone: string };
  let today: string;
  let trialPlanId: number;
  let membershipPlanId: number;

  beforeAll(async () => {
    app = await createTestApp();
    ctx = fixtureCtx(app);
    adminToken = await getAuthToken(app, "admin@test.com", "adminpass123");
  });

  afterAll(async () => {
    await cleanAllTestData(app);
    await resetInvitationSettings(ctx);
    await app.close();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    await resetInvitationSettings(ctx);
    await app.db.execute(
      sql`INSERT INTO aura_config (aura_config_source_type, default_amount)
          VALUES ('referral', 10)
          ON DUPLICATE KEY UPDATE default_amount = 10`,
    );
    await app.db.execute(
      sql`INSERT INTO system_settings (setting_key, setting_value)
          VALUES ('referral.max_percent_cap', '40')
          ON DUPLICATE KEY UPDATE setting_value = '40'`,
    );
    branch = await ensurePhysicalBranch(ctx, "AR");
    today = todayInTz(branch.timezone);
    trialPlanId = (await createTrialPlan(ctx)).id;
    membershipPlanId = (await createMembershipPlan(ctx)).id;
  });

  // ─── Fixtures ──────────────────────────────────────────────────────────

  /** El alumno apaga la comunidad: queda oculto para los demás. */
  async function ocultar(userId: number): Promise<void> {
    await app.db
      .insert(schema.memberProfiles)
      .values(tenantValues(ctx.tenant, { userId, communityGeneral: false }))
      .onDuplicateKeyUpdate({ set: { communityGeneral: false } });
  }

  /** Invitado con invitación (sub de accesos incluida) del `inviterId`. */
  async function invitar(
    inviterId: number,
  ): Promise<{ userId: number; invitationId: number }> {
    return createInvitedUser(
      ctx,
      { branchId: branch.id, today, trialPlanId, membershipPlanId },
      inviterId,
      { remaining: 3 },
    );
  }

  /** Alumno con login (el que mira) con nombre y apellido conocidos. */
  async function alumnoQueMira(
    email: string,
  ): Promise<{ id: number; token: string }> {
    const member = await createMember(app, {
      email,
      firstName: "Mirón",
      lastName: "Observador",
      branchId: branch.id,
    });
    const token = await getAuthToken(app, email, MEMBER_PASSWORD);
    return { id: member.id, token };
  }

  /** El alumno `viewerId` fue invitado por `inviterId` (invitación activa con accesos). */
  async function invitadoPor(
    inviterId: number,
    viewerId: number,
  ): Promise<void> {
    const subscriptionId = await createAccessSub(ctx, {
      userId: viewerId,
      planId: trialPlanId,
      branchId: branch.id,
      budget: 4,
      remaining: 4,
    });
    await createInvitationRow(ctx, {
      inviterId,
      invitedUserId: viewerId,
      branchId: branch.id,
      subscriptionId,
      accessStartsOn: addDays(today, -1),
      accessExpiresOn: addDays(today, 4),
    });
  }

  /** Vínculo legado de `referrals` (sin invitación). */
  async function vincular(
    referrerId: number,
    referredId: number,
  ): Promise<void> {
    await app.db.execute(
      sql`INSERT INTO referrals (tenant_id, referrer_id, referred_id, status, attribution_channel, qualified_at)
          VALUES (${ctx.tenant.tenantId}, ${referrerId}, ${referredId}, 'pending', 'assisted', NULL)`,
    );
  }

  async function overviewDelAlumno(token: string): Promise<ReferralOverview> {
    const res = await app.inject({
      method: "GET",
      url: "/api/members/referrals",
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode, res.body).toBe(200);
    return JSON.parse(res.body) as ReferralOverview;
  }

  async function overviewDelAdmin(userId: number): Promise<ReferralOverview> {
    const res = await app.inject({
      method: "GET",
      url: `/api/admin/members/${userId}/referrals`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(res.statusCode, res.body).toBe(200);
    return JSON.parse(res.body) as ReferralOverview;
  }

  // ─── (a) invitados ocultos ─────────────────────────────────────────────

  it("(a) un invitado oculto llega sin nombre pero con su estado y accesos; el visible, con nombre e inicial", async () => {
    const viewer = await alumnoQueMira("vis-a@test.com");
    const oculto = await invitar(viewer.id);
    const visible = await invitar(viewer.id);
    await ocultar(oculto.userId);

    const body = await overviewDelAlumno(viewer.token);
    const byUser = new Map(
      body.invitations.invitees.map((invitee) => [invitee.userId, invitee]),
    );

    const hidden = byUser.get(oculto.userId);
    expect(hidden).toBeDefined();
    expect(hidden?.firstName).toBe("");
    expect(hidden?.lastInitial).toBe("");
    // Se oculta la identidad, no el estado (DP-20).
    expect(hidden?.state).toBe("entrenando");
    expect(hidden?.accessesBudget).toBe(4);
    expect(hidden?.accessesUsed).toBe(1);
    expect(hidden?.source).toBe("invitation");

    const shown = byUser.get(visible.userId);
    expect(shown?.firstName).toBe("Fisico");
    expect(shown?.lastInitial).toBe("F");
  });

  it("(a2) un vínculo legado (sin invitación) de un alumno oculto tampoco lleva nombre", async () => {
    const viewer = await alumnoQueMira("vis-a2@test.com");
    const oculto = await createMemberInPhysicalBranch(ctx, {
      status: "activo",
    });
    const visible = await createMemberInPhysicalBranch(ctx, {
      status: "activo",
    });
    await vincular(viewer.id, oculto.id);
    await vincular(viewer.id, visible.id);
    await ocultar(oculto.id);

    const body = await overviewDelAlumno(viewer.token);

    const legacy = new Map(
      body.invitations.invitees.map((invitee) => [invitee.userId, invitee]),
    );
    expect(legacy.get(oculto.id)?.firstName).toBe("");
    expect(legacy.get(oculto.id)?.lastInitial).toBe("");
    expect(legacy.get(oculto.id)?.source).toBe("legacy_link");
    expect(legacy.get(visible.id)?.firstName).toBe("Fisico");
    expect(legacy.get(visible.id)?.lastInitial).toBe("F");

    // La lista vieja (`referred`) sigue la misma regla (DP-20).
    const viejos = new Map(
      body.referred.map((link) => [link.userId, link.fullName]),
    );
    expect(viejos.get(oculto.id)).toBe("");
    expect(viejos.get(visible.id)).toBe("Fisico F.");
  });

  // ─── (b) quién invitó ──────────────────────────────────────────────────

  it("(b) quien invitó viaja como 'Nombre I.' (nunca el apellido completo) y vacío si está oculto", async () => {
    const invitadorVisible = await createMemberInPhysicalBranch(ctx, {
      status: "activo",
    });
    const viewerA = await alumnoQueMira("vis-b1@test.com");
    await invitadoPor(invitadorVisible.id, viewerA.id);

    const visto = await overviewDelAlumno(viewerA.token);
    expect(visto.invitedBy?.inviterId).toBe(invitadorVisible.id);
    expect(visto.invitedBy?.inviterName).toBe("Fisico F.");
    expect(visto.invitedBy?.inviterName).not.toContain("Fixture");

    const invitadorOculto = await createMemberInPhysicalBranch(ctx, {
      status: "activo",
    });
    const viewerB = await alumnoQueMira("vis-b2@test.com");
    await invitadoPor(invitadorOculto.id, viewerB.id);
    await ocultar(invitadorOculto.id);

    const oculto = await overviewDelAlumno(viewerB.token);
    expect(oculto.invitedBy?.inviterId).toBe(invitadorOculto.id);
    expect(oculto.invitedBy?.inviterName).toBe("");
  });

  it("(b2) la lista vieja `referredBy` de quien lo trajo sigue la misma regla", async () => {
    const trajoVisible = await createMemberInPhysicalBranch(ctx, {
      status: "activo",
    });
    const viewerA = await alumnoQueMira("vis-b3@test.com");
    await vincular(trajoVisible.id, viewerA.id);
    const visto = await overviewDelAlumno(viewerA.token);
    expect(visto.referredBy?.fullName).toBe("Fisico F.");

    const trajoOculto = await createMemberInPhysicalBranch(ctx, {
      status: "activo",
    });
    const viewerB = await alumnoQueMira("vis-b4@test.com");
    await vincular(trajoOculto.id, viewerB.id);
    await ocultar(trajoOculto.id);
    const oculto = await overviewDelAlumno(viewerB.token);
    expect(oculto.referredBy?.userId).toBe(trajoOculto.id);
    expect(oculto.referredBy?.fullName).toBe("");
  });

  // ─── (c) la ficha del admin no cambia ──────────────────────────────────

  it("(c) la ficha del admin sigue con nombres completos, también de los ocultos", async () => {
    const invitador = await createMemberInPhysicalBranch(ctx, {
      status: "activo",
    });
    const viewer = await alumnoQueMira("vis-c@test.com");
    await invitadoPor(invitador.id, viewer.id);
    const invitadoOculto = await invitar(viewer.id);
    await ocultar(invitador.id);
    await ocultar(invitadoOculto.userId);

    const ficha = await overviewDelAdmin(viewer.id);

    // Quien invitó: nombre y apellido completos (DP-39).
    expect(ficha.invitedBy?.inviterName).toMatch(/^Fisico Fixture\S+$/);
    // El invitado oculto conserva su nombre de pila e inicial para el staff.
    const invitee = ficha.invitations.invitees.find(
      (i) => i.userId === invitadoOculto.userId,
    );
    expect(invitee?.firstName).toBe("Fisico");
    expect(invitee?.lastInitial).toBe("F");

    // Y el mismo alumno, por su ruta, ve los nombres ocultos.
    const suya = await overviewDelAlumno(viewer.token);
    expect(suya.invitedBy?.inviterName).toBe("");
    expect(
      suya.invitations.invitees.find((i) => i.userId === invitadoOculto.userId)
        ?.firstName,
    ).toBe("");
  });
});
