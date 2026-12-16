// Fase 228, plan 22 (REQ-18; R-07, T-20) — la consulta diaria del primer mes.
//
// Qué se prueba: el archivo `src/modules/camino/primer-mes-diaria.sql`, TAL CUAL (readFileSync, sin
// tocarlo), contra MySQL real y con el mismo preludio que el canal de solo lectura de prod: server en
// UTC, `only_full_group_by`, transacción de solo lectura y tope de 30 s. Franco la corre todos los
// días en los primeros tiempos para confirmar que todo alumno dado de alta llegó a Mi Templo.
//
// Casos (el día es «hace 2 días» en hora argentina, calculado con Date.now()):
//   A  alta ese día, abrió la app y mandó `reached_home`               -> llegó (no se lista)
//   B  alta ese día, abrió, tiene marca del camino nuevo, sin llegada  -> abrió y NO llegó (se lista)
//   C  alta ese día, nunca abrió la app                                -> nunca abrió (no es falla)
//   D  alta ese día, abrió con app vieja (sin versión)                 -> no se sabe
//   E  alta ese día, abrió con versión conocida pero sin marca         -> no se sabe (app nueva sin marca)
//   F  alta a las 00:30 AR del día siguiente                           -> fuera del día (borde −3 h, no UTC)
//   G  alta a las 23:30 AR del día anterior                            -> fuera del día
//   J  alta ese día pero dado de baja                                  -> no cuenta
//   H  otro gimnasio: abrió, con marca, sin llegada                    -> sale en SU gimnasio
//   I  otro gimnasio: nunca abrió                                      -> sale en SU gimnasio
//
// COMO CORRERLO
// -------------
//   ./node_modules/.bin/vitest run test/camino/primer-mes-diaria.test.ts --hookTimeout=480000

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
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import mysql from "mysql2/promise";
import { cleanAllTestData, createTestApp, createTestMember } from "../helpers";
import {
  seedSecondTenant,
  limpiarSegundoGimnasio,
  TENANT_TEMPLO,
  type SegundoGimnasio,
} from "../fixtures/second-tenant";
import { todayInTz } from "../../src/modules/shared/date-utils";

const TZ_SEDE = "America/Argentina/Buenos_Aires";
const HORA = 3_600_000;
const MIN = 60_000;
const RUTA_SQL = resolve(
  __dirname,
  "../../src/modules/camino/primer-mes-diaria.sql",
);

/** Lo que el canal de prod antepone al archivo (más la variable del día). */
function preludio(dia: string | null): string {
  return (
    "SET time_zone = '+00:00'; " +
    "SET SESSION sql_mode = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'; " +
    "SET SESSION TRANSACTION READ ONLY; " +
    "SET SESSION max_execution_time = 30000; " +
    `SET @dia = ${dia === null ? "NULL" : mysql.escape(dia)};\n`
  );
}

/** Una fila del resultado único de la consulta. */
interface Fila {
  seccion: string;
  tenant_id: number;
  gimnasio: string;
  dia: string;
  concepto: string | null;
  cantidad: string | number | null;
  user_id: number | null;
  estado: string | null;
  alta_ar: string | null;
  version_app: string | null;
  plataforma: string | null;
  ultimo_error: string | null;
}

/** El día argentino de hace `atras` días ('AAAA-MM-DD') y su medianoche argentina en UTC (ms). */
function diaArgentino(atras: number): { dia: string; d0: number } {
  const dia = todayInTz(TZ_SEDE, new Date(Date.now() - atras * 24 * HORA));
  const [y, m, d] = dia.split("-").map(Number);
  return { dia, d0: Date.UTC(y, m - 1, d, 3) };
}

/** Quita los comentarios de línea (`--`) del archivo. */
function sinComentarios(sql: string): string {
  return sql
    .split("\n")
    .filter((linea) => !/^\s*--/.test(linea))
    .join("\n");
}

describe("Consulta diaria del primer mes (primer-mes-diaria.sql)", () => {
  let app: FastifyInstance;
  let gym2: SegundoGimnasio;
  let escritura: mysql.Connection;
  let lectura: mysql.Connection;
  const cuerpo = readFileSync(RUTA_SQL, "utf8");

  async function conectar(): Promise<mysql.Connection> {
    return mysql.createConnection({
      host: process.env.DB_HOST || "localhost",
      port: Number(process.env.DB_PORT) || 3306,
      user: process.env.DB_USER || "root",
      password: process.env.DB_PASSWORD || "",
      database: process.env.DB_NAME,
      multipleStatements: true,
    });
  }

  beforeAll(async () => {
    app = await createTestApp();
    escritura = await conectar();
    // Una conexión aparte para leer: el preludio de solo lectura vale para toda su sesión.
    lectura = await conectar();
  });

  afterAll(async () => {
    await escritura.end();
    await lectura.end();
    await cleanAllTestData(app);
    await limpiarSegundoGimnasio(app);
    await app.close();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    gym2 = await seedSecondTenant(app);
  });

  afterEach(async () => {
    await cleanAllTestData(app);
  });

  // ─── siembra ──────────────────────────────────────────────────────────────

  /** Fija cuándo se dio de alta el alumno (instante en ms) y limpia lo que la alta pudo dejar. */
  async function fijarAlta(userId: number, instante: number): Promise<void> {
    await escritura.query(
      "UPDATE users SET created_at = FROM_UNIXTIME(?) WHERE id = ?",
      [Math.floor(instante / 1000), userId],
    );
    await escritura.query("DELETE FROM member_logins WHERE user_id = ?", [
      userId,
    ]);
    await escritura.query("DELETE FROM camino_events WHERE user_id = ?", [
      userId,
    ]);
  }

  async function marca(
    userId: number,
    tenantId: number,
    instante: number,
  ): Promise<void> {
    await escritura.query(
      "INSERT INTO member_profiles (tenant_id, user_id, camino2_entered_at) VALUES (?, ?, FROM_UNIXTIME(?)) " +
        "ON DUPLICATE KEY UPDATE camino2_entered_at = VALUES(camino2_entered_at)",
      [tenantId, userId, Math.floor(instante / 1000)],
    );
  }

  async function login(
    userId: number,
    tenantId: number,
    instante: number,
    version: string | null,
    plataforma: string | null,
  ): Promise<void> {
    await escritura.query(
      "INSERT INTO member_logins (tenant_id, user_id, logged_in_at, app_version, platform) VALUES (?, ?, FROM_UNIXTIME(?), ?, ?)",
      [tenantId, userId, Math.floor(instante / 1000), version, plataforma],
    );
  }

  async function evento(
    userId: number,
    tenantId: number,
    instante: number,
    tipo: "reached_home" | "error" | "shown",
    extra: { step?: number; errorCode?: string } = {},
  ): Promise<void> {
    await escritura.query(
      "INSERT INTO camino_events (tenant_id, user_id, step, event, error_code, created_at) VALUES (?, ?, ?, ?, ?, FROM_UNIXTIME(?))",
      [
        tenantId,
        userId,
        extra.step ?? null,
        tipo,
        extra.errorCode ?? null,
        Math.floor(instante / 1000),
      ],
    );
  }

  interface Sembrado {
    dia: string;
    a: number;
    b: number;
    c: number;
    d: number;
    e: number;
    f: number;
    g: number;
    j: number;
    h: number;
    i: number;
  }

  async function sembrar(): Promise<Sembrado> {
    const { dia, d0 } = diaArgentino(2);

    const a = (await createTestMember(app, { branchId: 1 })).id;
    const b = (await createTestMember(app, { branchId: 1 })).id;
    const c = (await createTestMember(app, { branchId: 1 })).id;
    const d = (await createTestMember(app, { branchId: 1 })).id;
    const e = (await createTestMember(app, { branchId: 1 })).id;
    const f = (await createTestMember(app, { branchId: 1 })).id;
    const g = (await createTestMember(app, { branchId: 1 })).id;
    const j = (await createTestMember(app, { branchId: 1 })).id;
    const h = gym2.socios[0].id;
    const i = gym2.socios[1].id;

    // Altas: desde las 15:00 AR (15 h después de la medianoche argentina), una hora entre cada una.
    const altaMedioDia = d0 + 15 * HORA;
    await fijarAlta(a, altaMedioDia);
    await fijarAlta(b, altaMedioDia + HORA);
    await fijarAlta(c, altaMedioDia + 2 * HORA);
    await fijarAlta(d, altaMedioDia + 3 * HORA);
    await fijarAlta(e, altaMedioDia + 4 * HORA);
    await fijarAlta(f, d0 + 24 * HORA + 30 * MIN);
    await fijarAlta(g, d0 - 30 * MIN);
    await fijarAlta(j, altaMedioDia + 5 * HORA);
    await fijarAlta(h, altaMedioDia + 6 * HORA);
    await fijarAlta(i, altaMedioDia + 7 * HORA);
    await escritura.query(
      "UPDATE users SET deleted_at = FROM_UNIXTIME(?) WHERE id = ?",
      [Math.floor((altaMedioDia + 6 * HORA) / 1000), j],
    );

    // A: llegó.
    await marca(a, TENANT_TEMPLO, altaMedioDia + MIN);
    await login(a, TENANT_TEMPLO, altaMedioDia + MIN, "1.11.0", "android");
    await evento(a, TENANT_TEMPLO, altaMedioDia + 2 * MIN, "reached_home");

    // B: abrió dos veces (la versión conocida más nueva es la 1.11.0) y no llegó. Dos errores.
    await marca(b, TENANT_TEMPLO, altaMedioDia + HORA + MIN);
    await login(b, TENANT_TEMPLO, altaMedioDia + HORA, "1.10.2", "ios");
    await login(b, TENANT_TEMPLO, altaMedioDia + 2 * HORA, "1.11.0", "android");
    await evento(b, TENANT_TEMPLO, altaMedioDia + HORA + 5 * MIN, "error", {
      step: 1,
      errorCode: "content_missing",
    });
    await evento(b, TENANT_TEMPLO, altaMedioDia + HORA + 10 * MIN, "error", {
      step: 1,
      errorCode: "render",
    });

    // D: app vieja, sin versión ni plataforma.
    await login(d, TENANT_TEMPLO, altaMedioDia + 3 * HORA + MIN, null, null);

    // E: versión conocida, sin marca.
    await login(
      e,
      TENANT_TEMPLO,
      altaMedioDia + 4 * HORA + MIN,
      "1.11.0",
      "ios",
    );

    // F y G: con actividad, pero fuera del día.
    await login(f, TENANT_TEMPLO, d0 + 25 * HORA, "1.11.0", "ios");
    await marca(f, TENANT_TEMPLO, d0 + 25 * HORA);
    await marca(g, TENANT_TEMPLO, d0 - 20 * MIN);

    // J: dado de baja, con marca y sin llegada.
    await marca(j, TENANT_TEMPLO, altaMedioDia + 5 * HORA + MIN);
    await login(
      j,
      TENANT_TEMPLO,
      altaMedioDia + 5 * HORA + MIN,
      "1.11.0",
      "ios",
    );

    // H: otro gimnasio, abrió, con marca, sin llegada.
    await marca(h, gym2.tenantId, altaMedioDia + 6 * HORA + MIN);
    await login(
      h,
      gym2.tenantId,
      altaMedioDia + 6 * HORA + MIN,
      "1.11.0",
      "android",
    );

    return { dia, a, b, c, d, e, f, g, j, h, i };
  }

  async function correr(dia: string | null): Promise<Fila[]> {
    const [resultado] = await lectura.query(preludio(dia) + cuerpo);
    const juegos = resultado as unknown as unknown[];
    return juegos[juegos.length - 1] as Fila[];
  }

  const delGimnasio = (filas: Fila[], tenantId: number): Fila[] =>
    filas.filter((f) => f.tenant_id === tenantId);

  const resumenDe = (
    filas: Fila[],
    tenantId: number,
  ): Record<string, number> => {
    const mapa: Record<string, number> = {};
    for (const f of delGimnasio(filas, tenantId)) {
      if (f.seccion === "1 resumen" && f.concepto !== null) {
        mapa[f.concepto.slice(0, 1)] = Number(f.cantidad);
      }
    }
    return mapa;
  };

  const lista = (filas: Fila[], tenantId: number, seccion: string): Fila[] =>
    delGimnasio(filas, tenantId).filter((f) => f.seccion === seccion);

  // ─── resultado ────────────────────────────────────────────────────────────

  it("cuenta por gimnasio: altas, abrieron, llegaron, abrieron y no llegaron, no se sabe y nunca abrieron", async () => {
    const s = await sembrar();
    const filas = await correr(s.dia);

    // Concepto empieza con 1..6: altas, abrieron, llegaron, abrieron y no llegaron, no se sabe, nunca abrieron.
    expect(resumenDe(filas, TENANT_TEMPLO)).toEqual({
      "1": 5, // A B C D E (F, G fuera del día, J dado de baja)
      "2": 4, // A B D E
      "3": 1, // A
      "4": 1, // B
      "5": 2, // D E
      "6": 1, // C
    });
    expect(resumenDe(filas, gym2.tenantId)).toEqual({
      "1": 2,
      "2": 1,
      "3": 0,
      "4": 1,
      "5": 0,
      "6": 1,
    });
  });

  it("los números cierran: abrieron = llegaron + abrieron y no llegaron + no se sabe", async () => {
    const s = await sembrar();
    const filas = await correr(s.dia);
    for (const t of [TENANT_TEMPLO, gym2.tenantId]) {
      const r = resumenDe(filas, t);
      expect(r["2"]).toBe(r["3"] + r["4"] + r["5"]);
      expect(r["1"]).toBe(r["2"] + r["6"]);
    }
  });

  it("lista a quien abrió y no llegó: id, versión, plataforma y último error, y nada más del alumno", async () => {
    const s = await sembrar();
    const filas = await correr(s.dia);

    const fallas = lista(filas, TENANT_TEMPLO, "2 abrieron y no llegaron");
    expect(fallas.map((f) => f.user_id)).toEqual([s.b]);
    const b = fallas[0];
    expect(b.estado).toBe("abrio_y_no_llego");
    expect(b.version_app).toBe("1.11.0");
    expect(b.plataforma).toBe("android");
    expect(b.ultimo_error).toBe("render paso 1");
    expect(b.alta_ar).toBe(`${s.dia} 16:00`);
    expect(b.dia).toBe(s.dia);
    // Ni nombre, ni email, ni teléfono entre las columnas.
    expect(Object.keys(b).sort()).toEqual(
      [
        "alta_ar",
        "cantidad",
        "concepto",
        "dia",
        "estado",
        "gimnasio",
        "plataforma",
        "seccion",
        "tenant_id",
        "ultimo_error",
        "user_id",
        "version_app",
      ].sort(),
    );

    const fallasGym2 = lista(filas, gym2.tenantId, "2 abrieron y no llegaron");
    expect(fallasGym2.map((f) => f.user_id)).toEqual([s.h]);
    expect(fallasGym2[0].version_app).toBe("1.11.0");
    expect(fallasGym2[0].plataforma).toBe("android");
  });

  it("separa «no se puede saber» de «no llegó»: app vieja sin versión y app nueva sin marca", async () => {
    const s = await sembrar();
    const filas = await correr(s.dia);

    const noSabe = lista(filas, TENANT_TEMPLO, "3 no se sabe, abrieron");
    expect(noSabe.map((f) => f.user_id)).toEqual(
      [s.d, s.e].sort((x, y) => x - y),
    );
    const d = noSabe.find((f) => f.user_id === s.d);
    const e = noSabe.find((f) => f.user_id === s.e);
    expect(d?.estado).toBe("no_se_sabe_app_vieja_o_sin_version");
    expect(d?.version_app).toBeNull();
    expect(d?.plataforma).toBeNull();
    expect(e?.estado).toBe("no_se_sabe_app_nueva_sin_marca");
    expect(e?.version_app).toBe("1.11.0");
    expect(e?.plataforma).toBe("ios");
    // Ninguno de los dos aparece como falla confirmada.
    const fallas = lista(filas, TENANT_TEMPLO, "2 abrieron y no llegaron");
    expect(fallas.map((f) => f.user_id)).not.toContain(s.d);
    expect(fallas.map((f) => f.user_id)).not.toContain(s.e);
  });

  it("el que nunca abrió la app va solo en su cuenta, no en ninguna lista", async () => {
    const s = await sembrar();
    const filas = await correr(s.dia);
    const ids = filas
      .map((f) => f.user_id)
      .filter((id): id is number => id !== null);
    expect(ids).not.toContain(s.c);
    expect(ids).not.toContain(s.i);
    expect(ids).not.toContain(s.a); // llegó: tampoco
  });

  it("el borde del día es en hora argentina (−3 h), no en UTC, y el dado de baja no cuenta", async () => {
    const s = await sembrar();
    const filas = await correr(s.dia);
    const ids = filas
      .map((f) => f.user_id)
      .filter((id): id is number => id !== null);
    expect(ids).not.toContain(s.f); // 00:30 AR del día siguiente (03:30 UTC)
    expect(ids).not.toContain(s.g); // 23:30 AR del día anterior
    expect(ids).not.toContain(s.j); // dado de baja
    expect(resumenDe(filas, TENANT_TEMPLO)["1"]).toBe(5);
  });

  it("un gimnasio sin altas ese día sale con ceros, no desaparece", async () => {
    const s = await sembrar();
    const { dia } = diaArgentino(400);
    void s;
    const filas = await correr(dia);
    expect(resumenDe(filas, TENANT_TEMPLO)).toEqual({
      "1": 0,
      "2": 0,
      "3": 0,
      "4": 0,
      "5": 0,
      "6": 0,
    });
    expect(resumenDe(filas, gym2.tenantId)).toEqual({
      "1": 0,
      "2": 0,
      "3": 0,
      "4": 0,
      "5": 0,
      "6": 0,
    });
    expect(
      filas.every(
        (f) => f.seccion === "1 resumen" || f.tenant_id !== TENANT_TEMPLO,
      ),
    ).toBe(true);
  });

  it("sin @dia usa hoy en hora argentina", async () => {
    const alumno = await createTestMember(app, { branchId: 1 });
    await escritura.query("DELETE FROM member_logins WHERE user_id = ?", [
      alumno.id,
    ]);
    const filas = await correr(null);
    const hoy = todayInTz(TZ_SEDE);
    const delTemplo = delGimnasio(filas, TENANT_TEMPLO);
    expect(delTemplo.length).toBeGreaterThan(0);
    expect(delTemplo.every((f) => f.dia === hoy)).toBe(true);
    // El alumno recién dado de alta cuenta como alta de hoy y como «nunca abrió».
    const r = resumenDe(filas, TENANT_TEMPLO);
    expect(r["1"]).toBeGreaterThanOrEqual(1);
    expect(r["6"]).toBeGreaterThanOrEqual(1);
  });

  it("corre bajo solo lectura: no escribe nada y la sesión rechaza escrituras", async () => {
    const s = await sembrar();
    const antes = await escritura.query("SELECT COUNT(*) AS n FROM users");
    await correr(s.dia);
    const despues = await escritura.query("SELECT COUNT(*) AS n FROM users");
    expect(JSON.stringify(despues[0])).toBe(JSON.stringify(antes[0]));
    // La sesión de lectura quedó en READ ONLY: una escritura falla (así corre en prod).
    await expect(
      lectura.query("UPDATE users SET first_name = first_name WHERE id = 0"),
    ).rejects.toThrow();
  });

  // ─── texto del archivo ────────────────────────────────────────────────────

  describe("el archivo es de solo lectura", () => {
    const codigo = sinComentarios(cuerpo);

    it("no tiene verbos de escritura ni SET (con límites de palabra: created_at no es CREATE)", () => {
      expect(codigo).not.toMatch(
        /\b(insert|update|delete|replace|create|alter|drop|truncate|set|grant|call|load|rename)\b/i,
      );
      // La regla no da falso positivo con nombres de columna comunes.
      expect(/\b(create)\b/i.test("created_at updated_at")).toBe(false);
    });

    it("es un único SELECT (con WITH): un solo punto y coma, al final", () => {
      expect(codigo.match(/;/g)?.length).toBe(1);
      expect(codigo.trimEnd().endsWith(";")).toBe(true);
      expect(codigo.trimStart()).toMatch(/^with\b/i);
    });

    it("ningún comentario tiene punto y coma", () => {
      const comentarios = cuerpo.split("\n").filter((l) => /^\s*--/.test(l));
      expect(comentarios.length).toBeGreaterThan(10);
      expect(comentarios.filter((l) => l.includes(";"))).toEqual([]);
      expect(cuerpo).not.toContain("/*");
    });

    it("no usa CONVERT_TZ (en prod devuelve NULL): offset fijo de −3 horas", () => {
      expect(cuerpo).not.toMatch(/convert_tz/i);
      expect(codigo).toMatch(/INTERVAL 3 HOUR/);
    });

    it("usa @dia y no fija un gimnasio ni un alumno", () => {
      expect(codigo).toContain("@dia");
      expect(codigo).not.toMatch(/tenant_id\s*=\s*\d/);
      expect(codigo).not.toMatch(/user_id\s*=\s*\d/);
      expect(codigo).not.toMatch(/\bid\s*=\s*\d/);
    });

    it("no lee nombre, email, teléfono ni documento del alumno", () => {
      expect(codigo).not.toMatch(
        /first_name|last_name|email|phone|dni|password|token/i,
      );
    });

    it("la cabecera explica cada columna y no es vacía", () => {
      for (const palabra of [
        "seccion",
        "gimnasio",
        "concepto",
        "cantidad",
        "user_id",
        "estado",
        "alta_ar",
        "version_app",
        "plataforma",
        "ultimo_error",
        "reached_home",
        "no se puede saber",
      ]) {
        expect(cuerpo.toLowerCase()).toContain(palabra);
      }
    });
  });
});
