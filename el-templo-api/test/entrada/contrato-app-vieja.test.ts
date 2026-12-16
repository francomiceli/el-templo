/**
 * CONTRATO DE LA APP VIEJA (versiones 1.9.10 a 1.10.2, siguen en uso).
 *
 * La API nueva tiene que seguir aceptando TAL CUAL lo que esas versiones mandan y seguir
 * devolviendo las claves que leen. Estos tests mandan EXACTAMENTE los cuerpos que arma la app de
 * hoy y afirman status y que las claves que la app lee ESTÁN presentes. A propósito se usa
 * "contiene estas claves" y no igualdad estricta: agregar campos nuevos no debe romperlos; lo que
 * sí debe romperlos es sacar o renombrar una clave que la app vieja lee.
 *
 * Fuentes en la app (cuerpos y claves):
 *   - el-templo-app/src/modules/onboarding/composables/useOnboardingApi.ts (cuerpo de /complete)
 *   - el-templo-app/src/modules/onboarding/pages/OnboardingPage.vue (eventos de /analytics)
 *   - el-templo-app/src/stores/useComienzoStore.ts y src/types/comienzo.ts (El comienzo)
 *   - el-templo-app/src/modules/guia/composables/useIntroStoriesApi.ts (intro-stories)
 *   - el-templo-app/src/stores/useUserStore.ts, interface `UserProfile` (GET /auth/me)
 *   - el-templo-app/src/modules/communications (GET /communications/me/prompt)
 *
 * COMO CORRERLO
 * -------------
 *   cd el-templo-api && ./node_modules/.bin/vitest run test/entrada/contrato-app-vieja.test.ts
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import type { FastifyInstance } from "fastify";
import {
  cleanAllTestData,
  createStaffUser,
  createTestApp,
  createTestMember,
  getAuthToken,
  registerUser,
} from "../helpers";
import {
  readComienzoDesde,
  setComienzoDesde,
} from "../fixtures/comienzo-desde";
import { restoreTemploFlags } from "../fixtures/module-flags";
import {
  addDays,
  localToday,
  seedPlan,
  seedSedeYHorario,
  seedSubscription,
} from "../comienzo/_fixtures";

/** Afirma que `objeto` trae TODAS las claves de `claves` (puede traer más). */
function esperarClaves(objeto: unknown, claves: readonly string[]): void {
  expect(objeto).toBeTypeOf("object");
  expect(objeto).not.toBeNull();
  const presentes = Object.keys(objeto as Record<string, unknown>);
  for (const clave of claves) {
    expect(presentes, `falta la clave "${clave}"`).toContain(clave);
  }
}

interface CompleteBody {
  profile: Record<string, unknown>;
  auraAwarded: number;
}

// Las 7 claves de ComienzoState (el-templo-app/src/types/comienzo.ts).
const CLAVES_COMIENZO = [
  "eligible",
  "readCount",
  "current",
  "currentReady",
  "completed",
  "closed",
  "auraAmount",
] as const;

// Las claves NO opcionales de `UserProfile` (useUserStore.ts) y las opcionales que la API de hoy
// ya manda: la app vieja lee todas.
const CLAVES_ME_OBLIGATORIAS = [
  "id",
  "email",
  "firstName",
  "lastName",
  "role",
  "level",
  "branchId",
  "branchName",
  "branchIsVirtual",
  "branchCountry",
  "segment",
  "onboardingCompleted",
  "introStoriesSeenAt",
  "introStoriesCompletedAt",
  "introStoriesLastSlide",
  "gender",
  "dateOfBirth",
  "barChallengeCompleted",
  "barChallengeSeconds",
  "barChallengeAttemptedAt",
] as const;

const CLAVES_ME_OPCIONALES_QUE_HOY_VIENEN = [
  "branchTimezone",
  "memberSince",
  "address",
  "branchLocality",
  "auraEarned",
  "photoUrl",
  "photo",
  "profilePhotoAuraAvailable",
  "communityVisible",
  "communityNoticeSeen",
  "communityGeneral",
  "communityAttendees",
  "communityOlimpo",
  "communityOlimpoAllowed",
  "communityAllowed",
  "communityConsent",
] as const;

// GET /onboarding/profile (OnboardingProfile de la app, forma V1).
const CLAVES_PERFIL_ONBOARDING = [
  "goalType",
  "experienceLevel",
  "trainingFocus",
  "motivationStyle",
  "onboardingCompletedAt",
] as const;

// MemberPhotoState y CommunityConsentState anidados.
const CLAVES_PHOTO = [
  "url",
  "status",
  "pendingUrl",
  "rejectionReason",
  "source",
  "shared",
] as const;
const CLAVES_CONSENT = ["required", "answer"] as const;

// Los `kind` que la app vieja sabe dibujar. `share_piece` solo si ella lo pide con `pieces=1`.
const KINDS_APP_VIEJA = ["plan_expiry", "aviso", "rating", "improvement"];

describe("Contrato de la app vieja (1.9.10 a 1.10.2)", () => {
  let app: FastifyInstance;
  let originalDesde: string | null;

  beforeAll(async () => {
    app = await createTestApp();
    originalDesde = await readComienzoDesde(app);
  });

  afterAll(async () => {
    await cleanAllTestData(app);
    await setComienzoDesde(app, originalDesde);
    await restoreTemploFlags(app);
    await app.close();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
  });

  async function socio(label: string): Promise<{
    id: number;
    token: string;
    email: string;
  }> {
    const email = `contrato-${label}-${Date.now().toString(36)}@test.com`;
    const { user, token } = await registerUser(app, {
      email,
      password: "password123",
      branchId: 1,
    });
    return { id: Number(user.id), token, email };
  }

  function conToken(token: string) {
    return { authorization: `Bearer ${token}` };
  }

  // =========================================================================
  // POST /api/onboarding/complete
  // =========================================================================
  describe("POST /api/onboarding/complete (cuerpo de submitOnboardingV2)", () => {
    // Las 5 respuestas + `level` solo si eligió "el_templo" (useOnboardingApi.ts).
    const cuerpoSinNivel = {
      ageRange: "25_34",
      trainingBackground: "nunca",
      goal: "habito",
      painPoint: "tiempo",
      trainingFrequency: "3",
    };

    it("201 con profile.{avatarType, suggestedProgram, onboardingCompletedAt}; auraAwarded 5 la primera vez y 0 la segunda", async () => {
      const { token } = await socio("complete");

      const primera = await app.inject({
        method: "POST",
        url: "/api/onboarding/complete",
        headers: conToken(token),
        payload: cuerpoSinNivel,
      });
      expect(primera.statusCode, primera.body).toBe(201);
      const uno = primera.json() as CompleteBody;
      esperarClaves(uno, ["profile", "auraAwarded"]);
      esperarClaves(uno.profile, [
        "avatarType",
        "suggestedProgram",
        "onboardingCompletedAt",
      ]);
      expect(typeof uno.profile.avatarType).toBe("string");
      expect(typeof uno.profile.suggestedProgram).toBe("string");
      expect(typeof uno.profile.onboardingCompletedAt).toBe("string");
      expect(uno.auraAwarded).toBe(5);

      // Segunda vez (la app vieja puede reenviarlo): 201 de nuevo, sin Aura.
      const segunda = await app.inject({
        method: "POST",
        url: "/api/onboarding/complete",
        headers: conToken(token),
        payload: cuerpoSinNivel,
      });
      expect(segunda.statusCode, segunda.body).toBe(201);
      const dos = segunda.json() as CompleteBody;
      esperarClaves(dos.profile, [
        "avatarType",
        "suggestedProgram",
        "onboardingCompletedAt",
      ]);
      expect(dos.auraAwarded).toBe(0);
    });

    it("acepta el cuerpo con `level` (quien eligió el_templo en la pregunta 2)", async () => {
      const { token } = await socio("complete-level");
      const res = await app.inject({
        method: "POST",
        url: "/api/onboarding/complete",
        headers: conToken(token),
        payload: {
          ...cuerpoSinNivel,
          trainingBackground: "el_templo",
          level: "alfa",
        },
      });
      expect(res.statusCode, res.body).toBe(201);
      esperarClaves((res.json() as CompleteBody).profile, [
        "avatarType",
        "suggestedProgram",
        "onboardingCompletedAt",
      ]);
    });

    it("un cuerpo con claves de más (p. ej. userId) se acepta y la clave se descarta: el perfil es del token", async () => {
      const { token, id } = await socio("complete-extra");
      const res = await app.inject({
        method: "POST",
        url: "/api/onboarding/complete",
        headers: conToken(token),
        // HOY: el schema tiene additionalProperties false pero el validador de la API las
        // descarta en silencio (no hay 400). La marca la recibe quien tiene el token.
        payload: { ...cuerpoSinNivel, userId: id + 999999 },
      });
      expect(res.statusCode, res.body).toBe(201);
      const me = await app.inject({
        method: "GET",
        url: "/api/auth/me",
        headers: conToken(token),
      });
      expect((me.json() as { onboardingCompleted: boolean }).onboardingCompleted).toBe(
        true,
      );
    });

    it("GET /api/onboarding/profile (useProfileApi, hoy sin uso en la app): 204 sin fila; 200 con onboardingCompletedAt null si la fila existe sin marca; 200 con fecha al completar", async () => {
      const { token } = await socio("profile");
      const sinFila = await app.inject({
        method: "GET",
        url: "/api/onboarding/profile",
        headers: conToken(token),
      });
      expect(sinFila.statusCode).toBe(204);

      // Una fila de member_profiles sin marca (la crea intro-stories).
      await app.inject({
        method: "POST",
        url: "/api/auth/me/intro-stories",
        headers: conToken(token),
        payload: { event: "seen", lastSlide: 0 },
      });
      const sinMarca = await app.inject({
        method: "GET",
        url: "/api/onboarding/profile",
        headers: conToken(token),
      });
      // HOY: 200 aunque no haya terminado el cuestionario (basta con que exista la fila).
      expect(sinMarca.statusCode, sinMarca.body).toBe(200);
      esperarClaves(sinMarca.json(), CLAVES_PERFIL_ONBOARDING);
      expect(
        (sinMarca.json() as { onboardingCompletedAt: string | null })
          .onboardingCompletedAt,
      ).toBeNull();

      await app.inject({
        method: "POST",
        url: "/api/onboarding/complete",
        headers: conToken(token),
        payload: cuerpoSinNivel,
      });
      const completo = await app.inject({
        method: "GET",
        url: "/api/onboarding/profile",
        headers: conToken(token),
      });
      expect(completo.statusCode, completo.body).toBe(200);
      // HOY: devuelve la forma V1 (goalType, experienceLevel...), no la V2 del /complete.
      esperarClaves(completo.json(), CLAVES_PERFIL_ONBOARDING);
      expect(
        typeof (completo.json() as { onboardingCompletedAt: string | null })
          .onboardingCompletedAt,
      ).toBe("string");
    });
  });

  // =========================================================================
  // POST /api/onboarding/analytics
  // =========================================================================
  describe("POST /api/onboarding/analytics (eventos de OnboardingPage.vue)", () => {
    // Uno por cada llamada a `recordAnalytics` de OnboardingPage.vue.
    const eventosDeLaApp: Array<{ nombre: string; cuerpo: Record<string, unknown> }> =
      [
        { nombre: "quiz_started", cuerpo: { eventType: "quiz_started" } },
        {
          nombre: "pregunta respondida (edad)",
          cuerpo: {
            eventType: "question_answered",
            questionIndex: 0,
            answerValue: "25_34",
            durationMs: 1200,
          },
        },
        {
          nombre: "edad salteada",
          cuerpo: {
            eventType: "question_answered",
            questionIndex: 0,
            answerValue: "skipped",
            durationMs: 800,
          },
        },
        {
          nombre: "pregunta 5 respondida",
          cuerpo: {
            eventType: "question_answered",
            questionIndex: 4,
            answerValue: "3",
            durationMs: 900,
          },
        },
        {
          nombre: "reflect mostrado (sin questionIndex)",
          cuerpo: {
            eventType: "question_answered",
            answerValue: "reflect_shown:goal:habito",
          },
        },
        {
          nombre: "nivel elegido",
          cuerpo: {
            eventType: "question_answered",
            answerValue: "level:alfa",
            durationMs: 700,
          },
        },
        {
          nombre: "quiz_completed",
          cuerpo: { eventType: "quiz_completed", durationMs: 45000 },
        },
      ];

    for (const evento of eventosDeLaApp) {
      it(`204 con "${evento.nombre}"`, async () => {
        const { token } = await socio("analytics");
        const res = await app.inject({
          method: "POST",
          url: "/api/onboarding/analytics",
          headers: conToken(token),
          payload: evento.cuerpo,
        });
        expect(res.statusCode, res.body).toBe(204);
      });
    }

    it("sin token: 401", async () => {
      const res = await app.inject({
        method: "POST",
        url: "/api/onboarding/analytics",
        payload: { eventType: "quiz_started" },
      });
      expect(res.statusCode).toBe(401);
    });
  });

  // =========================================================================
  // El comienzo
  // =========================================================================
  describe("El comienzo (/api/members/comienzo)", () => {
    const BASE = "/api/members/comienzo";
    let branchId: number;
    let planId: number;
    let hoy: string;
    let addr = 0;

    beforeEach(async () => {
      hoy = localToday();
      await setComienzoDesde(app, addDays(hoy, -29));
      ({ branchId } = await seedSedeYHorario(app));
      planId = await seedPlan(app);
    });

    /** Un pedido con IP propia: el tope por usuario/IP no se pisa entre casos. */
    function pedir(
      method: "GET" | "POST",
      url: string,
      token: string,
      payload?: Record<string, unknown>,
    ) {
      addr += 1;
      return app.inject({
        method,
        url: `${BASE}${url}`,
        remoteAddress: `10.230.${Math.floor(addr / 250)}.${(addr % 250) + 1}`,
        headers: conToken(token),
        ...(payload === undefined ? {} : { payload }),
      });
    }

    async function alumnoElegible() {
      const m = await createTestMember(app, { branchId });
      await seedSubscription(app, {
        userId: m.id,
        planId,
        branchId,
        startDate: hoy,
      });
      return m;
    }

    it("GET /state trae las 7 claves de ComienzoState, para un alumno elegible y para uno que no", async () => {
      const elegible = await alumnoElegible();
      const res = await pedir("GET", "/state", elegible.token);
      expect(res.statusCode, res.body).toBe(200);
      esperarClaves(res.json(), CLAVES_COMIENZO);
      expect((res.json() as { eligible: boolean }).eligible).toBe(true);

      // Un registro propio sin pagos no es elegible, pero la forma es la misma.
      const { token } = await socio("comienzo-no-elegible");
      const noElegible = await pedir("GET", "/state", token);
      expect(noElegible.statusCode, noElegible.body).toBe(200);
      esperarClaves(noElegible.json(), CLAVES_COMIENZO);
      expect((noElegible.json() as { eligible: boolean }).eligible).toBe(false);
    });

    it("POST /sections/1/read: 200 con las 7 claves, con el cuerpo de la app ({skipMusculos}) y con {}", async () => {
      const a = await alumnoElegible();
      const res = await pedir("POST", "/sections/1/read", a.token, {
        skipMusculos: false,
      });
      expect(res.statusCode, res.body).toBe(200);
      esperarClaves(res.json(), CLAVES_COMIENZO);
      expect((res.json() as { readCount: number }).readCount).toBe(1);

      // Una app más vieja que no manda `skipMusculos`: `{}`. (Leer de nuevo la I es idempotente.)
      const conVacio = await pedir("POST", "/sections/1/read", a.token, {});
      expect(conVacio.statusCode, conVacio.body).toBe(200);
      esperarClaves(conVacio.json(), CLAVES_COMIENZO);
    });

    it("POST /sections/2/read sin una clase más: 409; POST /close antes de terminar: 409", async () => {
      const a = await alumnoElegible();
      expect(
        (await pedir("POST", "/sections/1/read", a.token, {})).statusCode,
      ).toBe(200);
      const segunda = await pedir("POST", "/sections/2/read", a.token, {});
      expect(segunda.statusCode, segunda.body).toBe(409);

      const cierre = await pedir("POST", "/close", a.token, {});
      expect(cierre.statusCode, cierre.body).toBe(409);
    });

    it("un alumno que no es elegible: POST /sections/1/read da 404", async () => {
      const { token } = await socio("comienzo-404");
      const res = await pedir("POST", "/sections/1/read", token, {});
      expect(res.statusCode, res.body).toBe(404);
    });

    it("un coach: GET /state responde con las 7 claves y POST /sections/1/read da 404", async () => {
      const email = `contrato-coach-${Date.now().toString(36)}@test.com`;
      await createStaffUser(app, {
        email,
        password: "staffpass222",
        firstName: "Coach",
        lastName: "Contrato",
        role: "coach",
        branchId,
      });
      const token = await getAuthToken(app, email, "staffpass222");
      const estado = await pedir("GET", "/state", token);
      expect(estado.statusCode, estado.body).toBe(200);
      esperarClaves(estado.json(), CLAVES_COMIENZO);
      const leer = await pedir("POST", "/sections/1/read", token, {});
      expect(leer.statusCode, leer.body).toBe(404);
    });
  });

  // =========================================================================
  // POST /api/auth/me/intro-stories
  // =========================================================================
  describe("POST /api/auth/me/intro-stories (useIntroStoriesApi)", () => {
    const CLAVES_PROGRESO = [
      "introStoriesSeenAt",
      "introStoriesCompletedAt",
      "introStoriesLastSlide",
    ] as const;

    it("event 'seen' y 'completed': 200 con los tres campos de progreso", async () => {
      const { token } = await socio("stories");

      const visto = await app.inject({
        method: "POST",
        url: "/api/auth/me/intro-stories",
        headers: conToken(token),
        payload: { event: "seen", lastSlide: 0 },
      });
      expect(visto.statusCode, visto.body).toBe(200);
      esperarClaves(visto.json(), CLAVES_PROGRESO);
      expect(
        (visto.json() as { introStoriesSeenAt: string | null }).introStoriesSeenAt,
      ).not.toBeNull();

      const completo = await app.inject({
        method: "POST",
        url: "/api/auth/me/intro-stories",
        headers: conToken(token),
        payload: { event: "completed", lastSlide: 6 },
      });
      expect(completo.statusCode, completo.body).toBe(200);
      esperarClaves(completo.json(), CLAVES_PROGRESO);
      const cuerpo = completo.json() as {
        introStoriesCompletedAt: string | null;
        introStoriesLastSlide: number | null;
      };
      expect(cuerpo.introStoriesCompletedAt).not.toBeNull();
      expect(cuerpo.introStoriesLastSlide).toBe(6);
    });
  });

  // =========================================================================
  // GET /api/auth/me
  // =========================================================================
  describe("GET /api/auth/me (interface UserProfile de useUserStore)", () => {
    it("un alumno nuevo: trae todas las claves obligatorias y las opcionales que hoy vienen", async () => {
      const { token } = await socio("me");
      const res = await app.inject({
        method: "GET",
        url: "/api/auth/me",
        headers: conToken(token),
      });
      expect(res.statusCode, res.body).toBe(200);
      const me = res.json() as Record<string, unknown>;
      esperarClaves(me, CLAVES_ME_OBLIGATORIAS);
      esperarClaves(me, CLAVES_ME_OPCIONALES_QUE_HOY_VIENEN);
      esperarClaves(me.photo, CLAVES_PHOTO);
      esperarClaves(me.communityConsent, CLAVES_CONSENT);

      // Los tipos que la app da por hecho.
      expect(typeof me.onboardingCompleted).toBe("boolean");
      expect(me.role).toBe("member");
      expect(typeof me.branchIsVirtual).toBe("boolean");
      expect(["AR", "ES"]).toContain(me.branchCountry);
      expect(typeof me.branchTimezone).toBe("string");
      expect(typeof me.memberSince).toBe("string");
    });

    it("un coach: las mismas claves obligatorias (el admin y la app comparten /auth/me)", async () => {
      const email = `contrato-me-coach-${Date.now().toString(36)}@test.com`;
      await createStaffUser(app, {
        email,
        password: "staffpass222",
        firstName: "Coach",
        lastName: "Me",
        role: "coach",
        branchId: 1,
      });
      const token = await getAuthToken(app, email, "staffpass222");
      const res = await app.inject({
        method: "GET",
        url: "/api/auth/me",
        headers: conToken(token),
      });
      expect(res.statusCode, res.body).toBe(200);
      esperarClaves(res.json(), CLAVES_ME_OBLIGATORIAS);
    });

    it("las claves de la sesión del login que la app guarda: token, accessToken, refreshToken y user", async () => {
      const { email } = await socio("sesion");
      const login = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { email, password: "password123" },
      });
      expect(login.statusCode, login.body).toBe(200);
      const cuerpo = login.json() as { user: unknown };
      esperarClaves(cuerpo, ["token", "accessToken", "refreshToken", "user"]);
      esperarClaves(cuerpo.user, [
        "id",
        "email",
        "firstName",
        "lastName",
        "role",
        "level",
        "branchId",
        "branchName",
        "branchIsVirtual",
        "branchCountry",
        "branchTimezone",
        "gender",
        "dateOfBirth",
        "onboardingCompleted",
      ]);
    });
  });

  // =========================================================================
  // GET /api/communications/me/prompt
  // =========================================================================
  describe("GET /api/communications/me/prompt", () => {
    function kindDe(res: { json: () => unknown }): string | null {
      const body = res.json() as { prompt: { kind: string } | null };
      return body.prompt?.kind ?? null;
    }

    it("sin ?pieces=1: no hay prompt o el kind es de los que la app vieja conoce (nunca share_piece)", async () => {
      const { token } = await socio("prompt");
      const res = await app.inject({
        method: "GET",
        url: "/api/communications/me/prompt",
        headers: conToken(token),
      });
      expect(res.statusCode, res.body).toBe(200);
      esperarClaves(res.json(), ["prompt"]);
      const kind = kindDe(res);
      if (kind !== null) expect(KINDS_APP_VIEJA).toContain(kind);
    });

    it("con ?pieces=1: no hay prompt o el kind es de los conocidos más share_piece", async () => {
      const { token } = await socio("prompt-pieces");
      const res = await app.inject({
        method: "GET",
        url: "/api/communications/me/prompt?pieces=1",
        headers: conToken(token),
      });
      expect(res.statusCode, res.body).toBe(200);
      esperarClaves(res.json(), ["prompt"]);
      const kind = kindDe(res);
      if (kind !== null) {
        expect([...KINDS_APP_VIEJA, "share_piece"]).toContain(kind);
      }
    });

    it("un coach con ?pieces=1 nunca recibe share_piece (los eventos de compartir son del alumno)", async () => {
      const email = `contrato-prompt-coach-${Date.now().toString(36)}@test.com`;
      await createStaffUser(app, {
        email,
        password: "staffpass222",
        firstName: "Coach",
        lastName: "Prompt",
        role: "coach",
        branchId: 1,
      });
      const token = await getAuthToken(app, email, "staffpass222");
      const res = await app.inject({
        method: "GET",
        url: "/api/communications/me/prompt?pieces=1",
        headers: conToken(token),
      });
      expect(res.statusCode, res.body).toBe(200);
      const kind = kindDe(res);
      if (kind !== null) expect(KINDS_APP_VIEJA).toContain(kind);
    });

    it("sin token: 401", async () => {
      const res = await app.inject({
        method: "GET",
        url: "/api/communications/me/prompt",
      });
      expect(res.statusCode).toBe(401);
    });
  });
});
