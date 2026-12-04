// Fase 222, plan 03 (D-18, DP-13, T-222-09) — preferencia "Ocultar viñetas" del profe,
// guardada por usuario en el servidor, contra MySQL real. Casos:
//   (a) un coach nuevo ve `accionablesHideBullets: false` en GET /api/auth/me
//   (b) PUT { hideBullets: true } responde 200 y el GET /me del mismo coach lo ve, también
//       con un token nuevo (segundo login: la preferencia vive en el servidor)
//   (c) la preferencia de otro staff (admin) sigue en false después del PUT del coach
//   (d) cuerpo inválido ("si", vacío, objeto) da 400; un `userId` en el cuerpo se descarta (Fastify
//       quita los campos no declarados) y no cambia a nadie más
//   (e) recepcion, gestion y admin_sede también guardan la suya
//   (f) PUT { hideBullets: false } vuelve a false
//   (g) sin token da 401
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import {
  cleanAllTestData,
  createStaffUser,
  createTestApp,
  getAuthToken,
} from "../helpers";
import * as schema from "../../src/db/schema";
import {
  tenantWhere,
  type TenantContext,
} from "../../src/modules/shared/tenant";
import { TENANT_TEMPLO } from "../fixtures/second-tenant";

const URL_PREF = "/api/admin/attendance/accionables/preference";
const CTX_TEMPLO: TenantContext = { tenantId: TENANT_TEMPLO };
const STAFF_PASSWORD = "staffpass222";

describe("accionables: preferencia 'Ocultar viñetas' por usuario (D-18)", () => {
  let app: FastifyInstance;
  let branchId: number;
  let adminToken: string;
  let adminId: number;
  let seq = 0;

  interface Staff {
    id: number;
    email: string;
    token: string;
  }

  async function crearStaff(role: string): Promise<Staff> {
    seq += 1;
    const email = `pref-222-${role}-${seq}-${Date.now().toString(36)}@test.com`;
    const id = await createStaffUser(app, {
      email,
      password: STAFF_PASSWORD,
      firstName: "Staff",
      lastName: `Preferencia${seq}`,
      role,
      branchId,
    });
    const token = await getAuthToken(app, email, STAFF_PASSWORD);
    return { id, email, token };
  }

  function guardar(token: string | null, payload: unknown) {
    return app.inject({
      method: "PUT",
      url: URL_PREF,
      headers: token ? { authorization: `Bearer ${token}` } : {},
      payload: payload as Record<string, unknown>,
    });
  }

  async function leerEnMe(token: string): Promise<unknown> {
    const res = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(200);
    return (JSON.parse(res.body) as { accionablesHideBullets?: unknown })
      .accionablesHideBullets;
  }

  async function leerEnBase(userId: number): Promise<boolean> {
    const [row] = await app.db
      .select({ hide: schema.users.accionablesHideBullets })
      .from(schema.users)
      .where(
        and(tenantWhere(schema.users, CTX_TEMPLO), eq(schema.users.id, userId)),
      );
    return row.hide;
  }

  async function resetAdmin(): Promise<void> {
    // El admin del seed no se borra con `cleanAllTestData`: se deja como estaba.
    await app.db
      .update(schema.users)
      .set({ accionablesHideBullets: false })
      .where(
        and(
          tenantWhere(schema.users, CTX_TEMPLO),
          eq(schema.users.id, adminId),
        ),
      );
  }

  beforeAll(async () => {
    app = await createTestApp();
    await cleanAllTestData(app);

    const [branch] = await app.db
      .select({ id: schema.branches.id })
      .from(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, CTX_TEMPLO),
          eq(schema.branches.isVirtual, false),
        ),
      )
      .limit(1);
    branchId = branch.id;

    adminToken = await getAuthToken(app, "admin@test.com", "adminpass123");
    const [admin] = await app.db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(
        and(
          tenantWhere(schema.users, CTX_TEMPLO),
          eq(schema.users.email, "admin@test.com"),
        ),
      );
    adminId = admin.id;
    await resetAdmin();
  });

  afterAll(async () => {
    await resetAdmin();
    await cleanAllTestData(app);
    await app.close();
  });

  it("(a) un coach recién creado ve false en GET /api/auth/me", async () => {
    const coach = await crearStaff("coach");
    expect(await leerEnMe(coach.token)).toBe(false);
    expect(await leerEnBase(coach.id)).toBe(false);
  });

  it("(b) el PUT se guarda y el GET /me lo devuelve, también con un token nuevo", async () => {
    const coach = await crearStaff("coach");
    const res = await guardar(coach.token, { hideBullets: true });
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual({ hideBullets: true });

    expect(await leerEnBase(coach.id)).toBe(true);
    expect(await leerEnMe(coach.token)).toBe(true);

    const tokenNuevo = await getAuthToken(app, coach.email, STAFF_PASSWORD);
    expect(tokenNuevo).not.toBe("");
    expect(await leerEnMe(tokenNuevo)).toBe(true);
  });

  it("(c) la preferencia de otro staff (admin) sigue en false después del PUT del coach", async () => {
    const coach = await crearStaff("coach");
    const res = await guardar(coach.token, { hideBullets: true });
    expect(res.statusCode).toBe(200);

    expect(await leerEnBase(coach.id)).toBe(true);
    expect(await leerEnBase(adminId)).toBe(false);
    expect(await leerEnMe(adminToken)).toBe(false);
  });

  it("(d) cuerpo inválido da 400 y un userId en el cuerpo no cambia a nadie más", async () => {
    const coach = await crearStaff("coach");

    for (const body of [
      { hideBullets: "si" },
      {},
      { hideBullets: { valor: true } },
    ]) {
      const res = await guardar(coach.token, body);
      expect(res.statusCode).toBe(400);
    }
    expect(await leerEnBase(coach.id)).toBe(false);

    // Fastify quita los campos no declarados en vez de rechazar (removeAdditional):
    // la ruta responde 200, pero el userId del cuerpo no se usa para nada.
    const conUserId = await guardar(coach.token, {
      hideBullets: true,
      userId: adminId,
    });
    expect(conUserId.statusCode).toBe(200);
    expect(JSON.parse(conUserId.body)).toEqual({ hideBullets: true });
    expect(await leerEnBase(coach.id)).toBe(true);
    expect(await leerEnBase(adminId)).toBe(false);
  });

  it("(e) recepcion, gestion y admin_sede también guardan su preferencia", async () => {
    for (const role of ["recepcion", "gestion", "admin_sede"]) {
      const staff = await crearStaff(role);
      const res = await guardar(staff.token, { hideBullets: true });
      expect(res.statusCode, role).toBe(200);
      expect(await leerEnBase(staff.id), role).toBe(true);
      expect(await leerEnMe(staff.token), role).toBe(true);
    }
  });

  it("(f) PUT { hideBullets: false } vuelve a false", async () => {
    const coach = await crearStaff("coach");
    await guardar(coach.token, { hideBullets: true });
    expect(await leerEnMe(coach.token)).toBe(true);

    const res = await guardar(coach.token, { hideBullets: false });
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual({ hideBullets: false });
    expect(await leerEnBase(coach.id)).toBe(false);
    expect(await leerEnMe(coach.token)).toBe(false);
  });

  it("(g) sin token da 401", async () => {
    const res = await guardar(null, { hideBullets: true });
    expect(res.statusCode).toBe(401);
  });
});
