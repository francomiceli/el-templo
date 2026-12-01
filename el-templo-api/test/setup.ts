/**
 * Vitest setupFiles: per-worker test DB provisioning.
 *
 * Each vitest worker (process) gets its own database (eltemplo_test_<POOL_ID>)
 * so workers never share state. Within a worker, the DB is created exactly
 * once (cached promise) regardless of how many test files run there.
 *
 * Cross-run cleanup of stale per-worker DBs is handled by globalSetup
 * (test/setup-global.ts), which runs once in the main process before workers
 * spawn. The DB is not migrated here: it is copied from the template that
 * globalSetup builds once (test/db-template.ts).
 */

import dotenv from "dotenv";
import mysql from "mysql2/promise";
import path from "path";
import { beforeAll } from "vitest";
import { cloneTemplate, ensureTemplate } from "./db-template";

dotenv.config({ path: path.resolve(__dirname, "../.env.development") });
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const DB_HOST = process.env.DB_HOST || "localhost";
const DB_PORT = Number(process.env.DB_PORT) || 3306;
const DB_USER = process.env.DB_USER || "root";
const DB_PASSWORD = process.env.DB_PASSWORD || "";

// VITEST_POOL_ID is "1", "2", ... when fileParallelism is on. Falls back to
// "1" for single-worker mode so the DB name is always deterministic.
const POOL_ID = process.env.VITEST_POOL_ID || "1";
const TEST_DB = `eltemplo_test_${POOL_ID}`;

// Override DB_NAME so buildApp's database plugin connects to the per-worker DB.
// This must happen at module load time (top-level), before any test code
// constructs a Fastify app.
process.env.DB_NAME = TEST_DB;

async function provisionWorkerDB(): Promise<void> {
  // Connect without database. With pool: 'forks' + isolate: true (default),
  // each test file runs in a fresh process, so the in-memory provisionPromise
  // cache resets between files. We rely instead on the DB itself as the cache
  // key: globalSetup drops all eltemplo_test_* DBs at the start of every run,
  // so if our worker's DB already exists, an earlier file on this fork did
  // the provisioning and we can reuse it.
  const rootConn = await mysql.createConnection({
    host: DB_HOST,
    port: DB_PORT,
    user: DB_USER,
    password: DB_PASSWORD,
    multipleStatements: true,
  });

  const [existing] = (await rootConn.query(
    `SELECT SCHEMA_NAME AS name FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = ?`,
    [TEST_DB],
  )) as unknown as [Array<{ name: string }>];
  if (existing.length > 0) {
    await rootConn.end();
    return;
  }

  await rootConn.execute(`CREATE DATABASE \`${TEST_DB}\``);
  await rootConn.end();

  // La estructura y los datos salen de la plantilla (test/db-template.ts):
  // se arma una vez con las migraciones y la siembra, y acá se copia.
  const template = await ensureTemplate();
  await cloneTemplate(template, TEST_DB);
}

// Cache the provisioning promise at module level so it runs exactly once per
// worker, regardless of how many test files import this setup.
let provisionPromise: Promise<void> | null = null;

beforeAll(async () => {
  if (!provisionPromise) {
    provisionPromise = provisionWorkerDB();
  }
  await provisionPromise;
});
