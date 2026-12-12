/**
 * Unit tests del orden de la tanda de avisos (fase 227, plan 07, D-05 y D-06, A3).
 *
 * Puros, sin base: `orderSplashBatch` es una hoja que recibe las piezas que aportaron los
 * proveedores y las ya presentadas, y devuelve la tanda ordenada y sin repetidos.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  orderSplashBatch,
  splashPieceKey,
} from "../../src/modules/share/splash-order";
import type { PieceKind, SplashPiece } from "../../src/modules/share/types";

function piece(kind: PieceKind, ref: number): SplashPiece {
  return {
    kind,
    ref,
    title: `Título ${kind}`,
    subtitle: "",
    content: {
      kicker: "Kicker",
      hero: { value: "4", unit: "sesiones" },
      exercises: [],
      messageLead: "Mirá",
    },
  };
}

const keys = (list: SplashPiece[]): string[] => list.map(splashPieceKey);

describe("splashPieceKey", () => {
  it("es `kind:ref`", () => {
    expect(splashPieceKey({ kind: "week", ref: 20261207 })).toBe(
      "week:20261207",
    );
    expect(splashPieceKey({ kind: "achievement", ref: 5 })).toBe(
      "achievement:5",
    );
  });
});

describe("orderSplashBatch: vacíos y presentados", () => {
  it("una lista vacía da una tanda vacía", () => {
    expect(orderSplashBatch([], new Set())).toEqual([]);
  });

  it("si todo ya se presentó, la tanda es vacía (D-07)", () => {
    const list = [piece("week", 20261207), piece("achievement", 3)];
    expect(
      orderSplashBatch(list, new Set(["week:20261207", "achievement:3"])),
    ).toEqual([]);
  });

  it("un aviso presentado no vuelve a entrar y los demás sí", () => {
    const list = [piece("achievement", 1), piece("month", 202611)];
    expect(keys(orderSplashBatch(list, new Set(["achievement:1"])))).toEqual([
      "month:202611",
    ]);
  });

  it("lo presentado es por (tipo, ref): otro ref del mismo tipo sí entra", () => {
    const list = [piece("month", 202610), piece("month", 202611)];
    expect(keys(orderSplashBatch(list, new Set(["month:202610"])))).toEqual([
      "month:202611",
    ]);
  });
});

describe("orderSplashBatch: el orden (D-06)", () => {
  it("hazañas, después Mi mes, al final Mi semana", () => {
    const week = piece("week", 20261207);
    const month = piece("month", 202611);
    const a = piece("achievement", 10);
    const b = piece("achievement", 20);
    expect(orderSplashBatch([week, a, month, b], new Set())).toEqual([
      a,
      b,
      month,
      week,
    ]);
  });

  it("las hazañas conservan el orden en que llegaron (no se reordenan por ref)", () => {
    const list = [
      piece("achievement", 30),
      piece("achievement", 10),
      piece("achievement", 20),
    ];
    expect(keys(orderSplashBatch(list, new Set()))).toEqual([
      "achievement:30",
      "achievement:10",
      "achievement:20",
    ]);
  });

  it("sin hazañas: mes y semana", () => {
    const list = [piece("week", 20261207), piece("month", 202611)];
    expect(keys(orderSplashBatch(list, new Set()))).toEqual([
      "month:202611",
      "week:20261207",
    ]);
  });

  it("no muta el arreglo de entrada", () => {
    const list = [piece("week", 20261207), piece("achievement", 1)];
    orderSplashBatch(list, new Set());
    expect(keys(list)).toEqual(["week:20261207", "achievement:1"]);
  });
});

describe("orderSplashBatch: el año va solo (A3)", () => {
  it("con el año pendiente la tanda es solo el año", () => {
    const year = piece("year", 20260);
    const list = [
      piece("achievement", 1),
      piece("week", 20261207),
      year,
      piece("month", 202611),
    ];
    expect(orderSplashBatch(list, new Set())).toEqual([year]);
  });

  it("con el año ya presentado la tanda sigue sin el año", () => {
    const list = [
      piece("year", 20260),
      piece("achievement", 1),
      piece("month", 202611),
      piece("week", 20261207),
    ];
    expect(keys(orderSplashBatch(list, new Set(["year:20260"])))).toEqual([
      "achievement:1",
      "month:202611",
      "week:20261207",
    ]);
  });

  it("con dos años pendientes queda el de ref más alto", () => {
    const list = [piece("year", 20250), piece("year", 20260)];
    expect(keys(orderSplashBatch(list, new Set()))).toEqual(["year:20260"]);
  });

  it("solo el año pendiente y nada más: la tanda es el año", () => {
    expect(keys(orderSplashBatch([piece("year", 20260)], new Set()))).toEqual([
      "year:20260",
    ]);
  });
});

describe("orderSplashBatch: sin tope (D-05)", () => {
  it("seis hazañas, mes y semana entran las ocho, hazañas en su orden", () => {
    const achievements = [6, 5, 4, 3, 2, 1].map((ref) =>
      piece("achievement", ref),
    );
    const month = piece("month", 202611);
    const week = piece("week", 20261207);
    const out = orderSplashBatch(
      [week, ...achievements.slice(0, 3), month, ...achievements.slice(3)],
      new Set(),
    );
    expect(out).toHaveLength(8);
    expect(out).toEqual([...achievements, month, week]);
  });
});

describe("orderSplashBatch: repetidos y períodos duplicados", () => {
  it("de dos semanas distintas queda la de ref más alto", () => {
    const list = [piece("week", 20261130), piece("week", 20261207)];
    expect(keys(orderSplashBatch(list, new Set()))).toEqual(["week:20261207"]);
  });

  it("de dos meses distintos queda el de ref más alto", () => {
    const list = [piece("month", 202611), piece("month", 202610)];
    expect(keys(orderSplashBatch(list, new Set()))).toEqual(["month:202611"]);
  });

  it("la misma clave repetida entra una sola vez (queda la primera)", () => {
    const first = piece("achievement", 7);
    const second = { ...piece("achievement", 7), title: "Otra" };
    const out = orderSplashBatch([first, second], new Set());
    expect(out).toEqual([first]);
    expect(out[0]).toBe(first);
  });

  it("la semana más alta pierde si está presentada: queda la otra", () => {
    const list = [piece("week", 20261130), piece("week", 20261207)];
    expect(keys(orderSplashBatch(list, new Set(["week:20261207"])))).toEqual([
      "week:20261130",
    ]);
  });
});

describe("orderSplashBatch: la invitación no es un aviso", () => {
  it("un invite se descarta", () => {
    const list = [piece("invite", 0), piece("achievement", 1)];
    expect(keys(orderSplashBatch(list, new Set()))).toEqual(["achievement:1"]);
  });

  it("solo un invite da una tanda vacía", () => {
    expect(orderSplashBatch([piece("invite", 0)], new Set())).toEqual([]);
  });
});

describe("splash-order.ts es una hoja", () => {
  it("no importa nada de valor, solo tipos", () => {
    const source = readFileSync(
      resolve(__dirname, "../../src/modules/share/splash-order.ts"),
      "utf8",
    );
    const imports = source.split("\n").filter((l) => /^import\s/.test(l));
    expect(imports.filter((l) => !/^import type\s/.test(l))).toEqual([]);
  });
});
