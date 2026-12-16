/**
 * Fase 219.1 Plan 03 (D-01, D-04, D-10, D-12, D-13, D-20, D-23, DP-3, DP-12,
 * DP-42, DP-43; VIS-05, VIS-06): respuesta al pop-up de la comunidad, historial
 * de consentimiento y estado en `/me`.
 *
 * - `POST /api/members/scheduling/attendees/consent` guarda la respuesta y una
 *   fila `popup` en `community_consent_log`.
 * - `PUT /api/members/scheduling/attendees/visibility` escribe una fila `perfil`.
 * - `GET /api/auth/me` devuelve `communityAllowed` y `communityConsent`.
 *
 * Las fechas se calculan relativas a hoy en la zona de la sede y no hay ids de
 * `users` fijos. La clave `community.consent_cutoff` de `tenant_settings` (que
 * `cleanAllTestData` no limpia) se borra en cada `afterEach`.
 */
import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
  afterEach,
  beforeEach,
} from "vitest";
import type { FastifyInstance } from "fastify";
import { and, asc, eq } from "drizzle-orm";
import {
  createTestApp,
  getAuthToken,
  registerUser,
  cleanAllTestData,
} from "../helpers";
import * as schema from "../../src/db/schema";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../../src/modules/shared/tenant";
import { TENANT_TEMPLO } from "../fixtures/second-tenant";
import { CONSENT_CUTOFF_SETTING_KEY } from "../../src/modules/scheduling/community-consent";
import {
  DEFAULT_TENANT_TIMEZONE,
  todayInTz,
} from "../../src/modules/shared/date-utils";

const MEMBER_URL = "/api/members/scheduling";
const CTX: TenantContext = { tenantId: TENANT_TEMPLO };

/** Huella sha256 conocida del texto "v1" (la misma que fijan los tests unitarios). */
const HUELLA_V1 =
  "38f42a440e65c1ba025254595ca8f7899eb4e3bdeefc0fa77279377534de1e27";

interface MeBody {
  communityVisible: boolean;
  communityGeneral: boolean;
  communityAllowed: boolean;
  communityConsent: {
    required: boolean;
    answer: "acepto" | "no_acepto" | null;
  };
}

interface EstadoBody {
  visible: boolean;
  noticeSeen: boolean;
  general: boolean;
  attendees: boolean;
  olimpo: boolean;
  olimpoAllowed: boolean;
  allowed: boolean;
  consent: { required: boolean; answer: "acepto" | "no_acepto" | null };
}

/** Misma fecha con `years` años menos (la fecha local de la sede es la de hoy). */
function yearsAgo(today: string, years: number): string {
  const md = today.slice(4) === "-02-29" ? "-02-28" : today.slice(4);
  return `${Number(today.slice(0, 4)) - years}${md}`;
}

describe("Fase 219.1-03: consentimiento de la comunidad (VIS-05, VIS-06)", () => {
  let app: FastifyInstance;
  let testBranchId: number;
  let testBranchCountry: string;
  let testBranchToday: string;
  let adminToken: string;
  let seq = 0;

  async function limpiarCorte(): Promise<void> {
    await app.db
      .delete(schema.tenantSettings)
      .where(
        and(
          tenantWhere(schema.tenantSettings, CTX),
          eq(schema.tenantSettings.settingKey, CONSENT_CUTOFF_SETTING_KEY),
        ),
      );
  }

  beforeAll(async () => {
    app = await createTestApp();
    const [branch] = await app.db
      .select({
        id: schema.branches.id,
        tz: schema.branches.timezone,
        country: schema.branches.country,
      })
      .from(schema.branches)
      .where(eq(schema.branches.isVirtual, false))
      .limit(1);
    testBranchId = branch.id;
    testBranchCountry = branch.country;
    testBranchToday = todayInTz(branch.tz ?? DEFAULT_TENANT_TIMEZONE);
    adminToken = await getAuthToken(app, "admin@test.com", "adminpass123");
    await limpiarCorte();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
  });

  afterEach(async () => {
    await limpiarCorte();
  });

  afterAll(async () => {
    await limpiarCorte();
    await cleanAllTestData(app);
    await app.close();
  });

  /** Registra un alumno (freemium, en la sede de prueba) y devuelve su id y token. */
  async function crearSocio(
    campos: {
      dateOfBirth?: string | null;
      status?: "freemium" | "activo" | "wellhub";
    } = {},
  ): Promise<{ id: number; token: string }> {
    seq += 1;
    const email = `consent-${seq}-${Date.now()}@test.com`;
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
    if (Object.keys(cambios).length > 0) {
      await app.db
        .update(schema.users)
        .set(cambios)
        .where(and(tenantWhere(schema.users, CTX), eq(schema.users.id, id)));
    }
    const token = await getAuthToken(app, email, "pass123456");
    return { id, token };
  }

  function adulto() {
    return crearSocio({ dateOfBirth: yearsAgo(testBranchToday, 30) });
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

  function responder(
    token: string,
    payload: Record<string, unknown>,
    remoteAddress?: string,
  ) {
    return app.inject({
      method: "POST",
      url: `${MEMBER_URL}/attendees/consent`,
      headers: { authorization: `Bearer ${token}` },
      payload,
      ...(remoteAddress === undefined ? {} : { remoteAddress }),
    });
  }

  function put(token: string, payload: Record<string, unknown>) {
    return app.inject({
      method: "PUT",
      url: `${MEMBER_URL}/attendees/visibility`,
      headers: { authorization: `Bearer ${token}` },
      payload,
    });
  }

  async function historial(userId: number) {
    return app.db
      .select()
      .from(schema.communityConsentLog)
      .where(
        and(
          tenantWhere(schema.communityConsentLog, CTX),
          eq(schema.communityConsentLog.userId, userId),
        ),
      )
      .orderBy(asc(schema.communityConsentLog.id));
  }

  async function perfil(userId: number) {
    const [row] = await app.db
      .select({
        visible: schema.memberProfiles.communityVisible,
        general: schema.memberProfiles.communityGeneral,
        olimpo: schema.memberProfiles.communityOlimpo,
        consent: schema.memberProfiles.communityConsent,
        consentVersion: schema.memberProfiles.communityConsentVersion,
        consentAt: schema.memberProfiles.communityConsentAt,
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

  // ── (a) acepto ─────────────────────────────────────────────────────────────

  it("(a) un adulto responde 'acepto': prende las tres partes, marca el aviso y deja una fila popup con la huella del texto", async () => {
    const socio = await adulto();

    const res = await responder(socio.token, {
      answer: "acepto",
      textVersion: "v1",
      appVersion: "1.10.0",
    });

    expect(res.statusCode, res.body).toBe(200);
    expect(JSON.parse(res.body)).toEqual({
      visible: true,
      noticeSeen: true,
      general: true,
      attendees: true,
      olimpo: true,
      olimpoAllowed: true,
      allowed: true,
      consent: { required: false, answer: "acepto" },
    });
    const guardado = await perfil(socio.id);
    expect(guardado?.consent).toBe("acepto");
    expect(guardado?.consentVersion).toBe("v1");
    expect(guardado?.consentAt).not.toBeNull();
    expect(guardado?.noticeSeenAt).not.toBeNull();
    expect(guardado?.general).toBe(true);
    expect(guardado?.visible).toBe(true);
    expect(guardado?.olimpo).toBe(true);

    const filas = await historial(socio.id);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({
      source: "popup",
      answer: "acepto",
      general: true,
      attendees: true,
      olimpo: true,
      textVersion: "v1",
      textHash: HUELLA_V1,
      appVersion: "1.10.0",
      branchId: testBranchId,
      country: testBranchCountry,
    });
  });

  // ── 2026-12-16: el título nuevo (texto v2) no vuelve a preguntar a nadie ────

  it("quien respondió el texto v1 ('acepto' o 'no acepto') no vuelve a responder con el texto v2 vigente, y quien nunca respondió sí", async () => {
    const acepto = await adulto();
    const noAcepto = await adulto();
    const sinRespuesta = await adulto();

    // La app ya publicada sigue mandando "v1".
    expect(
      (await responder(acepto.token, { answer: "acepto", textVersion: "v1" }))
        .statusCode,
    ).toBe(200);
    expect(
      (
        await responder(noAcepto.token, {
          answer: "no_acepto",
          textVersion: "v1",
        })
      ).statusCode,
    ).toBe(200);

    expect((await perfil(acepto.id))?.consentVersion).toBe("v1");
    expect((await me(acepto.token)).communityConsent).toEqual({
      required: false,
      answer: "acepto",
    });
    expect((await me(noAcepto.token)).communityConsent).toEqual({
      required: false,
      answer: "no_acepto",
    });
    expect((await me(sinRespuesta.token)).communityConsent).toEqual({
      required: true,
      answer: null,
    });

    // La app nueva manda "v2": se guarda y tampoco vuelve a preguntar.
    const res = await responder(sinRespuesta.token, {
      answer: "acepto",
      textVersion: "v2",
    });
    expect(res.statusCode, res.body).toBe(200);
    expect((await perfil(sinRespuesta.id))?.consentVersion).toBe("v2");
    expect((await me(sinRespuesta.token)).communityConsent).toEqual({
      required: false,
      answer: "acepto",
    });
  });

  // ── (b) no acepto ──────────────────────────────────────────────────────────

  it("(b) 'no_acepto' apaga solo el general: el Olimpo guardado en 0 y quiénes van quedan como estaban (D-10)", async () => {
    const socio = await adulto();
    await app.db.insert(schema.memberProfiles).values(
      tenantValues(CTX, {
        userId: socio.id,
        communityOlimpo: false,
        communityVisible: true,
      }),
    );

    const res = await responder(socio.token, {
      answer: "no_acepto",
      textVersion: "v1",
    });

    expect(res.statusCode, res.body).toBe(200);
    const body = JSON.parse(res.body) as EstadoBody;
    expect(body.general).toBe(false);
    expect(body.visible).toBe(false);
    expect(body.consent).toEqual({ required: false, answer: "no_acepto" });
    const guardado = await perfil(socio.id);
    expect(guardado?.general).toBe(false);
    expect(guardado?.olimpo).toBe(false);
    expect(guardado?.visible).toBe(true);
    expect(guardado?.consent).toBe("no_acepto");

    const filas = await historial(socio.id);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({
      source: "popup",
      answer: "no_acepto",
      general: false,
      attendees: true,
      olimpo: false,
      appVersion: null,
    });
  });

  // ── (c) versión desconocida ────────────────────────────────────────────────

  it("(c) una versión de texto desconocida da 400 y no escribe nada (DP-3)", async () => {
    const socio = await adulto();

    const res = await responder(socio.token, {
      answer: "acepto",
      textVersion: "v9",
    });

    expect(res.statusCode, res.body).toBe(400);
    expect(JSON.parse(res.body).message).toBe(
      "No reconocemos esta versión del texto.",
    );
    expect(await historial(socio.id)).toHaveLength(0);
    expect(await perfil(socio.id)).toBeUndefined();
  });

  // ── (d) menores ────────────────────────────────────────────────────────────

  it("(d) un menor no puede responder ni prender nada: 400 y cero filas; apagar el general sí se puede (D-13, DP-14, DP-15)", async () => {
    const socio = await crearSocio({
      dateOfBirth: yearsAgo(testBranchToday, 15),
    });

    const respuesta = await responder(socio.token, {
      answer: "acepto",
      textVersion: "v1",
    });
    expect(respuesta.statusCode, respuesta.body).toBe(400);
    expect(JSON.parse(respuesta.body).message).toBe(
      "La comunidad es para mayores de 18.",
    );

    const prender = await put(socio.token, { general: true });
    expect(prender.statusCode, prender.body).toBe(400);
    expect(JSON.parse(prender.body).message).toBe(
      "La comunidad es para mayores de 18.",
    );
    expect(await historial(socio.id)).toHaveLength(0);
    expect(await perfil(socio.id)).toBeUndefined();

    const apagar = await put(socio.token, { general: false });
    expect(apagar.statusCode, apagar.body).toBe(200);
    const body = JSON.parse(apagar.body) as EstadoBody;
    expect(body.allowed).toBe(false);
    expect(body.consent.required).toBe(false);
  });

  // ── (e) historial desde Perfil ─────────────────────────────────────────────

  it("(e) cada cambio desde Perfil deja UNA fila 'perfil': con la versión de la app si la manda y NULL si no (app 1.9.x)", async () => {
    const socio = await adulto();

    const nueva = await put(socio.token, {
      attendees: false,
      appVersion: "1.10.0",
    });
    expect(nueva.statusCode, nueva.body).toBe(200);
    const vieja = await put(socio.token, { visible: true });
    expect(vieja.statusCode, vieja.body).toBe(200);

    const filas = await historial(socio.id);
    expect(filas).toHaveLength(2);
    expect(filas[0]).toMatchObject({
      source: "perfil",
      answer: null,
      attendees: false,
      appVersion: "1.10.0",
      textVersion: null,
      textHash: null,
      branchId: testBranchId,
      country: testBranchCountry,
    });
    expect(filas[1]).toMatchObject({
      source: "perfil",
      answer: null,
      general: true,
      attendees: true,
      appVersion: null,
    });
  });

  // ── (f) /me ────────────────────────────────────────────────────────────────

  it("(f) /me: adulto sin respuesta debe responder; después de responder ya no; menor y staff nunca (D-12, D-13, D-20, DP-10)", async () => {
    const socio = await adulto();
    const antes = await me(socio.token);
    expect(antes.communityConsent).toEqual({ required: true, answer: null });
    expect(antes.communityAllowed).toBe(true);

    expect(
      (await responder(socio.token, { answer: "acepto", textVersion: "v1" }))
        .statusCode,
    ).toBe(200);
    const despues = await me(socio.token);
    expect(despues.communityConsent).toEqual({
      required: false,
      answer: "acepto",
    });

    const menor = await crearSocio({
      dateOfBirth: yearsAgo(testBranchToday, 15),
    });
    const meMenor = await me(menor.token);
    expect(meMenor.communityConsent.required).toBe(false);
    expect(meMenor.communityAllowed).toBe(false);
    expect(meMenor.communityGeneral).toBe(false);

    // Staff (el owner de prueba): nunca tiene que responder.
    const meStaff = await me(adminToken);
    expect(meStaff.communityConsent.required).toBe(false);
  });

  it("(f) /me: un alumno freemium y uno de Wellhub también tienen que responder (D-20)", async () => {
    const freemium = await crearSocio({
      dateOfBirth: yearsAgo(testBranchToday, 30),
      status: "freemium",
    });
    const wellhub = await crearSocio({
      dateOfBirth: yearsAgo(testBranchToday, 30),
      status: "wellhub",
    });

    expect((await me(freemium.token)).communityConsent.required).toBe(true);
    expect((await me(wellhub.token)).communityConsent.required).toBe(true);
  });

  // ── (g) corte ──────────────────────────────────────────────────────────────

  it("(g) con el corte vigente quien no respondió queda oculto pero tiene que responder; la foto previa lo salva hasta que diga 'no_acepto' (D-03, D-12, D-23)", async () => {
    await app.db.insert(schema.tenantSettings).values(
      tenantValues(CTX, {
        settingKey: CONSENT_CUTOFF_SETTING_KEY,
        settingValue: testBranchToday,
      }),
    );

    const sinRespuesta = await adulto();
    const oculto = await me(sinRespuesta.token);
    expect(oculto.communityVisible).toBe(false);
    expect(oculto.communityConsent.required).toBe(true);

    const conFotoPrevia = await adulto();
    await app.db.insert(schema.memberProfiles).values(
      tenantValues(CTX, {
        userId: conFotoPrevia.id,
        communityVisible: true,
        communityPriorShown: true,
      }),
    );
    const visible = await me(conFotoPrevia.token);
    expect(visible.communityVisible).toBe(true);
    expect(visible.communityConsent.required).toBe(true);

    const res = await responder(conFotoPrevia.token, {
      answer: "no_acepto",
      textVersion: "v1",
    });
    expect(res.statusCode, res.body).toBe(200);
    expect((await me(conFotoPrevia.token)).communityVisible).toBe(false);
  });

  // ── (h) userId del body ────────────────────────────────────────────────────

  it("(h) un userId de otro alumno en el body se ignora: la fila es del dueño del token (T-219.1-10)", async () => {
    const a = await adulto();
    const b = await adulto();

    const res = await responder(b.token, {
      answer: "acepto",
      textVersion: "v1",
      userId: a.id,
    });

    expect(res.statusCode, res.body).toBe(200);
    expect(await historial(a.id)).toHaveLength(0);
    expect(await perfil(a.id)).toBeUndefined();
    const filasB = await historial(b.id);
    expect(filasB).toHaveLength(1);
    expect(filasB[0].userId).toBe(b.id);
  });

  // ── (i) el historial no se pisa ────────────────────────────────────────────

  it("(i) dos respuestas seguidas dejan dos filas popup y el perfil con la última (D-04)", async () => {
    const socio = await adulto();

    expect(
      (await responder(socio.token, { answer: "acepto", textVersion: "v1" }))
        .statusCode,
    ).toBe(200);
    expect(
      (await responder(socio.token, { answer: "no_acepto", textVersion: "v1" }))
        .statusCode,
    ).toBe(200);

    const filas = await historial(socio.id);
    expect(filas.map((f) => f.answer)).toEqual(["acepto", "no_acepto"]);
    expect(filas.every((f) => f.source === "popup")).toBe(true);
    const guardado = await perfil(socio.id);
    expect(guardado?.consent).toBe("no_acepto");
    expect(guardado?.general).toBe(false);
  });

  // ── (j) staff ──────────────────────────────────────────────────────────────

  it("(j) el staff recibe 403 y no escribe nada en el historial (DP-43)", async () => {
    const res = await responder(adminToken, {
      answer: "acepto",
      textVersion: "v1",
    });

    expect(res.statusCode, res.body).toBe(403);
    expect(JSON.parse(res.body).message).toBe(
      "Solo los alumnos responden este aviso.",
    );
    const filas = await app.db
      .select({ id: schema.communityConsentLog.id })
      .from(schema.communityConsentLog)
      .where(tenantWhere(schema.communityConsentLog, CTX));
    expect(filas).toHaveLength(0);
  });

  // ── (k) tope por alumno ────────────────────────────────────────────────────

  it("(k) el mismo alumno puede responder 10 veces por minuto: la 11.ª da 429 y no escribe fila (DP-42)", async () => {
    const socio = await adulto();
    const ip = "203.0.113.77";

    for (let i = 0; i < 10; i += 1) {
      const res = await responder(
        socio.token,
        { answer: i % 2 === 0 ? "acepto" : "no_acepto", textVersion: "v1" },
        ip,
      );
      expect(res.statusCode, `intento ${i + 1}: ${res.body}`).toBe(200);
    }
    const onceava = await responder(
      socio.token,
      { answer: "acepto", textVersion: "v1" },
      ip,
    );

    expect(onceava.statusCode, onceava.body).toBe(429);
    expect(JSON.parse(onceava.body).message).toContain("Demasiados intentos");
    expect(await historial(socio.id)).toHaveLength(10);
  });
});
