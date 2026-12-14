/**
 * Fase 224 Plan 05 (SC-3, D-15, T-224-19, T-224-20)
 * - POST /api/public/invitations/:code/opens, el contador de aperturas sin sesión.
 *
 * Integración contra MySQL real (corre en CI). Pedidos SIN token. Cada caso usa
 * su propia IP para no gastar el tope por IP; el caso del 429 usa una exclusiva.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { createTestApp, cleanAllTestData } from "../helpers";
import * as schema from "../../src/db/schema";
import { todayInTz } from "../../src/modules/shared/date-utils";
import { tenantWhere } from "../../src/modules/shared/tenant";
import {
  TENANT_DOS,
  limpiarSegundoGimnasio,
  seedSecondTenant,
} from "../fixtures/second-tenant";
import {
  createInvitationRow,
  createInviterWithCode,
  createMemberInVirtualBranch,
  fixtureCtx,
  resetInvitationSettings,
  type InvitationsFixtureCtx,
} from "../invitations/_helpers";
import { setInvitationSettings } from "../../src/modules/referrals/invitation-settings";

const URL_BASE = "/api/public/invitations";

let ipSeq = 0;
/** IP propia por pedido: el tope por IP no se gasta entre casos. */
function nextIp(): string {
  ipSeq += 1;
  return `10.225.${(ipSeq >> 8) & 255}.${ipSeq & 255}`;
}

describe("POST /api/public/invitations/:code/opens", () => {
  let app: FastifyInstance;
  let ctx: InvitationsFixtureCtx;

  async function open(
    code: string,
    payload: Record<string, unknown> | undefined,
    remoteAddress: string = nextIp(),
  ) {
    return app.inject({
      method: "POST",
      url: `${URL_BASE}/${code}/opens`,
      remoteAddress,
      ...(payload === undefined ? {} : { payload }),
    });
  }

  async function opensOf(
    inviterId: number,
    tenantId: number = ctx.tenant.tenantId,
  ) {
    return app.db
      .select()
      .from(schema.invitationLinkOpens)
      .where(
        and(
          tenantWhere(schema.invitationLinkOpens, { tenantId }),
          eq(schema.invitationLinkOpens.inviterId, inviterId),
        ),
      );
  }

  async function clearOpens(): Promise<void> {
    await app.db
      .delete(schema.invitationLinkOpens)
      .where(tenantWhere(schema.invitationLinkOpens, ctx.tenant));
  }

  beforeAll(async () => {
    app = await createTestApp();
    ctx = fixtureCtx(app);
  });

  beforeEach(async () => {
    await clearOpens();
    await cleanAllTestData(app);
    await resetInvitationSettings(ctx);
  });

  afterAll(async () => {
    await clearOpens();
    await limpiarSegundoGimnasio(app);
    await cleanAllTestData(app);
    await resetInvitationSettings(ctx);
    await app.close();
  });

  it("dos aperturas de la misma pieza el mismo día: 204 las dos y una sola fila con open_count 2", async () => {
    const inviter = await createInviterWithCode(ctx);
    const body = { kind: "week", ref: 20261207 };

    const first = await open(inviter.code, body);
    const second = await open(inviter.code, body);
    expect(first.statusCode).toBe(204);
    expect(second.statusCode).toBe(204);

    const rows = await opensOf(inviter.id);
    expect(rows).toHaveLength(1);
    const [row] = rows;
    expect(row.openCount).toBe(2);
    expect(row.pieceKind).toBe("week");
    expect(row.pieceRef).toBe(20261207);
    expect(row.tenantId).toBe(1);

    const [branch] = await app.db
      .select({ timezone: schema.branches.timezone })
      .from(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, ctx.tenant),
          eq(schema.branches.id, inviter.branchId),
        ),
      );
    expect(row.openedOn).toBe(todayInTz(branch?.timezone ?? "UTC"));
  });

  it("otra pieza (invite, 0) cuenta en una fila separada", async () => {
    const inviter = await createInviterWithCode(ctx);

    await open(inviter.code, { kind: "week", ref: 20261207 });
    const res = await open(inviter.code, { kind: "invite", ref: 0 });
    expect(res.statusCode).toBe(204);

    const rows = await opensOf(inviter.id);
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => r.pieceKind).sort()).toEqual(["invite", "week"]);
    for (const row of rows) expect(row.openCount).toBe(1);
  });

  it("sin pieza o con una pieza inválida se cuenta como none/0 y la segunda suma sobre la primera", async () => {
    const inviter = await createInviterWithCode(ctx);

    const empty = await open(inviter.code, {});
    const invalid = await open(inviter.code, { kind: "foo", ref: 3 });
    expect(empty.statusCode).toBe(204);
    expect(invalid.statusCode).toBe(204);

    const rows = await opensOf(inviter.id);
    expect(rows).toHaveLength(1);
    expect(rows[0].pieceKind).toBe("none");
    expect(rows[0].pieceRef).toBe(0);
    expect(rows[0].openCount).toBe(2);
  });

  it("código inexistente: 204 y ninguna fila", async () => {
    const res = await open("ZZZZ-NOEXISTE", { kind: "week", ref: 1 });
    expect(res.statusCode).toBe(204);

    const rows = await app.db
      .select()
      .from(schema.invitationLinkOpens)
      .where(tenantWhere(schema.invitationLinkOpens, ctx.tenant));
    expect(rows).toHaveLength(0);
  });

  it("quien invita sin cupo: la apertura se cuenta igual", async () => {
    const inviter = await createInviterWithCode(ctx);
    await setInvitationSettings(app.db, ctx.tenant, { monthlyQuota: 1 });
    const invited = await createMemberInVirtualBranch(ctx);
    await createInvitationRow(ctx, {
      inviterId: inviter.id,
      invitedUserId: invited.id,
      branchId: inviter.branchId,
      status: "active",
    });

    const res = await open(inviter.code, { kind: "week", ref: 7 });
    expect(res.statusCode).toBe(204);

    const rows = await opensOf(inviter.id);
    expect(rows).toHaveLength(1);
    expect(rows[0].openCount).toBe(1);
  });

  it("código de un socio del segundo gimnasio: 204 y ninguna fila en ningún gimnasio", async () => {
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

    const res = await open(code, { kind: "week", ref: 1 });
    expect(res.statusCode).toBe(204);

    expect(await opensOf(gym2.socios[0].id, TENANT_DOS)).toHaveLength(0);
    expect(await opensOf(gym2.socios[0].id, ctx.tenant.tenantId)).toHaveLength(
      0,
    );
    const all = await app.db
      .select()
      .from(schema.invitationLinkOpens)
      .where(
        sql`/* tenant-safe: el test verifica que no quedó ninguna fila en NINGÚN gimnasio */ 1 = 1`,
      );
    expect(all).toHaveLength(0);
  });

  it("body con una clave de más: no guarda nada del visitante", async () => {
    const inviter = await createInviterWithCode(ctx);

    const res = await open(inviter.code, {
      kind: "week",
      ref: 1,
      email: "visitante@example.com",
    });
    // Según el comportamiento de ajv la clave extra se descarta (204) o se rechaza (400).
    expect([204, 400]).toContain(res.statusCode);

    const rows = await opensOf(inviter.id);
    for (const row of rows) {
      expect(Object.keys(row)).not.toContain("email");
      expect(JSON.stringify(row)).not.toContain("visitante@example.com");
    }
    if (res.statusCode === 400) expect(rows).toHaveLength(0);
  });

  it("el pedido 31 de una misma IP en la ventana responde 429", async () => {
    const remoteAddress = "10.225.250.31";
    for (let i = 0; i < 30; i++) {
      const res = await open("ZZZZ-NOEXISTE", {}, remoteAddress);
      expect(res.statusCode, `pedido ${i + 1}`).toBe(204);
    }
    const blocked = await open("ZZZZ-NOEXISTE", {}, remoteAddress);
    expect(blocked.statusCode).toBe(429);
  });
});
