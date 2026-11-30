/**
 * Base PLANTILLA de los tests de integración.
 *
 * Antes cada corrida de vitest armaba la base de cada worker corriendo todas las
 * migraciones (~2.000 sentencias, de 3 a 7 minutos en local). Ahora:
 *
 *   1. `ensureTemplate()` arma UNA base plantilla (`eltemplo_test_tpl_<huella>`) con
 *      las migraciones y la siembra de siempre, y la deja marcada como lista.
 *      La huella sale del nombre y el contenido de cada migración más este
 *      archivo (la siembra vive acá): si cambia algo, la plantilla se rearma.
 *   2. `cloneTemplate()` copia la plantilla a la base del worker, tabla por tabla
 *      (`SHOW CREATE TABLE` + `INSERT ... SELECT`), en segundos.
 *
 * La base de cada corrida sigue siendo nueva: `test/setup-global.ts` borra las
 * `eltemplo_test_*` al empezar, igual que antes. Lo único que se reusa entre
 * corridas es la plantilla, que ningún test toca.
 *
 * `TEST_DB_FRESH=1` borra también las plantillas y obliga a rearmar.
 * CI no cambia de comportamiento: arranca con un MySQL vacío, arma la plantilla
 * una vez por máquina y los workers la copian.
 */

import dotenv from "dotenv";
import mysql from "mysql2/promise";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import argon2 from "argon2";

dotenv.config({ path: path.resolve(__dirname, "../.env.development") });
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const DB_HOST = process.env.DB_HOST || "localhost";
const DB_PORT = Number(process.env.DB_PORT) || 3306;
const DB_USER = process.env.DB_USER || "root";
const DB_PASSWORD = process.env.DB_PASSWORD || "";

const MIGRATIONS_DIR = path.resolve(__dirname, "..", "src", "db", "migrations");

/**
 * Prefijo de las plantillas. TIENE que empezar con `eltemplo_test`: varias
 * migraciones se saltean datos con `DATABASE() NOT REGEXP '^eltemplo_test'`
 * (p. ej. la 0126 no crea cuentas de staff para que `admin@test.com` quede en
 * id 2, que muchos tests usan fijo). Con otro nombre la plantilla recibía esos
 * datos y los tests fallaban (CI de staging, 2026-11-30). La limpieza de cada
 * corrida (`test/setup-global.ts`) excluye este prefijo.
 */
export const TEMPLATE_PREFIX = "eltemplo_test_tpl_";
/** Patrón LIKE del prefijo, con los `_` escapados (en LIKE `_` es comodín). */
export const TEMPLATE_LIKE = "eltemplo\\_test\\_tpl\\_%";
/** Tabla que marca una plantilla terminada. Una plantilla sin ella quedó a medias y se rearma. */
const READY_TABLE = "_template_ready";
/** Cuántas plantillas se guardan (una por combinación de migraciones: ramas o worktrees distintos). */
const TEMPLATES_TO_KEEP = 3;
/** Candado de MySQL para que dos procesos no armen la misma plantilla a la vez. */
const BUILD_LOCK = "eltemplo_tpl_build";

type Row = Record<string, unknown>;

function connect(database?: string): Promise<mysql.Connection> {
  return mysql.createConnection({
    host: DB_HOST,
    port: DB_PORT,
    user: DB_USER,
    password: DB_PASSWORD,
    database,
    multipleStatements: true,
  });
}

function migrationFiles(): string[] {
  return fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();
}

/** Huella de lo que define la plantilla: cada migración (nombre y contenido) y este archivo. */
export function templateFingerprint(): string {
  const hash = crypto.createHash("sha256");
  for (const file of migrationFiles()) {
    hash.update(file);
    hash.update("\0");
    hash.update(fs.readFileSync(path.join(MIGRATIONS_DIR, file)));
    hash.update("\0");
  }
  hash.update(fs.readFileSync(__filename));
  return hash.digest("hex").slice(0, 16);
}

export function templateDbName(fingerprint = templateFingerprint()): string {
  return `${TEMPLATE_PREFIX}${fingerprint}`;
}

/**
 * El Templo. Mismo valor que la constante `TENANT_TEMPLO` del fixture del
 * gimnasio 2 (vive en `test/fixtures/`), declarado acá y no importado a
 * propósito: ese fixture importa `test/helpers.ts`, que importa `buildApp` — y
 * este archivo lo cargan `test/setup.ts` y `test/setup-global.ts` ANTES de que
 * exista una app. Traer la cadena entera del app a `setupFiles` por una
 * constante numérica sería peor que repetirla.
 *
 * OJO AL EDITAR: el Test 13 de la bateria iso-02 de tenancy prueba que la
 * siembra del gimnasio 2 es OPT-IN por archivo y no esta enchufada a este setup
 * global, y lo prueba buscando TRES marcas por SUBSTRING en `test/setup.ts` (el
 * nombre del modulo del fixture, el de su funcion de siembra y el de su
 * constante de tenant). El gate no distingue codigo de comentario: escribir
 * cualquiera de las tres aca —aunque sea para explicar por que NO se usan— lo
 * pone en rojo. Paso entre el 172-13 y el 172-16. Esta siembra vive acá desde
 * que existe la plantilla, y el gate sigue leyendo solo `setup.ts`: la regla vale
 * igual para este archivo (nada del gimnasio 2 en la siembra global), aunque
 * acá nadie la vigile.
 *
 * Existe para que los seeds de `cash_registers` de abajo nombren el gimnasio en
 * vez de dejar un `1` mágico o —peor— caer en el DEFAULT de la columna (T-168-15).
 */
const TENANT_TEMPLO = 1;

async function seedTestData(conn: mysql.Connection): Promise<void> {
  // Migrations may have already inserted some of these rows (e.g. Templo
  // Online branch is seeded by a later data migration). Use INSERT IGNORE
  // to keep the seed idempotent across migration drift.
  await conn.query(
    "INSERT IGNORE INTO branches (name, code) VALUES ('Test Branch', 'TEST')",
  );
  await conn.query(
    "INSERT IGNORE INTO branches (name, code, is_virtual) VALUES ('Templo Online', 'ONLINE', true)",
  );
  await conn.query(
    "INSERT IGNORE INTO spom_config (id, current_week) VALUES (1, 1)",
  );
  const hash = await argon2.hash("adminpass123");
  // Pin to the oldest Test Branch so the FK resolves even if other seed
  // branches were inserted by migrations first.
  const [branchRows] = (await conn.query(
    "SELECT id FROM branches WHERE code = 'TEST' LIMIT 1",
  )) as unknown as [Array<{ id: number }>];
  const testBranchId = branchRows[0]?.id ?? 1;
  // Fase 173 (ADO-02): `tenant_id` EXPLÍCITO en el INSERT en vez de confiar en
  // el DEFAULT 1 de la columna. `users` es una de las 8 tablas que esta fase
  // vuelve strict: el admin canónico de la suite es y va a ser siempre El
  // Templo, pero dejarlo en el DEFAULT deja esa decisión implícita justo en la
  // tabla que se vuelve strict (mismo riesgo, T-168-15, que ya mordió a
  // `cash_registers` acá abajo en la fase 172 — este INSERT usa una conexión
  // mysql2 propia, no `app.dbPool`, así que el sentinel no lo ve, pero el
  // riesgo real de estampar en el gimnasio equivocado no depende de que haya
  // un vigilante mirando).
  await conn.query(
    "INSERT IGNORE INTO users (email, password_hash, first_name, last_name, role, branch_id, level, tenant_id) VALUES ('admin@test.com', ?, 'Test', 'Admin', 'owner', ?, 'spartan', ?)",
    [hash, testBranchId, TENANT_TEMPLO],
  );

  // Phase 138: cash_registers. The migration 0154 seed is SELECT-driven off
  // the branches that exist AT MIGRATION TIME, but the test branches (TEST,
  // ONLINE) are inserted AFTER migrations run, so no efectivo caja exists for
  // them. Seed cajas here (post-branch-insert) so TransactionService.create()'s
  // resolver (which throws "No existe caja efectivo ..." when absent) resolves
  // for every non-virtual branch the suite uses. Mirrors the migration's seed:
  // 1 efectivo per active non-virtual branch (currency from country) + 1
  // efectivo central + banco ARS + banco EUR. Idempotent via INSERT IGNORE on
  // a UNIQUE-free table — guard each insert with a NOT EXISTS probe.
  // NOTE: unlike the production migration seed (which restricts to active,
  // non-virtual branches), the test seed covers EVERY branch that exists at
  // seed time — the suite freely assigns plans/charges against any branch
  // (including the inactive PARK fixture and the virtual ONLINE branch), and
  // the resolver hard-throws when a cash payment hits a branch with no efectivo
  // caja. Seeding all branches keeps existing create()-path tests green.
  //
  // Fase 172 (ADO-01): los cuatro seeds nombran `tenant_id` EXPLÍCITAMENTE y sus
  // sondas `NOT EXISTS` filtran por gimnasio. Dos motivos, y el segundo es el que
  // importa:
  //   1. El del gimnasio: sin la columna, la caja cae en el DEFAULT 1 de la tabla
  //      y "funciona" hasta que exista una sede de otro gimnasio a esta altura
  //      (T-168-15). El de cada sede sale de `b.tenant_id`, no de un literal.
  //   2. El de la sonda: sin `cr.tenant_id` en el NOT EXISTS, la caja del
  //      gimnasio 2 de una corrida anterior haría creer que la de El Templo ya
  //      existe, y el seed se saltearía en silencio.
  // Ojo con la asimetría: estas queries van por una conexión mysql2 PROPIA de
  // este archivo, no por `app.dbPool`, así que el sentinel de la fase 170 NO las
  // ve y nunca habrían hecho throw. Se migran igual porque el riesgo real (una
  // caja estampada en el gimnasio equivocado) no depende de que haya un vigilante
  // mirando.
  await conn.query(
    `INSERT INTO cash_registers (tenant_id, name, type, branch_id, currency, opening_balance, cutoff_date, is_active)
       SELECT b.tenant_id, CONCAT('Efectivo ', b.name), 'efectivo', b.id,
              CASE WHEN b.country = 'ES' THEN 'EUR' ELSE 'ARS' END,
              0, '2020-01-01', true
         FROM branches b
        WHERE NOT EXISTS (
            SELECT 1 FROM cash_registers cr
             WHERE cr.tenant_id = b.tenant_id
               AND cr.type = 'efectivo' AND cr.branch_id = b.id
          )`,
  );
  await conn.query(
    `INSERT INTO cash_registers (tenant_id, name, type, branch_id, currency, opening_balance, cutoff_date, is_active)
       SELECT ${TENANT_TEMPLO}, 'Efectivo Central', 'efectivo', NULL, 'ARS', 0, '2020-01-01', true
        WHERE NOT EXISTS (
          SELECT 1 FROM cash_registers cr
           WHERE cr.tenant_id = ${TENANT_TEMPLO}
             AND cr.type = 'efectivo' AND cr.branch_id IS NULL AND cr.currency = 'ARS'
        )`,
  );
  await conn.query(
    `INSERT INTO cash_registers (tenant_id, name, type, branch_id, currency, opening_balance, cutoff_date, is_active)
       SELECT ${TENANT_TEMPLO}, 'Banco ARS', 'banco', NULL, 'ARS', 0, '2020-01-01', true
        WHERE NOT EXISTS (
          SELECT 1 FROM cash_registers cr
           WHERE cr.tenant_id = ${TENANT_TEMPLO}
             AND cr.type = 'banco' AND cr.currency = 'ARS'
        )`,
  );
  await conn.query(
    `INSERT INTO cash_registers (tenant_id, name, type, branch_id, currency, opening_balance, cutoff_date, is_active)
       SELECT ${TENANT_TEMPLO}, 'Banco EUR', 'banco', NULL, 'EUR', 0, '2020-01-01', true
        WHERE NOT EXISTS (
          SELECT 1 FROM cash_registers cr
           WHERE cr.tenant_id = ${TENANT_TEMPLO}
             AND cr.type = 'banco' AND cr.currency = 'EUR'
        )`,
  );
}

/**
 * Corre las migraciones commiteadas con FK checks apagados, igual que el runner.
 *
 * The _migrations table (and the hand-written .sql files under
 * src/db/migrations) is the single source of truth, including for tests
 * (per CLAUDE.md). Data-only migrations that reference seed rows missing
 * from a fresh test DB are tolerated below; the post-migration
 * seedTestData() installs the rows the test suite actually uses.
 */
async function applyMigrations(conn: mysql.Connection): Promise<void> {
  const migrationsDir = MIGRATIONS_DIR;
  await conn.query("SET FOREIGN_KEY_CHECKS=0");
  await conn.query(`
    CREATE TABLE IF NOT EXISTS _migrations (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(255) NOT NULL UNIQUE,
      applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  for (const file of migrationFiles()) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), "utf-8");
    let statements: string[];
    if (sql.includes("--> statement-breakpoint")) {
      statements = sql
        .split("--> statement-breakpoint")
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
    } else {
      statements = sql
        .split(";")
        .map((s) =>
          s
            .split("\n")
            .filter((line) => !line.trimStart().startsWith("--"))
            .join("\n")
            .trim(),
        )
        .filter((s) => s.length > 0);
    }
    for (const stmt of statements) {
      try {
        await conn.execute(stmt);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        const tolerated =
          msg.includes("Duplicate") ||
          msg.includes("already exists") ||
          msg.includes("Can't DROP") ||
          msg.includes("foreign key constraint fails") ||
          msg.includes("Unknown column") ||
          msg.includes("Table") ||
          msg.includes("Cannot add or update") ||
          msg.includes("doesn't exist");
        if (!tolerated) throw err;
      }
    }
    try {
      await conn.execute("INSERT INTO _migrations (name) VALUES (?)", [file]);
    } catch {
      /* idempotent */
    }
  }

  await conn.query("SET FOREIGN_KEY_CHECKS=1");
}

async function isReady(conn: mysql.Connection, name: string): Promise<boolean> {
  const [rows] = (await conn.query(
    "SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?",
    [name, READY_TABLE],
  )) as unknown as [Row[]];
  return rows.length > 0;
}

/** Borra las plantillas viejas o a medias y se queda con las más nuevas (la actual siempre queda). */
async function pruneTemplates(
  conn: mysql.Connection,
  keep: string,
): Promise<void> {
  const [rows] = (await conn.query(
    "SELECT SCHEMA_NAME AS name FROM information_schema.SCHEMATA WHERE SCHEMA_NAME LIKE ?",
    [TEMPLATE_LIKE],
  )) as unknown as [Array<{ name: string }>];
  const ready: Array<{ name: string; builtAt: number }> = [];
  for (const { name } of rows) {
    if (name === keep) continue;
    if (!(await isReady(conn, name))) {
      await conn.query(`DROP DATABASE IF EXISTS \`${name}\``);
      continue;
    }
    const [marks] = (await conn.query(
      `SELECT UNIX_TIMESTAMP(built_at) AS t FROM \`${name}\`.\`${READY_TABLE}\` LIMIT 1`,
    )) as unknown as [Array<{ t: number | string | null }>];
    ready.push({ name, builtAt: Number(marks[0]?.t ?? 0) });
  }
  ready.sort((a, b) => b.builtAt - a.builtAt);
  for (const old of ready.slice(TEMPLATES_TO_KEEP - 1)) {
    await conn.query(`DROP DATABASE IF EXISTS \`${old.name}\``);
  }
}

/** Borra todas las plantillas (`TEST_DB_FRESH=1`). */
export async function dropAllTemplates(): Promise<void> {
  const conn = await connect();
  try {
    const [rows] = (await conn.query(
      "SELECT SCHEMA_NAME AS name FROM information_schema.SCHEMATA WHERE SCHEMA_NAME LIKE ?",
      [TEMPLATE_LIKE],
    )) as unknown as [Array<{ name: string }>];
    for (const { name } of rows) {
      await conn.query(`DROP DATABASE IF EXISTS \`${name}\``);
    }
  } finally {
    await conn.end();
  }
}

/**
 * Devuelve el nombre de la plantilla lista para las migraciones de hoy y la arma
 * si no existe. Seguro con varios procesos: arma uno solo, los demás esperan.
 */
export async function ensureTemplate(): Promise<string> {
  const name = templateDbName();
  const conn = await connect();
  try {
    const [lock] = (await conn.query("SELECT GET_LOCK(?, 900) AS ok", [
      BUILD_LOCK,
    ])) as unknown as [Array<{ ok: number | null }>];
    if (lock[0]?.ok !== 1) {
      throw new Error(
        `No se pudo tomar el candado ${BUILD_LOCK} para armar la plantilla de tests`,
      );
    }
    try {
      if (!(await isReady(conn, name))) {
        await conn.query(`DROP DATABASE IF EXISTS \`${name}\``);
        await conn.query(`CREATE DATABASE \`${name}\``);
        const tpl = await connect(name);
        try {
          await applyMigrations(tpl);
          await seedTestData(tpl);
          // Última sentencia: recién acá la plantilla cuenta como lista.
          await tpl.query(
            `CREATE TABLE \`${READY_TABLE}\` (built_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
          );
          await tpl.query(`INSERT INTO \`${READY_TABLE}\` () VALUES ()`);
        } finally {
          await tpl.end();
        }
      }
      await pruneTemplates(conn, name);
    } finally {
      await conn.query("SELECT RELEASE_LOCK(?)", [BUILD_LOCK]);
    }
  } finally {
    await conn.end();
  }
  return name;
}

/** Copia una tabla: estructura (con claves foráneas, índices y AUTO_INCREMENT) y datos. */
async function cloneTable(
  conn: mysql.Connection,
  template: string,
  name: string,
): Promise<void> {
  const [created] = (await conn.query(
    `SHOW CREATE TABLE \`${template}\`.\`${name}\``,
  )) as unknown as [Row[]];
  const ddl = created[0]?.["Create Table"];
  if (typeof ddl !== "string") {
    throw new Error(
      `SHOW CREATE TABLE no devolvió la tabla ${template}.${name}`,
    );
  }
  await conn.query(ddl);
  // Las columnas generadas no se insertan: MySQL las recalcula.
  const [cols] = (await conn.query(
    `SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND EXTRA NOT LIKE '%GENERATED%'
      ORDER BY ORDINAL_POSITION`,
    [template, name],
  )) as unknown as [Array<{ name: string }>];
  const list = cols.map((c) => `\`${c.name}\``).join(", ");
  await conn.query(
    `INSERT INTO \`${name}\` (${list}) SELECT ${list} FROM \`${template}\`.\`${name}\``,
  );
}

/**
 * Copia la plantilla a `target` (que tiene que existir y estar vacía), de a una
 * tabla. Con las claves foráneas apagadas, el orden no importa. En paralelo es
 * MÁS lento: los CREATE con claves foráneas cruzadas chocan en el diccionario
 * de MySQL (deadlocks), medido el 2026-11-30.
 */
export async function cloneTemplate(
  template: string,
  target: string,
): Promise<void> {
  const conn = await connect(target);
  try {
    await conn.query("SET FOREIGN_KEY_CHECKS=0");
    const [tables] = (await conn.query(
      `SELECT TABLE_NAME AS name FROM information_schema.TABLES
        WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE' AND TABLE_NAME <> ?
        ORDER BY TABLE_NAME`,
      [template, READY_TABLE],
    )) as unknown as [Array<{ name: string }>];
    for (const { name } of tables) {
      await cloneTable(conn, template, name);
    }
    await conn.query("SET FOREIGN_KEY_CHECKS=1");
  } finally {
    await conn.end();
  }
}
