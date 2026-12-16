// Fase 228, plan 26 (REQ-22; T-228-26-01 a 03) — GET /api/members/camino/catalog por HTTP contra
// MySQL real: las rutas y los formatos usados en clase del gimnasio del alumno, para las listas
// de El método. Solo lectura.
//
// Casos:
//   (a) sin token 401.
//   (b) rutas: las del gimnasio, también las sin nombre (displayName null) y las sin línea
//       (description null); primero las del árbol, después las de fuera del árbol, cada grupo por code.
//   (c) formatos: solo los usados en algún bloque del gimnasio, sin repetidos, por nombre.
//   (d) aislamiento: el gimnasio 2 no ve nada del 1 y el 1 no ve nada del 2.
//   (e) claves exactas de cada fila (nada de más: ni ids de alumnos ni conteos ni tenant).
//   (f) el encendido del primer mes no cambia la respuesta.
//   (g) solo lectura: no escribe ninguna fila en rutas, formatos ni bloques.
//
// COMO CORRERLO
// -------------
//   ./node_modules/.bin/vitest run test/camino/camino-catalog.test.ts --hookTimeout=480000

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import { eq, like } from "drizzle-orm";
import { cleanAllTestData, createTestApp, createTestMember } from "../helpers";
import * as schema from "../../src/db/schema";
import { tenantValues } from "../../src/modules/shared/tenant";
import {
  TENANT_DOS,
  TENANT_TEMPLO,
  limpiarSegundoGimnasio,
  seedSecondTenant,
  type SegundoGimnasio,
} from "../fixtures/second-tenant";
import {
  readPrimerMesConfig,
  setPrimerMesConfig,
  type PrimerMesRaw,
} from "../fixtures/primer-mes";

const URL_CATALOGO = "/api/members/camino/catalog";
const CTX_UNO = { tenantId: TENANT_TEMPLO };
const CTX_DOS = { tenantId: TENANT_DOS };

interface CatalogRoute {
  code: string;
  displayName: string | null;
  description: string | null;
}
interface CatalogFormat {
  id: number;
  name: string;
  description: string | null;
}
interface CatalogBody {
  routes: CatalogRoute[];
  formats: CatalogFormat[];
}

describe("Catálogo de El método (GET /api/members/camino/catalog)", () => {
  let app: FastifyInstance;
  let gym2: SegundoGimnasio;
  let originalConfig: PrimerMesRaw;
  let socio1: { id: number; token: string };
  let addrSeq = 0;
  // Prefijo único por corrida: `routes.code` es único en toda la base y el nombre de un formato
  // en el gimnasio. La longitud del código es 20.
  const suf =
    `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 4)}`.toUpperCase();
  const px = (s: string) => `Z${suf}${s}`;
  const pxName = (s: string) => `zz-cat-${suf}-${s}`;

  let formatUsado3: number;
  let formatUsado1: number;
  let formatSinBloques: number;
  let formatGym2: number;

  async function call(token: string | null) {
    addrSeq += 1;
    return app.inject({
      method: "GET",
      url: URL_CATALOGO,
      remoteAddress: `10.226.${Math.floor(addrSeq / 250)}.${(addrSeq % 250) + 1}`,
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
  }

  async function catalogo(token: string): Promise<CatalogBody> {
    const res = await call(token);
    expect(res.statusCode).toBe(200);
    return JSON.parse(res.body) as CatalogBody;
  }

  async function seedSesionConBloques(
    ctx: { tenantId: number },
    dayId: string,
    formatos: { id: number; name: string }[],
  ): Promise<void> {
    const [session] = await app.db
      .insert(schema.sessions)
      .values(
        tenantValues(ctx, {
          dayId,
          week: 1,
          day: "lunes",
          levelGroup: "sigma",
          blockCount: formatos.length,
        }),
      )
      .$returningId();
    for (const [i, f] of formatos.entries()) {
      await app.db.insert(schema.sessionBlocks).values(
        tenantValues(ctx, {
          sessionId: session.id,
          blockId: `NUCLEUS-${i}`,
          role: "NUCLEUS",
          route: "PULLR",
          pattern: "PULL",
          intensity: 1,
          repsBudget: 24,
          formatId: f.id,
          formatName: f.name.slice(0, 50),
          exerciseCount: 1,
          sortOrder: i,
        }),
      );
    }
  }

  async function contarFilas(): Promise<{
    rutas: number;
    formatos: number;
    bloques: number;
  }> {
    const rutas = await app.db
      .select({ id: schema.routes.id })
      .from(schema.routes);
    const formatos = await app.db
      .select({ id: schema.formats.id })
      .from(schema.formats);
    const bloques = await app.db
      .select({ id: schema.sessionBlocks.id })
      .from(schema.sessionBlocks);
    return {
      rutas: rutas.length,
      formatos: formatos.length,
      bloques: bloques.length,
    };
  }

  beforeAll(async () => {
    app = await createTestApp();
    originalConfig = await readPrimerMesConfig(app);
    await cleanAllTestData(app);
    gym2 = await seedSecondTenant(app);

    const member = await createTestMember(app, {
      branchId: 1,
      firstName: "Catalogo",
      lastName: "Alumno",
    });
    socio1 = { id: member.id, token: member.token };

    // Gimnasio 1: dos rutas en el árbol (una sin nombre), dos fuera del árbol (una sin línea).
    await app.db.insert(schema.routes).values([
      tenantValues(CTX_UNO, {
        code: px("B"),
        displayName: "Ruta B con nombre",
        excludedFromTree: false,
        description: "Trabaja la B",
      }),
      tenantValues(CTX_UNO, {
        code: px("A"),
        displayName: null,
        excludedFromTree: false,
        description: "Trabaja la A",
      }),
      tenantValues(CTX_UNO, {
        code: px("D"),
        displayName: "Movilidad D",
        excludedFromTree: true,
        description: null,
      }),
      tenantValues(CTX_UNO, {
        code: px("C"),
        displayName: "Movilidad C",
        excludedFromTree: true,
        description: "Trabaja la C",
      }),
    ]);
    // Gimnasio 2: una ruta propia.
    await app.db.insert(schema.routes).values(
      tenantValues(CTX_DOS, {
        code: px("G2"),
        displayName: "Ruta del gimnasio 2",
        excludedFromTree: false,
        description: "Solo del gimnasio 2",
      }),
    );

    // Formatos del gimnasio 1: uno en 3 bloques, uno en 1, uno sin bloques (sin descripción).
    const [f3] = await app.db
      .insert(schema.formats)
      .values(
        tenantValues(CTX_UNO, {
          name: pxName("b-usado3"),
          description: "Usado en tres bloques",
        }),
      )
      .$returningId();
    const [f1] = await app.db
      .insert(schema.formats)
      .values(
        tenantValues(CTX_UNO, {
          name: pxName("a-usado1"),
          description: null,
        }),
      )
      .$returningId();
    const [f0] = await app.db
      .insert(schema.formats)
      .values(
        tenantValues(CTX_UNO, {
          name: pxName("c-sin-bloques"),
          description: "Nadie lo usa",
        }),
      )
      .$returningId();
    const [fg2] = await app.db
      .insert(schema.formats)
      .values(
        tenantValues(CTX_DOS, {
          name: pxName("g2-usado"),
          description: "Del gimnasio 2",
        }),
      )
      .$returningId();
    formatUsado3 = f3.id;
    formatUsado1 = f1.id;
    formatSinBloques = f0.id;
    formatGym2 = fg2.id;

    await seedSesionConBloques(CTX_UNO, `cat-${suf}-1`, [
      { id: formatUsado3, name: pxName("b-usado3") },
      { id: formatUsado3, name: pxName("b-usado3") },
      { id: formatUsado1, name: pxName("a-usado1") },
    ]);
    await seedSesionConBloques(CTX_UNO, `cat-${suf}-2`, [
      { id: formatUsado3, name: pxName("b-usado3") },
    ]);
    await seedSesionConBloques(CTX_DOS, `cat-${suf}-g2`, [
      { id: formatGym2, name: pxName("g2-usado") },
    ]);
    // Un bloque del gimnasio 2 que apunta a un formato del gimnasio 1 no lo vuelve «usado» en el 1.
    await seedSesionConBloques(CTX_DOS, `cat-${suf}-g2x`, [
      { id: formatSinBloques, name: pxName("c-sin-bloques") },
    ]);
  });

  afterAll(async () => {
    await cleanAllTestData(app);
    await limpiarSegundoGimnasio(app);
    await setPrimerMesConfig(app, originalConfig);
    await app.close();
  });

  const delPrefijo = <T extends { code: string }>(rows: T[]) =>
    rows.filter((r) => r.code.startsWith(`Z${suf}`));
  const delPrefijoFmt = (rows: CatalogFormat[]) =>
    rows.filter((f) => f.name.startsWith(`zz-cat-${suf}-`));

  it("(a) sin token responde 401", async () => {
    const res = await call(null);
    expect(res.statusCode).toBe(401);
  });

  it("(b) rutas: sin filtrar por nombre, del árbol primero y cada grupo por code", async () => {
    const body = await catalogo(socio1.token);
    const mias = delPrefijo(body.routes);
    // En el árbol: A (sin nombre, aparece igual) y B; fuera del árbol: C y D (D sin línea).
    expect(mias.map((r) => r.code)).toEqual([
      px("A"),
      px("B"),
      px("C"),
      px("D"),
    ]);
    expect(mias[0]).toEqual({
      code: px("A"),
      displayName: null,
      description: "Trabaja la A",
    });
    expect(mias[1]).toEqual({
      code: px("B"),
      displayName: "Ruta B con nombre",
      description: "Trabaja la B",
    });
    expect(mias[2].displayName).toBe("Movilidad C");
    expect(mias[3]).toEqual({
      code: px("D"),
      displayName: "Movilidad D",
      description: null,
    });
  });

  it("(c) formatos: solo los usados en clase, sin repetidos y por nombre", async () => {
    const body = await catalogo(socio1.token);
    const mios = delPrefijoFmt(body.formats);
    expect(mios.map((f) => f.id)).toEqual([formatUsado1, formatUsado3]);
    expect(mios[0]).toEqual({
      id: formatUsado1,
      name: pxName("a-usado1"),
      description: null,
    });
    expect(mios[1].description).toBe("Usado en tres bloques");
    expect(body.formats.map((f) => f.id)).not.toContain(formatSinBloques);
    // Sin repetidos en toda la lista.
    const ids = body.formats.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("(d) aislamiento: cada gimnasio ve solo lo suyo", async () => {
    const uno = await catalogo(socio1.token);
    expect(uno.routes.map((r) => r.code)).not.toContain(px("G2"));
    expect(uno.formats.map((f) => f.id)).not.toContain(formatGym2);

    const dos = await catalogo(gym2.socios[0].token);
    expect(delPrefijo(dos.routes).map((r) => r.code)).toEqual([px("G2")]);
    // Ninguna ruta del gimnasio 1.
    for (const code of [px("A"), px("B"), px("C"), px("D")]) {
      expect(dos.routes.map((r) => r.code)).not.toContain(code);
    }
    // El formato del gimnasio 2 sí; los del 1 no, aunque un bloque del 2 apunte a uno del 1.
    expect(delPrefijoFmt(dos.formats).map((f) => f.id)).toEqual([formatGym2]);
    expect(dos.formats.map((f) => f.id)).not.toContain(formatUsado3);
    expect(dos.formats.map((f) => f.id)).not.toContain(formatSinBloques);
  });

  it("(e) cada fila trae solo las claves del contrato", async () => {
    const body = await catalogo(socio1.token);
    expect(Object.keys(body).sort()).toEqual(["formats", "routes"]);
    expect(body.routes.length).toBeGreaterThan(0);
    expect(body.formats.length).toBeGreaterThan(0);
    for (const r of body.routes) {
      expect(Object.keys(r).sort()).toEqual([
        "code",
        "description",
        "displayName",
      ]);
    }
    for (const f of body.formats) {
      expect(Object.keys(f).sort()).toEqual(["description", "id", "name"]);
    }
  });

  it("(f) no depende del encendido del primer mes", async () => {
    await setPrimerMesConfig(app, { desde: originalConfig.desde, activo: "1" });
    const encendido = await catalogo(socio1.token);
    await setPrimerMesConfig(app, { desde: originalConfig.desde, activo: "0" });
    const apagado = await catalogo(socio1.token);
    await setPrimerMesConfig(app, originalConfig);
    expect(apagado).toEqual(encendido);
  });

  it("(g) es de solo lectura: no escribe filas", async () => {
    const antes = await contarFilas();
    await catalogo(socio1.token);
    await catalogo(gym2.socios[0].token);
    expect(await contarFilas()).toEqual(antes);
    // Y las filas sembradas siguen como estaban (nadie completó display_name).
    const [ruta] = await app.db
      .select({ displayName: schema.routes.displayName })
      .from(schema.routes)
      .where(eq(schema.routes.code, px("A")));
    expect(ruta.displayName).toBeNull();
    const huerfanas = await app.db
      .select({ id: schema.routes.id })
      .from(schema.routes)
      .where(like(schema.routes.code, `Z${suf}%`));
    expect(huerfanas).toHaveLength(5);
  });
});
