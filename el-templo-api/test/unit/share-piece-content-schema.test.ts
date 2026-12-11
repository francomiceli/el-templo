// Fase 225.1, plan 02 (D-14): el contenido de una pieza que viaja del servidor a la app trae
// `exercises` (las líneas «+ de N» del resumen del año) y ya no trae rutas ni zonas. Fastify
// borra de la respuesta lo que el esquema no declara: si `exercises` no figura en el aviso,
// la app nunca lo recibiría.
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect, vi } from "vitest";

// `share/schemas.ts` importa `./service`, que arrastra la base y el resto del módulo.
// Acá solo interesa la forma de los esquemas.
vi.mock("../../src/modules/share/service", () => ({
  SHARE_EVENTS: ["opened", "shared", "dismissed"],
}));

import { EXERCISE_LINE_SCHEMA } from "../../src/modules/share/year-exercise-lines";
import { shareYearCardSchema } from "../../src/modules/share/schemas";
import { promptResponseSchema } from "../../src/modules/communications/schemas";

function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null) {
    throw new Error("se esperaba un objeto");
  }
  return value as Record<string, unknown>;
}

/** Baja por `properties.<clave>` en cada paso. */
function propsAt(root: unknown, path: string[]): Record<string, unknown> {
  let node = asRecord(root);
  for (const key of path) {
    node = asRecord(asRecord(node.properties)[key]);
  }
  return asRecord(node.properties);
}

const contentProps = propsAt(promptResponseSchema[200], [
  "prompt",
  "piece",
  "content",
]);

describe("esquema del aviso de pieza: content", () => {
  it("declara exercises como array de hasta 4 con la misma forma que el año", () => {
    const exercises = asRecord(contentProps.exercises);
    expect(exercises.type).toBe("array");
    expect(exercises.maxItems).toBe(4);
    expect(exercises.items).toBe(EXERCISE_LINE_SCHEMA);
  });

  it("conserva kicker, hero y messageLead", () => {
    expect(Object.keys(contentProps).sort()).toEqual([
      "exercises",
      "hero",
      "kicker",
      "messageLead",
    ]);
  });

  it("ya no declara routes", () => {
    expect(contentProps).not.toHaveProperty("routes");
  });
});

describe("la línea de ejercicio se declara una sola vez", () => {
  it("la tarjeta 4 del año usa la misma referencia en lines.items", () => {
    const lines = asRecord(asRecord(shareYearCardSchema.properties).lines);
    expect(lines.items).toBe(EXERCISE_LINE_SCHEMA);
  });

  it("EXERCISE_LINE_SCHEMA: cuatro familias, dos unidades, atLeast entero, todo requerido y cerrado", () => {
    const props = asRecord(EXERCISE_LINE_SCHEMA.properties);
    expect(asRecord(props.family).enum).toEqual([
      "pullUps",
      "vertical",
      "plank",
      "squats",
    ]);
    expect(asRecord(props.unit).enum).toEqual(["reps", "minutes"]);
    expect(asRecord(props.atLeast).type).toBe("integer");
    expect([...EXERCISE_LINE_SCHEMA.required].sort()).toEqual([
      "atLeast",
      "family",
      "unit",
    ]);
    expect(EXERCISE_LINE_SCHEMA.additionalProperties).toBe(false);
  });
});

// ─── fuente ───────────────────────────────────────────────────────────────────

function code(dir: string, file: string): string {
  return readFileSync(
    resolve(__dirname, "../../src/modules", dir, file),
    "utf8",
  )
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
}

describe("fuente: el contrato viejo de rutas ya no existe", () => {
  const files: Array<[string, string]> = ["share", "communications"].flatMap(
    (dir) =>
      readdirSync(resolve(__dirname, "../../src/modules", dir))
        .filter((f) => f.endsWith(".ts"))
        .map((f): [string, string] => [dir, f]),
  );

  it("hay archivos para revisar", () => {
    expect(files.length).toBeGreaterThan(10);
  });

  it("ningún archivo de share ni de communications nombra PieceRoute ni zones", () => {
    const offenders = files
      .filter(([dir, f]) => /\bPieceRoute\b|\bzones\b/.test(code(dir, f)))
      .map(([dir, f]) => `${dir}/${f}`);
    expect(offenders).toEqual([]);
  });
});

describe("year-exercise-lines.ts sigue siendo una hoja", () => {
  it("no tiene ninguna línea import", () => {
    const text = readFileSync(
      resolve(__dirname, "../../src/modules/share/year-exercise-lines.ts"),
      "utf8",
    );
    expect(text.split("\n").filter((l) => /^\s*import\b/.test(l))).toEqual([]);
  });
});
