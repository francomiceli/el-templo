/**
 * Fase 230 Plan 04: la consulta de control diaria (REQ-14) contra MySQL real.
 *
 * El test ejecuta el ARCHIVO `community_usage_control.sql` tal cual, no una
 * copia de la consulta. Se siembra con `recordCommunityUse` (no con inserts a
 * mano), así que también prueba que lo que el helper escribe es lo que la
 * consulta lee.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  describe,
  it,
  expect,
  vi,
  beforeAll,
  beforeEach,
  afterAll,
} from "vitest";
import type { FastifyBaseLogger, FastifyInstance } from "fastify";
import type { RowDataPacket } from "mysql2";
import type { TenantContext } from "../../src/modules/shared/tenant";
import {
  addDays,
  buildClassDateTime,
  todayInTz,
} from "../../src/modules/shared/date-utils";
import {
  COMMUNITY_USE,
  type CommunityUse,
} from "../../src/modules/community-usage/events";
import { recordCommunityUse } from "../../src/modules/community-usage/record-use";
import { cleanAllTestData, createTestApp, createTestMember } from "../helpers";
import {
  TENANT_DOS,
  limpiarSegundoGimnasio,
  seedSecondTenant,
} from "../fixtures/second-tenant";
import { USO_CTX, arrancarApp, usosDe } from "./_helpers";

const SQL_FILE = path.resolve(
  __dirname,
  "../../src/db/scripts/community_usage_control.sql",
);
const AR_TZ = "America/Argentina/Buenos_Aires";
const G2_CTX: TenantContext = { tenantId: TENANT_DOS };
const AGORA: CommunityUse = { event: COMMUNITY_USE.agoraOpen };

interface FilaControl {
  dia: string;
  funcion: string;
  plataforma: string;
  personas: number;
  usos: number;
  ultimo_registro_utc: string;
}

/** Un instante de la sede de Buenos Aires: el día dado a la hora dada. */
function instante(dia: string, hhmm = "12:00"): Date {
  return buildClassDateTime(dia, hhmm, AR_TZ);
}

/** Cómo se ve un instante escrito en UTC, sin milisegundos. */
function enUtc(fecha: Date): string {
  return fecha.toISOString().slice(0, 19).replace("T", " ");
}

/** El código y los comentarios del archivo, separados línea por línea. */
function partes(sqlText: string): { codigo: string; comentarios: string[] } {
  const codigo: string[] = [];
  const comentarios: string[] = [];
  for (const linea of sqlText.split("\n")) {
    const desde = linea.indexOf("--");
    if (desde === -1) {
      codigo.push(linea);
    } else {
      codigo.push(linea.slice(0, desde));
      comentarios.push(linea.slice(desde));
    }
  }
  return { codigo: codigo.join("\n"), comentarios };
}

describe("community_usage_control.sql (fase 230)", () => {
  let app: FastifyInstance;

  /** Corre el archivo entero y devuelve sus filas con los números como número. */
  async function correrControl(): Promise<FilaControl[]> {
    const [rows] = await app.dbPool.query<RowDataPacket[]>(
      readFileSync(SQL_FILE, "utf8"),
    );
    return rows.map((r) => ({
      dia: String(r.dia),
      funcion: String(r.funcion),
      plataforma: String(r.plataforma),
      personas: Number(r.personas),
      usos: Number(r.usos),
      ultimo_registro_utc: String(r.ultimo_registro_utc),
    }));
  }

  /** El "hoy" de la base, que es desde donde la consulta cuenta los 14 días. */
  async function hoyDeLaBase(): Promise<string> {
    const [rows] = await app.dbPool.query<RowDataPacket[]>(
      "SELECT DATE_FORMAT(CURRENT_DATE, '%Y-%m-%d') AS hoy",
    );
    return String(rows[0].hoy);
  }

  function alumno() {
    return createTestMember(app, { branchId: 1 });
  }

  /** Registra un uso y exige que no haya avisado ninguna falla. */
  async function registrar(
    userId: number,
    use: CommunityUse,
    now: Date,
    ctx: TenantContext = USO_CTX,
  ): Promise<void> {
    const warn = vi.fn();
    const log = { warn } as unknown as FastifyBaseLogger;
    await recordCommunityUse(app.db, ctx, log, userId, use, now);
    expect(warn).not.toHaveBeenCalled();
  }

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
  });

  afterAll(async () => {
    await cleanAllTestData(app);
    await limpiarSegundoGimnasio(app);
    await app.close();
  });

  it("REQ-14 / REQ-13: cuenta personas y usos por plataforma, sin el otro gimnasio", async () => {
    const hoy = todayInTz(AR_TZ);
    const primera = instante(hoy, "09:00");
    const segunda = instante(hoy, "12:00");
    const conAndroid = await alumno();
    const sinPlataforma = await alumno();
    const delOtro = (await seedSecondTenant(app)).socios[0];
    await arrancarApp(app, conAndroid.token, {
      platform: "android",
      appVersion: "1.11.0",
    });

    await registrar(conAndroid.id, AGORA, primera);
    await registrar(conAndroid.id, AGORA, segunda);
    await registrar(sinPlataforma.id, AGORA, primera);
    await registrar(delOtro.id, AGORA, primera, G2_CTX);
    // Premisa: la fila del otro gimnasio existe, con el mismo día, función y
    // plataforma que la de `sinPlataforma`. Sin el filtro se sumaría a ella.
    expect(await usosDe(app, delOtro.id, G2_CTX)).toMatchObject([
      { localDate: hoy, event: "agora_open", platform: "sin_dato" },
    ]);

    const filas = await correrControl();

    expect(filas).toEqual([
      {
        dia: hoy,
        funcion: "agora_open",
        plataforma: "android",
        personas: 1,
        usos: 2,
        ultimo_registro_utc: enUtc(segunda),
      },
      {
        dia: hoy,
        funcion: "agora_open",
        plataforma: "sin_dato",
        personas: 1,
        usos: 1,
        ultimo_registro_utc: enUtc(primera),
      },
    ]);
    expect(filas.reduce((total, f) => total + f.personas, 0)).toBe(2);
  });

  it("T-03: una persona con dos encuentros el mismo día es una persona y dos usos", async () => {
    const hoy = todayInTz(AR_TZ);
    const yo = await alumno();

    for (const encuentroId of [101, 202]) {
      await registrar(
        yo.id,
        { event: COMMUNITY_USE.encuentroOpen, encuentroId },
        instante(hoy),
      );
    }

    expect(await correrControl()).toMatchObject([
      { funcion: "encuentro_open", personas: 1, usos: 2 },
    ]);
  });

  it("REQ-14: separa por día, con el más nuevo primero y las funciones en orden", async () => {
    const hoy = todayInTz(AR_TZ);
    const ayer = addDays(hoy, -1);
    const yo = await alumno();

    await registrar(yo.id, AGORA, instante(ayer));
    await registrar(
      yo.id,
      { event: COMMUNITY_USE.olimpoDetail },
      instante(hoy),
    );
    await registrar(yo.id, AGORA, instante(hoy));

    const filas = await correrControl();

    expect(filas.map((f) => [f.dia, f.funcion])).toEqual([
      [hoy, "agora_open"],
      [hoy, "olimpo_detail"],
      [ayer, "agora_open"],
    ]);
  });

  it("REQ-14: muestra hasta 14 días atrás, no lo de 15 ni lo de 20", async () => {
    const hoy = await hoyDeLaBase();
    const yo = await alumno();

    for (const atras of [14, 15, 20]) {
      await registrar(yo.id, AGORA, instante(addDays(hoy, -atras)));
    }
    expect(await usosDe(app, yo.id)).toHaveLength(3);

    const filas = await correrControl();

    expect(filas.map((f) => f.dia)).toEqual([addDays(hoy, -14)]);
  });

  it("T-230-17: es una sola sentencia de lectura, sin punto y coma en comentarios", () => {
    const contenido = readFileSync(SQL_FILE, "utf8");
    const { codigo, comentarios } = partes(contenido);

    expect(contenido).not.toContain("/*");
    expect(comentarios.filter((c) => c.includes(";"))).toEqual([]);
    expect(codigo.match(/;/g)).toHaveLength(1);
    expect(codigo.trim().startsWith("SELECT")).toBe(true);
    expect(codigo).not.toMatch(
      /\b(insert|update|delete|replace|alter|drop|create|truncate)\b/i,
    );
    // En producción la conversión de zona devuelve NULL: se agrupa por el día
    // de la sede que ya está guardado.
    expect(codigo).not.toMatch(/convert_tz/i);
    expect(codigo).toContain("tenant_id = 1");
  });
});
