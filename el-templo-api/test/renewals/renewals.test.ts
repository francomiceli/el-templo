/**
 * Integration tests — módulo de Renovaciones (2026-09-24, brief Nacho).
 *
 * Endpoints:
 *   GET   /api/admin/renewals
 *   GET   /api/admin/renewals/export
 *   PATCH /api/admin/renewals/:subscriptionId
 *   POST  /api/admin/renewals/:subscriptionId/notes
 *   GET   /api/admin/renewals/reasons
 *   POST  /api/admin/renewals/reasons
 *   PATCH /api/admin/renewals/reasons/:id
 *
 * Cambio de alcance (2026-09-24, mismo día): sin `/templates` — el negocio no
 * manda WhatsApp desde el admin, usa su CRM (Kommo). El listado expone
 * `phoneE164` en su lugar (normalización propia, con unit tests en
 * `test/shared/phone.test.ts`).
 *
 * Convenciones (SPEC §"Tests de integración" + skill de migraciones):
 *   - Nunca hardcodear el id de `admin@test.com` — se resuelve desde la DB.
 *   - Fechas SIEMPRE relativas a hoy (`todayStr`/`dateOffsetStr`), nunca
 *     fijas al calendario.
 *   - Queries directas del test a tablas con tenant llevan
 *     `tenantWhere(tabla, TEMPLO_CTX)`.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import type { FastifyInstance } from "fastify";
import { eq, and } from "drizzle-orm";
import { Workbook, type CellValue, type Worksheet } from "exceljs";
import {
  createTestApp,
  cleanAllTestData,
  createStaffUser,
  getAuthToken,
  todayStr,
  dateOffsetStr,
} from "../helpers";
import * as schema from "../../src/db/schema";
import type { RenewalRow } from "../../src/modules/renewals/types";
import {
  tenantWhere,
  type TenantContext,
} from "../../src/modules/shared/tenant";
import {
  TENANT_TEMPLO,
  seedSecondTenant,
  limpiarSegundoGimnasio,
} from "../fixtures/second-tenant";

const BASE = "/api/admin/renewals";
const TEMPLO_CTX: TenantContext = { tenantId: TENANT_TEMPLO };

describe("Renewals API (módulo de Renovaciones)", () => {
  let app: FastifyInstance;
  let adminToken: string; // admin@test.com, rol owner (ADMIN_ROLES)
  let adminUserId: number;
  let branchAId: number;
  let branchBId: number;

  let planPresencialId: number; // durationDays 30, "Foundation"
  let planFlexId: number; // durationDays 30, "Flex" — para el cambio de plan
  let planOnlineId: number; // planCategory online_regular
  let planClaseUnicaId: number; // durationDays 5 (< 7, excluida)
  let planAuraId: number; // planCategory especial ("Actividades con Aura")

  let memberSeq = 0;

  beforeAll(async () => {
    app = await createTestApp();

    const [existingA] = await app.db
      .select({ id: schema.branches.id })
      .from(schema.branches)
      .where(eq(schema.branches.code, "TEST"));
    branchAId = existingA.id;

    await app.db
      .insert(schema.branches)
      .values({
        name: "Sede Renovaciones B",
        code: "RENB",
        country: "AR",
        isActive: true,
        timezone: "America/Argentina/Buenos_Aires",
        isVirtual: false,
      })
      .onDuplicateKeyUpdate({ set: { name: "Sede Renovaciones B" } });
    const [b] = await app.db
      .select({ id: schema.branches.id })
      .from(schema.branches)
      .where(eq(schema.branches.code, "RENB"));
    branchBId = b.id;

    const [adminRow] = await app.db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(
        and(
          tenantWhere(schema.users, TEMPLO_CTX),
          eq(schema.users.email, "admin@test.com"),
        ),
      );
    adminUserId = adminRow.id;
    adminToken = await getAuthToken(app, "admin@test.com", "adminpass123");
  });

  afterAll(async () => {
    await limpiarSegundoGimnasio(app);
    await app.close();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);

    planPresencialId = await insertPlan("Foundation", "presencial", 30);
    planFlexId = await insertPlan("Flex", "presencial", 30);
    planOnlineId = await insertPlan("Online Regular", "online_regular", 30);
    planClaseUnicaId = await insertPlan("Clase Suelta", "presencial", 5);
    planAuraId = await insertPlan("Actividades con Aura", "especial", 30);
  });

  // ─── Helpers ────────────────────────────────────────────────────────────

  async function insertPlan(
    name: string,
    planCategory: "presencial" | "online_regular" | "especial",
    durationDays: number,
  ): Promise<number> {
    const [result] = await app.db.insert(schema.subscriptionPlans).values({
      tenantId: TENANT_TEMPLO,
      name: `${name} ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      planTier: "flex",
      bookingMode: "flexible",
      planCategory,
      priceRegular: 15000,
      priceZero: 10000,
      durationDays,
      classesPerWeek: 3,
      country: "AR",
      currency: "ARS",
    });
    return (result as unknown as { insertId: number }).insertId;
  }

  async function insertMember(branchId = branchAId): Promise<number> {
    memberSeq += 1;
    const [result] = await app.db.insert(schema.users).values({
      tenantId: TENANT_TEMPLO,
      email: `renov-m${memberSeq}-${Date.now()}@test.com`,
      passwordHash: "x",
      firstName: "Socio",
      lastName: `Renov${memberSeq}`,
      branchId,
      role: "member",
    });
    return (result as unknown as { insertId: number }).insertId;
  }

  async function insertSub(opts: {
    userId: number;
    planId: number;
    branchId?: number;
    status?:
      | "active"
      | "paused"
      | "cancelled"
      | "expired"
      | "completed"
      | "changed"
      | "scheduled";
    startDate: string;
    endDate: string | null;
    pauseEndDate?: string | null;
    /** Cuándo se registró la sub (default: ahora, como en la DB). */
    createdAt?: Date;
  }): Promise<number> {
    const [result] = await app.db.insert(schema.subscriptions).values({
      tenantId: TENANT_TEMPLO,
      userId: opts.userId,
      planId: opts.planId,
      branchId: opts.branchId ?? branchAId,
      status: opts.status ?? "active",
      startDate: opts.startDate,
      endDate: opts.endDate,
      pauseEndDate: opts.pauseEndDate ?? null,
      ...(opts.createdAt ? { createdAt: opts.createdAt } : {}),
      pricePaid: 15000,
      currency: "ARS",
      priceTypeApplied: "regular",
    });
    return (result as unknown as { insertId: number }).insertId;
  }

  function listUrl(
    dateFrom: string,
    dateTo: string,
    branchId?: number,
    activityType?: string,
  ): string {
    const params = new URLSearchParams({ dateFrom, dateTo });
    if (branchId !== undefined) params.set("branchId", String(branchId));
    if (activityType !== undefined) params.set("activityType", activityType);
    return `${BASE}?${params.toString()}`;
  }

  async function getList(
    token: string,
    dateFrom: string,
    dateTo: string,
    branchId?: number,
    activityType?: string,
  ) {
    const res = await app.inject({
      method: "GET",
      url: listUrl(dateFrom, dateTo, branchId, activityType),
      headers: { Authorization: `Bearer ${token}` },
    });
    return { statusCode: res.statusCode, body: JSON.parse(res.body) };
  }

  /** "Nombre Apellido" del admin de los tests, leído de la DB (sin hardcodear). */
  async function adminDisplayName(): Promise<string> {
    const [u] = await app.db
      .select({
        firstName: schema.users.firstName,
        lastName: schema.users.lastName,
      })
      .from(schema.users)
      .where(
        and(
          tenantWhere(schema.users, TEMPLO_CTX),
          eq(schema.users.id, adminUserId),
        ),
      )
      .limit(1);
    return [u.firstName, u.lastName].filter(Boolean).join(" ");
  }

  function findRow(
    body: { rows: RenewalRow[] },
    subId: number,
  ): RenewalRow | undefined {
    return body.rows.find((r) => r.subscriptionId === subId);
  }

  // ─── Derivación de estado ───────────────────────────────────────────────

  describe("GET /api/admin/renewals — derivación de estado", () => {
    it("renovó ANTES de vencer (programada) → renovo, con el plan nuevo correcto", async () => {
      const userId = await insertMember();
      const endDate = todayStr();
      const subId = await insertSub({
        userId,
        planId: planPresencialId,
        startDate: dateOffsetStr(-30),
        endDate,
        status: "active",
      });
      // La programada arranca ANTES del vencimiento (renovación anticipada,
      // sin piso — SPEC línea 30).
      await insertSub({
        userId,
        planId: planFlexId,
        startDate: dateOffsetStr(-1),
        endDate: dateOffsetStr(29),
        status: "scheduled",
      });

      const { statusCode, body } = await getList(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      expect(statusCode).toBe(200);
      const row = findRow(body, subId);
      expect(row?.status).toBe("renovo");
      expect(row?.newPlanId).toBe(planFlexId);
      expect(row?.newPlanName).toContain("Flex");
    });

    it("renovó DENTRO de la ventana (+5 días) → renovo", async () => {
      const userId = await insertMember();
      const endDate = dateOffsetStr(-2);
      const subId = await insertSub({
        userId,
        planId: planPresencialId,
        startDate: dateOffsetStr(-32),
        endDate,
        status: "expired",
      });
      await insertSub({
        userId,
        planId: planPresencialId,
        // end + 5 días exactos → todavía cuenta como renovó.
        startDate: dateOffsetStr(3),
        endDate: dateOffsetStr(33),
        status: "active",
      });

      const { body } = await getList(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      const row = findRow(body, subId);
      expect(row?.status).toBe("renovo");
    });

    it("renovó FUERA de la ventana (+6 días) → volvio_tarde", async () => {
      const userId = await insertMember();
      const endDate = dateOffsetStr(-7);
      const subId = await insertSub({
        userId,
        planId: planPresencialId,
        startDate: dateOffsetStr(-37),
        endDate,
        status: "expired",
      });
      // Registrada Y arrancando en end + 6 días.
      await insertSub({
        userId,
        planId: planPresencialId,
        startDate: dateOffsetStr(-1),
        endDate: dateOffsetStr(29),
        status: "active",
        createdAt: new Date(`${dateOffsetStr(-1)}T15:00:00Z`),
      });

      const { body } = await getList(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      const row = findRow(body, subId);
      expect(row?.status).toBe("volvio_tarde");
    });

    it("renovó ANTES de vencer con inicio diferido (+6 días) → renovo (cuenta el registro)", async () => {
      const userId = await insertMember();
      const endDate = todayStr();
      const subId = await insertSub({
        userId,
        planId: planPresencialId,
        startDate: dateOffsetStr(-30),
        endDate,
      });
      // Caso real del Excel 22-28/09: renueva 2 días antes, arranca 6 días después.
      await insertSub({
        userId,
        planId: planPresencialId,
        startDate: dateOffsetStr(6),
        endDate: dateOffsetStr(36),
        status: "scheduled",
        createdAt: new Date(`${dateOffsetStr(-2)}T15:00:00Z`),
      });

      const { body } = await getList(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      expect(findRow(body, subId)?.status).toBe("renovo");
    });

    it("cambio de sede SÍ cuenta como renovación", async () => {
      const userId = await insertMember(branchAId);
      const endDate = todayStr();
      const subId = await insertSub({
        userId,
        planId: planPresencialId,
        branchId: branchAId,
        startDate: dateOffsetStr(-30),
        endDate,
      });
      await insertSub({
        userId,
        planId: planPresencialId,
        branchId: branchBId, // otra sede
        startDate: dateOffsetStr(1),
        endDate: dateOffsetStr(31),
        status: "active",
      });

      const { body } = await getList(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      const row = findRow(body, subId);
      expect(row?.status).toBe("renovo");
    });

    it("sub siguiente CANCELLED no cuenta", async () => {
      const userId = await insertMember();
      const endDate = todayStr();
      const subId = await insertSub({
        userId,
        planId: planPresencialId,
        startDate: dateOffsetStr(-30),
        endDate,
      });
      await insertSub({
        userId,
        planId: planPresencialId,
        startDate: dateOffsetStr(1),
        endDate: dateOffsetStr(31),
        status: "cancelled",
      });

      const { body } = await getList(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      const row = findRow(body, subId);
      expect(row?.status).toBe("en_proceso");
    });

    it("comprar una CLASE ÚNICA/SUELTA después de vencer NO cuenta como renovación", async () => {
      const userId = await insertMember();
      const subId = await insertSub({
        userId,
        planId: planPresencialId,
        startDate: dateOffsetStr(-30),
        endDate: todayStr(),
      });
      await insertSub({
        userId,
        planId: planClaseUnicaId,
        startDate: dateOffsetStr(1),
        endDate: dateOffsetStr(6),
      });

      const { body } = await getList(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      const row = findRow(body, subId);
      expect(row?.status).toBe("en_proceso");
      expect(row?.newPlanId).toBeNull();
    });

    it("sub ONLINE no cuenta como renovación de una PRESENCIAL", async () => {
      const userId = await insertMember();
      const endDate = todayStr();
      const subId = await insertSub({
        userId,
        planId: planPresencialId,
        startDate: dateOffsetStr(-30),
        endDate,
      });
      await insertSub({
        userId,
        planId: planOnlineId,
        startDate: dateOffsetStr(1),
        endDate: dateOffsetStr(31),
        status: "active",
      });

      const { body } = await getList(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      const row = findRow(body, subId);
      expect(row?.status).toBe("en_proceso");
    });

    it("pausada → status pausada con pauseEndDate expuesto", async () => {
      const userId = await insertMember();
      const endDate = todayStr();
      const pauseEndDate = dateOffsetStr(10);
      const subId = await insertSub({
        userId,
        planId: planPresencialId,
        startDate: dateOffsetStr(-30),
        endDate,
        status: "paused",
        pauseEndDate,
      });

      const { body } = await getList(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      const row = findRow(body, subId);
      expect(row?.status).toBe("pausada");
      expect(row?.pauseEndDate).toBe(pauseEndDate);
    });

    it("completed incluida; cancelled/changed/scheduled EXCLUIDAS del listado", async () => {
      const uCompleted = await insertMember();
      const endDate = todayStr();
      const subCompleted = await insertSub({
        userId: uCompleted,
        planId: planPresencialId,
        startDate: dateOffsetStr(-30),
        endDate,
        status: "completed",
      });

      const uCancelled = await insertMember();
      const subCancelled = await insertSub({
        userId: uCancelled,
        planId: planPresencialId,
        startDate: dateOffsetStr(-30),
        endDate,
        status: "cancelled",
      });

      const uChanged = await insertMember();
      const subChanged = await insertSub({
        userId: uChanged,
        planId: planPresencialId,
        startDate: dateOffsetStr(-30),
        endDate,
        status: "changed",
      });

      const uScheduled = await insertMember();
      const subScheduled = await insertSub({
        userId: uScheduled,
        planId: planPresencialId,
        startDate: dateOffsetStr(1),
        endDate: dateOffsetStr(31),
        status: "scheduled",
      });

      const { body } = await getList(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      expect(findRow(body, subCompleted)).toBeDefined();
      expect(findRow(body, subCancelled)).toBeUndefined();
      expect(findRow(body, subChanged)).toBeUndefined();
      expect(findRow(body, subScheduled)).toBeUndefined();
    });

    it("plan con duration_days < 7 (clase única/suelta) EXCLUIDO del listado", async () => {
      const userId = await insertMember();
      const subId = await insertSub({
        userId,
        planId: planClaseUnicaId,
        startDate: dateOffsetStr(-5),
        endDate: todayStr(),
      });

      const { body } = await getList(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      expect(findRow(body, subId)).toBeUndefined();
    });

    it("rango de fechas INCLUSIVE en ambos extremos, orden fijo por end_date asc", async () => {
      const dateFrom = dateOffsetStr(-3);
      const dateTo = dateOffsetStr(3);

      const uFrom = await insertMember();
      const subFrom = await insertSub({
        userId: uFrom,
        planId: planPresencialId,
        startDate: dateOffsetStr(-33),
        endDate: dateFrom,
      });
      const uTo = await insertMember();
      const subTo = await insertSub({
        userId: uTo,
        planId: planPresencialId,
        startDate: dateOffsetStr(-27),
        endDate: dateTo,
      });
      const uMid = await insertMember();
      const subMid = await insertSub({
        userId: uMid,
        planId: planPresencialId,
        startDate: dateOffsetStr(-30),
        endDate: todayStr(),
      });
      // Fuera del rango — no debe aparecer.
      const uOutside = await insertMember();
      await insertSub({
        userId: uOutside,
        planId: planPresencialId,
        startDate: dateOffsetStr(-40),
        endDate: dateOffsetStr(-10),
      });

      const { body } = await getList(adminToken, dateFrom, dateTo);
      expect(findRow(body, subFrom)).toBeDefined();
      expect(findRow(body, subTo)).toBeDefined();

      const ids = body.rows.map(
        (r: { subscriptionId: number }) => r.subscriptionId,
      );
      const idxFrom = ids.indexOf(subFrom);
      const idxMid = ids.indexOf(subMid);
      const idxTo = ids.indexOf(subTo);
      expect(idxFrom).toBeLessThan(idxMid);
      expect(idxMid).toBeLessThan(idxTo);
    });
  });

  // ─── Tipo de actividad (membresía vs Actividades con Aura) ──────────────

  describe("GET /api/admin/renewals — activityType", () => {
    /** Un socio con membresía presencial Y pase Aura que vencen en el rango. */
    async function seedMembresiaYAura(): Promise<{
      subMembresia: number;
      subAura: number;
    }> {
      const userId = await insertMember();
      const subMembresia = await insertSub({
        userId,
        planId: planPresencialId,
        startDate: dateOffsetStr(-30),
        endDate: todayStr(),
      });
      const subAura = await insertSub({
        userId,
        planId: planAuraId,
        startDate: dateOffsetStr(-29),
        endDate: dateOffsetStr(1),
      });
      return { subMembresia, subAura };
    }

    it("activityType=membresia excluye el pase Aura (filas Y KPIs)", async () => {
      const { subMembresia, subAura } = await seedMembresiaYAura();

      const { statusCode, body } = await getList(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
        undefined,
        "membresia",
      );
      expect(statusCode).toBe(200);
      expect(findRow(body, subMembresia)).toBeDefined();
      expect(findRow(body, subAura)).toBeUndefined();
      expect(body.kpis.total).toBe(body.rows.length);
      expect(body.kpis.total).toBe(1);
    });

    it("activityType=aura trae SOLO el pase Aura (filas Y KPIs)", async () => {
      const { subMembresia, subAura } = await seedMembresiaYAura();

      const { statusCode, body } = await getList(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
        undefined,
        "aura",
      );
      expect(statusCode).toBe(200);
      expect(findRow(body, subAura)).toBeDefined();
      expect(findRow(body, subMembresia)).toBeUndefined();
      expect(body.kpis.total).toBe(1);
    });

    it("sin activityType trae ambos (compatibilidad)", async () => {
      const { subMembresia, subAura } = await seedMembresiaYAura();

      const { body } = await getList(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      expect(findRow(body, subMembresia)).toBeDefined();
      expect(findRow(body, subAura)).toBeDefined();
      expect(body.kpis.total).toBe(2);
    });

    it("activityType inválido → 400", async () => {
      const { statusCode } = await getList(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
        undefined,
        "yoga",
      );
      expect(statusCode).toBe(400);
    });

    it("un plan ONLINE no cuenta como renovación de un pase Aura", async () => {
      const userId = await insertMember();
      const subAura = await insertSub({
        userId,
        planId: planAuraId,
        startDate: dateOffsetStr(-30),
        endDate: todayStr(),
      });
      await insertSub({
        userId,
        planId: planOnlineId,
        startDate: dateOffsetStr(1),
        endDate: dateOffsetStr(31),
      });

      const { body } = await getList(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      expect(findRow(body, subAura)?.status).toBe("en_proceso");
    });

    it("un pase Aura no cuenta como renovación de un plan ONLINE", async () => {
      const userId = await insertMember();
      const subOnline = await insertSub({
        userId,
        planId: planOnlineId,
        startDate: dateOffsetStr(-30),
        endDate: todayStr(),
      });
      await insertSub({
        userId,
        planId: planAuraId,
        startDate: dateOffsetStr(1),
        endDate: dateOffsetStr(31),
      });

      const { body } = await getList(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      expect(findRow(body, subOnline)?.status).toBe("en_proceso");
    });

    it("un pase Aura nuevo SÍ renueva el pase Aura que vence", async () => {
      const userId = await insertMember();
      const subAura = await insertSub({
        userId,
        planId: planAuraId,
        startDate: dateOffsetStr(-30),
        endDate: todayStr(),
      });
      await insertSub({
        userId,
        planId: planAuraId,
        startDate: dateOffsetStr(1),
        endDate: dateOffsetStr(31),
      });

      const { body } = await getList(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      const row = findRow(body, subAura);
      expect(row?.status).toBe("renovo");
      expect(row?.newPlanId).toBe(planAuraId);
    });
  });

  // ─── KPIs ───────────────────────────────────────────────────────────────

  describe("GET /api/admin/renewals — planes is_trial (prueba de pase especial, promo online, invitaciones)", () => {
    /** Plan is_trial de 7 días (entra en el corte de duración mínima). */
    async function insertTrialPlan(
      category: "especial" | "online_regular",
      specialLine: string | null,
    ): Promise<number> {
      const [result] = await app.db.insert(schema.subscriptionPlans).values({
        tenantId: TENANT_TEMPLO,
        name: `Prueba ${category} ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        planTier: "other",
        bookingMode: "flexible",
        planCategory: category,
        priceRegular: 0,
        priceZero: 0,
        durationDays: 7,
        classesPerWeek: null,
        monthlyClassBudget: 1,
        specialLine,
        isTrial: true,
        country: "AR",
        currency: "ARS",
      });
      return (result as unknown as { insertId: number }).insertId;
    }

    it("la prueba de Yoga (is_trial especial, 7 días) vencida NO aparece, pero el pase Aura normal sí", async () => {
      const trialPlanId = await insertTrialPlan("especial", "Yoga");
      const userId = await insertMember();
      const trialSub = await insertSub({
        userId,
        planId: trialPlanId,
        startDate: dateOffsetStr(-6),
        endDate: todayStr(),
        status: "active",
      });
      const auraSub = await insertSub({
        userId,
        planId: planAuraId,
        startDate: dateOffsetStr(-29),
        endDate: todayStr(),
      });

      const { statusCode, body } = await getList(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      expect(statusCode).toBe(200);
      expect(findRow(body, trialSub)).toBeUndefined();
      expect(findRow(body, auraSub)).toBeDefined();
      expect(body.kpis.total).toBe(body.rows.length);
    });

    it("tampoco aparece filtrando por activityType=aura", async () => {
      const trialPlanId = await insertTrialPlan("especial", "Yoga");
      const userId = await insertMember();
      const trialSub = await insertSub({
        userId,
        planId: trialPlanId,
        startDate: dateOffsetStr(-6),
        endDate: dateOffsetStr(1),
        status: "expired",
      });

      const { body } = await getList(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
        undefined,
        "aura",
      );
      expect(findRow(body, trialSub)).toBeUndefined();
    });

    it("una prueba de Yoga posterior NO cuenta como renovación de un pase Aura que vence", async () => {
      const trialPlanId = await insertTrialPlan("especial", "Yoga");
      const userId = await insertMember();
      const auraSub = await insertSub({
        userId,
        planId: planAuraId,
        startDate: dateOffsetStr(-29),
        endDate: todayStr(),
      });
      await insertSub({
        userId,
        planId: trialPlanId,
        startDate: dateOffsetStr(1),
        endDate: dateOffsetStr(7),
        status: "active",
      });

      const { body } = await getList(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      const row = findRow(body, auraSub);
      expect(row).toBeDefined();
      expect(row?.status).not.toBe("renovo");
      expect(row?.status).not.toBe("volvio_tarde");
      expect(row?.newPlanId).toBeNull();
    });

    it("Fase 194 D-03: la exclusión alcanza a TODO plan is_trial, también el promo online", async () => {
      // Antes de la 194 el promo gratuito online conservaba su comportamiento y
      // aparecía; D-03 generaliza: un is_trial da acceso, nunca membresía.
      const promoPlanId = await insertTrialPlan("online_regular", null);
      const userId = await insertMember();
      const promoSub = await insertSub({
        userId,
        planId: promoPlanId,
        startDate: dateOffsetStr(-6),
        endDate: todayStr(),
        status: "active",
      });

      const { body } = await getList(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      expect(findRow(body, promoSub)).toBeUndefined();
    });
  });

  describe("GET /api/admin/renewals — KPIs y distribución de plan", () => {
    it("cuenta renovo/volvioTarde/noRenovo/pausada/enProceso, renewalRate y newPlanDistribution", async () => {
      const endDate = todayStr();

      // 1) renovo (mismo plan)
      const u1 = await insertMember();
      const s1 = await insertSub({
        userId: u1,
        planId: planPresencialId,
        startDate: dateOffsetStr(-30),
        endDate,
      });
      await insertSub({
        userId: u1,
        planId: planPresencialId,
        startDate: dateOffsetStr(1),
        endDate: dateOffsetStr(31),
        status: "active",
      });

      // 2) renovo (cambia a Flex) — para newPlanDistribution
      const u2 = await insertMember();
      const s2 = await insertSub({
        userId: u2,
        planId: planPresencialId,
        startDate: dateOffsetStr(-30),
        endDate,
      });
      await insertSub({
        userId: u2,
        planId: planFlexId,
        startDate: dateOffsetStr(1),
        endDate: dateOffsetStr(31),
        status: "active",
      });

      // 3) volvio_tarde
      const u3 = await insertMember();
      const s3 = await insertSub({
        userId: u3,
        planId: planPresencialId,
        startDate: dateOffsetStr(-30),
        endDate,
      });
      await insertSub({
        userId: u3,
        planId: planPresencialId,
        startDate: dateOffsetStr(6),
        endDate: dateOffsetStr(36),
        status: "active",
        createdAt: new Date(`${dateOffsetStr(6)}T15:00:00Z`),
      });

      // 4) no_renovo (manual, con motivo)
      const u4 = await insertMember();
      const s4 = await insertSub({
        userId: u4,
        planId: planPresencialId,
        startDate: dateOffsetStr(-30),
        endDate,
      });
      const [reasonRow] = await app.db
        .select({ id: schema.renewalReasons.id })
        .from(schema.renewalReasons)
        .where(
          and(
            tenantWhere(schema.renewalReasons, TEMPLO_CTX),
            eq(schema.renewalReasons.label, "Precio"),
          ),
        )
        .limit(1);
      await app.inject({
        method: "PATCH",
        url: `${BASE}/${s4}`,
        headers: { Authorization: `Bearer ${adminToken}` },
        payload: { manualStatus: "no_renovo", reasonId: reasonRow.id },
      });

      // 5) pausada (fuera del denominador)
      const u5 = await insertMember();
      await insertSub({
        userId: u5,
        planId: planPresencialId,
        startDate: dateOffsetStr(-30),
        endDate,
        status: "paused",
        pauseEndDate: dateOffsetStr(5),
      });

      // 6) en_proceso, sin contactar
      const u6 = await insertMember();
      await insertSub({
        userId: u6,
        planId: planPresencialId,
        startDate: dateOffsetStr(-30),
        endDate,
      });

      const { body } = await getList(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      expect(findRow(body, s1)?.status).toBe("renovo");
      expect(findRow(body, s2)?.status).toBe("renovo");
      expect(findRow(body, s3)?.status).toBe("volvio_tarde");
      expect(findRow(body, s4)?.status).toBe("no_renovo");

      const kpis = body.kpis;
      expect(kpis.total).toBe(6);
      expect(kpis.renovo).toBe(2);
      expect(kpis.volvioTarde).toBe(1);
      expect(kpis.noRenovo).toBe(1);
      expect(kpis.pausadas).toBe(1);
      expect(kpis.enProceso).toBe(1);
      expect(kpis.sinContactar).toBe(1);
      // "Sobre gestionados" (brief §6): renovo/(renovo+noRenovo+volvioTarde) —
      // pausada y en_proceso quedan FUERA del denominador.
      expect(kpis.renewalRate).toBeCloseTo((2 / 4) * 100, 5);

      const flexEntry = kpis.newPlanDistribution.find(
        (d: { planId: number }) => d.planId === planFlexId,
      );
      const foundationEntry = kpis.newPlanDistribution.find(
        (d: { planId: number }) => d.planId === planPresencialId,
      );
      expect(flexEntry?.count).toBe(1);
      expect(foundationEntry?.count).toBe(1);
      expect(flexEntry?.percentage).toBeCloseTo(50, 5);
    });

    it("dateFrom > dateTo → 400", async () => {
      const res = await app.inject({
        method: "GET",
        url: listUrl(dateOffsetStr(5), dateOffsetStr(-5)),
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      expect(res.statusCode).toBe(400);
    });

    it("rango mayor a 93 días → 400", async () => {
      const res = await app.inject({
        method: "GET",
        url: listUrl(dateOffsetStr(-50), dateOffsetStr(50)),
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      expect(res.statusCode).toBe(400);
    });
  });

  // ─── PATCH /:subscriptionId ───────────────────────────────────────────

  describe("PATCH /api/admin/renewals/:subscriptionId", () => {
    async function makeExpiringRow(): Promise<number> {
      const userId = await insertMember();
      return insertSub({
        userId,
        planId: planPresencialId,
        startDate: dateOffsetStr(-30),
        endDate: todayStr(),
      });
    }

    it("sub CANCELADA (fuera del listado) → 404 y no escribe followup", async () => {
      const userId = await insertMember();
      const subId = await insertSub({
        userId,
        planId: planPresencialId,
        startDate: dateOffsetStr(-30),
        endDate: todayStr(),
        status: "cancelled",
      });
      const res = await app.inject({
        method: "PATCH",
        url: `${BASE}/${subId}`,
        headers: { Authorization: `Bearer ${adminToken}` },
        payload: { messageCount: 1 },
      });
      expect(res.statusCode).toBe(404);

      const followups = await app.db
        .select({ id: schema.renewalFollowups.id })
        .from(schema.renewalFollowups)
        .where(
          and(
            tenantWhere(schema.renewalFollowups, TEMPLO_CTX),
            eq(schema.renewalFollowups.subscriptionId, subId),
          ),
        );
      expect(followups).toHaveLength(0);
    });

    it("manualStatus=no_renovo SIN motivo → 400 REASON_REQUIRED", async () => {
      const subId = await makeExpiringRow();
      const res = await app.inject({
        method: "PATCH",
        url: `${BASE}/${subId}`,
        headers: { Authorization: `Bearer ${adminToken}` },
        payload: { manualStatus: "no_renovo" },
      });
      expect(res.statusCode).toBe(400);
      expect(JSON.parse(res.body).code).toBe("REASON_REQUIRED");
    });

    it("manualStatus=no_renovo con reasonId=null explícito → 400 REASON_REQUIRED (no se cuela)", async () => {
      const subId = await makeExpiringRow();
      const res = await app.inject({
        method: "PATCH",
        url: `${BASE}/${subId}`,
        headers: { Authorization: `Bearer ${adminToken}` },
        payload: { manualStatus: "no_renovo", reasonId: null },
      });
      expect(res.statusCode).toBe(400);
      expect(JSON.parse(res.body).code).toBe("REASON_REQUIRED");
    });

    it("manualStatus=no_renovo con motivo inactivo → 400 REASON_REQUIRED", async () => {
      const subId = await makeExpiringRow();
      const [reasonRow] = await app.db
        .select({ id: schema.renewalReasons.id })
        .from(schema.renewalReasons)
        .where(
          and(
            tenantWhere(schema.renewalReasons, TEMPLO_CTX),
            eq(schema.renewalReasons.label, "Otro"),
          ),
        )
        .limit(1);
      await app.db
        .update(schema.renewalReasons)
        .set({ isActive: false })
        .where(
          and(
            tenantWhere(schema.renewalReasons, TEMPLO_CTX),
            eq(schema.renewalReasons.id, reasonRow.id),
          ),
        );

      const res = await app.inject({
        method: "PATCH",
        url: `${BASE}/${subId}`,
        headers: { Authorization: `Bearer ${adminToken}` },
        payload: { manualStatus: "no_renovo", reasonId: reasonRow.id },
      });
      expect(res.statusCode).toBe(400);
      expect(JSON.parse(res.body).code).toBe("REASON_REQUIRED");

      // `renewal_reasons` es catálogo sembrado, no se limpia entre tests (ver
      // docblock de TABLES_TO_CLEAN) — reactiva "Otro" para no dejarlo
      // inactivo para el resto del archivo (rompería "GET /reasons trae los
      // 7 motivos seed activos", más abajo en "Motivos de no renovación").
      await app.db
        .update(schema.renewalReasons)
        .set({ isActive: true })
        .where(
          and(
            tenantWhere(schema.renewalReasons, TEMPLO_CTX),
            eq(schema.renewalReasons.id, reasonRow.id),
          ),
        );
    });

    it("manualStatus=no_renovo CON motivo → persiste, audita y devuelve la fila", async () => {
      const subId = await makeExpiringRow();
      const [reasonRow] = await app.db
        .select({ id: schema.renewalReasons.id })
        .from(schema.renewalReasons)
        .where(
          and(
            tenantWhere(schema.renewalReasons, TEMPLO_CTX),
            eq(schema.renewalReasons.label, "Viaje"),
          ),
        )
        .limit(1);

      const res = await app.inject({
        method: "PATCH",
        url: `${BASE}/${subId}`,
        headers: { Authorization: `Bearer ${adminToken}` },
        payload: {
          manualStatus: "no_renovo",
          reasonId: reasonRow.id,
          reasonNote: "Se va 2 meses",
        },
      });
      expect(res.statusCode).toBe(200);
      const row = JSON.parse(res.body);
      expect(row.status).toBe("no_renovo");
      expect(row.reasonId).toBe(reasonRow.id);
      expect(row.reasonNote).toBe("Se va 2 meses");

      const [auditRow] = await app.db
        .select()
        .from(schema.auditLog)
        .where(
          and(
            tenantWhere(schema.auditLog, TEMPLO_CTX),
            eq(schema.auditLog.action, "renewal_followup_updated"),
          ),
        )
        .orderBy(schema.auditLog.id);
      expect(auditRow).toBeDefined();
      expect(auditRow.actorId).toBe(adminUserId);
      expect(auditRow.targetKind).toBe("renewal_followup");
    });

    it("no_renovo pisado por una renovación derivada → renovo + manualOverridden=true", async () => {
      const userId = await insertMember();
      const endDate = todayStr();
      const subId = await insertSub({
        userId,
        planId: planPresencialId,
        startDate: dateOffsetStr(-30),
        endDate,
      });

      const [reasonRow] = await app.db
        .select({ id: schema.renewalReasons.id })
        .from(schema.renewalReasons)
        .where(
          and(
            tenantWhere(schema.renewalReasons, TEMPLO_CTX),
            eq(schema.renewalReasons.label, "Precio"),
          ),
        )
        .limit(1);
      await app.inject({
        method: "PATCH",
        url: `${BASE}/${subId}`,
        headers: { Authorization: `Bearer ${adminToken}` },
        payload: { manualStatus: "no_renovo", reasonId: reasonRow.id },
      });

      // Aparece el pago/renovación DESPUÉS.
      await insertSub({
        userId,
        planId: planPresencialId,
        startDate: dateOffsetStr(1),
        endDate: dateOffsetStr(31),
        status: "active",
      });

      const { body } = await getList(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      const row = findRow(body, subId);
      expect(row?.status).toBe("renovo");
      expect(row?.manualOverridden).toBe(true);
    });

    it("messageCount=4 + en_proceso → paraCerrar=true; setea lastMessageAt", async () => {
      const subId = await makeExpiringRow();
      const res = await app.inject({
        method: "PATCH",
        url: `${BASE}/${subId}`,
        headers: { Authorization: `Bearer ${adminToken}` },
        payload: { messageCount: 4 },
      });
      expect(res.statusCode).toBe(200);
      const row = JSON.parse(res.body);
      expect(row.messageCount).toBe(4);
      expect(row.status).toBe("en_proceso");
      expect(row.paraCerrar).toBe(true);
      expect(row.lastMessageAt).not.toBeNull();
    });

    it("volver a en_proceso limpia el motivo", async () => {
      const subId = await makeExpiringRow();
      const [reasonRow] = await app.db
        .select({ id: schema.renewalReasons.id })
        .from(schema.renewalReasons)
        .where(
          and(
            tenantWhere(schema.renewalReasons, TEMPLO_CTX),
            eq(schema.renewalReasons.label, "Lesión"),
          ),
        )
        .limit(1);
      await app.inject({
        method: "PATCH",
        url: `${BASE}/${subId}`,
        headers: { Authorization: `Bearer ${adminToken}` },
        payload: { manualStatus: "no_renovo", reasonId: reasonRow.id },
      });

      const res = await app.inject({
        method: "PATCH",
        url: `${BASE}/${subId}`,
        headers: { Authorization: `Bearer ${adminToken}` },
        payload: { manualStatus: "en_proceso" },
      });
      expect(res.statusCode).toBe(200);
      const row = JSON.parse(res.body);
      expect(row.status).toBe("en_proceso");
      expect(row.reasonId).toBeNull();
    });

    it("expone quién y cuándo gestionó el seguimiento por última vez", async () => {
      const subId = await makeExpiringRow();

      // Sin gestionar todavía: sin fila en renewal_followups.
      const before = await getList(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      const untouched = findRow(before.body, subId);
      expect(untouched?.followupUpdatedAt).toBeNull();
      expect(untouched?.followupUpdatedByName).toBeNull();

      const res = await app.inject({
        method: "PATCH",
        url: `${BASE}/${subId}`,
        headers: { Authorization: `Bearer ${adminToken}` },
        payload: { messageCount: 1 },
      });
      expect(res.statusCode).toBe(200);
      const expectedName = await adminDisplayName();
      const patched = JSON.parse(res.body);
      expect(patched.followupUpdatedByName).toBe(expectedName);
      expect(patched.followupUpdatedAt).not.toBeNull();

      // El listado (lo que ve la otra administrativa al refrescar) también.
      const after = await getList(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      const row = findRow(after.body, subId);
      expect(row?.followupUpdatedByName).toBe(expectedName);
      expect(row?.followupUpdatedAt).toBe(patched.followupUpdatedAt);
    });

    describe("fecha de vuelta (expectedReturnDate)", () => {
      async function reasonIdByLabel(label: string): Promise<number> {
        const [reasonRow] = await app.db
          .select({ id: schema.renewalReasons.id })
          .from(schema.renewalReasons)
          .where(
            and(
              tenantWhere(schema.renewalReasons, TEMPLO_CTX),
              eq(schema.renewalReasons.label, label),
            ),
          )
          .limit(1);
        return reasonRow.id;
      }

      async function patch(
        subId: number,
        payload: Record<string, unknown>,
      ): Promise<{ statusCode: number; body: string }> {
        return app.inject({
          method: "PATCH",
          url: `${BASE}/${subId}`,
          headers: { Authorization: `Bearer ${adminToken}` },
          payload,
        });
      }

      it("guarda la fecha con un motivo que espera vuelta y la devuelve en el PATCH y en el listado", async () => {
        const subId = await makeExpiringRow();
        const reasonId = await reasonIdByLabel("Vacaciones / vuelve");
        const vuelve = dateOffsetStr(45);

        const res = await patch(subId, {
          manualStatus: "no_renovo",
          reasonId,
          expectedReturnDate: vuelve,
        });
        expect(res.statusCode).toBe(200);
        expect(JSON.parse(res.body).expectedReturnDate).toBe(vuelve);

        const list = await app.inject({
          method: "GET",
          url: `${BASE}?dateFrom=${todayStr()}&dateTo=${todayStr()}`,
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        expect(list.statusCode).toBe(200);
        const rows: RenewalRow[] = JSON.parse(list.body).rows;
        const row = rows.find((r) => r.subscriptionId === subId);
        expect(row?.expectedReturnDate).toBe(vuelve);
      });

      it("la fecha es opcional: sin fecha queda null", async () => {
        const subId = await makeExpiringRow();
        const reasonId = await reasonIdByLabel("Vacaciones / vuelve");
        const res = await patch(subId, { manualStatus: "no_renovo", reasonId });
        expect(res.statusCode).toBe(200);
        expect(JSON.parse(res.body).expectedReturnDate).toBeNull();
      });

      it("un PATCH que solo mueve el contador conserva la fecha ya cargada", async () => {
        const subId = await makeExpiringRow();
        const reasonId = await reasonIdByLabel("Vacaciones / vuelve");
        const vuelve = dateOffsetStr(30);
        await patch(subId, {
          manualStatus: "no_renovo",
          reasonId,
          expectedReturnDate: vuelve,
        });
        const res = await patch(subId, { messageCount: 2 });
        expect(res.statusCode).toBe(200);
        expect(JSON.parse(res.body).expectedReturnDate).toBe(vuelve);
      });

      it("se anula si el motivo elegido NO espera vuelta", async () => {
        const subId = await makeExpiringRow();
        const reasonId = await reasonIdByLabel("Viaje");
        const res = await patch(subId, {
          manualStatus: "no_renovo",
          reasonId,
          expectedReturnDate: dateOffsetStr(45),
        });
        expect(res.statusCode).toBe(200);
        expect(JSON.parse(res.body).expectedReturnDate).toBeNull();

        const [followup] = await app.db
          .select({ d: schema.renewalFollowups.expectedReturnDate })
          .from(schema.renewalFollowups)
          .where(
            and(
              tenantWhere(schema.renewalFollowups, TEMPLO_CTX),
              eq(schema.renewalFollowups.subscriptionId, subId),
            ),
          );
        expect(followup.d).toBeNull();
      });

      it("cambiar a un motivo que no espera vuelta borra la fecha previa", async () => {
        const subId = await makeExpiringRow();
        await patch(subId, {
          manualStatus: "no_renovo",
          reasonId: await reasonIdByLabel("Vacaciones / vuelve"),
          expectedReturnDate: dateOffsetStr(45),
        });
        const res = await patch(subId, {
          reasonId: await reasonIdByLabel("Precio"),
        });
        expect(res.statusCode).toBe(200);
        expect(JSON.parse(res.body).expectedReturnDate).toBeNull();
      });

      it("volver a en_proceso borra la fecha", async () => {
        const subId = await makeExpiringRow();
        await patch(subId, {
          manualStatus: "no_renovo",
          reasonId: await reasonIdByLabel("Vacaciones / vuelve"),
          expectedReturnDate: dateOffsetStr(45),
        });
        const res = await patch(subId, { manualStatus: "en_proceso" });
        expect(res.statusCode).toBe(200);
        expect(JSON.parse(res.body).expectedReturnDate).toBeNull();
      });

      it("fecha con formato inválido → 400", async () => {
        const subId = await makeExpiringRow();
        const res = await patch(subId, {
          manualStatus: "no_renovo",
          reasonId: await reasonIdByLabel("Vacaciones / vuelve"),
          expectedReturnDate: "31/01/2027",
        });
        expect(res.statusCode).toBe(400);
      });
    });

    it("subscriptionId inexistente → 404", async () => {
      const res = await app.inject({
        method: "PATCH",
        url: `${BASE}/999999999`,
        headers: { Authorization: `Bearer ${adminToken}` },
        payload: { messageCount: 1 },
      });
      expect(res.statusCode).toBe(404);
    });
  });

  // ─── POST /:subscriptionId/notes ──────────────────────────────────────

  describe("POST /api/admin/renewals/:subscriptionId/notes", () => {
    it("crea una member_note y aparece como lastNote en el listado", async () => {
      const userId = await insertMember();
      const subId = await insertSub({
        userId,
        planId: planPresencialId,
        startDate: dateOffsetStr(-30),
        endDate: todayStr(),
      });

      const res = await app.inject({
        method: "POST",
        url: `${BASE}/${subId}/notes`,
        headers: { Authorization: `Bearer ${adminToken}` },
        payload: {
          content:
            "Contactada por WhatsApp, dice que renueva la semana que viene",
        },
      });
      expect(res.statusCode).toBe(201);
      const note = JSON.parse(res.body);
      expect(note.userId).toBe(userId);
      expect(note.content).toContain("WhatsApp");

      const { body } = await getList(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      const row = findRow(body, subId);
      expect(row?.lastNote?.content).toContain("WhatsApp");
      expect(row?.lastNote?.authorName).toBe(await adminDisplayName());
    });

    it("lastNote es la nota más reciente cuando se agregan varias", async () => {
      const userId = await insertMember();
      const subId = await insertSub({
        userId,
        planId: planPresencialId,
        startDate: dateOffsetStr(-30),
        endDate: todayStr(),
      });

      for (const content of ["Primer contacto", "Dice que no renueva"]) {
        const res = await app.inject({
          method: "POST",
          url: `${BASE}/${subId}/notes`,
          headers: { Authorization: `Bearer ${adminToken}` },
          payload: { content },
        });
        expect(res.statusCode).toBe(201);
      }

      const { body } = await getList(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      expect(findRow(body, subId)?.lastNote?.content).toBe(
        "Dice que no renueva",
      );
    });

    it("subscriptionId inexistente → 404", async () => {
      const res = await app.inject({
        method: "POST",
        url: `${BASE}/999999999/notes`,
        headers: { Authorization: `Bearer ${adminToken}` },
        payload: { content: "x" },
      });
      expect(res.statusCode).toBe(404);
    });
  });

  // ─── Motivos y plantillas ──────────────────────────────────────────────

  describe("Motivos de no renovación", () => {
    it("GET /reasons trae los 7 motivos seed activos por default", async () => {
      const res = await app.inject({
        method: "GET",
        url: `${BASE}/reasons`,
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      expect(res.statusCode).toBe(200);
      const reasons = JSON.parse(res.body);
      expect(reasons.length).toBe(7);
      // Solo "Vacaciones / vuelve" implica que la persona avisó que vuelve.
      const expectReturn = reasons.filter(
        (r: { expectsReturn: boolean }) => r.expectsReturn,
      );
      expect(expectReturn.map((r: { label: string }) => r.label)).toEqual([
        "Vacaciones / vuelve",
      ]);
      expect(reasons.every((r: { isActive: boolean }) => r.isActive)).toBe(
        true,
      );
    });

    it("POST crea un motivo nuevo (ADMIN_ROLES)", async () => {
      const res = await app.inject({
        method: "POST",
        url: `${BASE}/reasons`,
        headers: { Authorization: `Bearer ${adminToken}` },
        payload: { label: "Horarios" },
      });
      expect(res.statusCode).toBe(201);
      expect(JSON.parse(res.body).label).toBe("Horarios");
      expect(JSON.parse(res.body).expectsReturn).toBe(false);

      // `renewal_reasons` es catálogo SEMBRADO (no está en TABLES_TO_CLEAN,
      // ver docblock de test/helpers.ts) — se limpia acá para que una
      // corrida local repetida contra la misma DB tibia no choque con la
      // unique (tenant_id, label) del PRÓXIMO run.
      await app.db
        .delete(schema.renewalReasons)
        .where(
          and(
            tenantWhere(schema.renewalReasons, TEMPLO_CTX),
            eq(schema.renewalReasons.label, "Horarios"),
          ),
        );
    });

    it("POST con expectsReturn=true y PATCH para cambiarlo (ADMIN_ROLES)", async () => {
      const res = await app.inject({
        method: "POST",
        url: `${BASE}/reasons`,
        headers: { Authorization: `Bearer ${adminToken}` },
        payload: { label: "Licencia", expectsReturn: true },
      });
      expect(res.statusCode).toBe(201);
      const created = JSON.parse(res.body);
      expect(created.expectsReturn).toBe(true);

      const patched = await app.inject({
        method: "PATCH",
        url: `${BASE}/reasons/${created.id}`,
        headers: { Authorization: `Bearer ${adminToken}` },
        payload: { expectsReturn: false },
      });
      expect(patched.statusCode).toBe(200);
      expect(JSON.parse(patched.body).expectsReturn).toBe(false);

      // Catálogo sembrado, no se limpia entre tests (ver el POST de arriba).
      await app.db
        .delete(schema.renewalReasons)
        .where(
          and(
            tenantWhere(schema.renewalReasons, TEMPLO_CTX),
            eq(schema.renewalReasons.label, "Licencia"),
          ),
        );
    });

    it("PATCH desactiva un motivo; queda afuera del listado default (includeInactive=false)", async () => {
      const [reasonRow] = await app.db
        .select({ id: schema.renewalReasons.id })
        .from(schema.renewalReasons)
        .where(
          and(
            tenantWhere(schema.renewalReasons, TEMPLO_CTX),
            eq(schema.renewalReasons.label, "Otro"),
          ),
        )
        .limit(1);

      const patchRes = await app.inject({
        method: "PATCH",
        url: `${BASE}/reasons/${reasonRow.id}`,
        headers: { Authorization: `Bearer ${adminToken}` },
        payload: { isActive: false },
      });
      expect(patchRes.statusCode).toBe(200);

      const listRes = await app.inject({
        method: "GET",
        url: `${BASE}/reasons`,
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const reasons = JSON.parse(listRes.body);
      expect(
        reasons.find((r: { id: number }) => r.id === reasonRow.id),
      ).toBeUndefined();

      const listAllRes = await app.inject({
        method: "GET",
        url: `${BASE}/reasons?includeInactive=true`,
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const allReasons = JSON.parse(listAllRes.body);
      expect(
        allReasons.find((r: { id: number }) => r.id === reasonRow.id)?.isActive,
      ).toBe(false);

      // Reactiva "Otro" — `renewal_reasons` es catálogo sembrado (no se
      // limpia entre corridas, ver docblock de TABLES_TO_CLEAN), así que sin
      // esto una corrida local repetida arrancaría con "Otro" ya inactivo.
      await app.db
        .update(schema.renewalReasons)
        .set({ isActive: true })
        .where(
          and(
            tenantWhere(schema.renewalReasons, TEMPLO_CTX),
            eq(schema.renewalReasons.id, reasonRow.id),
          ),
        );
    });

    it("gestion NO puede crear/editar motivos → 403 (pero SÍ puede leerlos)", async () => {
      const u = `gestion-ren-${Date.now()}@test.local`;
      await createStaffUser(app, {
        email: u,
        password: "test1234",
        firstName: "Gestion",
        lastName: "Renov",
        role: "gestion",
        branchId: branchAId,
        country: "AR",
      });
      const gestionToken = await getAuthToken(app, u, "test1234");

      const postRes = await app.inject({
        method: "POST",
        url: `${BASE}/reasons`,
        headers: { Authorization: `Bearer ${gestionToken}` },
        payload: { label: "Otro motivo" },
      });
      expect(postRes.statusCode).toBe(403);

      const getRes = await app.inject({
        method: "GET",
        url: `${BASE}/reasons`,
        headers: { Authorization: `Bearer ${gestionToken}` },
      });
      expect(getRes.statusCode).toBe(200);
    });
  });

  // ─── phoneE164 ──────────────────────────────────────────────────────────

  describe("GET /api/admin/renewals — phoneE164", () => {
    it("normaliza un celular AR de 10 dígitos a +549…, según el país de la SEDE", async () => {
      const userId = await insertMember();
      await app.db
        .update(schema.users)
        .set({ phone: "1123456789" })
        .where(
          and(
            tenantWhere(schema.users, TEMPLO_CTX),
            eq(schema.users.id, userId),
          ),
        );
      const subId = await insertSub({
        userId,
        planId: planPresencialId,
        branchId: branchAId, // country "AR"
        startDate: dateOffsetStr(-30),
        endDate: todayStr(),
      });

      const { body } = await getList(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      const row = findRow(body, subId);
      expect(row?.phone).toBe("1123456789");
      expect(row?.phoneE164).toBe("+5491123456789");
    });

    it("celular con largo inválido para el país de la sede → phoneE164 null", async () => {
      const userId = await insertMember();
      await app.db
        .update(schema.users)
        .set({ phone: "12345" })
        .where(
          and(
            tenantWhere(schema.users, TEMPLO_CTX),
            eq(schema.users.id, userId),
          ),
        );
      const subId = await insertSub({
        userId,
        planId: planPresencialId,
        branchId: branchAId,
        startDate: dateOffsetStr(-30),
        endDate: todayStr(),
      });

      const { body } = await getList(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      const row = findRow(body, subId);
      expect(row?.phoneE164).toBeNull();
    });

    it("sin celular cargado → phoneE164 null", async () => {
      const userId = await insertMember();
      const subId = await insertSub({
        userId,
        planId: planPresencialId,
        startDate: dateOffsetStr(-30),
        endDate: todayStr(),
      });

      const { body } = await getList(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      const row = findRow(body, subId);
      expect(row?.phone).toBeNull();
      expect(row?.phoneE164).toBeNull();
    });
  });

  // ─── Aislamiento ────────────────────────────────────────────────────────

  // ─── GET /export (Excel) ───────────────────────────────────────────────

  describe("GET /api/admin/renewals/export — Excel del período", () => {
    const HEADERS = [
      "Nombre",
      "Membresía vigente",
      "Vencimiento",
      "Sucursal",
      "Celular",
      "Estado",
      "Pausa hasta",
      "Mensajes",
      "Para cerrar",
      "Última gestión",
      "Gestionó",
      "Plan nuevo",
      "Renovó el",
      "Motivo",
      "Detalle del motivo",
      "Vuelve el",
      "Observación",
      "Fecha de la observación",
      "Autor de la observación",
    ];

    type ExcelRow = Record<string, CellValue>;

    function exportUrl(
      dateFrom: string,
      dateTo: string,
      branchId?: number,
      activityType?: string,
    ): string {
      const params = new URLSearchParams({ dateFrom, dateTo });
      if (branchId !== undefined) params.set("branchId", String(branchId));
      if (activityType !== undefined) params.set("activityType", activityType);
      return `${BASE}/export?${params.toString()}`;
    }

    async function getExport(
      token: string,
      dateFrom: string,
      dateTo: string,
      branchId?: number,
      activityType?: string,
    ) {
      return app.inject({
        method: "GET",
        url: exportUrl(dateFrom, dateTo, branchId, activityType),
        headers: { Authorization: `Bearer ${token}` },
      });
    }

    function sheetOrThrow(workbook: Workbook, name: string): Worksheet {
      const sheet = workbook.getWorksheet(name);
      if (!sheet) throw new Error(`El XLSX no trae la hoja "${name}"`);
      return sheet;
    }

    /** Encabezados (fila 1) de la hoja, en orden. */
    function headersOf(sheet: Worksheet): string[] {
      const out: string[] = [];
      sheet.getRow(1).eachCell((cell) => {
        out.push(String(cell.value));
      });
      return out;
    }

    /** Filas de datos de "Renovaciones" como { encabezado: valor }. */
    function dataRowsOf(sheet: Worksheet): ExcelRow[] {
      const headers = headersOf(sheet);
      const out: ExcelRow[] = [];
      for (let n = 2; n <= sheet.rowCount; n += 1) {
        const row = sheet.getRow(n);
        const obj: ExcelRow = {};
        headers.forEach((h, i) => {
          obj[h] = row.getCell(i + 1).value;
        });
        out.push(obj);
      }
      return out;
    }

    /** Hoja "Resumen" como mapa { etiqueta (col A): valor (col B) }. */
    function summaryOf(sheet: Worksheet): Map<string, CellValue> {
      const out = new Map<string, CellValue>();
      sheet.eachRow((row) => {
        const label = row.getCell(1).value;
        if (typeof label === "string") out.set(label, row.getCell(2).value);
      });
      return out;
    }

    async function parseExport(payload: Buffer): Promise<{
      rows: ExcelRow[];
      headers: string[];
      summary: Map<string, CellValue>;
    }> {
      const workbook = new Workbook();
      // exceljs tipa `load` con su propio `Buffer` (un ArrayBuffer), que no
      // matchea el `Buffer` de Node de `rawPayload` — se le pasa una copia
      // como ArrayBuffer en vez de sumar un error de tipos al baseline.
      const bytes = new Uint8Array(payload.byteLength);
      bytes.set(payload);
      await workbook.xlsx.load(bytes.buffer);
      const main = sheetOrThrow(workbook, "Renovaciones");
      return {
        rows: dataRowsOf(main),
        headers: headersOf(main),
        summary: summaryOf(sheetOrThrow(workbook, "Resumen")),
      };
    }

    /** Celda de texto: vacío y `null` son lo mismo para quien abre la planilla. */
    function text(v: CellValue | undefined): string {
      return v === null || v === undefined ? "" : String(v);
    }

    /** Celda de fecha → "YYYY-MM-DD" (exceljs devuelve `Date` en UTC). */
    function day(v: CellValue | undefined): string | null {
      return v instanceof Date ? v.toISOString().slice(0, 10) : null;
    }

    /** Alta de socio + su nombre tal como sale en el listado. */
    async function insertNamedMember(
      branchId = branchAId,
    ): Promise<{ id: number; name: string }> {
      const id = await insertMember(branchId);
      return { id, name: `Socio Renov${memberSeq}` };
    }

    function rowByName(rows: ExcelRow[], name: string): ExcelRow | undefined {
      return rows.find((r) => r["Nombre"] === name);
    }

    it("devuelve un XLSX con una fila por vencimiento del período y los mismos datos del listado", async () => {
      // a) renovó cambiando a Flex
      const a = await insertNamedMember();
      await insertSub({
        userId: a.id,
        planId: planPresencialId,
        startDate: dateOffsetStr(-30),
        endDate: todayStr(),
      });
      await insertSub({
        userId: a.id,
        planId: planFlexId,
        startDate: dateOffsetStr(1),
        endDate: dateOffsetStr(31),
        status: "active",
      });

      // b) no renueva, con motivo + detalle + 2 mensajes + observación
      const b = await insertNamedMember();
      const subB = await insertSub({
        userId: b.id,
        planId: planPresencialId,
        startDate: dateOffsetStr(-30),
        endDate: todayStr(),
      });
      const [reasonRow] = await app.db
        .select({ id: schema.renewalReasons.id })
        .from(schema.renewalReasons)
        .where(
          and(
            tenantWhere(schema.renewalReasons, TEMPLO_CTX),
            eq(schema.renewalReasons.label, "Viaje"),
          ),
        )
        .limit(1);
      const patchRes = await app.inject({
        method: "PATCH",
        url: `${BASE}/${subB}`,
        headers: { Authorization: `Bearer ${adminToken}` },
        payload: {
          messageCount: 2,
          manualStatus: "no_renovo",
          reasonId: reasonRow.id,
          reasonNote: "Se va 2 meses",
        },
      });
      expect(patchRes.statusCode, patchRes.body).toBe(200);
      const noteRes = await app.inject({
        method: "POST",
        url: `${BASE}/${subB}/notes`,
        headers: { Authorization: `Bearer ${adminToken}` },
        payload: { content: "Llamar en marzo" },
      });
      expect(noteRes.statusCode, noteRes.body).toBe(201);

      // c) pausada, vence dentro del rango
      const c = await insertNamedMember();
      await insertSub({
        userId: c.id,
        planId: planPresencialId,
        status: "paused",
        startDate: dateOffsetStr(-28),
        endDate: dateOffsetStr(2),
        pauseEndDate: dateOffsetStr(10),
      });

      // d) vence FUERA del período → no va al archivo
      const d = await insertNamedMember();
      await insertSub({
        userId: d.id,
        planId: planPresencialId,
        startDate: dateOffsetStr(-10),
        endDate: dateOffsetStr(20),
      });

      const res = await getExport(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      expect(res.statusCode, res.body).toBe(200);
      expect(res.headers["content-type"]).toContain("spreadsheetml");
      expect(res.headers["content-disposition"]).toContain("renovaciones-");
      expect(res.headers["content-disposition"]).toContain(".xlsx");

      const { rows, headers, summary } = await parseExport(res.rawPayload);
      expect(headers).toEqual(HEADERS);
      expect(rows).toHaveLength(3);
      expect(rowByName(rows, d.name)).toBeUndefined();

      // Mismas filas y mismo orden que la pantalla.
      const { body: list } = await getList(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      expect(rows.map((r) => r["Nombre"])).toEqual(
        (list.rows as RenewalRow[]).map((r) => r.memberName),
      );

      const adminName = await adminDisplayName();

      const rowA = rowByName(rows, a.name);
      expect(rowA).toBeDefined();
      expect(rowA?.["Estado"]).toBe("Renovó");
      expect(text(rowA?.["Membresía vigente"])).toContain("Foundation");
      expect(text(rowA?.["Plan nuevo"])).toContain("Flex");
      expect(day(rowA?.["Vencimiento"])).toBe(todayStr());
      expect(rowA?.["Renovó el"]).toBeInstanceOf(Date);
      expect(rowA?.["Mensajes"]).toBe(0);
      expect(text(rowA?.["Motivo"])).toBe("");
      expect(text(rowA?.["Última gestión"])).toBe("");

      const rowB = rowByName(rows, b.name);
      expect(rowB).toBeDefined();
      expect(rowB?.["Estado"]).toBe("No renueva");
      expect(rowB?.["Motivo"]).toBe("Viaje");
      expect(rowB?.["Detalle del motivo"]).toBe("Se va 2 meses");
      expect(rowB?.["Mensajes"]).toBe(2);
      expect(rowB?.["Para cerrar"]).toBe("No");
      expect(rowB?.["Última gestión"]).toBeInstanceOf(Date);
      expect(rowB?.["Gestionó"]).toBe(adminName);
      expect(rowB?.["Observación"]).toBe("Llamar en marzo");
      expect(rowB?.["Fecha de la observación"]).toBeInstanceOf(Date);
      expect(rowB?.["Autor de la observación"]).toBe(adminName);
      expect(text(rowB?.["Plan nuevo"])).toBe("");

      const rowC = rowByName(rows, c.name);
      expect(rowC).toBeDefined();
      expect(rowC?.["Estado"]).toBe("Pausada");
      expect(day(rowC?.["Vencimiento"])).toBe(dateOffsetStr(2));
      expect(day(rowC?.["Pausa hasta"])).toBe(dateOffsetStr(10));

      // Hoja "Resumen": los KPIs de las tarjetas, iguales a los del listado.
      expect(summary.get("Tipo de actividad")).toBe("Todas");
      expect(summary.get("Vencimientos")).toBe(3);
      expect(summary.get("Vencimientos")).toBe(list.kpis.total);
      expect(summary.get("Renovó")).toBe(1);
      expect(summary.get("No renueva")).toBe(1);
      expect(summary.get("Pausadas")).toBe(1);
      expect(summary.get("En proceso")).toBe(0);
      // renovo / (renovo + noRenovo + volvioTarde) = 1/2, como fracción.
      expect(summary.get("% Renovación (sobre gestionados)")).toBeCloseTo(
        0.5,
        5,
      );
      const [fy, fm, fd] = dateOffsetStr(-7).split("-");
      expect(text(summary.get("Período (vencimientos)"))).toContain(
        `${fd}/${fm}/${fy}`,
      );
    });

    it("en proceso con 4 mensajes → Para cerrar = Sí", async () => {
      const m = await insertNamedMember();
      const subId = await insertSub({
        userId: m.id,
        planId: planPresencialId,
        startDate: dateOffsetStr(-30),
        endDate: todayStr(),
      });
      const patchRes = await app.inject({
        method: "PATCH",
        url: `${BASE}/${subId}`,
        headers: { Authorization: `Bearer ${adminToken}` },
        payload: { messageCount: 4 },
      });
      expect(patchRes.statusCode, patchRes.body).toBe(200);

      const res = await getExport(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      expect(res.statusCode, res.body).toBe(200);
      const { rows, summary } = await parseExport(res.rawPayload);
      const row = rowByName(rows, m.name);
      expect(row?.["Estado"]).toBe("En proceso");
      expect(row?.["Mensajes"]).toBe(4);
      expect(row?.["Para cerrar"]).toBe("Sí");
      expect(summary.get("Para cerrar")).toBe(1);
    });

    it("respeta el filtro de tipo de actividad (aura → solo el pase Aura)", async () => {
      const membresia = await insertNamedMember();
      await insertSub({
        userId: membresia.id,
        planId: planPresencialId,
        startDate: dateOffsetStr(-30),
        endDate: todayStr(),
      });
      const aura = await insertNamedMember();
      await insertSub({
        userId: aura.id,
        planId: planAuraId,
        startDate: dateOffsetStr(-30),
        endDate: todayStr(),
      });

      const res = await getExport(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
        undefined,
        "aura",
      );
      expect(res.statusCode, res.body).toBe(200);
      const { rows, summary } = await parseExport(res.rawPayload);
      expect(rows.map((r) => r["Nombre"])).toEqual([aura.name]);
      expect(summary.get("Tipo de actividad")).toBe("Actividades con Aura");
      expect(summary.get("Vencimientos")).toBe(1);
    });

    it("respeta el filtro de sede (branchId)", async () => {
      const enA = await insertNamedMember(branchAId);
      await insertSub({
        userId: enA.id,
        planId: planPresencialId,
        branchId: branchAId,
        startDate: dateOffsetStr(-30),
        endDate: todayStr(),
      });
      const enB = await insertNamedMember(branchBId);
      await insertSub({
        userId: enB.id,
        planId: planPresencialId,
        branchId: branchBId,
        startDate: dateOffsetStr(-30),
        endDate: todayStr(),
      });

      const res = await getExport(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
        branchBId,
      );
      expect(res.statusCode, res.body).toBe(200);
      const { rows, summary } = await parseExport(res.rawPayload);
      expect(rows.map((r) => r["Nombre"])).toEqual([enB.name]);
      expect(rows[0]?.["Sucursal"]).toBe("Sede Renovaciones B");
      expect(summary.get("Sucursales con vencimientos")).toBe(
        "Sede Renovaciones B",
      );
    });

    it("período sin vencimientos → XLSX válido solo con encabezados", async () => {
      const res = await getExport(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      expect(res.statusCode, res.body).toBe(200);
      const { rows, headers, summary } = await parseExport(res.rawPayload);
      expect(headers).toEqual(HEADERS);
      expect(rows).toHaveLength(0);
      expect(summary.get("Vencimientos")).toBe(0);
      expect(summary.get("% Renovación (sobre gestionados)")).toBe("—");
      expect(summary.get("Sucursales con vencimientos")).toBe("—");
    });

    it("valida el período igual que el listado (400)", async () => {
      const sinFechas = await app.inject({
        method: "GET",
        url: `${BASE}/export`,
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      expect(sinFechas.statusCode).toBe(400);

      const invertido = await getExport(
        adminToken,
        dateOffsetStr(5),
        dateOffsetStr(-5),
      );
      expect(invertido.statusCode).toBe(400);

      const muyLargo = await getExport(
        adminToken,
        dateOffsetStr(-50),
        dateOffsetStr(50),
      );
      expect(muyLargo.statusCode).toBe(400);

      const tipoInvalido = await getExport(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
        undefined,
        "cualquiera",
      );
      expect(tipoInvalido.statusCode).toBe(400);
    });

    it("gestion puede exportar; coach → 403; sin token → 401", async () => {
      const stamp = Date.now();
      const gestionEmail = `gestion-exp-${stamp}@test.local`;
      await createStaffUser(app, {
        email: gestionEmail,
        password: "test1234",
        firstName: "Gestion",
        lastName: "Export",
        role: "gestion",
        branchId: branchAId,
        country: "AR",
      });
      const gestionToken = await getAuthToken(app, gestionEmail, "test1234");
      const okRes = await getExport(
        gestionToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      expect(okRes.statusCode, okRes.body).toBe(200);
      expect(okRes.headers["content-type"]).toContain("spreadsheetml");

      const coachEmail = `coach-exp-${stamp}@test.local`;
      await createStaffUser(app, {
        email: coachEmail,
        password: "test1234",
        firstName: "Coach",
        lastName: "Export",
        role: "coach",
        branchId: branchAId,
        country: "AR",
      });
      const coachToken = await getAuthToken(app, coachEmail, "test1234");
      const forbidden = await getExport(
        coachToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      expect(forbidden.statusCode).toBe(403);

      const anon = await app.inject({
        method: "GET",
        url: exportUrl(dateOffsetStr(-7), dateOffsetStr(7)),
      });
      expect(anon.statusCode).toBe(401);
    });

    it("admin_sede exporta SOLO los vencimientos de su sede", async () => {
      const email = `admin-sede-exp-${Date.now()}@test.local`;
      await createStaffUser(app, {
        email,
        password: "test1234",
        firstName: "AdminSede",
        lastName: "Export",
        role: "admin_sede",
        branchId: branchBId,
        country: "AR",
      });
      const adminSedeToken = await getAuthToken(app, email, "test1234");

      const propio = await insertNamedMember(branchBId);
      await insertSub({
        userId: propio.id,
        planId: planPresencialId,
        branchId: branchBId,
        startDate: dateOffsetStr(-30),
        endDate: todayStr(),
      });
      const ajeno = await insertNamedMember(branchAId);
      await insertSub({
        userId: ajeno.id,
        planId: planPresencialId,
        branchId: branchAId,
        startDate: dateOffsetStr(-30),
        endDate: todayStr(),
      });

      const res = await getExport(
        adminSedeToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      expect(res.statusCode, res.body).toBe(200);
      const { rows } = await parseExport(res.rawPayload);
      expect(rowByName(rows, propio.name)).toBeDefined();
      expect(rowByName(rows, ajeno.name)).toBeUndefined();
    });

    it("tenant 2 no recibe vencimientos del tenant 1 en su Excel", async () => {
      await limpiarSegundoGimnasio(app);
      const gym2 = await seedSecondTenant(app);

      const m = await insertNamedMember();
      await insertSub({
        userId: m.id,
        planId: planPresencialId,
        startDate: dateOffsetStr(-30),
        endDate: todayStr(),
      });

      const res = await getExport(
        gym2.adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      expect(res.statusCode, res.body).toBe(200);
      const { rows } = await parseExport(res.rawPayload);
      expect(rowByName(rows, m.name)).toBeUndefined();

      // Control: el dueño del dato sí lo recibe.
      const own = await getExport(
        adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      const { rows: ownRows } = await parseExport(own.rawPayload);
      expect(rowByName(ownRows, m.name)).toBeDefined();

      await limpiarSegundoGimnasio(app);
    });
  });

  describe("Aislamiento", () => {
    it("admin_sede solo ve/gestiona vencimientos de SU sede (404 en la ajena)", async () => {
      const u = `admin-sede-ren-${Date.now()}@test.local`;
      await createStaffUser(app, {
        email: u,
        password: "test1234",
        firstName: "AdminSede",
        lastName: "Renov",
        role: "admin_sede",
        branchId: branchBId,
        country: "AR",
      });
      const adminSedeToken = await getAuthToken(app, u, "test1234");

      const userOwn = await insertMember(branchBId);
      const subOwn = await insertSub({
        userId: userOwn,
        planId: planPresencialId,
        branchId: branchBId,
        startDate: dateOffsetStr(-30),
        endDate: todayStr(),
      });

      const userOther = await insertMember(branchAId);
      const subOther = await insertSub({
        userId: userOther,
        planId: planPresencialId,
        branchId: branchAId,
        startDate: dateOffsetStr(-30),
        endDate: todayStr(),
      });

      const { body } = await getList(
        adminSedeToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      expect(findRow(body, subOwn)).toBeDefined();
      expect(findRow(body, subOther)).toBeUndefined();

      const patchOwnRes = await app.inject({
        method: "PATCH",
        url: `${BASE}/${subOwn}`,
        headers: { Authorization: `Bearer ${adminSedeToken}` },
        payload: { messageCount: 1 },
      });
      expect(patchOwnRes.statusCode).toBe(200);

      const patchOtherRes = await app.inject({
        method: "PATCH",
        url: `${BASE}/${subOther}`,
        headers: { Authorization: `Bearer ${adminSedeToken}` },
        payload: { messageCount: 1 },
      });
      expect(patchOtherRes.statusCode).toBe(404);
    });

    it("tenant 2 no ve ni puede PATCHear/anotar subs del tenant 1 (404, no 403)", async () => {
      await limpiarSegundoGimnasio(app);
      const gym2 = await seedSecondTenant(app);

      const userId = await insertMember();
      const subId = await insertSub({
        userId,
        planId: planPresencialId,
        startDate: dateOffsetStr(-30),
        endDate: todayStr(),
      });

      const { body } = await getList(
        gym2.adminToken,
        dateOffsetStr(-7),
        dateOffsetStr(7),
      );
      expect(findRow(body, subId)).toBeUndefined();

      const patchRes = await app.inject({
        method: "PATCH",
        url: `${BASE}/${subId}`,
        headers: { Authorization: `Bearer ${gym2.adminToken}` },
        payload: { messageCount: 1 },
      });
      expect(patchRes.statusCode).toBe(404);

      const noteRes = await app.inject({
        method: "POST",
        url: `${BASE}/${subId}/notes`,
        headers: { Authorization: `Bearer ${gym2.adminToken}` },
        payload: { content: "x" },
      });
      expect(noteRes.statusCode).toBe(404);

      await limpiarSegundoGimnasio(app);
    });
  });
});
