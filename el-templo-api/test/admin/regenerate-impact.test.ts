/**
 * Regenerar la plani: qué se borra y quién lo hizo.
 *
 * Incidente 2026-12-21: un planificador regeneró la semana entera creyendo que
 * regeneraba un día. Lo que se arregló y este archivo fija:
 *   1. `POST /admin/generate/impact` cuenta EXACTAMENTE lo que el alcance
 *      borraría (sesiones, aprobadas, cambios hechos a mano), sin tocar nada.
 *   2. `POST /admin/generate` con `regenerate: true` deja una fila en
 *      `audit_log` con quién, qué alcance y qué había, ANTES de borrar.
 *   3. Los planificadores (lista de mails) entran; un coach común no.
 *
 * Corre contra MySQL real. No depende del catálogo SPOM (que CI no tiene): el
 * impacto es solo lectura, y la auditoría se escribe antes de generar, así que
 * vale tanto si la generación posterior falla (CI) como si funciona (local).
 *
 * Cada caso usa SUS semanas (49, 50, 51) para que los `day_id` no choquen con
 * otros archivos que comparten la base del worker.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import { and, eq, inArray } from "drizzle-orm";
import * as schema from "../../src/db/schema";
import { tenantWhere } from "../../src/modules/shared/tenant";
import { createTestApp, createStaffUser, getAuthToken } from "../helpers";
import { TENANT_TEMPLO } from "../fixtures/second-tenant";

const TEMPLO_CTX = { tenantId: TENANT_TEMPLO };

const WEEK_IMPACT = 49;
const WEEK_AUDIT = 50;
const WEEK_EMPTY = 51;
const TEST_WEEKS = [WEEK_IMPACT, WEEK_AUDIT, WEEK_EMPTY];

const PASSWORD = "password123";
const OWNER_EMAIL = "regen-impact-owner@test.com";
const PLAIN_COACH_EMAIL = "regen-impact-coach@test.com";
// Luciano Luengo, sumado como planificador el 2026-12-21.
const PLANNER_EMAIL = "luchoeluengo@gmail.com";

interface ImpactBody {
  sessions: number;
  approved: number;
  editedSessions: number;
  manualEdits: number;
  days: string[];
  dayIds: string[];
}

describe("regenerar la plani — impacto y auditoría", () => {
  let app: FastifyInstance;
  let ownerId: number;
  let ownerToken: string;
  let plainCoachToken: string;
  let plannerToken: string;

  async function cleanTestWeeks(): Promise<void> {
    // La cascada se lleva bloques, prescripciones y session_edit_logs.
    await app.db
      .delete(schema.sessions)
      .where(
        and(
          tenantWhere(schema.sessions, TEMPLO_CTX),
          inArray(schema.sessions.week, TEST_WEEKS),
        ),
      );
    await app.db
      .delete(schema.auditLog)
      .where(
        and(
          tenantWhere(schema.auditLog, TEMPLO_CTX),
          eq(schema.auditLog.action, "sessions_regenerated"),
          inArray(schema.auditLog.targetId, TEST_WEEKS),
        ),
      );
  }

  async function seedSession(params: {
    week: number;
    day: string;
    level: string;
    levelGroup: string;
    status?: "pending_review" | "approved";
    goalPlanType?: string;
    /** Acciones a registrar en session_edit_logs para esta sesión. */
    edits?: string[];
  }): Promise<number> {
    const dayId = params.goalPlanType
      ? `GP-${params.goalPlanType}-W${params.week}-${params.day}-${params.level}`
      : `W${params.week}-${params.day}-${params.level}`;
    const [result] = await app.db.insert(schema.sessions).values({
      dayId,
      week: params.week,
      day: params.day,
      levelGroup: params.levelGroup,
      blockCount: 0,
      status: params.status ?? "pending_review",
      goalPlanType: params.goalPlanType ?? null,
    });
    const sessionId = Number(result.insertId);
    for (const action of params.edits ?? []) {
      await app.db
        .insert(schema.sessionEditLogs)
        .values({ sessionId, userId: ownerId, action });
    }
    return sessionId;
  }

  async function postImpact(
    token: string | null,
    body: Record<string, unknown>,
  ) {
    return app.inject({
      method: "POST",
      url: "/api/admin/generate/impact",
      headers: token ? { authorization: `Bearer ${token}` } : {},
      payload: body,
    });
  }

  async function readAuditRows(week: number) {
    return app.db
      .select()
      .from(schema.auditLog)
      .where(
        and(
          tenantWhere(schema.auditLog, TEMPLO_CTX),
          eq(schema.auditLog.action, "sessions_regenerated"),
          eq(schema.auditLog.targetId, week),
        ),
      );
  }

  async function countSessions(week: number): Promise<number> {
    const rows = await app.db
      .select({ id: schema.sessions.id })
      .from(schema.sessions)
      .where(
        and(
          tenantWhere(schema.sessions, TEMPLO_CTX),
          eq(schema.sessions.week, week),
        ),
      );
    return rows.length;
  }

  beforeAll(async () => {
    app = await createTestApp();

    ownerId = await createStaffUser(app, {
      email: OWNER_EMAIL,
      password: PASSWORD,
      firstName: "Dueño",
      lastName: "Regenerar",
      role: "owner",
      branchId: 1,
    });
    await createStaffUser(app, {
      email: PLAIN_COACH_EMAIL,
      password: PASSWORD,
      firstName: "Profe",
      lastName: "Común",
      role: "coach",
      branchId: 1,
    });
    await createStaffUser(app, {
      email: PLANNER_EMAIL,
      password: PASSWORD,
      firstName: "Luciano",
      lastName: "Luengo",
      role: "coach",
      branchId: 1,
    });
    ownerToken = await getAuthToken(app, OWNER_EMAIL, PASSWORD);
    plainCoachToken = await getAuthToken(app, PLAIN_COACH_EMAIL, PASSWORD);
    plannerToken = await getAuthToken(app, PLANNER_EMAIL, PASSWORD);

    await cleanTestWeeks();

    // ── Semana 49: la que mide el impacto ────────────────────────────────
    // Martes completo (6 niveles): 2 aprobadas, 3 cambios a mano en 2 sesiones.
    await seedSession({
      week: WEEK_IMPACT,
      day: "martes",
      level: "alfa",
      levelGroup: "alfa_delta",
      status: "approved",
      // initium_sync es el espejo automático de una edición: NO cuenta.
      edits: ["prescription_edit", "prescription_edit", "initium_sync"],
    });
    await seedSession({
      week: WEEK_IMPACT,
      day: "martes",
      level: "delta",
      levelGroup: "alfa_delta",
      edits: ["exercise_swap"],
    });
    await seedSession({
      week: WEEK_IMPACT,
      day: "martes",
      level: "kairos",
      levelGroup: "alfa_delta",
      // Solo espejos: esta sesión NO cuenta como "con cambios a mano".
      edits: ["initium_sync", "initium_sync"],
    });
    await seedSession({
      week: WEEK_IMPACT,
      day: "martes",
      level: "sigma",
      levelGroup: "sigma",
      status: "approved",
    });
    await seedSession({
      week: WEEK_IMPACT,
      day: "martes",
      level: "omega",
      levelGroup: "omega",
    });
    await seedSession({
      week: WEEK_IMPACT,
      day: "martes",
      level: "spartan",
      levelGroup: "omega",
    });
    // Miércoles: una sola sesión, con 1 cambio a mano.
    await seedSession({
      week: WEEK_IMPACT,
      day: "miercoles",
      level: "alfa",
      levelGroup: "alfa_delta",
      edits: ["format_change"],
    });
    // Plan por objetivo del mismo martes: regenerar NUNCA lo toca.
    await seedSession({
      week: WEEK_IMPACT,
      day: "martes",
      level: "alfa",
      levelGroup: "alfa_delta",
      status: "approved",
      goalPlanType: "regenimpact",
      edits: ["prescription_edit"],
    });
  });

  afterAll(async () => {
    await cleanTestWeeks();
    await app.close();
  });

  describe("POST /admin/generate/impact", () => {
    it("semana entera: cuenta todo lo de la semana y deja afuera el plan por objetivo", async () => {
      const res = await postImpact(ownerToken, { week: WEEK_IMPACT });

      expect(res.statusCode).toBe(200);
      const body = res.json<ImpactBody>();
      expect(body.sessions).toBe(7);
      expect(body.approved).toBe(2);
      // 2 (alfa) + 1 (delta) + 1 (miércoles alfa). Los initium_sync no cuentan.
      expect(body.manualEdits).toBe(4);
      // alfa y delta del martes + alfa del miércoles. kairos solo tiene espejos.
      expect(body.editedSessions).toBe(3);
      expect(body.days).toEqual(["martes", "miercoles"]);
      expect(body.dayIds).toHaveLength(7);
      expect(body.dayIds.some((id) => id.startsWith("GP-"))).toBe(false);
      expect(body.dayIds).toContain(`W${WEEK_IMPACT}-miercoles-alfa`);
    });

    it("un día: solo las 6 sesiones de ese día", async () => {
      const res = await postImpact(ownerToken, {
        week: WEEK_IMPACT,
        days: ["martes"],
      });

      expect(res.statusCode).toBe(200);
      const body = res.json<ImpactBody>();
      expect(body.sessions).toBe(6);
      expect(body.approved).toBe(2);
      expect(body.manualEdits).toBe(3);
      expect(body.editedSessions).toBe(2);
      expect(body.days).toEqual(["martes"]);
    });

    it("un día + un grupo de nivel: solo los niveles de ese grupo", async () => {
      const sigma = await postImpact(ownerToken, {
        week: WEEK_IMPACT,
        days: ["martes"],
        levelGroups: ["sigma"],
      });
      expect(sigma.statusCode).toBe(200);
      expect(sigma.json<ImpactBody>()).toMatchObject({
        sessions: 1,
        approved: 1,
        manualEdits: 0,
        editedSessions: 0,
        days: ["martes"],
        dayIds: [`W${WEEK_IMPACT}-martes-sigma`],
      });

      const alfaDelta = await postImpact(ownerToken, {
        week: WEEK_IMPACT,
        days: ["martes"],
        levelGroups: ["alfa_delta"],
      });
      expect(alfaDelta.statusCode).toBe(200);
      // alfa, delta y kairos.
      expect(alfaDelta.json<ImpactBody>()).toMatchObject({
        sessions: 3,
        approved: 1,
        manualEdits: 3,
        editedSessions: 2,
      });
    });

    it("pasar el día a ROM se lleva el día COMPLETO aunque se pida un solo grupo", async () => {
      const res = await postImpact(ownerToken, {
        week: WEEK_IMPACT,
        days: ["martes"],
        levelGroups: ["sigma"],
        dayModes: { martes: "rom" },
      });

      expect(res.statusCode).toBe(200);
      const body = res.json<ImpactBody>();
      // Los 6 niveles del martes; el plan por objetivo sigue afuera.
      expect(body.sessions).toBe(6);
      expect(body.approved).toBe(2);
      expect(body.dayIds.some((id) => id.startsWith("GP-"))).toBe(false);
    });

    it("un alcance sin sesiones devuelve todo en cero", async () => {
      const res = await postImpact(ownerToken, { week: WEEK_EMPTY });

      expect(res.statusCode).toBe(200);
      expect(res.json<ImpactBody>()).toEqual({
        sessions: 0,
        approved: 0,
        editedSessions: 0,
        manualEdits: 0,
        days: [],
        dayIds: [],
      });
    });

    it("es solo lectura: después de consultar, la semana sigue igual y no hay auditoría", async () => {
      const before = await countSessions(WEEK_IMPACT);
      await postImpact(ownerToken, { week: WEEK_IMPACT });
      await postImpact(ownerToken, {
        week: WEEK_IMPACT,
        days: ["martes"],
        dayModes: { martes: "rom" },
      });

      // 7 de la plani + 1 plan por objetivo.
      expect(before).toBe(8);
      expect(await countSessions(WEEK_IMPACT)).toBe(8);
      expect(await readAuditRows(WEEK_IMPACT)).toHaveLength(0);
    });

    it("rechaza una semana fuera de rango", async () => {
      const res = await postImpact(ownerToken, { week: 0 });
      expect(res.statusCode).toBe(400);
    });

    it("sin sesión iniciada: 401", async () => {
      const res = await postImpact(null, { week: WEEK_IMPACT });
      expect(res.statusCode).toBe(401);
    });

    it("un coach que no es planificador: 403", async () => {
      const res = await postImpact(plainCoachToken, { week: WEEK_IMPACT });
      expect(res.statusCode).toBe(403);
    });

    it("un planificador de la lista (Luciano) entra aunque su rol sea coach", async () => {
      const res = await postImpact(plannerToken, {
        week: WEEK_IMPACT,
        days: ["martes"],
      });
      expect(res.statusCode).toBe(200);
      expect(res.json<ImpactBody>().sessions).toBe(6);
    });
  });

  describe("POST /admin/generate — rastro de quién regenera", () => {
    let seededIds: number[];

    beforeAll(async () => {
      // Los TRES niveles de alfa_delta, para que una generación sin
      // `regenerate` no tenga nada nuevo que crear (los saltea a los tres).
      seededIds = [
        await seedSession({
          week: WEEK_AUDIT,
          day: "martes",
          level: "alfa",
          levelGroup: "alfa_delta",
          status: "approved",
          edits: ["prescription_edit"],
        }),
        await seedSession({
          week: WEEK_AUDIT,
          day: "martes",
          level: "delta",
          levelGroup: "alfa_delta",
        }),
        await seedSession({
          week: WEEK_AUDIT,
          day: "martes",
          level: "kairos",
          levelGroup: "alfa_delta",
        }),
      ];
    });

    async function postGenerate(body: Record<string, unknown>) {
      return app.inject({
        method: "POST",
        url: "/api/admin/generate",
        headers: { authorization: `Bearer ${ownerToken}` },
        payload: body,
      });
    }

    it("sin `regenerate` no borra nada ni deja auditoría", async () => {
      const res = await postGenerate({
        week: WEEK_AUDIT,
        days: ["martes"],
        levelGroups: ["alfa_delta"],
      });

      expect(res.statusCode).toBe(200);
      expect(res.json<{ skipped: number }>().skipped).toBe(3);
      const still = await app.db
        .select({ id: schema.sessions.id })
        .from(schema.sessions)
        .where(
          and(
            tenantWhere(schema.sessions, TEMPLO_CTX),
            inArray(schema.sessions.id, seededIds),
          ),
        );
      expect(still).toHaveLength(3);
      expect(await readAuditRows(WEEK_AUDIT)).toHaveLength(0);
    });

    it("regenerar un alcance vacío no deja auditoría (no se borró nada)", async () => {
      const res = await postGenerate({
        week: WEEK_EMPTY,
        days: ["jueves"],
        levelGroups: ["sigma"],
        regenerate: true,
      });

      expect(res.statusCode).toBe(200);
      expect(await readAuditRows(WEEK_EMPTY)).toHaveLength(0);
    });

    it("con `regenerate` deja UNA fila con quién, el alcance y lo que había, y borra las sesiones viejas", async () => {
      const res = await postGenerate({
        week: WEEK_AUDIT,
        days: ["martes"],
        levelGroups: ["alfa_delta"],
        regenerate: true,
      });

      expect(res.statusCode).toBe(200);

      const rows = await readAuditRows(WEEK_AUDIT);
      expect(rows).toHaveLength(1);
      const [row] = rows;
      expect(row.actorId).toBe(ownerId);
      expect(row.targetKind).toBe("session_week");
      expect(row.targetId).toBe(WEEK_AUDIT);
      expect(row.payloadJson).toMatchObject({
        week: WEEK_AUDIT,
        days: ["martes"],
        levelGroups: ["alfa_delta"],
        dayModes: null,
        deleted: {
          sessions: 3,
          approved: 1,
          editedSessions: 1,
          manualEdits: 1,
          days: ["martes"],
          dayIds: [
            `W${WEEK_AUDIT}-martes-alfa`,
            `W${WEEK_AUDIT}-martes-delta`,
            `W${WEEK_AUDIT}-martes-kairos`,
          ],
        },
      });

      // Las filas viejas ya no existen (con o sin catálogo para generar las
      // nuevas, que traerían otros ids).
      const old = await app.db
        .select({ id: schema.sessions.id })
        .from(schema.sessions)
        .where(
          and(
            tenantWhere(schema.sessions, TEMPLO_CTX),
            inArray(schema.sessions.id, seededIds),
          ),
        );
      expect(old).toHaveLength(0);
    });
  });
});
