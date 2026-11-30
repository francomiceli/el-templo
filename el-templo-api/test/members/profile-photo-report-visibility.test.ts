/**
 * Fase 219.1 Plan 05 (VIS-07, DP-21) — reportar la foto de alguien que no se
 * puede ver.
 *
 *   POST /api/members/profile-photos/:photoId/report
 *
 * Si la dueña está oculta (respondió "no acepto") o es de otro país, el reporte
 * da el MISMO 404 que una foto inexistente (para no revelar que la foto existe) y
 * no suma. La foto visible de alguien del mismo país sigue sumando 1, y la foto
 * propia sigue sin sumar (LO-04).
 *
 * Integración contra el MySQL de tests. Usuarios SIEMPRE con fábricas (ids nunca
 * fijos). La sede de España se crea acá y se borra en `afterAll`, DESPUÉS de la
 * limpieza (los tests de la fase 219.1 plan 04 usan el mismo patrón).
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import * as schema from "../../src/db/schema";
import { tenantValues } from "../../src/modules/shared/tenant";
import { cleanAllTestData, createTestApp, createTestMember } from "../helpers";
import {
  FOTO_CTX,
  photoRowById,
  seedMemberPhoto,
} from "./_profile-photo-helpers";

const BASE = "/api/members";
const SEDE_ES_CODE = "T2191-05-ES";

let app: FastifyInstance;
let branchAr: number;
let branchEs: number;

const auth = (token: string) => ({ authorization: `Bearer ${token}` });

function reportUrl(photoId: number): string {
  return `${BASE}/profile-photos/${photoId}/report`;
}

async function reportar(token: string, photoId: number) {
  return app.inject({
    method: "POST",
    url: reportUrl(photoId),
    headers: auth(token),
  });
}

/** Perfil de comunidad del alumno: acepta (todo prendido) o no acepta (general apagado). */
async function responder(
  userId: number,
  answer: "acepto" | "no_acepto",
): Promise<void> {
  const set =
    answer === "acepto"
      ? {
          communityConsent: "acepto" as const,
          communityGeneral: true,
          communityVisible: true,
          communityOlimpo: true,
        }
      : { communityConsent: "no_acepto" as const, communityGeneral: false };
  await app.db
    .insert(schema.memberProfiles)
    .values(tenantValues(FOTO_CTX, { userId, ...set }))
    .onDuplicateKeyUpdate({ set });
}

beforeAll(async () => {
  app = await createTestApp();
  // `branchId: 1` es la sede argentina de la siembra de los tests.
  branchAr = 1;
  const [{ id }] = await app.db
    .insert(schema.branches)
    .values({ name: "Sede ES 219.1-05", code: SEDE_ES_CODE, country: "ES" })
    .$returningId();
  branchEs = id;
});

afterAll(async () => {
  await cleanAllTestData(app);
  await app.db.delete(schema.branches).where(eq(schema.branches.id, branchEs));
  await app.close();
});

beforeEach(async () => {
  await cleanAllTestData(app);
});

describe("POST /profile-photos/:photoId/report con la regla de la comunidad (VIS-07, DP-21)", () => {
  it("(a) la foto de una alumna visible de la misma sede sigue sumando 1", async () => {
    const duena = await createTestMember(app, { branchId: branchAr });
    const quien = await createTestMember(app, { branchId: branchAr });
    await responder(duena.id, "acepto");
    const foto = await seedMemberPhoto(app, duena.id, { status: "aprobada" });

    const res = await reportar(quien.token, foto.id);

    expect(res.statusCode).toBe(204);
    const fila = await photoRowById(app, foto.id);
    expect(fila.reportCount).toBe(1);
    expect(fila.reporterIds).toEqual([quien.id]);
  });

  it("(b) la foto de una alumna que respondió 'no acepto' da el mismo 404 que una foto inexistente y no suma", async () => {
    const duena = await createTestMember(app, { branchId: branchAr });
    const quien = await createTestMember(app, { branchId: branchAr });
    await responder(duena.id, "no_acepto");
    const foto = await seedMemberPhoto(app, duena.id, { status: "aprobada" });

    const oculta = await reportar(quien.token, foto.id);
    // (d) Para comparar el cuerpo: un id que no existe.
    const inexistente = await reportar(quien.token, 2_000_000_000);

    expect(oculta.statusCode).toBe(404);
    expect(inexistente.statusCode).toBe(404);
    expect(oculta.json()).toEqual(inexistente.json());
    const fila = await photoRowById(app, foto.id);
    expect(fila.reportCount).toBe(0);
    expect(fila.reporterIds ?? []).toEqual([]);
    expect(fila.lastReportedAt).toBeNull();
  });

  it("(c) la foto de una alumna de una sede de España que aceptó, reportada desde Argentina: 404 y no suma", async () => {
    const duena = await createTestMember(app, { branchId: branchEs });
    const quien = await createTestMember(app, { branchId: branchAr });
    await responder(duena.id, "acepto");
    const foto = await seedMemberPhoto(app, duena.id, { status: "aprobada" });

    const res = await reportar(quien.token, foto.id);
    const inexistente = await reportar(quien.token, 2_000_000_000);

    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual(inexistente.json());
    expect((await photoRowById(app, foto.id)).reportCount).toBe(0);
  });

  it("(c2) entre dos alumnas de España que aceptaron el reporte suma (mismo país)", async () => {
    const duena = await createTestMember(app, { branchId: branchEs });
    const quien = await createTestMember(app, { branchId: branchEs });
    await responder(duena.id, "acepto");
    const foto = await seedMemberPhoto(app, duena.id, { status: "aprobada" });

    const res = await reportar(quien.token, foto.id);

    expect(res.statusCode).toBe(204);
    expect((await photoRowById(app, foto.id)).reportCount).toBe(1);
  });

  it("(e) la foto propia sigue devolviendo 204 sin sumar (LO-04), aunque esté oculta", async () => {
    const duena = await createTestMember(app, { branchId: branchAr });
    await responder(duena.id, "no_acepto");
    const foto = await seedMemberPhoto(app, duena.id, { status: "aprobada" });

    const res = await reportar(duena.token, foto.id);

    expect(res.statusCode).toBe(204);
    expect((await photoRowById(app, foto.id)).reportCount).toBe(0);
  });
});
