/**
 * Cuenta de Instagram de cada sede (fase 223, plan 04, D-16) — integración desde
 * las rutas:
 *   GET /api/admin/share/instagram
 *   PUT /api/admin/share/instagram/:branchId
 *
 * Ningún id de `users` hardcodeado: las sedes se leen de la base y el segundo
 * gimnasio sale de `seedSecondTenant`. Corre en CI.
 */
import {
  describe,
  it,
  expect,
  beforeAll,
  beforeEach,
  afterEach,
  afterAll,
} from "vitest";
import type { FastifyInstance } from "fastify";
import type { RowDataPacket } from "mysql2";
import { and, eq } from "drizzle-orm";
import {
  createTestApp,
  cleanAllTestData,
  createStaffUser,
  createTestMember,
  getAuthToken,
} from "../helpers";
import * as schema from "../../src/db/schema";
import {
  tenantWhere,
  type TenantContext,
} from "../../src/modules/shared/tenant";
import {
  TENANT_DOS,
  TENANT_TEMPLO,
  limpiarSegundoGimnasio,
  seedSecondTenant,
  type SegundoGimnasio,
} from "../fixtures/second-tenant";

const ADMIN_EMAIL = "admin@test.com";
const ADMIN_PASSWORD = "adminpass123";
const STAFF_PASSWORD = "staff-pass-instagram";

const CTX_UNO: TenantContext = { tenantId: TENANT_TEMPLO };
const CTX_DOS: TenantContext = { tenantId: TENANT_DOS };

interface BranchRow {
  branchId: number;
  name: string;
  address: string | null;
  isVirtual: boolean;
  instagramHandle: string | null;
}

interface ListBody {
  branches: BranchRow[];
}

interface ErrorBody {
  error: string;
  message: string;
}

let staffSeq = 0;

describe("Cuenta de Instagram por sede", () => {
  let app: FastifyInstance;
  let gym2: SegundoGimnasio;
  let adminToken: string;
  let branchId: number;

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    gym2 = await seedSecondTenant(app);
    adminToken = await getAuthToken(app, ADMIN_EMAIL, ADMIN_PASSWORD);
    const [branch] = await app.db
      .select({ id: schema.branches.id })
      .from(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, CTX_UNO),
          eq(schema.branches.isActive, true),
        ),
      )
      .limit(1);
    expect(branch, "el gimnasio 1 no tiene sedes activas").toBeDefined();
    branchId = branch.id;
  });

  // `cleanAllTestData` no limpia `branches`: se devuelve la columna a NULL.
  afterEach(async () => {
    await app.db
      .update(schema.branches)
      .set({ instagramHandle: null })
      .where(tenantWhere(schema.branches, CTX_UNO));
  });

  afterAll(async () => {
    await cleanAllTestData(app);
    await limpiarSegundoGimnasio(app);
    await app.close();
  });

  // ── Ayudas ─────────────────────────────────────────────────────────────────

  async function staffToken(role: string): Promise<string> {
    staffSeq += 1;
    const email = `staff-instagram-${role}-${staffSeq}-${Date.now().toString(36)}@test.com`;
    await createStaffUser(app, {
      email,
      password: STAFF_PASSWORD,
      firstName: "Staff",
      lastName: `Instagram${staffSeq}`,
      role,
      branchId,
    });
    return getAuthToken(app, email, STAFF_PASSWORD);
  }

  async function listar(token: string) {
    return app.inject({
      method: "GET",
      url: "/api/admin/share/instagram",
      headers: { authorization: `Bearer ${token}` },
    });
  }

  async function guardar(
    token: string | null,
    id: number,
    payload: Record<string, unknown>,
  ) {
    return app.inject({
      method: "PUT",
      url: `/api/admin/share/instagram/${id}`,
      ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}),
      payload,
    });
  }

  async function handleEnBase(
    ctx: TenantContext,
    id: number,
  ): Promise<string | null> {
    const [row] = await app.db
      .select({ handle: schema.branches.instagramHandle })
      .from(schema.branches)
      .where(and(tenantWhere(schema.branches, ctx), eq(schema.branches.id, id)))
      .limit(1);
    expect(row, `la sede ${id} no existe`).toBeDefined();
    return row.handle;
  }

  async function ponerHandle(
    ctx: TenantContext,
    id: number,
    handle: string,
  ): Promise<void> {
    await app.db
      .update(schema.branches)
      .set({ instagramHandle: handle })
      .where(
        and(tenantWhere(schema.branches, ctx), eq(schema.branches.id, id)),
      );
  }

  // ── Acceso ─────────────────────────────────────────────────────────────────

  it("sin token: 401 en las dos rutas", async () => {
    const get = await app.inject({
      method: "GET",
      url: "/api/admin/share/instagram",
    });
    expect(get.statusCode).toBe(401);
    const put = await guardar(null, branchId, { handle: "eltemplomdp" });
    expect(put.statusCode).toBe(401);
    expect(await handleEnBase(CTX_UNO, branchId)).toBeNull();
  });

  it("un alumno recibe 403 en las dos rutas y no cambia nada", async () => {
    const member = await createTestMember(app, { branchId });
    const get = await listar(member.token);
    expect(get.statusCode).toBe(403);
    const put = await guardar(member.token, branchId, { handle: "alumno" });
    expect(put.statusCode).toBe(403);
    expect(await handleEnBase(CTX_UNO, branchId)).toBeNull();
  });

  it("un profe (coach) recibe 403 en las dos rutas y no cambia nada", async () => {
    const token = await staffToken("coach");
    const get = await listar(token);
    expect(get.statusCode).toBe(403);
    expect((get.json() as ErrorBody).error).toBe("Acceso denegado");
    const put = await guardar(token, branchId, { handle: "profe" });
    expect(put.statusCode).toBe(403);
    expect(await handleEnBase(CTX_UNO, branchId)).toBeNull();
  });

  // ── Lectura ────────────────────────────────────────────────────────────────

  it("el admin lista las sedes activas del gimnasio con las cinco claves", async () => {
    const res = await listar(adminToken);
    expect(res.statusCode, res.body).toBe(200);
    const { branches } = res.json() as ListBody;
    expect(branches.length).toBeGreaterThan(0);
    const activas = await app.db
      .select({ id: schema.branches.id })
      .from(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, CTX_UNO),
          eq(schema.branches.isActive, true),
        ),
      );
    expect(branches.map((b) => b.branchId).sort((a, b) => a - b)).toEqual(
      activas.map((a) => a.id).sort((a, b) => a - b),
    );
    for (const b of branches) {
      expect(Object.keys(b).sort()).toEqual(
        ["address", "branchId", "instagramHandle", "isVirtual", "name"].sort(),
      );
      expect(b.instagramHandle).toBeNull();
    }
  });

  it("la lista no trae sedes de otro gimnasio", async () => {
    const res = await listar(adminToken);
    const { branches } = res.json() as ListBody;
    expect(branches.map((b) => b.branchId)).not.toContain(gym2.branchId);
  });

  // ── Escritura ──────────────────────────────────────────────────────────────

  it("el admin guarda la cuenta y el GET siguiente la muestra", async () => {
    const res = await guardar(adminToken, branchId, { handle: "eltemplomdp" });
    expect(res.statusCode, res.body).toBe(200);
    const body = res.json() as BranchRow;
    expect(body.branchId).toBe(branchId);
    expect(body.instagramHandle).toBe("eltemplomdp");
    expect(await handleEnBase(CTX_UNO, branchId)).toBe("eltemplomdp");

    const lista = (await listar(adminToken)).json() as ListBody;
    const fila = lista.branches.find((b) => b.branchId === branchId);
    expect(fila?.instagramHandle).toBe("eltemplomdp");
  });

  it("el dueño también puede guardarla", async () => {
    const token = await staffToken("owner");
    const res = await guardar(token, branchId, { handle: "duenio.templo" });
    expect(res.statusCode, res.body).toBe(200);
    expect(await handleEnBase(CTX_UNO, branchId)).toBe("duenio.templo");
  });

  it("con arroba adelante se guarda sin arroba", async () => {
    const res = await guardar(adminToken, branchId, { handle: "@eltemplomdp" });
    expect(res.statusCode, res.body).toBe(200);
    expect((res.json() as BranchRow).instagramHandle).toBe("eltemplomdp");
    expect(await handleEnBase(CTX_UNO, branchId)).toBe("eltemplomdp");
  });

  it("recorta espacios y no cambia las mayúsculas", async () => {
    const res = await guardar(adminToken, branchId, {
      handle: "  @El.Templo_BCN ",
    });
    expect(res.statusCode, res.body).toBe(200);
    expect(await handleEnBase(CTX_UNO, branchId)).toBe("El.Templo_BCN");
  });

  it("con null borra la cuenta", async () => {
    await ponerHandle(CTX_UNO, branchId, "vieja");
    const res = await guardar(adminToken, branchId, { handle: null });
    expect(res.statusCode, res.body).toBe(200);
    expect((res.json() as BranchRow).instagramHandle).toBeNull();
    expect(await handleEnBase(CTX_UNO, branchId)).toBeNull();
  });

  it("con texto vacío borra la cuenta", async () => {
    await ponerHandle(CTX_UNO, branchId, "vieja");
    const res = await guardar(adminToken, branchId, { handle: "   " });
    expect(res.statusCode, res.body).toBe(200);
    expect(await handleEnBase(CTX_UNO, branchId)).toBeNull();
  });

  it("una cuenta con formato inválido da 400 y la columna no cambia", async () => {
    await ponerHandle(CTX_UNO, branchId, "vigente");
    const invalidas = [
      "el templo",
      "a/b",
      "@@doble",
      "instagram.com/eltemplomdp",
      "a".repeat(31),
      "a".repeat(32),
    ];
    for (const handle of invalidas) {
      const res = await guardar(adminToken, branchId, { handle });
      expect(res.statusCode, `handle ${handle}: ${res.body}`).toBe(400);
      expect(await handleEnBase(CTX_UNO, branchId)).toBe("vigente");
    }
  });

  it("un body sin handle da 400", async () => {
    const res = await guardar(adminToken, branchId, {});
    expect(res.statusCode).toBe(400);
    expect(await handleEnBase(CTX_UNO, branchId)).toBeNull();
  });

  it("una sede que no existe da 404", async () => {
    const [rows] = (await app.dbPool.query(
      "SELECT MAX(id) AS maxId FROM branches",
    )) as [RowDataPacket[], unknown];
    const inexistente = Number(rows[0].maxId) + 1000;
    const res = await guardar(adminToken, inexistente, { handle: "nadie" });
    expect(res.statusCode, res.body).toBe(404);
  });

  // ── Aislamiento entre gimnasios ────────────────────────────────────────────

  it("el admin del gimnasio 2 no ve las sedes del gimnasio 1", async () => {
    await ponerHandle(CTX_UNO, branchId, "gimnasio.uno");
    const res = await listar(gym2.adminToken);
    expect(res.statusCode, res.body).toBe(200);
    const { branches } = res.json() as ListBody;
    expect(branches.map((b) => b.branchId)).toContain(gym2.branchId);
    expect(branches.map((b) => b.branchId)).not.toContain(branchId);
    expect(branches.every((b) => b.instagramHandle !== "gimnasio.uno")).toBe(
      true,
    );
  });

  it("el admin del gimnasio 2 recibe 404 sobre una sede del gimnasio 1 y no la cambia", async () => {
    await ponerHandle(CTX_UNO, branchId, "gimnasio.uno");
    const res = await guardar(gym2.adminToken, branchId, { handle: "intruso" });
    expect(res.statusCode, res.body).toBe(404);
    expect(await handleEnBase(CTX_UNO, branchId)).toBe("gimnasio.uno");
  });

  it("el admin del gimnasio 1 recibe 404 sobre una sede del gimnasio 2 y no la cambia", async () => {
    const res = await guardar(adminToken, gym2.branchId, { handle: "intruso" });
    expect(res.statusCode, res.body).toBe(404);
    expect(await handleEnBase(CTX_DOS, gym2.branchId)).toBeNull();
  });

  it("el admin del gimnasio 2 guarda la cuenta de su propia sede", async () => {
    const res = await guardar(gym2.adminToken, gym2.branchId, {
      handle: "gimnasio.dos",
    });
    expect(res.statusCode, res.body).toBe(200);
    expect(await handleEnBase(CTX_DOS, gym2.branchId)).toBe("gimnasio.dos");
    expect(await handleEnBase(CTX_UNO, branchId)).toBeNull();
  });

  it("un campo extra (tenantId) no cambia otra sede ni el gimnasio", async () => {
    const res = await guardar(adminToken, branchId, {
      handle: "eltemplomdp",
      tenantId: TENANT_DOS,
      branchId: gym2.branchId,
    });
    // Fastify quita lo que el schema no declara (200) o lo rechaza (400): en
    // ningún caso el campo extra mueve otra sede.
    expect([200, 400]).toContain(res.statusCode);
    expect(await handleEnBase(CTX_DOS, gym2.branchId)).toBeNull();
    if (res.statusCode === 200) {
      expect(await handleEnBase(CTX_UNO, branchId)).toBe("eltemplomdp");
    }
  });
});
