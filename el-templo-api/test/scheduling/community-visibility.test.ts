/**
 * Fase 214 Plan 16 (D-05, D-06, D-07, D-09, D-11, D-47): visibilidad del alumno
 * en la lista de anotados.
 *
 * - `PUT /api/members/scheduling/attendees/visibility` guarda la preferencia.
 * - `POST /api/members/scheduling/attendees/notice-seen` marca el aviso
 *   (idempotente: la primera marca no se pisa).
 * - `GET /api/auth/me` devuelve `communityVisible` (efectiva) y
 *   `communityNoticeSeen`.
 * - `getViewerCommunityState` decide `hasPlanInEffect` por `activeMemberExists`
 *   y no por `users.status` (blocker 2 del verificador).
 *
 * Las fechas se calculan relativas a hoy en la zona de la sede (nada fijo) y no
 * hay ids de `users` hardcodeados. El caso de punta a punta de `sin_plan` en la
 * lista lo cubre el plan 17.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import {
  createTestApp,
  createTestPlan,
  getAuthToken,
  registerUser,
  cleanAllTestData,
  todayStr,
} from "../helpers";
import * as schema from "../../src/db/schema";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../../src/modules/shared/tenant";
import { TENANT_TEMPLO } from "../fixtures/second-tenant";
import { getViewerCommunityState } from "../../src/modules/scheduling/community-service";
import {
  DEFAULT_TENANT_TIMEZONE,
  addDays,
  todayInTz,
} from "../../src/modules/shared/date-utils";

const MEMBER_URL = "/api/members/scheduling";
const CTX: TenantContext = { tenantId: TENANT_TEMPLO };

interface MeBody {
  communityVisible: boolean;
  communityNoticeSeen: boolean;
  communityGeneral: boolean;
  communityAttendees: boolean;
  communityOlimpo: boolean;
  communityOlimpoAllowed: boolean;
}

/** Misma fecha con `years` años menos (la fecha local de la sede es la de hoy). */
function yearsAgo(today: string, years: number): string {
  const md = today.slice(4) === "-02-29" ? "-02-28" : today.slice(4);
  return `${Number(today.slice(0, 4)) - years}${md}`;
}

describe("Fase 214-16: visibilidad de la comunidad (D-05, D-06, D-47)", () => {
  let app: FastifyInstance;
  let testBranchId: number;
  let testBranchToday: string;
  let adminToken: string;
  let planId: number;
  let esBranchId: number | null = null;
  let seq = 0;

  beforeAll(async () => {
    app = await createTestApp();
    const [branch] = await app.db
      .select({ id: schema.branches.id, tz: schema.branches.timezone })
      .from(schema.branches)
      .where(eq(schema.branches.isVirtual, false))
      .limit(1);
    testBranchId = branch.id;
    testBranchToday = todayInTz(branch.tz ?? DEFAULT_TENANT_TIMEZONE);

    adminToken = await getAuthToken(app, "admin@test.com", "adminpass123");
  });

  afterAll(async () => {
    await cleanAllTestData(app);
    if (esBranchId !== null) {
      await app.db
        .delete(schema.branches)
        .where(eq(schema.branches.id, esBranchId));
    }
    await app.close();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    // `cleanAllTestData` borra `subscription_plans`: el plan se crea DESPUÉS de
    // limpiar, en cada caso (creado en `beforeAll` el INSERT de la suscripción
    // fallaba por la FK `subscriptions_plan_id_subscription_plans_id_fk`).
    const plan = await createTestPlan(app, adminToken, {
      name: `Plan comunidad 214-16 ${Date.now()}`,
    });
    planId = plan.id;
  });

  /** Registra un socio (freemium, en la sede de prueba) y devuelve su id y token. */
  async function crearSocio(
    campos: {
      dateOfBirth?: string | null;
      status?: "freemium" | "activo" | "wellhub";
      branchId?: number;
    } = {},
  ): Promise<{ id: number; token: string }> {
    seq += 1;
    const email = `comunidad-${seq}-${Date.now()}@test.com`;
    const registered = await registerUser(app, {
      email,
      password: "pass123456",
      branchId: testBranchId,
    });
    const id = (registered.user as { id: number }).id;
    const cambios: Partial<typeof schema.users.$inferInsert> = {};
    if (campos.dateOfBirth !== undefined) {
      cambios.dateOfBirth = campos.dateOfBirth;
    }
    if (campos.status !== undefined) cambios.status = campos.status;
    if (campos.branchId !== undefined) cambios.branchId = campos.branchId;
    if (Object.keys(cambios).length > 0) {
      await app.db
        .update(schema.users)
        .set(cambios)
        .where(and(tenantWhere(schema.users, CTX), eq(schema.users.id, id)));
    }
    const token = await getAuthToken(app, email, "pass123456");
    return { id, token };
  }

  /** Sede de España (se crea una vez y se borra en `afterAll`). */
  async function sedeEs(): Promise<number> {
    if (esBranchId === null) {
      const [{ id }] = await app.db
        .insert(schema.branches)
        .values({
          name: "Sede ES 214-16",
          code: "T21416-ES",
          country: "ES",
        })
        .$returningId();
      esBranchId = id;
    }
    return esBranchId;
  }

  async function siembraSuscripcion(
    userId: number,
    endDate: string | null,
    startDate: string,
  ): Promise<void> {
    await app.db.insert(schema.subscriptions).values({
      tenantId: TENANT_TEMPLO,
      userId,
      planId,
      branchId: testBranchId,
      status: "active",
      startDate,
      endDate,
      pricePaid: 15000,
      currency: "ARS",
      priceTypeApplied: "regular",
    });
  }

  async function me(token: string): Promise<MeBody> {
    const res = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode, res.body).toBe(200);
    return JSON.parse(res.body) as MeBody;
  }

  function put(token: string, payload: unknown) {
    return app.inject({
      method: "PUT",
      url: `${MEMBER_URL}/attendees/visibility`,
      headers: { authorization: `Bearer ${token}` },
      payload: payload as Record<string, unknown>,
    });
  }

  function postNoticeSeen(token: string) {
    return app.inject({
      method: "POST",
      url: `${MEMBER_URL}/attendees/notice-seen`,
      headers: { authorization: `Bearer ${token}` },
    });
  }

  async function perfil(userId: number) {
    const [row] = await app.db
      .select({
        visible: schema.memberProfiles.communityVisible,
        general: schema.memberProfiles.communityGeneral,
        olimpo: schema.memberProfiles.communityOlimpo,
        noticeSeenAt: schema.memberProfiles.communityNoticeSeenAt,
      })
      .from(schema.memberProfiles)
      .where(
        and(
          tenantWhere(schema.memberProfiles, CTX),
          eq(schema.memberProfiles.userId, userId),
        ),
      )
      .limit(1);
    return row;
  }

  // ── Plan vigente (blocker 2): activeMemberExists, nunca users.status ───────

  it("status 'activo' con su única suscripción VENCIDA no tiene plan en vigor (hasPlanInEffect false)", async () => {
    const socio = await crearSocio({ status: "activo" });
    await siembraSuscripcion(
      socio.id,
      addDays(todayStr(), -10),
      addDays(todayStr(), -40),
    );

    const estado = await getViewerCommunityState(app.db, CTX, socio.id);

    expect(estado.hasPlanInEffect).toBe(false);
  });

  it("con una suscripción en vigor tiene plan (hasPlanInEffect true)", async () => {
    const socio = await crearSocio({ status: "freemium" });
    await siembraSuscripcion(
      socio.id,
      addDays(todayStr(), 20),
      addDays(todayStr(), -10),
    );

    const estado = await getViewerCommunityState(app.db, CTX, socio.id);

    expect(estado.hasPlanInEffect).toBe(true);
    expect(estado.isStaff).toBe(false);
  });

  it("un freemium sin suscripción no tiene plan en vigor", async () => {
    const socio = await crearSocio({ status: "freemium" });

    const estado = await getViewerCommunityState(app.db, CTX, socio.id);

    expect(estado.hasPlanInEffect).toBe(false);
  });

  it("un wellhub sin suscripción no tiene plan en vigor (ve solo el número, D-68)", async () => {
    const socio = await crearSocio({ status: "wellhub" });

    const estado = await getViewerCommunityState(app.db, CTX, socio.id);

    expect(estado.hasPlanInEffect).toBe(false);
  });

  // ── /me y regla por defecto ────────────────────────────────────────────────

  it("adulto de sede argentina sin fila de member_profiles: /me da communityVisible true y communityNoticeSeen false", async () => {
    const socio = await crearSocio({
      dateOfBirth: yearsAgo(testBranchToday, 30),
    });
    expect(await perfil(socio.id)).toBeUndefined();

    const body = await me(socio.token);

    expect(body.communityVisible).toBe(true);
    expect(body.communityNoticeSeen).toBe(false);
  });

  it("contrato de la app 1.9: visible false oculta de todo y visible true prende general y quiénes van (D-08 de la 218)", async () => {
    const socio = await crearSocio({
      dateOfBirth: yearsAgo(testBranchToday, 30),
    });

    const res = await put(socio.token, { visible: false });
    expect(res.statusCode, res.body).toBe(200);
    expect(JSON.parse(res.body)).toEqual({
      visible: false,
      noticeSeen: false,
      general: false,
      attendees: false,
      olimpo: false,
      olimpoAllowed: true,
      allowed: true,
      consent: { required: true, answer: null },
    });
    // community_visible queda en 0: un rollback del deploy tampoco lo muestra.
    const oculto = await perfil(socio.id);
    expect(oculto?.general).toBe(false);
    expect(oculto?.visible).toBe(false);
    expect(oculto?.olimpo).toBe(false);
    const meOculto = await me(socio.token);
    expect(meOculto.communityVisible).toBe(false);
    expect(meOculto.communityGeneral).toBe(false);

    const res2 = await put(socio.token, { visible: true });
    expect(res2.statusCode, res2.body).toBe(200);
    // El Olimpo quedó en 0 por el `visible: false` y el contrato viejo no lo toca.
    expect(JSON.parse(res2.body)).toEqual({
      visible: true,
      noticeSeen: false,
      general: true,
      attendees: true,
      olimpo: false,
      olimpoAllowed: true,
      allowed: true,
      consent: { required: true, answer: null },
    });
    const mostrado = await perfil(socio.id);
    expect(mostrado?.general).toBe(true);
    expect(mostrado?.visible).toBe(true);
    expect(mostrado?.olimpo).toBe(false);
  });

  it("un menor no es visible y no puede prender nada, ni con el contrato viejo (D-13, DP-14)", async () => {
    const socio = await crearSocio({
      dateOfBirth: yearsAgo(testBranchToday, 17),
    });

    expect((await me(socio.token)).communityVisible).toBe(false);

    for (const body of [
      { visible: true },
      { attendees: true },
      { general: true },
    ]) {
      const res = await put(socio.token, body);
      expect(res.statusCode, res.body).toBe(400);
    }
    expect(await perfil(socio.id)).toBeUndefined();
    const despues = await me(socio.token);
    expect(despues.communityVisible).toBe(false);
    expect(despues.communityOlimpo).toBe(false);
    expect(despues.communityOlimpoAllowed).toBe(false);
  });

  // ── Fase 218: /me con las tres piezas y la regla por defecto (D-09, D-10) ──

  it("/me de un adulto AR sin fila: general, quiénes van, Olimpo y olimpoAllowed en true", async () => {
    const socio = await crearSocio({
      dateOfBirth: yearsAgo(testBranchToday, 30),
    });

    const body = await me(socio.token);

    expect(body.communityGeneral).toBe(true);
    expect(body.communityAttendees).toBe(true);
    expect(body.communityOlimpo).toBe(true);
    expect(body.communityOlimpoAllowed).toBe(true);
  });

  it("/me de un alumno de sede ES sin elegir: general, quiénes van y Olimpo en false (D-09)", async () => {
    const socio = await crearSocio({
      dateOfBirth: yearsAgo(testBranchToday, 30),
      branchId: await sedeEs(),
    });

    const body = await me(socio.token);

    expect(body.communityGeneral).toBe(false);
    expect(body.communityAttendees).toBe(false);
    expect(body.communityOlimpo).toBe(false);
    expect(body.communityOlimpoAllowed).toBe(true);
  });

  it("/me de un menor: quiénes van y Olimpo en false, olimpoAllowed false (D-09)", async () => {
    const socio = await crearSocio({
      dateOfBirth: yearsAgo(testBranchToday, 17),
    });

    const body = await me(socio.token);

    expect(body.communityGeneral).toBe(false);
    expect(body.communityAttendees).toBe(false);
    expect(body.communityOlimpo).toBe(false);
    expect(body.communityOlimpoAllowed).toBe(false);
  });

  // ── Fase 218: contrato nuevo del interruptor (D-02, D-10) ──────────────────

  it("PUT { olimpo: false } guarda solo el Olimpo: sigue en quiénes van y el general prendido (D-02)", async () => {
    const socio = await crearSocio({
      dateOfBirth: yearsAgo(testBranchToday, 30),
    });

    const res = await put(socio.token, { olimpo: false });
    expect(res.statusCode, res.body).toBe(200);

    const guardado = await perfil(socio.id);
    expect(guardado?.olimpo).toBe(false);
    expect(guardado?.visible).toBeNull();
    expect(guardado?.general).toBeNull();
    const body = await me(socio.token);
    expect(body.communityVisible).toBe(true);
    expect(body.communityGeneral).toBe(true);
    expect(body.communityOlimpo).toBe(false);
  });

  it("PUT { general: false } oculta de todo y conserva las partes; PUT { general: true } las devuelve (D-02)", async () => {
    const socio = await crearSocio({
      dateOfBirth: yearsAgo(testBranchToday, 30),
    });

    expect((await put(socio.token, { olimpo: false })).statusCode).toBe(200);
    const apagado = await put(socio.token, { general: false });
    expect(apagado.statusCode, apagado.body).toBe(200);

    const meApagado = await me(socio.token);
    expect(meApagado.communityVisible).toBe(false);
    expect(meApagado.communityGeneral).toBe(false);
    // La parte de quiénes van sigue como estaba (regla por defecto: adulto AR).
    expect(meApagado.communityAttendees).toBe(true);
    expect((await perfil(socio.id))?.olimpo).toBe(false);

    const prendido = await put(socio.token, { general: true });
    expect(prendido.statusCode, prendido.body).toBe(200);

    const meVuelto = await me(socio.token);
    expect(meVuelto.communityAttendees).toBe(true);
    expect(meVuelto.communityOlimpo).toBe(false);
    expect(meVuelto.communityVisible).toBe(true);
    expect(meVuelto.communityGeneral).toBe(true);
  });

  it("un alumno de ES que prende el general aparece en quiénes van y en el Olimpo", async () => {
    const socio = await crearSocio({
      dateOfBirth: yearsAgo(testBranchToday, 30),
      branchId: await sedeEs(),
    });

    const res = await put(socio.token, { general: true });
    expect(res.statusCode, res.body).toBe(200);

    const guardado = await perfil(socio.id);
    expect(guardado?.visible).toBe(true);
    expect(guardado?.olimpo).toBe(true);
    const body = await me(socio.token);
    expect(body.communityVisible).toBe(true);
    expect(body.communityOlimpo).toBe(true);
  });

  it("D-10: un alumno de ES con quiénes van elegido aparece en quiénes van y no en el Olimpo", async () => {
    const socio = await crearSocio({
      dateOfBirth: yearsAgo(testBranchToday, 30),
      branchId: await sedeEs(),
    });
    // Como dejó la migración a quien eligió mostrarse en las listas.
    await app.db
      .insert(schema.memberProfiles)
      .values(tenantValues(CTX, { userId: socio.id, communityVisible: true }));

    const body = await me(socio.token);

    expect(body.communityVisible).toBe(true);
    expect(body.communityOlimpo).toBe(false);
  });

  it("un menor que pide { olimpo: true } recibe 400 y no se guarda nada (D-13)", async () => {
    const socio = await crearSocio({
      dateOfBirth: yearsAgo(testBranchToday, 17),
    });

    const res = await put(socio.token, { olimpo: true });

    expect(res.statusCode, res.body).toBe(400);
    const guardado = await perfil(socio.id);
    expect(guardado?.olimpo ?? null).toBeNull();
    expect((await me(socio.token)).communityOlimpo).toBe(false);
  });

  it("mezclar visible con los interruptores nuevos da 400, y un body vacío también", async () => {
    const socio = await crearSocio({
      dateOfBirth: yearsAgo(testBranchToday, 30),
    });

    const mezcla = await put(socio.token, { visible: true, olimpo: false });
    const vacio = await put(socio.token, {});

    expect(mezcla.statusCode, mezcla.body).toBe(400);
    expect(vacio.statusCode, vacio.body).toBe(400);
    expect(await perfil(socio.id)).toBeUndefined();
  });

  it("PUT con el userId de otro alumno en el body cambia solo al dueño del token", async () => {
    const a = await crearSocio({ dateOfBirth: yearsAgo(testBranchToday, 30) });
    const b = await crearSocio({ dateOfBirth: yearsAgo(testBranchToday, 30) });

    const res = await put(b.token, { general: false, userId: a.id });

    expect(res.statusCode, res.body).toBe(200);
    expect(await perfil(a.id)).toBeUndefined();
    expect((await perfil(b.id))?.general).toBe(false);
    expect((await me(a.token)).communityGeneral).toBe(true);
  });

  it("quien cumple 18 hoy pasa a visible sin guardar nada (D-47)", async () => {
    const socio = await crearSocio({
      dateOfBirth: yearsAgo(testBranchToday, 18),
    });

    expect((await me(socio.token)).communityVisible).toBe(true);
    expect(await perfil(socio.id)).toBeUndefined();
  });

  it("sin fecha de nacimiento cuenta como adulto y es visible", async () => {
    const socio = await crearSocio({ dateOfBirth: null });

    expect((await me(socio.token)).communityVisible).toBe(true);
  });

  it("un alumno de una sede con country ES no es visible por defecto", async () => {
    const socio = await crearSocio({
      dateOfBirth: yearsAgo(testBranchToday, 30),
      branchId: await sedeEs(),
    });

    expect((await me(socio.token)).communityVisible).toBe(false);
    const estado = await getViewerCommunityState(app.db, CTX, socio.id);
    expect(estado.branchCountry).toBe("ES");
  });

  // ── Aviso visto ────────────────────────────────────────────────────────────

  it("notice-seen es idempotente: dos llamadas dan 204 y la fecha de la primera no se pisa", async () => {
    const socio = await crearSocio();

    const primera = await postNoticeSeen(socio.token);
    expect(primera.statusCode, primera.body).toBe(204);
    const despuesDePrimera = (await perfil(socio.id))?.noticeSeenAt;
    expect(despuesDePrimera).toBeInstanceOf(Date);

    // Pisar la fecha con un valor viejo distinguible: si la segunda llamada
    // sobreescribiera, volvería a "ahora".
    const vieja = new Date(Math.round(Date.now() / 1000) * 1000 - 3_600_000);
    await app.db
      .update(schema.memberProfiles)
      .set({ communityNoticeSeenAt: vieja })
      .where(
        and(
          tenantWhere(schema.memberProfiles, CTX),
          eq(schema.memberProfiles.userId, socio.id),
        ),
      );

    const segunda = await postNoticeSeen(socio.token);
    expect(segunda.statusCode, segunda.body).toBe(204);
    const despuesDeSegunda = (await perfil(socio.id))?.noticeSeenAt;
    expect(despuesDeSegunda?.getTime()).toBe(vieja.getTime());

    expect((await me(socio.token)).communityNoticeSeen).toBe(true);
  });

  // ── Validación y autenticación ─────────────────────────────────────────────

  it("PUT visibility con un body inválido responde 400", async () => {
    const socio = await crearSocio();

    const res = await put(socio.token, { visible: "si" });

    expect(res.statusCode, res.body).toBe(400);
  });

  it("PUT visibility ignora un userId en el body: la preferencia es del usuario del token", async () => {
    const yo = await crearSocio();
    const otro = await crearSocio();

    const res = await put(yo.token, { visible: false, userId: otro.id });

    expect(res.statusCode, res.body).toBe(200);
    expect((await perfil(yo.id))?.visible).toBe(false);
    expect((await perfil(yo.id))?.general).toBe(false);
    expect((await perfil(yo.id))?.olimpo).toBe(false);
    expect(await perfil(otro.id)).toBeUndefined();
  });

  it("sin token las dos rutas responden 401", async () => {
    const sinToken = await app.inject({
      method: "PUT",
      url: `${MEMBER_URL}/attendees/visibility`,
      payload: { visible: true },
    });
    const sinTokenAviso = await app.inject({
      method: "POST",
      url: `${MEMBER_URL}/attendees/notice-seen`,
    });

    expect(sinToken.statusCode).toBe(401);
    expect(sinTokenAviso.statusCode).toBe(401);
  });
});
