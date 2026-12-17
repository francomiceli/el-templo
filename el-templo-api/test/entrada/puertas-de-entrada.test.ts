/**
 * Tests de CARACTERIZACIÓN: cómo entra HOY un alumno a la app, puerta por puerta.
 *
 * La marca de "ya pasó por el cuestionario" es `member_profiles.onboarding_completed_at`.
 * La API la deriva a un booleano `onboardingCompleted` en tres lugares (login, GET /auth/me y
 * el canje del magic link) y solo la escribe `POST /api/onboarding/complete`. Estos tests fijan
 * lo que pasa hoy con esa marca en cada puerta, ANTES de que una fase nueva cambie el primer
 * login. Si algo de acá rompe después, es un cambio de comportamiento a propósito (o un bug):
 * no se arregla el test sin entender por qué.
 *
 * Los comentarios `// HOY:` marcan comportamientos sorprendentes que se fijan tal cual.
 *
 * Puertas cubiertas:
 *   1. Registro propio            POST /api/auth/register
 *   2. Login con contraseña       POST /api/auth/login
 *   3. Alta por el admin          POST /api/admin/members y MemberService.createMinimalMember
 *   4. Magic link                 POST /api/campaigns/exchange
 *   5. Sesión de prueba           POST /api/admin/members/trial y registro + reserve-trial
 *   6. Wellhub                    webhook de check-in + POST /api/admin/members/:id/app-access
 *   7. Sesión vencida             access vencido, refresh válido y refresh inválido
 *   8. Invitación                 POST /api/members/referrals/invitations/activate
 *   9. Crons que miran la marca   runMorningEnergyForTenantTz y runBatchSegmentRecalculation
 *
 * COMO CORRERLO
 * -------------
 *   cd el-templo-api && ./node_modules/.bin/vitest run test/entrada/puertas-de-entrada.test.ts
 */
process.env.DRY_RUN = "true";

import { createHmac } from "node:crypto";
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import {
  createTestApp,
  cleanAllTestData,
  createEligibleFreemium,
  createTestCampaign,
  createTestSend,
  createTestMember,
  dateOffsetStr,
  getAuthToken,
  registerUser,
} from "../helpers";
import * as schema from "../../src/db/schema";
import { tenantWhere } from "../../src/modules/shared/tenant";
import { TENANT_TEMPLO } from "../fixtures/second-tenant";
import { signCampaignToken } from "../../src/modules/campaigns/token-service";
import {
  MemberService,
  MEMBER_TEMP_PASSWORD,
} from "../../src/modules/members/service";
import { NotificationService } from "../../src/modules/notifications/service";
import {
  runBatchSegmentRecalculation,
  runMorningEnergyForTenantTz,
} from "../../src/jobs/notification-cron";
import {
  WELLHUB_TEST_SECRET,
  checkinPayload,
  postWellhubWebhook,
  signWellhub,
  stubValidateFetch,
  uniqueGymId,
  uniqueToken,
} from "../fixtures/wellhub-personas";
import {
  createInviterWithCode,
  createTrialPlan,
  ensurePhysicalBranch,
  ensureVirtualBranch,
  fixtureCtx,
  resetInvitationSettings,
  uniquePhone10,
  type InvitationsFixtureCtx,
} from "../invitations/_helpers";

const CTX = { tenantId: TENANT_TEMPLO };
const JWT_SECRET_DE_TEST = "test-secret-for-testing";

// ---------------------------------------------------------------------------
// Tipos locales de las respuestas (sin `any`)
// ---------------------------------------------------------------------------
interface SessionUser {
  id: number;
  email: string | null;
  firstName: string | null;
  lastName: string | null;
  role: string;
  level: string;
  branchId: number;
  branchName: string | null;
  branchIsVirtual: boolean;
  branchCountry: string;
  branchTimezone: string;
  gender: string | null;
  dateOfBirth: string | null;
  onboardingCompleted?: boolean;
}

interface SessionBody {
  token: string;
  accessToken: string;
  refreshToken: string;
  user: SessionUser;
  destination?: string;
  invitation?: { code: string };
}

interface MeBody {
  id: number;
  role: string;
  onboardingCompleted: boolean;
}

interface ErrorBody {
  error: string;
  message?: string;
}

/** JWT HS256 firmado a mano con `exp` en el pasado (el plugin de JWT no firma vencidos). */
function jwtVencido(payload: {
  userId: number;
  email: string | null;
  role: string;
}): string {
  const b64 = (obj: object): string =>
    Buffer.from(JSON.stringify(obj)).toString("base64url");
  const ahora = Math.floor(Date.now() / 1000);
  const cabecera = b64({ alg: "HS256", typ: "JWT" });
  const cuerpo = b64({ ...payload, iat: ahora - 7200, exp: ahora - 3600 });
  const firma = createHmac("sha256", JWT_SECRET_DE_TEST)
    .update(`${cabecera}.${cuerpo}`)
    .digest("base64url");
  return `${cabecera}.${cuerpo}.${firma}`;
}

describe("Puertas de entrada del alumno (caracterización)", () => {
  let app: FastifyInstance;
  let adminToken: string;
  let ownerId: number;

  // Wellhub: la sede mapeada al gimnasio de Wellhub se crea una sola vez.
  let wellhubBranchId: number;
  let wellhubGymId: number;

  beforeAll(async () => {
    // Wellhub lee estas variables al construir la app: van ANTES de createTestApp.
    process.env.WELLHUB_API_KEY = "test-api-key";
    process.env.WELLHUB_WEBHOOK_SECRET = WELLHUB_TEST_SECRET;

    app = await createTestApp();
    adminToken = await getAuthToken(app, "admin@test.com", "adminpass123");

    const [owner] = await app.db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(
        and(
          tenantWhere(schema.users, CTX),
          eq(schema.users.email, "admin@test.com"),
        ),
      )
      .limit(1);
    ownerId = owner.id;

    wellhubGymId = uniqueGymId();
    const sufijo = Date.now().toString(36).slice(-6);
    const inserted = await app.db.insert(schema.branches).values({
      name: `Sede entrada ${sufijo}`,
      code: `EN${sufijo.toUpperCase()}`,
      timezone: "America/Argentina/Buenos_Aires",
      country: "AR",
      wellhubGymId,
    });
    wellhubBranchId = Number(inserted[0].insertId);
  });

  afterAll(async () => {
    delete process.env.WELLHUB_API_KEY;
    delete process.env.WELLHUB_WEBHOOK_SECRET;
    vi.unstubAllGlobals();
    await cleanAllTestData(app);
    await app.db
      .delete(schema.branches)
      .where(eq(schema.branches.id, wellhubBranchId));
    await app.close();
  });

  beforeEach(async () => {
    vi.unstubAllGlobals();
    await cleanAllTestData(app);
  });

  // -------------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------------

  /** Filas de `member_profiles` del alumno (0 = nunca se creó la fila). */
  async function profileRows(userId: number) {
    return app.db
      .select({
        userId: schema.memberProfiles.userId,
        onboardingCompletedAt: schema.memberProfiles.onboardingCompletedAt,
        segmentUpdatedAt: schema.memberProfiles.segmentUpdatedAt,
      })
      .from(schema.memberProfiles)
      .where(
        and(
          tenantWhere(schema.memberProfiles, CTX),
          eq(schema.memberProfiles.userId, userId),
        ),
      );
  }

  async function userRow(userId: number) {
    const [row] = await app.db
      .select({
        status: schema.users.status,
        role: schema.users.role,
        email: schema.users.email,
      })
      .from(schema.users)
      .where(
        and(tenantWhere(schema.users, CTX), eq(schema.users.id, userId)),
      )
      .limit(1);
    return row;
  }

  async function getMe(bearer: string) {
    return app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: { authorization: `Bearer ${bearer}` },
    });
  }

  async function postLogin(email: string, password: string) {
    return app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email, password },
    });
  }

  async function loginOk(email: string, password: string): Promise<SessionBody> {
    const res = await postLogin(email, password);
    expect(res.statusCode, res.body).toBe(200);
    return res.json() as SessionBody;
  }

  /** Completa el cuestionario por la API (la ÚNICA que escribe la marca). */
  async function completeOnboarding(token: string): Promise<void> {
    const res = await app.inject({
      method: "POST",
      url: "/api/onboarding/complete",
      headers: { authorization: `Bearer ${token}` },
      payload: {
        ageRange: "25_34",
        trainingBackground: "nunca",
        goal: "habito",
        painPoint: "tiempo",
        trainingFrequency: "3",
      },
    });
    expect(res.statusCode, res.body).toBe(201);
  }

  // =========================================================================
  // 1. Registro propio
  // =========================================================================
  describe("Registro propio (POST /api/auth/register)", () => {
    it("200 con sesión completa, usuario freemium, sin fila de member_profiles, y /auth/me da onboardingCompleted false", async () => {
      const email = `entrada-registro-${Date.now().toString(36)}@test.com`;
      const res = await app.inject({
        method: "POST",
        url: "/api/auth/register",
        payload: {
          email,
          password: "password123",
          branchId: 1,
          firstName: "Entrada",
          lastName: "Registro",
          dni: `ENT${Date.now().toString(36)}`,
          phone: "+5491100090001",
          gender: "male",
        },
      });

      // HOY: el registro responde 200 (no 201).
      expect(res.statusCode, res.body).toBe(200);
      const body = res.json() as SessionBody;
      expect(typeof body.token).toBe("string");
      expect(typeof body.accessToken).toBe("string");
      expect(typeof body.refreshToken).toBe("string");
      expect(body.user).toMatchObject({
        email,
        role: "member",
        level: "kairos",
        branchId: 1,
      });
      // HOY: la respuesta del registro NO trae `onboardingCompleted` (a diferencia del login
      // y del canje del magic link). La app lo lee como false (`?? false` en useUserStore).
      expect("onboardingCompleted" in body.user).toBe(false);

      // El alta crea `users` freemium y NINGUNA fila de member_profiles.
      const user = await userRow(body.user.id);
      expect(user.status).toBe("freemium");
      expect(user.role).toBe("member");
      expect(await profileRows(body.user.id)).toHaveLength(0);

      const me = await getMe(body.accessToken);
      expect(me.statusCode, me.body).toBe(200);
      expect((me.json() as MeBody).onboardingCompleted).toBe(false);
      // /auth/me tampoco crea la fila.
      expect(await profileRows(body.user.id)).toHaveLength(0);
    });
  });

  // =========================================================================
  // 2. Login con contraseña
  // =========================================================================
  describe("Login con contraseña (POST /api/auth/login)", () => {
    it("(a) usuario SIN fila en member_profiles: 200 y user.onboardingCompleted false", async () => {
      const email = `entrada-login-a-${Date.now().toString(36)}@test.com`;
      const { user } = await registerUser(app, {
        email,
        password: "password123",
        branchId: 1,
      });
      expect(await profileRows(Number(user.id))).toHaveLength(0);

      const session = await loginOk(email, "password123");

      expect(typeof session.token).toBe("string");
      expect(typeof session.accessToken).toBe("string");
      expect(typeof session.refreshToken).toBe("string");
      expect(session.user.onboardingCompleted).toBe(false);
      expect(session.user.id).toBe(Number(user.id));
      expect(session.user.role).toBe("member");
      expect(typeof session.user.branchTimezone).toBe("string");
      // El login no crea la fila.
      expect(await profileRows(Number(user.id))).toHaveLength(0);
    });

    it("(b) usuario CON fila pero marca NULL (la crea intro-stories): false", async () => {
      const email = `entrada-login-b-${Date.now().toString(36)}@test.com`;
      const { user, token } = await registerUser(app, {
        email,
        password: "password123",
        branchId: 1,
      });
      const userId = Number(user.id);

      const stories = await app.inject({
        method: "POST",
        url: "/api/auth/me/intro-stories",
        headers: { authorization: `Bearer ${token}` },
        payload: { event: "seen", lastSlide: 0 },
      });
      expect(stories.statusCode, stories.body).toBe(200);

      const filas = await profileRows(userId);
      expect(filas).toHaveLength(1);
      expect(filas[0].onboardingCompletedAt).toBeNull();

      const session = await loginOk(email, "password123");
      // HOY: tener fila NO es haber pasado el cuestionario; manda la marca.
      expect(session.user.onboardingCompleted).toBe(false);
      const me = await getMe(session.accessToken);
      expect((me.json() as MeBody).onboardingCompleted).toBe(false);
    });

    it("(b2) otras puertas que crean la fila (celebración de Aura) tampoco ponen la marca", async () => {
      const email = `entrada-login-b2-${Date.now().toString(36)}@test.com`;
      const { user, token } = await registerUser(app, {
        email,
        password: "password123",
        branchId: 1,
      });
      const userId = Number(user.id);

      const celebracion = await app.inject({
        method: "GET",
        url: "/api/members/aura/celebration",
        headers: { authorization: `Bearer ${token}` },
      });
      expect(celebracion.statusCode, celebracion.body).toBe(200);

      const filas = await profileRows(userId);
      // HOY: GET /members/aura/celebration crea la fila de member_profiles (upsert).
      expect(filas).toHaveLength(1);
      expect(filas[0].onboardingCompletedAt).toBeNull();
      expect((await loginOk(email, "password123")).user.onboardingCompleted).toBe(
        false,
      );
    });

    it("(c) con la marca puesta (POST /onboarding/complete): true en login y en /auth/me", async () => {
      const email = `entrada-login-c-${Date.now().toString(36)}@test.com`;
      const { user, token } = await registerUser(app, {
        email,
        password: "password123",
        branchId: 1,
      });
      await completeOnboarding(token);

      const filas = await profileRows(Number(user.id));
      expect(filas).toHaveLength(1);
      expect(filas[0].onboardingCompletedAt).not.toBeNull();

      const session = await loginOk(email, "password123");
      expect(session.user.onboardingCompleted).toBe(true);
      const me = await getMe(session.accessToken);
      expect((me.json() as MeBody).onboardingCompleted).toBe(true);
    });

    it("credenciales inválidas: 401 con el cuerpo de hoy", async () => {
      const email = `entrada-login-401-${Date.now().toString(36)}@test.com`;
      await registerUser(app, { email, password: "password123", branchId: 1 });

      const mala = await postLogin(email, "otra-clave-123");
      expect(mala.statusCode).toBe(401);
      expect(mala.json()).toEqual({
        error: "No autorizado",
        message: "Credenciales invalidas",
      });

      const inexistente = await postLogin("nadie@test.com", "password123");
      expect(inexistente.statusCode).toBe(401);
      expect(inexistente.json()).toEqual({
        error: "No autorizado",
        message: "Credenciales invalidas",
      });
    });
  });

  // =========================================================================
  // 3. Alta por el admin
  // =========================================================================
  describe("Alta por el admin", () => {
    it("POST /api/admin/members: el alumno entra con la contraseña temporal, onboardingCompleted false y sin fila de perfil", async () => {
      const email = `entrada-alta-${Date.now().toString(36)}@test.com`;
      const alta = await app.inject({
        method: "POST",
        url: "/api/admin/members",
        headers: { authorization: `Bearer ${adminToken}` },
        payload: {
          email,
          firstName: "Alta",
          lastName: "Admin",
          phone: "+5491155559001",
          dni: `ALTA${Date.now().toString(36)}`.slice(0, 20),
          branchId: 1,
        },
      });
      expect(alta.statusCode, alta.body).toBe(201);
      const creado = alta.json() as { id: number; status: string; role: string };
      // Sin planId el alta nace "prueba" (con plan pasaría a "activo").
      expect(creado.status).toBe("prueba");
      expect(creado.role).toBe("member");
      // La contraseña temporal NO viaja en la respuesta.
      expect(alta.body).not.toContain(MEMBER_TEMP_PASSWORD);
      expect(await profileRows(creado.id)).toHaveLength(0);

      const session = await loginOk(email, MEMBER_TEMP_PASSWORD);
      expect(session.user.id).toBe(creado.id);
      expect(session.user.onboardingCompleted).toBe(false);
      // Entrar con la temporal no crea la fila.
      expect(await profileRows(creado.id)).toHaveLength(0);

      const me = await getMe(session.accessToken);
      expect(me.statusCode, me.body).toBe(200);
      expect((me.json() as MeBody).onboardingCompleted).toBe(false);
    });

    it("MemberService.createMinimalMember (PoS del profe): alumno prueba sin email ni fila de perfil; con token entra y /auth/me da false", async () => {
      const memberService = new MemberService(app.db, app.log);
      const userId = await memberService.createMinimalMember(CTX, {
        firstName: "Minimo",
        lastName: "Profe",
        dni: `MIN${Date.now().toString(36)}`.slice(0, 20),
        branchId: 1,
        createdBy: ownerId,
      });

      const user = await userRow(userId);
      expect(user.status).toBe("prueba");
      expect(user.role).toBe("member");
      // HOY: sin email, así que NO tiene forma de entrar con email + contraseña.
      expect(user.email).toBeNull();
      expect(await profileRows(userId)).toHaveLength(0);

      // Con una sesión firmada a mano (el alumno nunca la recibe por esta puerta).
      const accessToken = app.jwt.sign({
        userId,
        email: user.email,
        role: "member",
      });
      const me = await getMe(accessToken);
      expect(me.statusCode, me.body).toBe(200);
      expect((me.json() as MeBody).onboardingCompleted).toBe(false);
      expect(await profileRows(userId)).toHaveLength(0);
    });
  });

  // =========================================================================
  // 4. Magic link
  // =========================================================================
  describe("Magic link (POST /api/campaigns/exchange)", () => {
    async function sembrarLogin(
      segment?: (typeof schema.campaigns.$inferInsert)["segment"],
    ) {
      const { id: userId, email } = await createEligibleFreemium(app);
      const campaignId = await createTestCampaign(app, ownerId);
      if (segment) {
        await app.db
          .update(schema.campaigns)
          .set({ segment })
          .where(
            and(
              tenantWhere(schema.campaigns, CTX),
              eq(schema.campaigns.id, campaignId),
            ),
          );
      }
      const sendId = await createTestSend(app, campaignId, userId, email);
      const token = signCampaignToken({
        userId,
        campaignId,
        sendId,
        purpose: "login",
      });
      return { userId, email, campaignId, sendId, token };
    }

    function canjear(token: string) {
      return app.inject({
        method: "POST",
        url: "/api/campaigns/exchange",
        payload: { token },
      });
    }

    it("usuario sin marca (sin fila): 200, sesión completa, onboardingCompleted false y destination reservas-prueba", async () => {
      const { token, userId, email } = await sembrarLogin();

      const res = await canjear(token);

      expect(res.statusCode, res.body).toBe(200);
      const body = res.json() as SessionBody;
      expect(typeof body.token).toBe("string");
      expect(typeof body.accessToken).toBe("string");
      expect(typeof body.refreshToken).toBe("string");
      expect(body.user.id).toBe(userId);
      expect(body.user.email).toBe(email);
      expect(body.user.role).toBe("member");
      expect(body.user.onboardingCompleted).toBe(false);
      expect(typeof body.user.branchTimezone).toBe("string");
      expect(body.destination).toBe("reservas-prueba");
      // El canje no crea la fila.
      expect(await profileRows(userId)).toHaveLength(0);
    });

    it("usuario con fila pero marca NULL: false", async () => {
      const { token, userId, email } = await sembrarLogin();
      const sesion = await loginOk(email, "pass123456");
      const stories = await app.inject({
        method: "POST",
        url: "/api/auth/me/intro-stories",
        headers: { authorization: `Bearer ${sesion.accessToken}` },
        payload: { event: "seen", lastSlide: 0 },
      });
      expect(stories.statusCode).toBe(200);
      expect(await profileRows(userId)).toHaveLength(1);

      const res = await canjear(token);
      expect(res.statusCode, res.body).toBe(200);
      expect((res.json() as SessionBody).user.onboardingCompleted).toBe(false);
    });

    it("usuario con la marca puesta: onboardingCompleted true", async () => {
      const { token, email } = await sembrarLogin();
      const sesion = await loginOk(email, "pass123456");
      await completeOnboarding(sesion.accessToken);

      const res = await canjear(token);
      expect(res.statusCode, res.body).toBe(200);
      expect((res.json() as SessionBody).user.onboardingCompleted).toBe(true);
    });

    it("los destination posibles salen del segmento de la campaña", async () => {
      const casos: Array<{
        segment: NonNullable<(typeof schema.campaigns.$inferInsert)["segment"]>;
        destination: string;
      }> = [
        { segment: "freemium_elegibles", destination: "reservas-prueba" },
        { segment: "referidos_pendientes", destination: "reservas-prueba" },
        { segment: "bajas", destination: "volver" },
        { segment: "prueba_no_convertida", destination: "volver" },
        { segment: "alerta_ausente", destination: "reservas" },
      ];
      for (const caso of casos) {
        const { token } = await sembrarLogin(caso.segment);
        const res = await canjear(token);
        expect(res.statusCode, `${caso.segment}: ${res.body}`).toBe(200);
        expect((res.json() as SessionBody).destination, caso.segment).toBe(
          caso.destination,
        );
      }
    });

    it("token de tracking (sin purpose login) y token roto: 401 con el mismo cuerpo genérico", async () => {
      const { userId, campaignId, sendId } = await sembrarLogin();
      const tracking = signCampaignToken({ userId, campaignId, sendId });

      for (const token of [tracking, "no-es-un-token"]) {
        const res = await canjear(token);
        expect(res.statusCode).toBe(401);
        expect((res.json() as ErrorBody).error).toBe("Enlace inválido o vencido");
      }
    });
  });

  // =========================================================================
  // 5. Sesión de prueba
  // =========================================================================
  describe("Sesión de prueba", () => {
    it("(a) lead dado de alta por el admin (POST /api/admin/members/trial): status prueba, /auth/me 200 con false, sin fila de perfil", async () => {
      const alta = await app.inject({
        method: "POST",
        url: "/api/admin/members/trial",
        headers: { authorization: `Bearer ${adminToken}` },
        payload: {
          firstName: "Lead",
          lastName: "Prueba",
          phone: "1155559002",
          branchId: 1,
        },
      });
      expect(alta.statusCode, alta.body).toBe(201);
      const lead = alta.json() as { id: number; status: string };
      expect(lead.status).toBe("prueba");

      const user = await userRow(lead.id);
      // HOY: el lead nace sin email (no puede entrar con email + contraseña hasta que se lo carguen).
      expect(user.email).toBeNull();
      expect(await profileRows(lead.id)).toHaveLength(0);

      const accessToken = app.jwt.sign({
        userId: lead.id,
        email: user.email,
        role: "member",
      });
      const me = await getMe(accessToken);
      expect(me.statusCode, me.body).toBe(200);
      expect((me.json() as MeBody).onboardingCompleted).toBe(false);
      expect(await profileRows(lead.id)).toHaveLength(0);
    });

    it("(b) autoservicio: registro + reserve-trial pasan al alumno de freemium a prueba; /auth/me 200 con false y sin fila de perfil", async () => {
      const [fisica] = await app.db
        .select({ id: schema.branches.id })
        .from(schema.branches)
        .where(eq(schema.branches.code, "TEST"))
        .limit(1);

      const email = `entrada-sp-${Date.now().toString(36)}@test.com`;
      const { user, token } = await registerUser(app, {
        email,
        password: "password123",
        branchId: fisica.id,
      });
      const userId = Number(user.id);
      expect((await userRow(userId)).status).toBe("freemium");

      // Un horario cuyo día de la semana coincide con una fecha a +3 días (relativa a hoy). Los
      // horarios van de lunes a sábado (1..6): si +3 cae domingo (los jueves), se usa el lunes.
      const mas3 = dateOffsetStr(3);
      const fecha = new Date(`${mas3}T12:00:00Z`).getUTCDay() === 0 ? dateOffsetStr(4) : mas3;
      const diaIso = ((new Date(`${fecha}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
      const actividad = await app.inject({
        method: "POST",
        url: "/api/admin/scheduling/activities",
        headers: { authorization: `Bearer ${adminToken}` },
        payload: { name: `Entrada ${Date.now()}`, description: "Clase" },
      });
      expect(actividad.statusCode, actividad.body).toBe(201);
      const horario = await app.inject({
        method: "POST",
        url: "/api/admin/scheduling/schedules",
        headers: { authorization: `Bearer ${adminToken}` },
        payload: {
          branchId: fisica.id,
          activityId: (actividad.json() as { id: number }).id,
          dayOfWeek: diaIso,
          startTime: "10:00",
          endTime: "11:00",
        },
      });
      expect(horario.statusCode, horario.body).toBe(201);

      const reserva = await app.inject({
        method: "POST",
        url: "/api/members/scheduling/reserve-trial",
        headers: { authorization: `Bearer ${token}` },
        payload: {
          scheduleId: (horario.json() as { id: number }).id,
          date: fecha,
          branchId: fisica.id,
        },
      });
      expect(reserva.statusCode, reserva.body).toBe(201);

      expect((await userRow(userId)).status).toBe("prueba");
      // HOY: reservar la sesión de prueba NO crea la fila de member_profiles.
      expect(await profileRows(userId)).toHaveLength(0);

      const me = await getMe(token);
      expect(me.statusCode, me.body).toBe(200);
      expect((me.json() as MeBody).onboardingCompleted).toBe(false);
      expect((await loginOk(email, "password123")).user.onboardingCompleted).toBe(
        false,
      );
    });
  });

  // =========================================================================
  // 6. Wellhub
  // =========================================================================
  describe("Wellhub", () => {
    it("el webhook crea el visitante; el staff habilita el acceso; después entra con la temporal y onboardingCompleted es false", async () => {
      stubValidateFetch();
      const gympassId = uniqueToken();
      const email = `wh-entrada-${gympassId}@example.com`;
      const raw = checkinPayload({ token: gympassId, gymId: wellhubGymId, email });

      const webhook = await postWellhubWebhook(app, raw, signWellhub(raw));
      expect(webhook.statusCode, webhook.body).toBe(200);

      const [visitante] = await app.db
        .select({
          id: schema.users.id,
          status: schema.users.status,
          role: schema.users.role,
        })
        .from(schema.users)
        .where(
          and(
            tenantWhere(schema.users, CTX),
            eq(schema.users.gympassId, gympassId),
          ),
        )
        .limit(1);
      expect(visitante.status).toBe("wellhub");
      expect(visitante.role).toBe("member");
      expect(await profileRows(visitante.id)).toHaveLength(0);

      // Antes de habilitar el acceso: contraseña aleatoria, no entra con la temporal.
      const antes = await postLogin(email, MEMBER_TEMP_PASSWORD);
      expect(antes.statusCode).toBe(401);

      const acceso = await app.inject({
        method: "POST",
        url: `/api/admin/members/${visitante.id}/app-access`,
        headers: { authorization: `Bearer ${adminToken}` },
      });
      expect(acceso.statusCode, acceso.body).toBe(200);
      expect((acceso.json() as { ok: boolean }).ok).toBe(true);

      const session = await loginOk(email, MEMBER_TEMP_PASSWORD);
      expect(session.user.id).toBe(visitante.id);
      expect(session.user.role).toBe("member");
      expect(session.user.onboardingCompleted).toBe(false);
      expect(await profileRows(visitante.id)).toHaveLength(0);

      const me = await getMe(session.accessToken);
      expect(me.statusCode, me.body).toBe(200);
      expect((me.json() as MeBody).onboardingCompleted).toBe(false);
    });
  });

  // =========================================================================
  // 7. Sesión vencida
  // =========================================================================
  describe("Sesión vencida", () => {
    it("access token vencido (y token roto o ausente): 401 con el cuerpo exacto de hoy", async () => {
      const email = `entrada-vencida-${Date.now().toString(36)}@test.com`;
      const { user } = await registerUser(app, {
        email,
        password: "password123",
        branchId: 1,
      });
      const vencido = jwtVencido({
        userId: Number(user.id),
        email,
        role: "member",
      });

      const esperado = {
        error: "No autorizado",
        message: "Token invalido o ausente",
      };
      const conVencido = await getMe(vencido);
      expect(conVencido.statusCode).toBe(401);
      expect(conVencido.json()).toEqual(esperado);

      const conBasura = await getMe("no-es-un-jwt");
      expect(conBasura.statusCode).toBe(401);
      expect(conBasura.json()).toEqual(esperado);

      const sinHeader = await app.inject({ method: "GET", url: "/api/auth/me" });
      expect(sinHeader.statusCode).toBe(401);
      expect(sinHeader.json()).toEqual(esperado);
    });

    it("POST /api/auth/refresh con un refresh válido da una sesión nueva y /auth/me responde 200; el refresh viejo ya no sirve", async () => {
      const email = `entrada-refresh-${Date.now().toString(36)}@test.com`;
      const { user } = await registerUser(app, {
        email,
        password: "password123",
        branchId: 1,
      });
      const sesion = await loginOk(email, "password123");
      // Con el access vencido, /me da 401...
      const vencido = jwtVencido({ userId: Number(user.id), email, role: "member" });
      expect((await getMe(vencido)).statusCode).toBe(401);

      // ...y el refresh canjea un par nuevo.
      const refrescado = await app.inject({
        method: "POST",
        url: "/api/auth/refresh",
        payload: { refreshToken: sesion.refreshToken },
      });
      expect(refrescado.statusCode, refrescado.body).toBe(200);
      const nuevo = refrescado.json() as {
        accessToken: string;
        refreshToken: string;
      };
      expect(typeof nuevo.accessToken).toBe("string");
      expect(nuevo.refreshToken).not.toBe(sesion.refreshToken);

      const me = await getMe(nuevo.accessToken);
      expect(me.statusCode, me.body).toBe(200);
      expect((me.json() as MeBody).onboardingCompleted).toBe(false);
    });

    it("POST /api/auth/refresh con un refresh inválido: 401 {No autorizado, Refresh invalido}; sin cuerpo: 400", async () => {
      const invalido = await app.inject({
        method: "POST",
        url: "/api/auth/refresh",
        payload: { refreshToken: "refresh-que-no-existe" },
      });
      expect(invalido.statusCode).toBe(401);
      expect(invalido.json()).toEqual({
        error: "No autorizado",
        message: "Refresh invalido",
      });

      const sinCuerpo = await app.inject({
        method: "POST",
        url: "/api/auth/refresh",
        payload: {},
      });
      expect(sinCuerpo.statusCode).toBe(400);
    });
  });

  // =========================================================================
  // 8. Invitación
  // =========================================================================
  describe("Invitación (POST /api/members/referrals/invitations/activate)", () => {
    let ctx: InvitationsFixtureCtx;
    let sedeFisica: { id: number; timezone: string };
    let sedeVirtual: { id: number; timezone: string };

    beforeEach(async () => {
      ctx = fixtureCtx(app);
      await resetInvitationSettings(ctx);
      sedeFisica = await ensurePhysicalBranch(ctx, "AR");
      sedeVirtual = await ensureVirtualBranch(ctx);
      // `subscription_plans` se vacía con cleanAllTestData: crear DESPUÉS.
      await createTrialPlan(ctx, { country: "AR", classesPerWeek: 4 });
    });

    afterAll(async () => {
      await resetInvitationSettings(fixtureCtx(app));
    });

    it("camino feliz 201: activa para el usuario del token y la marca del cuestionario NO se toca", async () => {
      const invitador = await createInviterWithCode(ctx);
      const invitado = await createTestMember(app, { branchId: sedeVirtual.id });
      expect(await profileRows(invitado.id)).toHaveLength(0);

      const res = await app.inject({
        method: "POST",
        url: "/api/members/referrals/invitations/activate",
        headers: { authorization: `Bearer ${invitado.token}` },
        payload: {
          code: invitador.code,
          branchId: sedeFisica.id,
          phone: uniquePhone10(),
        },
      });

      expect(res.statusCode, res.body).toBe(201);
      const out = res.json() as {
        invitationId: number;
        subscriptionId: number;
        accessExpiresOn: string;
        classesBudget: number | null;
        branchId: number;
      };
      expect(out.invitationId).toBeGreaterThan(0);
      expect(out.subscriptionId).toBeGreaterThan(0);
      expect(out.accessExpiresOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(out.classesBudget).toBe(4);
      expect(out.branchId).toBe(sedeFisica.id);

      expect((await userRow(invitado.id)).status).toBe("prueba");
      // HOY: activar la invitación NO crea la fila de member_profiles ni pone la marca.
      expect(await profileRows(invitado.id)).toHaveLength(0);

      const me = await getMe(invitado.token);
      expect(me.statusCode, me.body).toBe(200);
      expect((me.json() as MeBody).onboardingCompleted).toBe(false);

      // Y el cuestionario sigue disponible después de activar.
      await completeOnboarding(invitado.token);
      const meDespues = await getMe(invitado.token);
      expect((meDespues.json() as MeBody).onboardingCompleted).toBe(true);
    });

    it("registrarse con el código del invitador devuelve la pista invitation.code (la app lleva a activar)", async () => {
      const invitador = await createInviterWithCode(ctx);
      const res = await app.inject({
        method: "POST",
        url: "/api/auth/register",
        payload: {
          email: `entrada-invitado-${Date.now().toString(36)}@test.com`,
          password: "password123",
          branchId: sedeVirtual.id,
          firstName: "Invitado",
          lastName: "Registro",
          dni: `INV${Date.now().toString(36)}`.slice(0, 20),
          phone: "+5491100090002",
          gender: "male",
          code: invitador.code,
        },
      });
      expect(res.statusCode, res.body).toBe(200);
      const body = res.json() as SessionBody;
      expect(body.invitation).toEqual({ code: invitador.code });
      expect(await profileRows(body.user.id)).toHaveLength(0);
    });

    it("sin token: 401", async () => {
      const res = await app.inject({
        method: "POST",
        url: "/api/members/referrals/invitations/activate",
        payload: { code: "X", branchId: sedeFisica.id, phone: uniquePhone10() },
      });
      expect(res.statusCode).toBe(401);
    });
  });

  // =========================================================================
  // 9. Crons que miran la marca
  // =========================================================================
  describe("Crons que miran la marca", () => {
    /** Tres alumnos: con marca, con fila sin marca y sin fila. */
    async function sembrarTres() {
      const conMarca = await createTestMember(app, { branchId: 1 });
      const filaSinMarca = await createTestMember(app, { branchId: 1 });
      const sinFila = await createTestMember(app, { branchId: 1 });
      await app.db.insert(schema.memberProfiles).values({
        tenantId: CTX.tenantId,
        userId: conMarca.id,
        onboardingCompletedAt: new Date(),
      });
      await app.db.insert(schema.memberProfiles).values({
        tenantId: CTX.tenantId,
        userId: filaSinMarca.id,
      });
      return { conMarca, filaSinMarca, sinFila };
    }

    it("runMorningEnergyForTenantTz: encola la energía matinal SOLO al alumno con marca", async () => {
      await new NotificationService(app.db, app.log).seedTemplates(CTX);
      const { conMarca, filaSinMarca, sinFila } = await sembrarTres();
      for (const m of [conMarca, filaSinMarca, sinFila]) {
        await app.db.insert(schema.deviceTokens).values({
          tenantId: CTX.tenantId,
          userId: m.id,
          token: `tok-entrada-${m.id}-${Math.random().toString(36).slice(2)}`,
          platform: "android",
        });
      }
      const [sede] = await app.db
        .select({ timezone: schema.branches.timezone })
        .from(schema.branches)
        .where(eq(schema.branches.id, 1))
        .limit(1);

      const result = await runMorningEnergyForTenantTz(
        app.db,
        CTX,
        sede.timezone,
      );

      // HOY: la energía matinal EXCLUYE al alumno sin marca (con o sin fila).
      expect(result.eligible).toBe(1);
      expect(result.queued).toBe(1);

      const filas = await app.db
        .select({ userId: schema.pendingNotifications.userId })
        .from(schema.pendingNotifications)
        .innerJoin(
          schema.notificationTemplates,
          eq(
            schema.pendingNotifications.templateId,
            schema.notificationTemplates.id,
          ),
        )
        .where(
          and(
            eq(schema.pendingNotifications.tenantId, CTX.tenantId),
            eq(schema.notificationTemplates.templateKey, "morning_energy"),
          ),
        );
      const destinatarios = filas.map((f) => f.userId);
      expect(destinatarios).toContain(conMarca.id);
      expect(destinatarios).not.toContain(filaSinMarca.id);
      expect(destinatarios).not.toContain(sinFila.id);
    });

    it("runBatchSegmentRecalculation: recalcula el segmento SOLO del alumno con marca", async () => {
      await new NotificationService(app.db, app.log).seedTemplates(CTX);
      const { conMarca, filaSinMarca, sinFila } = await sembrarTres();
      expect((await profileRows(conMarca.id))[0].segmentUpdatedAt).toBeNull();
      expect(
        (await profileRows(filaSinMarca.id))[0].segmentUpdatedAt,
      ).toBeNull();

      const result = await runBatchSegmentRecalculation(app.db);
      expect(typeof result.transitionsFound).toBe("number");
      expect(typeof result.notificationsQueued).toBe("number");
      expect(typeof result.ghostReattempts).toBe("number");

      // HOY: el batch toca solo a quien tiene la marca (le fija `segment_updated_at`).
      expect(
        (await profileRows(conMarca.id))[0].segmentUpdatedAt,
      ).not.toBeNull();
      // Al que tiene fila pero no marca, ni lo mira.
      expect(
        (await profileRows(filaSinMarca.id))[0].segmentUpdatedAt,
      ).toBeNull();
      // Y el que no tiene fila sigue sin fila (el batch no la crea).
      expect(await profileRows(sinFila.id)).toHaveLength(0);
    });
  });
});
