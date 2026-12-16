/**
 * Fase 228 plan 23 (REQ-13): la ficha del alumno (`GET /api/admin/members/:userId`)
 * trae `caminoGoal`, el objetivo que el alumno eligió en el ping pong I.
 *
 * Solo lectura. El campo tiene que estar declarado en el schema de respuesta
 * (si no, el serializador de Fastify lo descarta en silencio) y nunca cruza de
 * gimnasio ni de sede.
 */
import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import * as schema from "../../src/db/schema";
import { createTestApp, cleanAllTestData } from "../helpers";
import { tenantValues } from "../../src/modules/shared/tenant";
import {
  seedSecondTenant,
  limpiarSegundoGimnasio,
  type SegundoGimnasio,
} from "../fixtures/second-tenant";
import {
  fixtureCtx,
  createMemberInPhysicalBranch,
  ensurePhysicalBranch,
  type InvitationsFixtureCtx,
} from "../invitations/_helpers";
import {
  createExtraBranch,
  createStaffToken,
  ownerToken,
} from "../invitations/_followup-helpers";

let app: FastifyInstance;
let ctx: InvitationsFixtureCtx;
let owner: string;
let gym2: SegundoGimnasio;

beforeAll(async () => {
  app = await createTestApp();
  ctx = fixtureCtx(app);
});

beforeEach(async () => {
  await cleanAllTestData(app);
  owner = await ownerToken(app);
});

afterAll(async () => {
  await cleanAllTestData(app);
  await limpiarSegundoGimnasio(app);
  await app.close();
});

interface FichaBody {
  id: number;
  caminoGoal?: string | null;
  avatarType?: string | null;
  onboardingProfile?: {
    goalType: string | null;
    completedAt: string;
  } | null;
}

async function getFicha(
  token: string,
  userId: number,
): Promise<{ statusCode: number; body: FichaBody }> {
  const res = await app.inject({
    method: "GET",
    url: `/api/admin/members/${userId}`,
    headers: { authorization: `Bearer ${token}` },
  });
  return {
    statusCode: res.statusCode,
    body: JSON.parse(res.body) as FichaBody,
  };
}

describe("GET /api/admin/members/:userId — caminoGoal (fase 228, REQ-13)", () => {
  it("trae la clave guardada cuando el alumno eligió objetivo en el ping pong I", async () => {
    const member = await createMemberInPhysicalBranch(ctx, {
      status: "activo",
    });
    await app.db
      .insert(schema.memberProfiles)
      .values(
        tenantValues(ctx.tenant, { userId: member.id, caminoGoal: "fuerza" }),
      );

    const { statusCode, body } = await getFicha(owner, member.id);

    expect(statusCode).toBe(200);
    expect(body.caminoGoal).toBe("fuerza");
  });

  it("trae null (con la clave presente) si tiene perfil pero no eligió objetivo", async () => {
    const member = await createMemberInPhysicalBranch(ctx, {
      status: "activo",
    });
    await app.db
      .insert(schema.memberProfiles)
      .values(tenantValues(ctx.tenant, { userId: member.id }));

    const { statusCode, body } = await getFicha(owner, member.id);

    expect(statusCode).toBe(200);
    expect(Object.prototype.hasOwnProperty.call(body, "caminoGoal")).toBe(true);
    expect(body.caminoGoal).toBeNull();
  });

  it("trae null si el alumno no tiene fila en member_profiles", async () => {
    const member = await createMemberInPhysicalBranch(ctx, {
      status: "activo",
    });

    const { statusCode, body } = await getFicha(owner, member.id);

    expect(statusCode).toBe(200);
    expect(Object.prototype.hasOwnProperty.call(body, "caminoGoal")).toBe(true);
    expect(body.caminoGoal).toBeNull();
  });

  it("el cuestionario viejo sigue igual: onboardingProfile y avatarType no cambian, caminoGoal es null (P-08)", async () => {
    const member = await createMemberInPhysicalBranch(ctx, {
      status: "activo",
    });
    await app.db.insert(schema.memberProfiles).values(
      tenantValues(ctx.tenant, {
        userId: member.id,
        goalType: "muscle_up",
        avatarType: "A1",
        onboardingCompletedAt: new Date(),
      }),
    );

    const { statusCode, body } = await getFicha(owner, member.id);

    expect(statusCode).toBe(200);
    expect(body.onboardingProfile?.goalType).toBe("muscle_up");
    expect(body.onboardingProfile?.completedAt).toEqual(expect.any(String));
    expect(body.avatarType).toBe("A1");
    expect(body.caminoGoal).toBeNull();
  });

  describe("aislamiento", () => {
    it("el staff del gimnasio 2 pide la ficha de un alumno de El Templo: 404 y sin el campo", async () => {
      const member = await createMemberInPhysicalBranch(ctx, {
        status: "activo",
      });
      await app.db
        .insert(schema.memberProfiles)
        .values(
          tenantValues(ctx.tenant, { userId: member.id, caminoGoal: "fuerza" }),
        );
      gym2 = await seedSecondTenant(app);

      const { statusCode, body } = await getFicha(gym2.adminToken, member.id);

      expect(statusCode).toBe(404);
      expect(body.caminoGoal).toBeUndefined();
    });

    it("un perfil marcado de otro gimnasio con el mismo user_id no se lee en la ficha", async () => {
      const member = await createMemberInPhysicalBranch(ctx, {
        status: "activo",
      });
      const gym2 = await seedSecondTenant(app);
      // `user_id` es UNIQUE global: solo una fila con el gimnasio equivocado
      // obliga a la lectura a filtrar por gimnasio.
      await app.db
        .insert(schema.memberProfiles)
        .values(
          tenantValues(
            { tenantId: gym2.tenantId },
            { userId: member.id, caminoGoal: "bajar_peso" },
          ),
        );

      const { statusCode, body } = await getFicha(owner, member.id);

      expect(statusCode).toBe(200);
      expect(body.caminoGoal).toBeNull();
    });

    it("un admin_sede de otra sede pide la ficha: 404 y sin el campo; el de su sede la ve", async () => {
      const sedeDelAlumno = (await ensurePhysicalBranch(ctx, "AR")).id;
      const member = await createMemberInPhysicalBranch(ctx, {
        status: "activo",
      });
      await app.db.insert(schema.memberProfiles).values(
        tenantValues(ctx.tenant, {
          userId: member.id,
          caminoGoal: "resistencia",
        }),
      );
      const otraSede = await createExtraBranch(ctx, {
        country: "AR",
        timezone: "America/Argentina/Buenos_Aires",
      });
      const deOtraSede = await createStaffToken(ctx, "admin_sede", {
        branchId: otraSede,
      });
      const deSuSede = await createStaffToken(ctx, "admin_sede", {
        branchId: sedeDelAlumno,
      });

      const ajeno = await getFicha(deOtraSede, member.id);
      expect(ajeno.statusCode).toBe(404);
      expect(ajeno.body.caminoGoal).toBeUndefined();

      const propio = await getFicha(deSuSede, member.id);
      expect(propio.statusCode).toBe(200);
      expect(propio.body.caminoGoal).toBe("resistencia");
    });
  });
});
