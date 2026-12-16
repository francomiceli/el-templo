// Fase 220.1 (DP-3, T-220.1-09): los montos de Aura viven en tres apps que no comparten paquete
// (la API es la fuente que acredita; la app y el admin los espejan para escribirlos en un texto
// antes de que el servidor responda). Este test es la red que evita que un espejo quede viejo:
// lee los dos archivos espejo como texto y compara cada clave con `AURA_AMOUNTS`.
//
// FAIL-CLOSED: si un archivo no se puede leer, o una clave esperada no aparece, el test FALLA
// nombrando la ruta y la clave (no hay salto silencioso).
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { AURA_AMOUNTS } from "../../src/modules/aura/amounts.js";

const APP_PATH = path.resolve(
  __dirname,
  "../../../el-templo-app/src/constants/aura-amounts.ts",
);
const ADMIN_PATH = path.resolve(
  __dirname,
  "../../../el-templo-admin/src/config/aura-amounts.ts",
);

function readFile(filePath: string): string {
  try {
    return readFileSync(filePath, "utf-8");
  } catch (err: unknown) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new Error(
      `aura-amounts-sync: no se pudo leer ${filePath} (${reason}) — el espejo no existe o la ruta relativa cambió`,
    );
  }
}

/** Sin los comentarios, para no leer un número nombrado en un comentario. */
function withoutComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
}

/** El número de `clave: N` del archivo, o un error con la ruta y la clave si no está. */
function mirroredValue(filePath: string, key: string): number {
  const match = withoutComments(readFile(filePath)).match(
    new RegExp(`\\b${key}:\\s*(\\d+)`),
  );
  if (!match || match[1] === undefined) {
    throw new Error(
      `aura-amounts-sync: la clave "${key}" no aparece en ${filePath}`,
    );
  }
  return Number(match[1]);
}

describe("aura-amounts-sync", () => {
  it("la app espeja profilePhoto, giftMember, giftGiver, attendance y training de AURA_AMOUNTS", () => {
    for (const key of [
      "profilePhoto",
      "giftMember",
      "giftGiver",
      "attendance",
      "training",
      // Fase 228, plan 30: el camino nuevo (solo la ruta de desarrollo del reproductor los lee)
      "caminoStep",
      "caminoCompleto",
    ] as const) {
      expect(mirroredValue(APP_PATH, key), `${APP_PATH} ${key}`).toBe(
        AURA_AMOUNTS[key],
      );
    }
  });

  it("el admin espeja profilePhoto y giftMember de AURA_AMOUNTS", () => {
    for (const key of ["profilePhoto", "giftMember"] as const) {
      expect(mirroredValue(ADMIN_PATH, key), `${ADMIN_PATH} ${key}`).toBe(
        AURA_AMOUNTS[key],
      );
    }
  });

  it("falla cerrado: una clave que no aparece en el espejo lanza un error con la ruta y la clave", () => {
    expect(() => mirroredValue(ADMIN_PATH, "claveQueNoExiste")).toThrow(
      /claveQueNoExiste/,
    );
    expect(() => mirroredValue(ADMIN_PATH, "claveQueNoExiste")).toThrow(
      /aura-amounts\.ts/,
    );
  });

  it("falla cerrado: un archivo que no se puede leer lanza un error con la ruta", () => {
    const missing = path.resolve(
      __dirname,
      "../../../no-existe/aura-amounts.ts",
    );
    expect(() => mirroredValue(missing, "giftMember")).toThrow(missing);
  });
});
