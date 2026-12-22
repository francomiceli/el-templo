/**
 * Fase 230 (plan 02) — `agora_open` y `encuentro_open` en las rutas de
 * encuentros del alumno.
 *
 * Por HTTP, con el token de cada persona. Cada caso bueno afirma que la fila
 * EXISTE: el registro se traga sus errores, así que "la ruta respondió 200" no
 * prueba nada.
 *
 * Reloj: los casos de día usan un reloj falso solo para `Date`. Los de la ventana
 * de 10 segundos usan el reloj real, porque `signed_at` lo pone MySQL.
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
import type { FastifyBaseLogger, FastifyInstance } from "fastify";
import { and, eq, sql } from "drizzle-orm";
import {
  cleanAllTestData,
  createStaffUser,
  createTestApp,
  getAuthToken,
} from "../helpers";
import * as schema from "../../src/db/schema";
import { tenantWhere } from "../../src/modules/shared/tenant";
import {
  addDays,
  buildClassDateTime,
  todayInTz,
} from "../../src/modules/shared/date-utils";
import type { CommunityUseDb } from "../../src/modules/community-usage/record-use";
import { recordEncuentroOpen } from "../../src/modules/encuentros/encuentro-open";
import {
  ENC_CTX,
  firstBranch,
  seedActiveMember,
  seedEncuentro,
  seedInscripcion,
} from "../encuentros/_fixtures";
import { USO_CTX, cortarRegistroDeUso, usosDe } from "./_helpers";

const BASE = "/api/members/encuentros";
const PASSWORD = "pass123456";

interface Alumno {
  id: number;
  token: string;
  email: string;
}

describe("Fase 230-02: uso de Ágora y de los encuentros", () => {
  let app: FastifyInstance;
  let branchId: number;
  let tz: string;
  let seq = 0;

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    const branch = await firstBranch(app);
    branchId = branch.id;
    tz = branch.timezone;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await cleanAllTestData(app);
    await app.close();
  });

  // ── Siembra y pedidos ──────────────────────────────────────────────────────

  async function alumno(): Promise<Alumno> {
    seq += 1;
    const email = `uso-230-02-agora-${seq}-${Date.now().toString(36)}@test.com`;
    const member = await seedActiveMember(app, { branchId, email });
    return { ...member, email };
  }

  async function encuentro(): Promise<number> {
    const { encuentroIds } = await seedEncuentro(app);
    return encuentroIds[0];
  }

  function pedir(token: string, path: string) {
    return app.inject({
      method: "GET",
      url: `${BASE}${path}`,
      headers: { authorization: `Bearer ${token}` },
    });
  }

  async function ver(token: string, path: string): Promise<string> {
    const res = await pedir(token, path);
    expect(res.statusCode, res.body).toBe(200);
    return res.body;
  }

  async function anotarse(token: string, encuentroId: number): Promise<void> {
    const res = await app.inject({
      method: "POST",
      url: `${BASE}/${encuentroId}/attend`,
      headers: { authorization: `Bearer ${token}` },
      payload: {},
    });
    expect(res.statusCode, res.body).toBe(200);
  }

  async function darseDeBaja(
    token: string,
    encuentroId: number,
  ): Promise<void> {
    const res = await app.inject({
      method: "DELETE",
      url: `${BASE}/${encuentroId}/attend`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode, res.body).toBe(200);
  }

  /** Corre `signed_at` un minuto atrás, en el reloj de MySQL (el que lo puso). */
  async function envejecerAlta(inscripcionUserId: number): Promise<void> {
    await app.db
      .update(schema.encuentroInscripciones)
      .set({ signedAt: sql`CURRENT_TIMESTAMP - INTERVAL 60 SECOND` })
      .where(
        and(
          tenantWhere(schema.encuentroInscripciones, ENC_CTX),
          eq(schema.encuentroInscripciones.userId, inscripcionUserId),
        ),
      );
  }

  /** Corre `left_at` un minuto atrás, en el reloj de la app (el que lo escribe). */
  async function envejecerBaja(inscripcionUserId: number): Promise<void> {
    await app.db
      .update(schema.encuentroInscripciones)
      .set({ leftAt: new Date(Date.now() - 60_000) })
      .where(
        and(
          tenantWhere(schema.encuentroInscripciones, ENC_CTX),
          eq(schema.encuentroInscripciones.userId, inscripcionUserId),
        ),
      );
  }

  async function usosDeEvento(userId: number, event: string) {
    return (await usosDe(app, userId)).filter((uso) => uso.event === event);
  }

  async function agoraSeenAt(userId: number): Promise<Date | null> {
    const [row] = await app.db
      .select({ agoraSeenAt: schema.memberProfiles.agoraSeenAt })
      .from(schema.memberProfiles)
      .where(
        and(
          tenantWhere(schema.memberProfiles, ENC_CTX),
          eq(schema.memberProfiles.userId, userId),
        ),
      );
    return row?.agoraSeenAt ?? null;
  }

  /**
   * Hace fallar SOLO la lectura de inscripciones de `recordEncuentroOpen`, que se
   * reconoce por la clave `recentSignupId`. El resto de las lecturas pasa.
   */
  function cortarLecturaDeInscripciones(): {
    disparos: () => number;
    restaurar: () => void;
  } {
    const selectOriginal = app.db.select.bind(app.db) as (
      ...args: unknown[]
    ) => unknown;
    let disparos = 0;
    const selectFalso = (...args: unknown[]): unknown => {
      const [fields] = args;
      if (
        typeof fields === "object" &&
        fields !== null &&
        "recentSignupId" in fields
      ) {
        disparos += 1;
        throw new Error("boom: no se pueden leer las inscripciones");
      }
      return selectOriginal(...args);
    };
    const spy = vi
      .spyOn(app.db, "select")
      .mockImplementation(selectFalso as unknown as typeof app.db.select);
    return {
      disparos: () => disparos,
      restaurar: () => spy.mockRestore(),
    };
  }

  // ── agora_open ─────────────────────────────────────────────────────────────

  it("dos entradas el mismo día suman en una fila y al día siguiente nace otra (REQ-01)", async () => {
    const yo = await alumno();
    const hoy = todayInTz(tz);
    const manana = addDays(hoy, 1);

    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(buildClassDateTime(hoy, "12:00", tz));
    const tokenHoy = await getAuthToken(app, yo.email, PASSWORD);
    await ver(tokenHoy, "/upcoming");
    await ver(tokenHoy, "/upcoming");

    const primeras = await usosDe(app, yo.id);
    expect(primeras).toHaveLength(1);
    expect(primeras[0]).toMatchObject({
      event: "agora_open",
      refId: 0,
      localDate: hoy,
      useCount: 2,
    });

    vi.setSystemTime(buildClassDateTime(manana, "12:00", tz));
    const tokenManana = await getAuthToken(app, yo.email, PASSWORD);
    await ver(tokenManana, "/upcoming");

    const filas = await usosDe(app, yo.id);
    expect(filas.map((f) => [f.localDate, f.useCount])).toEqual([
      [hoy, 2],
      [manana, 1],
    ]);
  });

  it("a las 23:30 de la sede el uso cae en ese día (REQ-11)", async () => {
    const yo = await alumno();
    const hoy = todayInTz(tz);

    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(buildClassDateTime(hoy, "23:30", tz));
    const token = await getAuthToken(app, yo.email, PASSWORD);
    await ver(token, "/upcoming");

    const filas = await usosDe(app, yo.id);
    expect(filas).toHaveLength(1);
    expect(filas[0].localDate).toBe(hoy);
  });

  // ── encuentro_open ─────────────────────────────────────────────────────────

  it("abrir un encuentro deja su id y ver la lista de próximos no (REQ-03)", async () => {
    const yo = await alumno();
    const id = await encuentro();

    await ver(yo.token, "/upcoming");
    expect(await usosDeEvento(yo.id, "encuentro_open")).toHaveLength(0);

    await ver(yo.token, `/${id}`);
    const filas = await usosDeEvento(yo.id, "encuentro_open");
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({ refId: id, useCount: 1 });
  });

  it("el pedido que sigue a anotarse no cuenta como apertura (REQ-03)", async () => {
    const yo = await alumno();
    const id = await encuentro();

    await anotarse(yo.token, id);
    await ver(yo.token, `/${id}`);

    expect(await usosDeEvento(yo.id, "encuentro_open")).toHaveLength(0);
  });

  it("el pedido que sigue a darse de baja tampoco, aunque el alta sea vieja (REQ-03)", async () => {
    const yo = await alumno();
    const id = await encuentro();
    await seedInscripcion(app, {
      encuentroId: id,
      userId: yo.id,
      status: "asiste",
    });
    await envejecerAlta(yo.id);

    await darseDeBaja(yo.token, id);
    await ver(yo.token, `/${id}`);

    expect(await usosDeEvento(yo.id, "encuentro_open")).toHaveLength(0);
  });

  it("con el alta de hace un minuto la apertura sí se cuenta", async () => {
    const yo = await alumno();
    const id = await encuentro();
    await anotarse(yo.token, id);
    await envejecerAlta(yo.id);

    await ver(yo.token, `/${id}`);

    expect(await usosDeEvento(yo.id, "encuentro_open")).toHaveLength(1);
  });

  it("con la baja de hace un minuto la apertura sí se cuenta", async () => {
    const yo = await alumno();
    const id = await encuentro();
    await anotarse(yo.token, id);
    await darseDeBaja(yo.token, id);
    await envejecerAlta(yo.id);
    await envejecerBaja(yo.id);

    await ver(yo.token, `/${id}`);

    expect(await usosDeEvento(yo.id, "encuentro_open")).toHaveLength(1);
  });

  it("lo que hizo otra persona en ese encuentro no frena el registro", async () => {
    const yo = await alumno();
    const otra = await alumno();
    const id = await encuentro();

    await anotarse(otra.token, id);
    await ver(yo.token, `/${id}`);

    expect(await usosDeEvento(yo.id, "encuentro_open")).toHaveLength(1);
  });

  it("lo que hice en otro encuentro no frena el registro", async () => {
    const yo = await alumno();
    const id = await encuentro();
    const otroId = await encuentro();

    await anotarse(yo.token, otroId);
    await ver(yo.token, `/${id}`);

    const filas = await usosDeEvento(yo.id, "encuentro_open");
    expect(filas.map((f) => f.refId)).toEqual([id]);
  });

  it("un encuentro inexistente responde 404 y no deja fila", async () => {
    const yo = await alumno();

    const res = await pedir(yo.token, "/999999999");

    expect(res.statusCode, res.body).toBe(404);
    expect(await usosDe(app, yo.id)).toHaveLength(0);
  });

  // ── Staff, fallas y lo que no cambia ───────────────────────────────────────

  it("un coach pide las dos rutas y no queda nada (REQ-08)", async () => {
    seq += 1;
    const email = `staff-230-02-agora-${seq}-${Date.now().toString(36)}@test.com`;
    const coachId = await createStaffUser(app, {
      email,
      password: PASSWORD,
      firstName: "Coach",
      lastName: "Uso",
      role: "coach",
      branchId,
    });
    const token = await getAuthToken(app, email, PASSWORD);
    const id = await encuentro();

    await ver(token, "/upcoming");
    // El detalle ya es del alumno: al equipo le responde 404.
    const detalle = await pedir(token, `/${id}`);
    expect(detalle.statusCode, detalle.body).toBe(404);
    // Aunque la ruta lo dejara pasar, el registro lo filtra por rol.
    await recordEncuentroOpen(app.db, USO_CTX, app.log, coachId, id);

    expect(await usosDe(app, coachId)).toHaveLength(0);
  });

  it.each(["upcoming", "detalle"])(
    "con el registro cortado, %s responde 200 con el mismo cuerpo (REQ-09)",
    async (cual) => {
      const yo = await alumno();
      const id = await encuentro();
      const path = cual === "upcoming" ? "/upcoming" : `/${id}`;

      const corte = cortarRegistroDeUso(app);
      const conCorte = await ver(yo.token, path);
      corte.restaurar();

      expect(corte.intentos()).toBeGreaterThan(0);
      expect(await usosDe(app, yo.id)).toHaveLength(0);

      const sinCorte = await ver(yo.token, path);
      expect(conCorte).toBe(sinCorte);
      expect(await usosDe(app, yo.id)).toHaveLength(1);
    },
  );

  it.each(["lanza", "rechaza"])(
    "si la lectura de inscripciones %s, resuelve, avisa y no guarda (REQ-09)",
    async (modo) => {
      const yo = await alumno();
      const id = await encuentro();
      const warn = vi.fn();
      const insert = vi.fn();
      const falla = new Error("boom: sin lectura");
      const select =
        modo === "lanza"
          ? () => {
              throw falla;
            }
          : () => ({
              from: () => ({
                where: () => ({ limit: () => Promise.reject(falla) }),
              }),
            });
      const db = { select, insert } as unknown as CommunityUseDb;
      const log = { warn } as unknown as FastifyBaseLogger;

      await expect(
        recordEncuentroOpen(db, USO_CTX, log, yo.id, id),
      ).resolves.toBeUndefined();

      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: USO_CTX.tenantId,
          userId: yo.id,
          encuentroId: id,
        }),
        expect.any(String),
      );
      expect(insert).not.toHaveBeenCalled();
    },
  );

  it("con solo esa lectura fallando, el detalle responde igual y no deja fila (REQ-09)", async () => {
    const yo = await alumno();
    const id = await encuentro();

    const corte = cortarLecturaDeInscripciones();
    const conFalla = await ver(yo.token, `/${id}`);
    corte.restaurar();

    expect(corte.disparos()).toBeGreaterThan(0);
    // Antes del pedido de control: ese sí deja una fila.
    expect(await usosDeEvento(yo.id, "encuentro_open")).toHaveLength(0);

    const sinFalla = await ver(yo.token, `/${id}`);
    expect(conFalla).toBe(sinFalla);
    expect(await usosDeEvento(yo.id, "encuentro_open")).toHaveLength(1);
  });

  it("la lista de próximos no marca el visto y marcar el visto no deja uso (T-11)", async () => {
    const yo = await alumno();
    await encuentro();

    await ver(yo.token, "/upcoming");
    expect(await agoraSeenAt(yo.id)).toBeNull();

    const otra = await alumno();
    const res = await app.inject({
      method: "POST",
      url: `${BASE}/seen`,
      headers: { authorization: `Bearer ${otra.token}` },
    });
    expect(res.statusCode, res.body).toBe(204);
    expect(await agoraSeenAt(otra.id)).not.toBeNull();
    expect(await usosDe(app, otra.id)).toHaveLength(0);
  });
});
