/**
 * Gate de importaciones de los módulos livianos de hazañas (fase 226, plan 03).
 *
 * POR QUÉ: `olimpo-podiums.ts` (el paso del tick que cierra los podios) llega a
 * `olimpo-push` → notificaciones → comunicaciones → `prompt-service` → `share`. Si un
 * módulo liviano de hazañas importa algo de esa cadena, directa o transitivamente, se
 * cierra un ciclo de importaciones que en CommonJS NO da error: deja funciones en
 * `undefined` y los podios sin guardar, en silencio. Este test recorre las
 * importaciones de valor de forma transitiva y falla si aparece una prohibida.
 *
 * Corre local (sin base). Si falla, el error está en tu importación, no en el test.
 * Lo extienden los planes 05, 07 y 08 sumando archivos a `LIGHT_ENTRIES` y `SHARE_ENTRIES`.
 */

import { describe, it, expect, afterAll } from "vitest";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";

const SRC = resolve(__dirname, "../../src");

/** Módulos livianos: su cierre no puede tocar nada de `FORBIDDEN_FOR_LIGHT`. */
const LIGHT_ENTRIES: readonly string[] = [
  "modules/aura/olimpo-podium-store.ts",
  "modules/aura/olimpo-podium-rules.ts",
  "modules/share/achievement-launch.ts",
  "modules/share/achievement-rules.ts",
  "modules/share/achievement-summary.ts",
  // Fase 227 (plan 01): el grupo de prueba de compartir
  "modules/share/access.ts",
  // Fase 227 (plan 04): las reglas y lecturas del último período cerrado
  "modules/share/period-rules.ts",
  "modules/share/period-summary.ts",
  "modules/share/period-piece-state.ts",
  // 2026-12-15: la espera de la clase del día para el aviso de «Mi semana»
  "modules/share/period-class-wait.ts",
  // Fase 227 (plan 06): la vista de la última semana y el último mes para Ágora
  "modules/share/period-view.ts",
  // Fase 227 (plan 07): el orden y el recorte de la tanda de avisos
  "modules/share/splash-order.ts",
];

/** Los módulos de hazañas del módulo `share` (los llenan los planes 07 y 08). */
const SHARE_ENTRIES: readonly string[] = [
  "modules/share/achievement-piece.ts",
  "modules/share/achievement-splash.ts",
  // Fase 227 (plan 05): las piezas de semana y mes
  "modules/share/period-piece.ts",
  // Fase 227 (plan 08): el aviso de «Mi semana» y «Mi mes»
  "modules/share/period-splash.ts",
];

/** Reglas de ruta (relativas a `src/`) que ningún módulo liviano puede alcanzar. */
const FORBIDDEN_FOR_SHARE: ReadonlyArray<{
  name: string;
  matches: (path: string) => boolean;
}> = [
  {
    name: "aura/olimpo-push",
    matches: (p) => p === "modules/aura/olimpo-push.ts",
  },
  {
    name: "aura/olimpo-service",
    matches: (p) => p === "modules/aura/olimpo-service.ts",
  },
  {
    name: "aura/olimpo-podiums",
    matches: (p) => p === "modules/aura/olimpo-podiums.ts",
  },
  {
    name: "notifications/",
    matches: (p) => p.startsWith("modules/notifications/"),
  },
  {
    name: "communications/",
    matches: (p) => p.startsWith("modules/communications/"),
  },
  {
    name: "prompt-service",
    matches: (p) => /(^|\/)prompt-service\.ts$/.test(p),
  },
  {
    name: "members/photo-reencode (trae sharp)",
    matches: (p) => p === "modules/members/photo-reencode.ts",
  },
];

const FORBIDDEN_FOR_LIGHT = [
  ...FORBIDDEN_FOR_SHARE,
  {
    name: "share/service",
    matches: (p: string) => p === "modules/share/service.ts",
  },
  {
    name: "share/piece-kinds",
    matches: (p: string) => p === "modules/share/piece-kinds.ts",
  },
  {
    name: "share/splash-providers",
    matches: (p: string) => p === "modules/share/splash-providers.ts",
  },
];

function stripComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

/** ¿Todos los especificadores de `{ ... }` son `type X`? Entonces no es un import de valor. */
function isTypeOnlyClause(clause: string): boolean {
  const trimmed = clause.trim();
  if (/^type\s/.test(trimmed)) return true;
  const brace = trimmed.match(/^\{([\s\S]*)\}$/);
  if (!brace) return false;
  const specs = brace[1]
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s !== "");
  return specs.length > 0 && specs.every((s) => /^type\s/.test(s));
}

/** Los destinos RELATIVOS de las importaciones de valor de un archivo. */
function valueImportsOf(text: string): string[] {
  const code = stripComments(text);
  const found: string[] = [];

  // import "x"  (efecto lateral)
  for (const m of code.matchAll(/^import\s+["']([^"']+)["']/gm)) {
    found.push(m[1]);
  }
  // import <cláusula> from "x"  y  export <cláusula> from "x"
  for (const m of code.matchAll(
    /^(?:import|export)\s+([^;"']*?)\s+from\s+["']([^"']+)["']/gm,
  )) {
    if (isTypeOnlyClause(m[1])) continue;
    found.push(m[2]);
  }
  // import("x") dinámico: también carga el módulo en tiempo de ejecución.
  for (const m of code.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)) {
    found.push(m[1]);
  }
  return found.filter((spec) => spec.startsWith("."));
}

function resolveImport(fromFile: string, spec: string): string | null {
  const base = resolve(dirname(fromFile), spec);
  for (const candidate of [`${base}.ts`, join(base, "index.ts")]) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

/** Cierre transitivo de importaciones de valor: rutas relativas a `root`, con `/`. */
function importClosure(entries: readonly string[], root: string): Set<string> {
  const seen = new Set<string>();
  const queue = entries.map((e) => resolve(root, e));
  while (queue.length > 0) {
    const file = queue.pop() as string;
    const rel = relative(root, file).split("\\").join("/");
    if (seen.has(rel)) continue;
    seen.add(rel);
    if (!existsSync(file)) continue;
    for (const spec of valueImportsOf(readFileSync(file, "utf8"))) {
      const target = resolveImport(file, spec);
      if (target) queue.push(target);
    }
  }
  return seen;
}

function forbiddenIn(
  closure: ReadonlySet<string>,
  rules: ReadonlyArray<{ name: string; matches: (p: string) => boolean }>,
): string[] {
  const hits: string[] = [];
  for (const path of closure) {
    for (const rule of rules) {
      if (rule.matches(path)) hits.push(`${rule.name} (via ${path})`);
    }
  }
  return hits;
}

describe("módulos livianos de hazañas: importaciones transitivas", () => {
  for (const entry of LIGHT_ENTRIES) {
    it(`${entry} no llega a notificaciones, comunicaciones ni al módulo de compartir`, () => {
      expect(existsSync(join(SRC, entry))).toBe(true);
      const closure = importClosure([entry], SRC);
      expect(closure.has(entry)).toBe(true);
      expect(forbiddenIn(closure, FORBIDDEN_FOR_LIGHT)).toEqual([]);
    });
  }

  for (const entry of SHARE_ENTRIES) {
    it(`${entry} (módulo de compartir) no llega al cierre de podios ni a notificaciones`, () => {
      const closure = importClosure([entry], SRC);
      expect(forbiddenIn(closure, FORBIDDEN_FOR_SHARE)).toEqual([]);
    });
  }

  it("control: el cierre de olimpo-podiums.ts SÍ llega a olimpo-push.ts (el recorrido funciona)", () => {
    const closure = importClosure(["modules/aura/olimpo-podiums.ts"], SRC);
    expect(closure.has("modules/aura/olimpo-push.ts")).toBe(true);
    expect(closure.has("modules/aura/olimpo-service.ts")).toBe(true);
    expect(
      [...closure].some((p) => p.startsWith("modules/notifications/")),
    ).toBe(true);
  });
});

describe("el recorrido detecta una importación prohibida (prueba del propio gate)", () => {
  const root = mkdtempSync(join(tmpdir(), "gate-imports-"));
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  function write(rel: string, text: string): void {
    const full = join(root, rel);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, text);
  }

  write("modules/aura/olimpo-push.ts", "export const push = 1;\n");
  write("modules/aura/hoja.ts", "export const hoja = 1;\n");
  write("modules/aura/solo-tipos.ts", "export type T = string;\n");
  write(
    "modules/aura/intermedio.ts",
    'export { push } from "./olimpo-push";\n',
  );
  write(
    "modules/aura/directo.ts",
    'import { push } from "./olimpo-push";\nexport const x = push;\n',
  );
  write(
    "modules/aura/transitivo.ts",
    'import { push } from "./intermedio";\nexport const x = push;\n',
  );
  write(
    "modules/aura/por-indice/index.ts",
    'import { push } from "../olimpo-push";\nexport const y = push;\n',
  );
  write(
    "modules/aura/via-indice.ts",
    'import { y } from "./por-indice";\nexport const z = y;\n',
  );
  write(
    "modules/aura/multilinea.ts",
    'import {\n  push,\n  other,\n} from "./olimpo-push";\nexport const m = push;\n',
  );
  write(
    "modules/aura/solo-tipo-import.ts",
    'import type { push } from "./olimpo-push";\nimport { type T } from "./olimpo-push";\nexport type { push } from "./olimpo-push";\nexport const ok = 1;\n',
  );
  write(
    "modules/aura/comentario.ts",
    '// import { push } from "./olimpo-push";\n/* import { push } from "./olimpo-push"; */\nexport const c = 1;\n',
  );
  write(
    "modules/aura/efecto.ts",
    'import "./olimpo-push";\nexport const e = 1;\n',
  );
  write(
    "modules/aura/dinamico.ts",
    'export const d = () => import("./olimpo-push");\n',
  );

  const hits = (entry: string) =>
    forbiddenIn(importClosure([entry], root), FORBIDDEN_FOR_SHARE);

  it("una hoja y un módulo de solo tipos pasan", () => {
    expect(hits("modules/aura/hoja.ts")).toEqual([]);
    expect(hits("modules/aura/solo-tipos.ts")).toEqual([]);
  });

  it("cae con importación directa, re-exportación, transitiva, por índice, multilínea, efecto y dinámica", () => {
    for (const f of [
      "directo",
      "intermedio",
      "transitivo",
      "via-indice",
      "multilinea",
      "efecto",
      "dinamico",
    ]) {
      expect(hits(`modules/aura/${f}.ts`)).not.toEqual([]);
    }
  });

  it("no cae por import type, export type ni por importaciones comentadas", () => {
    expect(hits("modules/aura/solo-tipo-import.ts")).toEqual([]);
    expect(hits("modules/aura/comentario.ts")).toEqual([]);
  });
});

describe("fuente del cierre de podios", () => {
  function walk(dir: string, out: string[] = []): string[] {
    for (const item of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, item.name);
      if (item.isDirectory()) walk(full, out);
      else if (item.name.endsWith(".ts")) out.push(full);
    }
    return out;
  }

  it("solo jobs/notification-cron.ts importa olimpo-podiums (ni -store ni -rules)", () => {
    const importers = walk(SRC)
      .map((f) => relative(SRC, f).split("\\").join("/"))
      .filter((rel) => !rel.startsWith("db/"))
      .filter((rel) => rel !== "modules/aura/olimpo-podiums.ts")
      .filter((rel) =>
        /from\s+["'][^"']*\/olimpo-podiums["']/.test(
          stripComments(readFileSync(join(SRC, rel), "utf8")),
        ),
      );
    expect(importers).toEqual(["jobs/notification-cron.ts"]);
  });
});
