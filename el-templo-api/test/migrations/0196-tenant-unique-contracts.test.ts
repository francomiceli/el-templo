/**
 * Fase 168 Plan 05: test de introspección del DDL de la migración 0196
 * (`0196_tenant_unique_contracts.sql`, tanda D — CON-01 y CON-02).
 *
 * POR QUÉ EXISTE ESTE ARCHIVO
 * ---------------------------
 * Dos capas distintas pueden afirmar "la 0196 se aplicó" sin que sea cierto:
 *
 *   1. El runner de producción (`src/db/run-migrations.ts`) tiene la heurística
 *      `alreadyApplied`: en cuanto un statement falla con "Duplicate key name" /
 *      "Can't DROP", TODOS los errores posteriores del mismo archivo se saltean
 *      y el archivo se registra igual en `_migrations`.
 *   2. El provisioning de la DB de tests (`test/setup.ts`, líneas ~199-215)
 *      aplica las migraciones con `SET FOREIGN_KEY_CHECKS=0` y tolera una lista
 *      larga de errores, entre ellos **literalmente `"Can't DROP"`**, y después
 *      inserta la fila de `_migrations` igual.
 *
 * Para esta migración en particular eso es lo peor que podría pasar: la 0196 son
 * doce `DROP INDEX` + doce `ADD UNIQUE INDEX`. Un `DROP INDEX` con el nombre
 * equivocado cae justo en el error tolerado, la suite entera queda en verde y la
 * base se queda con la unique GLOBAL vieja — es decir, sin el contrato que la
 * fase vino a construir, y con el gimnasio 2 imposibilitado de dar de alta un
 * socio con un email que el gimnasio 1 ya usó.
 *
 * Por eso este archivo NO le pregunta a `_migrations` si la 0196 corrió: le
 * pregunta a `INFORMATION_SCHEMA` por el resultado real —nombres de índice,
 * columnas, orden de columnas y `NON_UNIQUE`—, y exige además que los doce
 * nombres viejos hayan DESAPARECIDO. Presente lo nuevo y ausente lo viejo son
 * dos afirmaciones distintas: una migración a medias puede cumplir la primera.
 *
 * Cobertura:
 *   (a) Los 12 contratos compuestos con `tenant_id` en `SEQ_IN_INDEX = 1`, sus
 *       columnas en el orden exacto y `NON_UNIQUE = 0`.
 *   (b) Los 4 índices secundarios de D-05 con `NON_UNIQUE = 1`, y los 12 nombres
 *       viejos ausentes de TODA la base.
 *   (c) Idempotencia: la 0196 aparece exactamente una vez en `_migrations`.
 *   (d) El verificador `verify-tenant-uniques.ts` corrido como gate de CI, con
 *       un test por categoría de hallazgo (segundo `describe` del archivo).
 *
 * SON DOCE CONTRATOS, NO ONCE. La lista D-01 del doc 06 §1-D tenía once. El
 * doceavo —`subscription_plans (tenant_id, name, country)`— lo encontró el
 * verificador del plan 168-03 recorriendo `INFORMATION_SCHEMA`: el índice
 * `ux_subscription_plans_name_country` existía en MySQL desde la migración 0091
 * y nunca se declaró en el schema Drizzle, así que el inventario del doc 05
 * (armado leyendo los schema files) lo dio por inexistente. Franco aprobó
 * convertirlo dentro de la misma 0196 el 2026-07-27.
 *
 * Este archivo es de SOLO LECTURA: no ejecuta DDL, no inserta, no borra y no
 * llama a `cleanAllTestData`. Solo `SELECT` sobre `INFORMATION_SCHEMA` y sobre
 * `_migrations`.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { sql, type SQL } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { createTestApp } from "../helpers";
import {
  verifyTenantUniques,
  formatReport,
  type QueryFn,
  type TenantUniquesReport,
} from "../../src/db/scripts/verify-tenant-uniques";

interface IndexRow {
  INDEX_NAME: string;
  COLUMN_NAME: string;
  SEQ_IN_INDEX: number;
  NON_UNIQUE: number;
}

/** La columna que ancla el aislamiento. Un solo literal en todo el archivo. */
const TENANT_COLUMN = "tenant_id";

/**
 * Los 12 contratos que la 0196 dejó, con el orden EXACTO de columnas que tiene
 * que devolver `INFORMATION_SCHEMA.STATISTICS`. Escritos como dato y no como
 * asserts sueltos para que el mensaje de un fallo pueda nombrar el contrato.
 */
const CONTRATOS_COMPUESTOS: readonly {
  tabla: string;
  indice: string;
  columnas: readonly string[];
}[] = [
  {
    tabla: "users",
    indice: "uq_users_tenant_email",
    columnas: [TENANT_COLUMN, "email"],
  },
  {
    tabla: "users",
    indice: "uq_users_tenant_dni",
    columnas: [TENANT_COLUMN, "dni"],
  },
  {
    tabla: "users",
    indice: "uq_users_tenant_referral_code",
    columnas: [TENANT_COLUMN, "referral_code"],
  },
  {
    tabla: "branches",
    indice: "uq_branches_tenant_code",
    columnas: [TENANT_COLUMN, "code"],
  },
  {
    tabla: "cost_centers",
    indice: "uq_cost_centers_tenant_name_country",
    columnas: [TENANT_COLUMN, "name", "country"],
  },
  {
    tabla: "promo_plans",
    indice: "uq_promo_plans_tenant_promo_code",
    columnas: [TENANT_COLUMN, "promo_code"],
  },
  {
    tabla: "campaign_unsubscribes",
    indice: "uq_campaign_unsubscribes_tenant_email",
    columnas: [TENANT_COLUMN, "email"],
  },
  {
    tabla: "notification_templates",
    indice: "uq_notification_templates_tenant_key",
    columnas: [TENANT_COLUMN, "template_key"],
  },
  {
    tabla: "day_modes",
    indice: "uq_day_modes_tenant_day_of_week",
    columnas: [TENANT_COLUMN, "day_of_week"],
  },
  {
    tabla: "holidays",
    indice: "uq_holidays_tenant_country_date",
    columnas: [TENANT_COLUMN, "country", "date"],
  },
  {
    tabla: "formats",
    indice: "uq_formats_tenant_name",
    columnas: [TENANT_COLUMN, "name"],
  },
  // El doceavo: no estaba en D-01, lo encontró el gate del plan 168-03.
  {
    tabla: "subscription_plans",
    indice: "uq_subscription_plans_tenant_name_country",
    columnas: [TENANT_COLUMN, "name", "country"],
  },
];

/**
 * Los cuatro contratos de TRES columnas. Se verifican fila por fila, con su
 * `SEQ_IN_INDEX` explícito: si solo se mirara la primera columna, una unique
 * degradada a `(tenant_id, name)` pasaría en verde.
 */
const CONTRATOS_DE_TRES_COLUMNAS = CONTRATOS_COMPUESTOS.filter(
  (contrato) => contrato.columnas.length === 3,
);

/**
 * Índices secundarios de D-05: al anteponer `tenant_id`, la unique deja de
 * servir para buscar por el valor pelado, y estos cuatro lookups del código
 * quedarían sin índice (login por email, registro por DNI, canje de código de
 * referido, filtro `NOT EXISTS` del envío de campañas).
 *
 * Tienen que ser NO-unique: si alguno quedara con `NON_UNIQUE = 0` estaría
 * reponiendo la unicidad global que la migración vino a sacar.
 */
const INDICES_SECUNDARIOS: readonly {
  tabla: string;
  indice: string;
  columna: string;
}[] = [
  { tabla: "users", indice: "idx_users_email", columna: "email" },
  { tabla: "users", indice: "idx_users_dni", columna: "dni" },
  {
    tabla: "users",
    indice: "idx_users_referral_code",
    columna: "referral_code",
  },
  {
    tabla: "campaign_unsubscribes",
    indice: "idx_campaign_unsubscribes_email",
    columna: "email",
  },
];

/**
 * Los 12 nombres que la 0196 dropeó. Ninguno puede sobrevivir en NINGUNA tabla
 * de la base: si uno queda vivo, el `DROP INDEX` correspondiente falló con el
 * "Can't DROP" que `test/setup.ts` tolera y la unique global sigue en pie.
 */
const INDICES_VIEJOS: readonly string[] = [
  "users_email_unique",
  "users_dni_unique",
  "users_referral_code_unique",
  "branches_code_unique",
  "uq_cost_centers_name_country",
  "promo_plans_promo_code_unique",
  "uniq_campaign_unsubscribe_email",
  "notification_templates_template_key_unique",
  "day_modes_day_of_week_unique",
  "idx_holidays_country_date",
  "formats_name_unique",
  "ux_subscription_plans_name_country",
];

/** Lista explícita, nunca un `LIKE`: ver el comentario del Test 4. */
const MIGRACIONES_DE_LA_FASE = ["0196_tenant_unique_contracts.sql"];

/**
 * mysql2 devuelve `[rows, fields]`; drizzle `execute` lo pasa tal cual para SQL
 * crudo. Se normaliza acá una sola vez para no repetir el cast en cada test
 * (mismo patrón que `test/migrations/0190-0191-tenants.test.ts`).
 */
async function queryRows<T>(
  app: FastifyInstance,
  statement: SQL,
): Promise<T[]> {
  const result = (await app.db.execute(statement)) as unknown as [T[]];
  const rows = Array.isArray(result) ? result[0] : (result as unknown as T[]);
  return Array.isArray(rows) ? rows : [];
}

/**
 * Adapta `app.db` al `QueryFn` del verificador.
 *
 * Es el MISMO adaptador que usa `test/migrations/0192-0195-tenant-columns.test.ts`
 * con el verificador hermano de la fase 167 — y la razón por la que el CLI que
 * corre contra staging y prod y la suite que corre en CI ejecutan literalmente el
 * mismo código, sin dos implementaciones que diverjan al primer cambio.
 */
function makeQueryFn(app: FastifyInstance): QueryFn {
  return async (statement: string) => {
    const result = (await app.db.execute(sql.raw(statement))) as unknown as [
      Record<string, unknown>[],
    ];
    const rows = Array.isArray(result)
      ? result[0]
      : (result as unknown as Record<string, unknown>[]);
    return Array.isArray(rows) ? rows : [];
  };
}

async function getIndexRows(
  app: FastifyInstance,
  tableName: string,
  indexName: string,
): Promise<IndexRow[]> {
  return queryRows<IndexRow>(
    app,
    sql`SELECT INDEX_NAME, COLUMN_NAME, SEQ_IN_INDEX, NON_UNIQUE
        FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = ${tableName}
          AND INDEX_NAME = ${indexName}
        ORDER BY SEQ_IN_INDEX`,
  );
}

describe("Migración 0196 — los 12 contratos de unicidad por tenant", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  // ─── (a) Los 12 contratos compuestos ────────────────────────────────────
  it("Test 1: los 12 contratos existen como UNIQUE con sus columnas en el orden exacto", async () => {
    const hallazgos: string[] = [];

    for (const contrato of CONTRATOS_COMPUESTOS) {
      const filas = await getIndexRows(app, contrato.tabla, contrato.indice);
      const esperado = contrato.columnas.join(", ");

      if (filas.length === 0) {
        hallazgos.push(
          `${contrato.tabla}.${contrato.indice}: NO EXISTE. Esperado UNIQUE (${esperado}). ` +
            `El ADD UNIQUE INDEX de la 0196 no llegó a aplicarse en esta base — revisar ` +
            `INFORMATION_SCHEMA.STATISTICS, nunca _migrations.`,
        );
        continue;
      }

      const encontrado = filas.map((fila) => fila.COLUMN_NAME).join(", ");
      if (encontrado !== esperado) {
        hallazgos.push(
          `${contrato.tabla}.${contrato.indice}: columnas (${encontrado}), esperado (${esperado}). ` +
            `El orden importa: la unique tiene que arrancar con ${TENANT_COLUMN} para ser también ` +
            `el índice-prefijo del filtro por tenant (CON-02).`,
        );
      }

      // NON_UNIQUE viene numérico (0/1): el repo lo castea siempre con Number().
      if (Number(filas[0].NON_UNIQUE) !== 0) {
        hallazgos.push(
          `${contrato.tabla}.${contrato.indice}: NON_UNIQUE = ${Number(filas[0].NON_UNIQUE)}, esperado 0. ` +
            `Existe pero como índice común: no hay contrato de unicidad, dos socios podrían ` +
            `repetir el valor dentro del mismo gimnasio.`,
        );
      }
    }

    expect(
      hallazgos,
      `Contratos de la migración 0196 ausentes o mal formados:\n${hallazgos.join("\n")}\n` +
        `Que hacer: correr 'pnpm db:verify-uniques' contra esta base y comparar con ` +
        `src/db/migrations/0196_tenant_unique_contracts.sql. Un "Can't DROP" tolerado por ` +
        `test/setup.ts deja la migración registrada en _migrations aunque no se haya aplicado.`,
    ).toEqual([]);
  });

  it("Test 1b: los 12 contratos tienen tenant_id en SEQ_IN_INDEX = 1", async () => {
    const hallazgos: string[] = [];

    for (const contrato of CONTRATOS_COMPUESTOS) {
      const filas = await getIndexRows(app, contrato.tabla, contrato.indice);
      const primera = filas.find((fila) => Number(fila.SEQ_IN_INDEX) === 1);

      if (!primera) {
        hallazgos.push(
          `${contrato.tabla}.${contrato.indice}: no devolvió ninguna fila con SEQ_IN_INDEX = 1 ` +
            `(el índice no existe en esta base).`,
        );
        continue;
      }
      if (primera.COLUMN_NAME !== TENANT_COLUMN) {
        hallazgos.push(
          `${contrato.tabla}.${contrato.indice}: la primera columna es \`${primera.COLUMN_NAME}\`, ` +
            `esperado \`${TENANT_COLUMN}\`.`,
        );
      }
    }

    expect(
      hallazgos,
      `Contratos que NO arrancan con ${TENANT_COLUMN}:\n${hallazgos.join("\n")}\n` +
        `Es el corazón de CON-01: con la columna del tenant en segunda posición el índice ` +
        `sigue siendo una unique GLOBAL y el gimnasio 2 colisionaría con el 1.`,
    ).toEqual([]);
  });

  it("Test 1c: los contratos de tres columnas se verifican completos, columna por columna", async () => {
    // Sin este test, una unique degradada a (tenant_id, name) pasaría el Test 1b
    // en verde: la primera columna seguiría siendo la correcta.
    const hallazgos: string[] = [];

    for (const contrato of CONTRATOS_DE_TRES_COLUMNAS) {
      const filas = await getIndexRows(app, contrato.tabla, contrato.indice);

      if (filas.length !== 3) {
        hallazgos.push(
          `${contrato.tabla}.${contrato.indice}: ${filas.length} columnas, esperadas 3 ` +
            `(${contrato.columnas.join(", ")}).`,
        );
        continue;
      }
      contrato.columnas.forEach((columna, indice) => {
        const fila = filas[indice];
        if (Number(fila.SEQ_IN_INDEX) !== indice + 1) {
          hallazgos.push(
            `${contrato.tabla}.${contrato.indice}: la columna \`${fila.COLUMN_NAME}\` tiene ` +
              `SEQ_IN_INDEX = ${Number(fila.SEQ_IN_INDEX)}, esperado ${indice + 1}.`,
          );
        }
        if (fila.COLUMN_NAME !== columna) {
          hallazgos.push(
            `${contrato.tabla}.${contrato.indice}: en la posición ${indice + 1} hay ` +
              `\`${fila.COLUMN_NAME}\`, esperado \`${columna}\`.`,
          );
        }
      });
    }

    expect(
      hallazgos,
      `Contratos compuestos de tres columnas incompletos o desordenados:\n${hallazgos.join("\n")}\n` +
        `cost_centers y subscription_plans son (tenant_id, name, country) y holidays es ` +
        `(tenant_id, country, date). Perder la tercera columna hace el contrato MÁS ` +
        `restrictivo de lo que dice el schema, y eso rompe altas que hoy son legales.`,
    ).toEqual([]);

    // La lista no puede quedar vacía por un filtro mal escrito: si esto fuera 0,
    // el bucle de arriba no habría verificado nada y el test pasaría igual.
    expect(
      CONTRATOS_DE_TRES_COLUMNAS.length,
      "Se esperaban 3 contratos de tres columnas (cost_centers, holidays, subscription_plans)",
    ).toBe(3);
  });

  // ─── (b) Índices secundarios y ausencia de los nombres viejos ───────────
  it("Test 2: los 4 índices secundarios de D-05 existen como NO-unique sobre su columna", async () => {
    const hallazgos: string[] = [];

    for (const secundario of INDICES_SECUNDARIOS) {
      const filas = await getIndexRows(
        app,
        secundario.tabla,
        secundario.indice,
      );

      if (filas.length === 0) {
        hallazgos.push(
          `${secundario.tabla}.${secundario.indice}: NO EXISTE. Sin él, el lookup por ` +
            `\`${secundario.columna}\` pelado queda sin índice — es un full scan en el camino ` +
            `de login / registro / canje de referido / envío de campañas.`,
        );
        continue;
      }
      if (filas[0].COLUMN_NAME !== secundario.columna) {
        hallazgos.push(
          `${secundario.tabla}.${secundario.indice}: primera columna \`${filas[0].COLUMN_NAME}\`, ` +
            `esperada \`${secundario.columna}\`.`,
        );
      }
      if (Number(filas[0].NON_UNIQUE) !== 1) {
        hallazgos.push(
          `${secundario.tabla}.${secundario.indice}: NON_UNIQUE = ${Number(filas[0].NON_UNIQUE)}, ` +
            `esperado 1. Un índice secundario UNIQUE repondría la unicidad global que la 0196 ` +
            `vino a sacar: el gimnasio 2 volvería a colisionar con el 1.`,
        );
      }
    }

    expect(
      hallazgos,
      `Índices secundarios de D-05 ausentes o mal formados:\n${hallazgos.join("\n")}\n` +
        `Los declara la 0196 y también el schema Drizzle (plan 168-02).`,
    ).toEqual([]);
  });

  it("Test 3: ninguno de los 12 nombres de índice viejos sobrevive en ninguna tabla de la base", async () => {
    // "Presente lo nuevo" y "ausente lo viejo" son dos afirmaciones distintas:
    // si el ADD funcionó y el DROP falló con el "Can't DROP" que test/setup.ts
    // tolera, la tabla queda con las DOS uniques y la vieja —global— sigue
    // rechazando el alta del segundo gimnasio.
    const filas = await queryRows<{ TABLE_NAME: string; INDEX_NAME: string }>(
      app,
      sql`SELECT DISTINCT TABLE_NAME, INDEX_NAME
            FROM INFORMATION_SCHEMA.STATISTICS
           WHERE TABLE_SCHEMA = DATABASE()
             AND INDEX_NAME IN (${sql.join(
               INDICES_VIEJOS.map((nombre) => sql`${nombre}`),
               sql`, `,
             )})
           ORDER BY TABLE_NAME, INDEX_NAME`,
    );

    const sobrevivientes = filas.map(
      (fila) => `${fila.TABLE_NAME}.${fila.INDEX_NAME}`,
    );

    expect(
      sobrevivientes,
      `Índices globales viejos que la 0196 debía dropear y siguen vivos: ` +
        `${sobrevivientes.join(", ")}. El DROP INDEX correspondiente falló y el error entra ` +
        `en la lista tolerada de test/setup.ts ("Can't DROP"), así que la migración quedó ` +
        `registrada en _migrations igual. Que hacer: aplicar el ALTER TABLE faltante de ` +
        `src/db/migrations/0196_tenant_unique_contracts.sql sobre esta base.`,
    ).toEqual([]);

    // La query tiene que haber mirado los 12 nombres: si la lista se vaciara por
    // un refactor, el toEqual([]) de arriba pasaría sin verificar nada.
    expect(
      INDICES_VIEJOS.length,
      "La 0196 dropea 12 índices viejos (11 de D-01 + subscription_plans)",
    ).toBe(12);
  });

  // ─── (c) Idempotencia ───────────────────────────────────────────────────
  it("Test 4: la 0196 aparece exactamente una vez en _migrations", async () => {
    // MySQL LIKE no soporta clases de caracteres ('019[6]%' matchea los
    // caracteres literales y devuelve 0 siempre): lista explícita de nombres.
    const filas = await queryRows<{ name: string; n: number }>(
      app,
      sql`SELECT name, COUNT(*) AS n
            FROM _migrations
           WHERE name IN (${sql.join(
             MIGRACIONES_DE_LA_FASE.map((nombre) => sql`${nombre}`),
             sql`, `,
           )})
           GROUP BY name
           ORDER BY name`,
    );

    expect(
      filas.map((fila) => fila.name),
      `La 0196 no figura en _migrations de esta base. Los tests de arriba miran ` +
        `INFORMATION_SCHEMA y son la verdad del contrato, pero el runner tiene que haberla ` +
        `registrado igual: sin la fila, el próximo deploy la volvería a aplicar.`,
    ).toEqual(MIGRACIONES_DE_LA_FASE);

    for (const fila of filas) {
      expect(
        Number(fila.n),
        `${fila.name} figura ${Number(fila.n)} veces en _migrations: el runner la aplicó dos ` +
          `veces (el segundo pase habría fallado con "Can't DROP" sobre índices ya dropeados).`,
      ).toBe(1);
    }
  });
});

/**
 * (d) El verificador `src/db/scripts/verify-tenant-uniques.ts` como gate de CI.
 *
 * El describe de arriba verifica lo que la 0196 hizo. Este verifica lo que NADIE
 * puede deshacer después: que ninguna fase futura agregue una unique global sobre
 * una tabla gym-owned sin clasificarla, ni una tabla gym-owned sin índice de
 * prefijo `tenant_id`. La 168 termina, el gate queda.
 *
 * Este archivo CONSUME el verificador, no lo reimplementa. Si una aserción
 * necesita saber si una unique es aceptable, la respuesta la da
 * `verifyTenantUniques`: es el mismo código que el CLI corre contra
 * `eltemplo_staging` y `eltemplo` (D-12), así que CI y el rollout no pueden
 * divergir en su definición de "correcto".
 */
describe("Verificador de uniques e índices por tenant — gate fail-closed (CON-02, D-14)", () => {
  let app: FastifyInstance;
  let report: TenantUniquesReport;

  beforeAll(async () => {
    app = await createTestApp();
    // Una sola corrida compartida por todo el describe: la verificación recorre
    // INFORMATION_SCHEMA entero (todos los índices y todas las tablas de la
    // base) y los seis tests miran el mismo reporte.
    report = await verifyTenantUniques(makeQueryFn(app));
  });

  afterAll(async () => {
    await app.close();
  });

  it("Test 5: toda unique de tabla gym-owned arranca con tenant_id o está clasificada (D-14)", () => {
    const detalle = report.uniquesMissingTenantPrefix
      .map(
        (hallazgo) =>
          `  - ${hallazgo.table}.${hallazgo.indexName} (${hallazgo.columns.join(", ")}): ` +
          `la primera columna es \`${hallazgo.firstColumn}\`, no \`tenant_id\`.`,
      )
      .join("\n");

    expect(
      report.uniquesMissingTenantPrefix,
      `uniquesMissingTenantPrefix en ${report.database}:\n${detalle}\n` +
        `Una unique global sobre una tabla gym-owned significa que el gimnasio 2 no puede ` +
        `repetir un valor que el gimnasio 1 ya usó. Hay exactamente DOS salidas y ninguna es ` +
        `borrar este test: (1) componer el índice como (tenant_id, ...) en una migración ` +
        `nueva, o (2) clasificarlo en src/db/tenant-tables.ts —TENANT_GLOBAL_UNIQUES si es ` +
        `M8, TENANT_UNIQUE_ALLOWLIST si no— con el motivo escrito, que tiene que nombrar la ` +
        `FK padre concreta o el módulo Templo concreto.`,
    ).toEqual([]);
  });

  it("Test 6: toda tabla gym-owned tiene un índice cuyo primer campo es tenant_id (CON-02 / D-11a)", () => {
    // Los índices auto-creados por las FK `fk_<tabla>_tenant` de la fase 167
    // cuentan: la 0196 no crea ni un solo INDEX(tenant_id) por eso (D-07).
    expect(
      report.tablesWithoutTenantIndex,
      `tablesWithoutTenantIndex en ${report.database}: ` +
        `${report.tablesWithoutTenantIndex.join(", ")}. Sin un índice de prefijo tenant_id, ` +
        `TODA query scopeada de esa tabla es un full scan cuando entre el segundo gimnasio. ` +
        `Que hacer: verificar que la FK fk_<tabla>_tenant de las migraciones 0192-0195 exista ` +
        `en esta base (InnoDB crea su índice solo), o agregar un INDEX(tenant_id) explícito.`,
    ).toEqual([]);
  });

  it("Test 7: toda tabla física de la base está clasificada (D-11b)", () => {
    expect(
      report.unclassifiedTables,
      `unclassifiedTables en ${report.database}: ${report.unclassifiedTables.join(", ")}. ` +
        `Toda tabla física tiene que entrar en una de las tres listas de ` +
        `src/db/tenant-tables.ts: GYM_OWNED_TABLES (lleva tenant_id), TENANT_EXEMPT_TABLES ` +
        `(exenta, con el motivo escrito) o PLATFORM_PHYSICAL_TABLES (infraestructura del ` +
        `tooling, fuera del schema Drizzle). Las tablas de backup de migraciones NO van en ` +
        `ninguna: el verificador las detecta por patrón de nombre y las reporta como warning.`,
    ).toEqual([]);
  });

  it("Test 8: ninguna clasificación apunta a un índice inexistente (anti-podredumbre)", () => {
    const detalle = report.staleClassifications
      .map((entrada) => `  - ${entrada.key} (en ${entrada.register})`)
      .join("\n");

    expect(
      report.staleClassifications,
      `staleClassifications en ${report.database}:\n${detalle}\n` +
        `Esas entradas de src/db/tenant-tables.ts apuntan a uniques que NO existen en esta ` +
        `base: typo en el nombre físico, rename o índice borrado. Una clasificación podrida ` +
        `no protege nada y convierte el gate en decoración. Que hacer: leer el nombre real de ` +
        `INFORMATION_SCHEMA.STATISTICS y corregir la clave, o borrar la entrada si el índice ` +
        `ya no existe.`,
    ).toEqual([]);
  });

  it("Test 9: los contratos convertidos por la 0196 existen según el verificador (CON-01)", () => {
    // Redundante a propósito con los Tests 1 a 1c: son dos caminos independientes
    // (asserts escritos a mano acá, CONVERTED_CONTRACTS del verificador allá)
    // sobre el mismo hecho. Si uno diera verde y el otro rojo, el problema está
    // en el verificador y no en la base — que es justo lo que no queremos
    // descubrir el día del rollout a producción.
    const detalle = report.missingConvertedContracts
      .map(
        (hallazgo) =>
          `  - ${hallazgo.table}.${hallazgo.indexName}: esperado (${hallazgo.expected}), ` +
          `encontrado: ${hallazgo.found}`,
      )
      .join("\n");

    expect(
      report.missingConvertedContracts,
      `missingConvertedContracts en ${report.database}:\n${detalle}\n` +
        `Si los Tests 1-1c de este mismo archivo están en verde y este en rojo, el desacuerdo ` +
        `está en CONVERTED_CONTRACTS de src/db/scripts/verify-tenant-uniques.ts, no en la base.`,
    ).toEqual([]);
  });

  it("Test 10: el reporte cierra en 0 discrepancias y cubre las 153 tablas gym-owned", () => {
    // El reporte completo va DENTRO del mensaje: un fallo en CI trae el detalle
    // en el log y nadie tiene que reproducirlo local para saber qué pasó.
    expect(
      report.discrepancies,
      `El verificador de uniques encontró discrepancias. Reporte completo:\n${formatReport(report)}`,
    ).toBe(0);

    // Sin estos dos, un reporte que no miró NADA (lista vacía, base equivocada,
    // query rota) daría los cinco arrays vacíos y pasaría los Tests 5 a 9.
    // 87 de la fase 167 + session_week_regime (fase 159, SEM-05)
    // + 3 tablas de partners (fase 179, tenancy-native en la 0215)
    // + 3 tablas de comunicaciones (avisos/aviso_events/tv_avisos, fase 193,
    //   tenancy-native en la 0216)
    // + staff_shifts (jornada del staff, 2026-09-07, tenancy-native en la 0223) = 95
    // + cash_counts (arqueos de caja, 2026-09-08, tenancy-native en la 0226) = 96
    // + renewal_followups/renewal_reasons (módulo de Renovaciones,
    //   2026-09-24, tenancy-native en la 0237; `renewal_message_templates`
    //   se descartó el mismo día — WhatsApp se manda desde el CRM) = 98.
    // + trial_followups (cadencia de mensajes en Sesiones de Prueba,
    //   2026-09-26, tenancy-native en la 0241) = 99.
    // + invitations (fase 194, 2026-10, tenancy-native en la 0255) = 100.
    // + novedades/novedad_views (Novedades en Mi Templo, 2026-10-14,
    //   tenancy-native en la 0275) = 102.
    // + sponsor_views (fase 199, 2026-10-15, tenancy-native en la 0279) = 103.
    // + extra_blocks_completed (fase 197, 2026-10-20, tenancy-native en la 0286) = 104.
    // + las 10 tablas conquer_* (fase 201, 2026-10-21, tenancy-native en la 0290-0291) = 114.
    // + conquer_corrections/conquer_tutorials (fase 202, 2026-10-26, tenancy-native en la 0298-0299) = 116.
    // + wellhub_conversions (fase 204, 2026-10-27, tenancy-native en la 0300) = 117.
    // + signup_attributions (fase 195-07, 0272) = 118.
    // + meta_capi_events y ad_spend_daily (fase 195-08, 0273) = 120.
    // + search_console_stats (fase 195-09, 0274) = 121.
    // + weekly_board_snapshots/weekly_board_leads (fase 206, 0319) = 123.
    // + office_* x5 (fase 205, 2026-11-03, tenancy-native en la 0320) = 128.
    // + office_auto_topic_mutes (fase 205, 2026-11-04, tenancy-native en la 0321) = 129.
    // + stretch_catalog y stretch_offers (fase 213, 2026-11-11, mig 0340, nacen strict) = 131.
    // + branch_reassignments (historico de recategorizaciones, 2026-11-13, mig 0334, nace strict) = 132.
    // + expense_records, expense_allocations, expense_payments (fase 209, mig 0331) = 135.
    // + member_photos (fase 214, 2026-11-17, mig 0346, nace strict en members) = 136.
    // + aura_gifts (fase 215, 2026-11-18, mig 0349, nace strict en aura-gifts) = 137.
    // + member_notifications (fase 215, 2026-11-18, mig 0350, nace strict en notifications) = 138.
    // + community_list_opens (fase 214, 2026-11-19, mig 0354, nace strict en scheduling) = 139.
    // + encuentro_grupos, encuentros y encuentro_inscripciones (fase 219, 2026-11-27, mig 0364, nacen strict en encuentros) = 142.
    // + community_consent_log (fase 219.1, 2026-11-30, mig 0367, nace strict en scheduling) = 143.
    // + encuentro_borradores (hotfix avisos de encuentros, 2026-12-03, mig 0374, nace strict en encuentros) = 144.
    // + aura_grants (Aura que da el gimnasio, 2026-12-08, mig 0381, nace strict en aura-gifts) = 145.
    // + share_pieces (fase 223, 2026-12-09, mig 0383, nace strict en share) = 146.
    // + invitation_link_opens e invitation_fallbacks (fase 224, 2026-12-10, mig 0385, nacen strict en referrals) = 148.
    // + olimpo_podiums (fase 226, 2026-12-11, mig 0387, nace strict en olimpo) = 149.
    // + absence_followups (ausentes del tab Inactivos, 2026-12-14, mig 0390, nace strict en absence-followups) = 150.
    // + camino_steps y camino_events (Tu camino nuevo, 2026-12-15, fase 228, mig 0392, nacen strict en camino) = 152.
    // + community_usage_days (medición de comunidad, 2026-12-21, fase 230, mig 0395, nace strict en community-usage) = 153.
    // + exercise_3d_reviews (revisión de ejercicios 3D, 2026-12-31, mig 0399, nace strict en exercises-3d) = 154.
    expect(
      report.gymOwnedChecked,
      `El verificador solo pudo mirar ${report.gymOwnedChecked} de las 154 tablas gym-owned ` +
        `(87 de la fase 167 + session_week_regime de la 159 + 3 de partners de la 179 ` +
        `+ 3 de comunicaciones de la 193 + staff_shifts de la 0223 + cash_counts de la 0226 ` +
        `+ 2 de renovaciones de la 0237 + trial_followups de la 0241 + invitations de la 0255 + 2 de novedades de la 0275 + sponsor_views de la 0279 + extra_blocks_completed de la 0286 + 10 de conquer de la 0290-0291 + 2 de conquer de la 0298-0299 + wellhub_conversions de la 0300 + signup_attributions de la 0272 + meta_capi_events y ad_spend_daily de la 0273 + search_console_stats de la 0274 + weekly_board_snapshots y weekly_board_leads de la 0319 + 5 de office de la 0320 + office_auto_topic_mutes de la 0321 + stretch_catalog y stretch_offers de la fase 213 mig 0340 + 3 de egresos de la 0331 + member_photos de la fase 214 mig 0346 + aura_gifts de la fase 215 mig 0349 + member_notifications de la fase 215 mig 0350 + community_list_opens de la fase 214 mig 0354 + encuentro_grupos, encuentros y encuentro_inscripciones de la fase 219 mig 0364 + community_consent_log de la fase 219.1 mig 0367 + encuentro_borradores de la mig 0374 + aura_grants de la mig 0381 + share_pieces de la fase 223 mig 0383 + invitation_link_opens e invitation_fallbacks de la fase 224 mig 0385 + olimpo_podiums de la fase 226 mig 0387+ absence_followups de la mig 0390 + camino_steps y camino_events de la fase 228 mig 0392 + community_usage_days de la fase 230 mig 0395 + exercise_3d_reviews de la mig 0399): faltan tablas en ` +
        `${report.database} y el resultado no es concluyente.`,
    ).toBe(154);
    expect(
      report.uniquesChecked,
      `El verificador evaluó ${report.uniquesChecked} uniques de tablas gym-owned. Tienen que ` +
        `ser al menos las 48 clasificadas en src/db/tenant-tables.ts (11 M8 + 37 allowlist): ` +
        `un número menor significa que la introspección no está viendo la base entera.`,
    ).toBeGreaterThanOrEqual(48);
  });
});
