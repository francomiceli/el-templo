/**
 * Encuentros (hotfix de avisos, migración 0374) — borradores del asistente de
 * alta contra MySQL real.
 *
 * Cobertura:
 *   (a) CRUD completo: crear, leer, listar, reemplazar y borrar.
 *   (b) `title` se deriva de `form.title` (recortado a 80, NULL si no hay).
 *   (c) El listado va del más recién guardado al más viejo y trae quién lo tocó.
 *   (d) Id inexistente o de otro gimnasio: 404 (nunca 403) y el ajeno no se toca.
 *   (e) Tope de tamaño del form (20000 letras de JSON) y forma del cuerpo: 400.
 *   (f) `GET /borradores` no cae en `GET /:id` y `/borradores/:id` no es `/:id`.
 *   (g) Roles: solo owner y admin; sin token, 401.
 *   (h) El form es opaco: objetos y listas anidadas vuelven iguales.
 *
 * COMO CORRERLO
 * -------------
 *   pnpm exec vitest run --no-file-parallelism test/encuentros/drafts.test.ts
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import {
  cleanAllTestData,
  createStaffUser,
  createTestApp,
  getAuthToken,
  registerUser,
} from "../helpers";
import * as schema from "../../src/db/schema";
import { tenantValues, tenantWhere } from "../../src/modules/shared/tenant";
import {
  TENANT_DOS,
  limpiarSegundoGimnasio,
  seedSecondTenant,
  type SegundoGimnasio,
} from "../fixtures/second-tenant";
import { ENC_CTX, firstBranch, ownerToken } from "./_fixtures";

const BASE = "/api/admin/encuentros/borradores";
const CTX_DOS = { tenantId: TENANT_DOS };

let app: FastifyInstance;
let branchA: number;
let owner: string;
let gym2: SegundoGimnasio;
let seq = 0;

function authed(token: string) {
  return { authorization: `Bearer ${token}` };
}

function uniqueEmail(prefix: string): string {
  seq += 1;
  return `${prefix}-${seq}-${Date.now().toString(36)}@test.com`;
}

async function staffToken(
  role: "admin" | "admin_sede" | "coach",
  names: { firstName: string; lastName: string } = {
    firstName: "Enc",
    lastName: role,
  },
): Promise<string> {
  const email = uniqueEmail(`draft-${role}`);
  await createStaffUser(app, {
    email,
    password: "pass123456",
    ...names,
    role,
    branchId: branchA,
  });
  return getAuthToken(app, email, "pass123456");
}

function create(token: string, payload: object) {
  return app.inject({
    method: "POST",
    url: BASE,
    headers: authed(token),
    payload,
  });
}

function replace(token: string, id: number, payload: object) {
  return app.inject({
    method: "PUT",
    url: `${BASE}/${id}`,
    headers: authed(token),
    payload,
  });
}

function read(token: string, id: number) {
  return app.inject({
    method: "GET",
    url: `${BASE}/${id}`,
    headers: authed(token),
  });
}

function list(token: string) {
  return app.inject({ method: "GET", url: BASE, headers: authed(token) });
}

function remove(token: string, id: number) {
  return app.inject({
    method: "DELETE",
    url: `${BASE}/${id}`,
    headers: authed(token),
  });
}

async function createdId(token: string, form: object): Promise<number> {
  const res = await create(token, { form });
  expect(res.statusCode).toBe(201);
  return (res.json() as { id: number }).id;
}

async function draftRow(id: number, ctx = ENC_CTX) {
  const [row] = await app.db
    .select()
    .from(schema.encuentroBorradores)
    .where(
      and(
        tenantWhere(schema.encuentroBorradores, ctx),
        eq(schema.encuentroBorradores.id, id),
      ),
    );
  return row;
}

async function setUpdatedAt(id: number, at: Date) {
  await app.db
    .update(schema.encuentroBorradores)
    .set({ updatedAt: at })
    .where(
      and(
        tenantWhere(schema.encuentroBorradores, ENC_CTX),
        eq(schema.encuentroBorradores.id, id),
      ),
    );
}

/** Form de `n` letras de JSON exactas: `{"x":"aaa..."}` pesa n + 8. */
function formOfJsonLength(total: number): { x: string } {
  return { x: "a".repeat(total - 8) };
}

beforeAll(async () => {
  app = await createTestApp();
  branchA = (await firstBranch(app)).id;
});

afterAll(async () => {
  await cleanAllTestData(app);
  await limpiarSegundoGimnasio(app);
  await app.close();
});

beforeEach(async () => {
  // PRIMERO limpiar, DESPUÉS sembrar el gimnasio 2 (ver second-tenant.ts).
  await cleanAllTestData(app);
  gym2 = await seedSecondTenant(app);
  owner = await ownerToken(app);
});

describe("borradores de encuentros — CRUD", () => {
  it("(a1) crea, lee, reemplaza y borra un borrador", async () => {
    const created = await create(owner, {
      form: { title: "Asado", step: 3, formVersion: 1 },
    });
    expect(created.statusCode).toBe(201);
    const { id } = created.json() as { id: number };
    expect(typeof id).toBe("number");

    const got = await read(owner, id);
    expect(got.statusCode).toBe(200);
    expect(got.json()).toMatchObject({
      id,
      title: "Asado",
      form: { title: "Asado", step: 3, formVersion: 1 },
    });
    expect(typeof got.json().updatedAt).toBe("string");

    const replaced = await replace(owner, id, {
      form: { title: "Asado con música", step: 5 },
    });
    expect(replaced.statusCode).toBe(200);
    expect(replaced.json()).toEqual({ id });
    const again = await read(owner, id);
    expect(again.json()).toMatchObject({
      title: "Asado con música",
      form: { title: "Asado con música", step: 5 },
    });
    // El form se reemplaza entero: lo que no viene se va.
    expect(again.json().form).not.toHaveProperty("formVersion");

    const deleted = await remove(owner, id);
    expect(deleted.statusCode).toBe(204);
    expect(deleted.body).toBe("");
    expect((await read(owner, id)).statusCode).toBe(404);
    expect(await draftRow(id)).toBeUndefined();
  });

  it("(a2) guarda quién lo creó y quién lo tocó por última vez", async () => {
    const admin = await staffToken("admin");
    const id = await createdId(owner, { title: "Uno" });

    await replace(admin, id, { form: { title: "Uno" } });

    const row = await draftRow(id);
    expect(row.createdBy).not.toBeNull();
    expect(row.updatedBy).not.toBeNull();
    expect(row.updatedBy).not.toBe(row.createdBy);
    expect(row.tenantId).toBe(ENC_CTX.tenantId);
  });

  it("(a3) un form vacío se acepta (se guarda en cualquier paso, sin validar)", async () => {
    const id = await createdId(owner, {});

    const got = await read(owner, id);
    expect(got.statusCode).toBe(200);
    expect(got.json()).toMatchObject({ title: null, form: {} });
  });

  it("(h1) el form es opaco: objetos y listas anidadas vuelven iguales", async () => {
    const form = {
      title: "Anidado",
      dates: ["2027-01-10", "2027-01-17"],
      place: { branchId: 3, name: null, extra: { deep: [1, 2, { a: true }] } },
      publishPushTitle: null,
      changePushTitle: "Cambio propio",
      cancelPushBody: null,
      promotedPushTitle: "¡Entraste!",
      formVersion: 1,
      claveDesconocida: "se conserva",
    };
    const id = await createdId(owner, form);

    const got = await read(owner, id);

    expect(got.json().form).toEqual(form);
  });
});

describe("borradores de encuentros — nombre para listar", () => {
  it("(b1) title sale de form.title, recortado y cortado a 80", async () => {
    const trimmed = await createdId(owner, { title: "  Con espacios  " });
    const long = await createdId(owner, { title: "x".repeat(120) });

    expect((await read(owner, trimmed)).json().title).toBe("Con espacios");
    expect((await read(owner, long)).json().title).toBe("x".repeat(80));
    // El form guardado no se toca: solo el nombre se deriva.
    expect((await read(owner, long)).json().form.title).toBe("x".repeat(120));
  });

  it("(b2) sin título, con título vacío o que no es texto: NULL", async () => {
    const noTitle = await createdId(owner, { step: 1 });
    const blank = await createdId(owner, { title: "   " });
    const notString = await createdId(owner, { title: 42 });

    for (const id of [noTitle, blank, notString]) {
      expect((await read(owner, id)).json().title).toBeNull();
    }
  });

  it("(b3) reemplazar recalcula el nombre (y puede volver a NULL)", async () => {
    const id = await createdId(owner, { title: "Primero" });

    await replace(owner, id, { form: { title: "Segundo" } });
    expect((await read(owner, id)).json().title).toBe("Segundo");

    await replace(owner, id, { form: { step: 2 } });
    expect((await read(owner, id)).json().title).toBeNull();
  });
});

describe("borradores de encuentros — listado", () => {
  it("(c1) va del más recién guardado al más viejo y reemplazar lo sube al principio", async () => {
    const a = await createdId(owner, { title: "A" });
    const b = await createdId(owner, { title: "B" });
    const c = await createdId(owner, { title: "C" });
    const now = Date.now();
    await setUpdatedAt(a, new Date(now - 3 * 3600_000));
    await setUpdatedAt(b, new Date(now - 1 * 3600_000));
    await setUpdatedAt(c, new Date(now - 2 * 3600_000));

    const first = await list(owner);
    expect(first.statusCode).toBe(200);
    expect((first.json() as Array<{ id: number }>).map((r) => r.id)).toEqual([
      b,
      c,
      a,
    ]);

    await replace(owner, a, { form: { title: "A" } });

    const second = await list(owner);
    expect((second.json() as Array<{ id: number }>).map((r) => r.id)).toEqual([
      a,
      b,
      c,
    ]);
  });

  it("(c2) cada fila trae id, título, fecha y el nombre de quien lo tocó", async () => {
    const admin = await staffToken("admin", {
      firstName: "Valeria",
      lastName: "Borrador",
    });
    const id = await createdId(admin, { title: "De Valeria" });

    const res = await list(owner);

    const rows = res.json() as Array<Record<string, unknown>>;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toEqual({
      id,
      title: "De Valeria",
      updatedAt: expect.any(String),
      updatedByName: "Valeria Borrador",
    });
    expect(Number.isNaN(Date.parse(rows[0].updatedAt as string))).toBe(false);
  });

  it("(c3) lo ve cualquier admin del gimnasio, y el nombre es el de quien guardó último", async () => {
    const valeria = await staffToken("admin", {
      firstName: "Valeria",
      lastName: "Borrador",
    });
    const id = await createdId(valeria, { title: "Compartido" });

    // El owner lo abre y lo guarda: pasa a ser el último que lo tocó.
    await replace(owner, id, { form: { title: "Compartido" } });

    const asValeria = await list(valeria);
    const rows = asValeria.json() as Array<{
      id: number;
      updatedByName: string | null;
    }>;
    expect(rows.map((r) => r.id)).toEqual([id]);
    expect(rows[0].updatedByName).not.toBe("Valeria Borrador");
  });

  it("(c4) sin borradores devuelve una lista vacía", async () => {
    const res = await list(owner);

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual([]);
  });

  it("(c5) si el usuario que lo guardó se borra, el borrador queda con nombre null", async () => {
    const admin = await staffToken("admin", {
      firstName: "Temporal",
      lastName: "Admin",
    });
    const id = await createdId(admin, { title: "Huérfano" });
    const row = await draftRow(id);
    await app.db
      .delete(schema.users)
      .where(
        and(
          tenantWhere(schema.users, ENC_CTX),
          eq(schema.users.id, row.createdBy as number),
        ),
      );

    const res = await list(owner);

    expect(res.statusCode).toBe(200);
    const rows = res.json() as Array<{ id: number; updatedByName: unknown }>;
    expect(rows.find((r) => r.id === id)?.updatedByName).toBeNull();
    expect((await draftRow(id)).createdBy).toBeNull();
  });
});

describe("borradores de encuentros — inexistente y otro gimnasio", () => {
  async function foreignDraft(): Promise<number> {
    const [row] = await app.db
      .insert(schema.encuentroBorradores)
      .values(
        tenantValues(CTX_DOS, {
          title: "Del otro gimnasio",
          form: { title: "Del otro gimnasio" },
        }),
      )
      .$returningId();
    return row.id;
  }

  it("(d1) un id inexistente da 404 en leer, reemplazar y borrar", async () => {
    const missing = 987654321;

    expect((await read(owner, missing)).statusCode).toBe(404);
    expect((await replace(owner, missing, { form: {} })).statusCode).toBe(404);
    expect((await remove(owner, missing)).statusCode).toBe(404);
  });

  it("(d2) un borrador del otro gimnasio da 404 (no 403) y no se toca", async () => {
    const id = await foreignDraft();

    expect((await read(owner, id)).statusCode).toBe(404);
    const put = await replace(owner, id, { form: { title: "Pisado" } });
    expect(put.statusCode).toBe(404);
    expect((await remove(owner, id)).statusCode).toBe(404);

    const row = await draftRow(id, CTX_DOS);
    expect(row).toBeDefined();
    expect(row.title).toBe("Del otro gimnasio");
  });

  it("(d3) el listado de un gimnasio no trae los borradores del otro", async () => {
    const own = await createdId(owner, { title: "Propio" });
    const foreign = await foreignDraft();

    const mine = (await list(owner)).json() as Array<{ id: number }>;
    expect(mine.map((r) => r.id)).toEqual([own]);

    const theirs = (await list(gym2.adminToken)).json() as Array<{
      id: number;
    }>;
    expect(theirs.map((r) => r.id)).toEqual([foreign]);
  });

  it("(d4) el otro gimnasio tampoco puede leer, pisar ni borrar uno nuestro", async () => {
    const id = await createdId(owner, { title: "Nuestro" });

    expect((await read(gym2.adminToken, id)).statusCode).toBe(404);
    expect(
      (await replace(gym2.adminToken, id, { form: { title: "Pisado" } }))
        .statusCode,
    ).toBe(404);
    expect((await remove(gym2.adminToken, id)).statusCode).toBe(404);
    expect((await draftRow(id)).title).toBe("Nuestro");
  });
});

describe("borradores de encuentros — tamaño y forma del cuerpo", () => {
  it("(e1) 20000 letras de JSON se aceptan y 20001 dan 400", async () => {
    const ok = await create(owner, { form: formOfJsonLength(20000) });
    expect(ok.statusCode).toBe(201);

    const tooBig = await create(owner, { form: formOfJsonLength(20001) });
    expect(tooBig.statusCode).toBe(400);
  });

  it("(e2) reemplazar con un form demasiado grande da 400 y deja el anterior", async () => {
    const id = await createdId(owner, { title: "Chico" });

    const res = await replace(owner, id, { form: formOfJsonLength(20001) });

    expect(res.statusCode).toBe(400);
    expect((await read(owner, id)).json().form).toEqual({ title: "Chico" });
  });

  it("(e3) sin form o con un form que no es un objeto: 400", async () => {
    for (const payload of [
      {},
      { form: null },
      { form: "texto" },
      { form: [1, 2] },
      { form: 5 },
    ]) {
      const res = await create(owner, payload);
      expect(res.statusCode, JSON.stringify(payload)).toBe(400);
    }
    expect((await list(owner)).json()).toEqual([]);
  });

  it("(e4) un id que no es un entero positivo da 400", async () => {
    for (const id of ["abc", "0", "-1", "1.5"]) {
      const res = await app.inject({
        method: "GET",
        url: `${BASE}/${id}`,
        headers: authed(owner),
      });
      expect(res.statusCode, id).toBe(400);
    }
  });
});

describe("borradores de encuentros — rutas", () => {
  it("(f1) GET /borradores es la lista, no el detalle de un encuentro con id 'borradores'", async () => {
    await createdId(owner, { title: "Uno" });

    const res = await list(owner);

    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.json())).toBe(true);
    expect(res.json()).toHaveLength(1);
  });

  it("(f2) GET /borradores/:id lee un borrador y nunca un encuentro con ese id", async () => {
    const id = await createdId(owner, { title: "Borrador" });

    const res = await read(owner, id);

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ id, form: { title: "Borrador" } });
    // El detalle de un encuentro usa otra forma: acá no hay `groupId`.
    expect(res.json()).not.toHaveProperty("groupId");
  });

  it("(f3) las rutas de encuentros de siempre siguen andando al lado de las de borradores", async () => {
    const cal = await app.inject({
      method: "GET",
      url: "/api/admin/encuentros/schedules",
      headers: authed(owner),
    });
    expect(cal.statusCode).toBe(200);

    const detail = await app.inject({
      method: "GET",
      url: "/api/admin/encuentros/987654321",
      headers: authed(owner),
    });
    expect(detail.statusCode).toBe(404);
  });
});

describe("borradores de encuentros — roles", () => {
  it("(g1) coach, admin_sede y alumno reciben 403 en las cinco rutas", async () => {
    const id = await createdId(owner, { title: "Solo gerencia" });
    const coach = await staffToken("coach");
    const adminSede = await staffToken("admin_sede");
    const member = (
      await registerUser(app, {
        email: uniqueEmail("draft-member"),
        password: "pass123456",
        branchId: branchA,
      })
    ).token;

    for (const token of [coach, adminSede, member]) {
      expect((await list(token)).statusCode).toBe(403);
      expect((await read(token, id)).statusCode).toBe(403);
      expect((await create(token, { form: {} })).statusCode).toBe(403);
      expect((await replace(token, id, { form: {} })).statusCode).toBe(403);
      expect((await remove(token, id)).statusCode).toBe(403);
    }
    expect((await draftRow(id)).title).toBe("Solo gerencia");
  });

  it("(g2) un admin (no dueño) puede todo", async () => {
    const admin = await staffToken("admin");

    const id = await createdId(admin, { title: "Del admin" });
    expect((await read(admin, id)).statusCode).toBe(200);
    expect((await replace(admin, id, { form: {} })).statusCode).toBe(200);
    expect((await list(admin)).statusCode).toBe(200);
    expect((await remove(admin, id)).statusCode).toBe(204);
  });

  it("(g3) sin token da 401", async () => {
    const res = await app.inject({ method: "GET", url: BASE });

    expect(res.statusCode).toBe(401);
  });
});
