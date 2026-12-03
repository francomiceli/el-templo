import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import { createTestApp, getAuthToken } from "../helpers";
import { eq } from "drizzle-orm";
import * as schema from "../../src/db/schema";

/**
 * PATCH /admin/sessions/:sessionId/blocks/:blockId/exercises/:prescriptionId
 *
 * Sentry 2026-12-03: al borrar la nota de un ejercicio, el admin mandaba el
 * campo como `undefined`, el JSON lo descartaba y el PATCH llegaba con `{}`.
 * La API respondía 500 ("No hay campos para actualizar") y lo reportaba a
 * Sentry. Ahora un body vacío es un 400, y `notes: null` borra la nota.
 */
describe("PATCH prescription (update-prescription)", () => {
  let app: FastifyInstance;
  let adminToken: string;
  let formatId: number;

  beforeAll(async () => {
    app = await createTestApp();
    adminToken = await getAuthToken(app, "admin@test.com", "adminpass123");

    const existing = await app.db
      .select()
      .from(schema.formats)
      .where(eq(schema.formats.name, "Tabata"));
    if (existing.length === 0) {
      await app.db.insert(schema.formats).values({
        name: "Tabata",
        type: "technical",
        description: "Tabata test format",
      });
    }
    const [fmt] = await app.db
      .select()
      .from(schema.formats)
      .where(eq(schema.formats.name, "Tabata"));
    formatId = fmt.id;
  });

  afterAll(async () => {
    await app.close();
  });

  // Semana única por caso para no cruzarse con otros tests (800 y 900 ya en uso).
  let weekCounter = 700;

  interface Setup {
    sessionId: number;
    blockId: number;
    prescriptionId: number;
  }

  /** Una sesión con un bloque NUCLEUS (sin sync de INITIUM) y una prescripción con nota. */
  async function createPrescription(): Promise<Setup> {
    const week = weekCounter++;
    const [sessionResult] = await app.db.insert(schema.sessions).values({
      dayId: `W${week}-lunes-alfa`,
      week,
      day: "lunes",
      levelGroup: "alfa_delta",
      blockCount: 1,
    });
    const sessionId = Number(sessionResult.insertId);

    const [blockResult] = await app.db.insert(schema.sessionBlocks).values({
      sessionId,
      blockId: `W${week}-lunes-alfa-NUCLEUS`,
      role: "NUCLEUS",
      route: "PL",
      pattern: "PUSH",
      intensity: 70,
      repsBudget: 100,
      formatId,
      formatName: "Tabata",
      exerciseCount: 1,
      sortOrder: 0,
    });
    const blockId = Number(blockResult.insertId);

    const [prescriptionResult] = await app.db
      .insert(schema.sessionPrescriptions)
      .values({
        blockId,
        exerciseId: 1000,
        exerciseName: "Flexiones",
        contraction: "CON",
        reps: 10,
        seconds: 0,
        rest: 30,
        notes: "Codos pegados",
        sortOrder: 0,
      });

    return {
      sessionId,
      blockId,
      prescriptionId: Number(prescriptionResult.insertId),
    };
  }

  async function cleanup(setup: Setup): Promise<void> {
    await app.db
      .delete(schema.sessions)
      .where(eq(schema.sessions.id, setup.sessionId));
  }

  async function readPrescription(id: number) {
    const [row] = await app.db
      .select()
      .from(schema.sessionPrescriptions)
      .where(eq(schema.sessionPrescriptions.id, id));
    return row;
  }

  function patch(setup: Setup, payload: unknown, blockId = setup.blockId) {
    return app.inject({
      method: "PATCH",
      url: `/api/admin/sessions/${setup.sessionId}/blocks/${blockId}/exercises/${setup.prescriptionId}`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: payload as Record<string, unknown>,
    });
  }

  it("body vacío → 400 y la prescripción no cambia", async () => {
    const setup = await createPrescription();
    try {
      const res = await patch(setup, {});
      expect(res.statusCode).toBe(400);

      const row = await readPrescription(setup.prescriptionId);
      expect(row.reps).toBe(10);
      expect(row.notes).toBe("Codos pegados");
    } finally {
      await cleanup(setup);
    }
  });

  it("notes: null borra la nota y no toca el resto", async () => {
    const setup = await createPrescription();
    try {
      const res = await patch(setup, { notes: null });
      expect(res.statusCode).toBe(200);

      const row = await readPrescription(setup.prescriptionId);
      expect(row.notes).toBeNull();
      expect(row.reps).toBe(10);
      expect(row.rest).toBe(30);
    } finally {
      await cleanup(setup);
    }
  });

  it("notes con texto reemplaza la nota", async () => {
    const setup = await createPrescription();
    try {
      const res = await patch(setup, { notes: "Bajar lento" });
      expect(res.statusCode).toBe(200);

      const row = await readPrescription(setup.prescriptionId);
      expect(row.notes).toBe("Bajar lento");
    } finally {
      await cleanup(setup);
    }
  });

  it("reps y nota juntos se guardan en un solo PATCH", async () => {
    const setup = await createPrescription();
    try {
      const res = await patch(setup, { reps: 12, notes: null });
      expect(res.statusCode).toBe(200);

      const row = await readPrescription(setup.prescriptionId);
      expect(row.reps).toBe(12);
      expect(row.notes).toBeNull();
    } finally {
      await cleanup(setup);
    }
  });

  // Fastify (ajv removeAdditional) descarta `foo` DESPUÉS de chequear
  // minProperties: el body llega vacío al servicio, que debe dar 400 y no 500.
  it("solo un campo desconocido → 400, no 500", async () => {
    const setup = await createPrescription();
    try {
      const res = await patch(setup, { foo: 1 });
      expect(res.statusCode).toBe(400);

      const row = await readPrescription(setup.prescriptionId);
      expect(row.notes).toBe("Codos pegados");
    } finally {
      await cleanup(setup);
    }
  });

  it("bloque que no es de esa sesión → 404, no 500", async () => {
    const setup = await createPrescription();
    const other = await createPrescription();
    try {
      const res = await patch(setup, { notes: null }, other.blockId);
      expect(res.statusCode).toBe(404);

      const row = await readPrescription(setup.prescriptionId);
      expect(row.notes).toBe("Codos pegados");
    } finally {
      await cleanup(setup);
      await cleanup(other);
    }
  });
});
