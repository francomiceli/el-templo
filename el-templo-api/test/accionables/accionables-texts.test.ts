// Fase 222, plan 02 (D-13, DP-9, DP-10) — textos de los accionables del profe por
// gimnasio, contra MySQL real. Casos:
//   (a) GET: owner y admin ven los 5 grupos en el orden de D-02, sin editar, con el
//       nombre del gimnasio puesto en los originales
//   (b) roles: coach, gestion, recepcion y admin_sede reciben 403 en GET, PUT y DELETE
//   (c) PUT: guarda, recorta, un GET posterior lo devuelve y la segunda escritura no
//       duplica la fila
//   (d) PUT inválido (2 viñetas, vacío, solo espacios, demasiado largo, campo extra) da
//       400 y lo guardado antes sigue igual; grupo fuera de las 5 claves da 400
//   (e) DELETE: vuelve al original y borra la fila
//   (f) fila con JSON roto o inválido: el GET responde el original con `isCustom: false`
//   (g) aislamiento: el segundo gimnasio ve su propio nombre y un PUT en uno no cambia el otro
//   (h) título del bloque sin grupo (2026-12-07, "El resto" → "Sin novedades"): GET con el
//       original, PUT recorta y guarda una fila, inválido da 400, DELETE vuelve, roles 403
//       y aislamiento entre gimnasios
import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import type { FastifyInstance } from "fastify";
import { and, eq, like, or } from "drizzle-orm";
import {
  cleanAllTestData,
  createStaffUser,
  createTestApp,
  getAuthToken,
} from "../helpers";
import * as schema from "../../src/db/schema";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../../src/modules/shared/tenant";
import {
  TENANT_DOS,
  TENANT_TEMPLO,
  limpiarSegundoGimnasio,
  seedSecondTenant,
  type SegundoGimnasio,
} from "../fixtures/second-tenant";
import {
  ACCIONABLE_GROUP_KEYS,
  type AccionableGroupKey,
  type AccionableRestTitleItem,
  type AccionableText,
  type AccionableTextItem,
} from "../../src/modules/accionables/types";
import {
  ACCIONABLE_GROUP_TITLES,
  DEFAULT_ACCIONABLE_TEXTS,
  resolveGymName,
} from "../../src/modules/accionables/texts";

const URL_BASE = "/api/admin/attendance/accionables/texts";
const REST_TITLE_URL = "/api/admin/attendance/accionables/rest-title";
const REST_TITLE_KEY = "accionables.rest_title";
const CTX_TEMPLO: TenantContext = { tenantId: TENANT_TEMPLO };
const CTX_DOS: TenantContext = { tenantId: TENANT_DOS };
const STAFF_PASSWORD = "staffpass222";

const VALID_TEXT: AccionableText = {
  context: "Volvió después de un tiempo.",
  bullets: [
    { lead: "Al llegar", body: "dale la bienvenida." },
    { lead: "Durante la clase", body: "que arranque suave." },
    { lead: "Al terminar", body: "preguntale cómo se sintió." },
  ],
};

describe("accionables: textos por gimnasio (D-13)", () => {
  let app: FastifyInstance;
  let segundo: SegundoGimnasio;
  let nombreGimnasio1: string;
  let nombreGimnasio2: string;
  let adminToken: string;
  let ownerToken: string;
  const tokensPorRol: Record<string, string> = {};
  let seq = 0;

  async function clearOwnKeys(): Promise<void> {
    // `tenant_settings` no se limpia con `cleanAllTestData`: se borra la propia clave.
    await app.db
      .delete(schema.tenantSettings)
      .where(
        or(
          like(schema.tenantSettings.settingKey, "accionables.text.%"),
          eq(schema.tenantSettings.settingKey, REST_TITLE_KEY),
        ),
      );
  }

  async function filasDelTitulo(
    ctx: TenantContext,
  ): Promise<{ settingValue: string }[]> {
    return app.db
      .select({ settingValue: schema.tenantSettings.settingValue })
      .from(schema.tenantSettings)
      .where(
        and(
          tenantWhere(schema.tenantSettings, ctx),
          eq(schema.tenantSettings.settingKey, REST_TITLE_KEY),
        ),
      );
  }

  function pedirTitulo(
    method: "GET" | "PUT" | "DELETE",
    token: string,
    payload?: unknown,
  ) {
    return app.inject({
      method,
      url: method === "GET" ? URL_BASE : REST_TITLE_URL,
      headers: { authorization: `Bearer ${token}` },
      ...(payload === undefined
        ? {}
        : { payload: payload as Record<string, unknown> }),
    });
  }

  async function leerTitulo(token: string): Promise<AccionableRestTitleItem> {
    const res = await pedirTitulo("GET", token);
    expect(res.statusCode).toBe(200);
    return (JSON.parse(res.body) as { restTitle: AccionableRestTitleItem })
      .restTitle;
  }

  async function filasDelGrupo(
    ctx: TenantContext,
    key: string,
  ): Promise<{ settingValue: string }[]> {
    return app.db
      .select({ settingValue: schema.tenantSettings.settingValue })
      .from(schema.tenantSettings)
      .where(
        and(
          tenantWhere(schema.tenantSettings, ctx),
          eq(schema.tenantSettings.settingKey, `accionables.text.${key}`),
        ),
      );
  }

  async function crearStaff(role: string, branchId: number): Promise<string> {
    seq += 1;
    const email = `staff-222-${role}-${seq}-${Date.now().toString(36)}@test.com`;
    await createStaffUser(app, {
      email,
      password: STAFF_PASSWORD,
      firstName: "Staff",
      lastName: `Accionables${seq}`,
      role,
      branchId,
    });
    return getAuthToken(app, email, STAFF_PASSWORD);
  }

  function pedir(
    method: "GET" | "PUT" | "DELETE",
    token: string,
    path: string,
    payload?: unknown,
  ) {
    return app.inject({
      method,
      url: `${URL_BASE}${path}`,
      headers: { authorization: `Bearer ${token}` },
      ...(payload === undefined
        ? {}
        : { payload: payload as Record<string, unknown> }),
    });
  }

  async function leerItems(token: string): Promise<AccionableTextItem[]> {
    const res = await pedir("GET", token, "");
    expect(res.statusCode).toBe(200);
    return (JSON.parse(res.body) as { groups: AccionableTextItem[] }).groups;
  }

  beforeAll(async () => {
    app = await createTestApp();
    await clearOwnKeys();
    await cleanAllTestData(app);
    segundo = await seedSecondTenant(app);

    const [branch] = await app.db
      .select({ id: schema.branches.id })
      .from(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, CTX_TEMPLO),
          eq(schema.branches.isVirtual, false),
        ),
      )
      .limit(1);
    const branchId = branch.id;

    adminToken = await getAuthToken(app, "admin@test.com", "adminpass123");
    ownerToken = await crearStaff("owner", branchId);
    for (const role of ["coach", "gestion", "recepcion", "admin_sede"]) {
      tokensPorRol[role] = await crearStaff(role, branchId);
    }

    const [g1] = await app.db
      .select({ name: schema.tenants.name })
      .from(schema.tenants)
      .where(eq(schema.tenants.id, TENANT_TEMPLO));
    const [g2] = await app.db
      .select({ name: schema.tenants.name })
      .from(schema.tenants)
      .where(eq(schema.tenants.id, TENANT_DOS));
    nombreGimnasio1 = g1.name;
    nombreGimnasio2 = g2.name;
  });

  afterEach(async () => {
    await clearOwnKeys();
  });

  afterAll(async () => {
    await clearOwnKeys();
    await cleanAllTestData(app);
    await limpiarSegundoGimnasio(app);
    await app.close();
  });

  it("(a) owner y admin leen los 5 grupos en el orden de D-02, sin editar y con el nombre del gimnasio", async () => {
    for (const token of [ownerToken, adminToken]) {
      const groups = await leerItems(token);
      expect(groups.map((g) => g.key)).toEqual([...ACCIONABLE_GROUP_KEYS]);
      expect(groups.map((g) => g.key)).toEqual([
        "prueba",
        "celebrar",
        "nuevo",
        "vuelve",
        "molestia",
      ]);
      for (const g of groups) {
        expect(g.isCustom).toBe(false);
        expect(g.title).toBe(ACCIONABLE_GROUP_TITLES[g.key]);
        expect(g.text).toEqual(g.defaultText);
        expect(g.text).toEqual(
          resolveGymName(DEFAULT_ACCIONABLE_TEXTS[g.key], nombreGimnasio1),
        );
      }
      const prueba = groups[0];
      expect(prueba.text.context).toBe(
        `Es su primera vez en ${nombreGimnasio1}.`,
      );
      expect(prueba.text.bullets).toHaveLength(3);
    }
    expect(nombreGimnasio1).toBe("El Templo");
  });

  it("(b) coach, gestion, recepcion y admin_sede reciben 403 en GET, PUT y DELETE y no escriben nada", async () => {
    for (const [role, token] of Object.entries(tokensPorRol)) {
      const get = await pedir("GET", token, "");
      expect(get.statusCode, `GET ${role}`).toBe(403);
      const put = await pedir("PUT", token, "/vuelve", VALID_TEXT);
      expect(put.statusCode, `PUT ${role}`).toBe(403);
      const del = await pedir("DELETE", token, "/vuelve");
      expect(del.statusCode, `DELETE ${role}`).toBe(403);
    }
    expect(await filasDelGrupo(CTX_TEMPLO, "vuelve")).toHaveLength(0);
  });

  it("(c) PUT guarda y recorta; un GET posterior lo devuelve; guardar dos veces deja UNA fila", async () => {
    const enviado: AccionableText = {
      context: "  Volvió después de un tiempo.  ",
      bullets: VALID_TEXT.bullets.map((b) => ({
        lead: ` ${b.lead} `,
        body: ` ${b.body} `,
      })),
    };
    const put = await pedir("PUT", ownerToken, "/vuelve", enviado);
    expect(put.statusCode).toBe(200);
    const item = JSON.parse(put.body) as AccionableTextItem;
    expect(item.key).toBe("vuelve");
    expect(item.isCustom).toBe(true);
    expect(item.text).toEqual(VALID_TEXT);
    expect(item.defaultText).toEqual(
      resolveGymName(DEFAULT_ACCIONABLE_TEXTS.vuelve, nombreGimnasio1),
    );

    const grupos = await leerItems(adminToken);
    const vuelve = grupos.find((g) => g.key === "vuelve");
    expect(vuelve?.isCustom).toBe(true);
    expect(vuelve?.text).toEqual(VALID_TEXT);
    // Los otros grupos no cambian.
    for (const g of grupos.filter((x) => x.key !== "vuelve")) {
      expect(g.isCustom).toBe(false);
    }

    const otro: AccionableText = { ...VALID_TEXT, context: "Otra línea." };
    const put2 = await pedir("PUT", adminToken, "/vuelve", otro);
    expect(put2.statusCode).toBe(200);
    expect((JSON.parse(put2.body) as AccionableTextItem).text.context).toBe(
      "Otra línea.",
    );
    const filas = await filasDelGrupo(CTX_TEMPLO, "vuelve");
    expect(filas).toHaveLength(1);
    expect(JSON.parse(filas[0].settingValue)).toEqual(otro);
  });

  it("(d) un texto inválido da 400 y lo guardado antes sigue igual", async () => {
    const ok = await pedir("PUT", ownerToken, "/vuelve", VALID_TEXT);
    expect(ok.statusCode).toBe(200);

    const casos: Record<string, unknown> = {
      "2 viñetas": { ...VALID_TEXT, bullets: VALID_TEXT.bullets.slice(0, 2) },
      "4 viñetas": {
        ...VALID_TEXT,
        bullets: [...VALID_TEXT.bullets, VALID_TEXT.bullets[0]],
      },
      "contexto vacío": { ...VALID_TEXT, context: "" },
      "contexto de solo espacios": { ...VALID_TEXT, context: "    " },
      "contexto de 161": { ...VALID_TEXT, context: "x".repeat(161) },
      "comienzo de 41": {
        ...VALID_TEXT,
        bullets: [
          { lead: "x".repeat(41), body: "ok" },
          VALID_TEXT.bullets[1],
          VALID_TEXT.bullets[2],
        ],
      },
      "resto de 281": {
        ...VALID_TEXT,
        bullets: [
          { lead: "Al llegar", body: "x".repeat(281) },
          VALID_TEXT.bullets[1],
          VALID_TEXT.bullets[2],
        ],
      },
      "viñeta de solo espacios": {
        ...VALID_TEXT,
        bullets: [
          { lead: "Al llegar", body: "   " },
          VALID_TEXT.bullets[1],
          VALID_TEXT.bullets[2],
        ],
      },
      "sin viñetas": { context: "Solo contexto" },
    };
    for (const [nombre, body] of Object.entries(casos)) {
      const res = await pedir("PUT", ownerToken, "/vuelve", body);
      expect(res.statusCode, nombre).toBe(400);
    }

    // Un campo de más no se rechaza (Fastify lo quita por `additionalProperties:
    // false`): lo que se guarda es solo el contrato.
    const conExtra = await pedir("PUT", ownerToken, "/vuelve", {
      ...VALID_TEXT,
      extra: "no se guarda",
    });
    expect(conExtra.statusCode).toBe(200);

    const filas = await filasDelGrupo(CTX_TEMPLO, "vuelve");
    expect(filas).toHaveLength(1);
    expect(JSON.parse(filas[0].settingValue)).toEqual(VALID_TEXT);
    const vuelve = (await leerItems(ownerToken)).find(
      (g) => g.key === "vuelve",
    );
    expect(vuelve?.text).toEqual(VALID_TEXT);
  });

  it("(d2) un grupo fuera de las 5 claves da 400 y no escribe nada", async () => {
    for (const grupo of ["resto", "foo"]) {
      const put = await pedir("PUT", ownerToken, `/${grupo}`, VALID_TEXT);
      expect(put.statusCode, `PUT ${grupo}`).toBe(400);
      const del = await pedir("DELETE", ownerToken, `/${grupo}`);
      expect(del.statusCode, `DELETE ${grupo}`).toBe(400);
      expect(await filasDelGrupo(CTX_TEMPLO, grupo)).toHaveLength(0);
    }
  });

  it("(e) DELETE vuelve al texto original y borra la fila", async () => {
    await pedir("PUT", ownerToken, "/vuelve", VALID_TEXT);
    expect(await filasDelGrupo(CTX_TEMPLO, "vuelve")).toHaveLength(1);

    const del = await pedir("DELETE", adminToken, "/vuelve");
    expect(del.statusCode).toBe(200);
    const item = JSON.parse(del.body) as AccionableTextItem;
    expect(item.isCustom).toBe(false);
    expect(item.text).toEqual(
      resolveGymName(DEFAULT_ACCIONABLE_TEXTS.vuelve, nombreGimnasio1),
    );
    expect(item.text).toEqual(item.defaultText);
    expect(await filasDelGrupo(CTX_TEMPLO, "vuelve")).toHaveLength(0);

    // Borrar algo que no está editado no falla.
    const otra = await pedir("DELETE", adminToken, "/vuelve");
    expect(otra.statusCode).toBe(200);
  });

  it("(f) una fila con JSON roto o inválido se ignora y el GET responde el original", async () => {
    const valores: Array<[AccionableGroupKey, string]> = [
      ["vuelve", "{esto no es json"],
      ["nuevo", JSON.stringify({ context: "solo contexto" })],
      [
        "celebrar",
        JSON.stringify({
          ...VALID_TEXT,
          bullets: VALID_TEXT.bullets.slice(0, 2),
        }),
      ],
    ];
    for (const [key, settingValue] of valores) {
      await app.db.insert(schema.tenantSettings).values(
        tenantValues(CTX_TEMPLO, {
          settingKey: `accionables.text.${key}`,
          settingValue,
        }),
      );
    }
    const grupos = await leerItems(ownerToken);
    for (const [key] of valores) {
      const g = grupos.find((x) => x.key === key);
      expect(g?.isCustom, key).toBe(false);
      expect(g?.text, key).toEqual(
        resolveGymName(DEFAULT_ACCIONABLE_TEXTS[key], nombreGimnasio1),
      );
    }
    // Guardar encima de una fila rota la pisa con un texto válido.
    const put = await pedir("PUT", ownerToken, "/vuelve", VALID_TEXT);
    expect(put.statusCode).toBe(200);
    expect((JSON.parse(put.body) as AccionableTextItem).isCustom).toBe(true);
  });

  it("(g) el segundo gimnasio ve su nombre y lo que edita uno no cambia al otro", async () => {
    const g2 = await leerItems(segundo.adminToken);
    expect(g2.map((g) => g.key)).toEqual([...ACCIONABLE_GROUP_KEYS]);
    expect(g2[0].text.context).toBe(`Es su primera vez en ${nombreGimnasio2}.`);
    expect(g2[0].defaultText.context).toBe(
      `Es su primera vez en ${nombreGimnasio2}.`,
    );
    expect(g2[0].text.context).not.toContain(nombreGimnasio1);
    const nuevo2 = g2.find((g) => g.key === "nuevo");
    expect(nuevo2?.text.context).toBe(
      `Está en su primer mes en ${nombreGimnasio2}.`,
    );
    const celebrar2 = g2.find((g) => g.key === "celebrar");
    expect(celebrar2?.text.bullets[0].body).toContain(nombreGimnasio2);

    // PUT en el gimnasio 1: el 2 no cambia.
    const put1 = await pedir("PUT", ownerToken, "/vuelve", VALID_TEXT);
    expect(put1.statusCode).toBe(200);
    const vuelve2 = (await leerItems(segundo.adminToken)).find(
      (g) => g.key === "vuelve",
    );
    expect(vuelve2?.isCustom).toBe(false);
    expect(await filasDelGrupo(CTX_DOS, "vuelve")).toHaveLength(0);

    // PUT en el gimnasio 2: el 1 no cambia y la fila queda en el gimnasio 2.
    const otro: AccionableText = { ...VALID_TEXT, context: "Texto del dos." };
    const put2 = await pedir("PUT", segundo.adminToken, "/vuelve", otro);
    expect(put2.statusCode).toBe(200);
    const vuelve1 = (await leerItems(ownerToken)).find(
      (g) => g.key === "vuelve",
    );
    expect(vuelve1?.text).toEqual(VALID_TEXT);
    expect(await filasDelGrupo(CTX_DOS, "vuelve")).toHaveLength(1);
    expect(await filasDelGrupo(CTX_TEMPLO, "vuelve")).toHaveLength(1);

    // DELETE en el gimnasio 2 no toca la fila del 1.
    const del2 = await pedir("DELETE", segundo.adminToken, "/vuelve");
    expect(del2.statusCode).toBe(200);
    expect(await filasDelGrupo(CTX_DOS, "vuelve")).toHaveLength(0);
    expect(await filasDelGrupo(CTX_TEMPLO, "vuelve")).toHaveLength(1);
  });

  describe("(h) título del bloque sin grupo", () => {
    it("GET trae el original sin editar", async () => {
      for (const token of [ownerToken, adminToken]) {
        expect(await leerTitulo(token)).toEqual({
          text: "Sin novedades",
          defaultText: "Sin novedades",
          isCustom: false,
        });
      }
    });

    it("PUT recorta y guarda; el GET lo devuelve; guardar dos veces deja UNA fila", async () => {
      const put = await pedirTitulo("PUT", ownerToken, {
        title: "  Como   siempre ",
      });
      expect(put.statusCode).toBe(200);
      expect(JSON.parse(put.body)).toEqual({
        text: "Como siempre",
        defaultText: "Sin novedades",
        isCustom: true,
      });
      expect((await leerTitulo(adminToken)).text).toBe("Como siempre");

      const put2 = await pedirTitulo("PUT", adminToken, {
        title: "En su ritmo",
      });
      expect(put2.statusCode).toBe(200);
      const filas = await filasDelTitulo(CTX_TEMPLO);
      expect(filas).toEqual([{ settingValue: "En su ritmo" }]);
    });

    it("un título inválido da 400 y lo guardado antes sigue igual", async () => {
      expect(
        (await pedirTitulo("PUT", ownerToken, { title: "Como siempre" }))
          .statusCode,
      ).toBe(200);
      const invalidos: unknown[] = [
        { title: "" },
        { title: "    " },
        { title: "x".repeat(41) },
        {},
      ];
      for (const body of invalidos) {
        const res = await pedirTitulo("PUT", ownerToken, body);
        expect(res.statusCode, JSON.stringify(body)).toBe(400);
      }
      expect(await filasDelTitulo(CTX_TEMPLO)).toEqual([
        { settingValue: "Como siempre" },
      ]);
      // 40 caracteres justos pasa.
      const justo = await pedirTitulo("PUT", ownerToken, {
        title: "x".repeat(40),
      });
      expect(justo.statusCode).toBe(200);
    });

    it("DELETE vuelve al original y borra la fila", async () => {
      await pedirTitulo("PUT", ownerToken, { title: "Como siempre" });
      const del = await pedirTitulo("DELETE", adminToken);
      expect(del.statusCode).toBe(200);
      expect(JSON.parse(del.body)).toEqual({
        text: "Sin novedades",
        defaultText: "Sin novedades",
        isCustom: false,
      });
      expect(await filasDelTitulo(CTX_TEMPLO)).toHaveLength(0);
    });

    it("coach, gestion, recepcion y admin_sede reciben 403 en PUT y DELETE y no escriben nada", async () => {
      await pedirTitulo("PUT", ownerToken, { title: "Como siempre" });
      for (const [role, token] of Object.entries(tokensPorRol)) {
        const put = await pedirTitulo("PUT", token, { title: "Otro" });
        expect(put.statusCode, `PUT ${role}`).toBe(403);
        const del = await pedirTitulo("DELETE", token);
        expect(del.statusCode, `DELETE ${role}`).toBe(403);
      }
      expect(await filasDelTitulo(CTX_TEMPLO)).toEqual([
        { settingValue: "Como siempre" },
      ]);
    });

    it("lo que guarda un gimnasio no cambia al otro", async () => {
      await pedirTitulo("PUT", ownerToken, { title: "Como siempre" });
      expect((await leerTitulo(segundo.adminToken)).isCustom).toBe(false);
      expect(await filasDelTitulo(CTX_DOS)).toHaveLength(0);

      await pedirTitulo("PUT", segundo.adminToken, { title: "Al día" });
      expect((await leerTitulo(ownerToken)).text).toBe("Como siempre");
      expect((await leerTitulo(segundo.adminToken)).text).toBe("Al día");

      await pedirTitulo("DELETE", segundo.adminToken);
      expect(await filasDelTitulo(CTX_DOS)).toHaveLength(0);
      expect(await filasDelTitulo(CTX_TEMPLO)).toHaveLength(1);
    });
  });
});
