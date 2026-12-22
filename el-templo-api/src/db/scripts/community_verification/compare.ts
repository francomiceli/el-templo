/**
 * Fase 231 (plan 07) — comparador de línea de comandos de la verificación independiente (T-03).
 *
 * Uso:
 *   tsx src/db/scripts/community_verification/compare.ts --json <archivo> --runner <programa>
 *
 *  - `--json`: el archivo que baja "Descargar números" en la pantalla (el mismo JSON
 *    de `/community/numbers`). De ahí salen la quincena, la sede y el país.
 *  - `--runner`: un programa que recibe la ruta de un archivo SQL y `--batch`, corre
 *    ese archivo con un usuario de SOLO LECTURA y escribe en la salida estándar las
 *    filas `clave` y `valor` separadas por tabulador (la salida de `mysql --batch`).
 *    Ese programa NO vive en el repo: lo arma quien corre la verificación contra
 *    producción, por el canal de solo lectura. Acá no hay host, usuario ni claves.
 *
 * Salida: 0 sin diferencias, 1 con diferencias, 2 por uso o conexión.
 * Una línea por diferencia y un resumen con cuántos números se compararon.
 */
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { readFileSync } from "node:fs";
import {
  compareNumbers,
  flattenMarks,
  flattenNumbers,
  formatDiff,
  parseTsv,
  renderSql,
  VERIFICATION_FILES,
  type CompareResult,
  type NumberMap,
  type RenderParams,
} from "./compare-lib";

const execFileAsync = promisify(execFile);

/** Quincena, sede y país que pidió la respuesta. */
export function paramsFromResponse(json: unknown): RenderParams {
  const record = json as {
    quincena?: { start?: unknown };
    scope?: { branchId?: unknown; country?: unknown };
  };
  const start = record.quincena?.start;
  const branchId = record.scope?.branchId ?? 0;
  const country = record.scope?.country;
  if (typeof start !== "string") {
    throw new Error("el JSON no trae quincena.start");
  }
  if (typeof branchId !== "number") {
    throw new Error("el JSON trae un scope.branchId que no es número");
  }
  // Con una sede elegida el país no se usa en las consultas: alcanza con uno válido.
  const resolved =
    typeof country === "string" ? country : branchId > 0 ? "AR" : "";
  return { start, branchId, country: resolved };
}

/**
 * Arma cada consulta, la corre con `runSql` y compara todo contra la respuesta.
 * `runSql` devuelve las filas `clave` y `valor` de la consulta ya armada.
 */
export async function verifyResponse(
  json: unknown,
  runSql: (sql: string, file: string) => Promise<NumberMap>,
): Promise<CompareResult> {
  const params = paramsFromResponse(json);
  const query: NumberMap = new Map();
  for (const file of VERIFICATION_FILES) {
    const rows = await runSql(renderSql(file, params), file);
    for (const [key, value] of rows) {
      const before = query.get(key);
      if (before !== undefined) {
        // Los chequeos control.* se repiten en cada archivo: vale el peor valor.
        if (!key.startsWith("control.")) {
          throw new Error(`la clave ${key} la traen dos consultas`);
        }
        query.set(key, Math.max(before, value));
        continue;
      }
      query.set(key, value);
    }
  }
  return compareNumbers(flattenNumbers(json), query, {
    marks: flattenMarks(json),
  });
}

/** Corre cada consulta con el programa de solo lectura: `execFile`, sin shell. */
export function runnerFor(
  program: string,
): (sql: string) => Promise<NumberMap> {
  return async (sql: string) => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "comunidad-verif-"));
    try {
      const file = path.join(dir, "consulta.sql");
      await writeFile(file, sql, { mode: 0o600 });
      const { stdout } = await execFileAsync(program, [file, "--batch"], {
        maxBuffer: 16 * 1024 * 1024,
      });
      return parseTsv(stdout);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  };
}

function argument(args: readonly string[], name: string): string | null {
  const at = args.indexOf(name);
  if (at === -1 || at === args.length - 1) return null;
  return args[at + 1];
}

export function summary(result: CompareResult): string {
  const pending =
    result.pending.length === 0
      ? "ninguno"
      : `${result.pending.length} sin consulta todavía`;
  return `Comparados ${result.compared} números, recalculados ${result.recalculated} (marcas, few y worst), controles ${result.controls}. Pendientes: ${pending}. Diferencias: ${result.diffs.length}.`;
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  const jsonFile = argument(args, "--json");
  const runner = argument(args, "--runner");
  if (jsonFile === null || runner === null) {
    process.stderr.write(
      "Uso: compare.ts --json <archivo descargado> --runner <programa>\n",
    );
    return 2;
  }
  let json: unknown;
  try {
    json = JSON.parse(readFileSync(jsonFile, "utf8"));
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    process.stderr.write(`No se pudo leer el JSON: ${message}\n`);
    return 2;
  }
  let result: CompareResult;
  try {
    const run = runnerFor(runner);
    result = await verifyResponse(json, (sql) => run(sql));
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    process.stderr.write(`No se pudo correr la verificación: ${message}\n`);
    return 2;
  }
  for (const diff of result.diffs) {
    process.stdout.write(`${formatDiff(diff)}\n`);
  }
  const perBlock = new Map<string, number>();
  for (const key of result.pending) {
    const block = key.split(".")[0];
    perBlock.set(block, (perBlock.get(block) ?? 0) + 1);
  }
  for (const [block, count] of perBlock) {
    process.stdout.write(
      `pendiente\t${block}\t${count} números sin consulta\n`,
    );
  }
  process.stdout.write(`${summary(result)}\n`);
  return result.diffs.length === 0 ? 0 : 1;
}

if (require.main === module) {
  main()
    .then((code) => {
      process.exit(code);
    })
    .catch((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      process.stderr.write(`compare fallo: ${message}\n`);
      process.exit(2);
    });
}
