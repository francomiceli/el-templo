// Fase 225.1, plan 02 (D-14): el contenido de una pieza que viaja del servidor a la app trae
// `exercises` (las líneas «+ de N» del resumen del año) y ya no trae rutas ni zonas. Fastify
// borra de la respuesta lo que el esquema no declara: si `exercises` no figura en el aviso,
// la app nunca lo recibiría.
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import Fastify from "fastify";
import { describe, it, expect, vi } from "vitest";

// `share/schemas.ts` importa `./service`, que arrastra la base y el resto del módulo.
// Acá solo interesa la forma de los esquemas.
vi.mock("../../src/modules/share/service", () => ({
  SHARE_EVENTS: ["opened", "shared", "dismissed"],
  SHARE_MEDIA: ["none", "photo", "video"],
}));

import { EXERCISE_LINE_SCHEMA } from "../../src/modules/share/year-exercise-lines";
import { shareYearCardSchema } from "../../src/modules/share/schemas";
import {
  promptQuerySchema,
  promptResponseSchema,
} from "../../src/modules/communications/schemas";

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

  it("conserva kicker, hero y messageLead (y suma days, 2026-12-18)", () => {
    expect(Object.keys(contentProps).sort()).toEqual([
      "days",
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

// ─── la tanda: `pieces` (fase 227, plan 07, A3) ──────────────────────────────

const promptProps = propsAt(promptResponseSchema[200], ["prompt"]);

/** Valida un cuerpo contra el objeto `prompt` de la respuesta (200 si es válido, 400 si no). */
async function promptValidates(payload: unknown): Promise<boolean> {
  const app = Fastify();
  app.post(
    "/",
    {
      schema: {
        body: asRecord(asRecord(promptResponseSchema[200].properties).prompt),
      },
    },
    async () => ({ ok: true }),
  );
  const res = await app.inject({
    method: "POST",
    url: "/",
    payload: payload as object,
  });
  await app.close();
  return res.statusCode === 200;
}

/** Lo que sale por la respuesta después del serializador (borra lo no declarado). */
async function promptSerialized(prompt: unknown): Promise<unknown> {
  const app = Fastify();
  app.get("/", { schema: { response: promptResponseSchema } }, async () => ({
    prompt,
  }));
  const res = await app.inject({ method: "GET", url: "/" });
  await app.close();
  return res.json();
}

function samplePiece(ref: number): Record<string, unknown> {
  return {
    kind: "achievement",
    ref,
    title: "Nueva hazaña",
    subtitle: "",
    content: {
      kicker: "",
      hero: { value: "4", unit: "sesiones" },
      exercises: [{ family: "pullUps", unit: "reps", atLeast: 15 }],
      messageLead: "Mirá",
    },
  };
}

describe("esquema del aviso de pieza: la tanda `pieces`", () => {
  it("`piece` y `pieces.items` son el MISMO schema (una sola definición)", () => {
    const piece = asRecord(promptProps.piece);
    const pieces = asRecord(promptProps.pieces);
    expect(pieces.type).toBe("array");
    expect(pieces.minItems).toBe(1);
    expect(pieces.items).toBe(piece);
  });

  it("`pieces` no tiene tope de elementos (D-05)", () => {
    expect(asRecord(promptProps.pieces)).not.toHaveProperty("maxItems");
  });

  it("acepta `pieces` con 1 y con 8 elementos", async () => {
    const one = [samplePiece(1)];
    const eight = Array.from({ length: 8 }, (_, i) => samplePiece(i + 1));
    expect(
      await promptValidates({
        kind: "share_piece",
        piece: one[0],
        pieces: one,
      }),
    ).toBe(true);
    expect(
      await promptValidates({
        kind: "share_piece",
        piece: eight[0],
        pieces: eight,
      }),
    ).toBe(true);
  });

  it("rechaza `pieces` vacío y un elemento con `content` que no es un objeto", async () => {
    expect(
      await promptValidates({
        kind: "share_piece",
        piece: samplePiece(1),
        pieces: [],
      }),
    ).toBe(false);
    expect(
      await promptValidates({
        kind: "share_piece",
        piece: samplePiece(1),
        pieces: [{ ...samplePiece(1), content: "roto" }],
      }),
    ).toBe(false);
  });

  it("el serializador conserva `piece` y las 8 `pieces` y borra lo no declarado", async () => {
    const eight = Array.from({ length: 8 }, (_, i) => ({
      ...samplePiece(i + 1),
      intruso: "x",
    }));
    const out = (await promptSerialized({
      kind: "share_piece",
      piece: eight[0],
      pieces: eight,
    })) as { prompt: { piece: unknown; pieces: unknown[] } };

    const clean = Array.from({ length: 8 }, (_, i) => samplePiece(i + 1));
    expect(out.prompt.pieces).toEqual(clean);
    expect(out.prompt.piece).toEqual(clean[0]);
  });

  it("un pedido de una app vieja (sin `pieces` en el cuerpo) sigue sirviendo `piece`", async () => {
    const out = (await promptSerialized({
      kind: "share_piece",
      piece: samplePiece(3),
    })) as { prompt: Record<string, unknown> };
    expect(out.prompt.piece).toEqual(samplePiece(3));
    expect(out.prompt).not.toHaveProperty("pieces");
  });

  it("la query sigue aceptando solo `pieces=1` (el contrato de entrada no cambia)", () => {
    const pieces = asRecord(propsAt(promptQuerySchema, []).pieces);
    expect(pieces.enum).toEqual(["1"]);
  });
});

describe("la línea de ejercicio se declara una sola vez", () => {
  it("la tarjeta 4 del año usa la misma referencia en lines.items", () => {
    const lines = asRecord(asRecord(shareYearCardSchema.properties).lines);
    expect(lines.items).toBe(EXERCISE_LINE_SCHEMA);
  });

  it("EXERCISE_LINE_SCHEMA: cuatro familias más las cuatro de relleno, dos unidades, atLeast entero, todo requerido y cerrado", () => {
    const props = asRecord(EXERCISE_LINE_SCHEMA.properties);
    expect(asRecord(props.family).enum).toEqual([
      "pullUps",
      "vertical",
      "plank",
      "squats",
      "rows",
      "pushUps",
      "lunges",
      "frontLever",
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
