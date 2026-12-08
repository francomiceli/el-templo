/**
 * Aura que da el gimnasio (2026-12-08) — integración desde las rutas:
 *   POST /api/admin/aura/grants
 *   GET  /api/admin/aura/grants
 *   POST /api/admin/aura/grants/:batchKey/void
 *
 * Alumnos activos = suscripción vigente no trial (`seedMemberWithPlan`). Ningún
 * id de `users` hardcodeado; el nombre del gimnasio se lee de la base. Corre en CI.
 */
import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import { and, eq, inArray } from "drizzle-orm";
import {
  createTestApp,
  cleanAllTestData,
  createStaffUser,
  getAuthToken,
} from "../helpers";
import * as schema from "../../src/db/schema";
import { tenantWhere } from "../../src/modules/shared/tenant";
import { loadGymName } from "../../src/modules/accionables/settings";
import {
  GRANT_REFERENCE,
  grantLedgerText,
} from "../../src/modules/aura/grant-rules";
import {
  TENANT_DOS,
  limpiarSegundoGimnasio,
  seedSecondTenant,
  type SegundoGimnasio,
} from "../fixtures/second-tenant";
import {
  GIFT_CTX,
  cleanupGiftClasses,
  earnedOf,
  ledgerSum,
  seedGiftClass,
  seedGiftPlan,
  seedMember,
  seedMemberWithPlan,
  type GiftClass,
  type GiftPerson,
} from "./_gift-fixtures";

const ADMIN_EMAIL = "admin@test.com";
const ADMIN_PASSWORD = "adminpass123";
const STAFF_PASSWORD = "staff-pass-grant";
const MEMBER_PASSWORD = "pass123456";

interface ErrorBody {
  error: string;
  message: string;
  code?: string;
  memberIds?: number[];
}

interface CreateBody {
  batchKey: string;
  count: number;
  amount: number;
}

interface ListBody {
  items: Array<{
    batchKey: string;
    createdAt: string;
    amount: number;
    reason: string;
    grantedBy: { id: number; name: string } | null;
    recipients: Array<{
      grantId: number;
      userId: number;
      name: string;
      status: "vigente" | "anulado";
    }>;
  }>;
}

interface MovementsBody {
  movements: Array<{ label: string; amount: number }>;
}

let staffSeq = 0;

describe("Aura que da el gimnasio", () => {
  let app: FastifyInstance;
  let gym2: SegundoGimnasio;
  let cls: GiftClass;
  const clases: GiftClass[] = [];
  let planId: number;
  let adminToken: string;
  let gymName: string;

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    gym2 = await seedSecondTenant(app);
    cls = await seedGiftClass(app);
    clases.push(cls);
    planId = await seedGiftPlan(app);
    adminToken = await getAuthToken(app, ADMIN_EMAIL, ADMIN_PASSWORD);
    gymName = await loadGymName(app.db, GIFT_CTX);
  });

  afterAll(async () => {
    await cleanAllTestData(app);
    await limpiarSegundoGimnasio(app);
    await cleanupGiftClasses(app, clases);
    await app.close();
  });

  // ── Siembra ────────────────────────────────────────────────────────────────

  async function activo(): Promise<GiftPerson> {
    return seedMemberWithPlan(app, {
      branchId: cls.branchId,
      planId,
      today: cls.today,
    });
  }

  async function staffToken(role: string): Promise<string> {
    staffSeq += 1;
    const email = `staff-grant-${role}-${staffSeq}-${Date.now().toString(36)}@test.com`;
    await createStaffUser(app, {
      email,
      password: STAFF_PASSWORD,
      firstName: "Staff",
      lastName: `Grant${staffSeq}`,
      role,
      branchId: cls.branchId,
    });
    return getAuthToken(app, email, STAFF_PASSWORD);
  }

  async function dar(
    token: string,
    payload: Record<string, unknown>,
  ): Promise<{ status: number; body: CreateBody & ErrorBody }> {
    const res = await app.inject({
      method: "POST",
      url: "/api/admin/aura/grants",
      headers: { authorization: `Bearer ${token}` },
      payload,
    });
    return { status: res.statusCode, body: res.json() };
  }

  async function listar(token: string): Promise<ListBody["items"]> {
    const res = await app.inject({
      method: "GET",
      url: "/api/admin/aura/grants",
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode, res.body).toBe(200);
    return (res.json() as ListBody).items;
  }

  async function anular(
    token: string,
    batchKey: string,
    payload?: Record<string, unknown>,
  ): Promise<{ status: number; body: ErrorBody | null }> {
    const res = await app.inject({
      method: "POST",
      url: `/api/admin/aura/grants/${batchKey}/void`,
      headers: { authorization: `Bearer ${token}` },
      ...(payload !== undefined ? { payload } : {}),
    });
    return {
      status: res.statusCode,
      body: res.body ? (res.json() as ErrorBody) : null,
    };
  }

  async function filasDeGrants(batchKey: string) {
    return app.db
      .select()
      .from(schema.auraGrants)
      .where(
        and(
          tenantWhere(schema.auraGrants, GIFT_CTX),
          eq(schema.auraGrants.batchKey, batchKey),
        ),
      );
  }

  async function libro(userId: number) {
    return app.db
      .select({
        amount: schema.auraTransactions.amount,
        sourceType: schema.auraTransactions.sourceType,
        referenceType: schema.auraTransactions.referenceType,
        referenceId: schema.auraTransactions.referenceId,
        description: schema.auraTransactions.description,
      })
      .from(schema.auraTransactions)
      .where(
        and(
          tenantWhere(schema.auraTransactions, GIFT_CTX),
          eq(schema.auraTransactions.userId, userId),
        ),
      )
      .orderBy(schema.auraTransactions.id);
  }

  // ── Dar ────────────────────────────────────────────────────────────────────

  it("da Aura a dos alumnos activos: filas, libro con descripción y saldo", async () => {
    const [a, b] = [await activo(), await activo()];
    const res = await dar(adminToken, {
      memberIds: [a.id, b.id],
      amount: 20,
      reason: "  Ganó el   desafío  ",
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.count).toBe(2);
    expect(res.body.amount).toBe(20);

    const filas = await filasDeGrants(res.body.batchKey);
    expect(filas).toHaveLength(2);
    for (const fila of filas) {
      expect(fila.amount).toBe(20);
      expect(fila.reason).toBe("Ganó el desafío");
      expect(fila.status).toBe("vigente");
      expect(fila.grantedByUserId).not.toBeNull();
    }

    for (const persona of [a, b]) {
      const grant = filas.find((f) => f.userId === persona.id);
      expect(grant).toBeDefined();
      const rows = await libro(persona.id);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        amount: 20,
        sourceType: "manual_adjustment",
        referenceType: GRANT_REFERENCE.grant,
        referenceId: grant?.id,
        description: grantLedgerText(gymName, "Ganó el desafío"),
      });
      expect(await earnedOf(app, persona.id)).toBe(20);
    }
  });

  it("ids repetidos en la lista se dan una sola vez", async () => {
    const a = await activo();
    const res = await dar(adminToken, {
      memberIds: [a.id, a.id],
      amount: 5,
      reason: "Por venir siempre",
    });
    expect(res.status).toBe(201);
    expect(res.body.count).toBe(1);
    expect(await filasDeGrants(res.body.batchKey)).toHaveLength(1);
  });

  it("un alumno inactivo en la lista da 400 con código y no escribe nada", async () => {
    const a = await activo();
    const inactivo = await seedMember(app, {
      branchId: cls.branchId,
      status: "activo",
    });
    const res = await dar(adminToken, {
      memberIds: [a.id, inactivo.id],
      amount: 10,
      reason: "Motivo válido",
    });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("AURA_GRANT_ALUMNOS_INVALIDOS");
    expect(res.body.memberIds).toEqual([inactivo.id]);

    const grants = await app.db
      .select()
      .from(schema.auraGrants)
      .where(
        and(
          tenantWhere(schema.auraGrants, GIFT_CTX),
          inArray(schema.auraGrants.userId, [a.id, inactivo.id]),
        ),
      );
    expect(grants).toHaveLength(0);
    expect(await ledgerSum(app, a.id)).toBe(0);
  });

  it("un alumno de otro gimnasio se rechaza como inválido", async () => {
    const res = await dar(adminToken, {
      memberIds: [gym2.socios[0].id],
      amount: 10,
      reason: "Motivo válido",
    });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("AURA_GRANT_ALUMNOS_INVALIDOS");
  });

  it("el staff no es alumno: no se le puede dar", async () => {
    staffSeq += 1;
    const staffId = await createStaffUser(app, {
      email: `staff-grant-self-${staffSeq}-${Date.now().toString(36)}@test.com`,
      password: STAFF_PASSWORD,
      firstName: "Staff",
      lastName: "Propio",
      role: "coach",
      branchId: cls.branchId,
    });
    const res = await dar(adminToken, {
      memberIds: [staffId],
      amount: 10,
      reason: "Motivo válido",
    });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("AURA_GRANT_ALUMNOS_INVALIDOS");
  });

  it.each([
    ["lista vacía", { memberIds: [], amount: 5, reason: "Motivo válido" }],
    ["cantidad 0", { memberIds: [1], amount: 0, reason: "Motivo válido" }],
    [
      "cantidad decimal",
      { memberIds: [1], amount: 1.5, reason: "Motivo válido" },
    ],
    [
      "cantidad enorme",
      { memberIds: [1], amount: 10001, reason: "Motivo válido" },
    ],
    ["motivo vacío", { memberIds: [1], amount: 5, reason: "" }],
    ["motivo de espacios", { memberIds: [1], amount: 5, reason: "     " }],
    ["motivo corto", { memberIds: [1], amount: 5, reason: "ab" }],
    ["motivo largo", { memberIds: [1], amount: 5, reason: "x".repeat(151) }],
    ["sin motivo", { memberIds: [1], amount: 5 }],
  ])("valida el cuerpo: %s da 400", async (_nombre, payload) => {
    const res = await dar(adminToken, payload);
    expect(res.status).toBe(400);
  });

  // ── Permisos ───────────────────────────────────────────────────────────────

  it.each(["coach", "admin_sede", "recepcion"])(
    "el rol %s recibe 403 en las tres rutas",
    async (role) => {
      const token = await staffToken(role);
      const batch = "00000000-0000-4000-8000-000000000000";
      const post = await dar(token, {
        memberIds: [1],
        amount: 5,
        reason: "Motivo válido",
      });
      expect(post.status).toBe(403);
      const get = await app.inject({
        method: "GET",
        url: "/api/admin/aura/grants",
        headers: { authorization: `Bearer ${token}` },
      });
      expect(get.statusCode).toBe(403);
      expect((await anular(token, batch)).status).toBe(403);
    },
  );

  it("sin token responde 401", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/admin/aura/grants",
    });
    expect(res.statusCode).toBe(401);
  });

  // ── Historial ──────────────────────────────────────────────────────────────

  it("el historial lista la entrega con sus alumnos y quién la dio", async () => {
    const [a, b] = [await activo(), await activo()];
    const creada = await dar(adminToken, {
      memberIds: [a.id, b.id],
      amount: 15,
      reason: "Aguante",
    });
    expect(creada.status).toBe(201);
    const items = await listar(adminToken);
    expect(items).toHaveLength(1);
    const item = items[0];
    expect(item.batchKey).toBe(creada.body.batchKey);
    expect(item.amount).toBe(15);
    expect(item.reason).toBe("Aguante");
    expect(item.grantedBy?.name).toBeTruthy();
    expect(item.recipients.map((r) => r.userId).sort()).toEqual(
      [a.id, b.id].sort(),
    );
    expect(item.recipients.every((r) => r.status === "vigente")).toBe(true);
    expect(item.recipients.every((r) => r.name.length > 0)).toBe(true);
  });

  it("el historial va de la más nueva a la más vieja", async () => {
    const a = await activo();
    const primera = await dar(adminToken, {
      memberIds: [a.id],
      amount: 1,
      reason: "Primera entrega",
    });
    const segunda = await dar(adminToken, {
      memberIds: [a.id],
      amount: 2,
      reason: "Segunda entrega",
    });
    const items = await listar(adminToken);
    expect(items.map((i) => i.batchKey)).toEqual([
      segunda.body.batchKey,
      primera.body.batchKey,
    ]);
  });

  // ── Anular ─────────────────────────────────────────────────────────────────

  it("anular todo: libro negativo, estado anulado y saldo de vuelta", async () => {
    const [a, b] = [await activo(), await activo()];
    const creada = await dar(adminToken, {
      memberIds: [a.id, b.id],
      amount: 30,
      reason: "Por error de cuenta",
    });
    const res = await anular(adminToken, creada.body.batchKey);
    expect(res.status).toBe(204);

    const filas = await filasDeGrants(creada.body.batchKey);
    expect(filas.every((f) => f.status === "anulado")).toBe(true);
    expect(filas.every((f) => f.voidedByUserId !== null)).toBe(true);
    expect(filas.every((f) => f.voidedAt !== null)).toBe(true);

    for (const persona of [a, b]) {
      const rows = await libro(persona.id);
      expect(rows).toHaveLength(2);
      expect(rows[1]).toMatchObject({
        amount: -30,
        sourceType: "manual_adjustment",
        referenceType: GRANT_REFERENCE.void,
        description: `Se anuló Aura de ${gymName}`,
      });
      expect(await ledgerSum(app, persona.id)).toBe(0);
      expect(await earnedOf(app, persona.id)).toBe(0);
    }
    const items = await listar(adminToken);
    expect(items[0].recipients.every((r) => r.status === "anulado")).toBe(true);
  });

  it("anular un subconjunto deja a los demás vigentes", async () => {
    const [a, b] = [await activo(), await activo()];
    const creada = await dar(adminToken, {
      memberIds: [a.id, b.id],
      amount: 10,
      reason: "Para los dos",
    });
    const res = await anular(adminToken, creada.body.batchKey, {
      memberIds: [a.id],
    });
    expect(res.status).toBe(204);
    expect(await earnedOf(app, a.id)).toBe(0);
    expect(await earnedOf(app, b.id)).toBe(10);
    const filas = await filasDeGrants(creada.body.batchKey);
    expect(filas.find((f) => f.userId === a.id)?.status).toBe("anulado");
    expect(filas.find((f) => f.userId === b.id)?.status).toBe("vigente");

    // Lo que queda se puede anular después.
    const resto = await anular(adminToken, creada.body.batchKey);
    expect(resto.status).toBe(204);
    expect(await earnedOf(app, b.id)).toBe(0);
  });

  it("anular dos veces da 409 y no descuenta de más", async () => {
    const a = await activo();
    const creada = await dar(adminToken, {
      memberIds: [a.id],
      amount: 10,
      reason: "Motivo válido",
    });
    expect((await anular(adminToken, creada.body.batchKey)).status).toBe(204);
    const otra = await anular(adminToken, creada.body.batchKey);
    expect(otra.status).toBe(409);
    expect(otra.body?.code).toBe("AURA_GRANT_YA_ANULADA");
    expect(await ledgerSum(app, a.id)).toBe(0);
  });

  it("una entrega que no existe da 404", async () => {
    const res = await anular(
      adminToken,
      "11111111-1111-4111-8111-111111111111",
    );
    expect(res.status).toBe(404);
  });

  it("la entrega de otro gimnasio da 404 y no aparece en el historial", async () => {
    const batchKey = "22222222-2222-4222-8222-222222222222";
    await app.db.insert(schema.auraGrants).values({
      tenantId: TENANT_DOS,
      batchKey,
      userId: gym2.socios[0].id,
      amount: 7,
      reason: "Del otro gimnasio",
    });
    const res = await anular(adminToken, batchKey);
    expect(res.status).toBe(404);
    const items = await listar(adminToken);
    expect(items.find((i) => i.batchKey === batchKey)).toBeUndefined();
  });

  // ── Lo que ve el alumno ────────────────────────────────────────────────────

  it("el alumno ve al gimnasio como quien da, nunca al staff", async () => {
    const a = await activo();
    await dar(adminToken, {
      memberIds: [a.id],
      amount: 20,
      reason: "Gran semana",
    });
    const token = await getAuthToken(app, a.email, MEMBER_PASSWORD);
    const res = await app.inject({
      method: "GET",
      url: "/api/members/aura/movements",
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode, res.body).toBe(200);
    const { movements } = res.json() as MovementsBody;
    expect(movements).toHaveLength(1);
    expect(movements[0].amount).toBe(20);
    expect(movements[0].label).toBe(`${gymName} te dio Aura · Gran semana`);
    expect(JSON.stringify(res.json())).not.toContain("Staff");
  });

  it("la anulación se lee como 'Se anuló Aura de <gimnasio>'", async () => {
    const a = await activo();
    const creada = await dar(adminToken, {
      memberIds: [a.id],
      amount: 20,
      reason: "Gran semana",
    });
    await anular(adminToken, creada.body.batchKey);
    const token = await getAuthToken(app, a.email, MEMBER_PASSWORD);
    const res = await app.inject({
      method: "GET",
      url: "/api/members/aura/movements",
      headers: { authorization: `Bearer ${token}` },
    });
    const { movements } = res.json() as MovementsBody;
    expect(movements.map((m) => m.label)).toContain(
      `Se anuló Aura de ${gymName}`,
    );
  });
});
