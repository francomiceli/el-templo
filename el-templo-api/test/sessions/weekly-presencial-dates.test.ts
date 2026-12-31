// Reforma de Entrenar (2026-12): `GET /api/sessions/weekly` devuelve `presencialDates`, los días de
// la semana en que el socio marcó asistencia a una clase presencial. El check-in se espeja en
// `completed_sessions` con goal_plan_type='presencial', así que ese día ya venía en
// `completedDates`; la app necesita distinguirlo de "terminó la sesión en la app" para que,
// durante la clase, las tarjetas de bloque de Entrenar abran los ejercicios.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import * as schema from "../../src/db/schema";
import { createTestApp, getAuthToken, registerUser } from "../helpers";
import {
  tenantValues,
  type TenantContext,
} from "../../src/modules/shared/tenant";

// Archivo single-tenant (solo El Templo): filtro preciso, no exencion.
const CTX_TEMPLO: TenantContext = { tenantId: 1 };

// Semana fija (lunes a domingo): el endpoint recibe la semana por parámetro, no mira el reloj.
const WEEK_START = "2026-02-09";
const LUNES = "2026-02-09";
const MARTES = "2026-02-10";
const MIERCOLES = "2026-02-11";
const JUEVES = "2026-02-12";
const LUNES_SIGUIENTE = "2026-02-16";

interface WeeklyBody {
  completedDates: string[];
  presencialDates: string[];
}

describe("GET /api/sessions/weekly: presencialDates (reforma de Entrenar)", () => {
  let app: FastifyInstance;

  async function nuevoSocio(email: string): Promise<{
    id: number;
    token: string;
  }> {
    const reg = await registerUser(app, {
      email,
      password: "password123",
      branchId: 1,
    });
    const id = (reg.user as { id: number }).id;
    const token = await getAuthToken(app, email, "password123");

    // Phase 104 R7: /sessions/* exige una vista. Suscripción presencial activa, como en
    // sessions.test.ts.
    const [plan] = await app.db
      .insert(schema.subscriptionPlans)
      .values({
        name: `Test Presencial Plan (${email})`,
        planTier: "flex",
        bookingMode: "flexible",
        planCategory: "presencial",
        priceRegular: 15000,
        priceZero: 10000,
        durationDays: 30,
        classesPerWeek: 3,
      })
      .$returningId();
    await app.db.insert(schema.subscriptions).values({
      userId: id,
      planId: plan.id,
      branchId: 1,
      status: "active",
      startDate: new Date().toISOString().split("T")[0],
      pricePaid: 15000,
      priceTypeApplied: "regular",
    });
    return { id, token };
  }

  /** Fila de `completed_sessions`: el espejo del check-in o una sesión terminada en la app */
  async function insertarSesion(
    userId: number,
    date: string,
    tipo: "presencial" | "app",
  ): Promise<void> {
    await app.db.insert(schema.completedSessions).values(
      tenantValues(CTX_TEMPLO, {
        userId,
        dayId: tipo === "presencial" ? `presencial-${date}` : `W1-${date}-alfa`,
        sessionLevel: "alfa" as const,
        date,
        branchId: 1,
        startedAt: new Date(),
        completedAt: new Date(),
        blocksCompleted: ["NUCLEUS"],
        goalPlanType: tipo === "presencial" ? "presencial" : null,
      }),
    );
  }

  async function weekly(token: string): Promise<WeeklyBody> {
    const res = await app.inject({
      method: "GET",
      url: `/api/sessions/weekly?weekStart=${WEEK_START}`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(200);
    return JSON.parse(res.body) as WeeklyBody;
  }

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it("sin asistencias ni sesiones: presencialDates viene como lista vacía", async () => {
    const socio = await nuevoSocio("weekly-presencial-vacio@test.com");

    const body = await weekly(socio.token);

    expect(body.presencialDates).toEqual([]);
    expect(body.completedDates).toEqual([]);
  });

  it("el día con check-in va en presencialDates y en completedDates, el de la app solo en completedDates", async () => {
    const socio = await nuevoSocio("weekly-presencial-mixto@test.com");
    await insertarSesion(socio.id, MARTES, "presencial");
    await insertarSesion(socio.id, MIERCOLES, "app");

    const body = await weekly(socio.token);

    expect(body.presencialDates).toEqual([MARTES]);
    expect([...body.completedDates].sort()).toEqual([MARTES, MIERCOLES]);
  });

  it("clase y sesión en la app el mismo día: el día aparece una sola vez en presencialDates", async () => {
    const socio = await nuevoSocio("weekly-presencial-doble@test.com");
    await insertarSesion(socio.id, JUEVES, "presencial");
    await insertarSesion(socio.id, JUEVES, "app");

    const body = await weekly(socio.token);

    expect(body.presencialDates).toEqual([JUEVES]);
  });

  it("una asistencia de otra semana no entra", async () => {
    const socio = await nuevoSocio("weekly-presencial-otra-semana@test.com");
    await insertarSesion(socio.id, LUNES_SIGUIENTE, "presencial");
    await insertarSesion(socio.id, LUNES, "presencial");

    const body = await weekly(socio.token);

    expect(body.presencialDates).toEqual([LUNES]);
  });

  it("la asistencia de otro socio no se filtra", async () => {
    const quienFue = await nuevoSocio("weekly-presencial-fue@test.com");
    const quienNoFue = await nuevoSocio("weekly-presencial-no-fue@test.com");
    await insertarSesion(quienFue.id, MARTES, "presencial");

    const body = await weekly(quienNoFue.token);

    expect(body.presencialDates).toEqual([]);
    expect(body.completedDates).toEqual([]);
  });
});
