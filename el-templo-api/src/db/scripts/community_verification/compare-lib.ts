/**
 * Fase 231 (plan 07) — comparador de la verificación independiente de Comunidad (P-07, T-03).
 *
 * Funciones puras, sin base de datos: armar la consulta, aplanar el JSON de
 * `/community/numbers` a `ruta -> número`, y compararlo con las filas que
 * devuelven las consultas SQL de esta carpeta.
 *
 * INDEPENDENCIA. Este archivo no importa nada de `src/modules/analytics`. Los
 * umbrales (10, 8 y 30) están escritos acá a propósito: si alguien cambia los del
 * módulo de definiciones sin avisar, la marca de la respuesta deja de coincidir
 * con la recalculada y aparece como diferencia.
 *
 * REGLA DE CLAVES. Cada consulta devuelve dos columnas, `clave` y `valor`. La
 * clave es la ruta del número en el JSON, con los elementos de una lista nombrados
 * por su `key` (por ejemplo `groups.items.gives.current.numerator`). Además:
 *  - `control.*`: chequeos de la propia consulta, deben dar 0.
 *  - `tam.<ruta de la fila>.<current|previous>.<group|rest>`: tamaños auxiliares
 *    que sirven para recalcular marcas y `few`. No se comparan con la respuesta.
 *  - un `pct` sin `pctExact` al lado no lo trae la consulta: se recalcula acá con
 *    el numerador y el denominador de la consulta.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

// ---------------------------------------------------------------------------
// Constantes
// ---------------------------------------------------------------------------

/** Carpeta de los archivos SQL (la de este archivo). */
export const VERIFICATION_DIR = __dirname;

/** Archivo con las CTE comunes que se inserta donde las consultas dicen `{{personas}}`. */
export const PERSONAS_FILE = "_personas.sql";

/** Las diez consultas numeradas: entre todas cubren cada número de la respuesta. */
export const VERIFICATION_FILES: readonly string[] = [
  "01_grupos.sql",
  "02_movimiento.sql",
  "03_a_un_paso.sql",
  "04_vuelta.sql",
  "05_rasgos.sql",
  "06_cortes.sql",
  "07_embudo_aura.sql",
  "08_embudo_lista.sql",
  "09_compartir.sql",
  "10_encuentros.sql",
];

/**
 * Bloques de la respuesta que todavía no tienen consulta. Desde el plan 08 está
 * vacía: un número sin consulta es siempre una diferencia. Si algún día se suma un
 * bloque a la respuesta, sus números aparecen como `no_query` hasta que tenga su
 * archivo, no pasan en silencio.
 */
export const PENDING_BLOCKS: readonly string[] = [];

/** Puntos de diferencia para "se sostiene" (D-08). Escrito acá a propósito. */
export const SUSTAINED_POINTS = 10;
/** Puntos en los cortes (P-10). Escrito acá a propósito. */
export const SUSTAINED_POINTS_CUTS = 8;
/** Tamaño mínimo de cada grupo que se compara (D-12). Escrito acá a propósito. */
export const MIN_GROUP = 30;

const COUNTRIES: readonly string[] = ["AR", "ES"];
const MAX_INT = 2147483647;
const EPSILON = 1e-9;

// ---------------------------------------------------------------------------
// Armar la consulta
// ---------------------------------------------------------------------------

export interface RenderParams {
  /** Lunes en que arranca la quincena elegida, `YYYY-MM-DD`. */
  start: string;
  /** Id de sede; 0 es todas las del país. */
  branchId: number;
  country: string;
  /**
   * Día de hoy `YYYY-MM-DD`: solo lo usa la consulta de encuentros, para saber si un
   * aviso tiene más de 90 días. Por omisión, el de Buenos Aires: la verificación se
   * corre enseguida de descargar el archivo.
   */
  today?: string;
}

function todayText(): string {
  return new Date().toLocaleDateString("sv-SE", {
    timeZone: "America/Argentina/Buenos_Aires",
  });
}

function isValidDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const [y, m, d] = text.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d
  );
}

/** Valida los tres datos que entran al SQL: ninguno puede traer nada más que lo esperado. */
function validateParams(params: RenderParams): void {
  if (typeof params.start !== "string" || !isValidDate(params.start)) {
    throw new Error(`renderSql: fecha inválida: ${String(params.start)}`);
  }
  if (
    typeof params.branchId !== "number" ||
    !Number.isInteger(params.branchId) ||
    params.branchId < 0 ||
    params.branchId > MAX_INT
  ) {
    throw new Error(`renderSql: sede inválida: ${String(params.branchId)}`);
  }
  if (
    typeof params.country !== "string" ||
    !COUNTRIES.includes(params.country)
  ) {
    throw new Error(`renderSql: país inválido: ${String(params.country)}`);
  }
  if (
    params.today !== undefined &&
    (typeof params.today !== "string" || !isValidDate(params.today))
  ) {
    throw new Error(`renderSql: día de hoy inválido: ${String(params.today)}`);
  }
}

function readSqlFile(dir: string, name: string): string {
  if (!/^[A-Za-z0-9_]+\.sql$/.test(name)) {
    throw new Error(`renderSql: nombre de archivo inválido: ${name}`);
  }
  return readFileSync(path.join(dir, name), "utf8");
}

function fill(text: string, params: RenderParams): string {
  return text
    .split("{{inicio}}")
    .join(params.start)
    .split("{{sede}}")
    .join(String(params.branchId))
    .split("{{pais}}")
    .join(params.country)
    .split("{{hoy}}")
    .join(params.today ?? todayText());
}

/**
 * Lee `name`, inserta las CTE comunes donde dice `{{personas}}` y reemplaza
 * `{{inicio}}`, `{{sede}}` (0 es todas), `{{pais}}` y `{{hoy}}`. Lanza si un dato no es
 * válido o si queda algún marcador sin reemplazar.
 */
export function renderSql(
  name: string,
  params: RenderParams,
  dir: string = VERIFICATION_DIR,
): string {
  validateParams(params);
  const body = readSqlFile(dir, name);
  const personas = readSqlFile(dir, PERSONAS_FILE);
  const text = fill(body.split("{{personas}}").join(personas), params);
  const left = text.match(/\{\{[^}]*\}\}/);
  if (left !== null) {
    throw new Error(
      `renderSql: marcador sin reemplazar en ${name}: ${left[0]}`,
    );
  }
  return text;
}

/** Solo las CTE comunes, con los datos ya puestos (para probarlas por separado). */
export function renderPersonas(
  params: RenderParams,
  dir: string = VERIFICATION_DIR,
): string {
  validateParams(params);
  return fill(readSqlFile(dir, PERSONAS_FILE), params);
}

// ---------------------------------------------------------------------------
// Leer lo que devuelve una consulta
// ---------------------------------------------------------------------------

export type NumberMap = Map<string, number>;

/**
 * Pasa filas `{ clave, valor }` a un mapa `clave -> número`. Una clave repetida o
 * un valor que no es número lanza: una consulta mal escrita no se compara.
 */
export function rowsToMap(
  rows: readonly { clave: unknown; valor: unknown }[],
): NumberMap {
  const map: NumberMap = new Map();
  for (const row of rows) {
    const key = String(row.clave);
    const value = Number(row.valor);
    if (
      row.valor === null ||
      row.valor === undefined ||
      !Number.isFinite(value)
    ) {
      throw new Error(`consulta: valor que no es número en ${key}`);
    }
    if (map.has(key)) throw new Error(`consulta: clave repetida: ${key}`);
    map.set(key, value);
  }
  return map;
}

/** Texto separado por tabuladores (la salida de `mysql --batch`) a mapa. La cabecera `clave valor` se saltea. */
export function parseTsv(text: string): NumberMap {
  const rows: { clave: string; valor: string }[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim() === "") continue;
    const cells = line.split("\t");
    if (cells.length !== 2) {
      throw new Error(`consulta: fila con ${cells.length} columnas: ${line}`);
    }
    if (rows.length === 0 && cells[0] === "clave" && cells[1] === "valor") {
      continue;
    }
    rows.push({ clave: cells[0], valor: cells[1] });
  }
  return rowsToMap(rows);
}

// ---------------------------------------------------------------------------
// Aplanar el JSON
// ---------------------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Nombre de un elemento de lista: su `key` si la tiene, si no su posición. */
function elementName(element: unknown, index: number): string {
  if (isRecord(element) && typeof element.key === "string") return element.key;
  return String(index);
}

function walk(
  value: unknown,
  pathText: string,
  visit: (path: string, value: unknown) => void,
): void {
  if (Array.isArray(value)) {
    const seen = new Set<string>();
    value.forEach((element, index) => {
      const name = elementName(element, index);
      if (seen.has(name)) {
        throw new Error(`respuesta: elemento repetido ${pathText}.${name}`);
      }
      seen.add(name);
      walk(element, `${pathText}.${name}`, visit);
    });
    return;
  }
  if (isRecord(value)) {
    for (const [key, child] of Object.entries(value)) {
      if (pathText === "" && key === "scope") continue;
      walk(child, pathText === "" ? key : `${pathText}.${key}`, visit);
    }
    return;
  }
  visit(pathText, value);
}

/**
 * Cada número de la respuesta con su ruta. Saltea `scope`, los textos y los null;
 * de los booleanos toma solo `worst` y `few` (1 o 0).
 */
export function flattenNumbers(json: unknown): NumberMap {
  const map: NumberMap = new Map();
  walk(json, "", (pathText, value) => {
    const last = pathText.slice(pathText.lastIndexOf(".") + 1);
    if (typeof value === "number") {
      map.set(pathText, value);
    } else if (
      typeof value === "boolean" &&
      (last === "worst" || last === "few")
    ) {
      map.set(pathText, value ? 1 : 0);
    }
  });
  return map;
}

/** `mark.code` de cada fila, con la ruta de la fila como clave (`traits.rows.x.mark`). */
export function flattenMarks(json: unknown): Map<string, string> {
  const marks = new Map<string, string>();
  walk(json, "", (pathText, value) => {
    if (pathText.endsWith(".mark.code") && typeof value === "string") {
      marks.set(pathText.slice(0, -".code".length), value);
    }
  });
  return marks;
}

// ---------------------------------------------------------------------------
// Comparar
// ---------------------------------------------------------------------------

export type DiffKind =
  | "value"
  | "no_query"
  | "no_number"
  | "control"
  | "mark"
  | "few"
  | "worst"
  | "sizes";

export interface Diff {
  kind: DiffKind;
  key: string;
  /** Lo que da la consulta (o lo recalculado), null si no hay. */
  expected: number | string | null;
  /** Lo que dice la respuesta, null si no hay. */
  actual: number | string | null;
  detail: string;
}

export interface CompareResult {
  diffs: Diff[];
  /** Números de la respuesta comparados contra la consulta, con los `pct` recalculados. */
  compared: number;
  /** Marcas, `few` y `worst` recalculados. */
  recalculated: number;
  /** Claves de la respuesta que quedaron declaradas como pendientes. */
  pending: string[];
  /** Filas `control.*` revisadas. */
  controls: number;
}

export interface CompareOptions {
  /** Bloques (primer tramo de la ruta) sin consulta todavía. Por omisión, `PENDING_BLOCKS`. */
  pending?: readonly string[];
  /** `mark.code` de la respuesta (de `flattenMarks`). */
  marks?: Map<string, string>;
}

/** Porcentaje entero, mitad hacia arriba, con aritmética entera. Denominador 0: null. */
export function roundedPct(
  numerator: number,
  denominator: number,
): number | null {
  if (denominator <= 0) return null;
  return Math.floor((200 * numerator + denominator) / (2 * denominator));
}

function sameNumber(a: number, b: number): boolean {
  return Math.abs(a - b) < EPSILON;
}

function parentOf(key: string): string {
  const cut = key.lastIndexOf(".");
  return cut === -1 ? "" : key.slice(0, cut);
}

function blockOf(key: string): string {
  const cut = key.indexOf(".");
  return cut === -1 ? key : key.slice(0, cut);
}

/** Hay alguna fila de la consulta en ese bloque (sin contar los chequeos y los tamaños). */
function queryCoversBlock(query: NumberMap, block: string): boolean {
  for (const key of query.keys()) {
    if (isAuxiliary(key)) continue;
    if (blockOf(key) === block) return true;
  }
  return false;
}

function isAuxiliary(key: string): boolean {
  return key.startsWith("tam.") || key.startsWith("control.");
}

/** Marca esperada de una fila, o un motivo si no se puede recalcular. */
function expectedMarkCode(
  row: string,
  query: NumberMap,
): { code: "sustained" | "not_sustained" | "few" } | { missing: string } {
  const periods = ["current", "previous"] as const;
  const sizes: number[] = [];
  for (const period of periods) {
    for (const side of ["group", "rest"] as const) {
      const size = query.get(`tam.${row}.${period}.${side}`);
      if (size === undefined) {
        return { missing: `tam.${row}.${period}.${side}` };
      }
      sizes.push(size);
    }
  }
  const differences: (number | undefined)[] = periods.map(
    (period) =>
      query.get(`${row}.${period}.difference`) ??
      query.get(`${row}.${period}.comparison.difference`),
  );
  const [current, previous] = differences;
  if (
    sizes.some((size) => size < MIN_GROUP) ||
    current === undefined ||
    previous === undefined
  ) {
    return { code: "few" };
  }
  const threshold = row.startsWith("cuts.")
    ? SUSTAINED_POINTS_CUTS
    : SUSTAINED_POINTS;
  const sameSign =
    (current > 0 && previous > 0) || (current < 0 && previous < 0);
  const enough =
    Math.abs(current) + EPSILON >= threshold &&
    Math.abs(previous) + EPSILON >= threshold;
  return { code: sameSign && enough ? "sustained" : "not_sustained" };
}

/**
 * Compara la respuesta aplanada con las filas de las consultas.
 *
 * Tres clases de diferencia sobre los números: valor distinto, número de la
 * respuesta sin consulta (salvo bloques pendientes) y consulta con un número que
 * la respuesta no tiene. Además recalcula `pct`, `mark.code`, `few` y `worst`, y
 * exige que toda fila `control.*` sea 0.
 */
export function compareNumbers(
  response: NumberMap,
  query: NumberMap,
  options: CompareOptions = {},
): CompareResult {
  const pendingBlocks = options.pending ?? PENDING_BLOCKS;
  const diffs: Diff[] = [];
  const pending: string[] = [];
  let compared = 0;
  let recalculated = 0;
  let controls = 0;

  // pct sin pctExact: lo recalcula el comparador con numerador y denominador de la consulta.
  const derivedPct = new Set<string>();
  for (const key of response.keys()) {
    if (!key.endsWith(".numerator")) continue;
    const base = parentOf(key);
    if (response.has(`${base}.pctExact`)) continue;
    derivedPct.add(`${base}.pct`);
  }
  // Un `pct` null no está en el mapa: se revisa por la base del numerador.
  for (const pctKey of derivedPct) {
    const base = parentOf(pctKey);
    const num = query.get(`${base}.numerator`);
    const den = query.get(`${base}.denominator`);
    if (num === undefined || den === undefined) {
      if (response.has(pctKey) && pendingBlocks.includes(blockOf(pctKey))) {
        pending.push(pctKey);
      }
      continue;
    }
    const want = roundedPct(num, den);
    const got = response.get(pctKey) ?? null;
    compared += 1;
    if (want !== got) {
      diffs.push({
        kind: "value",
        key: pctKey,
        expected: want,
        actual: got,
        detail: `pct recalculado con ${num} de ${den}`,
      });
    }
  }

  for (const [key, actual] of response) {
    if (derivedPct.has(key)) continue;
    const expected = query.get(key);
    if (expected === undefined) {
      // `worst` y `few` no los trae la consulta: se recalculan más abajo.
      if (key.endsWith(".worst") || key.endsWith(".few")) continue;
      if (pendingBlocks.includes(blockOf(key))) {
        pending.push(key);
      } else {
        diffs.push({
          kind: "no_query",
          key,
          expected: null,
          actual,
          detail: "número de la respuesta sin consulta",
        });
      }
      continue;
    }
    compared += 1;
    if (!sameNumber(expected, actual)) {
      diffs.push({
        kind: "value",
        key,
        expected,
        actual,
        detail: "valor distinto",
      });
    }
  }

  for (const [key, expected] of query) {
    if (key.startsWith("control.")) {
      controls += 1;
      if (expected !== 0) {
        diffs.push({
          kind: "control",
          key,
          expected: 0,
          actual: expected,
          detail: "chequeo de la consulta distinto de 0",
        });
      }
      continue;
    }
    if (isAuxiliary(key)) continue;
    if (!response.has(key) && !derivedPct.has(key)) {
      diffs.push({
        kind: "no_number",
        key,
        expected,
        actual: null,
        detail: "consulta con un número que la respuesta no tiene",
      });
    }
  }

  // few y mark.code: se recalculan con los tamaños y las diferencias de la consulta.
  const marks = options.marks ?? new Map<string, string>();
  // Un bloque pendiente que todavía no tiene consulta no se recalcula: se declara.
  const skipped = (key: string): boolean => {
    const block = blockOf(key);
    if (!pendingBlocks.includes(block) || queryCoversBlock(query, block)) {
      return false;
    }
    pending.push(key);
    return true;
  };
  for (const [markKey, actualCode] of marks) {
    if (skipped(markKey)) continue;
    const row = parentOf(markKey);
    const expected = expectedMarkCode(row, query);
    recalculated += 1;
    if ("missing" in expected) {
      diffs.push({
        kind: "sizes",
        key: markKey,
        expected: null,
        actual: actualCode,
        detail: `marca sin sus tamaños (falta ${expected.missing})`,
      });
    } else if (expected.code !== actualCode) {
      diffs.push({
        kind: "mark",
        key: markKey,
        expected: expected.code,
        actual: actualCode,
        detail: "marca distinta de la recalculada",
      });
    }
  }
  for (const [key, actual] of response) {
    if (!key.endsWith(".few")) continue;
    if (skipped(key)) continue;
    const row = parentOf(key);
    const expected = expectedMarkCode(row, query);
    recalculated += 1;
    if ("missing" in expected) {
      diffs.push({
        kind: "sizes",
        key,
        expected: null,
        actual,
        detail: `few sin sus tamaños (falta ${expected.missing})`,
      });
    } else if ((expected.code === "few" ? 1 : 0) !== actual) {
      diffs.push({
        kind: "few",
        key,
        expected: expected.code === "few" ? 1 : 0,
        actual,
        detail: "few distinto del recalculado",
      });
    }
  }

  // worst: el paso con mayor `lost` de su lista, el primero si empatan, ninguno si todos son 0.
  const worstByList = new Map<string, string[]>();
  for (const key of response.keys()) {
    if (!key.endsWith(".worst")) continue;
    if (skipped(key)) continue;
    const step = parentOf(key);
    const list = parentOf(step);
    worstByList.set(list, [...(worstByList.get(list) ?? []), step]);
  }
  for (const [list, steps] of worstByList) {
    let best: string | null = null;
    let bestLost = 0;
    for (const step of steps) {
      const lost = query.get(`${step}.lost`);
      if (lost !== undefined && lost > bestLost) {
        best = step;
        bestLost = lost;
      }
    }
    for (const step of steps) {
      const key = `${step}.worst`;
      const actual = response.get(key) ?? 0;
      const want = step === best ? 1 : 0;
      recalculated += 1;
      if (want !== actual) {
        diffs.push({
          kind: "worst",
          key,
          expected: want,
          actual,
          detail: `worst recalculado con los lost de la consulta en ${list}`,
        });
      }
    }
  }

  return { diffs, compared, recalculated, pending, controls };
}

/** Una línea por diferencia, para la salida del comparador y para el mensaje del test. */
export function formatDiff(diff: Diff): string {
  return `${diff.kind}\t${diff.key}\tconsulta=${String(diff.expected)}\trespuesta=${String(diff.actual)}\t${diff.detail}`;
}
