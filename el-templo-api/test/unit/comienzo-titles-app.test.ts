/**
 * Los títulos de los capítulos de "Tu camino empieza acá" que ve el profe (API) tienen que ser los
 * mismos que ve el alumno (app). La API no puede importar de la app: `COMIENZO_STEP_TITLES`
 * (`comienzo/rules.ts`) es una copia de `COMIENZO_STEP_TEXTS` y este test lee el archivo de la app
 * por ruta relativa (raíz del monorepo; CI hace checkout completo) y compara, en orden.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { COMIENZO_STEP_TITLES } from "../../src/modules/comienzo/rules";

const APP_FILE = path.resolve(
  __dirname,
  "../../../el-templo-app/src/modules/guia/comienzo-content.ts",
);

/** Los `title` de `COMIENZO_STEP_TEXTS`, por número de capítulo. */
function appTitles(source: string): Map<number, string> {
  const start = source.indexOf("export const COMIENZO_STEP_TEXTS");
  expect(start).toBeGreaterThan(-1);
  const end = source.indexOf("\n}\n", start);
  expect(end).toBeGreaterThan(start);
  const block = source.slice(start, end);
  const titles = new Map<number, string>();
  for (const m of block.matchAll(/(\d+):\s*\{\s*title:\s*'([^']+)'/g)) {
    titles.set(Number(m[1]), m[2]);
  }
  return titles;
}

describe("títulos de los capítulos: API vs app", () => {
  it("los 7 de la API coinciden con COMIENZO_STEP_TEXTS de la app, en orden", () => {
    const fromApp = appTitles(readFileSync(APP_FILE, "utf8"));
    expect(fromApp.size).toBe(7);
    const ordered = [1, 2, 3, 4, 5, 6, 7].map((n) => fromApp.get(n));
    expect(COMIENZO_STEP_TITLES).toEqual(ordered);
  });
});
