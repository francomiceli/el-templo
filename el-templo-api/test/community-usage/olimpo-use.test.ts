/**
 * Fase 230 (plan 02) — `olimpo_detail` y `olimpo_breakdown`.
 *
 * El pedido de Olimpo que hace la portada de Ágora (`tabla=mes&periodo=esta` sin
 * `sede`) no cuenta; cualquier otro sí. Cada caso bueno afirma que la fila
 * EXISTE, porque el registro se traga sus errores.
 *
 * Una IP distinta por pedido para no gastar el tope por IP.
 */
import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
  beforeEach,
  afterEach,
  vi,
} from "vitest";
import type { FastifyInstance } from "fastify";
import {
  cleanAllTestData,
  createStaffUser,
  createTestApp,
  getAuthToken,
} from "../helpers";
import * as schema from "../../src/db/schema";
import { tenantValues } from "../../src/modules/shared/tenant";
import type { OlimpoResponse } from "../../src/modules/aura/olimpo-service";
import { COMMUNITY_CONSENT_CURRENT_VERSION } from "../../src/modules/scheduling/community-consent-text";
import {
  ENC_CTX,
  firstBranch,
  seedMemberWithPlan,
} from "../encuentros/_fixtures";
import { cortarRegistroDeUso, usosDe } from "./_helpers";

const URL_OLIMPO = "/api/members/aura/olimpo";
const URL_DESGLOSE = "/api/members/aura/olimpo/desglose";
const PASSWORD = "pass123456";

/** Exactamente lo que manda la portada de Ágora en cada entrada. */
const PORTADA = { tabla: "mes", periodo: "esta" };
/** La lista de la que sale el `ref` de una fila para el desglose. */
const LISTA_GENERAL = { tabla: "mes", periodo: "esta", sede: "todas" };

const ACEPTO = {
  communityGeneral: true,
  communityVisible: true,
  communityOlimpo: true,
  communityConsent: "acepto" as const,
  communityConsentVersion: COMMUNITY_CONSENT_CURRENT_VERSION,
};

type Perfil = Partial<typeof schema.memberProfiles.$inferInsert>;

describe("Fase 230-02: uso de Olimpo", () => {
  let app: FastifyInstance;
  let branchId: number;
  let ipSeq = 0;
  let refSeq = 230200;

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    branchId = (await firstBranch(app)).id;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await cleanAllTestData(app);
    await app.close();
  });

  // ── Siembra y pedidos ──────────────────────────────────────────────────────

  /** Alumno con plan y Aura de este mes (figura en la tabla del mes). */
  async function alumno(
    perfil: Perfil = ACEPTO,
  ): Promise<{ id: number; token: string }> {
    const member = await seedMemberWithPlan(app, { branchId });
    const set: Perfil = { ...perfil, communityConsentAt: new Date() };
    await app.db
      .insert(schema.memberProfiles)
      .values(tenantValues(ENC_CTX, { userId: member.id, ...set }))
      .onDuplicateKeyUpdate({ set });
    refSeq += 1;
    await app.db.insert(schema.auraTransactions).values(
      tenantValues(ENC_CTX, {
        userId: member.id,
        sourceType: "attendance" as const,
        amount: 10,
        referenceId: refSeq,
        createdAt: new Date(),
      }),
    );
    return { id: member.id, token: member.token };
  }

  function pedir(
    token: string,
    url: string,
    query: Record<string, string> = {},
  ) {
    ipSeq += 1;
    return app.inject({
      method: "GET",
      url,
      query,
      headers: { authorization: `Bearer ${token}` },
      remoteAddress: `10.230.${(ipSeq >> 8) & 255}.${ipSeq & 255}`,
    });
  }

  async function ver(
    token: string,
    url: string,
    query: Record<string, string> = {},
  ): Promise<string> {
    const res = await pedir(token, url, query);
    expect(res.statusCode, res.body).toBe(200);
    return res.body;
  }

  /** La clave opaca de la primera fila de la lista general del mes. */
  async function refDeUnaFila(token: string): Promise<string> {
    const body = JSON.parse(
      await ver(token, URL_OLIMPO, LISTA_GENERAL),
    ) as OlimpoResponse;
    const ref = body.board?.rows[0]?.ref;
    expect(ref, "la lista del mes no trae filas").toBeTruthy();
    return ref ?? "";
  }

  async function desgloses(userId: number) {
    return (await usosDe(app, userId)).filter(
      (uso) => uso.event === "olimpo_breakdown",
    );
  }

  // ── La lista ───────────────────────────────────────────────────────────────

  it("el pedido de la portada no deja fila (REQ-02)", async () => {
    const yo = await alumno();

    await ver(yo.token, URL_OLIMPO, PORTADA);

    expect(await usosDe(app, yo.id)).toHaveLength(0);
  });

  it.each<{ variante: string; query: Record<string, string> }>([
    { variante: "sin parámetros", query: {} },
    { variante: "solo tabla=mes", query: { tabla: "mes" } },
    { variante: "solo periodo=esta", query: { periodo: "esta" } },
    { variante: "el mes pasado", query: { tabla: "mes", periodo: "pasada" } },
    { variante: "otra tabla", query: { tabla: "semana", periodo: "esta" } },
    { variante: "con sede", query: LISTA_GENERAL },
  ])("$variante deja olimpo_detail (REQ-02)", async ({ query }) => {
    const yo = await alumno();

    await ver(yo.token, URL_OLIMPO, query);

    const filas = await usosDe(app, yo.id);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({
      event: "olimpo_detail",
      refId: 0,
      useCount: 1,
    });
  });

  it("un alumno oculto de la comunidad también queda registrado (T-10)", async () => {
    const yo = await alumno({ ...ACEPTO, communityOlimpo: false });

    const body = JSON.parse(
      await ver(yo.token, URL_OLIMPO, { periodo: "pasada" }),
    ) as OlimpoResponse;

    expect(body.access).toEqual({ canSee: false, reason: "oculto" });
    const filas = await usosDe(app, yo.id);
    expect(filas.map((f) => f.event)).toEqual(["olimpo_detail"]);
  });

  // ── El desglose ────────────────────────────────────────────────────────────

  it("abrir el desglose de una fila deja olimpo_breakdown (REQ-02)", async () => {
    const yo = await alumno();
    const ref = await refDeUnaFila(yo.token);

    await ver(yo.token, URL_DESGLOSE, { ...LISTA_GENERAL, ref });

    const filas = await desgloses(yo.id);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({ refId: 0, useCount: 1 });
  });

  // ── Errores y staff ────────────────────────────────────────────────────────

  it("un desglose con un ref inventado (404) no deja fila", async () => {
    const yo = await alumno();

    const res = await pedir(yo.token, URL_DESGLOSE, {
      ...LISTA_GENERAL,
      ref: "A".repeat(22),
    });

    expect(res.statusCode, res.body).toBe(404);
    expect(await usosDe(app, yo.id)).toHaveLength(0);
  });

  it("una tabla inválida (400) no deja fila en ninguna de las dos rutas", async () => {
    const yo = await alumno();

    const lista = await pedir(yo.token, URL_OLIMPO, { tabla: "nada" });
    const desglose = await pedir(yo.token, URL_DESGLOSE, {
      ...LISTA_GENERAL,
      tabla: "nada",
      ref: "A".repeat(22),
    });

    expect(lista.statusCode, lista.body).toBe(400);
    expect(desglose.statusCode, desglose.body).toBe(400);
    expect(await usosDe(app, yo.id)).toHaveLength(0);
  });

  it("un coach ve la lista y el desglose y no queda nada (REQ-08)", async () => {
    await alumno();
    const email = `staff-230-02-olimpo-${Date.now().toString(36)}@test.com`;
    const coachId = await createStaffUser(app, {
      email,
      password: PASSWORD,
      firstName: "Coach",
      lastName: "Uso",
      role: "coach",
      branchId,
    });
    const token = await getAuthToken(app, email, PASSWORD);

    const ref = await refDeUnaFila(token);
    await ver(token, URL_DESGLOSE, { ...LISTA_GENERAL, ref });

    expect(await usosDe(app, coachId)).toHaveLength(0);
  });

  // ── Fallas ─────────────────────────────────────────────────────────────────

  it("con el registro cortado, la lista responde 200 con el mismo cuerpo (REQ-09)", async () => {
    const yo = await alumno();
    const query = { tabla: "mes", periodo: "pasada" };

    const corte = cortarRegistroDeUso(app);
    const conCorte = await ver(yo.token, URL_OLIMPO, query);
    corte.restaurar();

    expect(corte.intentos()).toBeGreaterThan(0);
    expect(await usosDe(app, yo.id)).toHaveLength(0);

    const sinCorte = await ver(yo.token, URL_OLIMPO, query);
    expect(conCorte).toBe(sinCorte);
    expect(await usosDe(app, yo.id)).toHaveLength(1);
  });

  it("con el registro cortado, el desglose responde 200 con el mismo cuerpo (REQ-09)", async () => {
    const yo = await alumno();
    const query = { ...LISTA_GENERAL, ref: await refDeUnaFila(yo.token) };

    const corte = cortarRegistroDeUso(app);
    const conCorte = await ver(yo.token, URL_DESGLOSE, query);
    corte.restaurar();

    expect(corte.intentos()).toBeGreaterThan(0);
    expect(await desgloses(yo.id)).toHaveLength(0);

    const sinCorte = await ver(yo.token, URL_DESGLOSE, query);
    expect(conCorte).toBe(sinCorte);
    expect(await desgloses(yo.id)).toHaveLength(1);
  });
});
