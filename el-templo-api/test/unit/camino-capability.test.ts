/**
 * Unit tests de la capacidad `camino=2` y de los datos de la app (fase 228, plan 08).
 * Funciones puras: sin base de datos.
 */

import { describe, it, expect, vi } from "vitest";
import type { FastifyBaseLogger } from "fastify";
import {
  CAMINO_CAPABILITY,
  readCaminoCapability,
  withCaminoTimeout,
} from "../../src/modules/camino/capability";
import type { CaminoAuthInfo } from "../../src/modules/camino/types";

const SIN: ReturnType<typeof readCaminoCapability> = {
  camino: false,
  appVersion: null,
  platform: null,
};

function fakeLog() {
  return { warn: vi.fn() } as unknown as FastifyBaseLogger & {
    warn: ReturnType<typeof vi.fn>;
  };
}

describe("readCaminoCapability: camino", () => {
  it("la constante es '2'", () => {
    expect(CAMINO_CAPABILITY).toBe("2");
  });

  it.each([
    ["'2'", { camino: "2" }, true],
    ["'3'", { camino: "3" }, false],
    ["número 2", { camino: 2 }, false],
    ["arreglo ['2','2']", { camino: ["2", "2"] }, false],
    ["vacío", { camino: "" }, false],
    ["ausente", {}, false],
    ["' 2' con espacio", { camino: " 2" }, false],
  ])("camino %s", (_nombre, query, esperado) => {
    expect(readCaminoCapability(query).camino).toBe(esperado);
  });
});

describe("readCaminoCapability: appVersion", () => {
  it.each([
    ["1.11.0", "1.11.0"],
    ["1.11.0-beta.1", "1.11.0-beta.1"],
    ["1.11.0+45", "1.11.0+45"],
    ["12345678901234567890", "12345678901234567890"],
  ])("válida %s", (valor, esperado) => {
    expect(readCaminoCapability({ appVersion: valor }).appVersion).toBe(
      esperado,
    );
  });

  it.each([
    ["<script>", "<script>"],
    ["21 caracteres", "1".repeat(21)],
    ["vacía", ""],
    ["con espacio", "1.1 0"],
    ["arreglo", ["1.0.0", "1.0.1"]],
    ["número", 1.11],
    ["null", null],
  ])("inválida %s -> null", (_nombre, valor) => {
    expect(readCaminoCapability({ appVersion: valor }).appVersion).toBeNull();
  });
});

describe("readCaminoCapability: platform", () => {
  it.each(["ios", "android", "web"])("válida %s", (valor) => {
    expect(readCaminoCapability({ platform: valor }).platform).toBe(valor);
  });

  it.each([
    ["windows", "windows"],
    ["IOS en mayúsculas", "IOS"],
    ["arreglo", ["ios"]],
    ["número", 1],
    ["vacía", ""],
  ])("inválida %s -> null", (_nombre, valor) => {
    expect(readCaminoCapability({ platform: valor }).platform).toBeNull();
  });
});

describe("readCaminoCapability: entrada rara", () => {
  it.each([
    ["null", null],
    ["undefined", undefined],
    ["string", "camino=2"],
    ["arreglo", ["camino", "2"]],
    ["número", 2],
  ])("query %s -> todo apagado y sin lanzar", (_nombre, query) => {
    expect(readCaminoCapability(query)).toEqual(SIN);
  });

  it("lee las tres a la vez", () => {
    expect(
      readCaminoCapability({
        camino: "2",
        appVersion: "1.11.0",
        platform: "ios",
      }),
    ).toEqual({ camino: true, appVersion: "1.11.0", platform: "ios" });
  });

  it("no hereda claves del prototipo", () => {
    const query = Object.create({ camino: "2" }) as unknown;
    expect(readCaminoCapability(query)).toEqual(SIN);
  });
});

describe("withCaminoTimeout", () => {
  const INFO: CaminoAuthInfo = { mode: "nuevo", splashPending: true, on: true };

  it("devuelve lo que resuelve la promesa a tiempo", async () => {
    const log = fakeLog();
    const r = await withCaminoTimeout(Promise.resolve(INFO), log, 200);
    expect(r).toEqual(INFO);
    expect(log.warn).not.toHaveBeenCalled();
  });

  it("devuelve null y anota si la promesa rechaza", async () => {
    const log = fakeLog();
    const r = await withCaminoTimeout(
      Promise.reject(new Error("se cayó")),
      log,
      200,
    );
    expect(r).toBeNull();
    expect(log.warn).toHaveBeenCalledTimes(1);
  });

  it("devuelve null y anota si tarda más que el tope", async () => {
    const log = fakeLog();
    const lenta = new Promise<CaminoAuthInfo>((resolve) =>
      setTimeout(() => resolve(INFO), 300),
    );
    const r = await withCaminoTimeout(lenta, log, 20);
    expect(r).toBeNull();
    expect(log.warn).toHaveBeenCalledTimes(1);
  });

  it("sin log tampoco lanza", async () => {
    const r = await withCaminoTimeout(
      Promise.reject(new Error("x")),
      undefined,
      20,
    );
    expect(r).toBeNull();
  });
});
