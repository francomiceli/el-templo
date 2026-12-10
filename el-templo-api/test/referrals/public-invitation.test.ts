/**
 * Fase 224 Plan 05 (SC-1, SC-4, D-01, D-02, D-11, T-224-18, T-224-20, T-224-22)
 * - GET /api/public/invitations/:code, la ruta pública sin sesión.
 *
 * Integración contra MySQL real (corre en CI). Todos los pedidos van SIN token.
 * Cada caso usa su propia IP (`remoteAddress`) para no gastar entre sí el tope
 * por IP; el caso del 429 usa una IP exclusiva.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { and, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { createTestApp, cleanAllTestData } from "../helpers";
import * as schema from "../../src/db/schema";
import { tenantWhere } from "../../src/modules/shared/tenant";
import {
  getInvitationAccessesPerCountry,
  setInvitationSettings,
} from "../../src/modules/referrals/invitation-settings";
import {
  TENANT_DOS,
  limpiarSegundoGimnasio,
  seedSecondTenant,
} from "../fixtures/second-tenant";
import {
  createInvitationRow,
  createInviterWithCode,
  createMemberInVirtualBranch,
  createTrialPlan,
  fixtureCtx,
  resetInvitationSettings,
  type InvitationsFixtureCtx,
} from "../invitations/_helpers";

const URL_BASE = "/api/public/invitations";
const PUBLIC_NAME = "Calle Pública 224";

let ipSeq = 0;
/** IP propia por pedido: el tope por IP no se gasta entre casos. */
function nextIp(): string {
  ipSeq += 1;
  return `10.224.${(ipSeq >> 8) & 255}.${ipSeq & 255}`;
}

describe("GET /api/public/invitations/:code", () => {
  let app: FastifyInstance;
  let ctx: InvitationsFixtureCtx;
  let originalPublicName: string | null = null;
  let touchedBranchId: number | null = null;

  async function get(code: string, remoteAddress: string = nextIp()) {
    return app.inject({
      method: "GET",
      url: `${URL_BASE}/${code}`,
      remoteAddress,
    });
  }

  /** Le pone un `public_name` conocido a la sede del invitador (se restaura al final). */
  async function setBranchPublicName(branchId: number): Promise<void> {
    const [branch] = await app.db
      .select({ publicName: schema.branches.publicName })
      .from(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, ctx.tenant),
          eq(schema.branches.id, branchId),
        ),
      );
    if (touchedBranchId === null) {
      touchedBranchId = branchId;
      originalPublicName = branch?.publicName ?? null;
    }
    await app.db
      .update(schema.branches)
      .set({ publicName: PUBLIC_NAME })
      .where(
        and(
          tenantWhere(schema.branches, ctx.tenant),
          eq(schema.branches.id, branchId),
        ),
      );
  }

  beforeAll(async () => {
    app = await createTestApp();
    ctx = fixtureCtx(app);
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
    await limpiarSegundoGimnasio(app);
    await cleanAllTestData(app);
    await resetInvitationSettings(ctx);
    await app.close();
  });

  it("invitador con membresía y cupo: status ok con nombre de pila, sede y accesos, y nada más", async () => {
    const plan = await createTrialPlan(ctx, { country: "AR" });
    expect(plan.id).toBeGreaterThan(0);
    const inviter = await createInviterWithCode(ctx);
    await setBranchPublicName(inviter.branchId);

    const res = await get(inviter.code);
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe("ok");
    expect(body.inviterFirstName).toBe("Fisico");
    expect(body.branchLabel).toBe(PUBLIC_NAME);
    const perCountry = await getInvitationAccessesPerCountry(
      app.db,
      ctx.tenant,
    );
    expect(perCountry.AR).not.toBeNull();
    expect(body.accesses).toBe(perCountry.AR);
    expect(Object.keys(body).sort()).toEqual([
      "accesses",
      "branchLabel",
      "inviterFirstName",
      "status",
    ]);
  });

  it("el mismo código en minúsculas responde igual", async () => {
    await createTrialPlan(ctx, { country: "AR" });
    const inviter = await createInviterWithCode(ctx);
    await setBranchPublicName(inviter.branchId);

    const upper = await get(inviter.code);
    const lower = await get(inviter.code.toLowerCase());
    expect(lower.statusCode).toBe(200);
    expect(lower.json()).toEqual(upper.json());
    expect(lower.json().status).toBe("ok");
  });

  it("cupo agotado: status unavailable con nombre y sede, sin accesos", async () => {
    await createTrialPlan(ctx, { country: "AR" });
    const inviter = await createInviterWithCode(ctx);
    await setBranchPublicName(inviter.branchId);
    await setInvitationSettings(app.db, ctx.tenant, { monthlyQuota: 1 });
    const invited = await createMemberInVirtualBranch(ctx);
    await createInvitationRow(ctx, {
      inviterId: inviter.id,
      invitedUserId: invited.id,
      branchId: inviter.branchId,
      status: "active",
    });

    const res = await get(inviter.code);
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe("unavailable");
    expect(body.inviterFirstName).toBe("Fisico");
    expect(body.branchLabel).toBe(PUBLIC_NAME);
    expect(Object.keys(body).sort()).toEqual([
      "branchLabel",
      "inviterFirstName",
      "status",
    ]);
  });

  it("invitador sin membresía vigente: unavailable con las mismas claves que el cupo agotado", async () => {
    const inviter = await createInviterWithCode(ctx);
    await setBranchPublicName(inviter.branchId);
    await app.db
      .update(schema.subscriptions)
      .set({ status: "cancelled" })
      .where(
        and(
          tenantWhere(schema.subscriptions, ctx.tenant),
          eq(schema.subscriptions.userId, inviter.id),
        ),
      );

    const res = await get(inviter.code);
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe("unavailable");
    expect(Object.keys(body).sort()).toEqual([
      "branchLabel",
      "inviterFirstName",
      "status",
    ]);
  });

  it("código inexistente con forma válida: 200 con solo status not_found", async () => {
    const res = await get("ZZZZ-NOEXISTE");
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: "not_found" });
  });

  it("código con guion bajo: 400 por el schema", async () => {
    const res = await get("FRAN_7K2Q");
    expect(res.statusCode).toBe(400);
  });

  it("invitador con deleted_at: not_found", async () => {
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

    const res = await get(inviter.code);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: "not_found" });
  });

  it("código de un socio del segundo gimnasio: not_found, igual que uno inexistente", async () => {
    const gym2 = await seedSecondTenant(app);
    const code = `GYM2-${Date.now().toString(36).toUpperCase()}`.slice(0, 20);
    await app.db
      .update(schema.users)
      .set({ referralCode: code })
      .where(
        and(
          tenantWhere(schema.users, { tenantId: TENANT_DOS }),
          eq(schema.users.id, gym2.socios[0].id),
        ),
      );

    const res = await get(code);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: "not_found" });
  });

  it("ninguna respuesta lleva el apellido ni el id de quien invita", async () => {
    await createTrialPlan(ctx, { country: "AR" });
    const inviter = await createInviterWithCode(ctx);
    const [row] = await app.db
      .select({ lastName: schema.users.lastName })
      .from(schema.users)
      .where(
        and(
          tenantWhere(schema.users, ctx.tenant),
          eq(schema.users.id, inviter.id),
        ),
      );
    expect(row?.lastName).toBeTruthy();

    const res = await get(inviter.code);
    const text = res.body;
    expect(text).not.toContain(row?.lastName ?? "no-hay-apellido");
    expect(text.toLowerCase()).not.toContain("lastname");
    expect(text).not.toContain(inviter.code);
    expect(res.json()).not.toHaveProperty("id");
    expect(res.json()).not.toHaveProperty("inviterId");
    expect(res.json()).not.toHaveProperty("userId");
  });

  it("responde con Cache-Control: no-store", async () => {
    const found = await get("ZZZZ-NOEXISTE");
    expect(found.headers["cache-control"]).toBe("no-store");

    await createTrialPlan(ctx, { country: "AR" });
    const inviter = await createInviterWithCode(ctx);
    const ok = await get(inviter.code);
    expect(ok.headers["cache-control"]).toBe("no-store");
  });

  it("el pedido 31 de una misma IP en la ventana responde 429", async () => {
    const remoteAddress = "10.224.250.31";
    for (let i = 0; i < 30; i++) {
      const res = await get("ZZZZ-NOEXISTE", remoteAddress);
      expect(res.statusCode, `pedido ${i + 1}`).toBe(200);
    }
    const blocked = await get("ZZZZ-NOEXISTE", remoteAddress);
    expect(blocked.statusCode).toBe(429);
  });
});
