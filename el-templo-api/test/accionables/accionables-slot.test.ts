// Fase 222, plan 05 (D-01 a D-04, D-13, D-20, DP-2, DP-3, DP-8, DP-16) — los accionables en las
// dos rutas del diálogo de la clase, por HTTP (así el schema de respuesta queda probado: si
// `accionables` no estuviera declarado, Fastify lo descartaría y llegaría vacío). Casos:
//   hoy     GET /api/admin/attendance/slot/:id/:HOY como coach: prueba, nuevo y molestia en el
//           orden de D-02; el nuevo con mal día está en dos grupos con su dato (D-19); la lista de
//           espera y el que no tiene nada quedan afuera; el que vino sin reserva entra (DP-2)
//   D-20    el grupo de prueba trae su contexto y la viñeta "Si le falta entrenamiento"
//   roles   recepción y gestión no reciben "molestia" ni una palabra del registro (D-04, D-22);
//           admin y dueño sí
//   futura  GET /api/admin/scheduling/schedules/:id/detail?date=FUTURO como coach: prueba, vuelve
//           y molestia; el sueño de hoy no cuenta para una clase futura (DP-3); la lista de
//           espera y la reserva cancelada no entran (DP-2)
//   fila 6  la reserva Wellhub sin visitas ni membresía sale en "nuevo", día 1 (hoy y futura)
//   futura  como recepción: sin "molestia" (DP-8)
//   D-13    un texto cambiado por el dueño se ve en el próximo pedido de la clase
import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import type { FastifyInstance } from "fastify";
import { eq, like } from "drizzle-orm";
import {
  cleanAllTestData,
  createStaffUser,
  createTestApp,
  getAuthToken,
} from "../helpers";
import * as schema from "../../src/db/schema";
import { addDays, todayInTz } from "../../src/modules/shared/date-utils";
import { TENANT_TEMPLO } from "../fixtures/second-tenant";
import {
  readComienzoDesde,
  setComienzoDesde,
} from "../fixtures/comienzo-desde";
import type {
  AccionableGroupKey,
  AccionableText,
  AccionablesView,
} from "../../src/modules/accionables/types";

const SEDE_TZ = "America/Argentina/Buenos_Aires";
const STAFF_PASSWORD = "staffpass222";

const TEXTO_NUEVO: AccionableText = {
  context: "Texto editado por gerencia para la prueba.",
  bullets: [
    { lead: "Primero", body: "recibilo con calma." },
    { lead: "Segundo", body: "mirá cómo se mueve." },
    { lead: "Tercero", body: "preguntale cómo salió." },
  ],
};

describe("Accionables en las dos rutas del diálogo de la clase", () => {
  let app: FastifyInstance;
  let branchId: number;
  let scheduleId: number;
  let planId: number;
  let gymName: string;
  let HOY: string;
  let FUTURO: string;
  let seq = 0;
  const tokens: Record<string, string> = {};

  // Alumnos de la vista de hoy
  let hoyTrial: number;
  let hoyNuevo: number;
  let hoyEspera: number;
  let hoyNada: number;
  let hoyWalkIn: number;
  let hoyWellhub: number;
  // Alumnos de la vista futura
  let futTrial: number;
  let futEspalda: number;
  let futSueno: number;
  let futVuelve: number;
  let futEspera: number;
  let futCancelado: number;
  let futWellhub: number;

  // ─── seeds directos ───────────────────────────────────────────────────────

  async function insertMember(): Promise<number> {
    seq += 1;
    const [res] = await app.db.insert(schema.users).values({
      email: `acc-slot-${seq}-${Date.now()}@test.com`,
      passwordHash: "x",
      firstName: "Alumno",
      lastName: `S${seq}`,
      role: "member",
      status: "activo",
      branchId,
    });
    return Number(res.insertId);
  }

  async function subscribe(userId: number, startDate: string): Promise<void> {
    await app.db.insert(schema.subscriptions).values({
      userId,
      planId,
      branchId,
      status: "active",
      startDate,
      endDate: addDays(startDate, 30),
      pricePaid: 15000,
      priceTypeApplied: "regular",
      membershipKind: "paga",
    });
  }

  async function book(
    memberId: number,
    bookingDate: string,
    opts: {
      status?: "reservado" | "lista_espera" | "cancelado";
      isTrial?: boolean;
      source?: "wellhub";
    } = {},
  ): Promise<void> {
    const status = opts.status ?? "reservado";
    await app.db.insert(schema.bookings).values({
      memberId,
      scheduleId,
      bookingDate,
      status,
      isTrial: opts.isTrial ?? false,
      source: opts.source ?? null,
      waitlistPosition: status === "lista_espera" ? 1 : null,
    });
  }

  async function attend(memberId: number, sessionDate: string): Promise<void> {
    await app.db.insert(schema.attendance).values({
      memberId,
      branchId,
      scheduleId,
      sessionDate,
      checkedInAt: new Date(`${sessionDate}T13:05:00Z`),
      source: "qr",
    });
  }

  async function seedCheckIn(
    userId: number,
    questionType: "energy" | "soreness" | "sleep",
    value: string,
    date: string,
    bodyArea?: string,
  ): Promise<void> {
    await app.db.insert(schema.checkInResponses).values({
      userId,
      questionType,
      value,
      bodyArea: bodyArea ?? null,
      date,
    });
  }

  async function crearStaff(role: string): Promise<string> {
    seq += 1;
    const email = `staff-222-slot-${role}-${seq}-${Date.now().toString(36)}@test.com`;
    await createStaffUser(app, {
      email,
      password: STAFF_PASSWORD,
      firstName: "Staff",
      lastName: `Slot${seq}`,
      role,
      branchId,
      country: "AR",
    });
    return getAuthToken(app, email, STAFF_PASSWORD);
  }

  // ─── pedidos ──────────────────────────────────────────────────────────────

  interface Pedido {
    status: number;
    body: string;
    view: AccionablesView;
  }

  async function pedirHoy(token: string): Promise<Pedido> {
    const res = await app.inject({
      method: "GET",
      url: `/api/admin/attendance/slot/${scheduleId}/${HOY}`,
      headers: { authorization: `Bearer ${token}` },
    });
    const parsed = JSON.parse(res.body) as { accionables?: AccionablesView };
    return {
      status: res.statusCode,
      body: res.body,
      view: parsed.accionables as AccionablesView,
    };
  }

  async function pedirFutura(token: string): Promise<Pedido> {
    const res = await app.inject({
      method: "GET",
      url: `/api/admin/scheduling/schedules/${scheduleId}/detail?date=${FUTURO}`,
      headers: { authorization: `Bearer ${token}` },
    });
    const parsed = JSON.parse(res.body) as { accionables?: AccionablesView };
    return {
      status: res.statusCode,
      body: res.body,
      view: parsed.accionables as AccionablesView,
    };
  }

  function keys(view: AccionablesView): AccionableGroupKey[] {
    return view.groups.map((g) => g.key);
  }

  /** memberId → dato, del grupo `key` (vacío si el grupo no vino). */
  function membersOf(
    view: AccionablesView,
    key: AccionableGroupKey,
  ): Map<number, string | null> {
    const group = view.groups.find((g) => g.key === key);
    return new Map((group?.members ?? []).map((m) => [m.memberId, m.detail]));
  }

  let comienzoDesdeOriginal: string | null;

  async function clearOwnKeys(): Promise<void> {
    // `tenant_settings` no se limpia con `cleanAllTestData`: se borra la propia clave.
    await app.db
      .delete(schema.tenantSettings)
      .where(like(schema.tenantSettings.settingKey, "accionables.text.%"));
  }

  beforeAll(async () => {
    app = await createTestApp();
    // 222.1 DP-15: nadie elegible para El comienzo, así el texto de Nuevo es el de siempre.
    comienzoDesdeOriginal = await readComienzoDesde(app);
    await setComienzoDesde(app, "9999-12-31");
    await clearOwnKeys();
    await cleanAllTestData(app);
    HOY = todayInTz(SEDE_TZ);
    FUTURO = addDays(HOY, 2);

    const [tenant] = await app.db
      .select({ name: schema.tenants.name })
      .from(schema.tenants)
      .where(eq(schema.tenants.id, TENANT_TEMPLO));
    gymName = tenant.name;

    const stamp = Date.now().toString(36);
    const [branch] = await app.db.insert(schema.branches).values({
      name: `Sede ${stamp}`,
      code: `AS${stamp}`.slice(0, 20),
      country: "AR",
      timezone: SEDE_TZ,
    });
    branchId = Number(branch.insertId);

    const [activity] = await app.db.insert(schema.activities).values({
      name: `Act-${stamp}`,
    });
    const [sched] = await app.db.insert(schema.schedules).values({
      activityId: Number(activity.insertId),
      branchId,
      dayOfWeek: 1,
      startTime: "10:00",
      endTime: "11:00",
      isActive: true,
    });
    scheduleId = Number(sched.insertId);

    const [plan] = await app.db.insert(schema.subscriptionPlans).values({
      name: `Plan ${stamp}`,
      planTier: "flex",
      bookingMode: "flexible",
      planCategory: "presencial",
      priceRegular: 15000,
      priceZero: 10000,
      durationDays: 30,
      classesPerWeek: 3,
      isTrial: false,
    });
    planId = Number(plan.insertId);

    for (const role of [
      "coach",
      "recepcion",
      "gestion",
      "admin",
      "owner",
    ] as const) {
      tokens[role] = await crearStaff(role);
    }

    // ── Vista de hoy ──
    hoyTrial = await insertMember();
    await book(hoyTrial, HOY, { isTrial: true });

    hoyNuevo = await insertMember();
    await subscribe(hoyNuevo, addDays(HOY, -8));
    await book(hoyNuevo, HOY);
    await seedCheckIn(hoyNuevo, "sleep", "mal", HOY);

    // En lista de espera, también nuevo y con mal día: no entra en ningún grupo (DP-2).
    hoyEspera = await insertMember();
    await subscribe(hoyEspera, addDays(HOY, -8));
    await book(hoyEspera, HOY, { status: "lista_espera" });
    await seedCheckIn(hoyEspera, "sleep", "mal", HOY);

    // Membresía vieja y ninguna novedad: sin inicio sería una persona de prueba (auditoría 2026-12-08, fila 3).
    hoyNada = await insertMember();
    await subscribe(hoyNada, addDays(HOY, -100));
    await book(hoyNada, HOY);

    // Vino sin reserva (walk-in): entra en los grupos (DP-2).
    hoyWalkIn = await insertMember();
    await subscribe(hoyWalkIn, addDays(HOY, -3));
    await attend(hoyWalkIn, HOY);

    // Auditoría 2026-12-08 (fila 6): anotada por Wellhub, sin ninguna visita ni membresía → nuevo.
    hoyWellhub = await insertMember();
    await book(hoyWellhub, HOY, { source: "wellhub" });

    // ── Vista futura ──
    futTrial = await insertMember();
    await book(futTrial, FUTURO, { isTrial: true });

    // Los tres de abajo tienen membresía vieja: sin inicio serían personas de prueba (fila 3).
    futEspalda = await insertMember();
    await subscribe(futEspalda, addDays(HOY, -100));
    await book(futEspalda, FUTURO);
    await seedCheckIn(futEspalda, "soreness", "moderada", HOY, "espalda");

    // El sueño de hoy no cuenta para una clase futura (DP-3).
    futSueno = await insertMember();
    await subscribe(futSueno, addDays(HOY, -100));
    await book(futSueno, FUTURO);
    await seedCheckIn(futSueno, "sleep", "mal", HOY);

    futVuelve = await insertMember();
    await subscribe(futVuelve, addDays(HOY, -100));
    await book(futVuelve, FUTURO);
    await attend(futVuelve, addDays(HOY, -20));

    // En lista de espera y con ausencia larga: sin el filtro estaría en "vuelve" (DP-2).
    futEspera = await insertMember();
    await book(futEspera, FUTURO, { status: "lista_espera" });
    await attend(futEspera, addDays(HOY, -20));

    // Reserva de prueba cancelada: no entra.
    futCancelado = await insertMember();
    await book(futCancelado, FUTURO, { status: "cancelado", isTrial: true });

    // Auditoría 2026-12-08 (fila 6): primera visita por Wellhub en una clase futura → nuevo, día 1.
    futWellhub = await insertMember();
    await book(futWellhub, FUTURO, { source: "wellhub" });
  });

  afterEach(async () => {
    await clearOwnKeys();
  });

  afterAll(async () => {
    await setComienzoDesde(app, comienzoDesdeOriginal);
    await clearOwnKeys();
    await cleanAllTestData(app);
    await app.close();
  });

  // ─── vista de hoy ─────────────────────────────────────────────────────────

  it("hoy como coach: prueba, nuevo y molestia en orden, con el doble grupo y su dato", async () => {
    const { status, view } = await pedirHoy(tokens.coach);
    expect(status).toBe(200);

    // D-02: orden fijo, sin grupos vacíos (ni celebrar ni vuelve).
    expect(keys(view)).toEqual(["prueba", "nuevo", "molestia"]);
    // Título del bloque sin grupo: viaja con la vista (el schema de la respuesta lo declara).
    expect(view.restTitle).toBe("Sin novedades");

    // La persona de prueba, sin datos de cuestionario: entra sin línea (null).
    expect([...membersOf(view, "prueba").keys()]).toEqual([hoyTrial]);

    // D-01 / D-19: el nuevo con mal día está en dos grupos, cada uno con su dato.
    const nuevo = membersOf(view, "nuevo");
    expect(nuevo.get(hoyNuevo)).toBe("día 9 · 1.ª clase");
    const molestia = membersOf(view, "molestia");
    expect(molestia.get(hoyNuevo)).toBe("durmió mal (hoy)");

    // DP-2: el que vino sin reserva entra; el orden es el de la lista (reservas y luego walk-ins).
    expect(nuevo.get(hoyWalkIn)).toBe("día 4 · 1.ª clase");
    // Auditoría 2026-12-08 (fila 6): la anotada por Wellhub sin visitas es "día 1" (su reserva va antes).
    expect(nuevo.get(hoyWellhub)).toBe("día 1 · 1.ª clase");
    expect([...nuevo.keys()]).toEqual([hoyNuevo, hoyWellhub, hoyWalkIn]);

    // DP-2: la lista de espera no entra en ningún grupo; el que no tiene nada tampoco.
    const enGrupos = view.groups.flatMap((g) =>
      g.members.map((m) => m.memberId),
    );
    expect(enGrupos).not.toContain(hoyEspera);
    expect(enGrupos).not.toContain(hoyNada);
  });

  it("D-20: el grupo de prueba trae su contexto y la viñeta 'Si le falta entrenamiento'", async () => {
    const { view } = await pedirHoy(tokens.coach);
    const prueba = view.groups.find((g) => g.key === "prueba");

    expect(prueba?.title).toBe("Sesión de prueba");
    expect(prueba?.context).toBe(`Es su primera vez en ${gymName}.`);
    expect(prueba?.bullets).toHaveLength(3);
    expect(prueba?.bullets[1].lead).toBe("Si le falta entrenamiento");
    expect(
      prueba?.bullets[1].body.startsWith("no le exijas el bloque completo"),
    ).toBe(true);
  });

  it("hoy: recepción y gestión no reciben 'molestia' ni nada del registro (D-04, D-22)", async () => {
    for (const rol of ["recepcion", "gestion"]) {
      const { status, body, view } = await pedirHoy(tokens[rol]);
      expect(status).toBe(200);
      expect(keys(view)).not.toContain("molestia");
      expect(keys(view)).toEqual(["prueba", "nuevo"]);
      expect(body).not.toContain("durmió");
    }
  });

  it("hoy: admin y dueño sí reciben 'molestia'", async () => {
    for (const rol of ["admin", "owner"]) {
      const { status, view } = await pedirHoy(tokens[rol]);
      expect(status).toBe(200);
      expect(keys(view)).toContain("molestia");
      expect(membersOf(view, "molestia").get(hoyNuevo)).toBe(
        "durmió mal (hoy)",
      );
    }
  });

  // ─── vista futura ─────────────────────────────────────────────────────────

  it("futura como coach: prueba, vuelve y molestia (solo la molestia moderada, DP-3)", async () => {
    const { status, view } = await pedirFutura(tokens.coach);
    expect(status).toBe(200);
    expect(keys(view)).toEqual(["prueba", "nuevo", "vuelve", "molestia"]);
    expect(view.restTitle).toBe("Sin novedades");

    // La reserva de prueba cancelada no entra.
    expect([...membersOf(view, "prueba").keys()]).toEqual([futTrial]);

    // DP-3: el sueño de hoy no cuenta para una clase futura; la molestia moderada sí.
    const molestia = membersOf(view, "molestia");
    expect([...molestia.keys()]).toEqual([futEspalda]);
    expect(molestia.get(futEspalda)).toBe("molestia moderada en espalda (hoy)");
    expect(molestia.has(futSueno)).toBe(false);

    // Auditoría 2026-12-08 (fila 6): primera visita por Wellhub en una clase futura → día 1.
    expect([...membersOf(view, "nuevo").keys()]).toEqual([futWellhub]);
    expect(membersOf(view, "nuevo").get(futWellhub)).toBe("día 1 · 1.ª clase");

    // Última asistencia en HOY-20 y clase en HOY+2: 22 días. Futuro → "vuelve".
    const vuelve = membersOf(view, "vuelve");
    expect(vuelve.get(futVuelve)).toBe("vuelve después de 22 días");

    // DP-2: la lista de espera no entra en ningún grupo.
    const enGrupos = view.groups.flatMap((g) =>
      g.members.map((m) => m.memberId),
    );
    expect(enGrupos).not.toContain(futEspera);
    expect(enGrupos).not.toContain(futCancelado);
  });

  it("futura como recepción: sin 'molestia' (D-04, DP-8)", async () => {
    const { status, body, view } = await pedirFutura(tokens.recepcion);
    expect(status).toBe(200);
    expect(keys(view)).not.toContain("molestia");
    expect(keys(view)).toEqual(["prueba", "nuevo", "vuelve"]);
    expect(body).not.toContain("molestia moderada");
  });

  it("futura como gestión: sin 'molestia'; como admin y dueño: con 'molestia'", async () => {
    expect(keys((await pedirFutura(tokens.gestion)).view)).not.toContain(
      "molestia",
    );
    for (const rol of ["admin", "owner"]) {
      expect(keys((await pedirFutura(tokens[rol])).view)).toContain("molestia");
    }
  });

  // ─── textos editados (D-13) ───────────────────────────────────────────────

  it("D-13: un texto cambiado por el dueño se ve en el próximo pedido de la clase", async () => {
    const antes = await pedirHoy(tokens.coach);
    expect(antes.view.groups.find((g) => g.key === "prueba")?.context).toBe(
      `Es su primera vez en ${gymName}.`,
    );

    const put = await app.inject({
      method: "PUT",
      url: "/api/admin/attendance/accionables/texts/prueba",
      headers: { authorization: `Bearer ${tokens.owner}` },
      payload: TEXTO_NUEVO as unknown as Record<string, unknown>,
    });
    expect(put.statusCode).toBe(200);

    const despues = await pedirHoy(tokens.coach);
    const prueba = despues.view.groups.find((g) => g.key === "prueba");
    expect(prueba?.context).toBe(TEXTO_NUEVO.context);
    expect(prueba?.bullets).toEqual(TEXTO_NUEVO.bullets);

    // La vista futura lee el mismo texto.
    const futura = await pedirFutura(tokens.coach);
    expect(futura.view.groups.find((g) => g.key === "prueba")?.context).toBe(
      TEXTO_NUEVO.context,
    );
  });
});
