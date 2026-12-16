/**
 * Fase 228 plan 23 (REQ-13, P-06, T-14): cada fila de «Sin asistencia»
 * (`GET /api/admin/reports/inactive`) trae `painPoint`, la respuesta de
 * «¿Qué no te funcionó?» guardada en `member_profiles.pain_point` (ping pong III
 * del camino nuevo o cuestionario viejo). null si el alumno no contestó.
 *
 * Solo lectura. El dato viaja en la misma consulta (LEFT JOIN por la clave
 * UNIQUE `user_id`): quien no tiene perfil sigue en la lista, una sola vez.
 * Fechas relativas a hoy, con los mismos márgenes amplios de
 * `inactive-followup.test.ts` (20 días de ausencia contra la ventana 14 a 30).
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import type { FastifyInstance } from "fastify";
import * as schema from "../../src/db/schema";
import { createTestApp, cleanAllTestData } from "../helpers";
import { tenantValues } from "../../src/modules/shared/tenant";
import { CAMINO_PAIN_POINTS } from "../../src/modules/camino/rules";
import {
  seedSecondTenant,
  limpiarSegundoGimnasio,
} from "../fixtures/second-tenant";
import {
  fixtureCtx,
  createMembershipPlan,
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
  absentSince: string;
  painPoint?: string | null;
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
  await limpiarSegundoGimnasio(app);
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
): Promise<void> {
  const at = new Date();
  at.setUTCDate(at.getUTCDate() - daysAgo);
  at.setUTCHours(12, 0, 0, 0);
  await app.db.insert(schema.attendance).values(
    tenantValues(ctx.tenant, {
      memberId: userId,
      branchId: atBranchId,
      sessionDate: at.toISOString().slice(0, 10),
      checkedInAt: at,
      source: "qr" as const,
    }),
  );
}

/** Socio con membresía presencial que arrancó hace 60 días y falta hace 20. */
async function ausenteHace20Dias(
  opts: { atBranchId?: number } = {},
): Promise<number> {
  const plan = await createMembershipPlan(ctx, {
    category: "presencial",
    classesPerWeek: 3,
  });
  const member = await createMemberInPhysicalBranch(ctx, { status: "activo" });
  await createActiveSub(ctx, {
    userId: member.id,
    planId: plan.id,
    branchId: opts.atBranchId ?? branchId,
    startOffsetDays: -60,
    endOffsetDays: 30,
  });
  await attendedDaysAgo(member.id, 20, opts.atBranchId ?? branchId);
  return member.id;
}

async function conPerfil(
  userId: number,
  painPoint: string | null,
): Promise<void> {
  await app.db
    .insert(schema.memberProfiles)
    .values(tenantValues(ctx.tenant, { userId, painPoint }));
}

async function getList(
  token: string,
): Promise<{ statusCode: number; rows: InactiveRow[] }> {
  const res = await sendJson(app, "GET", BASE, token);
  return { statusCode: res.statusCode, rows: res.body as InactiveRow[] };
}

async function pendingCount(token: string): Promise<number> {
  const res = await sendJson(app, "GET", `${BASE}/pending-count`, token);
  expect(res.statusCode).toBe(200);
  return (res.body as { uncontacted: number }).uncontacted;
}

describe("GET /inactive — painPoint (fase 228, REQ-13)", () => {
  it("la fila del ausente con pain_point 'tiempo' trae painPoint 'tiempo'", async () => {
    const member = await ausenteHace20Dias();
    await conPerfil(member, "tiempo");

    const { statusCode, rows } = await getList(owner);

    expect(statusCode).toBe(200);
    expect(rows.map((r) => r.userId)).toEqual([member]);
    expect(rows[0].painPoint).toBe("tiempo");
  });

  it("sin fila en member_profiles: painPoint null (clave presente) y aparece una sola vez", async () => {
    const member = await ausenteHace20Dias();

    const { statusCode, rows } = await getList(owner);

    expect(statusCode).toBe(200);
    expect(rows.filter((r) => r.userId === member)).toHaveLength(1);
    expect(Object.prototype.hasOwnProperty.call(rows[0], "painPoint")).toBe(
      true,
    );
    expect(rows[0].painPoint).toBeNull();
  });

  it("con fila y pain_point NULL: painPoint null", async () => {
    const member = await ausenteHace20Dias();
    await conPerfil(member, null);

    const { rows } = await getList(owner);

    expect(rows).toHaveLength(1);
    expect(rows[0].userId).toBe(member);
    expect(rows[0].painPoint).toBeNull();
  });

  it("las 6 claves de PainPoint viajan tal cual, una por alumno", async () => {
    const esperado = new Map<number, string>();
    for (const clave of CAMINO_PAIN_POINTS) {
      const member = await ausenteHace20Dias();
      await conPerfil(member, clave);
      esperado.set(member, clave);
    }

    const { statusCode, rows } = await getList(owner);

    expect(statusCode).toBe(200);
    expect(rows).toHaveLength(CAMINO_PAIN_POINTS.length);
    for (const row of rows) {
      expect(row.painPoint).toBe(esperado.get(row.userId));
    }
    expect(new Set(rows.map((r) => r.painPoint))).toEqual(
      new Set(CAMINO_PAIN_POINTS),
    );
  });

  describe("aislamiento", () => {
    it("el staff del gimnasio 2 no ve la fila del alumno de El Templo", async () => {
      const member = await ausenteHace20Dias();
      await conPerfil(member, "constancia");
      const gym2 = await seedSecondTenant(app);

      const { statusCode, rows } = await getList(gym2.adminToken);

      expect(statusCode).toBe(200);
      expect(rows.map((r) => r.userId)).not.toContain(member);
      expect(JSON.stringify(rows)).not.toContain("constancia");
    });

    it("un perfil marcado de otro gimnasio con el mismo user_id no se lee (el JOIN filtra por gimnasio)", async () => {
      const member = await ausenteHace20Dias();
      const gym2 = await seedSecondTenant(app);
      // `user_id` es UNIQUE global: la única forma de que el JOIN tenga que
      // distinguir gimnasios es una fila con el gimnasio equivocado.
      await app.db.insert(schema.memberProfiles).values(
        tenantValues(
          { tenantId: gym2.tenantId },
          {
            userId: member,
            painPoint: "nada",
          },
        ),
      );

      const { rows } = await getList(owner);

      expect(rows.map((r) => r.userId)).toEqual([member]);
      expect(rows[0].painPoint).toBeNull();
    });

    it("admin_sede de otra sede no ve la fila; el de su sede la ve con painPoint", async () => {
      const member = await ausenteHace20Dias();
      await conPerfil(member, "ambiente");
      const otraSede = await createExtraBranch(ctx, {
        country: "AR",
        timezone: "America/Argentina/Buenos_Aires",
      });
      const deOtraSede = await createStaffToken(ctx, "admin_sede", {
        branchId: otraSede,
      });
      const deSuSede = await createStaffToken(ctx, "admin_sede", {
        branchId,
      });

      const ajeno = await getList(deOtraSede);
      expect(ajeno.statusCode).toBe(200);
      expect(ajeno.rows.map((r) => r.userId)).not.toContain(member);

      const propio = await getList(deSuSede);
      expect(propio.statusCode).toBe(200);
      const fila = propio.rows.find((r) => r.userId === member);
      expect(fila?.painPoint).toBe("ambiente");
    });
  });

  it("la pelotita (pending-count) da el mismo número con y sin pain_point cargado", async () => {
    const a = await ausenteHace20Dias();
    await ausenteHace20Dias();
    const sin = await pendingCount(owner);
    expect(sin).toBe(2);

    await conPerfil(a, "resultados");

    expect(await pendingCount(owner)).toBe(sin);
  });
});
