// Fase 228, plan 08 (REQ-05, REQ-07, REQ-08, REQ-03; T-03, T-04, T-16, T-228-08-01 a 05) — la
// capacidad `camino=2` por las tres puertas de entrada del alumno: GET /api/auth/me (query),
// POST /api/auth/login y POST /api/campaigns/exchange (cuerpo). Contra MySQL real.
//
// Sin la capacidad la respuesta es la de hoy (los archivos A y C de esta carpeta lo fijan campo por
// campo; acá se prueba además que NO aparece ninguna clave nueva). Con la capacidad, la respuesta
// suma `camino` y, si corresponde, estampa la entrada una sola vez.
//
// Casos de `/auth/me`: 1 a 14. Login: 15 a 19. Canje: 20 a 22.
//
// COMO CORRERLO
// -------------
//   ./node_modules/.bin/vitest run test/entrada/camino-capacidad.test.ts --hookTimeout=480000
process.env.DRY_RUN = "true";

import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
  afterEach,
  beforeEach,
  vi,
} from "vitest";
import type { FastifyInstance } from "fastify";
import { and, desc, eq } from "drizzle-orm";
import {
  cleanAllTestData,
  createEligibleFreemium,
  createStaffUser,
  createTestApp,
  createTestCampaign,
  createTestMember,
  createTestSend,
  getAuthToken,
} from "../helpers";
import * as schema from "../../src/db/schema";
import * as caminoService from "../../src/modules/camino/service";
import { resolveCaminoAuthInfo } from "../../src/modules/camino/service";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../../src/modules/shared/tenant";
import { signCampaignToken } from "../../src/modules/campaigns/token-service";
import { TENANT_TEMPLO } from "../fixtures/second-tenant";
import {
  readPrimerMesConfig,
  setPrimerMesConfig,
  type PrimerMesRaw,
} from "../fixtures/primer-mes";
import { addDays, localToday } from "../comienzo/_fixtures";

const CTX: TenantContext = { tenantId: TENANT_TEMPLO };
const PASSWORD = "pass123456";

interface CaminoBody {
  mode: "nuevo" | "viejo";
  splashPending: boolean;
  on: boolean;
}

interface PerfilBody {
  id: number;
  role: string;
  onboardingCompleted: boolean;
  camino?: CaminoBody;
}

interface SesionBody {
  user: {
    id: number;
    role: string;
    onboardingCompleted: boolean;
    camino?: CaminoBody;
  };
  destination?: string;
}

describe("Capacidad camino=2 por las tres puertas (REQ-05, REQ-07, REQ-08)", () => {
  let app: FastifyInstance;
  let ownerId: number;
  let original: PrimerMesRaw;
  let seq = 0;
  let addrSeq = 0;

  beforeAll(async () => {
    app = await createTestApp();
    original = await readPrimerMesConfig(app);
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
  });

  afterAll(async () => {
    await cleanAllTestData(app);
    await setPrimerMesConfig(app, original);
    await app.close();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    await encender();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // ─── helpers ──────────────────────────────────────────────────────────────

  async function encender(): Promise<void> {
    await setPrimerMesConfig(app, {
      desde: addDays(localToday(), -29),
      activo: "1",
    });
  }

  /** Una IP propia por pedido: los topes por IP del login y del canje no se pisan entre casos. */
  function ip(): string {
    addrSeq += 1;
    return `10.228.${Math.floor(addrSeq / 250)}.${(addrSeq % 250) + 1}`;
  }

  async function alumno(): Promise<{
    id: number;
    token: string;
    email: string;
  }> {
    seq += 1;
    const m = await createTestMember(app, {
      firstName: "Capacidad",
      lastName: `Camino${seq}`,
    });
    return { id: m.id, token: m.token, email: m.email };
  }

  async function profesor(): Promise<{ id: number; email: string }> {
    seq += 1;
    const email = `coach-cap-${Date.now().toString(36)}-${seq}@test.com`;
    const id = await createStaffUser(app, {
      email,
      password: PASSWORD,
      firstName: "Coach",
      lastName: `Cap${seq}`,
      role: "coach",
      branchId: 1,
    });
    return { id, email };
  }

  function me(token: string, query = "") {
    return app.inject({
      method: "GET",
      url: `/api/auth/me${query}`,
      remoteAddress: ip(),
      headers: { authorization: `Bearer ${token}` },
    });
  }

  function login(payload: Record<string, unknown>) {
    return app.inject({
      method: "POST",
      url: "/api/auth/login",
      remoteAddress: ip(),
      payload,
    });
  }

  function canjear(payload: Record<string, unknown>) {
    return app.inject({
      method: "POST",
      url: "/api/campaigns/exchange",
      remoteAddress: ip(),
      payload,
    });
  }

  async function perfilDe(userId: number) {
    const [row] = await app.db
      .select({
        onboardingCompletedAt: schema.memberProfiles.onboardingCompletedAt,
        camino2EnteredAt: schema.memberProfiles.camino2EnteredAt,
        camino2SplashOfferedAt: schema.memberProfiles.camino2SplashOfferedAt,
      })
      .from(schema.memberProfiles)
      .where(
        and(
          tenantWhere(schema.memberProfiles, CTX),
          eq(schema.memberProfiles.userId, userId),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  async function ultimoLogin(userId: number) {
    const [row] = await app.db
      .select({
        appVersion: schema.memberLogins.appVersion,
        platform: schema.memberLogins.platform,
      })
      .from(schema.memberLogins)
      .where(
        and(
          tenantWhere(schema.memberLogins, CTX),
          eq(schema.memberLogins.userId, userId),
        ),
      )
      .orderBy(desc(schema.memberLogins.id))
      .limit(1);
    return row ?? null;
  }

  /** Estampa la entrada como lo haría la app nueva. */
  async function estampar(userId: number): Promise<void> {
    await resolveCaminoAuthInfo(
      app.db,
      CTX,
      { id: userId, role: "member" },
      { stamp: true },
    );
  }

  /** La marca del cuestionario viejo (la escribe la API de onboarding; acá se siembra directo). */
  async function ponerMarcaVieja(userId: number): Promise<void> {
    await app.db
      .insert(schema.memberProfiles)
      .values(tenantValues(CTX, { userId }))
      .onDuplicateKeyUpdate({ set: { userId } });
    await app.db
      .update(schema.memberProfiles)
      .set({ onboardingCompletedAt: new Date() })
      .where(
        and(
          tenantWhere(schema.memberProfiles, CTX),
          eq(schema.memberProfiles.userId, userId),
        ),
      );
  }

  async function pedirPerfil(token: string, query: string) {
    const res = await me(token, query);
    expect(res.statusCode, res.body).toBe(200);
    return res.json() as PerfilBody;
  }

  // ─── GET /api/auth/me ─────────────────────────────────────────────────────

  describe("GET /api/auth/me", () => {
    it("(1) sin camino: no hay clave camino y la versión no suma claves", async () => {
      const a = await alumno();
      const sin = await pedirPerfil(a.token, "");
      const conVersion = await pedirPerfil(
        a.token,
        "?appVersion=1.11.0&platform=ios",
      );
      expect("camino" in sin).toBe(false);
      expect("camino" in conVersion).toBe(false);
      expect(Object.keys(conVersion).sort()).toEqual(Object.keys(sin).sort());
      // Sin la capacidad no se estampa nada.
      expect((await perfilDe(a.id))?.camino2EnteredAt ?? null).toBeNull();
    });

    it("(2) camino=2, alumno sin marcas, encendido: nuevo, splash pendiente y estampado", async () => {
      const a = await alumno();
      const body = await pedirPerfil(a.token, "?camino=2");
      expect(body.camino).toEqual({
        mode: "nuevo",
        splashPending: true,
        on: true,
      });
      const perfil = await perfilDe(a.id);
      expect(perfil?.camino2EnteredAt).toBeInstanceOf(Date);
      expect(body.onboardingCompleted).toBe(false);
      expect(perfil?.onboardingCompletedAt ?? null).toBeNull();
    });

    it("(3) segunda llamada: la fecha de entrada no se mueve", async () => {
      const a = await alumno();
      await pedirPerfil(a.token, "?camino=2");
      const primera = (await perfilDe(a.id))?.camino2EnteredAt;
      expect(primera).toBeTruthy();
      await new Promise((r) => setTimeout(r, 1100));
      const otra = await pedirPerfil(a.token, "?camino=2");
      expect(otra.camino?.mode).toBe("nuevo");
      expect((await perfilDe(a.id))?.camino2EnteredAt?.getTime()).toBe(
        primera?.getTime(),
      );
    });

    it("(4) la app vieja del mismo alumno, ya estampado, sigue sin camino y con el cuestionario pendiente", async () => {
      const a = await alumno();
      await pedirPerfil(a.token, "?camino=2");
      expect((await perfilDe(a.id))?.camino2EnteredAt).toBeTruthy();
      const vieja = await pedirPerfil(a.token, "");
      expect("camino" in vieja).toBe(false);
      expect(vieja.onboardingCompleted).toBe(false);
    });

    it("(5) apagado: viejo, on false y sin estampar", async () => {
      await setPrimerMesConfig(app, {
        desde: addDays(localToday(), -29),
        activo: "0",
      });
      const a = await alumno();
      const body = await pedirPerfil(a.token, "?camino=2");
      expect(body.camino).toEqual({
        mode: "viejo",
        splashPending: false,
        on: false,
      });
      expect((await perfilDe(a.id))?.camino2EnteredAt ?? null).toBeNull();
    });

    it("(6) sin fecha de corte cargada: viejo y sin estampar", async () => {
      await setPrimerMesConfig(app, { desde: null, activo: "1" });
      const a = await alumno();
      const body = await pedirPerfil(a.token, "?camino=2");
      expect(body.camino?.mode).toBe("viejo");
      expect(body.camino?.on).toBe(false);
      expect((await perfilDe(a.id))?.camino2EnteredAt ?? null).toBeNull();
    });

    it("(7) fecha de corte inválida: viejo y sin estampar", async () => {
      await setPrimerMesConfig(app, { desde: "ayer", activo: "1" });
      const a = await alumno();
      const body = await pedirPerfil(a.token, "?camino=2");
      expect(body.camino?.mode).toBe("viejo");
      expect(body.camino?.on).toBe(false);
      expect((await perfilDe(a.id))?.camino2EnteredAt ?? null).toBeNull();
    });

    it("(8) ya entró y después se apaga: sigue nuevo, sin splash (REQ-08)", async () => {
      const a = await alumno();
      await estampar(a.id);
      await setPrimerMesConfig(app, {
        desde: addDays(localToday(), -29),
        activo: "0",
      });
      const body = await pedirPerfil(a.token, "?camino=2");
      expect(body.camino).toEqual({
        mode: "nuevo",
        splashPending: false,
        on: false,
      });
    });

    it("(9) con la marca vieja y encendido: viejo y sin estampar", async () => {
      const a = await alumno();
      await ponerMarcaVieja(a.id);
      const body = await pedirPerfil(a.token, "?camino=2");
      expect(body.camino?.mode).toBe("viejo");
      expect(body.onboardingCompleted).toBe(true);
      expect((await perfilDe(a.id))?.camino2EnteredAt ?? null).toBeNull();
    });

    it("(10) un profe con camino=2: viejo y sin estampar", async () => {
      const coach = await profesor();
      const token = await getAuthToken(app, coach.email, PASSWORD);
      const body = await pedirPerfil(token, "?camino=2");
      expect(body.role).toBe("coach");
      expect(body.camino?.mode).toBe("viejo");
      expect((await perfilDe(coach.id))?.camino2EnteredAt ?? null).toBeNull();
    });

    it("(11) alta antigua sin marcas y encendido: nuevo (F-01)", async () => {
      const a = await alumno();
      await app.db
        .update(schema.users)
        .set({ createdAt: new Date(Date.now() - 60 * 24 * 3600 * 1000) })
        .where(and(tenantWhere(schema.users, CTX), eq(schema.users.id, a.id)));
      const body = await pedirPerfil(a.token, "?camino=2");
      expect(body.camino?.mode).toBe("nuevo");
      expect((await perfilDe(a.id))?.camino2EnteredAt).toBeTruthy();
    });

    it("(12) con el splash ya ofrecido: splashPending false", async () => {
      const a = await alumno();
      await estampar(a.id);
      await app.db
        .update(schema.memberProfiles)
        .set({ camino2SplashOfferedAt: new Date() })
        .where(
          and(
            tenantWhere(schema.memberProfiles, CTX),
            eq(schema.memberProfiles.userId, a.id),
          ),
        );
      const body = await pedirPerfil(a.token, "?camino=2");
      expect(body.camino).toEqual({
        mode: "nuevo",
        splashPending: false,
        on: true,
      });
    });

    it("(13) camino=3 y camino repetido: 200 sin la clave camino", async () => {
      const a = await alumno();
      for (const query of ["?camino=3", "?camino=2&camino=2", "?camino="]) {
        const body = await pedirPerfil(a.token, query);
        expect("camino" in body, query).toBe(false);
      }
      expect((await perfilDe(a.id))?.camino2EnteredAt ?? null).toBeNull();
    });

    it("(14) la versión y la plataforma quedan en member_logins; lo inválido se ignora sin 400", async () => {
      const a = await alumno();
      await pedirPerfil(a.token, "?appVersion=1.11.0&platform=android");
      expect(await ultimoLogin(a.id)).toEqual({
        appVersion: "1.11.0",
        platform: "android",
      });

      await pedirPerfil(a.token, "?appVersion=<script>&platform=windows");
      expect(await ultimoLogin(a.id)).toEqual({
        appVersion: null,
        platform: null,
      });

      await pedirPerfil(a.token, "");
      expect(await ultimoLogin(a.id)).toEqual({
        appVersion: null,
        platform: null,
      });
    });
  });

  // ─── POST /api/auth/login ─────────────────────────────────────────────────

  describe("POST /api/auth/login", () => {
    it("(15) sin camino: user sin clave camino y sin estampar", async () => {
      const a = await alumno();
      const res = await login({ email: a.email, password: PASSWORD });
      expect(res.statusCode, res.body).toBe(200);
      const body = res.json() as SesionBody;
      expect("camino" in body.user).toBe(false);
      expect(body.user.onboardingCompleted).toBe(false);
      expect((await perfilDe(a.id))?.camino2EnteredAt ?? null).toBeNull();
    });

    it("(16) camino 2: user.camino nuevo y estampado, sin tocar el cuestionario", async () => {
      const a = await alumno();
      const res = await login({
        email: a.email,
        password: PASSWORD,
        camino: "2",
      });
      expect(res.statusCode, res.body).toBe(200);
      const body = res.json() as SesionBody;
      expect(body.user.camino).toEqual({
        mode: "nuevo",
        splashPending: true,
        on: true,
      });
      expect(body.user.onboardingCompleted).toBe(false);
      const perfil = await perfilDe(a.id);
      expect(perfil?.camino2EnteredAt).toBeTruthy();
      expect(perfil?.onboardingCompletedAt ?? null).toBeNull();
    });

    it("(17) camino distinto de 2: 400", async () => {
      const a = await alumno();
      const res = await login({
        email: a.email,
        password: PASSWORD,
        camino: "3",
      });
      expect(res.statusCode).toBe(400);
    });

    it("(18) un profe con camino 2: user.camino viejo y sin estampar", async () => {
      const coach = await profesor();
      const res = await login({
        email: coach.email,
        password: PASSWORD,
        camino: "2",
      });
      expect(res.statusCode, res.body).toBe(200);
      const body = res.json() as SesionBody;
      expect(body.user.role).toBe("coach");
      expect(body.user.camino?.mode).toBe("viejo");
      expect((await perfilDe(coach.id))?.camino2EnteredAt ?? null).toBeNull();
    });

    it("(19) credenciales malas con camino 2: 401 como hoy y sin estampar", async () => {
      const a = await alumno();
      const mala = await login({
        email: a.email,
        password: "no-es-la-clave",
        camino: "2",
      });
      expect(mala.statusCode).toBe(401);
      const sinCamino = await login({
        email: a.email,
        password: "no-es-la-clave",
      });
      expect(sinCamino.statusCode).toBe(401);
      expect(mala.json()).toEqual(sinCamino.json());
      expect((await perfilDe(a.id))?.camino2EnteredAt ?? null).toBeNull();
    });
  });

  // ─── POST /api/campaigns/exchange ─────────────────────────────────────────

  describe("POST /api/campaigns/exchange", () => {
    async function sembrarCanje() {
      const { id: userId, email } = await createEligibleFreemium(app);
      const campaignId = await createTestCampaign(app, ownerId);
      const sendId = await createTestSend(app, campaignId, userId, email);
      const token = signCampaignToken({
        userId,
        campaignId,
        sendId,
        purpose: "login",
      });
      return { userId, token };
    }

    it("(20) sin camino: user sin clave camino, destination como hoy y sin estampar", async () => {
      const { userId, token } = await sembrarCanje();
      const res = await canjear({ token });
      expect(res.statusCode, res.body).toBe(200);
      const body = res.json() as SesionBody;
      expect("camino" in body.user).toBe(false);
      expect(body.destination).toBe("reservas-prueba");
      expect((await perfilDe(userId))?.camino2EnteredAt ?? null).toBeNull();
    });

    it("(21) camino 2: user.camino nuevo y estampado", async () => {
      const { userId, token } = await sembrarCanje();
      const res = await canjear({ token, camino: "2" });
      expect(res.statusCode, res.body).toBe(200);
      const body = res.json() as SesionBody;
      expect(body.user.camino?.mode).toBe("nuevo");
      expect(body.user.onboardingCompleted).toBe(false);
      expect(body.destination).toBe("reservas-prueba");
      const perfil = await perfilDe(userId);
      expect(perfil?.camino2EnteredAt).toBeTruthy();
      expect(perfil?.onboardingCompletedAt ?? null).toBeNull();
    });

    it("(22) token roto con camino 2: 401 con el mensaje de siempre", async () => {
      const res = await canjear({ token: "no-es-un-token", camino: "2" });
      expect(res.statusCode).toBe(401);
      expect((res.json() as { error: string }).error).toBe(
        "Enlace inválido o vencido",
      );
    });
  });

  // ─── Si la lectura del camino falla o tarda, la puerta responde igual ─────

  describe("falla o demora de la lectura del camino", () => {
    function romperLectura() {
      return vi
        .spyOn(caminoService, "resolveCaminoAuthInfo")
        .mockRejectedValue(new Error("se cayó la lectura del camino"));
    }

    it("(23) /auth/me con camino=2: 200 sin la clave camino, con el resto del perfil", async () => {
      const a = await alumno();
      const espia = romperLectura();
      const body = await pedirPerfil(a.token, "?camino=2");
      expect(espia).toHaveBeenCalled();
      expect("camino" in body).toBe(false);
      expect(body.id).toBe(a.id);
      expect(body.onboardingCompleted).toBe(false);
    });

    it("(24) login con camino 2: 200, sesión completa y user sin clave camino", async () => {
      const a = await alumno();
      const espia = romperLectura();
      const res = await login({
        email: a.email,
        password: PASSWORD,
        camino: "2",
      });
      expect(res.statusCode, res.body).toBe(200);
      const body = res.json() as SesionBody & { accessToken: string };
      expect(espia).toHaveBeenCalled();
      expect(typeof body.accessToken).toBe("string");
      expect("camino" in body.user).toBe(false);
    });

    it("(25) canje con camino 2: 200, sesión completa y user sin clave camino", async () => {
      const { id: userId, email } = await createEligibleFreemium(app);
      const campaignId = await createTestCampaign(app, ownerId);
      const sendId = await createTestSend(app, campaignId, userId, email);
      const token = signCampaignToken({
        userId,
        campaignId,
        sendId,
        purpose: "login",
      });
      const espia = romperLectura();
      const res = await canjear({ token, camino: "2" });
      expect(res.statusCode, res.body).toBe(200);
      const body = res.json() as SesionBody;
      expect(espia).toHaveBeenCalled();
      expect("camino" in body.user).toBe(false);
      expect(body.destination).toBe("reservas-prueba");
    });

    it("(26) /auth/me con camino=2 y la lectura colgada: responde 200 sin camino tras el tope", async () => {
      const a = await alumno();
      vi.spyOn(caminoService, "resolveCaminoAuthInfo").mockImplementation(
        () => new Promise(() => undefined),
      );
      const res = await me(a.token, "?camino=2");
      expect(res.statusCode, res.body).toBe(200);
      expect("camino" in (res.json() as PerfilBody)).toBe(false);
    }, 20000);
  });
});
