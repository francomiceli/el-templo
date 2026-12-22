/**
 * Fase 230 (plan 03) — `encuentro_signup` y `encuentro_leave`: anotarse y darse
 * de baja de un encuentro, registrados solo cuando de verdad pasó.
 *
 * Por HTTP, con el token de cada persona. Cada caso bueno afirma que la fila
 * EXISTE (el registro se traga sus errores) y, donde importa, el `use_count`:
 * repetir un toque no suma.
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
import { and, eq } from "drizzle-orm";
import {
  cleanAllTestData,
  createStaffUser,
  createTestApp,
  getAuthToken,
} from "../helpers";
import * as schema from "../../src/db/schema";
import { tenantWhere } from "../../src/modules/shared/tenant";
import { todayInTz } from "../../src/modules/shared/date-utils";
import { EncuentrosSignupService } from "../../src/modules/encuentros/signup-service";
import { restoreTemploFlags } from "../fixtures/module-flags";
import {
  ENC_CTX,
  firstBranch,
  seedActiveMember,
  seedEncuentro,
} from "../encuentros/_fixtures";
import { cortarRegistroDeUso, usosDe } from "./_helpers";

const BASE = "/api/members/encuentros";
const PASSWORD = "pass123456";

const CLAVES_ALTA = [
  "auraAwarded",
  "goingCount",
  "state",
  "waitlistCount",
  "waitlistPosition",
];
const CLAVES_BAJA = ["auraRemoved", "goingCount", "waitlistCount"];

describe("Fase 230-03: uso de anotarse y darse de baja", () => {
  let app: FastifyInstance;
  let branchId: number;
  let tz: string;

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    await restoreTemploFlags(app);
    const branch = await firstBranch(app);
    branchId = branch.id;
    tz = branch.timezone;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await cleanAllTestData(app);
    await app.close();
  });

  // ── Siembra y pedidos ──────────────────────────────────────────────────────

  function alumno() {
    return seedActiveMember(app, { branchId });
  }

  async function encuentro(capacity: number | null = null): Promise<number> {
    const { encuentroIds } = await seedEncuentro(app, { capacity });
    return encuentroIds[0];
  }

  function anotarse(token: string, encuentroId: number, payload: object = {}) {
    return app.inject({
      method: "POST",
      url: `${BASE}/${encuentroId}/attend`,
      headers: { authorization: `Bearer ${token}` },
      payload,
    });
  }

  function darseDeBaja(token: string, encuentroId: number) {
    return app.inject({
      method: "DELETE",
      url: `${BASE}/${encuentroId}/attend`,
      headers: { authorization: `Bearer ${token}` },
    });
  }

  async function estadoDe(userId: number, encuentroId: number) {
    const rows = await app.db
      .select({ status: schema.encuentroInscripciones.status })
      .from(schema.encuentroInscripciones)
      .where(
        and(
          tenantWhere(schema.encuentroInscripciones, ENC_CTX),
          eq(schema.encuentroInscripciones.userId, userId),
          eq(schema.encuentroInscripciones.encuentroId, encuentroId),
        ),
      );
    return rows.map((row) => row.status);
  }

  /** `evento -> use_count` de una persona (una fila por evento y encuentro). */
  async function cuentasDe(userId: number): Promise<Record<string, number>> {
    const filas = await usosDe(app, userId);
    return Object.fromEntries(filas.map((f) => [f.event, f.useCount]));
  }

  function claves(body: string): string[] {
    return Object.keys(JSON.parse(body) as object).sort();
  }

  // ── Anotarse ───────────────────────────────────────────────────────────────

  it("anotarse deja encuentro_signup con el id del encuentro (REQ-05)", async () => {
    const yo = await alumno();
    const id = await encuentro();

    const res = await anotarse(yo.token, id);

    expect(res.statusCode, res.body).toBe(200);
    expect(claves(res.body)).toEqual(CLAVES_ALTA);
    const filas = await usosDe(app, yo.id);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({
      event: "encuentro_signup",
      refId: id,
      useCount: 1,
      localDate: todayInTz(tz),
    });
  });

  it("entrar a la lista de espera también la deja", async () => {
    const primero = await alumno();
    const yo = await alumno();
    const id = await encuentro(1);
    await anotarse(primero.token, id);

    const res = await anotarse(yo.token, id, { waitlist: true });

    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toMatchObject({ state: "espera" });
    const filas = await usosDe(app, yo.id);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({
      event: "encuentro_signup",
      refId: id,
      useCount: 1,
    });
  });

  it("repetir «Quiero ir» estando anotado no suma", async () => {
    const yo = await alumno();
    const id = await encuentro();
    await anotarse(yo.token, id);

    const res = await anotarse(yo.token, id);

    expect(res.statusCode, res.body).toBe(200);
    expect(claves(res.body)).toEqual(CLAVES_ALTA);
    const filas = await usosDe(app, yo.id);
    expect(filas).toHaveLength(1);
    expect(filas[0].useCount).toBe(1);
  });

  it("dos toques simultáneos cuentan una sola alta y una sola baja", async () => {
    const yo = await alumno();
    const id = await encuentro();

    const altas = await Promise.all([
      anotarse(yo.token, id),
      anotarse(yo.token, id),
    ]);
    const bajas = await Promise.all([
      darseDeBaja(yo.token, id),
      darseDeBaja(yo.token, id),
    ]);

    for (const res of [...altas, ...bajas]) {
      expect(res.statusCode, res.body).toBe(200);
    }
    expect(await cuentasDe(yo.id)).toEqual({
      encuentro_signup: 1,
      encuentro_leave: 1,
    });
  });

  // ── Darse de baja ──────────────────────────────────────────────────────────

  it("darse de baja deja encuentro_leave con ese id (REQ-05)", async () => {
    const yo = await alumno();
    const id = await encuentro();
    await anotarse(yo.token, id);

    const res = await darseDeBaja(yo.token, id);

    expect(res.statusCode, res.body).toBe(200);
    expect(claves(res.body)).toEqual(CLAVES_BAJA);
    const filas = await usosDe(app, yo.id);
    expect(filas.map((f) => [f.event, f.refId, f.useCount])).toEqual([
      ["encuentro_signup", id, 1],
      ["encuentro_leave", id, 1],
    ]);
  });

  it("una baja sin estar anotado no deja fila", async () => {
    const yo = await alumno();
    const id = await encuentro();

    const res = await darseDeBaja(yo.token, id);

    expect(res.statusCode, res.body).toBe(200);
    expect(claves(res.body)).toEqual(CLAVES_BAJA);
    expect(await usosDe(app, yo.id)).toHaveLength(0);
  });

  it("anotarse, bajarse y volver a anotarse: dos altas y una baja", async () => {
    const yo = await alumno();
    const id = await encuentro();

    await anotarse(yo.token, id);
    await darseDeBaja(yo.token, id);
    const res = await anotarse(yo.token, id);

    expect(res.statusCode, res.body).toBe(200);
    expect(await usosDe(app, yo.id)).toHaveLength(2);
    expect(await cuentasDe(yo.id)).toEqual({
      encuentro_signup: 2,
      encuentro_leave: 1,
    });
  });

  // ── Lo que no se registra ──────────────────────────────────────────────────

  it("encuentro lleno (409) e inexistente (404) no dejan fila", async () => {
    const primero = await alumno();
    const yo = await alumno();
    const id = await encuentro(1);
    await anotarse(primero.token, id);

    const lleno = await anotarse(yo.token, id);
    const alta = await anotarse(yo.token, 999_999_999);
    const baja = await darseDeBaja(yo.token, 999_999_999);

    expect(lleno.statusCode, lleno.body).toBe(409);
    expect(alta.statusCode, alta.body).toBe(404);
    expect(baja.statusCode, baja.body).toBe(404);
    expect(await usosDe(app, yo.id)).toHaveLength(0);
  });

  it("quien sube desde la lista de espera no suma otra alta", async () => {
    const primero = await alumno();
    const yo = await alumno();
    const id = await encuentro(1);
    await anotarse(primero.token, id);
    await anotarse(yo.token, id, { waitlist: true });

    await darseDeBaja(primero.token, id);

    expect(await estadoDe(yo.id, id)).toEqual(["asiste"]);
    expect(await cuentasDe(yo.id)).toEqual({ encuentro_signup: 1 });
    expect(await cuentasDe(primero.id)).toEqual({
      encuentro_signup: 1,
      encuentro_leave: 1,
    });
  });

  it("a alguien del equipo la ruta lo rechaza y no queda nada (REQ-08)", async () => {
    const email = `uso-230-03-signup-coach-${Date.now().toString(36)}@test.com`;
    const coachId = await createStaffUser(app, {
      email,
      password: PASSWORD,
      firstName: "Coach",
      lastName: "Encuentro",
      role: "coach",
      branchId,
    });
    const token = await getAuthToken(app, email, PASSWORD);
    const id = await encuentro();

    const alta = await anotarse(token, id);
    const baja = await darseDeBaja(token, id);

    expect(alta.statusCode, alta.body).toBe(404);
    expect(baja.statusCode, baja.body).toBe(404);
    expect(await usosDe(app, coachId)).toHaveLength(0);
  });

  // ── Fallas y contrato ──────────────────────────────────────────────────────

  it("con el registro cortado, anotarse y bajarse responden igual y la inscripción queda (REQ-09)", async () => {
    const yo = await alumno();
    const cortado = await encuentro();
    const normal = await encuentro();

    const corte = cortarRegistroDeUso(app);
    const alta = await anotarse(yo.token, cortado);
    expect(await estadoDe(yo.id, cortado)).toEqual(["asiste"]);
    const baja = await darseDeBaja(yo.token, cortado);
    corte.restaurar();

    expect(alta.statusCode, alta.body).toBe(200);
    expect(baja.statusCode, baja.body).toBe(200);
    expect(corte.intentos()).toBe(2);
    expect(await estadoDe(yo.id, cortado)).toEqual(["baja"]);
    expect(await usosDe(app, yo.id)).toHaveLength(0);

    const altaNormal = await anotarse(yo.token, normal);
    const bajaNormal = await darseDeBaja(yo.token, normal);
    expect(alta.body).toBe(altaNormal.body);
    expect(baja.body).toBe(bajaNormal.body);
    expect(await usosDe(app, yo.id)).toHaveLength(2);
  });

  // El esquema de la ruta recorta las claves de más, así que las marcas
  // internas solo se ven llamando al servicio.
  it("el servicio no devuelve sus marcas internas en ninguna salida", async () => {
    const yo = await alumno();
    const id = await encuentro();
    const service = new EncuentrosSignupService(app);
    const salidas = {
      alta: await service.attend(ENC_CTX, yo.id, id, {}),
      altaRepetida: await service.attend(ENC_CTX, yo.id, id, {}),
      baja: await service.leave(ENC_CTX, yo.id, id),
      bajaRepetida: await service.leave(ENC_CTX, yo.id, id),
    };

    expect(Object.keys(salidas.alta).sort()).toEqual(CLAVES_ALTA);
    expect(Object.keys(salidas.altaRepetida).sort()).toEqual(CLAVES_ALTA);
    expect(Object.keys(salidas.baja).sort()).toEqual(CLAVES_BAJA);
    expect(Object.keys(salidas.bajaRepetida).sort()).toEqual(CLAVES_BAJA);
    expect(await cuentasDe(yo.id)).toEqual({
      encuentro_signup: 1,
      encuentro_leave: 1,
    });
  });
});
