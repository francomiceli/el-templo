/**
 * Revisión de los ejercicios con cuerpo 3D (mig 0399).
 *
 *   - GET /api/admin/exercises-3d/reviews: las revisiones de todos los
 *     revisores del gimnasio.
 *   - PUT /api/admin/exercises-3d/reviews: guarda o actualiza la mía.
 *
 * Las dos las abre `canReviewExercises3d`: owner, admin y los profes
 * planificadores. Integración contra el MySQL de tests.
 *
 *   pnpm exec vitest run test/exercises-3d/reviews.test.ts
 */
import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
  beforeEach,
  afterEach,
} from "vitest";
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import {
  cleanAllTestData,
  createStaffUser,
  createTestApp,
  createTestMember,
  getAuthToken,
} from "../helpers";
import {
  limpiarSegundoGimnasio,
  seedSecondTenant,
  TENANT_DOS,
  TENANT_TEMPLO,
} from "../fixtures/second-tenant";
import { clearModuleFlags, setModuleFlag } from "../fixtures/module-flags";
import * as schema from "../../src/db/schema";
import { tenantWhere } from "../../src/modules/shared/tenant";
import {
  canReviewExercises3d,
  TRAINING_EXCLUSIVE_COACH_EMAIL,
} from "../../src/modules/shared/permissions";
import type { Review } from "../../src/modules/exercises-3d";

const URL = "/api/admin/exercises-3d/reviews";

interface ListPayload {
  reviews: Review[];
}

interface SavePayload {
  review: Review;
}

const BODY_VALIDO = {
  exerciseKey: "ROW INCLINED",
  revision: 1,
  verdict: "pass",
};

describe("canReviewExercises3d", () => {
  it("owner y admin revisan, sin importar el email", () => {
    expect(canReviewExercises3d({ role: "owner", email: null })).toBe(true);
    expect(canReviewExercises3d({ role: "admin", email: "x@test.com" })).toBe(
      true,
    );
  });

  it("un coach planificador revisa, con cualquier capitalización del email", () => {
    expect(
      canReviewExercises3d({
        role: "coach",
        email: TRAINING_EXCLUSIVE_COACH_EMAIL.toUpperCase(),
      }),
    ).toBe(true);
    expect(
      canReviewExercises3d({
        role: "coach",
        email: TRAINING_EXCLUSIVE_COACH_EMAIL.toLowerCase(),
      }),
    ).toBe(true);
  });

  it("un coach común, o sin email, no revisa", () => {
    expect(canReviewExercises3d({ role: "coach", email: "x@test.com" })).toBe(
      false,
    );
    expect(canReviewExercises3d({ role: "coach", email: null })).toBe(false);
  });
});

describe("Ejercicios 3D — revisiones", () => {
  let app: FastifyInstance;
  const timestamp = Date.now().toString(36);
  const password = "ex3d-pass-123";

  /** Crea un staff del rol dado y devuelve su id y su token. */
  async function crearStaff(
    role: string,
    opts: { email?: string; firstName?: string; lastName?: string } = {},
  ): Promise<{ id: number; token: string }> {
    const email = opts.email ?? `ex3d-${role}-${timestamp}@test.com`;
    const id = await createStaffUser(app, {
      email,
      password,
      firstName: opts.firstName ?? "Revisor",
      lastName: opts.lastName ?? role,
      role,
      branchId: 1,
    });
    return { id, token: await getAuthToken(app, email, password) };
  }

  function listar(token?: string) {
    return app.inject({
      method: "GET",
      url: URL,
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
  }

  function guardar(body: Record<string, unknown>, token?: string) {
    return app.inject({
      method: "PUT",
      url: URL,
      headers: token ? { authorization: `Bearer ${token}` } : {},
      payload: body,
    });
  }

  /** Filas del gimnasio, leídas directo de la base. */
  function filas(tenantId: number = TENANT_TEMPLO) {
    return app.db
      .select()
      .from(schema.exercise3dReviews)
      .where(tenantWhere(schema.exercise3dReviews, { tenantId }))
      .orderBy(schema.exercise3dReviews.id);
  }

  /** Fija `updated_at` de una fila (la columna tiene precisión de segundos). */
  async function fecharRevision(id: number, fecha: string): Promise<void> {
    await app.db
      .update(schema.exercise3dReviews)
      .set({ updatedAt: new Date(fecha) })
      .where(
        and(
          tenantWhere(schema.exercise3dReviews, { tenantId: TENANT_TEMPLO }),
          eq(schema.exercise3dReviews.id, id),
        ),
      );
  }

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await cleanAllTestData(app);
    await app.close();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
  });

  describe("acceso", () => {
    it("401 sin token en GET y en PUT", async () => {
      expect((await listar()).statusCode).toBe(401);
      expect((await guardar(BODY_VALIDO)).statusCode).toBe(401);
      expect(await filas()).toHaveLength(0);
    });

    it("403 a un alumno en GET y en PUT", async () => {
      const member = await createTestMember(app);
      expect((await listar(member.token)).statusCode).toBe(403);
      expect((await guardar(BODY_VALIDO, member.token)).statusCode).toBe(403);
      expect(await filas()).toHaveLength(0);
    });

    it.each(["coach", "coach_actividad", "gestion", "recepcion", "admin_sede"])(
      "403 a %s (no está en la lista de planificadores)",
      async (role) => {
        const staff = await crearStaff(role);
        const lectura = await listar(staff.token);
        expect(lectura.statusCode).toBe(403);
        expect(lectura.json()).toEqual({
          error: "Acceso denegado",
          message: "Acceso requerido",
        });
        expect((await guardar(BODY_VALIDO, staff.token)).statusCode).toBe(403);
        expect(await filas()).toHaveLength(0);
      },
    );

    it.each(["owner", "admin"])("200 a %s en GET y en PUT", async (role) => {
      const staff = await crearStaff(role);
      expect((await guardar(BODY_VALIDO, staff.token)).statusCode).toBe(200);
      expect((await listar(staff.token)).statusCode).toBe(200);
    });

    it("200 a un coach planificador", async () => {
      const coach = await crearStaff("coach", {
        email: TRAINING_EXCLUSIVE_COACH_EMAIL,
      });
      expect((await guardar(BODY_VALIDO, coach.token)).statusCode).toBe(200);
      expect((await listar(coach.token)).statusCode).toBe(200);
    });
  });

  describe("PUT — guardar mi revisión", () => {
    it("crea la revisión y la devuelve completa", async () => {
      const owner = await crearStaff("owner", {
        firstName: "Ana",
        lastName: "Prueba",
      });
      const res = await guardar(
        { ...BODY_VALIDO, verdict: "fail", comment: "La cadera se hunde" },
        owner.token,
      );
      expect(res.statusCode).toBe(200);
      const { review } = res.json<SavePayload>();
      expect(review).toEqual({
        id: expect.any(Number),
        exerciseKey: "ROW INCLINED",
        revision: 1,
        verdict: "fail",
        comment: "La cadera se hunde",
        reviewerUserId: owner.id,
        reviewerName: "Ana Prueba",
        updatedAt: expect.any(String),
      });
      const enBase = await filas();
      expect(enBase).toHaveLength(1);
      expect(enBase[0]).toMatchObject({
        id: review.id,
        tenantId: TENANT_TEMPLO,
        reviewerUserId: owner.id,
        verdict: "fail",
      });
    });

    it("repetir el PUT actualiza la misma fila, sin duplicar", async () => {
      const owner = await crearStaff("owner");
      const primera = (
        await guardar(
          { ...BODY_VALIDO, verdict: "fail", comment: "Mal el agarre" },
          owner.token,
        )
      ).json<SavePayload>().review;
      await fecharRevision(primera.id, "2026-01-01T12:00:00Z");

      const res = await guardar(
        { ...BODY_VALIDO, verdict: "pass", comment: "Corregido" },
        owner.token,
      );
      expect(res.statusCode).toBe(200);
      const { review } = res.json<SavePayload>();
      expect(review.id).toBe(primera.id);
      expect(review.verdict).toBe("pass");
      expect(review.comment).toBe("Corregido");
      expect(Date.parse(review.updatedAt)).toBeGreaterThan(
        Date.parse("2026-01-01T12:00:00Z"),
      );

      const enBase = await filas();
      expect(enBase).toHaveLength(1);
      expect(enBase[0]).toMatchObject({
        verdict: "pass",
        comment: "Corregido",
      });
    });

    it("re-marcar exactamente igual también mueve updatedAt", async () => {
      const owner = await crearStaff("owner");
      const primera = (
        await guardar(BODY_VALIDO, owner.token)
      ).json<SavePayload>().review;
      await fecharRevision(primera.id, "2026-01-01T12:00:00Z");

      const { review } = (
        await guardar(BODY_VALIDO, owner.token)
      ).json<SavePayload>();
      expect(Date.parse(review.updatedAt)).toBeGreaterThan(
        Date.parse("2026-01-01T12:00:00Z"),
      );
      expect(await filas()).toHaveLength(1);
    });

    it("otra revisión del mismo ejercicio es una fila nueva", async () => {
      const owner = await crearStaff("owner");
      await guardar({ ...BODY_VALIDO, verdict: "fail" }, owner.token);
      await guardar({ ...BODY_VALIDO, revision: 2 }, owner.token);

      const enBase = await filas();
      expect(enBase.map((f) => [f.revision, f.verdict])).toEqual([
        [1, "fail"],
        [2, "pass"],
      ]);
    });

    it("dos revisores sobre el mismo ejercicio tienen filas separadas", async () => {
      const owner = await crearStaff("owner");
      const admin = await crearStaff("admin");
      await guardar(BODY_VALIDO, owner.token);
      const res = await guardar(
        { ...BODY_VALIDO, verdict: "fail" },
        admin.token,
      );
      expect(res.json<SavePayload>().review.reviewerUserId).toBe(admin.id);

      const enBase = await filas();
      expect(enBase.map((f) => [f.reviewerUserId, f.verdict])).toEqual([
        [owner.id, "pass"],
        [admin.id, "fail"],
      ]);
    });

    it("la clave y el comentario se guardan con trim", async () => {
      const owner = await crearStaff("owner");
      const { review } = (
        await guardar(
          {
            ...BODY_VALIDO,
            exerciseKey: "  ROW INCLINED  ",
            comment: "  bajar más  \n",
          },
          owner.token,
        )
      ).json<SavePayload>();
      expect(review.exerciseKey).toBe("ROW INCLINED");
      expect(review.comment).toBe("bajar más");

      // La misma clave sin espacios cae en la misma fila.
      await guardar(BODY_VALIDO, owner.token);
      expect(await filas()).toHaveLength(1);
    });

    it.each([
      ["vacío", { comment: "" }],
      ["de puros espacios", { comment: "   " }],
      ["null", { comment: null }],
      ["ausente", {}],
    ])("un comentario %s queda null", async (_caso, extra) => {
      const owner = await crearStaff("owner");
      await guardar({ ...BODY_VALIDO, comment: "algo previo" }, owner.token);

      const res = await guardar({ ...BODY_VALIDO, ...extra }, owner.token);
      expect(res.statusCode).toBe(200);
      expect(res.json<SavePayload>().review.comment).toBeNull();
      expect((await filas())[0].comment).toBeNull();
    });

    it("acepta una clave de 191 caracteres y un comentario de 1000", async () => {
      const owner = await crearStaff("owner");
      const res = await guardar(
        {
          ...BODY_VALIDO,
          exerciseKey: "K".repeat(191),
          comment: "c".repeat(1000),
        },
        owner.token,
      );
      expect(res.statusCode).toBe(200);
      expect(res.json<SavePayload>().review.exerciseKey).toHaveLength(191);
      expect(res.json<SavePayload>().review.comment).toHaveLength(1000);
    });

    it.each([
      ["veredicto inválido", { ...BODY_VALIDO, verdict: "maybe" }],
      ["exerciseKey vacío", { ...BODY_VALIDO, exerciseKey: "" }],
      ["exerciseKey de puros espacios", { ...BODY_VALIDO, exerciseKey: "   " }],
      [
        "exerciseKey de más de 191",
        { ...BODY_VALIDO, exerciseKey: "K".repeat(192) },
      ],
      ["revision 0", { ...BODY_VALIDO, revision: 0 }],
      ["revision decimal", { ...BODY_VALIDO, revision: 1.5 }],
      ["revision fuera de INT", { ...BODY_VALIDO, revision: 2147483648 }],
      [
        "comentario de más de 1000",
        { ...BODY_VALIDO, comment: "c".repeat(1001) },
      ],
      ["propiedad extra", { ...BODY_VALIDO, reviewerUserId: 1 }],
      ["sin exerciseKey", { revision: 1, verdict: "pass" }],
      ["sin revision", { exerciseKey: "ROW INCLINED", verdict: "pass" }],
      ["sin verdict", { exerciseKey: "ROW INCLINED", revision: 1 }],
    ])("400 por %s", async (_caso, body) => {
      const owner = await crearStaff("owner");
      const res = await guardar(body, owner.token);
      expect(res.statusCode).toBe(400);
      expect(await filas()).toHaveLength(0);
    });
  });

  describe("GET — todas las revisiones", () => {
    it("sin revisiones devuelve la lista vacía", async () => {
      const owner = await crearStaff("owner");
      const res = await listar(owner.token);
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ reviews: [] });
    });

    it("devuelve las de todos los revisores, con nombre, de la más reciente a la más vieja", async () => {
      const owner = await crearStaff("owner", {
        firstName: "Ana",
        lastName: "Dueña",
      });
      const coach = await crearStaff("coach", {
        email: TRAINING_EXCLUSIVE_COACH_EMAIL,
        firstName: "Beto",
        lastName: "Profe",
      });
      const guardada = async (
        body: Record<string, unknown>,
        token: string,
      ): Promise<Review> =>
        (await guardar(body, token)).json<SavePayload>().review;

      const vieja = await guardada(BODY_VALIDO, owner.token);
      const media = await guardada(
        { ...BODY_VALIDO, verdict: "fail" },
        coach.token,
      );
      const nueva = await guardada(
        { ...BODY_VALIDO, exerciseKey: "DEADLIFT" },
        owner.token,
      );
      // Fechas al revés del orden de alta, para que no alcance con el id.
      await fecharRevision(vieja.id, "2026-03-01T10:00:00Z");
      await fecharRevision(media.id, "2026-02-01T10:00:00Z");
      await fecharRevision(nueva.id, "2026-01-01T10:00:00Z");

      const res = await listar(coach.token);
      expect(res.statusCode).toBe(200);
      const { reviews } = res.json<ListPayload>();
      expect(reviews.map((r) => r.id)).toEqual([vieja.id, media.id, nueva.id]);
      expect(reviews.map((r) => r.reviewerName)).toEqual([
        "Ana Dueña",
        "Beto Profe",
        "Ana Dueña",
      ]);
      expect(reviews[1]).toEqual({
        id: media.id,
        exerciseKey: "ROW INCLINED",
        revision: 1,
        verdict: "fail",
        comment: null,
        reviewerUserId: coach.id,
        reviewerName: "Beto Profe",
        updatedAt: "2026-02-01T10:00:00.000Z",
      });
    });
  });

  describe("aislamiento entre gimnasios", () => {
    afterEach(async () => {
      await clearModuleFlags(app, TENANT_DOS);
      await limpiarSegundoGimnasio(app);
    });

    it("404 en un gimnasio sin el módulo templo-training", async () => {
      const gym2 = await seedSecondTenant(app);
      expect((await listar(gym2.adminToken)).statusCode).toBe(404);
      expect((await guardar(BODY_VALIDO, gym2.adminToken)).statusCode).toBe(
        404,
      );
      expect(await filas(TENANT_DOS)).toHaveLength(0);
    });

    it("cada gimnasio ve y pisa solo sus revisiones", async () => {
      const gym2 = await seedSecondTenant(app);
      await setModuleFlag(app, TENANT_DOS, "templo-training", true);
      const owner = await crearStaff("owner");
      await guardar({ ...BODY_VALIDO, comment: "del Templo" }, owner.token);

      const antes = await listar(gym2.adminToken);
      expect(antes.statusCode).toBe(200);
      expect(antes.json<ListPayload>().reviews).toEqual([]);

      const res = await guardar(
        { ...BODY_VALIDO, verdict: "fail", comment: "del dos" },
        gym2.adminToken,
      );
      expect(res.statusCode).toBe(200);

      const delDos = (await listar(gym2.adminToken)).json<ListPayload>();
      expect(delDos.reviews.map((r) => r.comment)).toEqual(["del dos"]);
      const delTemplo = (await listar(owner.token)).json<ListPayload>();
      expect(delTemplo.reviews.map((r) => r.comment)).toEqual(["del Templo"]);

      expect((await filas(TENANT_DOS)).map((f) => f.reviewerUserId)).toEqual([
        gym2.adminId,
      ]);
      expect((await filas()).map((f) => f.reviewerUserId)).toEqual([owner.id]);
    });
  });
});
